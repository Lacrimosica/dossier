import { describe, expect, it } from "vitest";

import { LanguageLevel } from "@/generated/prisma/enums";

import {
  ageOn,
  BASICS_FIELDS,
  basicsFromFields,
  byStartDateDesc,
  inEntryOrder,
  fieldsFromBasics,
  interestsFromValue,
  filledBasics,
  formatDateRange,
  formatDuration,
  formatLength,
  formatMonthYear,
  formatPeriod,
  LANGUAGE_LEVELS,
  languageLevelLabel,
  profileStrength,
  type DateSpan,
} from "./profile";

const span = (overrides: Partial<DateSpan>): DateSpan => ({
  startYear: null,
  startMonth: null,
  endYear: null,
  endMonth: null,
  current: false,
  ...overrides,
});

describe("language levels", () => {
  it("lists every level with the prototype's labels, Native first", () => {
    expect(LANGUAGE_LEVELS.map((level) => level.label)).toEqual([
      "Native",
      "Fluent (C2)",
      "Advanced (C1)",
      "Upper intermediate (B2)",
      "Intermediate (B1)",
      "Elementary (A2)",
      "Beginner (A1)",
    ]);
    expect(LANGUAGE_LEVELS).toHaveLength(Object.keys(LanguageLevel).length);
    expect(languageLevelLabel(LanguageLevel.B1)).toBe("Intermediate (B1)");
  });
});

