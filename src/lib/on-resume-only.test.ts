import { describe, expect, it } from "vitest";

import { LanguageLevel } from "@/generated/prisma/enums";
import type { Unit } from "@/lib/application-data";
import { demoProfile, demoResumeUnits } from "@/lib/demo-profile";
import { documentLabels, ENGLISH_LABELS } from "@/lib/document-labels";
import { checkProfileChanges } from "@/lib/profile-changes";

import { changesFor, inProfileLanguage, onResumeOnly, type OnResumeItem } from "./on-resume-only";

const profile = demoProfile();
const same = { sameLanguage: true };
const keys = (items: OnResumeItem[]) => items.map((item) => item.key);

/** The demo resume with one unit's text or fields replaced. */
const withUnit = (id: string, fields: Partial<Unit>, units = demoResumeUnits()): Unit[] =>
  units.map((unit) => (unit.id === id ? { ...unit, ...fields } : unit));
const lineOf = (id: string) => demoResumeUnits().find((unit) => unit.id === id)!.text;
const role = profile.experience[0];

describe("onResumeOnly (.scratch/profile-backprop)", () => {
  it("finds nothing on a resume written from the profile", () => {
    expect(onResumeOnly(profile, demoResumeUnits(), ENGLISH_LABELS, same)).toEqual([]);
  });

  it("offers skills typed into the Skills line, matched whole", () => {
    const units = withUnit("skills", { text: `${lineOf("skills")} · Go · ${profile.skills[0].name.toUpperCase()}` });
    const items = onResumeOnly({ ...profile, skills: [...profile.skills, { id: "s-google", name: "Google Analytics", groupId: null }] }, units, ENGLISH_LABELS, same);
    expect(items).toEqual([{ key: "skill:go", name: "Go", place: null, unverified: false, change: { kind: "addSkills", names: ["Go"] } }]);
  });

  it("reads skills in groups or categories without their labels (#280)", () => {
    const [first, second] = profile.skills;
    const units = withUnit("skills", { text: `Tools: ${first.name} · Go\nMethods: ${second.name}, Kanban` });
    expect(keys(onResumeOnly(profile, units, ENGLISH_LABELS, same))).toEqual(["skill:go", "skill:kanban"]);
  });

  it("splits a part on commas unless the profile knows it whole", () => {
    const known = { ...profile, skills: [...profile.skills, { id: "s-rd", name: "Research, Development", groupId: null }] };
    const units = withUnit("skills", { text: "Research, Development · Docker, Kubernetes" });
    const names = onResumeOnly(known, units, ENGLISH_LABELS, same)
      .filter((item) => item.key.startsWith("skill:"))
      .map((item) => item.name);
    expect(names).toEqual(["Docker", "Kubernetes"]);
  });

  it("offers each skill once", () => {
    const units = withUnit("skills", { text: "Go · go; Go" });
    expect(keys(onResumeOnly(profile, units, ENGLISH_LABELS, same))).toEqual(["skill:go"]);
  });

  it("offers a role's own skills its profile entry lacks, as the profile spells them", () => {
    const linked = profile.skills.find((skill) => role.skillIds.includes(skill.id))!;
    const other = profile.skills.find((skill) => !role.skillIds.includes(skill.id))!;
    const units = withUnit(`experience:${role.id}`, { skills: [linked.name, other.name.toLowerCase(), "Kubernetes"] });
    const items = onResumeOnly(profile, units, ENGLISH_LABELS, same);
    expect(items).toEqual([
      {
        key: `unit-skill:experience:${role.id}:${other.name.toLowerCase()}`,
        name: other.name.toLowerCase(),
        place: `${role.company} role`,
        unverified: false,
        change: { kind: "edit", section: "experience", id: role.id, entry: { skills: [other.name] } },
      },
      {
        key: `unit-skill:experience:${role.id}:kubernetes`,
        name: "Kubernetes",
        place: `${role.company} role`,
        unverified: false,
        change: { kind: "edit", section: "experience", id: role.id, entry: { skills: ["Kubernetes"] } },
      },
    ]);
  });

  it("offers a project's own skills too", () => {
    const project = profile.projects[0];
    const units = withUnit(`project:${project.id}`, { skills: ["Rust"] });
    expect(onResumeOnly(profile, units, ENGLISH_LABELS, same).map((item) => item.change)).toEqual([
      { kind: "edit", section: "projects", id: project.id, entry: { skills: ["Rust"] } },
    ]);
  });

  it("has nothing to offer from a unit without its own skills, or whose entry is gone", () => {
    const units = [...demoResumeUnits(), { id: "experience:gone", label: "Gone role", text: "", skills: ["Kubernetes"] }];
    expect(onResumeOnly(profile, units, ENGLISH_LABELS, same)).toEqual([]);
  });

  it("offers a language by its English name, with the level the resume gives", () => {
    const labels = documentLabels("Italian");
    const units = withUnit("languages", { text: "Olandese: Madrelingua · Inglese: Fluente (C2) · Spagnolo: Avanzato (C1)" });
    expect(onResumeOnly(profile, units, labels, same)).toEqual([
      {
        key: "language:es",
        name: "Spagnolo: Avanzato (C1)",
        place: null,
        unverified: false,
        change: { kind: "addLanguages", languages: [{ name: "Spanish", level: LanguageLevel.C1 }] },
      },
    ]);
  });

  it("reads a level in the document's words or the profile's", () => {
    const units = withUnit("languages", { text: "Spanish: Native · Polish: Advanced (C1)" });
    const levels = onResumeOnly(profile, units, ENGLISH_LABELS, same).map((item) => item.change?.kind === "addLanguages" && item.change.languages[0].level);
    expect(levels).toEqual([LanguageLevel.NATIVE, LanguageLevel.C1]);
  });

  it("leaves the level to the person when it can't be read", () => {
    const units = withUnit("languages", { text: "Spanish: some · Polish" });
    expect(onResumeOnly(profile, units, ENGLISH_LABELS, same).map((item) => [item.key, item.change])).toEqual([
      ["language:es", null],
      ["language:pl", null],
    ]);
  });

  it("offers interests only when the resume is in the profile's language", () => {
    const units = withUnit("interests", { text: `${lineOf("interests")} · Bouldering` });
    expect(keys(onResumeOnly(profile, units, ENGLISH_LABELS, same))).toEqual(["interest:bouldering"]);
    expect(onResumeOnly(profile, units, ENGLISH_LABELS, { sameLanguage: false })).toEqual([]);
  });

  it("flags what the fact guard marked on the resume", () => {
    const units = withUnit("skills", { text: "Go · Kubernetes", unverified: ["Kubernetes"] });
    expect(onResumeOnly(profile, units, ENGLISH_LABELS, same).map((item) => [item.name, item.unverified])).toEqual([
      ["Go", false],
      ["Kubernetes", true],
    ]);
  });

  it("gives changes the profile chat's checks accept as they are", () => {
    let units = withUnit("skills", { text: `${lineOf("skills")} · Go` });
    units = withUnit(`experience:${role.id}`, { skills: ["Kubernetes"] }, units);
    units = withUnit("languages", { text: "Spanish: B2" }, units);
    units = withUnit("interests", { text: "Bouldering" }, units);
    const changes = onResumeOnly(profile, units, ENGLISH_LABELS, same).flatMap((item) => (item.change ? [item.change] : []));
    expect(changes).toHaveLength(4);
    expect(checkProfileChanges(profile, changes)).toEqual({ changes, refused: [] });
  });
});

