import * as ort from "onnxruntime-web";
import { MODEL_URL } from "./constants";

export type LoadProgress = {
  phase: "download" | "compile";
  loaded: number;
  total: number | null;
  message: string;
};

let cachedObjectUrl: string | null = null;

async function fetchModelBlob(
  onProgress: (p: LoadProgress) => void,
): Promise<string> {
  if (cachedObjectUrl) return cachedObjectUrl;
  onProgress({
    phase: "download",
    loaded: 0,
    total: null,
    message: "Baixando modelo (~136 MB, só na primeira vez)…",
  });
  const res = await fetch(MODEL_URL);
  if (!res.ok) throw new Error(`Falha ao baixar modelo: HTTP ${res.status}`);
  const total = res.headers.get("content-length")
    ? parseInt(res.headers.get("content-length")!, 10)
    : null;
  const reader = res.body?.getReader();
  if (!reader) throw new Error("Stream de download indisponível");
  const chunks: Uint8Array[] = [];
  let loaded = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    loaded += value.length;
    onProgress({
      phase: "download",
      loaded,
      total,
      message:
        total != null
          ? `Baixando modelo… ${Math.round((loaded / total) * 100)}%`
          : `Baixando modelo… ${(loaded / 1e6).toFixed(1)} MB`,
    });
  }
  const blob = new Blob(chunks as BlobPart[], { type: "application/octet-stream" });
  cachedObjectUrl = URL.createObjectURL(blob);
  return cachedObjectUrl;
}

export async function createInferenceSession(
  onProgress: (p: LoadProgress) => void,
): Promise<ort.InferenceSession> {
  const modelUrl = await fetchModelBlob(onProgress);
  onProgress({
    phase: "compile",
    loaded: 0,
    total: null,
    message: "Preparando modelo para inferência…",
  });
  const threads =
    typeof crossOriginIsolated !== "undefined" && crossOriginIsolated
      ? Math.min(navigator.hardwareConcurrency ?? 2, 4)
      : 1;
  ort.env.wasm.numThreads = threads;
  ort.env.wasm.simd = true;
  const providers: ort.InferenceSession.SessionOptions["executionProviders"] =
    typeof navigator !== "undefined" && "gpu" in navigator
      ? ["webgpu", "wasm"]
      : ["wasm"];
  try {
    return await ort.InferenceSession.create(modelUrl, {
      executionProviders: providers,
      graphOptimizationLevel: "all",
    });
  } catch {
    return await ort.InferenceSession.create(modelUrl, {
      executionProviders: ["wasm"],
      graphOptimizationLevel: "all",
    });
  }
}