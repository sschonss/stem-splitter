import { N_CHANNELS, type StemId, type StereoBuffer } from "./constants";
import { makeTransitionWindow } from "./audio";

export type StemLayout = readonly StemId[];

export function accumulateChunk(
  stemsFlat: Float32Array,
  stemLayout: StemLayout,
  acc: Record<string, StereoBuffer>,
  weight: Float32Array,
  totalLen: number,
  chunkIndex: number,
  stride: number,
  overlap: number,
  nSamples: number,
): void {
  const start = chunkIndex * stride;
  const end = Math.min(start + nSamples, totalLen);
  const chunkLen = end - start;
  const win = makeTransitionWindow(nSamples, overlap);
  const nStems = stemLayout.length;

  for (let stemIdx = 0; stemIdx < nStems; stemIdx++) {
    const stemId = stemLayout[stemIdx];
    const dest = acc[stemId];
    for (let c = 0; c < N_CHANNELS; c++) {
      const base = (stemIdx * N_CHANNELS + c) * nSamples;
      const row = dest[c];
      for (let s = 0; s < chunkLen; s++) {
        row[start + s] += stemsFlat[base + s] * win[s];
      }
    }
  }
  for (let s = 0; s < chunkLen; s++) weight[start + s] += win[s];
}

export function normalizeByWeight(
  acc: Record<string, StereoBuffer>,
  weight: Float32Array,
  stemLayout: StemLayout,
): void {
  const totalLen = weight.length;
  for (const id of stemLayout) {
    for (let c = 0; c < N_CHANNELS; c++) {
      const row = acc[id][c];
      for (let s = 0; s < totalLen; s++) row[s] /= Math.max(weight[s], 1e-8);
    }
  }
}

export function buildChunkInput(
  mix: StereoBuffer,
  chunkIndex: number,
  stride: number,
  nSamples: number,
  chunkBuf: Float32Array,
): void {
  const totalLen = mix[0].length;
  const start = chunkIndex * stride;
  const end = Math.min(start + nSamples, totalLen);
  chunkBuf.fill(0);
  for (let c = 0; c < N_CHANNELS; c++) {
    chunkBuf
      .subarray(c * nSamples, c * nSamples + (end - start))
      .set(mix[c].subarray(start, end));
  }
}