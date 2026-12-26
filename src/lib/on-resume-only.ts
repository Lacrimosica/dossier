import { LanguageLevel } from "@/generated/prisma/enums";
import type { Unit } from "@/lib/application-data";
import type { DocumentLabels } from "@/lib/document-labels";
import { isSpokenLanguage, spokenLanguage } from "@/lib/languages";
import { LANGUAGE_LEVELS, sameName, type ProfileData } from "@/lib/profile";
import type { ProfileChange } from "@/lib/profile-changes";
import { withoutSkillLabels } from "@/lib/skill-groups";
import { projectUnitLabel, roleUnitLabel } from "@/lib/unit-text";

// What a tailored resume has and the profile doesn't (.scratch/profile-backprop):
// the other way round from offResume(). People add skills, languages and
// interests while refining one application, and this offers them back to the
// profile as profile changes, applied only through applyProfileChanges. Like
// offResume it's worked out by comparing the two on every load, so nothing
// links them and nothing needs keeping up to date. Bullets aren't compared:
// tailored bullets are rewrites, so only the person can tell which are new.

/** One thing to offer the profile. `change` is null for a language whose level couldn't be read: the person picks one. */
export type OnResumeItem = {
  /** Stable and lowercased, so an action can work the list out again and find it. */
  key: string;
  /** As it reads on the resume. */
  name: string;
  /** The role or project a skill is attached to on the resume, when it is ("Northwind Logistics role"). */
  place: string | null;
  /** Whether the fact guard marked it on the resume (E6-6): strict mode needs the person's say-so. */
  unverified: boolean;
  change: ProfileChange | null;
};

export type OnResumeOptions = {
  /**
   * Whether the resume is in the profile's language. Interests are words in
   * the resume's language, so they're only offered when it's the same; skill
   * names are mostly names of tools, and languages are matched by code.
   */
  sameLanguage: boolean;
};

/** The parts of a line, split on the separators resumes use. */
const lineParts = (text: string) =>
  text
    .split(/[·•|;\n]/)
    .map((part) => part.trim())
    .filter(Boolean);

/**
 * The names on a line the profile doesn't know. A part with a comma in it
 * that the profile knows whole ("Research, Development") stays whole;
 * otherwise each piece counts, so "Docker, Kubernetes" is two skills and never
 * one called "Docker, Kubernetes".
 */
function unknownNames(text: string, known: readonly string[]): string[] {
  const isKnown = (name: string) => known.some((entry) => sameName(entry, name));
  const seen: string[] = [];
  for (const part of lineParts(text)) {
    if (isKnown(part)) continue;
    const pieces = part.includes(",") ? part.split(",").map((piece) => piece.trim()).filter(Boolean) : [part];
    for (const piece of pieces) if (!isKnown(piece) && !seen.some((name) => sameName(name, piece))) seen.push(piece);
  }
  return seen;
}

/** Whether the fact guard marked this name in the unit. */
const marked = (unit: Unit | undefined, name: string) =>
  (unit?.unverified ?? []).some((word) => sameName(word, name) || name.toLowerCase().includes(word.trim().toLowerCase()));

const CEFR = /\b([ABC][12])\b/i;

/**
 * The level written after a language on the resume ("Inglese: Avanzato (C1)"),
 * in the document's words, the profile's English ones, or as a bare CEFR code;
 * null when it can't be told.
 */
function levelOf(text: string, labels: DocumentLabels): LanguageLevel | null {
  const written = text.trim();
  if (!written) return null;
  const cefr = written.match(CEFR)?.[1].toUpperCase();
  if (cefr && cefr in LanguageLevel) return cefr as LanguageLevel;
  for (const level of Object.values(LanguageLevel)) {
    const english = LANGUAGE_LEVELS.find((entry) => entry.value === level)?.label ?? "";
    if ([labels.levels[level], english, level].some((label) => sameName(label, written))) return level;
  }
  return null;
}

/**
 * What's on the resume and not in the profile, as changes that add it: skills
 * in the Skills line, skills attached to a role or project on this resume
 * that the profile entry lacks, then languages and interests. Each item's
 * change passes checkProfileChanges as it is.
 */
