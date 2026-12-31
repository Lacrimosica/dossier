import { LanguageLevel, PeriodDisplay, ResumeDateFormat } from "@/generated/prisma/enums";
import type { ProfilePhoto } from "@/lib/photo";

/** Proficiency levels in the order the language select lists them (PRD PRO-4). */
export const LANGUAGE_LEVELS: readonly { value: LanguageLevel; label: string }[] = [
  { value: LanguageLevel.NATIVE, label: "Native" },
  { value: LanguageLevel.C2, label: "Fluent (C2)" },
  { value: LanguageLevel.C1, label: "Advanced (C1)" },
  { value: LanguageLevel.B2, label: "Upper intermediate (B2)" },
  { value: LanguageLevel.B1, label: "Intermediate (B1)" },
  { value: LanguageLevel.A2, label: "Elementary (A2)" },
  { value: LanguageLevel.A1, label: "Beginner (A1)" },
];

export function languageLevelLabel(level: LanguageLevel): string {
  return LANGUAGE_LEVELS.find((option) => option.value === level)?.label ?? level;
}

/** The dates of an experience, project or education entry. Months are 1–12. */
export type DateSpan = {
  startYear: number | null;
  startMonth: number | null;
  endYear: number | null;
  endMonth: number | null;
  /** Still ongoing ("Present"); the end date is ignored. */
  current: boolean;
};

type DateFormatOptions = {
  /** Locale for month names, e.g. the document's language. */
  locale?: string;
  /** Word for an ongoing entry. */
  present?: string;
  /** "Mar 2021", "03/2021" or "2021": a theme's Date format; defaults to the first. */
  format?: ResumeDateFormat;
};

/**
 * "Mar 2021", or "2013" without a month, or "" without a year, in the
 * locale's own order and digits ("2021年3月", "سپتامبر ۲۰۲۱").
 */
export function formatMonthYear(
  year: number | null,
  month: number | null,
  { locale = "en-US", format = ResumeDateFormat.MONTH_YEAR }: DateFormatOptions = {},
): string {
  if (year === null) return "";
  const monthStyle = month === null || format === ResumeDateFormat.YEAR ? undefined : format === ResumeDateFormat.NUMERIC ? "2-digit" : "short";
  // The profile's dates are Gregorian, even where the locale's calendar isn't (Persian).
  return new Intl.DateTimeFormat(`${locale}-u-ca-gregory`, {
    year: "numeric",
    month: monthStyle,
    timeZone: "UTC",
  }).format(Date.UTC(year, (month ?? 1) - 1, 1));
}

/**
 * A course length's unit words, as people type them in the languages the
 * profile is most often written in, by the unit Intl knows them as.
 */
const DURATION_UNITS: Record<string, string[]> = {
  minute: ["min", "mins", "minute", "minutes", "minuten", "minuut", "minutos", "minuti"],
  hour: ["h", "hr", "hrs", "hour", "hours", "std", "stunde", "stunden", "uur", "uren", "heure", "heures", "hora", "horas", "ora", "ore"],
  day: ["d", "day", "days", "tag", "tage", "dag", "dagen", "jour", "jours", "día", "días", "dia", "dias", "giorno", "giorni"],
  week: ["wk", "wks", "week", "weeks", "woche", "wochen", "weken", "semaine", "semaines", "semana", "semanas", "settimana", "settimane"],
  month: ["mo", "month", "months", "monat", "monate", "maand", "maanden", "mois", "mes", "meses", "mese", "mesi"],
  year: ["yr", "yrs", "year", "years", "jahr", "jahre", "jaar", "jaren", "an", "ans", "año", "años", "anno", "anni"],
};
const DURATION_UNIT = new Map(Object.entries(DURATION_UNITS).flatMap(([unit, words]) => words.map((word) => [word, unit])));

/**
 * A course's length in the document's language: "6 hours" or "6h" is
 * "6 Stunden" on a German resume. Anything that isn't a number and a unit
 * ("3 weekend sessions") stays as typed, since there's no knowing what
 * language it's in.
 */
export function formatDuration(duration: string, { locale = "en-US" }: Pick<DateFormatOptions, "locale"> = {}): string {
  const typed = duration.trim();
  const match = /^(\d+(?:[.,]\d+)?)\s*(\p{L}+)\.?$/u.exec(typed);
  const unit = match && DURATION_UNIT.get(match[2].toLowerCase());
  if (!match || !unit) return typed;
  return new Intl.NumberFormat(locale, { style: "unit", unit, unitDisplay: "long" }).format(Number(match[1].replace(",", ".")));
}

/**
 * "Mar 2021 – Present", "2013 – 2015", "Sep 2015 – May 2018", or a single
 * date, also when both ends read the same ("2021 – 2021" in years only).
 */
