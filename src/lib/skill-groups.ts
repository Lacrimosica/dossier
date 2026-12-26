import { sameName, type SkillGroupItem, type SkillItem } from "@/lib/profile";

// Skill groups on resumes (#280, .scratch/skill-groups): resumes print one
// labelled line per group ("Technical SEO: Crawl budget · Log analysis"), and
// the skills without a group on a last line of their own. The Skills unit
// stays text, a line per group, so it can be edited like any other part of a
// resume, and the Refine chat can write categories of its own the same way.

type Groups = readonly Pick<SkillGroupItem, "id" | "name">[];
type GroupedSkill = Pick<SkillItem, "name" | "groupId">;

/** The group a skill is printed under, or null: without one, or with one that's gone or has no name to print. */
function printedGroup(skill: GroupedSkill, groups: Groups) {
  const group = groups.find(({ id }) => id === skill.groupId);
  return group?.name.trim() ? group : null;
}

/** Skills as Profile → Skills shows them: group by group in the groups' order, then those without one. */
export function inGroups<T extends GroupedSkill>(skills: readonly T[], groups: Groups): T[] {
  return [...groups.map((group) => group.id), null].flatMap((id) => skills.filter((skill) => (printedGroup(skill, groups)?.id ?? null) === id));
}

/**
 * The Skills unit: a line per group, each where its first skill comes, so a
 * tailored resume leads with the group that matters most ("Tools: Figma ·
 * Ahrefs"), then a line without a label for the skills in no group.
 */
export function skillsText(skills: readonly GroupedSkill[], groups: Groups): string {
  const lines = new Map<string, { label: string; names: string[] }>();
  const loose: string[] = [];
  for (const skill of skills) {
    const group = printedGroup(skill, groups);
    if (!group) {
      loose.push(skill.name);
      continue;
    }
    const line = lines.get(group.id) ?? { label: group.name.trim(), names: [] };
    line.names.push(skill.name);
    lines.set(group.id, line);
  }
  return [...[...lines.values()].map(({ label, names }) => `${label}: ${names.join(SEPARATOR)}`), ...(loose.length > 0 ? [loose.join(SEPARATOR)] : [])].join("\n");
}

const SEPARATOR = " · ";

/** One line of a skills section in categories: "Backend" and "TypeScript, NestJS"; no label for skills outside any. */
export type SkillLine = { label: string; skills: string };

// A label is a few words before a colon: long enough for "Sala e banco" or
// "Cloud & DevOps", short enough that a sentence with a colon in it isn't one.
const LABELLED = /^([^:,·;|]{1,60}):\s*(.*)$/u;
// Where a line holding several categories starts the next: after ". ", "; ",
// " · " or " | ", before a label and its colon. The Refine chat is asked for a
// line each, but a model, or a person typing in a hurry, often runs them on.
const NEXT_CATEGORY = /(?:[.;]\s+|\s+[·|]\s+)(?=[^:,.;·|]{1,60}:\s)/u;

/**
 * The skills section's text as lines, a category to a line, each led by its
 * label: "Backend: TypeScript, NestJS" on its own line, or run on after the
 * last category's ". ". Bullet characters and a closing full stop go; a line
 * without a label stays one, for skills outside any category. Text with no
 * labels at all comes back as its lines unchanged, so the switch on a plain
 * list changes nothing but its line breaks. `groupNames` are the profile's
 * groups, whose names are labels even with a comma in them ("Sales, marketing").
 */
export function skillCategoryLines(text: string, groupNames: readonly string[] = []): SkillLine[] {
  const known = groupNames.map((name) => name.trim()).filter(Boolean).toSorted((a, b) => b.length - a.length);
  const clean = (line: string) => line.trim().replace(/^[-•*–]\s+/u, "").replace(/\.$/u, "").trim();
  return text.split("\n").flatMap((line) => {
    const label = known.find((name) => clean(line).startsWith(`${name}: `));
    // What follows a group's name may still run on into another category.
    const [first, ...rest] = (label ? clean(line).slice(label.length + 1) : line).split(NEXT_CATEGORY);
    const start = label && clean(first) ? [{ label, skills: clean(first) }] : categoryLine(clean(first));
    return [...start, ...rest.flatMap((part) => categoryLine(clean(part)))];
  });
}

function categoryLine(line: string): SkillLine[] {
  if (!line) return [];
  const match = LABELLED.exec(line);
  return [match && match[2].trim() ? { label: match[1].trim(), skills: match[2].trim() } : { label: "", skills: line }];
}

/** Whether the Skills unit's text has a line led by a label. */
export const hasSkillLabels = (text: string, groupNames: readonly string[] = []) => skillCategoryLines(text, groupNames).some((line) => line.label !== "");

/** The Skills unit without its labels, for finding skills in it: a group called "Cloud" isn't the skill "Cloud". */
export const withoutSkillLabels = (text: string, groupNames: readonly string[] = []) =>
  skillCategoryLines(text, groupNames)
    .map((line) => line.skills)
    .join("\n");

/** The skills named in the Skills unit, without the labels. */
export function skillNamesIn(text: string, groupNames: readonly string[] = []): string[] {
  return withoutSkillLabels(text, groupNames)
    .split(/\n| · /)
    .map((name) => name.trim())
    .filter(Boolean);
}

/**
 * The Skills unit with one more skill: on its group's line, or on a new one
 * before the skills without a group. Text without labels, such as a resume
 * tailored before there were groups, stays the one list it is.
 */
export function withSkill(text: string, skill: GroupedSkill, groups: Groups): string {
  const written = text.trim();
  if (!written) return skillsText([skill], groups);
  const names = groups.map((group) => group.name);
  if (!hasSkillLabels(written, names)) return `${written}${SEPARATOR}${skill.name}`;
  const label = printedGroup(skill, groups)?.name.trim() ?? "";
  const lines = skillCategoryLines(written, names);
  const at = lines.findLastIndex((line) => (label ? sameName(line.label, label) : line.label === ""));
  if (at >= 0) lines[at] = { ...lines[at], skills: `${lines[at].skills}${SEPARATOR}${skill.name}` };
  else {
    const loose = lines.findIndex((line) => line.label === "");
    lines.splice(label && loose >= 0 ? loose : lines.length, 0, { label, skills: skill.name });
  }
  return lines.map((line) => (line.label ? `${line.label}: ${line.skills}` : line.skills)).join("\n");
}
