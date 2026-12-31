import { HEADLINE_UNIT, type Unit } from "@/lib/application-data";
import { publicationLabel } from "@/lib/citation";
import { placeOf } from "@/lib/off-resume";
import { resumeCourses, resumePublications, sameName, type ProfileData } from "@/lib/profile";
import { similarBullet } from "@/lib/similar-bullet";
import { skillCategoryLines, withSkill } from "@/lib/skill-groups";
import { GROUP_UNIT_PREFIX, isBulletUnit, isGroupUnit, sameSkills, unitPlace, unitSkills, unitTitle } from "@/lib/unit-text";

// Two applications' tailored resumes side by side, and taking parts of one
// into the other (.scratch/resume-compare). Both are written from the same
// profile, so a part has the same unit id on each and they line up without
// guessing. Nothing here is stored: it's worked out each time it's shown, and
// again when something is taken, against the resumes as they are by then.

/** A stretch of text, marked when the other resume doesn't have it. */
export type Segment = { text: string; changed: boolean };

/** One part as one of the two resumes prints it. */
export type PartSide = {
  /** A role's title or a degree's name; "" for other parts. */
  title: string;
  /** A role's or degree's place, or on the headline the "City, Country" under the name. */
  place: string;
  skills: { name: string; changed: boolean }[];
  /** A line each: a bullet, or a line of the text. */
  lines: Segment[][];
};

/** One bullet, or one skill, language or interest, that only the other resume has. */
export type Piece = {
  text: string;
  /** Reads like a bullet this resume has already, in other words. */
  similar: boolean;
};

/** `here` is the resume that takes parts, `there` the one they come from. */
export type PartStatus = "same" | "different" | "only-here" | "only-there";

export type ComparedPart = {
  unitId: string;
  /** "Summary", or "Designer at Northwind". */
  name: string;
  status: PartStatus;
  here: PartSide | null;
  there: PartSide | null;
  /** What can be added on its own to a part both have. */
  pieces: Piece[];
};

/** Something to take: a whole part, or with `pieces` only those, added to what's there. */
export type Take = { unitId: string; pieces?: string[] };

const LINE_UNITS: Record<string, string> = { summary: "Summary", skills: "Skills", languages: "Languages", interests: "Interests" };
const LIST_UNITS = new Set(["skills", "languages", "interests"]);

/** The items of a skills, languages or interests part, a line per skill group ("Tools: Figma · SQL"); no label outside any. */
function listLines(unitId: string, text: string, profile: ProfileData): { label: string; items: string[] }[] {
  const itemsOf = (line: string) => {
    const split = (separator: RegExp) => line.split(separator).map((item) => item.trim()).filter(Boolean);
    const parts = split(/[·•|;\n]/);
    return parts.length > 1 ? parts : split(/,/);
  };
  if (unitId !== "skills") return [{ label: "", items: itemsOf(text) }];
  return skillCategoryLines(text, groupNames(profile)).map(({ label, skills }) => ({ label, items: itemsOf(skills) }));
}

const groupNames = (profile: ProfileData) => profile.skillGroups.map((group) => group.name);
const listItems = (unitId: string, text: string, profile: ProfileData) => listLines(unitId, text, profile).flatMap((line) => line.items);

/** The skills with one more, under the label the other resume has it under, or else its group in the profile. */
function withSkillFrom(text: string, name: string, there: string, profile: ProfileData): string {
  const label = listLines("skills", there, profile).find((line) => line.items.includes(name))?.label;
  if (label) return withSkill(text, { name, groupId: "there" }, [...profile.skillGroups, { id: "there", name: label }]);
  return withSkill(text, { name, groupId: profile.skills.find((skill) => sameName(skill.name, name))?.groupId ?? null }, profile.skillGroups);
}

const textLines = (text: string) => text.split("\n").map((line) => line.trim()).filter(Boolean);
const has = (lines: readonly string[], line: string) => lines.some((entry) => sameName(entry, line));

/** The words of both texts, each marked when it isn't in the longest run of words they share, in order. */
export function wordDiff(a: string, b: string): [Segment[], Segment[]] {
  const [left, right] = [a.split(/(?<=\s)/), b.split(/(?<=\s)/)];
  const same = (i: number, j: number) => left[i].trim() === right[j].trim();
  // Lengths of the longest common run from each pair of positions on.
  const table = Array.from({ length: left.length + 1 }, () => new Uint16Array(right.length + 1));
  for (let i = left.length - 1; i >= 0; i--) {
    for (let j = right.length - 1; j >= 0; j--) table[i][j] = same(i, j) ? table[i + 1][j + 1] + 1 : Math.max(table[i + 1][j], table[i][j + 1]);
  }
  const result: [Segment[], Segment[]] = [[], []];
  const push = (side: 0 | 1, text: string, changed: boolean) => {
    const last = result[side].at(-1);
    if (last?.changed === changed) last.text += text;
    else if (text) result[side].push({ text, changed });
  };
  let [i, j] = [0, 0];
  while (i < left.length || j < right.length) {
    if (i < left.length && j < right.length && same(i, j)) {
      push(0, left[i++], false);
      push(1, right[j++], false);
    } else if (j >= right.length || (i < left.length && table[i + 1][j] >= table[i][j + 1])) push(0, left[i++], true);
    else push(1, right[j++], true);
  }
  return result;
}