export function formatDateRange(span: DateSpan, options: DateFormatOptions = {}): string {
  const start = formatMonthYear(span.startYear, span.startMonth, options);
  const end = span.current
    ? (options.present ?? "Present")
    : formatMonthYear(span.endYear, span.endMonth, options);
  return [...new Set([start, end].filter(Boolean))].join(" – ");
}

/**
 * How long something lasted, in the locale's short words: "2 yrs 3 mths",
 * "8 mths", "2 J., 3 Mon.". Counted in whole months, both ends included, up
 * to `today` while it's ongoing. Without both months it's whole years, since
 * "2013 – 2015" could be anything from one to three; "" when there's no
 * telling, or under a year of years-only dates.
 */
export function formatLength(span: DateSpan, { locale = "en-US", today = new Date() }: { locale?: string; today?: Date } = {}): string {
  if (span.startYear === null) return "";
  const end = span.current
    ? { year: today.getFullYear(), month: today.getMonth() + 1 }
    : span.endYear !== null
      ? { year: span.endYear, month: span.endMonth }
      : null;
  if (!end) return "";
  let years: number;
  let months: number;
  if (span.startMonth === null || end.month === null) {
    years = end.year - span.startYear;
    months = 0;
  } else {
    const total = (end.year - span.startYear) * 12 + end.month - span.startMonth + 1;
    years = Math.floor(total / 12);
    months = total % 12;
  }
  if (years < 0 || (years === 0 && months <= 0)) return "";
  const unit = (value: number, name: "year" | "month") =>
    new Intl.NumberFormat(locale, { style: "unit", unit: name, unitDisplay: "short" }).format(value);
  const parts = [years > 0 && unit(years, "year"), months > 0 && unit(months, "month")].filter((part): part is string => !!part);
  return new Intl.ListFormat(locale, { style: "narrow", type: "unit" }).format(parts);
}

/**
 * A role's period as a theme shows it (Period): its dates, how long it
 * lasted, or both. Without a length to tell, the dates stand in.
 */
export function formatPeriod(
  span: DateSpan,
  { display = PeriodDisplay.DATES, today, ...options }: DateFormatOptions & { display?: PeriodDisplay; today?: Date } = {},
): string {
  const dates = formatDateRange(span, options);
  if (display === PeriodDisplay.DATES) return dates;
  const length = formatLength(span, { locale: options.locale, today });
  if (!length) return dates;
  return display === PeriodDisplay.LENGTH ? length : [dates, length].filter(Boolean).join(" · ");
}

/** The Basics fields in the form's order (PRO-1). */
export const BASICS_FIELDS = [
  "name",
  "headline",
  "email",
  "phone",
  "dob",
  "website",
  "address",
  "city",
  "country",
  "linkedin",
  "summary",
] as const;
export type BasicsField = (typeof BASICS_FIELDS)[number];

/** The Basics fields a profile needs (#216); the rest are optional, and the section count is "filled/6". */
export const REQUIRED_BASICS = ["name", "headline", "email", "city", "country", "summary"] as const satisfies readonly BasicsField[];

/** Whether a Basics field is optional: phone, date of birth, address, website and LinkedIn. */
export const isOptionalBasic = (field: BasicsField) => !(REQUIRED_BASICS as readonly BasicsField[]).includes(field);

// The profile as the editor works with it: plain values (dates of birth as
// "YYYY-MM-DD"), loaded by loadProfile() in src/lib/profile-data.ts.

/**
 * What resumes say about the date of birth: nothing (the default, as many
 * places advise leaving it out), the age as of the day the document is made,
 * or the date itself, which doesn't go stale on a resume kept for a while.
 */
export const BIRTH_ON_RESUMES = ["none", "age", "date"] as const;
export type BirthOnResumes = (typeof BIRTH_ON_RESUMES)[number];

export type Basics = Record<BasicsField, string> & { birthOnResumes: BirthOnResumes };

// The basics are stored in the ProfileField table, one text row per filled-in
// field: text as typed, the date of birth as "YYYY-MM-DD", birthOnResumes as
// "age" or "date". Profiles from before the choice have showAge "true" instead.

/** The keys in the ProfileField table; showAge is only read, as "age". */
export const PROFILE_KEYS = [...BASICS_FIELDS, "birthOnResumes", "showAge"] as const;
export type ProfileKey = (typeof PROFILE_KEYS)[number];

function birthOnResumes(values: Map<string, string>): BirthOnResumes {
  const value = values.get("birthOnResumes");
  if (value === "age" || value === "date") return value;
  return values.get("showAge") === "true" ? "age" : "none";
}

