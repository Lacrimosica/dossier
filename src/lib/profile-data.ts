import "server-only";

import { GroupSection } from "@/generated/prisma/enums";
import { photoFromFields } from "@/lib/photo";
import { prisma } from "@/lib/prisma";
import { basicsFromFields, factTexts, INTERESTS_KEY, interestsFromValue, inEntryOrder, type FactItem, type ProfileData } from "@/lib/profile";
import { loadSettings } from "@/lib/settings-data";
import { SIGNATURE_KEY, signatureFromFields } from "@/lib/signature";

/** The profile's name, "" without one: for the sidebar, the sign-in greeting and file names. */
export async function loadProfileName(): Promise<string> {
  const field = await prisma.profileField.findUnique({ where: { key: "name" } });
  return field?.value ?? "";
}

/** The signature for resume footers, or null without one. Kept apart from the profile, which the AI and the connector see. */
export async function loadSignature(): Promise<string | null> {
  return signatureFromFields(await prisma.profileField.findMany({ where: { key: SIGNATURE_KEY } }));
}

/**
 * The whole profile for the editor. Experience, projects, education and
 * courses are newest first by start date, or in the order set by hand (E4-9);
 * publications and experience groups are always in the order set by hand (#218).
 */
export async function loadProfile(): Promise<ProfileData> {
  const [fields, skills, skillGroups, skillTracks, languages, experience, groups, projects, education, courses, publications, references, facts, settings] = await Promise.all([
    prisma.profileField.findMany(),
    prisma.skill.findMany({ orderBy: [{ sort: "asc" }, { createdAt: "asc" }] }),
    prisma.skillGroup.findMany({ orderBy: [{ sort: "asc" }, { createdAt: "asc" }] }),
    prisma.skillTrack.findMany({ orderBy: [{ sort: "asc" }, { createdAt: "asc" }] }),
    prisma.language.findMany({ orderBy: [{ sort: "asc" }, { createdAt: "asc" }] }),
    prisma.experience.findMany({ include: { skills: { select: { skillId: true } } } }),
    prisma.entryGroup.findMany({ where: { section: GroupSection.EXPERIENCE }, orderBy: [{ sort: "asc" }, { createdAt: "asc" }] }),
    prisma.project.findMany({ include: { skills: { select: { skillId: true } } } }),
    prisma.education.findMany(),
    prisma.course.findMany(),
    prisma.publication.findMany({ orderBy: [{ sort: "asc" }, { createdAt: "asc" }] }),
    prisma.reference.findMany({ orderBy: [{ sort: "asc" }, { createdAt: "asc" }] }),
    loadFacts(null),
    loadSettings(),
  ]);

  return {
    basics: basicsFromFields(fields),
    photo: photoFromFields(fields),
    skills: skills.map(({ id, name, groupId }) => ({ id, name, groupId })),
    skillGroups: skillGroups.map(({ id, name, trackId }) => ({ id, name, trackId })),
    skillTracks: skillTracks.map(({ id, name }) => ({ id, name })),
    languages: languages.map(({ id, code, name, level }) => ({ id, code, name, level })),
    interests: interestsFromValue(fields.find((field) => field.key === INTERESTS_KEY)?.value),
    experience: inEntryOrder(experience, settings.experienceOrder).map((entry) => ({
      id: entry.id,
      role: entry.role,
      company: entry.company,
      location: entry.location,
      descriptor: entry.descriptor,
      bullets: entry.bullets,
      startYear: entry.startYear,
      startMonth: entry.startMonth,
      endYear: entry.endYear,
      endMonth: entry.endMonth,
      current: entry.current,
      skillIds: entry.skills.map((link) => link.skillId),
      groupId: entry.groupId,
      careerBreak: entry.careerBreak,
    })),
    experienceGroups: groups.map(({ id, name }) => ({ id, name })),
    projects: inEntryOrder(projects, settings.projectOrder).map((entry) => ({
      id: entry.id,
      name: entry.name,
      link: entry.link,
      bullets: entry.bullets,
      startYear: entry.startYear,
      startMonth: entry.startMonth,
      endYear: entry.endYear,
      endMonth: entry.endMonth,
      current: entry.current,
      skillIds: entry.skills.map((link) => link.skillId),
    })),
    education: inEntryOrder(education, settings.educationOrder).map((entry) => ({
      id: entry.id,
      degree: entry.degree,
      school: entry.school,
      location: entry.location,
      notes: entry.notes,
      startYear: entry.startYear,
      startMonth: entry.startMonth,
      endYear: entry.endYear,
      endMonth: entry.endMonth,
      current: entry.current,
    })),
    courses: inEntryOrder(courses, settings.courseOrder).map((entry) => ({
      id: entry.id,
      name: entry.name,
      provider: entry.provider,
      duration: entry.duration,
      link: entry.link,
      notes: entry.notes,
      onResumes: entry.onResumes,
      startYear: entry.startYear,
      startMonth: entry.startMonth,
      endYear: entry.endYear,
      endMonth: entry.endMonth,
    })),
    publications: publications.map(({ id, citation, link, onResumes }) => ({ id, citation, link, onResumes })),
    references: references.map(({ id, name, relation, company, email, phone }) => ({
      id,
      name,
      relation,
      company,
      email,
      phone,
    })),
    facts,
  };
}

/** One application's facts as the AI gets them (APP-15): trimmed, without empty ones. */
export async function loadFactTexts(applicationId: string): Promise<string[]> {
  return factTexts(await loadFacts(applicationId));
}

/** The profile's facts (null), or one application's, in the order they were added. */
export async function loadFacts(applicationId: string | null): Promise<FactItem[]> {
  return prisma.fact.findMany({
    where: { applicationId },
    select: { id: true, text: true },
    orderBy: [{ sort: "asc" }, { createdAt: "asc" }],
  });
}
