import { describe, expect, it } from "vitest";
import { float16ToFloat32, float32ToFloat16, packF32ToF16, unpackF16ToF32 } from "../../src/lib/float16";

describe("float16", () => {
  it("roundtrip aproxima o valor original", () => {
    const src = new Float32Array([0, 0.5, -0.25, 0.003]);
    const packed = packF32ToF16(src);
    const back = unpackF16ToF32(packed);
    for (let i = 0; i < src.length; i++) {
      expect(Math.abs(back[i] - src[i])).toBeLessThan(0.01);
    }
  });

  it("codifica meio bit a bit", () => {
    expect(float32ToFloat16(1)).toBeGreaterThan(0);
    expect(float16ToFloat32(float32ToFloat16(-1))).toBeCloseTo(-1, 1);
  });
});