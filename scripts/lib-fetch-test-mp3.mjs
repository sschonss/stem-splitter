import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const out = join(root, "tests/fixtures/test.mp3");
const url = "https://github.com/facebookresearch/demucs/raw/main/test.mp3";

export async function fetchTestMp3() {
  if (existsSync(out)) return out;
  mkdirSync(join(root, "tests/fixtures"), { recursive: true });
  const res = await fetch(url);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  writeFileSync(out, Buffer.from(await res.arrayBuffer()));
  return out;
}