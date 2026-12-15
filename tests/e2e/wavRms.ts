export function stereoWavRms(buf: Buffer): number {
  if (buf.byteLength < 48) return 0;
  let sum = 0;
  let n = 0;
  for (let i = 44; i + 1 < buf.byteLength; i += 2) {
    const v = buf.readInt16LE(i) / 32768;
    sum += v * v;
    n++;
  }
  return Math.sqrt(sum / Math.max(n, 1));
}