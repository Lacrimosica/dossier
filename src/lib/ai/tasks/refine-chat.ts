import { z } from "zod";

import { DocumentKind, Tone } from "@/generated/prisma/enums";
import { SIGN_OFF_UNIT, type Extracted, type Match, type Unit, type UnitEdit } from "@/lib/application-data";
import { emailParts } from "@/lib/application-email";
import { knownLanguage } from "@/lib/document-language";
import { isFrameUnit } from "@/lib/letter-frame";
import type { ProfileData } from "@/lib/profile";
import { TONES } from "@/lib/tones";
import { cleanSkills, isGroupUnit, isPublicationUnit, sameSkills, unitPlace, unitSkills, unitTitle } from "@/lib/unit-text";

import { claimSources, guardSources, unverifiedFacts } from "../fact-guard";

import {
  applicationFacts,
  BULLET_RULES,
  candidateFacts,
  CREATIVITY,
  jobForPrompt,
  languageRule,
  NO_EM_DASHES,
  PLAIN_WORDING,
  postingAsPublished,
  profileForPrompt,
  system,
  truthfulness,
  UNTRUSTED_POSTING,
  type Task,
} from "./prompt-parts";

export const REFINE_CHAT_VERSION = "refine-chat@15";

const answerSchema = z.object({
  reply: z.string(),
  edits: z.array(
    z.object({
      document: z.enum(DocumentKind),
      unitId: z.string(),
      text: z.string(),
      /** A role's or project's new skills; null leaves them. */
      skills: z.array(z.string()).nullable().default(null),
      /** A role's new title or a degree's new name on this resume; null leaves it. */
      title: z.string().nullable().default(null),
      /** A new place on this resume (a role's or degree's, or the headline's "City, Country"); null leaves it. */
      place: z.string().nullable().default(null),
    }),
  ),
  /** A different cover letter tone, only when asked for one. */
  tone: z.enum(Tone).nullable(),
  /** The documents' new language, only when asked to write them in another one. */
  language: z.string().nullable().default(null),
  declined: z.boolean(),
});

const INSTRUCTIONS = `You help a candidate refine their tailored resume, cover letter and application email for one job, and answer as JSON.

- Change only what the request asks for. Each edit replaces one unit's whole text: give its document (RESUME, COVER_LETTER or EMAIL), its unitId and the new text. For a role or project, write bullets one per line without bullet characters.
- A request can be about several units at once, such as all of an employer's roles: edit any of them it needs. A role can't be removed or merged into another here, and its employer and dates come from the profile. To condense an employer's roles, give each role only its own work, without repeating a bullet across roles, and say in reply that they can use "Leave out" on a role they don't need.
- A role's or project's unit lists the skills shown under it ("skills"). To change them, give skills: the whole new list, in the order to show them; otherwise null. Use only skills from the candidate's profile or already in that list. To change only the skills, give the unit's text unchanged.
- A role's unit shows its title on this resume ("title"), and a degree's unit (unitId starting with "education:") the degree's name. To change it, such as translating it into the resume's language or using the posting's wording for the same job, give title: the new title; otherwise null. Keep the same job and seniority, and the same degree and level: never make either sound more senior, higher or different from what the profile says. A degree's school and dates come from the profile. To change only the title, give the unit's text unchanged.
- A role's and a degree's unit show their place ("place"), and the headline unit (unitId "headline") the place under the candidate's name, as "City, Country". To change one, such as translating a city or country into the resume's language ("Milan, Italy" is "Milano, Italia" in Italian), give place: the new place; otherwise null. Keep the same place: only its name changes. Changing the headline's place changes it in the cover letter's sender too. To change only the place, give the unit's text unchanged.
- The skills unit (unitId "skills") is plain text. To sort the skills into categories, write one category per line, its name, a colon, then its skills: "Backend: TypeScript, NestJS", a newline, "Frontend: React, CSS". Put skills that fit no category on a last line without a name. Use only skills already on the resume or in the candidate's profile; a category's name is your own label for them, not a new skill.
- A unit whose unitId starts with "group:" is a heading over a group of roles on the resume; its text is the heading. Change it like any unit, such as translating it; keep its meaning.
- language: when the request asks for the documents in another language ("translate my resume into Italian"), that language's English name ("Italian"), and translate every unit of the resume, the letter and the email into it, with each role's title and place, each degree's name and place, the headline's place and the headings; otherwise null. This overrides the language you were told to write in. The app then puts the dates, section headings and language levels in that language itself. Names of employers, schools, products and publications stay as they are.
- Never edit a publication (a resume unit whose unitId starts with "publication:"): it's the candidate's citation, as they wrote it. If asked to, say they can edit it or leave it out themselves.
- The email goes out with the resume and cover letter attached. Its "to" unit is the recipient ("Name <address>"), "subject" its subject line and "body" the whole message, from the greeting to the sign-off and the candidate's name.
- tone: set it (WARM, DIRECT or FORMAL) only when the request asks for a different tone for the letter; otherwise null. When you change the tone, rewrite the letter's paragraphs to match. A different tone for the email is an edit to the email, not a new tone.
- If the request needs facts the profile doesn't have (a skill, employer, number, credential…), don't make them up: set declined to true, make no edits, and say in reply what the candidate could add to their profile first.
- reply: one or two friendly sentences saying what you changed, or why you didn't.`;

