import "server-only";

import type { Prisma } from "@/generated/prisma/client";
import type { VersionCause } from "@/generated/prisma/enums";
import { unitsSchema, type Unit } from "@/lib/application-data";

// Versions of a tailored document (E8-10, APP-13): saved after each AI
// change and before each restore or merge (decided 29 September 2026), so any
// earlier state can be looked at and brought back. Edits by hand live in the
// current version.

/** Versions kept per document; older ones are dropped. */
export const MAX_VERSIONS = 50;

export type VersionNote = { cause: VersionCause; detail?: string };

let lastTime = 0;
/** Strictly increasing times: several versions saved in one go still sort in the order they were made. */
function nextTime(): Date {
  lastTime = Math.max(Date.now(), lastTime + 1);
  return new Date(lastTime);
}

/** Saves `units` as a version of the document, keeping the newest MAX_VERSIONS. */
export async function saveVersion(tx: Prisma.TransactionClient, documentId: string, units: Unit[], { cause, detail = "" }: VersionNote): Promise<string> {
  const { id } = await tx.documentVersion.create({
    data: { documentId, units: units as Prisma.InputJsonValue, cause, detail: detail.trim().slice(0, 200), createdAt: nextTime() },
    select: { id: true },
  });
  const older = await tx.documentVersion.findMany({
    where: { documentId },
    orderBy: { createdAt: "desc" },
    skip: MAX_VERSIONS,
    select: { id: true },
  });
  if (older.length > 0) await tx.documentVersion.deleteMany({ where: { id: { in: older.map((version) => version.id) } } });
  return id;
}

/**
 * Makes sure the document as it is now is in its history, before something
 * replaces it: saves a version unless the newest one is the same already.
 * Returns the id of the version that has it.
 */
export async function keepCurrent(tx: Prisma.TransactionClient, documentId: string, units: Unit[], cause: VersionCause): Promise<string> {
  const newest = await tx.documentVersion.findFirst({ where: { documentId }, orderBy: { createdAt: "desc" }, select: { id: true, units: true } });
  if (newest && JSON.stringify(unitsSchema.parse(newest.units)) === JSON.stringify(units)) return newest.id;
  return saveVersion(tx, documentId, units, { cause });
}
