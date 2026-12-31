// Removes the profile photo's background in the browser (photo-background
// spec). The model and its WebAssembly runtime come from Dossier itself
// (public/photo-model/, fetched by scripts/fetch-photo-model.mjs), so the
// photo never leaves the device and nothing is asked of a CDN. The model runs
// in a worker (photo-cutout.worker.ts says why), which also keeps its code
// out of the profile page's bundle.

import { PHOTO_HEIGHT, PHOTO_MAX_LENGTH, PHOTO_WIDTH } from "@/lib/photo";

import type { CutoutMessage, CutoutRequest } from "./photo-cutout.worker";

/** Where the background remover is: the first run downloads its model (with a share done), then it cuts. */
export type CutoutProgress = { stage: "download"; done: number } | { stage: "cutting" };

/** Why there's no cutout: the model couldn't load or run, or the result is too big to keep. */
export class CutoutError extends Error {
  constructor(readonly reason: "failed" | "too-big", options?: ErrorOptions) {
    super(reason, options);
  }
}

/** The quality steps a WebP cutout tries before giving up on fitting. */
const QUALITIES = [0.85, 0.7, 0.55];

/**
 * The photo with a transparent background, as a WebP data URL at the stored
 * size (PNG on browsers that can't make WebP). Throws CutoutError. Aborting
 * stops the worker, so a closed dialog doesn't keep the CPU busy.
 */
export async function removeBackground(src: string, onProgress: (progress: CutoutProgress) => void = () => {}, signal?: AbortSignal): Promise<string> {
  const cut = await new Promise<Blob>((resolve, reject) => {
    const worker = new Worker(new URL("./photo-cutout.worker.ts", import.meta.url), { type: "module" });
    const stop = (error: unknown) => {
      worker.terminate();
      reject(error);
    };
    signal?.addEventListener("abort", () => stop(signal.reason), { once: true });
    worker.onerror = (event) => stop(new CutoutError("failed", { cause: event.message }));
    worker.onmessage = ({ data }: MessageEvent<CutoutMessage>) => {
      if (data.type === "download") onProgress({ stage: "download", done: data.done });
      else if (data.type === "cutting") onProgress({ stage: "cutting" });
      else if (data.type === "done") {
        worker.terminate();
        resolve(data.cutout);
      } else {
        // The library's words, for whoever opens the console: nothing about the photo.
        console.warn(`The background remover failed: ${data.message}`);
        stop(new CutoutError("failed", { cause: data.message }));
      }
    };
    const request: CutoutRequest = { photo: dataUrlToBlob(src), publicPath: new URL("/photo-model/", window.location.origin).href };
    worker.postMessage(request);
  });
  return encode(await createImageBitmap(cut));
}

/** The photo's bytes, without fetch(): the CSP's connect-src doesn't allow data: URLs. */
function dataUrlToBlob(src: string): Blob {
  const [head, base64] = src.split(",");
  const type = /^data:([^;]+)/.exec(head)?.[1] ?? "image/jpeg";
  return new Blob([Uint8Array.from(atob(base64), (char) => char.charCodeAt(0))], { type });
}

/** The cutout at the stored size, at the best WebP quality that fits. */
function encode(image: ImageBitmap): string {
  const canvas = document.createElement("canvas");
  canvas.width = PHOTO_WIDTH;
  canvas.height = PHOTO_HEIGHT;
  const context = canvas.getContext("2d")!;
  context.imageSmoothingQuality = "high";
  context.drawImage(image, 0, 0, PHOTO_WIDTH, PHOTO_HEIGHT);
  image.close();
  for (const quality of QUALITIES) {
    // Safari can't encode WebP and gives PNG, which ignores the quality.
    const url = canvas.toDataURL("image/webp", quality);
    if (url.length <= PHOTO_MAX_LENGTH) return url;
    if (!url.startsWith("data:image/webp")) break;
  }
  throw new CutoutError("too-big");
}
