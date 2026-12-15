import { N_CHANNELS, SAMPLE_RATE, type PackedStereo, type StereoBuffer } from "./constants";
import { unpackF16ToF32 } from "./float16";

export function packedToStereo(pair: PackedStereo): StereoBuffer {
  return [unpackF16ToF32(pair[0]), unpackF16ToF32(pair[1])];
}

export function makeTransitionWindow(segment: number, overlap: number): Float32Array {
  const w = new Float32Array(segment);
  w.fill(1);
  for (let i = 0; i < overlap; i++) {
    const v = i / overlap;
    w[i] = v;
    w[segment - 1 - i] = v;
  }
  return w;
}

export async function decodeAudioFile(file: File): Promise<AudioBuffer> {
  let buf: ArrayBuffer;
  try {
    buf = await file.arrayBuffer();
  } catch {
    throw new Error(
      "Não foi possível ler o arquivo. Tente de novo ou escolha outro arquivo de áudio.",
    );
  }
  if (buf.byteLength === 0) {
    throw new Error("O arquivo está vazio. Escolha outro áudio.");
  }
  const webkit = window as unknown as { webkitAudioContext?: typeof AudioContext };
  const Ctx = window.AudioContext ?? webkit.webkitAudioContext;
  if (!Ctx) {
    throw new Error(
      "Este navegador não suporta decodificação de áudio (Web Audio API indisponível).",
    );
  }
  const ctx = new Ctx({ sampleRate: SAMPLE_RATE });
  try {
    const decoded = await ctx.decodeAudioData(buf.slice(0));
    await ctx.close();
    return decoded;
  } catch {
    await ctx.close().catch(() => undefined);
    throw new Error(
      "Não foi possível decodificar este áudio neste navegador. " +
        "MP3 costuma funcionar no Chrome e Firefox; no Safari, se falhar, exporte como WAV ou M4A e tente outra vez.",
    );
  }
}

export function audioBufferToStereo(audio: AudioBuffer): StereoBuffer {
  const left = audio.getChannelData(0);
  const right = audio.numberOfChannels > 1 ? audio.getChannelData(1) : left;
  if (audio.sampleRate !== SAMPLE_RATE) {
    return resampleStereo([left, right], audio.sampleRate, SAMPLE_RATE);
  }
  return [new Float32Array(left), new Float32Array(right)];
}

function resampleStereo(
  channels: [Float32Array, Float32Array],
  fromRate: number,
  toRate: number,
): StereoBuffer {
  if (fromRate === toRate) {
    return [new Float32Array(channels[0]), new Float32Array(channels[1])];
  }
  const ratio = fromRate / toRate;
  const outLen = Math.round(channels[0].length / ratio);
  const out: StereoBuffer = [new Float32Array(outLen), new Float32Array(outLen)];
  for (let i = 0; i < outLen; i++) {
    const src = i * ratio;
    const i0 = Math.floor(src);
    const i1 = Math.min(i0 + 1, channels[0].length - 1);
    const frac = src - i0;
    for (let c = 0; c < N_CHANNELS; c++) {
      out[c][i] = channels[c][i0] * (1 - frac) + channels[c][i1] * frac;
    }
  }
  return out;
}

export function mixStems(
  stems: StereoBuffer[],
  gains: number[],
  length: number,
): StereoBuffer {
  const out: StereoBuffer = [new Float32Array(length), new Float32Array(length)];
  for (let si = 0; si < stems.length; si++) {
    const g = gains[si];
    if (g <= 0) continue;
    const [l, r] = stems[si];
    for (let c = 0; c < N_CHANNELS; c++) {
      const src = c === 0 ? l : r;
      const dst = out[c];
      for (let i = 0; i < length; i++) dst[i] += src[i] * g;
    }
  }
  return out;
}

export function encodeWav(stereo: StereoBuffer, sr: number): ArrayBuffer {
  const n = stereo[0].length;
  const buf = new ArrayBuffer(44 + n * 4);
  const view = new DataView(buf);
  const writeStr = (off: number, s: string) => {
    for (let i = 0; i < s.length; i++) view.setUint8(off + i, s.charCodeAt(i));
  };
  writeStr(0, "RIFF");
  view.setUint32(4, 36 + n * 4, true);
  writeStr(8, "WAVE");
  writeStr(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 2, true);
  view.setUint32(24, sr, true);
  view.setUint32(28, sr * 4, true);
  view.setUint16(32, 4, true);
  view.setUint16(34, 16, true);
  writeStr(36, "data");
  view.setUint32(40, n * 4, true);
  let off = 44;
  for (let i = 0; i < n; i++) {
    for (let c = 0; c < 2; c++) {
      const v = Math.max(-1, Math.min(1, stereo[c][i]));
      view.setInt16(off, v < 0 ? v * 0x8000 : v * 0x7fff, true);
      off += 2;
    }
  }
  return buf;
}

export function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export function stereoRms(a: StereoBuffer): number {
  let sum = 0;
  let n = 0;
  for (const ch of a) {
    for (let i = 0; i < ch.length; i++) {
      sum += ch[i] * ch[i];
      n++;
    }
  }
  return Math.sqrt(sum / Math.max(n, 1));
}