import * as ort from "onnxruntime-node";
import { readFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
import {
  MODEL_URL_6S,
  N_CHANNELS,
  N_SAMPLES,
  OVERLAP,
  SAMPLE_RATE,
  STEM_IDS_6,
  STRIDE,
} from "../src/lib/constants";
import {
  accumulateChunk,
  buildChunkInput,
  normalizeByWeight,
} from "../src/lib/separationCore";
import { stereoRms } from "../src/lib/audio";
import { packF32ToF16 } from "../src/lib/float16";

const audioPath = join(process.cwd(), "tests/fixtures/test-5min.mp3");

if (!existsSync(audioPath)) {
  spawnSync("node", ["scripts/generate-5min-audio.mjs"], { stdio: "inherit" });
}

async function main() {
  const mem0 = process.memoryUsage().rss;
  const t0 = performance.now();
  const res = await fetch(MODEL_URL_6S);
  const modelBuf = Buffer.from(await res.arrayBuffer());
  const session = await ort.InferenceSession.create(modelBuf, {
    graphOptimizationLevel: "disabled",
    enableCpuMemArena: false,
    enableMemPattern: false,
  });
  const decode = spawnSync(
    "ffmpeg",
    ["-i", audioPath, "-ar", String(SAMPLE_RATE), "-ac", "2", "-f", "f32le", "-"],
    { encoding: "buffer", maxBuffer: 512 * 1024 * 1024 },
  );
  if (decode.status !== 0) throw new Error("ffmpeg decode failed");
  const raw = new Float32Array(
    decode.stdout.buffer,
    decode.stdout.byteOffset,
    decode.stdout.byteLength / 4,
  );
  const frames = raw.length / 2;
  const mix: [Float32Array, Float32Array] = [
    new Float32Array(frames),
    new Float32Array(frames),
  ];
  for (let i = 0; i < frames; i++) {
    mix[0][i] = raw[i * 2];
    mix[1][i] = raw[i * 2 + 1];
  }
  const totalLen = frames;
  const nChunks = Math.max(1, Math.ceil(totalLen / STRIDE));
  const acc: Record<string, [Float32Array, Float32Array]> = {};
  for (const id of STEM_IDS_6) {
    acc[id] = [new Float32Array(totalLen), new Float32Array(totalLen)];
  }
  const weight = new Float32Array(totalLen);
  const chunkBuf = new Float32Array(N_CHANNELS * N_SAMPLES);
  const inputCopy = new Float32Array(N_CHANNELS * N_SAMPLES);
  for (let i = 0; i < nChunks; i++) {
    buildChunkInput(mix, i, STRIDE, N_SAMPLES, chunkBuf);
    inputCopy.set(chunkBuf);
    const inputTensor = new ort.Tensor("float32", inputCopy, [1, N_CHANNELS, N_SAMPLES]);
    const result = await session.run({ mix: inputTensor });
    accumulateChunk(
      result.stems.data as Float32Array,
      STEM_IDS_6,
      acc,
      weight,
      totalLen,
      i,
      STRIDE,
      OVERLAP,
      N_SAMPLES,
    );
    inputTensor.dispose();
    for (const v of Object.values(result)) (v as ort.Tensor).dispose();
  }
  normalizeByWeight(acc, weight, STEM_IDS_6);
  let loud = 0;
  for (const id of STEM_IDS_6) {
    const packed = packF32ToF16(acc[id][0]);
    const rms = stereoRms([acc[id][0], acc[id][1]]);
    if (rms > 0.001) loud++;
    void packed;
  }
  const elapsed = (performance.now() - t0) / 1000;
  const memPeak = process.memoryUsage().rss;
  console.log(
    JSON.stringify(
      {
        elapsedSec: elapsed,
        chunks: nChunks,
        frames: totalLen,
        durationSec: totalLen / SAMPLE_RATE,
        stemsWithEnergy: loud,
        rssMbBefore: mem0 / (1024 * 1024),
        rssMbAfter: memPeak / (1024 * 1024),
      },
      null,
      2,
    ),
  );
  if (loud < 2) throw new Error("Poucas faixas com energia");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});