export type ChatTurn = { role: "user" | "assistant"; text: string };

export type RefineInput = {
  request: string;
  /** Earlier messages, oldest first. */
  history: ChatTurn[];
  /** The unit the request is about, if the user picked one ("About: Summary"). */
  target: string | null;
  /** The document on screen, which a request without a target is most likely about. */
  viewing?: DocumentKind | null;
  resume: Unit[];
  letter: Unit[];
  /** The application's email, when it has one. */
  email?: Unit[];
  profile: ProfileData;
  extracted: Extracted;
  /** What's covered and what's a gap, so an edit doesn't write a gap in (.scratch/resume-tailoring). */
  match: Match | null;
  tone: Tone;
  /** What the candidate tells the AI for this application (APP-15). */
  facts: string[];
  /** The posting as pasted: read by the model, and backing for the letter's and email's fact guard. */
  posting: string;
};

export type Refinement = { reply: string; edits: UnitEdit[]; tone: Tone | null; language: string | null; declined: boolean };

/** How the request says which document is on screen. */
const LOOKING_AT: Record<DocumentKind, string> = {
  [DocumentKind.RESUME]: "the resume",
  [DocumentKind.COVER_LETTER]: "the cover letter",
  [DocumentKind.EMAIL]: "the email",
};

/** Only the last messages go along; older ones rarely matter and cost context. */
const HISTORY = 10;

