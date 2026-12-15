import * as ort from "onnxruntime-web";
import type { InferenceSession } from "onnxruntime-web";
import {
  N_CHANNELS,
  N_SAMPLES,
  OVERLAP,
  SAMPLE_RATE,
  STEM_IDS,
  STRIDE,
  type StemBuffers,
  type StemId,
  type StereoBuffer,
} from "./constants";
import { makeTransitionWindow } from "./audio";

export type SeparationProgress = {
  chunk: number;
  totalChunks: number;
  message: string;
};

const N_STEMS = STEM_IDS.length;

function extractStemFromOutput(
  stemsFlat: Float32Array,
  stemIndex: number,
  channel: number,
  sampleInChunk: number,
): number {
  const offset = (stemIndex * N_CHANNELS + channel) * N_SAMPLES + sampleInChunk;
  return stemsFlat[offset];
}

export async function separateAllStems(
  session: InferenceSession,
  mix: StereoBuffer,
  onProgress: (p: SeparationProgress) => void,
): Promise<StemBuffers> {
  const totalLen = mix[0].length;
  const nChunks = Math.max(1, Math.ceil(totalLen / STRIDE));
  const acc: Record<StemId, StereoBuffer> = {} as StemBuffers;
  for (const id of STEM_IDS) {
    acc[id] = [new Float32Array(totalLen), new Float32Array(totalLen)];
  }
  const weight = new Float32Array(totalLen);
  const win = makeTransitionWindow(N_SAMPLES, OVERLAP);
  const chunkBuf = new Float32Array(N_CHANNELS * N_SAMPLES);

  for (let i = 0; i < nChunks; i++) {
    onProgress({
      chunk: i + 1,
      totalChunks: nChunks,
      message: `Separando faixas… trecho ${i + 1} de ${nChunks}`,
    });
    const start = i * STRIDE;
    const end = Math.min(start + N_SAMPLES, totalLen);
    chunkBuf.fill(0);
    for (let c = 0; c < N_CHANNELS; c++) {
      chunkBuf
        .subarray(c * N_SAMPLES, c * N_SAMPLES + (end - start))
        .set(mix[c].subarray(start, end));
    }
    const inputTensor = new ort.Tensor("float32", chunkBuf, [1, N_CHANNELS, N_SAMPLES]);
    const result = await session.run({ mix: inputTensor });
    const stems = result.stems.data as Float32Array;
    const chunkLen = end - start;
    for (let stemIdx = 0; stemIdx < N_STEMS; stemIdx++) {
      const stemId = STEM_IDS[stemIdx];
      for (let c = 0; c < N_CHANNELS; c++) {
        for (let s = 0; s < chunkLen; s++) {
          const v = extractStemFromOutput(stems, stemIdx, c, s);
          acc[stemId][c][start + s] += v * win[s];
        }
      }
    }
    for (let s = 0; s < chunkLen; s++) weight[start + s] += win[s];
    await new Promise((r) => setTimeout(r, 0));
  }
  for (const id of STEM_IDS) {
    for (let c = 0; c < N_CHANNELS; c++) {
      for (let s = 0; s < totalLen; s++) {
        acc[id][c][s] /= Math.max(weight[s], 1e-8);
      }
    }
  }
  return acc;
}

export { SAMPLE_RATE };