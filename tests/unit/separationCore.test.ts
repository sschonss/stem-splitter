import { describe, expect, it } from "vitest";
import { accumulateChunk, normalizeByWeight, buildChunkInput } from "../../src/lib/separationCore";
import { N_CHANNELS, N_SAMPLES, OVERLAP, STRIDE, STEM_IDS_4 } from "../../src/lib/constants";
import { makeTransitionWindow } from "../../src/lib/audio";

describe("separationCore", () => {
  it("overlap-add soma janelas corretamente em um trecho", () => {
    const totalLen = N_SAMPLES + STRIDE;
    const mix: [Float32Array, Float32Array] = [
      new Float32Array(totalLen).fill(0.25),
      new Float32Array(totalLen).fill(-0.25),
    ];
    const acc: Record<string, [Float32Array, Float32Array]> = {};
    for (const id of STEM_IDS_4) {
      acc[id] = [new Float32Array(totalLen), new Float32Array(totalLen)];
    }
    const weight = new Float32Array(totalLen);
    const chunkBuf = new Float32Array(N_CHANNELS * N_SAMPLES);
    const stemsFlat = new Float32Array(STEM_IDS_4.length * N_CHANNELS * N_SAMPLES);
    for (let i = 0; i < stemsFlat.length; i++) stemsFlat[i] = (i % 97) / 200;

    buildChunkInput(mix, 0, STRIDE, N_SAMPLES, chunkBuf);
    accumulateChunk(stemsFlat, STEM_IDS_4, acc, weight, totalLen, 0, STRIDE, OVERLAP, N_SAMPLES);
    buildChunkInput(mix, 1, STRIDE, N_SAMPLES, chunkBuf);
    accumulateChunk(stemsFlat, STEM_IDS_4, acc, weight, totalLen, 1, STRIDE, OVERLAP, N_SAMPLES);
    normalizeByWeight(acc, weight, STEM_IDS_4);

    const win = makeTransitionWindow(N_SAMPLES, OVERLAP);
    expect(win[0]).toBeLessThan(1);
    expect(weight[Math.floor(N_SAMPLES / 2)]).toBeGreaterThan(0);
    expect(acc.vocals[0][Math.floor(N_SAMPLES / 2)]).not.toBe(0);
  });
});