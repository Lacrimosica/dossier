import { describe, expect, it } from "vitest";

import { similarBullet } from "./similar-bullet";

const profile = ["Led the redesign of the customer portal, cutting support tickets by 30%", "Built a design system used by 4 product teams"];

describe("similarBullet (.scratch/profile-backprop)", () => {
  it("finds the same bullet whatever its case and punctuation", () => {
    expect(similarBullet("led the redesign of the customer portal — cutting support tickets by 30 %.", profile)).toBe(true);
  });

  it("finds a light rewrite", () => {
    expect(similarBullet("Built the design system used by four product teams", profile)).toBe(true);
  });

  it("doesn't mistake a different point for one", () => {
    expect(similarBullet("Ran weekly user interviews with small business owners", profile)).toBe(false);
    expect(similarBullet("Built a mobile app", profile)).toBe(false);
  });

  it("finds nothing in an empty line or an entry without bullets", () => {
    expect(similarBullet("  ", profile)).toBe(false);
    expect(similarBullet("Built a design system", [])).toBe(false);
  });
});
