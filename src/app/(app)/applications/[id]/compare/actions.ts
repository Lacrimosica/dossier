"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { Prisma } from "@/generated/prisma/client";
import { DocumentKind, VersionCause } from "@/generated/prisma/enums";
import { action, ActionError } from "@/lib/action";
import { claimSources, guardUnits } from "@/lib/ai/fact-guard";
import { extractedOf, matchSchema, stillLeftOut, trimmedSchema, unitsSchema } from "@/lib/application-data";
import { updateDocuments } from "@/lib/document-units";
import { keepCurrent } from "@/lib/document-versions";
import { prisma } from "@/lib/prisma";
import { loadFactTexts, loadProfile } from "@/lib/profile-data";
import { takeParts } from "@/lib/resume-compare";
import { loadSettings } from "@/lib/settings-data";
import { hasSkillLabels } from "@/lib/skill-groups";

const NO_RESUME = "One of these applications no longer has a resume. Reload the page to see what's there now.";

/** What backs a claim on an application's resume (E6-6): its own posting's details and facts, with the profile. */
async function sourcesOf(application: Parameters<typeof extractedOf>[0] & { id: string; match: unknown }, profile: Awaited<ReturnType<typeof loadProfile>>) {
  const match = matchSchema.safeParse(application.match);
  return claimSources(profile, extractedOf(application), match.success ? match.data : null, await loadFactTexts(application.id));
}

/**
 * Takes parts of another application's resume into this one
 * (.scratch/resume-compare): one, some or all of them, or single bullets and
 * skills. The resume as it was stays in its history, and `before` is that
 * version, for Undo.
 */
export const mergeResume = action(
  z.object({
    id: z.string().min(1),
    from: z.string().min(1),
    takes: z
      .array(z.object({ unitId: z.string().min(1), pieces: z.array(z.string().min(1).max(10_000)).min(1).max(200).optional() }))
      .min(1, "Pick what to take first.")
      .max(300),
  }),
  async ({ id, from, takes }) => {
    if (id === from) throw new ActionError("Pick another application's resume to compare with.");
    const select = { where: { kind: DocumentKind.RESUME }, select: { id: true, units: true, trimmed: true } };
    const [application, other, profile, { strict }] = await Promise.all([
      prisma.application.findUnique({ where: { id }, include: { documents: select } }),
      prisma.application.findUnique({ where: { id: from }, include: { documents: select } }),
      loadProfile(),
      loadSettings(),
    ]);
    const document = application?.documents[0];
    const source = unitsSchema.safeParse(other?.documents[0]?.units);
    if (!application || !other || !document || !source.success) throw new ActionError(NO_RESUME);
    const [mine, theirs] = strict ? await Promise.all([sourcesOf(application, profile), sourcesOf(other, profile)]) : [null, null];

    const result = await updateDocuments(
      id,
      async (documents, tx) => {
        const units = documents[DocumentKind.RESUME];
        if (!units) throw new ActionError(NO_RESUME);
        const current = structuredClone(units);
        const taken = takeParts(units, source.data, takes, profile);
        if (taken.length === 0) throw new ActionError("There's nothing left to take there. Reload the page to see both resumes as they are now.");

        // The other posting may have backed a claim this one doesn't, such as
        // the other company's name in the summary. What nothing backed over
        // there either carries its hint along, unless the person cleared it by
        // writing the text themselves.
        for (const { unitId, text } of mine && theirs ? taken : []) {
          const unit = units.find((entry) => entry.id === unitId);
          if (!unit) continue;
          const flagged = (sources: typeof mine) => guardUnits([{ id: unitId, label: "", text }], sources!)[0].unverified ?? [];
          const [hinted, unbacked] = [source.data.find((entry) => entry.id === unitId)?.unverified ?? [], flagged(theirs)];
          const earlier = (current.find((entry) => entry.id === unitId)?.unverified ?? []).filter((hint) => unit.text !== text && unit.text.includes(hint));
          const unverified = [...new Set([...earlier, ...flagged(mine).filter((hint) => hinted.includes(hint) || !unbacked.includes(hint))])];
          if (unverified.length > 0) unit.unverified = unverified;
          else delete unit.unverified;
        }

        // Skills that arrive in groups print a line per group, as they did over there.
        const grouped = (from: typeof units) => hasSkillLabels(from.find((unit) => unit.id === "skills")?.text ?? "", profile.skillGroups.map((group) => group.name));
        if (other.skillCategories && grouped(units) && !grouped(current)) await tx.application.update({ where: { id }, data: { skillCategories: true } });

        const before = await keepCurrent(tx, document.id, current, VersionCause.BEFORE_MERGE);
        const row = await tx.document.findUniqueOrThrow({ where: { id: document.id }, select: { trimmed: true } });
        const trimmed = trimmedSchema.safeParse(row.trimmed);
        return { before, taken: taken.map(({ unitId }) => unitId), leftOut: trimmed.success ? stillLeftOut(trimmed.data, units) : null };
      },
      { version: { cause: VersionCause.MERGED, detail: other.title.trim() || other.company.trim() } },
    );
    // Written after the document itself: updateDocuments checks it wasn't changed meanwhile.
    if (result.leftOut) {
      await prisma.document.update({ where: { id: document.id }, data: { trimmed: result.leftOut.length > 0 ? result.leftOut : Prisma.DbNull } });
    }
    revalidatePath(`/applications/${id}`);
    revalidatePath(`/applications/${id}/compare`);
    return { before: result.before, taken: result.taken };
  },
);