/** The parts a resume prints, by unit id, and what each is called. A part it leaves out, or whose profile entry is gone, isn't there. */
function printedParts(units: readonly Unit[], profile: ProfileData): Map<string, { name: string; unit: Unit }> {
  const parts = new Map<string, { name: string; unit: Unit }>();
  const named = (prefix: string, entries: readonly { id: string }[], id: string) => entries.find((entry) => `${prefix}${entry.id}` === id);
  const joined = (parts: string[], separator: string) => parts.map((part) => part.trim()).filter(Boolean).join(separator);

  const nameOf = (unit: Unit): string | null => {
    const { id } = unit;
    if (Object.hasOwn(LINE_UNITS, id)) return unit.text.trim() ? LINE_UNITS[id] : null;
    const role = profile.experience.find((entry) => `experience:${entry.id}` === id);
    if (role) return (role.careerBreak ? role.role.trim() : joined([role.role, role.company], " at ")) || "Career break";
    const project = profile.projects.find((entry) => `project:${entry.id}` === id);
    if (project) return project.name.trim() || "Untitled project";
    const degree = profile.education.find((entry) => `education:${entry.id}` === id);
    if (degree) return joined([degree.degree, degree.school], ", ") || "Untitled degree";
    if (named("course:", resumeCourses(profile.courses), id)) return unit.label.trim() || "Course";
    if (named("publication:", resumePublications(profile.publications), id)) return unit.text.trim() ? publicationLabel(unit.text) : null;
    return null;
  };

  // A resume without a headline of its own prints the profile's.
  const headline = units.find((unit) => unit.id === HEADLINE_UNIT) ?? { id: HEADLINE_UNIT, label: "Headline", text: profile.basics.headline };
  if (headline.text.trim() || headline.place?.trim()) parts.set(HEADLINE_UNIT, { name: "Headline", unit: headline });
  for (const unit of units) {
    const name = nameOf(unit);
    if (name !== null) parts.set(unit.id, { name, unit });
  }
  // A group's heading is there when one of its roles is: the resume's own, or the profile's name for it.
  for (const group of profile.experienceGroups) {
    if (!profile.experience.some((role) => role.groupId === group.id && parts.has(`experience:${role.id}`))) continue;
    const id = `${GROUP_UNIT_PREFIX}${group.id}`;
    const own = units.find((unit) => unit.id === id);
    const text = own?.text.trim() || group.name.trim();
    if (text) parts.set(id, { name: `${group.name.trim() || "Experience"} heading`, unit: { id, label: own?.label ?? group.name, text } });
  }
  return parts;
}

/** Each part of the two resumes in the order `here` prints them, with the ones only `there` has where they'd go. */
export function compareResumes(here: readonly Unit[], there: readonly Unit[], profile: ProfileData): ComparedPart[] {
  const [mine, theirs] = [printedParts(here, profile), printedParts(there, profile)];
  const order: Unit[] = [HEADLINE_UNIT, ...here.map((unit) => unit.id)].flatMap((id) =>
    mine.has(id) && !isGroupUnit(id) ? [mine.get(id)!.unit] : [],
  );
  // With a headline unit of its own, the list above has it twice.
  const units = [...new Map(order.map((unit) => [unit.id, unit])).values()];
  for (const { unit } of theirs.values()) {
    if (!isGroupUnit(unit.id) && !mine.has(unit.id)) units.splice(placeOf(units, unit.id, profile), 0, unit);
  }
  const headings = [...new Set([...mine.keys(), ...theirs.keys()])].filter((id) => {
    if (!isGroupUnit(id)) return false;
    // The profile's own names on both are no news, and a heading only one has comes and goes with its roles.
    return mine.has(id) && theirs.has(id) && mine.get(id)!.unit.text !== theirs.get(id)!.unit.text;
  });
  const firstRole = units.findIndex((unit) => unit.id.startsWith("experience:"));
  const ids = units.map((unit) => unit.id);
  ids.splice(firstRole < 0 ? ids.length : firstRole, 0, ...headings);

  return ids.map((unitId) => {
    const [a, b] = [mine.get(unitId), theirs.get(unitId)];
    const { name } = (a ?? b)!;
    const [left, right] = sides(a?.unit ?? null, b?.unit ?? null, profile);
    if (!a || !b) return { unitId, name, status: a ? "only-here" : "only-there", here: left, there: right, pieces: [] };
    const same = !isChanged(left!) && !isChanged(right!) && left!.title === right!.title && left!.place === right!.place && sameOrder(a.unit, b.unit, profile);
    return { unitId, name, status: same ? "same" : "different", here: left, there: right, pieces: same ? [] : piecesOf(a.unit, b.unit, profile) };
  });
}

const isChanged = (side: PartSide) => side.skills.some((skill) => skill.changed) || side.lines.some((line) => line.some((segment) => segment.changed));

