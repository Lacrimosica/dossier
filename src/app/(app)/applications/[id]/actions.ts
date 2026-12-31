"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { Prisma } from "@/generated/prisma/client";
import { ChatRole, DocumentKind, LanguageLevel, VersionCause } from "@/generated/prisma/enums";
import { action, ActionError } from "@/lib/action";
import { isAiConfigured } from "@/lib/ai/config";
import { editsSchema, extractedSchema, HEADLINE_UNIT, matchSchema, trimmedSchema, unitsSchema, withSkillAdded } from "@/lib/application-data";
import { WRITTEN_EMAIL_UNITS } from "@/lib/application-email";
import { documentLabels } from "@/lib/document-labels";
import { updateDocuments } from "@/lib/document-units";
import { DOCUMENT_LABELS } from "@/lib/file-name";
import { syncInterviewToCalendar } from "@/lib/google/availability";
import { GoogleError } from "@/lib/google/errors";
import { isFrameUnit, withFrame, WRITTEN_FRAME_UNITS } from "@/lib/letter-frame";
import { saveVersion } from "@/lib/document-versions";
import { refineJob, refineJobKey } from "@/lib/jobs/refine";
import { regenerateUnitJob, unitJobKey } from "@/lib/jobs/regenerate-unit";
import { findUnfinishedJobs, startJob } from "@/lib/jobs/runner";
import { emailJobKey, writeEmailJob } from "@/lib/jobs/write-email";
import { letterJobKey, writeLetterJob } from "@/lib/jobs/write-letter";
import { addToResume, offResume } from "@/lib/off-resume";
import { changesFor, inProfileLanguage, onResumeOnly } from "@/lib/on-resume-only";
import { prisma } from "@/lib/prisma";
import { checkProfileChanges, MAX_CHANGES, undoStepSchema } from "@/lib/profile-changes";
import { applyProfileChanges, undoProfileChanges } from "@/lib/profile-changes-apply";
import { loadProfile } from "@/lib/profile-data";
import { findOrCreateSkill } from "@/lib/profile-entries";
import { loadSettings } from "@/lib/settings-data";
import { similarBullet } from "@/lib/similar-bullet";
import {
  bulletLines,
  cleanSkills,
  cleanUnitText,
  GROUP_UNIT_PREFIX,
  isBulletUnit,
  isGroupUnit,
  isPublicationUnit,
  sameSkills,
  targetName,
  unitName,
  unitPlace,
  unitSkills,
  unitTitle,
} from "@/lib/unit-text";

const GONE = "That application no longer exists.";
const PART_GONE = "That part of the document no longer exists. Reload the page to see what's there now.";

const refresh = (id: string) => revalidatePath(`/applications/${id}`);

/** The Resume tab's layout switch (APP-4): the theme's own layout, or a single column. */
export const setFollowThemeLayout = action(
  z.object({ id: z.string().min(1), follow: z.boolean() }),
  async ({ id, follow }) => {
    const { count } = await prisma.application.updateMany({ where: { id }, data: { followThemeLayout: follow } });
    if (count === 0) throw new ActionError(GONE);
    refresh(id);
    return null;
  },
);

/** The Resume tab's Photo switch (#224): show the profile photo on this resume or not, whatever the profile says. */
export const setShowPhoto = action(z.object({ id: z.string().min(1), show: z.boolean() }), async ({ id, show }) => {
  const { count } = await prisma.application.updateMany({ where: { id }, data: { showPhoto: show } });
  if (count === 0) throw new ActionError(GONE);
  refresh(id);
  return null;
});

/** The Resume tab's Locations switch: show where each role was on this resume, whatever the setting or tailoring said. */
export const setShowLocations = action(z.object({ id: z.string().min(1), show: z.boolean() }), async ({ id, show }) => {
  const { count } = await prisma.application.updateMany({ where: { id }, data: { showLocations: show } });
  if (count === 0) throw new ActionError(GONE);
  refresh(id);
  return null;
});

/** The Resume tab's Footer switch: print the privacy clause, place, date and signature on this resume, whatever the setting says. */
export const setShowFooter = action(z.object({ id: z.string().min(1), show: z.boolean() }), async ({ id, show }) => {
  const { count } = await prisma.application.updateMany({ where: { id }, data: { showFooter: show } });
  if (count === 0) throw new ActionError(GONE);
  refresh(id);
  return null;
});

/** The Resume tab's Signature date: the day on this resume's footer; null goes back to the day it was sent, or today. */
export const setSignatureDate = action(z.object({ id: z.string().min(1), date: z.iso.date().nullable() }), async ({ id, date }) => {
  const { count } = await prisma.application.updateMany({ where: { id }, data: { signatureDate: date ? new Date(date) : null } });
  if (count === 0) throw new ActionError(GONE);
  refresh(id);
  return null;
});

/**
 * The Resume tab's Group order switch: the experience groups in the profile's
 * order on this resume, rather than the order tailoring chose for the posting.
 */
export const setProfileGroupOrder = action(z.object({ id: z.string().min(1), follow: z.boolean() }), async ({ id, follow }) => {
  const { count } = await prisma.application.updateMany({ where: { id }, data: { profileGroupOrder: follow } });
  if (count === 0) throw new ActionError(GONE);
  refresh(id);
  return null;
});

/**
 * The Resume tab's Skills per company switch: a promotion's skills on one
 * line after its last role, so they don't split the latest role's points
 * from the earlier titles (.scratch/experience-groups).
 */
