import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const dir = join(root, "public/models");
const models = [
  {
    name: "htdemucs_6s_fp16weights.onnx",
    url: "https://huggingface.co/StemSplitio/htdemucs-6s-onnx/resolve/main/htdemucs_6s_fp16weights.onnx",
  },
  {
    name: "htdemucs_fp16weights.onnx",
    url: "https://huggingface.co/StemSplitio/htdemucs-onnx/resolve/main/htdemucs_fp16weights.onnx",
  },
];

mkdirSync(dir, { recursive: true });

for (const m of models) {
  const out = join(dir, m.name);
  if (existsSync(out)) continue;
  const res = await fetch(m.url);
  if (!res.ok) throw new Error(`${m.name}: HTTP ${res.status}`);
  writeFileSync(out, Buffer.from(await res.arrayBuffer()));
}