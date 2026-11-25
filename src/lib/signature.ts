// The signature under a resume's footer: drawn or uploaded in Settings →
// Documents, and kept as a transparent PNG data URL in the ProfileField
// table beside the photo, so exports, backups and Delete everything cover it
// like the rest of the profile. It's only ever drawn on resumes: never sent
// to the AI.

import { isPhotoDataUrl } from "@/lib/photo";

export const SIGNATURE_KEY = "signature";

/** The stored signature's largest size in pixels: sharp at about 5 cm wide on paper. */
export const SIGNATURE_WIDTH = 600;
export const SIGNATURE_HEIGHT = 200;

/** The longest data URL accepted, like the photo's. */
export const SIGNATURE_MAX_LENGTH = 300_000;

/** Whether a value is a signature Dossier draws: a PNG, JPEG or WebP data URL that really is one, and not too big. */
export const isSignatureDataUrl = (value: string) => value.length <= SIGNATURE_MAX_LENGTH && isPhotoDataUrl(value);

/** The signature from ProfileField rows, or null without a usable one. */
export function signatureFromFields(rows: readonly { key: string; value: string }[]): string | null {
  const value = rows.find((row) => row.key === SIGNATURE_KEY)?.value;
  return value && isSignatureDataUrl(value) ? value : null;
}

/** Pixels lighter than this count as paper when an uploaded signature is cleaned up. */
const PAPER = 215;

/**
 * Turns a photo or scan of a signature into ink on nothing: the paper
 * becomes transparent and the ink keeps its colour, fading out at its edges
 * so it doesn't look cut out. A signature drawn on the pad is already like
 * that. Works on RGBA pixels in place.
 */
export function inkOnly(pixels: Uint8ClampedArray): void {
  for (let index = 0; index < pixels.length; index += 4) {
    const light = 0.299 * pixels[index] + 0.587 * pixels[index + 1] + 0.114 * pixels[index + 2];
    const ink = light >= PAPER ? 0 : Math.min(1, (PAPER - light) / 80);
    pixels[index + 3] = Math.round(pixels[index + 3] * ink);
  }
}

/**
 * The smallest box around a signature's visible pixels, in an image `width`
 * pixels wide, or null when it's blank. The stored signature is cropped to it,
 * so it sits where the footer puts it rather than wherever it was drawn.
 */
export function inkBounds(pixels: Uint8ClampedArray, width: number): { x: number; y: number; width: number; height: number } | null {
  const height = pixels.length / 4 / width;
  let [left, top, right, bottom] = [width, height, -1, -1];
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (pixels[(y * width + x) * 4 + 3] < 16) continue;
      left = Math.min(left, x);
      right = Math.max(right, x);
      top = Math.min(top, y);
      bottom = Math.max(bottom, y);
    }
  }
  return right < 0 ? null : { x: left, y: top, width: right - left + 1, height: bottom - top + 1 };
}
