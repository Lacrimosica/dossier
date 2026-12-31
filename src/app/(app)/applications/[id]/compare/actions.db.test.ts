import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";

import { createTestClient, resetDatabase } from "@/test/db";

import { restoreVersion } from "../actions";
import { mergeResume } from "./actions";

const db = vi.hoisted(() => ({ client: undefined as ReturnType<typeof createTestClient> | undefined }));
vi.mock("@/lib/prisma", async () => {
  const { createTestClient } = await import("@/test/db");
  db.client = createTestClient();
  return { prisma: db.client };
});
vi.mock("@/lib/auth/session", () => ({
  getSession: async () => ({ persistent: false, issuedAt: new Date(), expiresAt: new Date(Date.now() + 60_000) }),
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

const prisma = () => db.client!;
const mine = [
  { id: "headline", label: "Headline", text: "Designer" },
  { id: "summary", label: "Summary", text: "Calm tools." },
  { id: "skills", label: "Skills", text: "Figma" },
];
const theirs = [
  { id: "headline", label: "Headline", text: "Designer" },
  { id: "summary", label: "Summary", text: "I want to join Tidewater and its team." },
  { id: "skills", label: "Skills", text: "Figma · SQL" },
  { id: "interests", label: "Interests", text: "Chess" },
];

beforeEach(async () => {
  await resetDatabase(prisma());
  for (const [id, company, units] of [["app-1", "Ledgerly", mine], ["app-2", "Tidewater", theirs]] as const) {
    await prisma().application.create({ data: { id, title: `Designer at ${company}`, company, documents: { create: [{ kind: "RESUME", units: [...units] }] } } });
  }
});
afterAll(() => prisma().$disconnect());

const document = (applicationId = "app-1") =>
  prisma().document.findUniqueOrThrow({ where: { applicationId_kind: { applicationId, kind: "RESUME" } }, include: { versions: { orderBy: { createdAt: "asc" } } } });
const units = async () => (await document()).units as { id: string; text: string; unverified?: string[] }[];

describe("mergeResume (.scratch/resume-compare)", () => {
  it("takes what was picked, keeps the resume as it was in the history, and can be undone", async () => {
    const result = await mergeResume({ id: "app-1", from: "app-2", takes: [{ unitId: "skills", pieces: ["SQL"] }, { unitId: "interests" }] });
    if (!result.ok) throw new Error(result.error);
    expect(result.data.taken).toEqual(["skills", "interests"]);
    expect((await units()).map((unit) => unit.text)).toEqual(["Designer", "Calm tools.", "Figma · SQL", "Chess"]);
    const { versions } = await document();
    expect(versions.map((version) => [version.cause, version.detail])).toEqual([["BEFORE_MERGE", ""], ["MERGED", "Designer at Tidewater"]]);
    expect((await document("app-2")).units).toEqual(theirs);

    expect(await restoreVersion({ id: "app-1", versionId: result.data.before })).toMatchObject({ ok: true });
    expect(await units()).toEqual(mine);
  });

  it("marks what only the other posting backed, such as its company's name", async () => {
    await mergeResume({ id: "app-1", from: "app-2", takes: [{ unitId: "summary" }] });
    expect((await units())[1]).toMatchObject({ text: theirs[1].text, unverified: ["Tidewater"] });
  });

  it("leaves the hints out when strict mode is off", async () => {
    await prisma().setting.create({ data: { key: "strict", value: "false" } });
    await mergeResume({ id: "app-1", from: "app-2", takes: [{ unitId: "summary" }] });
    expect((await units())[1].unverified).toBeUndefined();
  });

  it("prints skills that arrive in groups a line per group, as the other resume does", async () => {
    await prisma().document.update({
      where: { applicationId_kind: { applicationId: "app-2", kind: "RESUME" } },
      data: { units: [{ id: "skills", label: "Skills", text: "Tools: Figma\nData: SQL" }] },
    });
    await prisma().application.update({ where: { id: "app-2" }, data: { skillCategories: true } });
    await mergeResume({ id: "app-1", from: "app-2", takes: [{ unitId: "skills" }] });
    expect(await prisma().application.findUniqueOrThrow({ where: { id: "app-1" } })).toMatchObject({ skillCategories: true });
  });

  it("no longer lists a part it brought as left out", async () => {
    await prisma().document.update({
      where: { applicationId_kind: { applicationId: "app-1", kind: "RESUME" } },
      data: { trimmed: [{ kind: "unit", unit: { ...theirs[3], text: "Go" }, index: 3 }] },
    });
    await mergeResume({ id: "app-1", from: "app-2", takes: [{ unitId: "interests" }] });
    expect((await document()).trimmed).toBeNull();
  });

  it("refuses when there's nothing to take, the same application, or no resume", async () => {
    expect(await mergeResume({ id: "app-1", from: "app-2", takes: [{ unitId: "headline" }] })).toMatchObject({ ok: false, error: expect.stringMatching(/nothing left to take/) });
    expect(await mergeResume({ id: "app-1", from: "app-1", takes: [{ unitId: "summary" }] })).toMatchObject({ ok: false });
    expect(await mergeResume({ id: "app-1", from: "gone", takes: [{ unitId: "summary" }] })).toMatchObject({ ok: false, error: expect.stringMatching(/no longer has a resume/) });
    expect((await document()).versions).toHaveLength(0);
  });
});
