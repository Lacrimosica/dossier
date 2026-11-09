// The background remover's own thread (photo-background spec). Two reasons:
// the model takes seconds of CPU, which would freeze the page, and its
// ndarray dependency builds functions from strings, which the pages' CSP
// rightly forbids. A worker loaded from /_next/static/ gets its own policy
// (none: the proxy doesn't touch static files), so the eval stays in here.

import { removeBackground } from "@imgly/background-removal";

/** What the page sends: the photo, and where the model is. */
export type CutoutRequest = { photo: Blob; publicPath: string };
/** What the worker answers, as it goes. */
export type CutoutMessage = { type: "download"; done: number } | { type: "cutting" } | { type: "done"; cutout: Blob } | { type: "failed"; message: string };

const post = (message: CutoutMessage) => self.postMessage(message);

self.onmessage = async ({ data }: MessageEvent<CutoutRequest>) => {
  const downloads = new Map<string, [number, number]>();
  try {
    const cutout = await removeBackground(data.photo, {
      publicPath: data.publicPath,
      model: "isnet_quint8",
      // The WebGPU runtime is another 23 MB, and the CPU takes a few seconds for one photo.
      device: "cpu",
      output: { format: "image/png" },
      progress: (key, current, total) => {
        if (!key.startsWith("fetch:")) return post({ type: "cutting" });
        downloads.set(key, [current, total]);
        const [sum, of] = [...downloads.values()].reduce(([a, b], [c, d]) => [a + c, b + d], [0, 0]);
        post({ type: "download", done: of ? sum / of : 0 });
      },
    });
    post({ type: "done", cutout });
  } catch (error) {
    // The library's own words, for the console: nothing about the photo.
    post({ type: "failed", message: error instanceof Error ? error.message : String(error) });
  }
};
