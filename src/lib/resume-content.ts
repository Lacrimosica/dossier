import type { PeriodDisplay, ResumeDateFormat } from "@/generated/prisma/enums";
import { HEADLINE_UNIT, type Unit } from "@/lib/application-data";
import { ageLabel, ENGLISH_LABELS, languagesLine, type DocumentLabels } from "@/lib/document-labels";
import { publicationHref, publicationLink, webHref } from "@/lib/citation";
import { companyGroups, companySpan } from "@/lib/companies";
import { ageOn, formatBirthDate, formatDateRange, formatDuration, formatPeriod, resumeCourses, resumePublications, type Basics, type ProfileData } from "@/lib/profile";
import { cleanSkills, GROUP_UNIT_PREFIX } from "@/lib/unit-text";

// What a resume shows, worked out from the profile (the base resume) or from
// a tailored document's units, so the renderer only has to lay it out.

export type ResumeContent = {
  name: string;
  headline: string;
  /** The profile photo's data URL, or null when the resume has none (#224). */
  photo: string | null;
  /** The photo without its background, for themes that put it on white or a tint; null without one (photo-background spec). */
  photoCutout: string | null;
  /** Email, phone, "City, Country", website, LinkedIn and "Age N" or "Born …", whichever are filled in. */
  contacts: string[];
  summary: string;
  /**
   * Roles under their headings: one per experience group, then "Other
   * experience" for the roles without one (.scratch/experience-groups). A
   * profile without groups has just one, "Experience".
   */
  experience: ExperienceSection[];
  /** Projects (PRO-13), laid out like roles. */
  projects: {
    id: string;
    name: string;
    /** "github.com/jane/tidewater", without "https://". */
    link: string;
    /** What the link opens, or null when it isn't a web address. */
    href: string | null;
    dates: string;
    bullets: string[];
    skills: string[];
  }[];
  /** `location` is where it was, when the resume shows locations; otherwise "". */
  education: { id: string; degree: string; school: string; location: string; dates: string; notes: string }[];
  /** Courses & certificates, after education; only the ones that help, on a tailored resume. */
  courses: {
    id: string;
    name: string;
    provider: string;
    dates: string;
    /** "16 Stunden" for "16 hours" on a German resume; "3 weekend sessions" as typed. */
    duration: string;
    /** "example.com/certificate", without "https://". */
    link: string;
    /** What the link opens, or null when it isn't a web address. */
    href: string | null;
    notes: string;
  }[];
  /** Publications (#218), word for word, in the profile's order. */
  publications: {
    id: string;
    /** As written, with **bold** and *italic*. */
    citation: string;
    /** "doi.org/10.1038/…", without "https://". */
    link: string;
    /** What the link opens, or null when it isn't a web address. */
    href: string | null;
  }[];
  /** "Figma · User research · …" */
  skills: string;
  /**
   * The skills a line per category with the Skill categories switch on
   * (`skillCategoryLines`); null with it off, and the section is `skills` as one paragraph.
   */
  skillLines: SkillLine[] | null;
  /** "Dutch: Native · English: Fluent (C2)" */
  languages: string;
  /** "Bouldering · Sourdough baking · …" */
  interests: string;
  references: { id: string; name: string; role: string; contact: string }[];
};

/** Roles under one heading, by company. */
export type ExperienceSection = {
  /** The experience group's id, or null for the roles without one. */
  groupId: string | null;
  /** The group's name as typed, or the document's "Experience" or, after groups, "Other experience" heading. */
  title: string;
  /**
   * Roles by company: a promotion's roles together under the company once,
   * where its latest role would be (companyGroups). Most companies have one.
   */
  companies: {
    company: string;
    /** Where its roles were, when the resume shows locations and they were all in one place; otherwise "". */
    location: string;
    /** From the first role's start to the last one's end. */
    dates: string;
    /**
     * The skills of all its roles, once each, for a line after the last role
     * when the Skills per company switch is on and it has several roles; the
     * roles' own are then empty. Otherwise empty.
     */
    skills: string[];
    roles: {
      id: string;
      role: string;
      /** Where this role was, when the resume shows locations and the company's roles were in different places. */
      location: string;
      dates: string;
      bullets: string[];
      /** The skills used in the role (RES-6). */
      skills: string[];
    }[];
  }[];
};