export const setCompanySkills = action(z.object({ id: z.string().min(1), gather: z.boolean() }), async ({ id, gather }) => {
  const { count } = await prisma.application.updateMany({ where: { id }, data: { companySkills: gather } });
  if (count === 0) throw new ActionError(GONE);
  refresh(id);
  return null;
});

/**
 * The Resume tab's Skill categories switch: the skills section a line per
 * category, each led by its label ("Backend: TypeScript, NestJS"), for when
 * the person or the Refine chat sorted the skills into categories.
 */
export const setSkillCategories = action(z.object({ id: z.string().min(1), split: z.boolean() }), async ({ id, split }) => {
  const { count } = await prisma.application.updateMany({ where: { id }, data: { skillCategories: split } });
  if (count === 0) throw new ActionError(GONE);
  refresh(id);
  return null;
});

/**
 * The Theme menu on the Resume and Cover letter tabs (#226, public issue 10):
 * gives the application's resume and cover letter another theme, together.
 * Only their look changes, so nothing is written again.
 */
export const setApplicationTheme = action(z.object({ id: z.string().min(1), themeId: z.string().min(1) }), async ({ id, themeId }) => {
  if (!(await prisma.theme.count({ where: { id: themeId } }))) {
    throw new ActionError("That theme doesn't exist anymore. Reload the page to see your themes.");
  }
  if (!(await prisma.application.count({ where: { id } }))) throw new ActionError(GONE);
  await prisma.document.updateMany({
    where: { applicationId: id, kind: { in: [DocumentKind.RESUME, DocumentKind.COVER_LETTER] } },
    data: { themeId },
  });
  refresh(id);
  return null;
});

/**
 * The next interview's date and time (E9-9), or null to remove it. It shows
 * on the dashboard's "Worth a look" while the application is in Interview,
 * and while Dossier keeps interviews in Google Calendar, the event is added,
 * moved or deleted to match.
 */
export const setInterviewDate = action(
  z.object({ id: z.string().min(1), at: z.iso.datetime().nullable() }),
  async ({ id, at }, { toast }) => {
    const { count } = await prisma.application.updateMany({ where: { id }, data: { nextInterviewAt: at ? new Date(at) : null } });
    if (count === 0) throw new ActionError(GONE);
    refresh(id);
    try {
      const { inCalendar } = await syncInterviewToCalendar(id);
      if (inCalendar) toast(at ? "Interview date saved, in your calendar too." : "Interview date removed, from your calendar too.");
      else toast(at ? "Interview date saved. It'll show on your dashboard." : "Interview date removed.");
    } catch (error) {
      if (!(error instanceof GoogleError)) throw error;
      toast(`${at ? "Interview date saved" : "Interview date removed"}, but your calendar wasn't changed: ${error.message}`);
    }
    return null;
  },
);

/**
 * Saves a unit edited by hand (APP-6). `expected` is the text the editor
 * started from: if the unit changed since (an AI rewrite that finished
 * meanwhile), nothing is saved, so neither version is lost unseen. The
 * text is the user's own, so the fact guard's hints go. A role's or
 * project's skills come along when they were changed, and from then on
 * this resume keeps its own.
 */
export const saveUnit = action(
  z.object({
    id: z.string().min(1),
    document: z.enum(DocumentKind),
    unitId: z.string().min(1),
    text: z.string().max(10_000),
    expected: z.string(),
    skills: z.array(z.string().max(100)).max(100).optional(),
  }),
  async ({ id, document, unitId, text, expected, skills }) => {
    const clean = cleanUnitText(unitId, text);
    // The email's recipient may be left empty, for the mail app to fill in.
    // A role may have no points: an earlier title after a promotion often
    // shows only the progression, its dates and title (.scratch/experience-groups).
    const mayBeEmpty = (document === DocumentKind.EMAIL && unitId === "to") || (document === DocumentKind.RESUME && unitId.startsWith("experience:"));
    if (!clean && !mayBeEmpty) {
      throw new ActionError("Write something first, or cancel to keep it as it was.");
    }

    await updateDocuments(id, async (documents) => {
      const units = documents[document];
      const unit = units?.find((entry) => entry.id === unitId);
      // A letter written before E8-11 shows its frame without storing it: the first edit stores that part.
      if (!unit && units && document === DocumentKind.COVER_LETTER && isFrameUnit(unitId)) {
        documents[document] = withFrame(units, { [unitId]: clean });
        return;
      }
      if (!unit) throw new ActionError(PART_GONE);
      if (unit.text !== expected) {
        throw new ActionError("This part changed while you were editing it. Copy your text, cancel, and edit the new version.");
      }
      unit.text = clean;
      delete unit.unverified;
      if (skills && document === DocumentKind.RESUME && isBulletUnit(unitId)) unit.skills = cleanSkills(skills);
    });
    refresh(id);
    return { text: clean };
  },
);

const unitInput = { id: z.string().min(1), document: z.enum(DocumentKind), unitId: z.string().min(1) };

/**
 * "Regenerate" (E8-4): rewrites one unit in the background and returns the
 * job's id. Asking again while it's being rewritten follows the same job.
 */