export function onResumeOnly(profile: ProfileData, units: readonly Unit[], labels: DocumentLabels, { sameLanguage }: OnResumeOptions): OnResumeItem[] {
  const items: OnResumeItem[] = [];
  const unitOf = (id: string) => units.find((unit) => unit.id === id);
  const skillNames = profile.skills.map((skill) => skill.name);
  // A skill as the profile spells it, when the profile has it.
  const spelled = (name: string) => skillNames.find((known) => sameName(known, name)) ?? name;

  const skillsLine = unitOf("skills");
  for (const name of unknownNames(withoutSkillLabels(skillsLine?.text ?? "", profile.skillGroups.map((group) => group.name)), skillNames)) {
    items.push({ key: `skill:${name.toLowerCase()}`, name, place: null, unverified: marked(skillsLine, name), change: { kind: "addSkills", names: [name] } });
  }

  // Only a unit's own skills can hold something new: without them it shows the profile entry's.
  for (const unit of units) {
    if (!unit.skills) continue;
    const role = unit.id.startsWith("experience:") ? profile.experience.find((entry) => `experience:${entry.id}` === unit.id) : undefined;
    const project = unit.id.startsWith("project:") ? profile.projects.find((entry) => `project:${entry.id}` === unit.id) : undefined;
    const entry = role ?? project;
    if (!entry) continue;
    const linked = new Set(entry.skillIds);
    const linkedNames = profile.skills.filter((skill) => linked.has(skill.id)).map((skill) => skill.name);
    const seen: string[] = [];
    for (const raw of unit.skills) {
      const name = raw.trim();
      if (!name || linkedNames.some((known) => sameName(known, name)) || seen.some((other) => sameName(other, name))) continue;
      seen.push(name);
      items.push({
        key: `unit-skill:${unit.id}:${name.toLowerCase()}`,
        name,
        place: role ? roleUnitLabel(role) : projectUnitLabel(project!),
        unverified: marked(unit, name),
        change: { kind: "edit", section: role ? "experience" : "projects", id: entry.id, entry: { skills: [spelled(name)] } },
      });
    }
  }

  // Languages are written "Inglese: C1", named in the resume's language, and matched by code.
  const languagesLine = unitOf("languages");
  for (const part of lineParts(languagesLine?.text ?? "")) {
    const [written, ...rest] = part.split(":");
    const name = written.trim();
    if (!name || profile.languages.some((known) => isSpokenLanguage(known, name))) continue;
    const spoken = spokenLanguage(name);
    const key = `language:${(spoken.code ?? spoken.name).toLowerCase()}`;
    if (items.some((item) => item.key === key)) continue;
    const level = levelOf(rest.join(":"), labels);
    items.push({
      key,
      name: part,
      place: null,
      unverified: marked(languagesLine, name),
      change: level ? { kind: "addLanguages", languages: [{ name: spoken.name, level }] } : null,
    });
  }

  if (sameLanguage) {
    const interestsLine = unitOf("interests");
    for (const name of unknownNames(interestsLine?.text ?? "", profile.interests)) {
      items.push({ key: `interest:${name.toLowerCase()}`, name, place: null, unverified: marked(interestsLine, name), change: { kind: "addInterests", names: [name] } });
    }
  }
  return items;
}

/**
 * Whether a document is in the profile's language. The profile has none of
 * its own: Settings → "Base resume language" is how its text is printed, and
 * null there means English, as an application without a language is.
 */
export function inProfileLanguage(documentLanguage: string | null | undefined, resumeLanguage: string | null): boolean {
  const name = (language: string | null | undefined) => (language?.trim() || "English").toLowerCase();
  return name(documentLanguage) === name(resumeLanguage);
}

/**
 * The picked items as few changes as they'll go in: one for skills, one per
 * role or project, one for languages and one for interests, so "Add all"
 * stays well under MAX_CHANGES. A language without a level takes the one
 * picked for it in `levels`, and is left out without one.
 */
export function changesFor(items: readonly OnResumeItem[], levels: Readonly<Record<string, LanguageLevel>> = {}): ProfileChange[] {
  const skills: string[] = [];
  const languages: { name: string; level: LanguageLevel }[] = [];
  const interests: string[] = [];
  const entries = new Map<string, Extract<ProfileChange, { kind: "edit" }>>();
  for (const item of items) {
    const change = item.change;
    if (!change) {
      const level = levels[item.key];
      if (level && item.key.startsWith("language:")) languages.push({ name: spokenLanguage(item.name.split(":")[0].trim()).name, level });
      continue;
    }
    if (change.kind === "addSkills") skills.push(...change.names);
    else if (change.kind === "addLanguages") languages.push(...change.languages);
    else if (change.kind === "addInterests") interests.push(...change.names);
    else if (change.kind === "edit") {
      const key = `${change.section}:${change.id}`;
      const merged = entries.get(key);
      const names = (change.entry as { skills?: string[] }).skills ?? [];
      if (merged) (merged.entry as { skills: string[] }).skills.push(...names);
      else entries.set(key, { ...change, entry: { skills: [...names] } } as Extract<ProfileChange, { kind: "edit" }>);
    }
  }
  return [
    ...(skills.length > 0 ? [{ kind: "addSkills" as const, names: skills }] : []),
    ...entries.values(),
    ...(languages.length > 0 ? [{ kind: "addLanguages" as const, languages }] : []),
    ...(interests.length > 0 ? [{ kind: "addInterests" as const, names: interests }] : []),
  ];
}
