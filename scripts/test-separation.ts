import * as ort from "onnxruntime-node";
import { writeFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import {
  N_CHANNELS,
  N_SAMPLES,
  OVERLAP,
  SAMPLE_RATE,
  STEM_IDS,
  STRIDE,
  MODEL_URL_6S,
} from "../src/lib/constants";
import { makeTransitionWindow, stereoRms } from "../src/lib/audio";

const OUT_DIR = join(process.cwd(), "test-out");

function makeTestStereo(length: number): [Float32Array, Float32Array] {
  const l = new Float32Array(length);
  const r = new Float32Array(length);
  for (let i = 0; i < length; i++) {
    const t = i / SAMPLE_RATE;
    l[i] = 0.4 * Math.sin(2 * Math.PI * 220 * t) + 0.2 * Math.sin(2 * Math.PI * 880 * t);
    r[i] = 0.35 * Math.sin(2 * Math.PI * 330 * t) + 0.15 * Math.sin(2 * Math.PI * 440 * t);
  }
  return [l, r];
}

async function main() {
  console.log("Baixando modelo…");
  const res = await fetch(MODEL_URL_6S);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const modelBuf = Buffer.from(await res.arrayBuffer());
  console.log(`Modelo: ${(modelBuf.length / 1e6).toFixed(1)} MB`);

  const tLoad = performance.now();
  const session = await ort.InferenceSession.create(modelBuf, {
    graphOptimizationLevel: "disabled",
    enableCpuMemArena: false,
    enableMemPattern: false,
  });
  console.log(`Sessão criada em ${((performance.now() - tLoad) / 1000).toFixed(2)} s`);

  const mix = makeTestStereo(N_SAMPLES);
  const chunkBuf = new Float32Array(N_CHANNELS * N_SAMPLES);
  for (let c = 0; c < N_CHANNELS; c++) {
    chunkBuf.set(mix[c], c * N_SAMPLES);
  }
  const t0 = performance.now();
  const inputTensor = new ort.Tensor("float32", chunkBuf, [1, N_CHANNELS, N_SAMPLES]);
  const result = await session.run({ mix: inputTensor });
  const inferMs = performance.now() - t0;
  console.log(`Inferência (1 trecho de ${(N_SAMPLES / SAMPLE_RATE).toFixed(1)} s): ${(inferMs / 1000).toFixed(2)} s`);

  const stemsFlat = result.stems.data as Float32Array;
  const nStems = STEM_IDS.length;
  mkdirSync(OUT_DIR, { recursive: true });

  let stemsWithEnergy = 0;
  let lowCorrCount = 0;
  const rmsMix = stereoRms(mix);
  for (let si = 0; si < nStems; si++) {
    const stemStereo: [Float32Array, Float32Array] = [
      new Float32Array(N_SAMPLES),
      new Float32Array(N_SAMPLES),
    ];
    for (let c = 0; c < N_CHANNELS; c++) {
      for (let s = 0; s < N_SAMPLES; s++) {
        const offset = (si * N_CHANNELS + c) * N_SAMPLES + s;
        stemStereo[c][s] = stemsFlat[offset];
      }
    }
    const rms = stereoRms(stemStereo);
    const corr = correlation(mix, stemStereo);
    console.log(
      `  ${STEM_IDS[si]}: RMS=${rms.toFixed(4)} corr-com-mix=${corr.toFixed(4)}`,
    );
    if (rms > 0.01) stemsWithEnergy++;
    if (corr < 0.95) lowCorrCount++;
  }

  void makeTransitionWindow(N_SAMPLES, OVERLAP);

  if (stemsWithEnergy >= 1 && lowCorrCount >= 3) {
    console.log("OK: modelo emitiu faixas distintas (energia e correlação com o mix variam).");
  } else {
    throw new Error("Separação não passou nos critérios mínimos de sanidade.");
  }

  writeFileSync(join(OUT_DIR, "summary.json"), JSON.stringify({ inferMs, rmsMix, stems: STEM_IDS }, null, 2));
}

function correlation(a: [Float32Array, Float32Array], b: [Float32Array, Float32Array]): number {
  let dot = 0;
  let na = 0;
  let nb = 0;
  const n = a[0].length;
  for (let c = 0; c < 2; c++) {
    for (let i = 0; i < n; i++) {
      dot += a[c][i] * b[c][i];
      na += a[c][i] * a[c][i];
      nb += b[c][i] * b[c][i];
    }
  }
  return dot / (Math.sqrt(na * nb) + 1e-12);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});