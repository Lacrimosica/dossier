import { describe, expect, it } from "vitest";

import { inkBounds, inkOnly, signatureFromFields, SIGNATURE_KEY } from "@/lib/signature";

const PNG = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUg==";

describe("the signature", () => {
  it("reads a usable image from the profile fields, and ignores anything else", () => {
    expect(signatureFromFields([{ key: SIGNATURE_KEY, value: PNG }])).toBe(PNG);
    expect(signatureFromFields([{ key: SIGNATURE_KEY, value: "data:image/svg+xml;base64,PHN2Zz4=" }])).toBeNull();
    expect(signatureFromFields([])).toBeNull();
  });

  it("makes paper transparent and keeps the ink", () => {
    const pixels = new Uint8ClampedArray([250, 250, 245, 255, 20, 30, 120, 255]);
    inkOnly(pixels);
    expect(pixels[3]).toBe(0);
    expect(pixels[7]).toBe(255);
    expect([...pixels.slice(4, 7)]).toEqual([20, 30, 120]);
  });

  it("finds the box around the ink, or nothing on a blank pad", () => {
    // A 3×2 image with ink in the middle of the bottom row.
    const pixels = new Uint8ClampedArray(3 * 2 * 4);
    expect(inkBounds(pixels, 3)).toBeNull();
    pixels[(1 * 3 + 1) * 4 + 3] = 255;
    expect(inkBounds(pixels, 3)).toEqual({ x: 1, y: 1, width: 1, height: 1 });
  });
});