export type ResumeOptions = {
  /** A tailored document's units; they replace the profile's text (APP-4). */
  units?: Unit[];
  /** Settings → "Include references" (SET-9). */
  includeReferences?: boolean;
  /** An application's Photo switch (#224); null or left out follows the profile's "Show on resumes". */
  showPhoto?: boolean | null;
  /** Each role's and degree's location next to its company or school: Settings → "Locations on resumes", or the application's choice. */
  showLocations?: boolean;
  /** A tailored resume's groups in the profile's order, whatever the order of its units. */
  profileGroupOrder?: boolean;
  /** A promotion's skills on one line after its last role, rather than under each role. */
  companySkills?: boolean;
  /** The skills section a line per category, each led by its label, rather than one paragraph. */
  skillCategories?: boolean;
  /** A theme's Date format: "Mar 2021", "03/2021" or "2021". */
  dateFormat?: ResumeDateFormat;
  /** A theme's Period: a role's dates, its length, or both. */
  periodDisplay?: PeriodDisplay;
  /** For "Age N" and an ongoing role's length; defaults to now. */
  today?: Date;
};

/** The separator between contact details on one line. */
export const CONTACT_SEPARATOR = "  ·  ";

/** Contact details in the order the resume header lists them. */
export function contactItems(basics: Basics, today = new Date(), labels = ENGLISH_LABELS): string[] {
  const age = basics.birthOnResumes === "age" ? ageOn(basics.dob, today) : null;
  const birthDate = basics.birthOnResumes === "date" ? formatBirthDate(basics.dob, labels.locale) : "";
  return [
    basics.email,
    basics.phone,
    [basics.city, basics.country].map((part) => part.trim()).filter(Boolean).join(", "),
    // Shown as "linkedin.com/in/jane", not the full address pasted from the
    // browser: it reads cleaner, and the resume makes it a link anyway.
    displayLink(basics.website),
    displayLink(basics.linkedin),
    age === null ? "" : ageLabel(age, labels),
    birthDate && labels.born(birthDate),
  ]
    .map((item) => item.trim())
    .filter(Boolean);
}