describe("inProfileLanguage", () => {
  it("compares document languages by name, with none meaning English", () => {
    expect(inProfileLanguage("", null)).toBe(true);
    expect(inProfileLanguage("english", null)).toBe(true);
    expect(inProfileLanguage("Italian", null)).toBe(false);
    expect(inProfileLanguage("Italian", "Italian")).toBe(true);
  });
});

describe("changesFor", () => {
  it("puts the picked items in one change per kind and entry, in an order that applies cleanly", () => {
    const project = profile.projects[0];
    let units = withUnit("skills", { text: `${lineOf("skills")} · Go · Rust` });
    units = withUnit(`experience:${role.id}`, { skills: ["Kubernetes", "Terraform"] }, units);
    units = withUnit(`project:${project.id}`, { skills: ["Zig"] }, units);
    units = withUnit("languages", { text: "Spanish: B2 · Polish" }, units);
    units = withUnit("interests", { text: "Bouldering · Chess" }, units);
    const items = onResumeOnly(profile, units, ENGLISH_LABELS, same);
    const changes = changesFor(items, { "language:pl": LanguageLevel.A2 });
    expect(changes).toEqual([
      { kind: "addSkills", names: ["Go", "Rust"] },
      { kind: "edit", section: "experience", id: role.id, entry: { skills: ["Kubernetes", "Terraform"] } },
      { kind: "edit", section: "projects", id: project.id, entry: { skills: ["Zig"] } },
      {
        kind: "addLanguages",
        languages: [
          { name: "Spanish", level: LanguageLevel.B2 },
          { name: "Polish", level: LanguageLevel.A2 },
        ],
      },
      { kind: "addInterests", names: ["Bouldering", "Chess"] },
    ]);
    expect(checkProfileChanges(profile, changes).refused).toEqual([]);
  });

  it("leaves out a language without a level", () => {
    const items = onResumeOnly(profile, withUnit("languages", { text: "Polish" }), ENGLISH_LABELS, same);
    expect(changesFor(items)).toEqual([]);
  });
});