export const startRegenerating = action(
  z.object({
    ...unitInput,
    /** For a letter part an older letter only shows (E8-11): the text on screen, stored before it's rewritten. */
    shown: z.string().trim().min(1).max(2000).optional(),
  }),
  async ({ id, document, unitId, shown }) => {
    const frame = document === DocumentKind.COVER_LETTER && isFrameUnit(unitId);
    // The sender, date and signature come from the profile and the day, not the AI (E8-11).
    if ((frame && !WRITTEN_FRAME_UNITS.has(unitId)) || (document === DocumentKind.EMAIL && !WRITTEN_EMAIL_UNITS.has(unitId))) {
      throw new ActionError("This part isn't written by the AI. Edit it instead.");
    }
    // A publication is the user's own citation (#218).
    if (document === DocumentKind.RESUME && isPublicationUnit(unitId)) {
      throw new ActionError("A publication stays as you wrote it. Edit it instead.");
    }
    if (frame && shown) {
      await updateDocuments(id, async (documents) => {
        const units = documents[document];
        if (units && !units.some((entry) => entry.id === unitId)) documents[document] = withFrame(units, { [unitId]: shown });
      });
    }
    const row = await prisma.document.findUnique({ where: { applicationId_kind: { applicationId: id, kind: document } } });
    const unit = row && unitsSchema.parse(row.units).find((entry) => entry.id === unitId);
    if (!unit) throw new ActionError(PART_GONE);

    for (const job of await findUnfinishedJobs(unitJobKey(id))) {
      const input = regenerateUnitJob.input.safeParse(job.input);
      if (input.success && input.data.document === document && input.data.unitId === unitId) return job.id;
    }
    return startJob(regenerateUnitJob, { applicationId: id, document, unitId, from: unit.text }, { key: unitJobKey(id), applicationId: id });
  },
);

/**
 * Undo on the "Rewrote the summary." toast (E8-4): puts the previous
 * version back, unless the unit has changed again since.
 */
export const restoreUnit = action(
  z.object({
    ...unitInput,
    text: z.string().max(10_000),
    unverified: z.array(z.string()).optional(),
    /** The text it has now, which Undo replaces. */
    expected: z.string(),
  }),
  async ({ id, document, unitId, text, unverified, expected }) => {
    await updateDocuments(id, async (documents) => {
      const unit = documents[document]?.find((entry) => entry.id === unitId);
      if (!unit) throw new ActionError(PART_GONE);
      if (unit.text !== expected) throw new ActionError("It's been changed again since, so this can't be undone.");
      unit.text = text;
      if (unverified?.length) unit.unverified = unverified;
      else delete unit.unverified;
    }, { version: { cause: VersionCause.UNDONE } });
    refresh(id);
    return null;
  },
);

/** The answer on the Job posting tab, where there's nothing to change. */
const POSTING_REPLY = "I can change the resume, the cover letter or the email. Switch to one of them, or hover a section and pick “Ask AI”.";

/**
 * Sends a message from the Refine with AI panel (E8-5): saves it and starts
 * the reply in the background, returning the job's id. On the Job posting
 * tab without a picked unit, the reply comes at once and needs no AI.
 */
export const sendMessage = action(
  z.object({
    id: z.string().min(1),
    text: z.string().trim().min(1, "Write what should change first.").max(2000),
    /** The document on screen; null on the Job posting and Notes tabs, and on the Email tab before there's an email. */
    viewing: z.enum(DocumentKind).nullable(),
    /** The unit picked with "Ask AI", or an employer's roles picked together. */
    target: z.object({ document: z.enum(DocumentKind), unitIds: z.array(z.string().min(1)).min(1).max(50) }).nullable(),
  }),
  async ({ id, text, viewing, target }) => {
    if (!(await prisma.application.count({ where: { id } }))) throw new ActionError(GONE);

    if (!viewing && !target) {
      const now = Date.now();
      await prisma.chatMessage.createMany({
        data: [
          { applicationId: id, role: ChatRole.USER, text, createdAt: new Date(now) },
          { applicationId: id, role: ChatRole.AI, text: POSTING_REPLY, createdAt: new Date(now + 1) },
        ],
      });
      refresh(id);
      return { jobId: null };
    }

    if (!(await isAiConfigured())) throw new ActionError("That needs an AI provider. Choose one in Settings → AI provider.");
    if ((await findUnfinishedJobs(refineJobKey(id))).length > 0) {
      throw new ActionError("I'm still working on your last message. Send this one when I'm done.");
    }
    let targetLabel: string | null = null;
    if (target) {
      const row = await prisma.document.findUnique({ where: { applicationId_kind: { applicationId: id, kind: target.document } } });
      const units = row ? unitsSchema.parse(row.units) : [];
      const picked = target.unitIds.flatMap((unitId) => units.find((entry) => entry.id === unitId) ?? []);
      if (picked.length < target.unitIds.length) throw new ActionError(PART_GONE);
      targetLabel = targetName(picked).label;
    }

    const message = await prisma.chatMessage.create({
      data: { applicationId: id, role: ChatRole.USER, text, targetUnit: targetLabel },
      select: { id: true },
    });
    const jobId = await startJob(refineJob, { applicationId: id, messageId: message.id, request: text, target, viewing }, { key: refineJobKey(id), applicationId: id });
    refresh(id);
    return { jobId };
  },
);

/** "A, B and C" */
const listOf = (names: string[]) => (names.length <= 1 ? names.join("") : `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`);

/**
 * "Undo" under a reply in the chat (E8-6, APP-8): puts back what the reply
 * changed, units and tone, all or nothing. A unit edited again since is
 * never overwritten; the answer says which.
 */