describe("dates", () => {
  it("formats a month and year, a year, or nothing", () => {
    expect(formatMonthYear(2021, 3)).toBe("Mar 2021");
    expect(formatMonthYear(2015, 9)).toBe("Sep 2015");
    expect(formatMonthYear(2013, null)).toBe("2013");
    expect(formatMonthYear(null, 5)).toBe("");
  });

  it("formats ranges as in the prototype", () => {
    expect(formatDateRange(span({ startYear: 2021, startMonth: 3, current: true }))).toBe(
      "Mar 2021 – Present",
    );
    expect(
      formatDateRange(span({ startYear: 2015, startMonth: 9, endYear: 2018, endMonth: 5 })),
    ).toBe("Sep 2015 – May 2018");
    expect(formatDateRange(span({ startYear: 2013, endYear: 2015 }))).toBe("2013 – 2015");
    expect(formatDateRange(span({ startYear: 2013 }))).toBe("2013");
    expect(formatDateRange(span({}))).toBe("");
  });

  it("writes dates as a theme's Date format says: month name, numeric month, or the year alone", () => {
    const sepToMay = span({ startYear: 2015, startMonth: 9, endYear: 2018, endMonth: 5 });
    expect(formatDateRange(sepToMay, { format: "NUMERIC" })).toBe("09/2015 – 05/2018");
    expect(formatDateRange(sepToMay, { format: "NUMERIC", locale: "nl" })).toBe("09-2015 – 05-2018");
    expect(formatDateRange(sepToMay, { format: "YEAR" })).toBe("2015 – 2018");
    expect(formatMonthYear(2013, null, { format: "NUMERIC" })).toBe("2013");
    // Both ends the same year read as one.
    expect(formatDateRange(span({ startYear: 2020, startMonth: 2, endYear: 2020, endMonth: 9 }), { format: "YEAR" })).toBe("2020");
  });

  it("tells how long a role lasted, both months counted, up to today while it's ongoing", () => {
    const today = new Date(2026, 10, 9);
    expect(formatLength(span({ startYear: 2015, startMonth: 9, endYear: 2018, endMonth: 5 }))).toBe("2 yrs 9 mths");
    expect(formatLength(span({ startYear: 2020, startMonth: 1, endYear: 2020, endMonth: 12 }))).toBe("1 yr");
    expect(formatLength(span({ startYear: 2026, startMonth: 3, current: true }), { today })).toBe("9 mths");
    expect(formatLength(span({ startYear: 2015, startMonth: 9, endYear: 2018, endMonth: 5 }), { locale: "de" })).toBe("2 J, 9 Mon.");
    // Years alone only count whole years, and say nothing under one.
    expect(formatLength(span({ startYear: 2013, endYear: 2015 }))).toBe("2 yrs");
    expect(formatLength(span({ startYear: 2013, endYear: 2013 }))).toBe("");
    expect(formatLength(span({ startYear: 2013 }))).toBe("");
  });

  it("shows a role's dates, its length, or both, as the theme's Period says", () => {
    const role = span({ startYear: 2015, startMonth: 9, endYear: 2018, endMonth: 5 });
    expect(formatPeriod(role)).toBe("Sep 2015 – May 2018");
    expect(formatPeriod(role, { display: "LENGTH" })).toBe("2 yrs 9 mths");
    expect(formatPeriod(role, { display: "BOTH", format: "YEAR" })).toBe("2015 – 2018 · 2 yrs 9 mths");
    // Without a length to tell, the dates stand in.
    expect(formatPeriod(span({ startYear: 2013 }), { display: "LENGTH" })).toBe("2013");
  });

  it("uses the current flag instead of an end date", () => {
    expect(formatDateRange(span({ startYear: 2021, endYear: 2022, current: true }))).toBe(
      "2021 – Present",
    );
  });

  it("puts a course's length in the document's language", () => {
    expect(formatDuration(" 16 hours ")).toBe("16 hours");
    expect(formatDuration("6 hours", { locale: "de" })).toBe("6 Stunden");
    expect(formatDuration("6h", { locale: "nl" })).toBe("6 uur");
    expect(formatDuration("1,5 Tage", { locale: "en" })).toBe("1.5 days");
    expect(formatDuration("3 Wochen", { locale: "fr" })).toBe("3 semaines");
    expect(formatDuration("1 hrs.", { locale: "en" })).toBe("1 hour");
  });

  it("leaves a course's length as typed when it isn't a number and a unit", () => {
    expect(formatDuration("6 weekend sessions", { locale: "de" })).toBe("6 weekend sessions");
    expect(formatDuration("Two days", { locale: "de" })).toBe("Two days");
    expect(formatDuration("")).toBe("");
  });

  it("formats month names and 'Present' in the document's language", () => {
    expect(
      formatDateRange(span({ startYear: 2021, startMonth: 3, current: true }), {
        locale: "de",
        present: "heute",
      }),
    ).toBe("März 2021 – heute");
  });

  it("writes dates in the locale's own order and digits, in the Gregorian calendar", () => {
    expect(formatDateRange(span({ startYear: 2019, startMonth: 9, endYear: 2021, endMonth: 3 }), { locale: "ja" })).toBe("2019年9月 – 2021年3月");
    expect(formatDateRange(span({ startYear: 2013, endYear: 2015 }), { locale: "zh-Hans" })).toBe("2013年 – 2015年");
    // Persian's own calendar would make September 2021 "Shahrivar 1400".
    expect(formatMonthYear(2021, 9, { locale: "fa" })).toBe("سپتامبر ۲۰۲۱");
  });

  it("orders entries newest first, then by sort, with undated ones last", () => {
    const entries = [
      { id: "fieldnote", ...span({ startYear: 2018, startMonth: 6 }), sort: 0 },
      { id: "undated", ...span({}), sort: 0 },
      { id: "northwind", ...span({ startYear: 2021, startMonth: 3, current: true }), sort: 2 },
      { id: "brik", ...span({ startYear: 2015, startMonth: 9 }), sort: 0 },
      { id: "same-year", ...span({ startYear: 2021, startMonth: 3 }), sort: 1 },
    ];
    expect(entries.sort(byStartDateDesc).map((entry) => entry.id)).toEqual([
      "same-year",
      "northwind",
      "fieldnote",
      "brik",
      "undated",
    ]);
  });
});

describe("basics", () => {
  const empty = {
    name: "", headline: "", email: "", phone: "", dob: "", website: "",
    address: "", city: "", country: "", linkedin: "", summary: "",
  };

  it("counts filled required fields, ignoring whitespace", () => {
    expect(BASICS_FIELDS).toHaveLength(11);
    expect(filledBasics(empty)).toBe(0);
    expect(filledBasics({ ...empty, name: "Jane", email: "jane.doe@example.com", city: "  " })).toBe(2);
  });

  it("computes the age from the date of birth", () => {
    const today = new Date(2026, 8, 28); // 28 September 2026, local time
    expect(ageOn("1992-04-18", today)).toBe(34);
    expect(ageOn("1992-09-28", today)).toBe(34); // birthday today
    expect(ageOn("1992-09-29", today)).toBe(33); // birthday tomorrow
    expect(ageOn("", today)).toBeNull();
    expect(ageOn("2030-01-01", today)).toBeNull();
  });
});

