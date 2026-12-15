import { describe, expect, it } from "vitest";
import { encodeWav, mixStems, stereoRms } from "../../src/lib/audio";

describe("audio", () => {
  it("encodeWav produz cabeçalho RIFF válido", () => {
    const stereo: [Float32Array, Float32Array] = [
      new Float32Array([0, 0.5, -0.5]),
      new Float32Array([0, -0.25, 0.25]),
    ];
    const buf = encodeWav(stereo, 44100);
    const view = new DataView(buf);
    expect(String.fromCharCode(view.getUint8(0), view.getUint8(1), view.getUint8(2), view.getUint8(3))).toBe(
      "RIFF",
    );
    expect(buf.byteLength).toBe(44 + 3 * 4);
  });

  it("mixStems aplica ganhos", () => {
    const a: [Float32Array, Float32Array] = [new Float32Array([1, 0]), new Float32Array([1, 0])];
    const b: [Float32Array, Float32Array] = [new Float32Array([0, 1]), new Float32Array([0, 1])];
    const out = mixStems([a, b], [1, 0.5], 2);
    expect(out[0][0]).toBeCloseTo(1);
    expect(out[0][1]).toBeCloseTo(0.5);
    expect(stereoRms(out)).toBeGreaterThan(0);
  });
});