/** APP-7, APP-9: a reply plus unit edits (with what they replace, for Undo), or a decline with guidance. */
export const refineChat: Task<RefineInput, Refinement> = async (provider, input, options) => {
  const { request, history, target, viewing, resume, letter, email = [], profile, extracted, match, tone, facts, posting } = input;
  const looking = viewing ? LOOKING_AT[viewing] : null;
  const answer = await provider.complete({
    system: system(
      INSTRUCTIONS,
      `Current letter tone: ${TONES[tone].label}.`,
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
          `The resume's units:\n${JSON.stringify(resume, null, 2)}`,
          `The cover letter's units:\n${JSON.stringify(letter, null, 2)}`,
          email.length > 0 && `The email's units:\n${JSON.stringify(email, null, 2)}`,
          applicationFacts(facts),
        ]
          .filter(Boolean)
          .join("\n\n"),
      },
      { role: "assistant", content: "Understood. What would you like to change?" },
      ...history.slice(-HISTORY).map((turn) => ({ role: turn.role, content: turn.text })),
      { role: "user", content: target ? `About ${target}: ${request}` : looking ? `(I'm looking at ${looking}.) ${request}` : request },
    ],
    schema: answerSchema,
    schemaName: "refinement",
    creativity: options.creativity,
    signal: options.signal,
  });

  const newTone = answer.tone && answer.tone !== tone ? answer.tone : null;
  // Only a language the app knows by name, spelled its way, and only a different one.
  const asked = answer.declined ? undefined : knownLanguage(answer.language);
  const newLanguage = asked && asked.name.toLowerCase() !== (options.language ?? "").trim().toLowerCase() ? asked.name : null;
  // The resume's claims are backed by the profile only. For the letter and email the posting counts, and
  // so does the email's recipient: its greeting names them, from the posting or typed in by the user.
  const sources = options.strict
    ? {
        resume: claimSources(profile, extracted, match, facts),
        other: guardSources(profile, extracted, [posting, emailParts(email).to].join("\n"), facts),
      }
    : null;
  const documents = { [DocumentKind.RESUME]: resume, [DocumentKind.COVER_LETTER]: letter, [DocumentKind.EMAIL]: email };
  // A role's skills come from the profile, or the list it has: in strict mode a
  // skill the candidate never named is left out, like any invented fact (E6-6).
  const skillsAs = (names: string[], current: string[]) => {
    const known = new Map([...profile.skills.map((skill) => skill.name), ...current].map((name) => [name.toLowerCase(), name]));
    return cleanSkills(names).flatMap((name) => {
      const spelled = known.get(name.toLowerCase());
      return spelled ? [spelled] : options.strict ? [] : [name];
    });
  };
  // Only units that exist, each once; the text and skills they replace are kept for Undo (APP-8).
  const edits = new Map<string, UnitEdit>();
  if (!answer.declined) {
    for (const edit of answer.edits) {
      const unit = documents[edit.document].find((entry) => entry.id === edit.unitId);
      // A publication stays as the candidate wrote it (#218).
      if (!unit || isPublicationUnit(unit.id)) continue;
      const text = edit.text.trim();
      const newText = Boolean(text) && text !== unit.text;
      const before = edit.document === DocumentKind.RESUME ? unitSkills(unit, profile) : null;
      const skills = before && edit.skills ? skillsAs(edit.skills, before) : null;
      const newSkills = before !== null && skills !== null && !sameSkills(skills, before);
      const titleBefore = edit.document === DocumentKind.RESUME ? unitTitle(unit, profile) : null;
      const title = edit.title?.trim() ?? "";
      const newTitle = titleBefore !== null && Boolean(title) && title !== titleBefore;
      const placeBefore = edit.document === DocumentKind.RESUME ? unitPlace(unit, profile) : null;
      const place = edit.place?.trim() ?? "";
      const newPlace = placeBefore !== null && Boolean(place) && place !== placeBefore;
      if (!newText && !newSkills && !newTitle && !newPlace) continue;
      // E6-6: in strict mode, note what the profile and posting don't back. Text kept as it was keeps its hints.
      // A group's heading is a heading, not a claim, and a translated one never matches the profile.
      const checked =
        edit.document === DocumentKind.EMAIL ? unit.id !== "to" : unit.id !== SIGN_OFF_UNIT && !isFrameUnit(unit.id) && !isGroupUnit(unit.id);
      // A new title is checked with the role's text, so a translated title can't bring in a name or number.
      const unverified = !newText && !newTitle
        ? (unit.unverified ?? [])
        : sources && checked
          ? unverifiedFacts(
              [newText ? text : unit.text, newTitle ? title : ""].join("\n"),
              edit.document === DocumentKind.RESUME ? sources.resume : sources.other,
            )
          : [];
      edits.set(`${edit.document} ${unit.id}`, {
        document: edit.document,
        unitId: unit.id,
        text: newText ? text : unit.text,
        previousText: unit.text,
        ...(unverified.length > 0 ? { unverified } : {}),
        ...(unit.unverified?.length ? { previousUnverified: unit.unverified } : {}),
        ...(newSkills ? { skills, previousSkills: before } : {}),
        ...(newTitle ? { title, previousTitle: titleBefore } : {}),
        // Not run past the fact guard: a translated place's name is never the profile's.
        ...(newPlace ? { place, previousPlace: placeBefore } : {}),
      });
    }
    // A new tone brings its own sign-off in English letters (APP-10).
    const signOff = letter.find((unit) => unit.id === SIGN_OFF_UNIT);
    const english = /^english$/i.test(options.language ?? extracted.language ?? "English");
    if (newTone && signOff && english) {
      edits.set(`${DocumentKind.COVER_LETTER} ${SIGN_OFF_UNIT}`, {
        document: DocumentKind.COVER_LETTER,
        unitId: SIGN_OFF_UNIT,
        text: TONES[newTone].signOff,
        previousText: signOff.text,
      });
    }
  }
  return {
    data: { reply: answer.reply.trim(), edits: [...edits.values()], tone: answer.declined ? null : newTone, language: newLanguage, declined: answer.declined },
    promptVersion: REFINE_CHAT_VERSION,
  };
};
