export const MODEL_URL =
  "https://huggingface.co/StemSplitio/htdemucs-6s-onnx/resolve/main/htdemucs_6s_fp16weights.onnx";

export const SAMPLE_RATE = 44100;
export const SEGMENT_S = 7.8;
export const N_SAMPLES = Math.round(SEGMENT_S * SAMPLE_RATE);
export const N_CHANNELS = 2;
export const OVERLAP = Math.floor(N_SAMPLES / 4);
export const STRIDE = N_SAMPLES - OVERLAP;

export const STEM_IDS = [
  "drums",
  "bass",
  "other",
  "vocals",
  "guitar",
  "piano",
] as const;

export type StemId = (typeof STEM_IDS)[number];

export const STEM_LABELS: Record<StemId, string> = {
  drums: "Bateria",
  bass: "Baixo",
  other: "Outros",
  vocals: "Vocais",
  guitar: "Guitarra",
  piano: "Piano",
};

export type StereoBuffer = [Float32Array, Float32Array];

export type StemBuffers = Record<StemId, StereoBuffer>;