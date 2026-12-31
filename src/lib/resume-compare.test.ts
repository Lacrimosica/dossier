import { describe, expect, it } from "vitest";

import type { Unit } from "@/lib/application-data";
import { demoProfile, demoResumeUnits } from "@/lib/demo-profile";

import { compareResumes, takeParts, wordDiff } from "./resume-compare";

const profile = demoProfile();
const [first, second] = profile.experience;
const role = `experience:${first.id}`;
const unit = (id: string, text: string, more: Partial<Unit> = {}): Unit => ({ id, label: id, text, ...more });
const part = (here: Unit[], there: Unit[], id: string, using = profile) => compareResumes(here, there, using).find((entry) => entry.unitId === id);
/** The text one side marks as its own. */
const marked = (lines: { text: string; changed: boolean }[][]) => lines.flat().filter((segment) => segment.changed).map((segment) => segment.text.trim());

describe("wordDiff", () => {
  it("marks the words each text has alone, and keeps every character", () => {
    const [a, b] = wordDiff("Calm tools for complex work", "Calm products for very complex work");
    expect(a.filter((segment) => segment.changed)).toEqual([{ text: "tools ", changed: true }]);
    expect(b.filter((segment) => segment.changed).map((segment) => segment.text)).toEqual(["products ", "very "]);
    expect(b.map((segment) => segment.text).join("")).toBe("Calm products for very complex work");
  });

  it("copes with an empty side", () => {
    expect(wordDiff("", "New")[1]).toEqual([{ text: "New", changed: true }]);
  });
});

describe("compareResumes", () => {
  it("finds a resume the same as itself", () => {
    expect(compareResumes(demoResumeUnits(), demoResumeUnits(), profile).every((entry) => entry.status === "same")).toBe(true);
  });

  it("tells shared bullets from different ones, and offers those the other has", () => {
    const found = part([unit(role, "Led the portal\nRan the research")], [unit(role, "Led the portal\nRan all the research\nHired two people")], role)!;
    expect(found.status).toBe("different");
    expect(marked(found.here!.lines)).toEqual(["Ran the research"]);
    expect(found.pieces).toEqual([
      { text: "Ran all the research", similar: true },
      { text: "Hired two people", similar: false },
    ]);
  });

  it("lists items whatever their case, and under skill groups too", () => {
    expect(part([unit("skills", "Figma · SQL")], [unit("skills", "figma · Python")], "skills")!.pieces).toEqual([{ text: "Python", similar: false }]);
    expect(part([unit("skills", "Figma")], [unit("skills", "Design: Figma\nData: Python")], "skills")).toMatchObject({
      here: { lines: [[{ text: "Figma", changed: false }]] },
      there: { lines: [[{ text: "Design: ", changed: false }, { text: "Figma", changed: false }], [{ text: "Data: ", changed: false }, { text: "Python", changed: true }]] },
      pieces: [{ text: "Python", similar: false }],
    });
  });

  it("compares a role's own title, place and skills with the profile's the other prints", () => {
    const plain = [unit(role, "Led")];
    expect(part(plain, [unit(role, "Led", { title: first.role, place: first.location })], role)!.status).toBe("same");
    for (const own of [{ title: "Produktdesigner" }, { place: "Mailand" }, { skills: ["COBOL"] }]) {
      expect(part(plain, [unit(role, "Led", own)], role)!.status).toBe("different");
    }
  });

  it("puts a part only the other has where it would go, and skips what neither prints", () => {
    const here = [unit("summary", "Hi"), unit(`experience:${second.id}`, "B"), unit("skills", " ")];
    const there = [unit(role, "A"), unit("experience:gone", "X")];
    expect(compareResumes(here, there, profile).map((entry) => [entry.unitId, entry.status])).toEqual([
      ["headline", "same"],
      ["summary", "only-here"],
      [role, "only-there"],
      [`experience:${second.id}`, "only-here"],
    ]);
  });

  it("shows a group's heading only when the two have it differently", () => {
    const grouped = { ...profile, experienceGroups: [{ id: "g", name: "Design" }], experience: [{ ...first, groupId: "g" }] } as typeof profile;
    expect(part([unit(role, "A")], [unit(role, "A")], "group:g", grouped)).toBeUndefined();
    const translated = [unit(role, "A"), unit("group:g", "Gestaltung")];
    expect(part([unit(role, "A")], translated, "group:g", grouped)).toMatchObject({ status: "different" });
    // Taking the profile's own name drops the heading, so a rename still shows.
    expect(takeParts(translated, [unit(role, "A")], [{ unitId: "group:g" }], grouped)).toHaveLength(1);
    expect(translated.map((entry) => entry.id)).toEqual([role]);
  });
});

describe("takeParts", () => {
  it("replaces one part and leaves the others and the source alone", () => {
    const here = [unit("summary", "Mine"), unit(role, "Led")];
    const there = [unit("summary", "Theirs"), unit(role, "Built", { title: "Lead" })];
    expect(takeParts(here, there, [{ unitId: role }], profile)).toEqual([{ unitId: role, text: "Built" }]);
    expect(here).toEqual([unit("summary", "Mine"), unit(role, "Built", { title: "Lead" })]);
    here[1].text = "Changed";
    expect(there[1].text).toBe("Built");
  });

  it("adds single bullets and skills after what's there", () => {
    const here = [unit(role, "Led"), unit("skills", "Figma")];
    const there = [unit(role, "Built\nHired"), unit("skills", "Figma · SQL · Python")];
    takeParts(here, there, [{ unitId: role, pieces: ["Hired", "Not there"] }, { unitId: "skills", pieces: ["SQL"] }], profile);
    expect(here.map((entry) => entry.text)).toEqual(["Led\nHired", "Figma · SQL"]);
  });

  it("adds a skill to its group's line, or a new one", () => {
    const skills = (mine: string, theirs: string, piece: string) => {
      const here = [unit("skills", mine)];
      takeParts(here, [unit("skills", theirs)], [{ unitId: "skills", pieces: [piece] }], profile);
      return here[0].text;
    };
    expect(skills("Design: Figma\nData: SQL", "Data: SQL · Python", "Python")).toBe("Design: Figma\nData: SQL · Python");
    expect(skills("Design: Figma", "Data: Python", "Python")).toBe("Design: Figma\nData: Python");
    expect(skills("Figma", "Data: Python", "Python")).toBe("Figma · Python");
    expect(skills("Design: Figma", "Python", "Python")).toBe("Design: Figma\nPython");
  });

  it("makes the two agree when everything is taken, keeping what only this one has", () => {
    const here = [unit("headline", "", {}), unit("summary", "Mine"), unit("interests", "Chess")];
    const there = [unit("headline", "Designer"), unit("summary", "Theirs"), unit(role, "A"), unit("skills", "SQL")];
    const takes = compareResumes(here, there, profile).map(({ unitId }) => ({ unitId }));
    takeParts(here, there, takes, profile);
    expect(here.map((entry) => entry.id)).toEqual(["headline", "summary", role, "skills", "interests"]);
    expect(compareResumes(here, there, profile).filter((entry) => entry.status !== "same").map((entry) => entry.unitId)).toEqual(["interests"]);
  });

  it("skips what's the same, only here or unknown", () => {
    const here = [unit("summary", "Same"), unit("interests", "Chess")];
    expect(takeParts(here, [unit("summary", "Same")], [{ unitId: "summary" }, { unitId: "interests" }, { unitId: "nope" }], profile)).toEqual([]);
    expect(here).toHaveLength(2);
  });
});