export const undoMessage = action(z.object({ id: z.string().min(1), messageId: z.string().min(1) }), async ({ id, messageId }) => {
  const message = await prisma.chatMessage.findFirst({ where: { id: messageId, applicationId: id, role: ChatRole.AI } });
  const edits = message && editsSchema.safeParse(message.edits);
  if (!message || !edits?.success || edits.data.length === 0) throw new ActionError("There's nothing to undo in that message.");
  if (message.undone) throw new ActionError("That's already undone.");

  const profile = await loadProfile();
  await updateDocuments(id, async (documents, tx) => {
    const changed = edits.data.flatMap((edit) => {
      const unit = documents[edit.document]?.find((entry) => entry.id === edit.unitId);
      const same =
        unit?.text === edit.text &&
        (!edit.skills || sameSkills(unitSkills(unit, profile) ?? [], edit.skills)) &&
        (edit.title === undefined || unitTitle(unit, profile) === edit.title) &&
        (edit.place === undefined || unitPlace(unit, profile) === edit.place);
      return same ? [] : [`the ${unitName(unit ?? { id: edit.unitId, label: "" })}`];
    });
    if (changed.length > 0) {
      throw new ActionError(
        `You've changed ${listOf(changed)} since, so undoing this would overwrite that. Edit ${changed.length === 1 ? "it" : "them"} by hand instead.`,
      );
    }
    for (const edit of edits.data) {
      const unit = documents[edit.document]!.find((entry) => entry.id === edit.unitId)!;
      unit.text = edit.previousText;
      if (edit.previousUnverified?.length) unit.unverified = edit.previousUnverified;
      else delete unit.unverified;
      if (edit.previousSkills) unit.skills = edit.previousSkills;
      if (edit.previousTitle !== undefined) {
        // Back to the profile's title, the resume follows the profile again.
        delete unit.title;
        if (unitTitle(unit, profile) !== edit.previousTitle) unit.title = edit.previousTitle;
      }
      if (edit.previousPlace !== undefined) {
        delete unit.place;
        if (unitPlace(unit, profile) !== edit.previousPlace) unit.place = edit.previousPlace;
      }
      // A group heading back to the profile's name is the profile's again, so a rename shows.
      const group = isGroupUnit(unit.id) && profile.experienceGroups.find((entry) => `${GROUP_UNIT_PREFIX}${entry.id}` === unit.id);
      if (group && unit.text === group.name.trim()) {
        const units = documents[edit.document]!;
        units.splice(units.indexOf(unit), 1);
      }
    }
    if (message.previousTone) await tx.application.update({ where: { id }, data: { tone: message.previousTone } });
    if (message.previousLanguage !== null) await tx.application.update({ where: { id }, data: { language: message.previousLanguage } });
    // Only once, even when two clicks race.
    const { count } = await tx.chatMessage.updateMany({ where: { id: messageId, undone: false }, data: { undone: true } });
    if (count === 0) throw new ActionError("That's already undone.");
  }, { version: { cause: VersionCause.UNDONE } });
  refresh(id);
  return { edited: edits.data.map(({ document, unitId }) => ({ document, unitId })) };
});

/**
 * "Clear" in the Refine with AI panel: deletes the conversation, so it starts
 * over. The documents keep every change the chat made; only the messages,
 * and with them their Undo, go. Not while a reply is being written, whose
 * answer would land in the cleared chat.
 */
export const clearChat = action(z.object({ id: z.string().min(1) }), async ({ id }) => {
  if (!(await prisma.application.count({ where: { id } }))) throw new ActionError(GONE);
  if ((await findUnfinishedJobs(refineJobKey(id))).length > 0) {
    throw new ActionError("I'm still working on your last message. Clear the chat when I'm done.");
  }
  await prisma.chatMessage.deleteMany({ where: { applicationId: id } });
  refresh(id);
  return null;
});

/**
 * "+ Add to profile" on the Job posting tab (E8-7, NEW-5): adds a missing
 * skill to the profile, and the requirement becomes partly covered.
 */
export const addMatchSkill = action(z.object({ id: z.string().min(1), index: z.number().int().min(0) }), async ({ id, index }) => {
  const application = await prisma.application.findUnique({ where: { id }, select: { match: true, extracted: true } });
  if (!application) throw new ActionError(GONE);
  const match = matchSchema.safeParse(application.match);
  const extracted = extractedSchema.safeParse(application.extracted);
  const item = match.success ? match.data.items[index] : undefined;
  const requirement = extracted.success ? extracted.data.requirements[index] : undefined;
  if (!match.success || !item || item.result !== "gap" || requirement?.kind !== "skill" || !requirement.skill) {
    throw new ActionError("That requirement can't be added to your profile. Reload the page to see what's there now.");
  }

  const { skill } = await findOrCreateSkill(requirement.skill.trim());
  const items = match.data.items.map((entry, position) => (position === index ? withSkillAdded(entry, skill.name) : entry));
  await prisma.application.update({ where: { id }, data: { match: { items } } });
  refresh(id);
  return { name: skill.name };
});

// Private notes (E8-9, APP-14). They stay on this server and never go into
// a prompt: no AI task reads the Note table.

const noteBody = z.string().trim().min(1, "Write something first.").max(5000);

export const addNote = action(z.object({ id: z.string().min(1), body: noteBody }), async ({ id, body }) => {
  if (!(await prisma.application.count({ where: { id } }))) throw new ActionError(GONE);
  await prisma.note.create({ data: { applicationId: id, body } });
  refresh(id);
  return null;
});

const NOTE_GONE = "That note no longer exists.";

export const updateNote = action(
  z.object({ id: z.string().min(1), noteId: z.string().min(1), body: noteBody }),
  async ({ id, noteId, body }) => {
    const { count } = await prisma.note.updateMany({ where: { id: noteId, applicationId: id }, data: { body } });
    if (count === 0) throw new ActionError(NOTE_GONE);
    refresh(id);
    return null;
  },
);

