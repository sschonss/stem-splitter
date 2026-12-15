import { describe, expect, it } from "vitest";
import { estimatePeakBytes } from "../../src/lib/memoryEstimate";
import { chooseSeparationMode as choose } from "../../src/lib/separationClient";

describe("memoryEstimate", () => {
  it("5 minutos em 6 faixas fica abaixo do limite rígido", () => {
    const samples = 300 * 44100;
    const peak = estimatePeakBytes(samples, 6);
    expect(peak).toBeLessThan(1_850 * 1024 * 1024);
    expect(choose(samples)).toBe("six");
  });
});