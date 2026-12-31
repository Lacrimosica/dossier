// Downloads the background remover's model and WebAssembly runtime into
// public/photo-model/, so the browser gets them from Dossier and never from a
// CDN (photo-background spec, "Serving the model"). The files aren't on npm:
// IMG.LY publishes them, split into chunks named after their sha256, next to
// a resources.json that lists each file's chunks. Only the files we use are
// fetched (the small quint8 model and the CPU runtime, about 56 MB of the
// package's 285), and each chunk is checked against its name.
//
//   node scripts/fetch-photo-model.mjs           fetch what's missing
//   node scripts/fetch-photo-model.mjs --check   exit 1 if anything is missing
//
// Runs in the image's build stage and when the dev container starts.

import { createHash } from "node:crypto";
import { existsSync } from "node:fs";
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

/** The files src/lib/photo-cutout.ts asks for. */
const KEYS = ["/models/isnet_quint8", "/onnxruntime-web/ort-wasm-simd-threaded.wasm", "/onnxruntime-web/ort-wasm-simd-threaded.mjs"];

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const target = join(root, "public", "photo-model");

// The data's version always matches the library's, so the two can't drift.
// (Read from the file: the package's exports don't include package.json.)
const { version } = JSON.parse(await readFile(join(root, "node_modules", "@imgly", "background-removal", "package.json"), "utf8"));
const base = `https://staticimgly.com/@imgly/background-removal-data/${version}/dist/`;

const check = process.argv.includes("--check");
const sha256 = (bytes) => createHash("sha256").update(bytes).digest("hex");

async function fetchBytes(url) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${url} answered ${response.status}.`);
  return Buffer.from(await response.arrayBuffer());
}

/** resources.json with only our files, from disk when it's there and for this version. */
async function resources() {
  const path = join(target, "resources.json");
  if (existsSync(path)) {
    const saved = JSON.parse(await readFile(path, "utf8"));
    if (saved.version === version) return Object.fromEntries(KEYS.map((key) => [key, saved[key]]));
  }
  if (check) return null;
  const all = JSON.parse((await fetchBytes(`${base}resources.json`)).toString("utf8"));
  return Object.fromEntries(KEYS.map((key) => {
    if (!all[key]) throw new Error(`The background remover ${version} has no ${key}.`);
    return [key, all[key]];
  }));
}

const picked = await resources();
if (!picked) {
  console.error("The background remover's files are missing. Run node scripts/fetch-photo-model.mjs.");
  process.exit(1);
}

await mkdir(target, { recursive: true });
const chunks = Object.values(picked).flatMap((entry) => entry.chunks);
const missing = chunks.filter((chunk) => !existsSync(join(target, chunk.name)));

if (check) {
  if (missing.length) {
    console.error(`${missing.length} of the background remover's files are missing. Run node scripts/fetch-photo-model.mjs.`);
    process.exit(1);
  }
  process.exit(0);
}

for (const [index, chunk] of missing.entries()) {
  if (!/^[0-9a-f]{64}$/.test(chunk.name)) throw new Error(`Unexpected chunk name ${chunk.name}.`);
  const bytes = await fetchBytes(base + chunk.name);
  if (sha256(bytes) !== chunk.hash || chunk.hash !== chunk.name) throw new Error(`Chunk ${chunk.name} doesn't match its hash.`);
  // Written under another name first, so an interrupted run leaves no half file.
  await writeFile(join(target, `${chunk.name}.part`), bytes);
  await rename(join(target, `${chunk.name}.part`), join(target, chunk.name));
  console.log(`Background remover: ${index + 1} of ${missing.length} files.`);
}

// The library looks its files up in resources.json by key, so the version
// (which tells this script when to fetch again) sits beside them. Written
// last, so it only lists files that are there.
await writeFile(join(target, "resources.json"), JSON.stringify({ version, ...picked }));