/** Deletes a note at once; it comes back with its date through `restoreNote` (Undo on the toast). */
export const deleteNote = action(z.object({ id: z.string().min(1), noteId: z.string().min(1) }), async ({ id, noteId }) => {
  const note = await prisma.note.findFirst({ where: { id: noteId, applicationId: id } });
  if (!note) throw new ActionError(NOTE_GONE);
  await prisma.note.delete({ where: { id: note.id } });
  refresh(id);
  return { body: note.body, createdAt: note.createdAt.toISOString(), updatedAt: note.updatedAt.toISOString() };
});

export const restoreNote = action(
  z.object({ id: z.string().min(1), body: noteBody, createdAt: z.iso.datetime(), updatedAt: z.iso.datetime() }),
  async ({ id, body, createdAt, updatedAt }) => {
    if (!(await prisma.application.count({ where: { id } }))) throw new ActionError(GONE);
    await prisma.note.create({ data: { applicationId: id, body, createdAt: new Date(createdAt), updatedAt: new Date(updatedAt) } });
    refresh(id);
    return null;
  },
);

/**
 * "Leave out" (#217): takes a part off the tailored resume. It's listed with
 * what the page limit left out, so "Put back" brings it back to its place.
 * Returns where it is in that list, for Undo.
 */
export const leaveOutUnit = action(z.object({ id: z.string().min(1), unitId: z.string().min(1) }), async ({ id, unitId }) => {
  const cut = await updateDocuments(id, async (documents) => {
    const units = documents[DocumentKind.RESUME];
    const index = units ? units.findIndex((unit) => unit.id === unitId) : -1;
    if (!units || index < 0) throw new ActionError(PART_GONE);
    const [unit] = units.splice(index, 1);
    // A resume without a headline shows the profile's, so a headline left out stays, empty.
    if (unitId === HEADLINE_UNIT) units.splice(index, 0, { ...unit, text: "", unverified: undefined });
    return { kind: "unit" as const, unit, index, byHand: true as const };
  });
  // Written after the document itself: updateDocuments checks it wasn't changed meanwhile.
  const row = await prisma.document.findUniqueOrThrow({
    where: { applicationId_kind: { applicationId: id, kind: DocumentKind.RESUME } },
    select: { id: true, trimmed: true },
  });
  const earlier = trimmedSchema.safeParse(row.trimmed);
  const trimmed = [...(earlier.success ? earlier.data : []), cut];
  await prisma.document.update({ where: { id: row.id }, data: { trimmed } });
  refresh(id);
  return { index: trimmed.length - 1 };
});

/**
 * "Put back" (E10-10, #217): restores a part or bullets left out, by hand or
 * to fit the page limit. Putting back twice changes nothing more.
 */
export const putBackTrimmed = action(z.object({ id: z.string().min(1), index: z.number().int().min(0) }), async ({ id, index }) => {
  const row = await prisma.document.findUnique({ where: { applicationId_kind: { applicationId: id, kind: DocumentKind.RESUME } } });
  const trimmed = row ? trimmedSchema.safeParse(row.trimmed) : null;
  const item = trimmed?.success ? trimmed.data[index] : undefined;
  if (!row || !trimmed?.success || !item) throw new ActionError("That's already back. Reload the page to see the resume as it is.");

  await updateDocuments(id, async (documents) => {
    const units = documents[DocumentKind.RESUME];
    if (!units) throw new ActionError(PART_GONE);
    if (item.kind === "unit") {
      const at = units.findIndex((unit) => unit.id === item.unit.id);
      if (at < 0) units.splice(Math.min(item.index, units.length), 0, item.unit);
      // The headline left out in its place, empty.
      else if (item.unit.id === HEADLINE_UNIT && !units[at].text) units[at] = item.unit;
      return;
    }
    const unit = units.find((entry) => entry.id === item.unitId);
    if (!unit) throw new ActionError(PART_GONE);
    const lines = unit.text.split("\n");
    unit.text = [...lines, ...item.lines.filter((line) => !lines.includes(line))].filter(Boolean).join("\n");
  });
  const rest = trimmed.data.filter((_, position) => position !== index);
  await prisma.document.update({ where: { id: row.id }, data: { trimmed: rest.length > 0 ? rest : Prisma.DbNull } });
  refresh(id);
  return null;
});

/**
 * "Add" on what's in the profile but not on the tailored resume: puts it on as
 * the profile has it. `key` is an item of offResume(), worked out again here,
 * so the profile may have changed since the page was drawn. Returns the part
 * that changed.
 */
export const addFromProfile = action(z.object({ id: z.string().min(1), key: z.string().min(1) }), async ({ id, key }) => {
  const application = await prisma.application.findUnique({ where: { id }, select: { language: true } });
  if (!application) throw new ActionError(GONE);
  const profile = await loadProfile();
  const labels = documentLabels(application.language);
  const unitId = await updateDocuments(id, async (documents, tx) => {
    const units = documents[DocumentKind.RESUME];
    if (!units) throw new ActionError(PART_GONE);
    const row = await tx.document.findUniqueOrThrow({ where: { applicationId_kind: { applicationId: id, kind: DocumentKind.RESUME } }, select: { trimmed: true } });
    const trimmed = trimmedSchema.safeParse(row.trimmed);
    const item = offResume(profile, units, trimmed.success ? trimmed.data : [], labels).find((entry) => entry.key === key);
    if (!item) throw new ActionError("That's on the resume already, or no longer in your profile. Reload the page to see what's there now.");
    return addToResume(units, item, profile);
  });
  refresh(id);
  return { unitId };
});