/** The basics from ProfileField rows; a missing key is empty, and keys it doesn't know are ignored. */
export function basicsFromFields(rows: readonly { key: string; value: string }[]): Basics {
  const values = new Map(rows.map((row) => [row.key, row.value]));
  const basics = Object.fromEntries(BASICS_FIELDS.map((field) => [field, values.get(field) ?? ""]));
  return { ...(basics as Record<BasicsField, string>), birthOnResumes: birthOnResumes(values) };
}

/** The value to store for each key, or null for an empty one, whose row is removed. */
export function fieldsFromBasics(basics: Basics): Record<ProfileKey, string | null> {
  const fields = Object.fromEntries(BASICS_FIELDS.map((field) => [field, basics[field] || null]));
  return {
    ...(fields as Record<BasicsField, string | null>),
    birthOnResumes: basics.birthOnResumes === "none" ? null : basics.birthOnResumes,
    // Saving moves an old profile's showAge row over to birthOnResumes.
    showAge: null,
  };
}

// Interests are one ProfileField row, one per line, so exports and Delete
// everything cover them with the basics. A resume lists them last, and a
// tailored one keeps those that say something to the job.

/** The ProfileField key for interests. */
export const INTERESTS_KEY = "interests";

/** The interests in a ProfileField row's value: one per line, without blanks or repeats. */
export function interestsFromValue(value: string | undefined): string[] {
  const interests: string[] = [];
  for (const line of (value ?? "").split("\n")) {
    const interest = line.trim();
    if (interest && !interests.some((known) => sameName(known, interest))) interests.push(interest);
  }
  return interests;
}

export type SkillItem = { id: string; name: string; groupId: string | null };
/** A named set of skills (.scratch/skill-groups), in at most one field. */
export type SkillGroupItem = { id: string; name: string; trackId: string | null };
/** What the screens call a field: a label on skill groups that only filters the list. */
export type SkillTrackItem = { id: string; name: string };
/** A spoken language: by its code, named in English, or as written without one (.scratch/language-codes). */
export type LanguageItem = { id: string; code: string | null; name: string; level: LanguageLevel };
export type ExperienceItem = DateSpan & {
  id: string;
  role: string;
  company: string;
  location: string;
  /** One line about the company or the role (#257), shown as written. */
  descriptor: string;
  bullets: string;
  skillIds: string[];
  /** Its experience group, or null for the section's own heading. */
  groupId: string | null;
  /**
   * A career break rather than a job: `role` is its title ("Career break"
   * when empty), with no company, and it never counts as experience.
   */
  careerBreak: boolean;
};
/**
 * A named block of roles with a heading of its own on resumes
 * (.scratch/experience-groups), e.g. "Esperienze nel terzo settore".
 */
export type GroupItem = { id: string; name: string };
/** A project (PRO-13): what was built, where to see it, and the skills used, like a role. */
export type ProjectItem = DateSpan & {
  id: string;
  name: string;
  link: string;
  bullets: string;
  skillIds: string[];
};
export type EducationItem = DateSpan & { id: string; degree: string; school: string; location: string; notes: string };
/**
 * A course, workshop or certificate: shorter or less formal than a degree.
 * Its dates are a single month, or a range when it ran longer; it has no "Present".
 */
export type CourseItem = Omit<DateSpan, "current"> & {
  id: string;
  name: string;
  provider: string;
  duration: string;
  link: string;
  notes: string;
  onResumes: boolean;
};
/** A publication (#218): the citation as written, with **bold** and *italic*, and where to read it. */
export type PublicationItem = { id: string; citation: string; link: string; onResumes: boolean };
export type ReferenceItem = {
  id: string;
  name: string;
  relation: string;
  company: string;
  email: string;
  phone: string;
};
/** A fact the user tells the AI (PRO-14): about themselves, or for one application. */
export type FactItem = { id: string; text: string };
export type ProfileData = {
  basics: Basics;
  /** The photo for resumes (#224); null without one. Never given to the AI. */
  photo: ProfilePhoto | null;
  skills: SkillItem[];
  /** In the order set by hand; empty when the skills aren't grouped. */
  skillGroups: SkillGroupItem[];
  /** The fields skill groups can be in; empty when there are none. */
  skillTracks: SkillTrackItem[];
  languages: LanguageItem[];
  /** Hobbies and interests, as typed, in the order added. */
  interests: string[];
  experience: ExperienceItem[];
  /** Experience groups in the order set by hand; empty when the roles aren't grouped. */
  experienceGroups: GroupItem[];
  projects: ProjectItem[];
  education: EducationItem[];
  /** Courses and certificates, with the ones kept off resumes too. */
  courses: CourseItem[];
  /** In the order set by hand, with the ones kept off resumes too. */
  publications: PublicationItem[];
  references: ReferenceItem[];
  /** "Facts about me": never on a document, only given to the AI. */
  facts: FactItem[];
};

/** Facts for one person or one application: plenty, and still a prompt a local model can take. */
export const MAX_FACTS = 50;

