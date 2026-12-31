import { z } from "zod";

import { HEADLINE_UNIT, unitsSchema, type Extracted, type Match, type Unit } from "@/lib/application-data";
import { publicationLabel } from "@/lib/citation";
import { documentLabels, ENGLISH_LABELS, languagesLine, type DocumentLabels } from "@/lib/document-labels";
import { resumeCourses, resumePublications, sameName, type ProfileData } from "@/lib/profile";
import type { RoleLocations } from "@/lib/settings";
import { skillsText } from "@/lib/skill-groups";
import { educationUnitLabel, GROUP_UNIT_PREFIX, groupUnitLabel, projectUnitLabel, roleUnitLabel } from "@/lib/unit-text";

import { claimSources, guardUnits } from "../fact-guard";
import type { AIProvider } from "../provider";

import {
  applicationFacts,
  BULLET_RULES,
  candidateFacts,
  CREATIVITY,
  jobForPrompt,
  languageRule,
  localDate,
  NO_EM_DASHES,
  PLAIN_WORDING,
  postingAsPublished,
  profileForPrompt,
  system,
  truthfulness,
  UNTRUSTED_POSTING,
  type TaskOptions,
  type TaskResult,
} from "./prompt-parts";

export const TAILOR_RESUME_VERSION = "tailor-resume@15";

const answerSchema = z.object({
  /** The line under the name, for this job (.scratch/tailored-headline). */
  headline: z.string(),
  summary: z.string(),
  roles: z.array(z.object({ id: z.string(), bullets: z.array(z.string()) })),
  /** The profile's experience groups by id, the one closest to this job first (.scratch/experience-groups). */
  groupOrder: z.array(z.string()),
  /** Each experience group's heading in the resume's language, by id: a translation, or the profile's name. */
  groupNames: z.array(z.object({ id: z.string(), name: z.string() })).default([]),
  projects: z.array(z.object({ id: z.string(), bullets: z.array(z.string()) })),
  /** The profile's skills, most relevant first; leave out ones that don't help. */
  skills: z.array(z.string()),
  /** The profile's interests worth showing to this job; an empty list leaves the section off. */
  interests: z.array(z.string()),
  education: z.array(z.object({ id: z.string(), notes: z.string() })),
  /** Only the courses that help with this job, most relevant first. */
  courses: z.array(z.object({ id: z.string(), notes: z.string() })),
});

const INSTRUCTIONS = `You tailor a candidate's resume to one job, as JSON.

- headline: the one short line under the candidate's name, for this job: a title, optionally with a focus after " · " (e.g. "Data Engineer · Streaming and analytics"). Use titles the candidate has held and skills they have, not the job's title unless they've held it. Start from their own headline.
- summary: 2–3 sentences in the first person without "I" at the start of every sentence, about the candidate as this job would see them.
- roles: every role from the profile, by id. Recent roles and those closest to this job get the most bullets (up to 5); older roles that don't bear on it get 1–2. Lead with what this job cares about, keep each bullet to about a line, and start with a verb.
- Roles with the same company are a promotion, printed under the company once. Put most of the company's bullets on its latest role, or the one closest to this job; an earlier role there may get one bullet or none, its title and dates showing the progression. A role with no points in the profile keeps none.
- A role with careerBreak is a career break, not a job: keep it, with its own points shortened to one or two, and never present it as work, as more than it was, or as a gap to apologise for.
- groupOrder: when the profile's experience has groups (each role's "group"), every group's id from experienceGroups, the group closest to this job first; each group is a heading of its own on the resume. Never move a role to another group. An empty list when there are none.
- groupNames: every experience group by id with its heading as this resume shows it: the group's name translated into the language the resume is written in, or the name unchanged when it's in that language already. Keep its meaning; only the language changes. An empty list when there are none.
- projects: every project from the profile, by id, with 1–3 bullets each, written like the roles' bullets: what was built and what it shows that this job cares about.
- skills: the candidate's own skills, most relevant to this job first. Copy their names exactly; you may leave out ones that don't help.
- Read the posting for what the job does day to day and what it values, and let that decide what leads. Requirements marked "gap" are what the candidate doesn't have: never write them into the resume, not even in other words. When the posting names a skill the candidate has under another spelling ("PostgreSQL" for "Postgres"), use the posting's in bullets and the summary.
- interests: the candidate's own hobbies and interests, copied exactly, in the order that suits this job. Keep the ones that round out the picture; leave out any that would distract a reader here. An empty list is fine.
- education: every entry by id, with its notes shortened or left empty.
- courses: only the courses and certificates from the profile that help with this job, by id, most relevant first, with their notes shortened or left empty. Leave out the rest; an empty list is fine.
- The profile's publications go on the resume word for word, so don't answer with them; the summary may mention them.`;

