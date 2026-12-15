export function float32ToFloat16(value: number): number {
  const f = Math.max(-65504, Math.min(65504, value));
  const floatView = new Float32Array(1);
  const intView = new Int32Array(floatView.buffer);
  floatView[0] = f;
  const x = intView[0];
  const sign = (x >> 16) & 0x8000;
  let exp = ((x >> 23) & 0xff) - 127 + 15;
  let mant = x & 0x7fffff;
  if (exp <= 0) {
    if (exp < -10) return sign;
    mant = (mant | 0x800000) >> (1 - exp);
    return sign | ((mant + 0x1000) >> 13);
  }
  if (exp >= 31) return sign | 0x7c00;
  return sign | (exp << 10) | ((mant + 0x1000) >> 13);
}

export function float16ToFloat32(h: number): number {
  const sign = (h & 0x8000) << 16;
  const exp = (h & 0x7c00) >> 10;
  const mant = h & 0x03ff;
  const intView = new Int32Array(1);
  if (exp === 0) {
    if (mant === 0) {
      intView[0] = sign;
    } else {
      let e = -1;
      let m = mant;
      do {
        e++;
        m <<= 1;
      } while ((m & 0x400) === 0);
      intView[0] = sign | ((127 - 15 - e) << 23) | ((m & 0x3ff) << 13);
    }
  } else if (exp === 31) {
    intView[0] = sign | 0x7f800000 | (mant << 13);
  } else {
    intView[0] = sign | ((exp + 127 - 15) << 23) | (mant << 13);
  }
  return new Float32Array(intView.buffer)[0];
}

export function packF32ToF16(f32: Float32Array): Uint16Array {
  const out = new Uint16Array(f32.length);
  for (let i = 0; i < f32.length; i++) out[i] = float32ToFloat16(f32[i]);
  return out;
}

export function unpackF16ToF32(f16: Uint16Array): Float32Array {
  const out = new Float32Array(f16.length);
  for (let i = 0; i < f16.length; i++) out[i] = float16ToFloat32(f16[i]);
  return out;
}