describe("profile strength", () => {
  const basics = Object.fromEntries(BASICS_FIELDS.map((field) => [field, ""])) as Record<(typeof BASICS_FIELDS)[number], string>;
  const none = { basics, experience: 0, education: 0, skills: 0 };
  const required = { ...basics, name: "L", headline: "h", email: "e", city: "c", country: "n", summary: "s" };

  it("weighs the required basics 40, experience 30, education 15 and skills 15", () => {
    expect(profileStrength(none).percent).toBe(0);
    expect(profileStrength({ ...none, experience: 1 }).percent).toBe(30);
    expect(profileStrength({ ...none, basics: required, experience: 3, education: 2, skills: 7 }).percent).toBe(100);
    // 4 of 6 required basics = 26.7 → 27, plus skills 15
    expect(profileStrength({ ...none, basics: { ...basics, name: "L", email: "e", city: "c", summary: "s" }, skills: 1 }).percent).toBe(42);
  });

  it("leaves out the optional basics (#216)", () => {
    const optional = { ...basics, phone: "p", dob: "1992-04-18", website: "w", address: "a", linkedin: "l" };
    expect(profileStrength({ ...none, basics: optional }).percent).toBe(0);
    expect(filledBasics(optional)).toBe(0);
  });

  it("encourages at every level", () => {
    expect(profileStrength(none).hint).toBe("A good start. Experience matters most.");
    expect(profileStrength({ ...none, basics: required, experience: 1 }).hint).toBe(
      "Nice progress. A bit more detail makes tailoring sharper.",
    );
    expect(profileStrength({ ...none, basics: { ...required, summary: "" }, experience: 1, education: 1, skills: 1 }).percent).toBe(93);
    expect(profileStrength({ ...none, basics: { ...required, summary: "" }, experience: 1, education: 1, skills: 1 }).hint).toBe(
      "Looking great. The AI has plenty to work with.",
    );
    expect(profileStrength({ ...none, basics: required, experience: 1, education: 1, skills: 1 }).hint).toBe(
      "All set. The optional sections are there if they help.",
    );
  });
});

describe("stored basics", () => {
  const basics = {
    ...(Object.fromEntries(BASICS_FIELDS.map((field) => [field, ""])) as Record<(typeof BASICS_FIELDS)[number], string>),
    name: "Jane Doe",
    dob: "1992-04-18",
    birthOnResumes: "date" as const,
  };

  it("stores filled-in fields as text and marks empty ones for removal", () => {
    expect(fieldsFromBasics(basics)).toMatchObject({ name: "Jane Doe", dob: "1992-04-18", birthOnResumes: "date", email: null });
    expect(fieldsFromBasics({ ...basics, birthOnResumes: "none" }).birthOnResumes).toBeNull();
  });

  it("reads an old profile's show-age switch as showing the age, and removes it on save", () => {
    expect(basicsFromFields([{ key: "showAge", value: "true" }]).birthOnResumes).toBe("age");
    expect(basicsFromFields([{ key: "showAge", value: "false" }]).birthOnResumes).toBe("none");
    expect(basicsFromFields([{ key: "showAge", value: "true" }, { key: "birthOnResumes", value: "date" }]).birthOnResumes).toBe("date");
    expect(fieldsFromBasics(basics).showAge).toBeNull();
  });

  it("reads them back, with missing keys empty and unknown ones ignored", () => {
    const rows = Object.entries(fieldsFromBasics(basics)).flatMap(([key, value]) => (value === null ? [] : [{ key, value }]));
    expect(basicsFromFields(rows)).toEqual(basics);
    expect(basicsFromFields([{ key: "nickname", value: "Lee" }])).toEqual({ ...basics, name: "", dob: "", birthOnResumes: "none" });
  });
});

describe("inEntryOrder (E4-9)", () => {
  const entry = (id: string, startYear: number | null, sort: number) => ({ id, startYear, startMonth: null, endYear: null, endMonth: null, current: false, sort });
  const entries = [entry("old", 2015, 0), entry("undated", null, 1), entry("new", 2021, 2)];

  it("orders by date, or by the order set by hand, without changing the input", () => {
    expect(inEntryOrder(entries, "date").map((e) => e.id)).toEqual(["new", "old", "undated"]);
    expect(inEntryOrder(entries, "manual").map((e) => e.id)).toEqual(["old", "undated", "new"]);
    expect(entries.map((e) => e.id)).toEqual(["old", "undated", "new"]);
  });
});

describe("interests", () => {
  it("reads one per line, trimmed, without blanks or repeats in any case", () => {
    expect(interestsFromValue("Bouldering\n  \n Chess \nbouldering")).toEqual(["Bouldering", "Chess"]);
    expect(interestsFromValue(undefined)).toEqual([]);
  });
});
