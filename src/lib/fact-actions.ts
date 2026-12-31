"use server";

import { z } from "zod";

import { action, ActionError } from "@/lib/action";
import { prisma } from "@/lib/prisma";
import { MAX_FACTS } from "@/lib/profile";
import { nextSort } from "@/lib/profile-entries";

// Facts the user tells the AI (PRO-14, APP-15): the profile's own when
// applicationId is null, else one application's. Added blank, autosaved as
// typed, removed at once with Undo.

const id = z.string().min(1);
const applicationId = id.nullable();
/** About a short paragraph: a fact, not a document. */
const text = z.string().max(1000);

async function checkRoom(applicationId: string | null) {
  if (applicationId && !(await prisma.application.findUnique({ where: { id: applicationId }, select: { id: true } }))) {
    throw new ActionError("This application doesn't exist any more.");
  }
  if ((await prisma.fact.count({ where: { applicationId } })) >= MAX_FACTS) {
    throw new ActionError(`That's ${MAX_FACTS} facts already. Remove one you no longer need first.`);
  }
}

export const createFact = action(z.object({ applicationId }), async ({ applicationId }) => {
  await checkRoom(applicationId);
  return prisma.fact.create({ data: { applicationId, sort: await nextSort(prisma.fact) }, select: { id: true, text: true } });
});

export const saveFact = action(z.object({ id, text }), async ({ id, text }) => {
  await prisma.fact.updateMany({ where: { id }, data: { text } });
  return null;
});

/** Answers with where it was, for Undo. */
export const removeFact = action(z.object({ id }), async ({ id }) => {
  const fact = await prisma.fact.findUnique({ where: { id }, select: { sort: true } });
  await prisma.fact.deleteMany({ where: { id } });
  return { sort: fact?.sort ?? null };
});

/** Undo: back with its id and text, in its old place when that's known. */
export const restoreFact = action(
  z.object({ id, applicationId, text, sort: z.number().int().nullable() }),
  async ({ id, applicationId, text, sort }) => {
    await checkRoom(applicationId);
    return prisma.fact.upsert({
      where: { id },
      create: { id, applicationId, text, sort: sort ?? (await nextSort(prisma.fact)) },
      update: {},
      select: { id: true, text: true },
    });
  },
);

/**
 * "Move to profile" on an application's fact (.scratch/profile-backprop): it
 * becomes the profile's, last among them, so every application can use it.
 * Answers with where it was, for Undo (moveFactBack).
 */
export const moveFactToProfile = action(z.object({ id }), async ({ id }) => {
  const fact = await prisma.fact.findUnique({ where: { id }, select: { applicationId: true, sort: true, text: true } });
  if (!fact?.applicationId) throw new ActionError("That fact isn't on this application any more. Reload the page to see what's there now.");
  if (!fact.text.trim()) throw new ActionError("Write the fact first, then move it.");
  const known = await prisma.fact.findMany({ where: { applicationId: null }, select: { text: true } });
  if (known.some((entry) => entry.text.trim().toLowerCase() === fact.text.trim().toLowerCase())) {
    throw new ActionError("Your profile has this fact already. Remove it here if this application doesn't need its own copy.");
  }
  await checkRoom(null);
  await prisma.fact.update({ where: { id }, data: { applicationId: null, sort: await nextSort(prisma.fact) } });
  return { applicationId: fact.applicationId, sort: fact.sort };
});

/** Undo: back on its application, in its old place, unless it was changed or removed since. */
export const moveFactBack = action(z.object({ id, applicationId: id, sort: z.number().int() }), async ({ id, applicationId, sort }) => {
  await checkRoom(applicationId);
  const fact = await prisma.fact.findUnique({ where: { id }, select: { applicationId: true, id: true, text: true } });
  if (!fact || fact.applicationId !== null) throw new ActionError("That fact was changed since. Look for it in your profile.");
  return prisma.fact.update({ where: { id }, data: { applicationId, sort }, select: { id: true, text: true } });
});
