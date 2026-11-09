# 01 — Self-hosted background remover

Status: done

Spec: `../spec.md` ("Model", "Serving the model", "CSP", "Threads").

## What

- Add `@imgly/background-removal` and its peer `onnxruntime-web` (the exact version it asks for).
- `scripts/fetch-photo-model.mjs`: reads the library's version from its `package.json`, fetches `resources.json` and only the chunks for `/models/isnet_quint8` and `/onnxruntime-web/ort-wasm-simd-threaded.{wasm,mjs}` into `public/photo-model/`, checks each chunk's sha256 against its name, and skips chunks already there. `--check` exits non-zero when something is missing.
- `public/photo-model/` gitignored. The Dockerfile build stage and the dev `CMD` run the script.
- `src/lib/photo-cutout.ts` (client-only): `removeBackground(src, onProgress)` → a data URL. It loads the library with a dynamic import, uses `publicPath: "/photo-model/"`, `model: "isnet_quint8"`, `device: "cpu"`, outputs WebP, and steps the quality down to fit `PHOTO_MAX_LENGTH`.
- The library runs in a worker (`photo-cutout.worker.ts`), so the pages' CSP only adds `worker-src 'self'`; see the spec's "CSP and the worker".

## Done when

- `csp.test.ts`: `worker-src 'self'` is there, and eval still isn't allowed outside development.
- In a real browser on the dev server, `removeBackground` on a photo returns a transparent WebP with no CSP errors in the console.
