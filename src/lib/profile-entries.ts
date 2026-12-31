import "server-only";

import { prisma } from "@/lib/prisma";

// Helpers for adding to the profile's lists, shared by the profile editor
// and the application page ("+ Add to profile").

/** The next `sort` value, so new entries go last. */
export async function nextSort(model: {
  aggregate: (args: { _max: { sort: true } }) => Promise<{ _max: { sort: number | null } }>;
}) {
  const { _max } = await model.aggregate({ _max: { sort: true } });
  return (_max.sort ?? -1) + 1;
}

/** A `sort` value before all others, so a new entry goes first (E4-9). */
export async function firstSort(model: {
  aggregate: (args: { _min: { sort: true } }) => Promise<{ _min: { sort: number | null } }>;
}) {
  const { _min } = await model.aggregate({ _min: { sort: true } });
  return (_min.sort ?? 1) - 1;
}

/** Finds a skill by name, ignoring case (citext), or creates it. */
export async function findOrCreateSkill(name: string, groupId: string | null = null) {
  const existing = await prisma.skill.findUnique({ where: { name } });
  // A skill that's already there stays in its own group: typing its name isn't moving it.
  if (existing) return { skill: { id: existing.id, name: existing.name, groupId: existing.groupId }, added: false };
  const created = await prisma.skill.create({ data: { name, groupId, sort: await nextSort(prisma.skill) } });
  return { skill: { id: created.id, name: created.name, groupId: created.groupId }, added: true };
}