// ─── Back to the profile (.scratch/profile-backprop) ─────────────────────────

const plural = (count: number, one: string, many: string) => (count === 1 ? one : many.replace("#", String(count)));

/**
 * "Add to profile" on what the tailored resume has and the profile doesn't.
 * `keys` are items of onResumeOnly(), worked out again here against the
 * profile and resume as they are now, so one that's gone (the profile caught
 * up, or the resume changed) is skipped and counted. In strict mode an item
 * the fact guard marked on the resume goes in only when its key is in
 * `confirmed`, the person's say-so. Everything is applied through
 * applyProfileChanges, so the toast's Undo is undoAddToProfile.
 */
export const addToProfile = action(
  z.object({
    id: z.string().min(1),
    keys: z.array(z.string().min(1).max(400)).min(1).max(200),
    confirmed: z.array(z.string().max(400)).max(200).default([]),
    /** The level picked for a language whose level the resume doesn't say. */
    levels: z.record(z.string().max(400), z.enum(LanguageLevel)).default({}),
  }),
  async ({ id, keys, confirmed, levels }) => {
    const application = await prisma.application.findUnique({
      where: { id },
      select: { language: true, documents: { where: { kind: DocumentKind.RESUME }, select: { units: true } } },
    });
    if (!application) throw new ActionError(GONE);
    const units = unitsSchema.safeParse(application.documents[0]?.units);
    if (!units.success) throw new ActionError(PART_GONE);
    const [profile, { strict, resumeLanguage }] = await Promise.all([loadProfile(), loadSettings()]);

    const sameLanguage = inProfileLanguage(application.language, resumeLanguage);
    const listed = onResumeOnly(profile, units.data, documentLabels(application.language), { sameLanguage }).filter((item) => keys.includes(item.key));
    const unsure = strict ? listed.filter((item) => item.unverified && !confirmed.includes(item.key)) : [];
    const picked = listed.filter((item) => !unsure.includes(item));
    const checked = checkProfileChanges(profile, changesFor(picked, levels).slice(0, MAX_CHANGES));
    if (checked.changes.length === 0) {
      throw new ActionError(
        unsure.length > 0
          ? "Check the marked words first: your profile doesn't have them, and the resume got them from the AI."
          : (checked.refused[0]?.reason ?? "Your profile has all of that already. Reload the page to see what's left."),
      );
    }
    const { applied, undo } = await applyProfileChanges(prisma, checked.changes, null);
    revalidatePath("/", "layout");

    const added = picked.length;
    const left = keys.length - added;
    const message = `${plural(added, `Added ${picked[0]?.name.split(":")[0]} to your profile.`, "Added # things to your profile.")}${
      left > 0 ? ` ${plural(left, "One was left out: check it first, or it's in your profile already.", "# were left out: check them first, or they're in your profile already.")}` : ""
    }`;
    return { undo, applied: applied.length, message };
  },
);

/** The toast's Undo for addToProfile: takes back what it added, except entries changed since. */
export const undoAddToProfile = action(z.object({ undo: z.array(undoStepSchema).max(MAX_CHANGES * 4) }), async ({ undo }) => {
  const { kept } = await undoProfileChanges(prisma, undo);
  revalidatePath("/", "layout");
  return { message: kept === 0 ? "Undone." : plural(kept, "Undone, except one entry you changed since.", "Undone, except # entries you changed since.") };
});

/** A role's or project's unit on the tailored resume, with its profile entry and the entry's version. */
async function pointsSource(id: string, unitId: string) {
  const application = await prisma.application.findUnique({
    where: { id },
    select: { language: true, documents: { where: { kind: DocumentKind.RESUME }, select: { units: true } } },
  });
  if (!application) throw new ActionError(GONE);
  const units = unitsSchema.safeParse(application.documents[0]?.units);
  const unit = units.success ? units.data.find((entry) => entry.id === unitId) : undefined;
  if (!unit || !isBulletUnit(unitId)) throw new ActionError(PART_GONE);
  const entryId = unitId.slice(unitId.indexOf(":") + 1);
  const section = unitId.startsWith("experience:") ? ("experience" as const) : ("projects" as const);
  const query = { where: { id: entryId }, select: { updatedAt: true, bullets: true } };
  const entry = section === "experience" ? await prisma.experience.findUnique(query) : await prisma.project.findUnique(query);
  if (!entry) throw new ActionError(`That ${section === "experience" ? "role" : "project"} isn't in your profile any more.`);
  return { application, unit, section, entryId, entry };
}

/** The fact guard's marks (E6-6) that a line still has. */
const marksIn = (line: string, unverified: readonly string[] = []) => unverified.filter((word) => line.toLowerCase().includes(word.trim().toLowerCase()));

/**
 * What "Save points to profile…" shows (.scratch/profile-backprop): the unit's
 * lines, which of them read like a bullet the profile entry has already
 * (similarBullet, started unticked), the fact guard's marks in each, the
 * entry's version, so a save after a change in the profile is refused, and
 * whether the resume is in the profile's language.
 */
