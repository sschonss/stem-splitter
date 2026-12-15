import { N_CHANNELS } from "./constants";

const MODEL_WORKING_SET = 190 * 1024 * 1024;
const INFERENCE_SCRATCH = 100 * 1024 * 1024;
const MAIN_THREAD_DECODE_SLACK = 40 * 1024 * 1024;
export const SOFT_LIMIT_BYTES = 1_450 * 1024 * 1024;
export const HARD_LIMIT_BYTES = 1_850 * 1024 * 1024;

export function estimatePeakBytes(sampleCount: number, stemCount: number): number {
  const mix = sampleCount * N_CHANNELS * 4;
  const stems = sampleCount * N_CHANNELS * stemCount * 2;
  const weight = sampleCount * 4;
  return mix + stems + weight + MODEL_WORKING_SET + INFERENCE_SCRATCH + MAIN_THREAD_DECODE_SLACK;
}

export function deviceMemoryHintGb(): number | null {
  const dm = (navigator as Navigator & { deviceMemory?: number }).deviceMemory;
  return dm && dm > 0 ? dm : null;
}

export function memoryTooTightForSixStems(sampleCount: number): boolean {
  const peak = estimatePeakBytes(sampleCount, 6);
  if (peak >= HARD_LIMIT_BYTES) return true;
  const dm = deviceMemoryHintGb();
  if (dm != null && dm <= 4 && peak >= 950 * 1024 * 1024) return true;
  return peak >= SOFT_LIMIT_BYTES;
}

export function formatMegabytes(bytes: number): string {
  return `${(bytes / (1024 * 1024)).toFixed(0)} MB`;
}