/** Whether two parts with the same lines and skills have them in the same order too. */
const sameOrder = (a: Unit, b: Unit, profile: ProfileData) =>
  a.text.trim() === b.text.trim() && sameSkills(unitSkills(a, profile) ?? [], unitSkills(b, profile) ?? []);

/** Both sides of a part, with what the other lacks marked. A part only one has is marked nowhere: it's all new. */
function sides(a: Unit | null, b: Unit | null, profile: ProfileData): [PartSide | null, PartSide | null] {
  const skillsOf = (unit: Unit | null) => (unit && unitSkills(unit, profile)) ?? [];
  const prose = a && b && !isBulletUnit(a.id) && !LIST_UNITS.has(a.id) ? wordDiff(a.text.trim(), b.text.trim()) : null;

  const linesOf = (unit: Unit, other: Unit | null, side: 0 | 1): Segment[][] => {
    if (prose) return splitLines(prose[side]);
    if (LIST_UNITS.has(unit.id)) {
      const others = other && listItems(unit.id, other.text, profile);
      return listLines(unit.id, unit.text, profile).map(({ label, items }) => [
        ...(label ? [{ text: `${label}: `, changed: false }] : []),
        ...items.flatMap((item, index) => [
          ...(index > 0 ? [{ text: " · ", changed: false }] : []),
          { text: item, changed: others !== null && !has(others, item) },
        ]),
      ]);
    }
    const theirs = other && textLines(other.text);
    return textLines(unit.text).map((line) => [{ text: line, changed: theirs !== null && !theirs.includes(line) }]);
  };
  const side = (unit: Unit | null, other: Unit | null, index: 0 | 1): PartSide | null =>
    unit && {
      title: unitTitle(unit, profile)?.trim() ?? "",
      place: unitPlace(unit, profile)?.trim() ?? "",
      skills: skillsOf(unit).map((name) => ({ name, changed: other !== null && !has(skillsOf(other), name) })),
      lines: linesOf(unit, other, index),
    };
  return [side(a, b, 0), side(b, a, 1)];
}

/** Segments over several lines, as the segments of each. */
function splitLines(segments: Segment[]): Segment[][] {
  const lines: Segment[][] = [[]];
  for (const { text, changed } of segments) {
    text.split("\n").forEach((part, index) => {
      if (index > 0) lines.push([]);
      if (part) lines.at(-1)!.push({ text: part, changed });
    });
  }
  return lines.filter((line) => line.length > 0);
}

/** The bullets or list items only `there` has. */
function piecesOf(here: Unit, there: Unit, profile: ProfileData): Piece[] {
  if (isBulletUnit(here.id)) {
    const mine = textLines(here.text);
    return textLines(there.text).flatMap((text) => (mine.includes(text) ? [] : [{ text, similar: similarBullet(text, mine) }]));
  }
  if (!LIST_UNITS.has(here.id)) return [];
  const mine = listItems(here.id, here.text, profile);
  return listItems(here.id, there.text, profile).flatMap((text) => (has(mine, text) ? [] : [{ text, similar: false }]));
}

/** What of a part can be taken at all: something the other resume has and this one doesn't, or has differently. */
export const canTake = (part: Pick<ComparedPart, "status">) => part.status === "different" || part.status === "only-there";

/**
 * Takes parts of `there` into `here`, in place, and returns what it wrote:
 * each changed part's id and the text that came over. A part or piece that's
 * no longer different is skipped. Nothing already on the resume goes unless
 * its own part is taken whole, so taking everything still keeps the parts
 * only this resume has.
 */
export function takeParts(here: Unit[], there: readonly Unit[], takes: readonly Take[], profile: ProfileData): { unitId: string; text: string }[] {
  const parts = compareResumes(here, there, profile).filter(canTake);
  return takes.flatMap(({ unitId, pieces }) => {
    const part = parts.find((entry) => entry.unitId === unitId);
    if (!part) return [];
    const at = here.findIndex((unit) => unit.id === unitId);

    if (pieces) {
      const added = part.pieces.map((piece) => piece.text).filter((text) => pieces.includes(text));
      if (added.length === 0 || at < 0) return [];
      const source = there.find((unit) => unit.id === unitId)!;
      here[at].text =
        unitId === "skills"
          ? added.reduce((text, name) => withSkillFrom(text, name, source.text, profile), here[at].text)
          : [here[at].text.trim(), ...added].filter(Boolean).join(isBulletUnit(unitId) ? "\n" : " · ");
      return [{ unitId, text: added.join("\n") }];
    }

    const theirs = there.find((unit) => unit.id === unitId);
    // Printed from the profile over there (a headline or a group's name), so from now on here too.
    if (!theirs) {
      if (at >= 0) here.splice(at, 1);
      return [{ unitId, text: "" }];
    }
    if (at >= 0) here[at] = structuredClone(theirs);
    else here.splice(isGroupUnit(unitId) ? here.length : placeOf(here, unitId, profile), 0, structuredClone(theirs));
    return [{ unitId, text: theirs.text }];
  });
}
