import "server-only";

import type { Prisma, PrismaClient } from "@/generated/prisma/client";
import { citationText } from "@/lib/citation";
import { findSpokenLanguage } from "@/lib/language-data";
import { spokenLanguage } from "@/lib/languages";
import { BASICS_FIELDS, INTERESTS_KEY, interestsFromValue, sameName } from "@/lib/profile";
import type { ImportedProfile, ImportMode } from "@/lib/profile-import";
import { settingsFromRows } from "@/lib/settings";
import { saveSettings } from "@/lib/settings-data";

type Tx = Prisma.TransactionClient;

/**
 * Applies an imported profile in one transaction (E4-10). Replace clears the
 * profile first. Merge lets the file win (decided 29 September 2026): its
 * basics overwrite the profile's, and an entry it shares with the profile
 * (the same role and company, project name, degree and school, course and
 * provider, citation, or reference name) takes
 * what the file says; what the file leaves out is kept. Everything else is
 * added, first in a section ordered by hand, else by date. In both modes, an
 * entry the file has twice is merged the same way, so it's added once.
 */
export async function applyImportedProfile(db: PrismaClient, profile: ImportedProfile, mode: ImportMode): Promise<void> {
  await db.$transaction(
    async (tx) => {
      if (mode === "replace") {
        await tx.experience.deleteMany();
        // Imported roles come in without a group (.scratch/experience-groups).
        await tx.entryGroup.deleteMany();
        await tx.project.deleteMany();
        await tx.education.deleteMany();
        await tx.course.deleteMany();
        await tx.publication.deleteMany();
        await tx.reference.deleteMany();
        await tx.language.deleteMany();
        await tx.skill.deleteMany();
        await tx.profileField.deleteMany({ where: { key: { in: [...BASICS_FIELDS, INTERESTS_KEY] } } });
        await saveSettings({ experienceOrder: "date", projectOrder: "date", educationOrder: "date", courseOrder: "date" }, tx);
      }
      const order = settingsFromRows(
        await tx.setting.findMany({ where: { key: { in: ["experienceOrder", "projectOrder", "educationOrder", "courseOrder"] } } }),
      );

      for (const [key, value] of Object.entries(profile.basics)) {
        await tx.profileField.upsert({ where: { key }, create: { key, value }, update: { value } });
      }

      const skillIds = await applySkills(tx, profile);
      await applyLanguages(tx, profile);
      await applyInterests(tx, profile);

      // Each section below adds what it creates to the list it matches against,
      // so an entry the file has twice is merged with its first copy
      // (.scratch/import-duplicates). Skill links are added with skipDuplicates,
      // since the list doesn't know the ones an earlier copy brought.
      const nextExperienceSort = await sorter(tx, "experience", order.experienceOrder === "manual");
      const roles = await tx.experience.findMany();
      for (const entry of profile.experience) {
        const { skills, ...fields } = withoutFlags(entry);
        const linked = skills.flatMap((name) => skillIds.get(name.toLowerCase()) ?? []);
        const match = roles.find((role) => sameName(role.role, entry.role) && sameName(role.company, entry.company));
        if (match) {
          await tx.experience.update({ where: { id: match.id }, data: filled(fields) });
          await tx.experienceSkill.createMany({ data: linked.map((skillId) => ({ experienceId: match.id, skillId })), skipDuplicates: true });
        } else {
          const created = await tx.experience.create({
            data: { ...fields, sort: nextExperienceSort(), skills: { create: [...new Set(linked)].map((skillId) => ({ skillId })) } },
          });
          roles.push(created);
        }
      }

      const nextProjectSort = await sorter(tx, "project", order.projectOrder === "manual");
      const projects = await tx.project.findMany();
      for (const entry of profile.projects) {
        const { skills, ...fields } = withoutFlags(entry);
        const linked = skills.flatMap((name) => skillIds.get(name.toLowerCase()) ?? []);
        const match = projects.find((project) => sameName(project.name, entry.name));
        if (match) {
          await tx.project.update({ where: { id: match.id }, data: filled(fields) });
          await tx.projectSkill.createMany({ data: linked.map((skillId) => ({ projectId: match.id, skillId })), skipDuplicates: true });
        } else {
          const created = await tx.project.create({
            data: { ...fields, sort: nextProjectSort(), skills: { create: [...new Set(linked)].map((skillId) => ({ skillId })) } },
          });
          projects.push(created);
        }
      }

      const nextEducationSort = await sorter(tx, "education", order.educationOrder === "manual");
      const degrees = await tx.education.findMany();
      for (const fields of profile.education.map(withoutFlags)) {
        const match = degrees.find((degree) => sameName(degree.degree, fields.degree) && sameName(degree.school, fields.school));
        if (match) await tx.education.update({ where: { id: match.id }, data: filled(fields) });
        else degrees.push(await tx.education.create({ data: { ...fields, sort: nextEducationSort() } }));
      }

      const nextCourseSort = await sorter(tx, "course", order.courseOrder === "manual");
      const courses = await tx.course.findMany();
      for (const fields of profile.courses.map(withoutFlags)) {
        const match = courses.find((course) => sameName(course.name, fields.name) && sameName(course.provider, fields.provider));
        if (match) await tx.course.update({ where: { id: match.id }, data: filled(fields) });
        else courses.push(await tx.course.create({ data: { ...fields, sort: nextCourseSort() } }));
      }

      // Publications are in an order set by hand: the file's go after the ones there, in its order (#218).
      // One that's already there keeps its citation, which may have bold and italics; the file can give it a link.
      const publications = await tx.publication.findMany();
      let publicationSort = ((await tx.publication.aggregate({ _max: { sort: true } }))._max.sort ?? -1) + 1;
      for (const fields of profile.publications.map(withoutFlags)) {
        const match = publications.find((publication) => sameName(citationText(publication.citation), citationText(fields.citation)));
        if (match) await tx.publication.update({ where: { id: match.id }, data: filled({ link: fields.link }) });
        else publications.push(await tx.publication.create({ data: { ...fields, sort: publicationSort++ } }));
      }

      const references = await tx.reference.findMany();
      let referenceSort = ((await tx.reference.aggregate({ _max: { sort: true } }))._max.sort ?? -1) + 1;
      for (const fields of profile.references.map(withoutFlags)) {
        const match = references.find((reference) => sameName(reference.name, fields.name));
        if (match) await tx.reference.update({ where: { id: match.id }, data: filled(fields) });
        else references.push(await tx.reference.create({ data: { ...fields, sort: referenceSort++ } }));
      }
    },
    { timeout: 30_000, maxWait: 10_000 },
  );
}

