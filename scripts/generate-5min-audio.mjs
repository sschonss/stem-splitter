import { existsSync, mkdirSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";
import { fetchTestMp3 } from "./lib-fetch-test-mp3.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const out = join(root, "tests/fixtures/test-5min.mp3");

async function main() {
  if (existsSync(out)) return;
  const source = await fetchTestMp3();
  mkdirSync(join(root, "tests/fixtures"), { recursive: true });
  const r = spawnSync(
    "ffmpeg",
    [
      "-y",
      "-stream_loop",
      "-1",
      "-i",
      source,
      "-t",
      "300",
      "-c:a",
      "libmp3lame",
      "-q:a",
      "4",
      out,
    ],
    { stdio: "inherit" },
  );
  if (r.status !== 0) throw new Error("ffmpeg falhou ao gerar test-5min.mp3");
}

main();