/** The facts worth sending: trimmed, without empty ones. */
export function factTexts(facts: { text: string }[]): string[] {
  return facts.map((fact) => fact.text.trim()).filter(Boolean);
}

/** The publications a resume shows: those with "Show on resumes" on and a citation. */
export function resumePublications(publications: readonly PublicationItem[]): PublicationItem[] {
  return publications.filter((entry) => entry.onResumes && entry.citation.trim() !== "");
}

/** The courses a resume shows: those with "Show on resumes" on and a name. */
export function resumeCourses(courses: readonly CourseItem[]): CourseItem[] {
  return courses.filter((entry) => entry.onResumes && entry.name.trim() !== "");
}

/** How many required Basics fields have something in them. */
export function filledBasics(basics: Record<BasicsField, string>): number {
  return REQUIRED_BASICS.filter((field) => basics[field].trim() !== "").length;
}

/** Age in whole years on `today`, from a "YYYY-MM-DD" date of birth; null without a valid one. */
export function ageOn(dob: string, today: Date): number | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dob);
  if (!match) return null;
  const [year, month, day] = match.slice(1).map(Number);
  let age = today.getFullYear() - year;
  const beforeBirthday =
    today.getMonth() + 1 < month || (today.getMonth() + 1 === month && today.getDate() < day);
  if (beforeBirthday) age -= 1;
  return age >= 0 && age < 150 ? age : null;
}

/** "18 April 1992" from a "YYYY-MM-DD" date of birth, in the locale's words and digits; "" without a valid one. */
export function formatBirthDate(dob: string, locale = "en-US"): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dob);
  if (!match) return "";
  const [year, month, day] = match.slice(1).map(Number);
  // Gregorian, like the other dates (formatMonthYear).
  return new Intl.DateTimeFormat(`${locale}-u-ca-gregory`, { dateStyle: "long", timeZone: "UTC" }).format(
    Date.UTC(year, month - 1, day),
  );
}

/**
 * Profile strength (PRO-9): filled required Basics fields ÷ 6 × 40, plus 30
 * for any experience, 15 for any education and 15 for any skills. Optional
 * sections and fields don't count (#216), so it reaches 100% without them.
 */
export function profileStrength(profile: {
  basics: Record<BasicsField, string>;
  experience: number;
  education: number;
  skills: number;
}): { percent: number; hint: string } {
  const percent = Math.round(
    (filledBasics(profile.basics) / REQUIRED_BASICS.length) * 40 +
      (profile.experience > 0 ? 30 : 0) +
      (profile.education > 0 ? 15 : 0) +
      (profile.skills > 0 ? 15 : 0),
  );
  const hint =
    percent === 100
      ? "All set. The optional sections are there if they help."
      : percent >= 90
        ? "Looking great. The AI has plenty to work with."
        : percent >= 50
          ? "Nice progress. A bit more detail makes tailoring sharper."
          : "A good start. Experience matters most.";
  return { percent, hint };
}

type StartDate = Pick<DateSpan, "startYear" | "startMonth">;

/**
 * Orders entries newest first by start date (entries without one go last),
 * then by their `sort` value.
 */

export function byStartDateDesc(a: StartDate & { sort: number }, b: StartDate & { sort: number }): number {
  const key = (entry: StartDate) =>
    entry.startYear === null ? -Infinity : entry.startYear * 12 + (entry.startMonth ?? 0);
  return key(b) - key(a) || a.sort - b.sort;
}

/** How experience, projects, education and courses are ordered (E4-9): by date until an entry is moved by hand. */
export type EntryOrder = "date" | "manual";

/** The entries in the section's order, as a new array. */
export function inEntryOrder<T extends StartDate & { sort: number }>(entries: readonly T[], order: EntryOrder): T[] {
  return entries.toSorted(order === "manual" ? (a, b) => a.sort - b.sort : byStartDateDesc);
}

/** Whether two skill or language names are the same, ignoring case ("Figma" and "figma"). */
export function sameName(a: string, b: string): boolean {
  return a.trim().localeCompare(b.trim(), undefined, { sensitivity: "accent" }) === 0;
}

/** Months of experience in the profile, counting overlapping roles once; a career break isn't experience. */
export function experienceMonths(profile: Pick<ProfileData, "experience">, today: Date): number {
  const now = today.getFullYear() * 12 + today.getMonth();
  const months = new Set<number>();
  for (const entry of profile.experience) {
    if (entry.startYear === null || entry.careerBreak) continue;
    const start = entry.startYear * 12 + (entry.startMonth ?? 1) - 1;
    const end = entry.current
      ? now
      : entry.endYear !== null
        ? entry.endYear * 12 + (entry.endMonth ?? 12) - 1
        : start;
    for (let month = start; month <= Math.min(end, now); month++) months.add(month);
  }
  return months.size;
}