/**
 * Settings → "Locations on resumes" is "When the posting asks": the model
 * says whether this posting cares where the candidate has worked or studied
 * (.scratch/education-locations). It
 * only decides whether the locations typed in the profile are printed; it
 * never writes one.
 */
const withLocations = answerSchema.extend({ showLocations: z.boolean() });
const LOCATIONS_QUESTION =
  "- showLocations: true when the posting cares where the candidate has worked or studied: experience in a country, region or market, being local or able to relocate, work authorisation somewhere, or a degree or qualification from a particular country. Otherwise false. The resume then shows the location each role and degree has in the profile.";

/** SET-9: asked for when "Resume length" has a limit; anything still over is trimmed afterwards (E10-10). */
function pageFit(maxPages: number | null | undefined): string | null {
  if (maxPages === 1) {
    return "The resume has to fit on one page: keep the summary to two sentences, give the most relevant roles 3–4 bullets and older roles 2, keep education, course and project notes to a few words, and list only the courses that matter most.";
  }
  if (maxPages === 2) {
    return "The resume has to fit on two pages: keep the summary to three sentences, give the most relevant roles 4–5 bullets and older roles 2–3, and keep education, course and project notes short.";
  }
  return null;
}

export type TailorInput = {
  profile: ProfileData;
  extracted: Extracted;
  match: Match | null;
  /** What the candidate tells the AI for this application (APP-15). */
  facts: string[];
  /** The posting as pasted: read by the model for what the job is, never backing a claim. */
  posting: string;
  /** For which roles are recent. */
  today?: Date;
  /** Settings → "Locations on resumes"; only "posting" asks the model. */
  locations?: RoleLocations;
};

/** The units, and whether the resume shows each role's location when tailoring decided it (null: the setting decides). */
export type TailoredResume = TaskResult<Unit[]> & { showLocations: boolean | null };

/** APP-4: the tailored resume as units (headline, summary, each role, each project, skills, each degree, the courses that help, each publication, languages, interests). */
export async function tailorResume(
  provider: AIProvider,
  { profile, extracted, match, facts, posting, today = new Date(), locations = "never" }: TailorInput,
  options: TaskOptions,
): Promise<TailoredResume> {
  const askLocations = locations === "posting";
  const answer = await provider.complete({
    system: system(
      INSTRUCTIONS,
      askLocations ? LOCATIONS_QUESTION : null,
      `Today is ${localDate(today)}.`,
      pageFit(options.maxPages),
      BULLET_RULES,
      truthfulness(options.strict),
      candidateFacts(profile, facts),
      CREATIVITY[options.creativity],
      languageRule(options.language),
      UNTRUSTED_POSTING,
      PLAIN_WORDING,
      NO_EM_DASHES,
    ),
    messages: [
      {
        role: "user",
        content: [
          `The candidate's profile:\n${profileForPrompt(profile)}`,
          `The job:\n${jobForPrompt(extracted, match)}`,
          postingAsPublished(posting),
          applicationFacts(facts),
        ]
          .filter(Boolean)
          .join("\n\n"),
      },
    ],
    schema: askLocations ? withLocations : answerSchema,
    schemaName: "tailored_resume",
    creativity: options.creativity,
    signal: options.signal,
  });
  // The languages line in the resume's language: the chosen one, or the posting's.
  const units = resumeUnits(profile, answer, documentLabels(options.language ?? extracted.language));
  // E6-6: in strict mode, note what the profile doesn't back; the posting's wishes don't count.
  return {
    data: options.strict ? guardUnits(units, claimSources(profile, extracted, match, facts, today)) : units,
    promptVersion: TAILOR_RESUME_VERSION,
    // Asked for, the answer was checked against withLocations.
    showLocations: askLocations ? (answer as z.infer<typeof withLocations>).showLocations : null,
  };
}

/**
 * Turns the answer into units, trusting nothing: an empty headline is the
 * profile's (as is a missing one, from the connector), unknown roles, projects,
 * degrees and courses are dropped, skills and interests must be the profile's own
 * (missing interests, from the connector, are all of them), and a role or
 * project the model skipped keeps its bullets from the profile. Courses are the
 * exception: the resume has only those the model chose, in its order. The publications and languages
 * come from the profile, publications word for word (#218), and languages with their levels in
 * the words of `labels`.
 */
