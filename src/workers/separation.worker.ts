import * as ort from "onnxruntime-web/dist/ort.wasm.min.mjs";
import {
  MODEL_URL_4S,
  MODEL_URL_6S,
  N_CHANNELS,
  N_SAMPLES,
  OVERLAP,
  STRIDE,
  STEM_IDS_4,
  STEM_IDS_6,
  type StereoBuffer,
} from "../lib/constants";
import { warmModelCache } from "../lib/modelCache";
import {
  accumulateChunk,
  buildChunkInput,
  normalizeByWeight,
  type StemLayout,
} from "../lib/separationCore";
import { packF32ToF16 } from "../lib/float16";

type OutMessage =
  | { type: "progress"; phase: string; loaded?: number; total?: number | null; chunk?: number; totalChunks?: number; message: string }
  | {
      type: "done";
      stemIds: StemLayout;
      stems: Record<string, [Uint16Array, Uint16Array]>;
    }
  | { type: "error"; message: string };

const SESSION_OPTS: ort.InferenceSession.SessionOptions = {
  executionProviders: ["wasm"],
  graphOptimizationLevel: "disabled",
  enableCpuMemArena: false,
  enableMemPattern: false,
};

function configureOrt() {
  ort.env.wasm.wasmPaths = new URL("ort/", new URL(import.meta.env.BASE_URL, self.location.href)).href;
  ort.env.wasm.numThreads = 1;
  ort.env.wasm.simd = true;
}

async function ensureSession(modelUrl: string): Promise<ort.InferenceSession> {
  configureOrt();
  const cached = await caches.open("stem-splitter-onnx-v3").then((c) => c.match(modelUrl));
  if (!cached) {
    post({
      type: "progress",
      phase: "download",
      message: "Baixando modelo (~136 MB, só na primeira vez)…",
    });
    await warmModelCache(modelUrl, (loaded, total) => {
      post({
        type: "progress",
        phase: "download",
        loaded,
        total,
        message:
          total != null
            ? `Baixando modelo… ${Math.round((loaded / total) * 100)}%`
            : `Baixando modelo… ${(loaded / 1e6).toFixed(1)} MB`,
      });
    });
  } else {
    post({
      type: "progress",
      phase: "download",
      message: "Carregando modelo do cache do navegador…",
    });
  }
  post({
    type: "progress",
    phase: "compile",
    message: "Preparando modelo para inferência…",
  });
  return ort.InferenceSession.create(modelUrl, SESSION_OPTS);
}

function post(msg: OutMessage, transfer?: Transferable[]) {
  if (transfer && transfer.length > 0) self.postMessage(msg, { transfer });
  else self.postMessage(msg);
}

function disposeRun(result: ort.InferenceSession.OnnxValueMapType) {
  for (const v of Object.values(result)) {
    if (v && typeof (v as ort.Tensor).dispose === "function") {
      (v as ort.Tensor).dispose();
    }
  }
}

async function runSeparation(
  modelUrl: string,
  stemLayout: StemLayout,
  left: Float32Array,
  right: Float32Array,
) {
  const sess = await ensureSession(modelUrl);
  const mix: StereoBuffer = [left, right];
  const totalLen = mix[0].length;
  const nChunks = Math.max(1, Math.ceil(totalLen / STRIDE));
  const acc: Record<string, StereoBuffer> = {};
  for (const id of stemLayout) {
    acc[id] = [new Float32Array(totalLen), new Float32Array(totalLen)];
  }
  const weight = new Float32Array(totalLen);
  const chunkBuf = new Float32Array(N_CHANNELS * N_SAMPLES);
  const inputCopy = new Float32Array(N_CHANNELS * N_SAMPLES);
  for (let i = 0; i < nChunks; i++) {
    post({
      type: "progress",
      phase: "separate",
      chunk: i + 1,
      totalChunks: nChunks,
      message: `Separando faixas… trecho ${i + 1} de ${nChunks}`,
    });
    buildChunkInput(mix, i, STRIDE, N_SAMPLES, chunkBuf);
    inputCopy.set(chunkBuf);
    const inputTensor = new ort.Tensor("float32", inputCopy, [1, N_CHANNELS, N_SAMPLES]);
    const result = await sess.run({ mix: inputTensor });
    inputTensor.dispose();
    accumulateChunk(
      result.stems.data as Float32Array,
      stemLayout,
      acc,
      weight,
      totalLen,
      i,
      STRIDE,
      OVERLAP,
      N_SAMPLES,
    );
    disposeRun(result);
    if (i % 2 === 1) await new Promise((r) => setTimeout(r, 0));
  }

  normalizeByWeight(acc, weight, stemLayout);

  const packed: Record<string, [Uint16Array, Uint16Array]> = {};
  const transfers: ArrayBuffer[] = [];
  for (const id of stemLayout) {
    packed[id] = [packF32ToF16(acc[id][0]), packF32ToF16(acc[id][1])];
    transfers.push(packed[id][0].buffer, packed[id][1].buffer);
  }

  post(
    {
      type: "done",
      stemIds: stemLayout,
      stems: packed,
    },
    transfers,
  );

  if (typeof sess.release === "function") await sess.release();
}

self.onmessage = async (ev: MessageEvent) => {
  const data = ev.data as {
    type: "separate";
    mode: "six" | "four";
    left: Float32Array;
    right: Float32Array;
  };
  if (data.type !== "separate") return;
  try {
    const stemLayout: StemLayout = data.mode === "six" ? STEM_IDS_6 : STEM_IDS_4;
    const modelUrl = data.mode === "six" ? MODEL_URL_6S : MODEL_URL_4S;
    await runSeparation(modelUrl, stemLayout, data.left, data.right);
  } catch (e) {
    let message = e instanceof Error ? e.message : String(e);
    if (message.includes("bad_alloc") || message.includes("OOM")) {
      message =
        "Memória insuficiente neste navegador. Feche outras abas, tente um trecho mais curto ou use modo 4 faixas.";
    }
    post({ type: "error", message });
  }
};