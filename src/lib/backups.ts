import "server-only";

import { mkdir, readdir, rm, stat, writeFile } from "node:fs/promises";
import path from "node:path";

import { buildExport } from "@/lib/data-export";
import { env } from "@/lib/env";
import { prisma } from "@/lib/prisma";

// Backups (E10-6, E10-7): exports written to DOSSIER_DATA_DIR/backups. They
// never hold the API key in plain text.

// "manual" is Back up now in Settings: its own name, so it's told apart
// from the nightly ones and doesn't count as the night's run.
export type BackupReason = "before-import" | "nightly" | "manual";

export const backupsDir = () => path.join(env.DOSSIER_DATA_DIR, "backups");

const pad = (value: number) => String(value).padStart(2, "0");

/** "dossier-backup-nightly-2026-09-28-030000.json", in the server's time zone. */
export function backupFileName(reason: BackupReason, now: Date): string {
  const day = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
  const time = `${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}`;
  return `dossier-backup-${reason}-${day}-${time}.json`;
}

/** Writes an export of everything to the backups folder; returns the file's name. */
export async function writeBackup(reason: BackupReason, now = new Date()): Promise<string> {
  const data = await buildExport(prisma, { now });
  await mkdir(backupsDir(), { recursive: true });
  const name = backupFileName(reason, now);
  await writeFile(path.join(backupsDir(), name), JSON.stringify(data, null, 2));
  return name;
}

/** Which kind of backup a file is, from its name; null for one we didn't write. */
export function backupReason(name: string): BackupReason | null {
  return name.match(/^dossier-backup-(before-import|nightly|manual)-/)?.[1] as BackupReason | undefined ?? null;
}

/** The backup files, newest first. */
export async function listBackups(): Promise<{ name: string; modified: Date; size: number }[]> {
  const names = (await readdir(backupsDir()).catch(() => [])).filter((name) => /^dossier-backup-.*\.json$/.test(name));
  const files = await Promise.all(
    names.map(async (name) => {
      const { mtime, size } = await stat(path.join(backupsDir(), name));
      return { name, modified: mtime, size };
    }),
  );
  return files.sort((a, b) => b.modified.getTime() - a.modified.getTime());
}

/** Deletes every backup file (Delete everything, E10-8). */
export async function deleteAllBackups(): Promise<void> {
  await rm(backupsDir(), { recursive: true, force: true });
}