/** Finds or creates each skill (names ignore case); answers with the ids by lower-case name. */
async function applySkills(tx: Tx, profile: ImportedProfile): Promise<Map<string, string>> {
  const ids = new Map<string, string>();
  let sort = ((await tx.skill.aggregate({ _max: { sort: true } }))._max.sort ?? -1) + 1;
  for (const { name } of profile.skills) {
    const skill = (await tx.skill.findUnique({ where: { name } })) ?? (await tx.skill.create({ data: { name, sort: sort++ } }));
    ids.set(name.toLowerCase(), skill.id);
  }
  return ids;
}

/** Adds languages; the file's level wins, unless it didn't give one. */
async function applyLanguages(tx: Tx, profile: ImportedProfile): Promise<void> {
  let sort = ((await tx.language.aggregate({ _max: { sort: true } }))._max.sort ?? -1) + 1;
  for (const { name, level, levelGiven } of profile.languages) {
    // "Italiano" from an Italian resume is the `it` already there (.scratch/language-codes).
    const spoken = spokenLanguage(name);
    const existing = await findSpokenLanguage(tx, spoken);
    if (!existing) await tx.language.create({ data: { ...spoken, level, sort: sort++ } });
    else await tx.language.update({ where: { id: existing.id }, data: { ...spoken, ...(levelGiven ? { level } : {}) } });
  }
}

/** Sort values for new entries: first in an order set by hand, else after the rest. */
export async function sorter(tx: Tx, section: "experience" | "project" | "education" | "course", manual: boolean): Promise<() => number> {
  const range = { _min: { sort: true }, _max: { sort: true } } as const;
  const { _min, _max } =
    section === "experience"
      ? await tx.experience.aggregate(range)
      : section === "project"
        ? await tx.project.aggregate(range)
        : section === "education"
          ? await tx.education.aggregate(range)
          : await tx.course.aggregate(range);
  let first = (_min.sort ?? 1) - 1;
  let last = (_max.sort ?? -1) + 1;
  return manual ? () => first-- : () => last++;
}

/** An entry without the preview's "not in the file" marks. */
function withoutFlags<T extends { unverified: string[] }>(entry: T): Omit<T, "unverified"> {
  const copy: Partial<T> = { ...entry };
  delete copy.unverified;
  return copy as Omit<T, "unverified">;
}

/** The fields the file says something about: empty text and missing dates keep what's there. */
function filled<T extends Record<string, unknown>>(fields: T): Partial<T> {
  const dates = ["startYear", "startMonth", "endYear", "endMonth", "current"];
  const hasDates = fields.startYear !== null && fields.startYear !== undefined;
  return Object.fromEntries(
    Object.entries(fields).filter(([key, value]) => (dates.includes(key) ? hasDates : typeof value === "string" ? value.trim() !== "" : true)),
  ) as Partial<T>;
}

/** The file's interests after the profile's, each once in any case. */
async function applyInterests(tx: Tx, profile: ImportedProfile): Promise<void> {
  if (profile.interests.length === 0) return;
  const row = await tx.profileField.findUnique({ where: { key: INTERESTS_KEY } });
  const value = interestsFromValue([row?.value ?? "", ...profile.interests].join("\n")).join("\n");
  await tx.profileField.upsert({ where: { key: INTERESTS_KEY }, create: { key: INTERESTS_KEY, value }, update: { value } });
}
