import * as ort from "onnxruntime-web";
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
import { openCachedModelBlobUrl, warmModelCache } from "../lib/modelCache";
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

let session: ort.InferenceSession | null = null;
let activeModelUrl: string | null = null;

function configureOrt() {
  ort.env.wasm.wasmPaths = new URL("ort/", new URL(import.meta.env.BASE_URL, self.location.href)).href;
  const threads =
    typeof crossOriginIsolated !== "undefined" && crossOriginIsolated
      ? Math.min(navigator.hardwareConcurrency ?? 2, 4)
      : 1;
  ort.env.wasm.numThreads = threads;
  ort.env.wasm.simd = true;
}

async function ensureSession(modelUrl: string): Promise<ort.InferenceSession> {
  if (session && activeModelUrl === modelUrl) return session;
  session = null;
  activeModelUrl = modelUrl;
  configureOrt();
  const sessionOpts: ort.InferenceSession.SessionOptions = {
    executionProviders: ["wasm"],
    graphOptimizationLevel: "all",
  };
  const useLocal = import.meta.env.VITE_LOCAL_MODELS === "1";
  if (useLocal) {
    post({
      type: "progress",
      phase: "download",
      message: "Carregando modelo local para testes…",
    });
    post({
      type: "progress",
      phase: "compile",
      message: "Preparando modelo para inferência…",
    });
    session = await ort.InferenceSession.create(modelUrl, sessionOpts);
    return session;
  }

  let cachedUrl = await openCachedModelBlobUrl(modelUrl);
  if (!cachedUrl) {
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
    cachedUrl = await openCachedModelBlobUrl(modelUrl);
  } else {
    post({
      type: "progress",
      phase: "download",
      message: "Carregando modelo do cache do navegador…",
    });
  }
  if (!cachedUrl) throw new Error("Modelo não disponível após download.");
  post({
    type: "progress",
    phase: "compile",
    message: "Preparando modelo para inferência…",
  });
  try {
    session = await ort.InferenceSession.create(cachedUrl, sessionOpts);
  } finally {
    URL.revokeObjectURL(cachedUrl);
  }
  return session;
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
  for (let i = 0; i < nChunks; i++) {
    post({
      type: "progress",
      phase: "separate",
      chunk: i + 1,
      totalChunks: nChunks,
      message: `Separando faixas… trecho ${i + 1} de ${nChunks}`,
    });
    buildChunkInput(mix, i, STRIDE, N_SAMPLES, chunkBuf);
    const inputTensor = new ort.Tensor("float32", chunkBuf, [1, N_CHANNELS, N_SAMPLES]);
    const result = await sess.run({ mix: inputTensor });
    inputTensor.dispose();
    const stemsFlat = result.stems.data as Float32Array;
    accumulateChunk(
      stemsFlat,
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
    await new Promise((r) => setTimeout(r, 0));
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
    if (session && "release" in session && typeof session.release === "function") {
      await session.release();
    }
    session = null;
    activeModelUrl = null;
  } catch (e) {
    let message = e instanceof Error ? e.message : String(e);
    if (message.includes("bad_alloc") || message === "6" || /^\d+$/.test(message)) {
      message =
        "Memória insuficiente para carregar o modelo neste navegador. Feche outras abas e tente de novo, ou use um trecho mais curto.";
    }
    post({ type: "error", message });
  }
};