export const pointsForProfile = action(z.object({ id: z.string().min(1), unitId: z.string().min(1) }), async ({ id, unitId }) => {
  const { application, unit, entry } = await pointsSource(id, unitId);
  const { resumeLanguage } = await loadSettings();
  const own = entry.bullets.split("\n").filter((line) => line.trim());
  const lines = bulletLines(unit.text)
    .split("\n")
    .filter(Boolean)
    .map((text) => ({ text, similar: similarBullet(text, own), marked: marksIn(text, unit.unverified) }));
  return {
    lines,
    version: entry.updatedAt.toISOString(),
    sameLanguage: inProfileLanguage(application.language, resumeLanguage),
    resumeLanguage: application.language.trim() || "English",
    profileLanguage: resumeLanguage ?? "English",
  };
});

/**
 * "Save to profile" in that dialog: the picked lines, as the person left
 * them, go after the profile entry's own bullets (addBullets). Refused when
 * the entry was saved since `version`; in strict mode, a line that still has
 * a word the fact guard marked needs `confirmed`. Undo is undoAddToProfile.
 */
export const saveBulletsToProfile = action(
  z.object({
    id: z.string().min(1),
    unitId: z.string().min(1),
    bullets: z.array(z.string().max(1000)).min(1).max(50),
    version: z.string().min(1),
    confirmed: z.boolean().default(false),
  }),
  async ({ id, unitId, bullets, version, confirmed }) => {
    const { unit, section, entryId } = await pointsSource(id, unitId);
    const lines = bulletLines(bullets.join("\n")).split("\n").filter(Boolean);
    if (lines.length === 0) throw new ActionError("Pick a point to save first.");
    const [profile, { strict }] = await Promise.all([loadProfile(), loadSettings()]);
    if (strict && !confirmed && lines.some((line) => marksIn(line, unit.unverified).length > 0)) {
      throw new ActionError("Check the marked words first: your profile doesn't have them, and the AI wrote them on this resume.");
    }
    const checked = checkProfileChanges(profile, [{ kind: "addBullets", section, id: entryId, bullets: lines }]);
    if (checked.changes.length === 0) throw new ActionError(checked.refused[0]?.reason ?? "Your profile has those points already.");
    const { applied, undo } = await applyProfileChanges(prisma, checked.changes, { [`${section}:${entryId}`]: version });
    if (applied.length === 0) {
      throw new ActionError(`This ${section === "experience" ? "role" : "project"} changed in your profile since you opened this. Close it and try again.`);
    }
    revalidatePath("/", "layout");
    const added = (checked.changes[0] as { bullets: string[] }).bullets.length;
    return { undo, message: plural(added, "Saved the point to your profile.", "Saved # points to your profile.") };
  },
);

/** The resume's texts that stand for a basics field of the profile, by unit id. */
const TEXT_UNITS = { headline: "headline", summary: "summary" } as const;

/**
 * "To profile" on a tailored resume's headline or summary: the text, as the
 * person left it, replaces the profile's (setBasics). In strict mode a text
 * that still has a word the fact guard marked needs `confirmed`. The old text
 * comes back with the toast's Undo (undoAddToProfile).
 */
export const saveTextToProfile = action(
  z.object({ id: z.string().min(1), unitId: z.enum(["headline", "summary"]), text: z.string().max(5000), confirmed: z.boolean().default(false) }),
  async ({ id, unitId, text, confirmed }) => {
    const value = text.trim();
    if (!value) throw new ActionError("Write something to save first.");
    const application = await prisma.application.findUnique({ where: { id }, select: { documents: { where: { kind: DocumentKind.RESUME }, select: { units: true } } } });
    if (!application) throw new ActionError(GONE);
    const units = unitsSchema.safeParse(application.documents[0]?.units);
    const unit = units.success ? units.data.find((entry) => entry.id === unitId) : undefined;
    if (!unit) throw new ActionError(PART_GONE);
    const [profile, { strict }] = await Promise.all([loadProfile(), loadSettings()]);
    if (strict && !confirmed && marksIn(value, unit.unverified).length > 0) {
      throw new ActionError("Check the marked words first: your profile doesn't have them, and the AI wrote them on this resume.");
    }
    const field = TEXT_UNITS[unitId];
    if (profile.basics[field].trim() === value) throw new ActionError(`Your profile has this ${field} already.`);
    const checked = checkProfileChanges(profile, [{ kind: "setBasics", basics: { [field]: value } }]);
    if (checked.changes.length === 0) throw new ActionError(checked.refused[0]?.reason ?? `Your profile has this ${field} already.`);
    const { undo } = await applyProfileChanges(prisma, checked.changes, null);
    revalidatePath("/", "layout");
    return { undo, message: `Saved the ${field} to your profile.` };
  },
);

// ─── Versions (E8-10, APP-13) ────────────────────────────────────────────────

const VERSION_GONE = "That version no longer exists. Open the history again to see what's there.";

/** A document's versions, newest first, without their units. */
export const listVersions = action(z.object({ id: z.string().min(1), document: z.enum(DocumentKind) }), async ({ id, document }) => {
  const versions = await prisma.documentVersion.findMany({
    where: { document: { applicationId: id, kind: document } },
    orderBy: { createdAt: "desc" },
    select: { id: true, cause: true, detail: true, createdAt: true },
  });
  return versions.map((version) => ({ ...version, createdAt: version.createdAt.toISOString() }));
});

/** One version's units, to look at before restoring it. */
export const loadVersion = action(z.object({ id: z.string().min(1), versionId: z.string().min(1) }), async ({ id, versionId }) => {
  const version = await prisma.documentVersion.findFirst({
    where: { id: versionId, document: { applicationId: id } },
    select: { units: true, document: { select: { kind: true } } },
  });
  if (!version) throw new ActionError(VERSION_GONE);
  return { document: version.document.kind, units: unitsSchema.parse(version.units) };
});

