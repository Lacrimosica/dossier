import { describe, expect, it } from "vitest";

import { parseThemeFile, themeFile, themeFileName } from "./theme-file";
import { BUILT_IN_THEMES } from "./themes";

const editorial = BUILT_IN_THEMES[0];

describe("theme files (E5-7)", () => {
  it("exports the look without ids, and reads it back", () => {
    const file = themeFile({ ...editorial, name: "Quiet green", accent: "#1F6F5C" });
    expect(file).toEqual({
      format: "dossier-theme",
      version: 8,
      theme: expect.not.objectContaining({ id: expect.anything() }),
    });
    const read = parseThemeFile(JSON.parse(JSON.stringify(file)));
    expect(read).toEqual({ ok: true, theme: { ...file.theme, accent: "#1f6f5c" } });
  });

  it("keeps the header, sidebar and date styles", () => {
    const atlas = BUILT_IN_THEMES.find((theme) => theme.id === "atlas")!;
    expect(parseThemeFile(themeFile({ ...atlas, sidebarStyle: "TINTED" }))).toMatchObject({
      ok: true,
      theme: { headFont: "LIBRE_CASLON", headerStyle: "BANNER", sidebarStyle: "TINTED", dateStyle: "TIMELINE" },
    });
  });

  it("reads version 1 files, which have no header, sidebar or date style, with the defaults", () => {
    const { name, headFont, bodyFont, accent, layout, align, headingStyle, density } = editorial;
    const look = { name, headFont, bodyFont, accent, layout, align, headingStyle, density };
    expect(parseThemeFile({ format: "dossier-theme", version: 1, theme: look })).toEqual({
      ok: true,
      theme: { ...look, headerStyle: "PLAIN", sidebarStyle: "PLAIN", dateStyle: "INLINE", dateFormat: "MONTH_YEAR", periodDisplay: "DATES", photoShape: "CIRCLE", photoPosition: "HEADER_END", photoBackground: "ORIGINAL", courseColumns: "ONE", educationColumns: "ONE", markerStyle: "NONE", markerScope: "SECTIONS" },
    });
  });

  it("keeps the photo's shape and position, and reads version 2 files without them with the defaults (#224)", () => {
    const modern = BUILT_IN_THEMES.find((theme) => theme.id === "modern")!;
    expect(parseThemeFile(themeFile({ ...modern, photoShape: "PORTRAIT" }))).toMatchObject({
      ok: true,
      theme: { photoShape: "PORTRAIT", photoPosition: "SIDEBAR" },
    });
    const { photoShape, photoPosition, ...look } = themeFile(modern).theme;
    expect([photoShape, photoPosition]).toEqual(["ROUNDED", "SIDEBAR"]);
    expect(parseThemeFile({ format: "dossier-theme", version: 2, theme: look })).toEqual({
      ok: true,
      theme: { ...look, photoShape: "CIRCLE", photoPosition: "HEADER_END" },
    });
  });

  it("keeps courses in two columns, and reads version 3 files without the setting as one column", () => {
    expect(parseThemeFile(themeFile({ ...editorial, courseColumns: "TWO" }))).toMatchObject({ ok: true, theme: { courseColumns: "TWO" } });
    const { courseColumns, ...look } = themeFile(editorial).theme;
    expect(courseColumns).toBe("ONE");
    expect(parseThemeFile({ format: "dossier-theme", version: 3, theme: look })).toEqual({ ok: true, theme: { ...look, courseColumns: "ONE" } });
  });

  it("keeps the block markers, and reads version 4 files without them as none", () => {
    expect(parseThemeFile(themeFile({ ...editorial, markerStyle: "LINE", markerScope: "MULTI_ROLE" }))).toMatchObject({ ok: true, theme: { markerStyle: "LINE", markerScope: "MULTI_ROLE" } });
    const { markerStyle, markerScope, ...look } = themeFile(editorial).theme;
    expect([markerStyle, markerScope]).toEqual(["NONE", "SECTIONS"]);
    expect(parseThemeFile({ format: "dossier-theme", version: 4, theme: look })).toEqual({ ok: true, theme: { ...look, markerStyle: "NONE", markerScope: "SECTIONS" } });
  });

  it("keeps degrees in two columns, and reads version 5 files without the setting as one column", () => {
    expect(parseThemeFile(themeFile({ ...editorial, educationColumns: "TWO" }))).toMatchObject({ ok: true, theme: { educationColumns: "TWO" } });
    const { educationColumns, ...look } = themeFile(editorial).theme;
    expect(educationColumns).toBe("ONE");
    expect(parseThemeFile({ format: "dossier-theme", version: 5, theme: look })).toEqual({ ok: true, theme: { ...look, educationColumns: "ONE" } });
  });

  it("keeps the photo's background, and reads version 6 files without it as the photo as taken (photo-background spec)", () => {
    expect(parseThemeFile(themeFile({ ...editorial, photoBackground: "WHITE" }))).toMatchObject({ ok: true, theme: { photoBackground: "WHITE" } });
    const { photoBackground, ...look } = themeFile(editorial).theme;
    expect(photoBackground).toBe("ORIGINAL");
    expect(parseThemeFile({ format: "dossier-theme", version: 6, theme: look })).toEqual({ ok: true, theme: { ...look, photoBackground: "ORIGINAL" } });
  });

  it("keeps the date format and period, and reads version 7 files without them as months and dates", () => {
    expect(parseThemeFile(themeFile({ ...editorial, dateFormat: "NUMERIC", periodDisplay: "LENGTH" }))).toMatchObject({
      ok: true,
      theme: { dateFormat: "NUMERIC", periodDisplay: "LENGTH" },
    });
    const { dateFormat, periodDisplay, ...look } = themeFile(editorial).theme;
    expect([dateFormat, periodDisplay]).toEqual(["MONTH_YEAR", "DATES"]);
    expect(parseThemeFile({ format: "dossier-theme", version: 7, theme: look })).toEqual({ ok: true, theme: { ...look, dateFormat: "MONTH_YEAR", periodDisplay: "DATES" } });
  });

  it("refuses other files, newer versions, unknown fonts and bad colors, in plain words", () => {
    const file = themeFile(editorial);
    expect(parseThemeFile({ hello: "world" })).toEqual({ ok: false, error: "That file isn't a Dossier theme." });
    expect(parseThemeFile(null)).toEqual({ ok: false, error: "That file isn't a Dossier theme." });
    expect(parseThemeFile({ ...file, version: 9 })).toEqual({ ok: false, error: "That theme comes from a newer version of Dossier. Update this server first." });
    expect(parseThemeFile({ ...file, theme: { ...file.theme, headFont: "COMIC_SANS" } })).toEqual({
      ok: false,
      error: "That theme uses a font Dossier doesn't have (COMIC_SANS).",
    });
    expect(parseThemeFile({ ...file, theme: { ...file.theme, accent: "green" } })).toEqual({ ok: false, error: "That theme file is damaged (theme.accent)." });
  });

  it("names the file after the theme, safely", () => {
    expect(themeFileName({ name: "Quiet green" })).toBe("Quiet green.dossier-theme.json");
    expect(themeFileName({ name: 'A/B: "best"' })).toBe("A B best.dossier-theme.json");
    expect(themeFileName({ name: "   " })).toBe("Theme.dossier-theme.json");
  });
});
