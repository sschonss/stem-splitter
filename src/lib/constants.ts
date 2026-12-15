const HF_MODEL_URL_6S =
  "https://huggingface.co/StemSplitio/htdemucs-6s-onnx/resolve/main/htdemucs_6s_fp16weights.onnx";
const HF_MODEL_URL_4S =
  "https://huggingface.co/StemSplitio/htdemucs-onnx/resolve/main/htdemucs_fp16weights.onnx";

const viteEnv = (import.meta as ImportMeta & { env?: Record<string, string> }).env;
const localModels = viteEnv?.VITE_LOCAL_MODELS === "1";
const base = viteEnv?.BASE_URL ?? "/stem-splitter/";

export const MODEL_URL_6S = localModels
  ? `${base}models/htdemucs_6s_fp16weights.onnx`
  : HF_MODEL_URL_6S;

export const MODEL_URL_4S = localModels
  ? `${base}models/htdemucs_fp16weights.onnx`
  : HF_MODEL_URL_4S;

export const MODEL_URL = MODEL_URL_6S;

export const SAMPLE_RATE = 44100;
export const SEGMENT_S = 7.8;
export const N_SAMPLES = Math.round(SEGMENT_S * SAMPLE_RATE);
export const N_CHANNELS = 2;
export const OVERLAP = Math.floor(N_SAMPLES / 4);
export const STRIDE = N_SAMPLES - OVERLAP;

export const STEM_IDS_6 = [
  "drums",
  "bass",
  "other",
  "vocals",
  "guitar",
  "piano",
] as const;

export const STEM_IDS_4 = ["drums", "bass", "other", "vocals"] as const;

export const STEM_IDS = STEM_IDS_6;

export type StemId6 = (typeof STEM_IDS_6)[number];
export type StemId4 = (typeof STEM_IDS_4)[number];
export type StemId = StemId6 | StemId4;

export const STEM_LABELS: Record<StemId, string> = {
  drums: "Bateria",
  bass: "Baixo",
  other: "Outros",
  vocals: "Vocais",
  guitar: "Guitarra",
  piano: "Piano",
};

export type StereoBuffer = [Float32Array, Float32Array];
export type PackedStereo = [Uint16Array, Uint16Array];

export type StemBuffers = Record<string, PackedStereo>;