/**
 * Brings back an earlier version. The document as it is now is saved as a
 * version first (unless it's already the newest), so nothing is lost, and
 * the restored state becomes a version of its own.
 */
export const restoreVersion = action(z.object({ id: z.string().min(1), versionId: z.string().min(1) }), async ({ id, versionId }, { toast }) => {
  const version = await prisma.documentVersion.findFirst({
    where: { id: versionId, document: { applicationId: id } },
    select: { units: true, createdAt: true, document: { select: { id: true, kind: true } } },
  });
  if (!version) throw new ActionError(VERSION_GONE);
  const { kind } = version.document;
  const units = unitsSchema.parse(version.units);

  const stillLeftOut = await updateDocuments(
    id,
    async (documents, tx) => {
      const current = documents[kind];
      if (!current) throw new ActionError(PART_GONE);
      if (JSON.stringify(current) === JSON.stringify(units)) throw new ActionError("That's the version you have now.");
      const newest = await tx.documentVersion.findFirst({ where: { documentId: version.document.id }, orderBy: { createdAt: "desc" }, select: { units: true } });
      if (!newest || JSON.stringify(unitsSchema.parse(newest.units)) !== JSON.stringify(current)) {
        await saveVersion(tx, version.document.id, current, { cause: VersionCause.BEFORE_RESTORE });
      }
      documents[kind] = units;
      // Parts left out that the restored version has again are no longer left out.
      if (kind !== DocumentKind.RESUME) return null;
      const row = await tx.document.findUniqueOrThrow({ where: { id: version.document.id }, select: { trimmed: true } });
      const trimmed = trimmedSchema.safeParse(row.trimmed);
      if (!trimmed.success) return null;
      return trimmed.data.filter((cut) =>
        cut.kind === "unit"
          ? !units.some((unit) => unit.id === cut.unit.id)
          : !cut.lines.every((line) => units.find((unit) => unit.id === cut.unitId)?.text.includes(line)),
      );
    },
    { version: { cause: VersionCause.RESTORED, detail: version.createdAt.toISOString() } },
  );
  // Written after the document itself: updateDocuments checks it wasn't changed meanwhile.
  if (stillLeftOut) {
    await prisma.document.update({
      where: { id: version.document.id },
      data: { trimmed: stillLeftOut.length > 0 ? stillLeftOut : Prisma.DbNull },
    });
  }
  toast(`Restored the ${DOCUMENT_LABELS[kind].toLowerCase()} as it was then. The version you had is in the history too.`);
  refresh(id);
  return null;
});

// ─── The cover letter, written later (Cover letter tab) ──────────────────────

/**
 * "Write a cover letter", for an application created without one: writes it
 * from the tailored resume in the background and returns the job's id.
 * Asking again while it's being written follows the same job.
 */
export const startWritingLetter = action(z.object({ id: z.string().min(1) }), async ({ id }) => {
  const application = await prisma.application.findUnique({ where: { id }, select: { documents: { where: { kind: DocumentKind.COVER_LETTER }, select: { id: true } } } });
  if (!application) throw new ActionError(GONE);
  if (application.documents.length > 0) throw new ActionError("This application has a cover letter already. Reload the page to see it.");
  if (!(await isAiConfigured())) throw new ActionError("That needs an AI provider. Choose one in Settings → AI provider.");
  const [running] = await findUnfinishedJobs(letterJobKey(id));
  return running?.id ?? startJob(writeLetterJob, { applicationId: id }, { key: letterJobKey(id), applicationId: id });
});

// ─── The email (Email tab) ───────────────────────────────────────────────────

/**
 * "Write the email" and "Rewrite": writes the application's email in the
 * background and returns the job's id. Asking again while it's being
 * written follows the same job.
 */
export const startWritingEmail = action(z.object({ id: z.string().min(1) }), async ({ id }) => {
  if (!(await prisma.application.count({ where: { id } }))) throw new ActionError(GONE);
  if (!(await isAiConfigured())) throw new ActionError("That needs an AI provider. Choose one in Settings → AI provider.");
  const [running] = await findUnfinishedJobs(emailJobKey(id));
  return running?.id ?? startJob(writeEmailJob, { applicationId: id }, { key: emailJobKey(id), applicationId: id });
});

/**
 * Undo on the "Rewrote the email." toast: puts back the email the rewrite
 * replaced, unless it has changed again since.
 */
export const undoEmailRewrite = action(z.object({ id: z.string().min(1), jobId: z.string().min(1) }), async ({ id, jobId }) => {
  const job = await prisma.job.findFirst({ where: { id: jobId, key: emailJobKey(id), status: "DONE" }, select: { result: true } });
  const result = writeEmailJob.result.safeParse(job?.result);
  const previous = result.success ? result.data.previous : null;
  if (!result.success || !previous) throw new ActionError("There's nothing to undo.");

  const same = (a: unknown, b: unknown) => JSON.stringify(unitsSchema.parse(a)) === JSON.stringify(unitsSchema.parse(b));
  await updateDocuments(id, async (documents) => {
    const current = documents[DocumentKind.EMAIL];
    if (!current) throw new ActionError(PART_GONE);
    if (!same(current, result.data.units)) {
      throw new ActionError("The email has changed since, so this can't be undone. Earlier versions are in its history.");
    }
    documents[DocumentKind.EMAIL] = previous;
  }, { version: { cause: VersionCause.UNDONE } });
  refresh(id);
  return null;
});