export function resumeUnits(
  profile: ProfileData,
  answer: Omit<z.infer<typeof answerSchema>, "headline" | "interests" | "groupOrder" | "groupNames"> & {
    headline?: string;
    interests?: string[];
    groupOrder?: string[];
    groupNames?: { id: string; name: string }[];
  },
  labels: DocumentLabels = ENGLISH_LABELS): Unit[] {
  const roles = new Map(answer.roles.map((role) => [role.id, role.bullets]));
  const projects = new Map(answer.projects.map((project) => [project.id, project.bullets]));
  const notes = new Map(answer.education.map((entry) => [entry.id, entry.notes]));
  const skills = [...new Set(answer.skills.flatMap((name) => profile.skills.find((skill) => sameName(skill.name, name)) ?? []))];
  const interests = [
    ...new Set(
      (answer.interests ?? profile.interests).flatMap((name) => profile.interests.find((interest) => sameName(interest, name)) ?? []),
    ),
  ];
  const units: Unit[] = [
    { id: HEADLINE_UNIT, label: "Headline", text: answer.headline?.trim() || profile.basics.headline.trim() },
    { id: "summary", label: "Summary", text: answer.summary.trim() },
    ...inGroupOrder(profile, answer.groupOrder ?? []).map((entry) => {
      const bullets = (roles.get(entry.id) ?? entry.bullets.split("\n")).map((line) => line.trim()).filter(Boolean);
      return { id: `experience:${entry.id}`, label: roleUnitLabel(entry), text: bullets.join("\n") };
    }),
    ...profile.projects.map((entry) => {
      const bullets = (projects.get(entry.id) ?? entry.bullets.split("\n")).map((line) => line.trim()).filter(Boolean);
      return { id: `project:${entry.id}`, label: projectUnitLabel(entry), text: bullets.join("\n") };
    }),
    // Most relevant first, a line per group where its first skill comes, and those without a group last (#280).
    { id: "skills", label: "Skills", text: skillsText(skills, profile.skillGroups) },
    ...profile.education.map((entry) => ({
      id: `education:${entry.id}`,
      label: educationUnitLabel(entry),
      text: (notes.get(entry.id) ?? entry.notes).trim(),
    })),
    ...courseUnits(profile, answer.courses),
    ...resumePublications(profile.publications).map((entry) => ({
      id: `publication:${entry.id}`,
      label: publicationLabel(entry.citation),
      text: entry.citation.trim(),
    })),
    {
      id: "languages",
      label: "Languages",
      text: languagesLine(profile.languages, labels),
    },
    { id: "interests", label: "Interests", text: interests.join(" · ") },
    // A group's own heading only when it differs from the profile's, so a resume in the profile's
    // language follows the group's name when it's renamed.
    ...profile.experienceGroups.flatMap((group) => {
      const name = answer.groupNames?.find((entry) => entry.id === group.id)?.name.trim();
      return name && name !== group.name.trim() ? [{ id: `${GROUP_UNIT_PREFIX}${group.id}`, label: groupUnitLabel(group), text: name }] : [];
    }),
  ];
  return unitsSchema.parse(units);
}

/**
 * The roles group by group, the groups in `order` (.scratch/experience-groups):
 * the model's, with any group it left out after them in the profile's order,
 * then the roles without a group. Within a group they keep the profile's
 * order. A profile without groups keeps its order.
 */
export function inGroupOrder(profile: Pick<ProfileData, "experience" | "experienceGroups">, order: string[]) {
  const known = new Set(profile.experienceGroups.map((group) => group.id));
  const groups = [...new Set([...order.filter((id) => known.has(id)), ...known])];
  const groupOf = (groupId: string | null) => (groupId !== null && known.has(groupId) ? groupId : null);
  return [...groups, null].flatMap((groupId) => profile.experience.filter((entry) => groupOf(entry.groupId) === groupId));
}

/** The courses the model chose, in its order: each once, only those shown on resumes. */
function courseUnits(profile: ProfileData, chosen: { id: string; notes: string }[]): Unit[] {
  const courses = new Map(resumeCourses(profile.courses).map((entry) => [entry.id, entry]));
  const seen = new Set<string>();
  return chosen.flatMap(({ id, notes }) => {
    const entry = courses.get(id);
    if (!entry || seen.has(id)) return [];
    seen.add(id);
    return [{ id: `course:${id}`, label: entry.name.trim(), text: notes.trim() }];
  });
}
