import type { StemBuffers, StereoBuffer } from "./constants";
import type { StemLayout } from "./separationCore";
import {
  memoryTooTightForSixStems,
  formatMegabytes,
  estimatePeakBytes,
  HARD_LIMIT_BYTES,
} from "./memoryEstimate";

export type SeparationProgress = {
  message: string;
  progress: number;
};

export type SeparationResult = {
  stems: StemBuffers;
  stemIds: StemLayout;
  mode: "six" | "four";
};

export class SeparationMemoryError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "SeparationMemoryError";
  }
}

export function chooseSeparationMode(sampleCount: number): "six" | "four" | null {
  const sixPeak = estimatePeakBytes(sampleCount, 6);
  if (sixPeak >= HARD_LIMIT_BYTES) {
    const fourPeak = estimatePeakBytes(sampleCount, 4);
    if (fourPeak >= HARD_LIMIT_BYTES) return null;
    return "four";
  }
  if (memoryTooTightForSixStems(sampleCount)) return "four";
  return "six";
}

export function memoryBlockMessage(sampleCount: number): string {
  const peak6 = estimatePeakBytes(sampleCount, 6);
  return (
    `Esta música é grande demais para separar com segurança neste dispositivo ` +
    `(uso estimado ${formatMegabytes(peak6)}). ` +
    `Tente um trecho mais curto (até ~3 min) ou use um computador com mais memória.`
  );
}

let worker: Worker | null = null;

function spawnWorker(): Worker {
  return new Worker(new URL("../workers/separation.worker.ts", import.meta.url), {
    type: "module",
  });
}

export async function runSeparationInWorker(
  mix: StereoBuffer,
  mode: "six" | "four",
  onProgress: (p: SeparationProgress) => void,
): Promise<SeparationResult> {
  worker?.terminate();
  worker = spawnWorker();
  const w = worker;
  const left = mix[0];
  const right = mix[1];
  const transferable: Transferable[] = [left.buffer, right.buffer];

  return new Promise((resolve, reject) => {
    const onMessage = (ev: MessageEvent) => {
      const msg = ev.data as {
        type: string;
        phase?: string;
        message?: string;
        loaded?: number;
        total?: number | null;
        chunk?: number;
        totalChunks?: number;
        stems?: StemBuffers;
        stemIds?: StemLayout;
      };
      if (msg.type === "progress") {
        let progress = 0;
        if (msg.phase === "download" && msg.total) {
          progress = (msg.loaded ?? 0) / msg.total;
        } else if (msg.phase === "separate" && msg.totalChunks) {
          progress = (msg.chunk ?? 0) / msg.totalChunks;
        } else if (msg.phase === "compile") {
          progress = 0;
        }
        onProgress({ message: msg.message ?? "", progress });
      } else if (msg.type === "done") {
        w.removeEventListener("message", onMessage);
        w.terminate();
        if (worker === w) worker = null;
        resolve({
          stems: msg.stems ?? {},
          stemIds: msg.stemIds ?? [],
          mode,
        });
      } else if (msg.type === "error") {
        w.removeEventListener("message", onMessage);
        w.terminate();
        if (worker === w) worker = null;
        reject(new Error(msg.message ?? "Erro na separação"));
      }
    };
    const onError = (ev: ErrorEvent) => {
      w.removeEventListener("message", onMessage);
      w.removeEventListener("error", onError);
      w.terminate();
      if (worker === w) worker = null;
      reject(new Error(ev.message || "Erro no worker de separação"));
    };
    w.addEventListener("message", onMessage);
    w.addEventListener("error", onError);
    w.postMessage({ type: "separate", mode, left, right }, { transfer: transferable });
  });
}