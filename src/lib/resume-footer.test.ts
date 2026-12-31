import { describe, expect, it } from "vitest";

import { resumeFooter } from "@/lib/resume-footer";
import { legacyFooter } from "@/lib/settings";

const date = new Date(Date.UTC(2026, 10, 13));
const signature = "data:image/png;base64,iVBORw0KGgo=";
const context = { language: "Italian", date, dateFormat: "DAY_MONTH_YEAR" as const, city: "Torino", signature, name: "Jane Doe" };
const version = { ...legacyFooter("Autorizzo."), placeDate: true, signature: true };

describe("the resume footer", () => {
  it("is nothing without a version", () => {
    expect(resumeFooter(null, context)).toBeNull();
  });

  it("writes the place and the date in the resume's language, the profile's city unless one is typed", () => {
    expect(resumeFooter(version, context)).toEqual({ text: "Autorizzo.", placeDate: "Torino, 13 novembre 2026", signature, name: "Jane Doe" });
    expect(resumeFooter({ ...version, place: " Milano " }, context)?.placeDate).toBe("Milano, 13 novembre 2026");
    expect(resumeFooter(version, { ...context, language: null, city: "" })?.placeDate).toBe("13 November 2026");
  });

  it("leaves out what the version doesn't show, and the signature until there is one", () => {
    expect(resumeFooter(legacyFooter("Autorizzo."), context)).toEqual({ text: "Autorizzo.", placeDate: null, signature: null, name: null });
    expect(resumeFooter(version, { ...context, signature: null })).toMatchObject({ signature: null, name: "Jane Doe" });
    expect(resumeFooter({ ...legacyFooter(" "), signature: true }, { ...context, signature: null, name: " " })).toBeNull();
  });
});