/** A link as a resume shows it: "https://www.example.com/x/" is "example.com/x". */
export const displayLink = (link: string) =>
  link
    .trim()
    .replace(/^https?:\/\//i, "")
    .replace(/^www\./i, "")
    .replace(/\/$/, "");

/**
 * What a contact detail opens, worked out from its text so a sender line
 * typed into a cover letter links just like the resume header: an email
 * writes to it, a phone number calls it, a web address opens it. "City,
 * Country" and "Age 34" open nothing.
 */
export function contactHref(item: string): string | null {
  const text = item.trim();
  if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(text)) return `mailto:${text}`;
  if (/^\+?[\d\s()./-]+$/.test(text) && (text.match(/\d/g) ?? []).length >= 6) return `tel:${text.replace(/[^\d+]/g, "")}`;
  if (/^(?:https?:\/\/)?[^\s/@:]+\.[a-z]{2,}(?:[/?#]\S*)?$/i.test(text)) return webHref(text);
  return null;
}

const lines = (text: string) =>
  text
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);

/** What the resume shows, with its dates and levels in the words of `labels`. */
export function resumeContent(
  profile: ProfileData,
  { units, includeReferences = false, showPhoto, showLocations = false, profileGroupOrder = false, companySkills = false, skillCategories = false, dateFormat, periodDisplay, today = new Date() }: ResumeOptions = {},
  labels: DocumentLabels = ENGLISH_LABELS,
): ResumeContent {
  const { basics } = profile;
  const skillNames = new Map(profile.skills.map((skill) => [skill.id, skill.name]));
  const dates = { locale: labels.locale, present: labels.present, format: dateFormat };
  // Only roles show how long they lasted; a degree's or project's length says little.
  const period = { ...dates, display: periodDisplay, today };

  type Role = ProfileData["experience"][number];
  const namesOf = (skillIds: string[]) => skillIds.flatMap((id) => skillNames.get(id) ?? []);
  /** A role and what the resume says about it: its bullets, and its skills and title when a tailored resume has its own. */
  type RoleText = { entry: Role; text: string; skills?: string[]; title?: string; place?: string };
  const companies = (roles: RoleText[]): ExperienceSection["companies"] =>
    // A career break has no company or place, whatever was typed before it was marked one.
    companyGroups(
      roles.map(({ entry, text, skills, title, place }) => ({
        ...entry,
        // A title and place written for this resume, such as ones translated from the chat.
        ...(title?.trim() ? { role: title } : {}),
        ...(place?.trim() ? { location: place } : {}),
        ...(entry.careerBreak ? { company: "", location: "" } : {}),
        text,
        skills: skills ?? namesOf(entry.skillIds),
      })),
    ).map((group) => {
      // One place for the whole company goes on its line; a move between offices shows on each role.
      const places = [...new Set(group.map((entry) => entry.location.trim()).filter(Boolean))];
      const onePlace = !showLocations ? "" : places.length === 1 ? places[0] : "";
      // Often only the latest role lists skills; under it, they'd split its
      // points from the earlier titles, so the switch gathers them at the end.
      const gathered = companySkills && group.length > 1;
      return {
        company: group[0].company.trim(),
        location: onePlace,
        dates: formatPeriod(companySpan(group), period),
        skills: gathered ? cleanSkills(group.flatMap((entry) => entry.skills)) : [],
        roles: group.map((entry) => ({
          id: entry.id,
          role: entry.role.trim() || (entry.careerBreak ? labels.careerBreak : ""),
          location: showLocations && places.length > 1 ? entry.location.trim() : "",
          dates: formatPeriod(entry, period),
          bullets: lines(entry.text),
          skills: gathered ? [] : entry.skills,
        })),
      };
    });
  // A role's group, or null without one or when the group is gone.
  const groups = new Map(profile.experienceGroups.map((group) => [group.id, group]));
  const groupOf = (role: Role) => (role.groupId !== null && groups.has(role.groupId) ? role.groupId : null);
  const profileOrder = [...profile.experienceGroups.map((group) => group.id), null];
  /** Roles under their headings, in the order `headings` gives; a heading without roles is left out. */
  const experience = (roles: RoleText[], headings: (string | null)[]): ExperienceSection[] =>
    headings.flatMap((groupId) => {
      const under = roles.filter(({ entry }) => groupOf(entry) === groupId);
      if (under.length === 0) return [];
      // An unnamed group gets the section's heading. Roles left out of the
      // groups aren't more of the same, so they're "Other experience", not
      // "Experience" next to a group of the user's called much the same.
      // A tailored resume may have its own heading for a group, such as one translated into its language.
      const own = groupId !== null ? units?.find((unit) => unit.id === `${GROUP_UNIT_PREFIX}${groupId}`)?.text.trim() : "";
      const title =
        groupId !== null ? own || groups.get(groupId)!.name.trim() || labels.experience : groups.size > 0 ? labels.otherExperience : labels.experience;
      return [{ groupId, title, companies: companies(under) }];
    });
  const project = (entry: ProfileData["projects"][number], bullets: string, skills = namesOf(entry.skillIds)) => ({
    id: entry.id,
    name: entry.name.trim(),
    link: displayLink(entry.link),
    href: webHref(entry.link),
    dates: formatDateRange(entry, dates),
    bullets: lines(bullets),
    skills,
  });
  const publication = (entry: ProfileData["publications"][number], citation: string) => ({
    id: entry.id,
    citation: citation.trim(),
    link: displayLink(publicationLink(entry.link)),
    href: publicationHref(entry.link),
  });
  // A degree's name written for this resume, such as one translated from the chat, else the profile's.
  const education = (entry: ProfileData["education"][number], notes: string, title?: string, place?: string) => ({
    id: entry.id,
    degree: (title?.trim() || entry.degree).trim(),
    school: entry.school.trim(),
    location: showLocations ? (place?.trim() || entry.location).trim() : "",
    dates: formatDateRange(entry, dates),
    notes: notes.trim(),
  });
  const course = (entry: ProfileData["courses"][number], notes: string) => ({
    id: entry.id,
    name: entry.name.trim(),
    provider: entry.provider.trim(),
    dates: formatDateRange({ ...entry, current: false }, dates),
    duration: formatDuration(entry.duration, dates),
    link: displayLink(entry.link),
    href: webHref(entry.link),
    notes: notes.trim(),
  });

  const content: ResumeContent = {
    name: basics.name.trim() || "Your name",
    headline: basics.headline.trim(),
    photo: profile.photo && (showPhoto ?? profile.photo.onResumes) ? profile.photo.src : null,
    photoCutout: profile.photo && (showPhoto ?? profile.photo.onResumes) ? profile.photo.cutout : null,
    contacts: contactItems(basics, today, labels),
    summary: basics.summary.trim(),
    // The groups in the profile's order, then the roles without one.
    experience: experience(
      profile.experience.map((entry) => ({ entry, text: entry.bullets })),
      profileOrder,
    ),
    projects: profile.projects.map((entry) => project(entry, entry.bullets)),
    education: profile.education.map((entry) => education(entry, entry.notes)),
    courses: resumeCourses(profile.courses).map((entry) => course(entry, entry.notes)),
    publications: resumePublications(profile.publications).map((entry) => publication(entry, entry.citation)),
    skills: profile.skills.map((skill) => skill.name).join(" · "),
    skillLines: null,
    languages: languagesLine(profile.languages, labels),
    interests: profile.interests.join(" · "),
    references: includeReferences
      ? profile.references.map((reference) => ({
          id: reference.id,
          name: reference.name.trim(),
          role: [reference.relation, reference.company].map((part) => part.trim()).filter(Boolean).join(", "),
          contact: [reference.email, reference.phone].map((part) => part.trim()).filter(Boolean).join(" · "),
        }))
      : [],
  };

  if (units) {
    // A tailored resume holds exactly what its units hold, in their order (courses aside, below):
    // a role, project, degree, course or publication without a unit was left out on purpose.
    const text = (id: string) => units.find((unit) => unit.id === id)?.text ?? "";
    const withUnit = <T extends { id: string }>(prefix: string, entries: T[]) =>
      units.flatMap((unit) => {
        if (!unit.id.startsWith(prefix)) return [];
        const entry = entries.find(({ id }) => `${prefix}${id}` === unit.id);
        return entry ? [{ entry, text: unit.text, skills: unit.skills, title: unit.title, place: unit.place }] : [];
      });

    // A version saved before resumes had their own headline shows the profile's.
    const headline = units.find((unit) => unit.id === HEADLINE_UNIT);
    if (headline) content.headline = headline.text.trim();
    // The headline unit also holds the resume's own "City, Country", such as one translated from the chat.
    if (headline?.place?.trim()) content.contacts = contactItems({ ...basics, city: headline.place, country: "" }, today, labels);
    content.summary = text("summary").trim();
    content.skills = text("skills").trim();
    content.languages = text("languages").trim();
    content.interests = text("interests").trim();
    // Each heading where its first role is: tailoring and the editor decide the groups' order by the units'.
    // The Group order switch puts them back in the profile's, as the base resume has them.
    const roles = withUnit("experience:", profile.experience);
    content.experience = experience(roles, profileGroupOrder ? profileOrder : [...new Set(roles.map(({ entry }) => groupOf(entry)))]);
    content.projects = withUnit("project:", profile.projects).map(({ entry, text, skills }) => project(entry, text, skills));
    content.education = withUnit("education:", profile.education).map(({ entry, text, title, place }) => education(entry, text, title, place));
    // Tailoring decides which courses stay and, for page-limit.ts to trim the
    // least relevant first, keeps their units by relevance. The resume itself
    // lists them in the profile's order, so they don't read out of date order.
    content.courses = resumeCourses(profile.courses).flatMap((entry) => {
      const unit = units.find(({ id }) => id === `course:${entry.id}`);
      return unit ? [course(entry, unit.text)] : [];
    });
    content.publications = withUnit("publication:", profile.publications).flatMap(({ entry, text }) =>
      text.trim() ? [publication(entry, text)] : [],
    );
  }

  if (skillCategories && content.skills) content.skillLines = skillCategoryLines(content.skills);
  return content;
}

/** One line of a skills section in categories: "Backend" and "TypeScript, NestJS"; no label for skills outside any. */
export type SkillLine = { label: string; skills: string };

// A label is a few words before a colon: long enough for "Sala e banco" or
// "Cloud & DevOps", short enough that a sentence with a colon in it isn't one.
const LABELLED = /^([^:,·;|]{1,40}):\s*(.*)$/u;
// Where a line holding several categories starts the next: after ". ", "; ",
// " · " or " | ", before a label and its colon. The Refine chat is asked for a
// line each, but a model, or a person typing in a hurry, often runs them on.
const NEXT_CATEGORY = /(?:[.;]\s+|\s+[·|]\s+)(?=[^:,.;·|]{1,40}:\s)/u;

/**
 * The skills section's text as lines, a category to a line, each led by its
 * label: "Backend: TypeScript, NestJS" on its own line, or run on after the
 * last category's ". ". Bullet characters and a closing full stop go; a line
 * without a label stays one, for skills outside any category. Text with no
 * labels at all comes back as its lines unchanged, so the switch on a plain
 * list changes nothing but its line breaks.
 */
export function skillCategoryLines(text: string): SkillLine[] {
  return text
    .split("\n")
    .flatMap((line) => line.split(NEXT_CATEGORY))
    .map((line) => line.trim().replace(/^[-•*–]\s+/u, "").replace(/\.$/u, "").trim())
    .filter(Boolean)
    .map((line) => {
      const match = LABELLED.exec(line);
      return match && match[2].trim() ? { label: match[1].trim(), skills: match[2].trim() } : { label: "", skills: line };
    });
}
