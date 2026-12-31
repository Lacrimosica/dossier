import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";

import { createTestClient, resetDatabase } from "@/test/db";

import {
  addFromProfile,
  addMatchSkill,
  addNote,
  addToProfile,
  clearChat,
  deleteNote,
  leaveOutUnit,
  pointsForProfile,
  listVersions,
  loadVersion,
  putBackTrimmed,
  restoreNote,
  restoreUnit,
  restoreVersion,
  saveBulletsToProfile,
  saveTextToProfile,
  saveUnit,
  sendMessage,
  setApplicationTheme,
  setFollowThemeLayout,
  setInterviewDate,
  setProfileGroupOrder,
  setCompanySkills,
  setSkillCategories,
  setShowFooter,
  setShowPhoto,
  setSignatureDate,
  startRegenerating,
  startWritingEmail,
  startWritingLetter,
  undoEmailRewrite,
  undoAddToProfile,
  undoMessage,
  updateNote,
} from "./actions";

// The actions run against the test database, signed in.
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
// The calendar's side is tested in src/lib/google; here it's off unless a test says otherwise.
const calendar = vi.hoisted(() => ({
  sync: vi.fn<(id: string) => Promise<{ inCalendar: boolean; eventLink: string | null }>>(async () => ({ inCalendar: false, eventLink: null })),
}));
vi.mock("@/lib/google/availability", () => ({ syncInterviewToCalendar: calendar.sync }));
const ai = vi.hoisted(() => ({ ready: true }));
vi.mock("@/lib/ai/config", () => ({ isAiConfigured: async () => ai.ready }));
// Jobs are queued for real, but don't run.
vi.mock("@/lib/jobs/runner", async (importOriginal) => {
  const runner = await importOriginal<typeof import("@/lib/jobs/runner")>();
  return {
    ...runner,
    startJob: vi.fn(async (definition: { type: string }, input: object, options: { key?: string; applicationId?: string }) => {
      const { prisma } = await import("@/lib/prisma");
      return (await prisma.job.create({ data: { type: definition.type, input, key: options.key, applicationId: options.applicationId } })).id;
    }),
  };
});

const prisma = () => db.client!;

const resume = [
  { id: "summary", label: "Summary", text: "Calm tools for complex work.", unverified: ["40%"] },
  { id: "experience:e1", label: "Northwind role", text: "Led the portal\nBuilt the design system" },
];

beforeEach(async () => {
  ai.ready = true;
  await resetDatabase(prisma());
  await prisma().application.create({
    data: {
      id: "app-1",
      title: "Designer at Ledgerly",
      company: "Ledgerly",
      documents: { create: [{ kind: "RESUME", units: resume }] },
    },
  });
});

const units = async () =>
  (await prisma().document.findUniqueOrThrow({ where: { applicationId_kind: { applicationId: "app-1", kind: "RESUME" } } }))
    .units as typeof resume;
afterAll(() => prisma().$disconnect());

describe("setFollowThemeLayout (E8-2)", () => {
  it("saves the layout switch on the application", async () => {
    expect(await setFollowThemeLayout({ id: "app-1", follow: true })).toEqual({ ok: true, data: null });
    expect(await prisma().application.findUniqueOrThrow({ where: { id: "app-1" } })).toMatchObject({ followThemeLayout: true });
  });

  it("says so when the application is gone", async () => {
    expect(await setFollowThemeLayout({ id: "gone", follow: true })).toEqual({ ok: false, error: "That application no longer exists." });
  });
});

describe("setSkillCategories", () => {
  it("saves the skill categories switch on the application", async () => {
    expect(await setSkillCategories({ id: "app-1", split: true })).toEqual({ ok: true, data: null });
    expect(await prisma().application.findUniqueOrThrow({ where: { id: "app-1" } })).toMatchObject({ skillCategories: true });
  });

  it("says so when the application is gone", async () => {
    expect(await setSkillCategories({ id: "gone", split: true })).toEqual({ ok: false, error: "That application no longer exists." });
  });
});

describe("setCompanySkills", () => {
  it("saves the skills per company switch on the application", async () => {
    expect(await setCompanySkills({ id: "app-1", gather: true })).toEqual({ ok: true, data: null });
    expect(await prisma().application.findUniqueOrThrow({ where: { id: "app-1" } })).toMatchObject({ companySkills: true });
  });

  it("says so when the application is gone", async () => {
    expect(await setCompanySkills({ id: "gone", gather: true })).toEqual({ ok: false, error: "That application no longer exists." });
  });
});

describe("setProfileGroupOrder", () => {
  it("saves the group order switch on the application", async () => {
    expect(await setProfileGroupOrder({ id: "app-1", follow: true })).toEqual({ ok: true, data: null });
    expect(await prisma().application.findUniqueOrThrow({ where: { id: "app-1" } })).toMatchObject({ profileGroupOrder: true });
  });

  it("says so when the application is gone", async () => {
    expect(await setProfileGroupOrder({ id: "gone", follow: true })).toEqual({ ok: false, error: "That application no longer exists." });
  });
});

describe("setApplicationTheme (#226)", () => {
  const themeOf = async () =>
    Object.fromEntries(
      (await prisma().document.findMany({ where: { applicationId: "app-1" }, select: { kind: true, themeId: true } })).map((row) => [row.kind, row.themeId]),
    );

  beforeEach(async () => {
    const font = { headFont: "GARAMOND", bodyFont: "GARAMOND", accent: "#1d1c1a" } as const;
    await prisma().theme.createMany({ data: [{ id: "editorial", name: "Editorial", ...font }, { id: "classic", name: "Classic", ...font }] });
    await prisma().document.updateMany({ where: { applicationId: "app-1" }, data: { themeId: "editorial" } });
    await prisma().document.createMany({
      data: [
        { applicationId: "app-1", kind: "COVER_LETTER", units: [], themeId: null },
        { applicationId: "app-1", kind: "EMAIL", units: [] },
      ],
    });
  });

  it("gives the resume and the cover letter the theme, whatever they had, and leaves their text alone", async () => {
    expect(await setApplicationTheme({ id: "app-1", themeId: "classic" })).toEqual({ ok: true, data: null });
    expect(await themeOf()).toEqual({ RESUME: "classic", COVER_LETTER: "classic", EMAIL: null });
    expect(await units()).toEqual(resume);
  });

  it("says so when the theme or the application is gone", async () => {
    expect(await setApplicationTheme({ id: "app-1", themeId: "deleted" })).toEqual({
      ok: false,
      error: "That theme doesn't exist anymore. Reload the page to see your themes.",
    });
    expect(await setApplicationTheme({ id: "gone", themeId: "classic" })).toEqual({ ok: false, error: "That application no longer exists." });
    expect(await themeOf()).toEqual({ RESUME: "editorial", COVER_LETTER: null, EMAIL: null });
  });
});

describe("setShowPhoto (#224)", () => {
  it("saves the photo switch on the application, which follows the profile until then", async () => {
    const showPhoto = async () => (await prisma().application.findUniqueOrThrow({ where: { id: "app-1" } })).showPhoto;
    expect(await showPhoto()).toBeNull();
    expect(await setShowPhoto({ id: "app-1", show: false })).toEqual({ ok: true, data: null });
    expect(await showPhoto()).toBe(false);
    await setShowPhoto({ id: "app-1", show: true });
    expect(await showPhoto()).toBe(true);
  });

  it("says so when the application is gone", async () => {
    expect(await setShowPhoto({ id: "gone", show: true })).toEqual({ ok: false, error: "That application no longer exists." });
  });
});

describe("setShowFooter", () => {
  it("saves the footer switch on the application, which follows the setting until then", async () => {
    const showFooter = async () => (await prisma().application.findUniqueOrThrow({ where: { id: "app-1" } })).showFooter;
    expect(await showFooter()).toBeNull();
    expect(await setShowFooter({ id: "app-1", show: true })).toEqual({ ok: true, data: null });
    expect(await showFooter()).toBe(true);
    await setShowFooter({ id: "app-1", show: false });
    expect(await showFooter()).toBe(false);
  });

  it("says so when the application is gone", async () => {
    expect(await setShowFooter({ id: "gone", show: true })).toEqual({ ok: false, error: "That application no longer exists." });
  });
});

describe("setSignatureDate", () => {
  it("saves the date picked for the footer, and goes back to the default", async () => {
    const saved = async () => (await prisma().application.findUniqueOrThrow({ where: { id: "app-1" } })).signatureDate;
    expect(await setSignatureDate({ id: "app-1", date: "2026-12-31" })).toEqual({ ok: true, data: null });
    expect(await saved()).toEqual(new Date("2026-12-31T00:00:00Z"));
    await setSignatureDate({ id: "app-1", date: null });
    expect(await saved()).toBeNull();
  });

  it("says so when the application is gone", async () => {
    expect(await setSignatureDate({ id: "gone", date: null })).toEqual({ ok: false, error: "That application no longer exists." });
  });
});

describe("setInterviewDate (E9-9)", () => {
  const saved = async () => (await prisma().application.findUniqueOrThrow({ where: { id: "app-1" } })).nextInterviewAt;

  it("saves the next interview, and removes it", async () => {
    expect(await setInterviewDate({ id: "app-1", at: "2026-10-01T12:00:00.000Z" })).toEqual({
      ok: true,
      data: null,
      toast: "Interview date saved. It'll show on your dashboard.",
    });
    expect(await saved()).toEqual(new Date("2026-10-01T12:00:00Z"));
    expect(await setInterviewDate({ id: "app-1", at: null })).toMatchObject({ ok: true, toast: "Interview date removed." });
    expect(await saved()).toBeNull();
  });

  it("says when the calendar followed, and when it couldn't", async () => {
    const { GoogleError } = await import("@/lib/google/errors");
    calendar.sync.mockResolvedValueOnce({ inCalendar: true, eventLink: "https://calendar.google.com/event?eid=1" });
    expect(await setInterviewDate({ id: "app-1", at: "2026-10-01T12:00:00.000Z" })).toMatchObject({ ok: true, toast: "Interview date saved, in your calendar too." });
    expect(calendar.sync).toHaveBeenLastCalledWith("app-1");
    calendar.sync.mockResolvedValueOnce({ inCalendar: true, eventLink: null });
    expect(await setInterviewDate({ id: "app-1", at: null })).toMatchObject({ ok: true, toast: "Interview date removed, from your calendar too." });
    calendar.sync.mockRejectedValueOnce(new GoogleError("unavailable", "Couldn't reach Google. Try again in a moment."));
    expect(await setInterviewDate({ id: "app-1", at: "2026-10-02T12:00:00.000Z" })).toMatchObject({
      ok: true,
      toast: "Interview date saved, but your calendar wasn't changed: Couldn't reach Google. Try again in a moment.",
    });
    expect(await saved()).toEqual(new Date("2026-10-02T12:00:00Z"));
  });

  it("refuses what isn't a moment, and says so when the application is gone", async () => {
    expect(await setInterviewDate({ id: "app-1", at: "next Tuesday" })).toMatchObject({ ok: false });
    expect(await saved()).toBeNull();
    expect(await setInterviewDate({ id: "gone", at: null })).toEqual({ ok: false, error: "That application no longer exists." });
  });
});

describe("saveUnit (E8-3)", () => {
  const edit = { id: "app-1", document: "RESUME" as const, unitId: "summary", expected: "Calm tools for complex work." };

  it("saves the text and drops the fact guard's hints", async () => {
    expect(await saveUnit({ ...edit, text: "  Calm, clear tools.  " })).toEqual({ ok: true, data: { text: "Calm, clear tools." } });
    expect(await units()).toEqual([{ id: "summary", label: "Summary", text: "Calm, clear tools." }, resume[1]]);
  });

  it("keeps a role's bullets one per line, without bullet characters", async () => {
    const result = await saveUnit({ ...edit, unitId: "experience:e1", expected: resume[1].text, text: "- Led the portal\n\n• Built the design system\n" });
    expect(result).toEqual({ ok: true, data: { text: "Led the portal\nBuilt the design system" } });
  });

  it("keeps a role's own skills on this resume, cleaned up, and only on a role or project", async () => {
    await saveUnit({ ...edit, unitId: "experience:e1", expected: resume[1].text, text: resume[1].text, skills: [" Figma", "", "figma", "Kotlin "] });
    expect((await units())[1]).toEqual({ ...resume[1], skills: ["Figma", "Kotlin"] });
    await saveUnit({ ...edit, text: "Calm.", skills: ["Figma"] });
    expect((await units())[0]).not.toHaveProperty("skills");
  });

  it("refuses to overwrite a change made while editing", async () => {
    const result = await saveUnit({ ...edit, expected: "What the editor started from", text: "Mine" });
    expect(result).toMatchObject({ ok: false, error: expect.stringMatching(/^This part changed while you were editing it/) });
    expect(await units()).toEqual(resume);
  });

  it("refuses an empty text", async () => {
    expect(await saveUnit({ ...edit, text: "  " })).toEqual({ ok: false, error: "Write something first, or cancel to keep it as it was." });
  });

  it("saves a role without points, for a title that only shows the progression", async () => {
    expect(await saveUnit({ ...edit, unitId: "experience:e1", expected: resume[1].text, text: " \n- \n" })).toEqual({ ok: true, data: { text: "" } });
    expect((await units())[1]).toEqual({ ...resume[1], text: "" });
  });

  it("says so when the part is gone", async () => {
    expect(await saveUnit({ ...edit, unitId: "education:x", text: "Hi" })).toMatchObject({ ok: false, error: expect.stringMatching(/no longer exists/) });
  });

  it("stores a frame part an older letter only showed, in reading order (E8-11)", async () => {
    const letter = [
      { id: "paragraph:1", label: "Opening", text: "Ich bewerbe mich." },
      { id: "sign-off", label: "Sign-off", text: "Mit freundlichen Grüßen" },
    ];
    await prisma().document.create({ data: { applicationId: "app-1", kind: "COVER_LETTER", units: letter } });
    const greeting = { id: "app-1", document: "COVER_LETTER" as const, unitId: "greeting", expected: "Dear Ledgerly team,", text: " Sehr geehrtes Ledgerly-Team, " };
    expect(await saveUnit(greeting)).toEqual({ ok: true, data: { text: "Sehr geehrtes Ledgerly-Team," } });
    expect(await saveUnit({ ...greeting, unitId: "signature", expected: "Your name", text: "Jane Doe" })).toMatchObject({ ok: true });
    const stored = await prisma().document.findUniqueOrThrow({ where: { applicationId_kind: { applicationId: "app-1", kind: "COVER_LETTER" } } });
    expect(stored.units).toEqual([
      { id: "greeting", label: "Greeting", text: "Sehr geehrtes Ledgerly-Team," },
      ...letter,
      { id: "signature", label: "Signature", text: "Jane Doe" },
    ]);
    // Only the letter's frame: anything else that's missing is gone.
    expect(await saveUnit({ ...greeting, unitId: "paragraph:9" })).toMatchObject({ ok: false, error: expect.stringMatching(/no longer exists/) });
  });
});

describe("startRegenerating (E8-4)", () => {
  it("rewrites the unit in the background, from its current text", async () => {
    const result = await startRegenerating({ id: "app-1", document: "RESUME", unitId: "summary" });
    expect(result.ok).toBe(true);
    const job = await prisma().job.findUniqueOrThrow({ where: { id: result.ok ? result.data : "" } });
    expect(job).toMatchObject({
      type: "regenerate-unit",
      key: "units:app-1",
      applicationId: "app-1",
      input: { applicationId: "app-1", document: "RESUME", unitId: "summary", from: resume[0].text },
    });
  });

  it("follows the rewrite already under way", async () => {
    const first = await startRegenerating({ id: "app-1", document: "RESUME", unitId: "summary" });
    const again = await startRegenerating({ id: "app-1", document: "RESUME", unitId: "summary" });
    const other = await startRegenerating({ id: "app-1", document: "RESUME", unitId: "experience:e1" });
    expect(again).toEqual(first);
    expect(other).not.toEqual(first);
  });

  it("says so when the part is gone", async () => {
    expect(await startRegenerating({ id: "app-1", document: "COVER_LETTER", unitId: "paragraph:1" })).toMatchObject({
      ok: false,
      error: expect.stringMatching(/no longer exists/),
    });
  });

  it("stores the greeting an older letter only showed, then rewrites it (E8-11)", async () => {
    await prisma().document.create({ data: { applicationId: "app-1", kind: "COVER_LETTER", units: [{ id: "paragraph:1", label: "Opening", text: "Ich bewerbe mich." }] } });
    const result = await startRegenerating({ id: "app-1", document: "COVER_LETTER", unitId: "greeting", shown: "Dear Ledgerly team," });
    expect(result.ok).toBe(true);
    const letter = await prisma().document.findUniqueOrThrow({ where: { applicationId_kind: { applicationId: "app-1", kind: "COVER_LETTER" } } });
    expect(letter.units).toEqual([{ id: "greeting", label: "Greeting", text: "Dear Ledgerly team," }, { id: "paragraph:1", label: "Opening", text: "Ich bewerbe mich." }]);
    expect(await prisma().job.findUniqueOrThrow({ where: { id: result.ok ? result.data : "" } })).toMatchObject({ input: { unitId: "greeting", from: "Dear Ledgerly team," } });
  });

  it("leaves the letter's sender, date and signature to editing (E8-11)", async () => {
    for (const unitId of ["sender", "date", "signature"]) {
      expect(await startRegenerating({ id: "app-1", document: "COVER_LETTER", unitId })).toEqual({ ok: false, error: "This part isn't written by the AI. Edit it instead." });
    }
  });

  it("leaves the email's recipient to editing", async () => {
    await prisma().document.create({ data: { applicationId: "app-1", kind: "EMAIL", units: [{ id: "to", label: "Recipient", text: "john@example.com" }] } });
    expect(await startRegenerating({ id: "app-1", document: "EMAIL", unitId: "to" })).toEqual({ ok: false, error: "This part isn't written by the AI. Edit it instead." });
  });
});

describe("restoreUnit (E8-4)", () => {
  const undo = { id: "app-1", document: "RESUME" as const, unitId: "summary", text: "The old one.", unverified: ["2019"] };

  it("puts the previous version back", async () => {
    expect(await restoreUnit({ ...undo, expected: resume[0].text })).toEqual({ ok: true, data: null });
    expect((await units())[0]).toEqual({ id: "summary", label: "Summary", text: "The old one.", unverified: ["2019"] });
  });

  it("refuses when it changed again since", async () => {
    expect(await restoreUnit({ ...undo, expected: "The rewrite" })).toEqual({
      ok: false,
      error: "It's been changed again since, so this can't be undone.",
    });
    expect(await units()).toEqual(resume);
  });
});

describe("sendMessage (E8-5)", () => {
  const messages = () => prisma().chatMessage.findMany({ where: { applicationId: "app-1" }, orderBy: { createdAt: "asc" } });

  it("saves the message and starts the reply", async () => {
    const result = await sendMessage({ id: "app-1", text: " Shorter, please ", viewing: "RESUME", target: { document: "RESUME", unitIds: ["summary"] } });
    expect(result.ok).toBe(true);
    const [message] = await messages();
    expect(message).toMatchObject({ role: "USER", text: "Shorter, please", targetUnit: "Summary" });
    const job = await prisma().job.findUniqueOrThrow({ where: { id: result.ok && result.data.jobId ? result.data.jobId : "" } });
    expect(job).toMatchObject({
      type: "refine",
      key: "refine:app-1",
      applicationId: "app-1",
      input: { applicationId: "app-1", messageId: message.id, request: "Shorter, please", viewing: "RESUME", target: { document: "RESUME", unitIds: ["summary"] } },
    });
  });

  it("takes several parts picked together, named together", async () => {
    const result = await sendMessage({ id: "app-1", text: "Shorter", viewing: "RESUME", target: { document: "RESUME", unitIds: ["summary", "experience:e1"] } });
    expect(result.ok).toBe(true);
    expect((await messages())[0]).toMatchObject({ targetUnit: "Summary and Northwind role" });
  });

  it("won't ask about a part that's gone", async () => {
    expect(
      await sendMessage({ id: "app-1", text: "Shorter", viewing: "RESUME", target: { document: "RESUME", unitIds: ["summary", "experience:gone"] } }),
    ).toMatchObject({ ok: false });
    expect(await messages()).toEqual([]);
  });

  it("answers on the Job posting tab at once, in order", async () => {
    ai.ready = false;
    expect(await sendMessage({ id: "app-1", text: "Change the salary", viewing: null, target: null })).toEqual({ ok: true, data: { jobId: null } });
    expect((await messages()).map(({ role, text }) => [role, text])).toEqual([
      ["USER", "Change the salary"],
      ["AI", "I can change the resume, the cover letter or the email. Switch to one of them, or hover a section and pick “Ask AI”."],
    ]);
  });

  it("waits for the reply that's on its way", async () => {
    await sendMessage({ id: "app-1", text: "Shorter", viewing: "RESUME", target: null });
    expect(await sendMessage({ id: "app-1", text: "Longer", viewing: "RESUME", target: null })).toEqual({
      ok: false,
      error: "I'm still working on your last message. Send this one when I'm done.",
    });
    expect(await messages()).toHaveLength(1);
  });

  it("needs an AI provider for a change", async () => {
    ai.ready = false;
    expect(await sendMessage({ id: "app-1", text: "Shorter", viewing: "RESUME", target: null })).toMatchObject({
      ok: false,
      error: expect.stringMatching(/needs an AI provider/),
    });
  });

  it("refuses an empty message", async () => {
    expect(await sendMessage({ id: "app-1", text: "  ", viewing: "RESUME", target: null })).toMatchObject({ ok: false });
  });
});

describe("undoMessage (E8-6)", () => {
  const edits = [
    { document: "RESUME", unitId: "summary", text: "Short.", previousText: resume[0].text, previousUnverified: ["40%"] },
    { document: "RESUME", unitId: "experience:e1", text: "Led it", previousText: resume[1].text },
  ];

  beforeEach(async () => {
    // The state after the reply: its edits applied, and the tone it set.
    const after = [{ id: "summary", label: "Summary", text: "Short." }, { ...resume[1], text: "Led it" }];
    await prisma().document.update({ where: { applicationId_kind: { applicationId: "app-1", kind: "RESUME" } }, data: { units: after } });
    await prisma().application.update({ where: { id: "app-1" }, data: { tone: "FORMAL" } });
    await prisma().chatMessage.create({ data: { id: "m1", applicationId: "app-1", role: "AI", text: "Done.", edits, previousTone: "WARM" } });
  });

  it("puts the units and the tone back, and remembers it's undone", async () => {
    expect(await undoMessage({ id: "app-1", messageId: "m1" })).toEqual({
      ok: true,
      data: { edited: [{ document: "RESUME", unitId: "summary" }, { document: "RESUME", unitId: "experience:e1" }] },
    });
    expect(await units()).toEqual(resume);
    expect(await prisma().application.findUniqueOrThrow({ where: { id: "app-1" } })).toMatchObject({ tone: "WARM" });
    expect(await prisma().chatMessage.findUniqueOrThrow({ where: { id: "m1" } })).toMatchObject({ undone: true });
    expect(await undoMessage({ id: "app-1", messageId: "m1" })).toEqual({ ok: false, error: "That's already undone." });
  });

  it("never overwrites a unit edited since", async () => {
    await saveUnit({ id: "app-1", document: "RESUME", unitId: "experience:e1", text: "My own bullets", expected: "Led it" });
    expect(await undoMessage({ id: "app-1", messageId: "m1" })).toEqual({
      ok: false,
      error: "You've changed the Northwind role since, so undoing this would overwrite that. Edit it by hand instead.",
    });
    // Nothing was put back, not even the summary.
    expect((await units())[0].text).toBe("Short.");
    expect(await prisma().chatMessage.findUniqueOrThrow({ where: { id: "m1" } })).toMatchObject({ undone: false });
  });

  it("puts a role's skills back", async () => {
    await prisma().document.update({
      where: { applicationId_kind: { applicationId: "app-1", kind: "RESUME" } },
      data: { units: [resume[0], { ...resume[1], skills: ["Kotlin"] }] },
    });
    const skillEdit = [{ document: "RESUME", unitId: "experience:e1", text: resume[1].text, previousText: resume[1].text, skills: ["Kotlin"], previousSkills: ["Figma", "Sketch"] }];
    await prisma().chatMessage.create({ data: { id: "m3", applicationId: "app-1", role: "AI", text: "Done.", edits: skillEdit } });
    expect(await undoMessage({ id: "app-1", messageId: "m3" })).toMatchObject({ ok: true });
    expect((await units())[1]).toEqual({ ...resume[1], skills: ["Figma", "Sketch"] });
  });

  it("puts a role's title back, following the profile again", async () => {
    await prisma().document.update({
      where: { applicationId_kind: { applicationId: "app-1", kind: "RESUME" } },
      data: { units: [resume[0], { ...resume[1], title: "Responsabile design" }] },
    });
    const titleEdit = [{ document: "RESUME", unitId: "experience:e1", text: resume[1].text, previousText: resume[1].text, title: "Responsabile design", previousTitle: "" }];
    await prisma().chatMessage.create({ data: { id: "m3", applicationId: "app-1", role: "AI", text: "Done.", edits: titleEdit } });
    expect(await undoMessage({ id: "app-1", messageId: "m3" })).toMatchObject({ ok: true });
    expect((await units())[1]).toEqual(resume[1]);
  });

  it("puts a place back, following the profile again", async () => {
    await prisma().document.update({
      where: { applicationId_kind: { applicationId: "app-1", kind: "RESUME" } },
      data: { units: [resume[0], { ...resume[1], place: "Milano" }] },
    });
    const placeEdit = [{ document: "RESUME", unitId: "experience:e1", text: resume[1].text, previousText: resume[1].text, place: "Milano", previousPlace: "" }];
    await prisma().chatMessage.create({ data: { id: "m3", applicationId: "app-1", role: "AI", text: "Done.", edits: placeEdit } });
    expect(await undoMessage({ id: "app-1", messageId: "m3" })).toMatchObject({ ok: true });
    expect((await units())[1]).toEqual(resume[1]);
  });

  it("switches the documents' language back", async () => {
    await prisma().application.update({ where: { id: "app-1" }, data: { language: "Italian" } });
    await prisma().chatMessage.update({ where: { id: "m1" }, data: { previousLanguage: "English" } });
    expect(await undoMessage({ id: "app-1", messageId: "m1" })).toMatchObject({ ok: true });
    expect(await prisma().application.findUniqueOrThrow({ where: { id: "app-1" } })).toMatchObject({ language: "English" });
  });

  it("drops a group heading put back to the profile's name", async () => {
    await prisma().document.update({
      where: { applicationId_kind: { applicationId: "app-1", kind: "RESUME" } },
      data: { units: [...resume, { id: "group:g1", label: "Tech heading", text: "Tecnologia" }] },
    });
    await prisma().entryGroup.create({ data: { id: "g1", section: "EXPERIENCE", name: "Tech" } });
    const headingEdit = [{ document: "RESUME", unitId: "group:g1", text: "Tecnologia", previousText: "Tech" }];
    await prisma().chatMessage.create({ data: { id: "m3", applicationId: "app-1", role: "AI", text: "Done.", edits: headingEdit } });
    expect(await undoMessage({ id: "app-1", messageId: "m3" })).toMatchObject({ ok: true });
    expect(await units()).toEqual(resume);
  });

  it("never overwrites a title changed since", async () => {
    await prisma().document.update({
      where: { applicationId_kind: { applicationId: "app-1", kind: "RESUME" } },
      data: { units: [resume[0], { ...resume[1], title: "Mine" }] },
    });
    const titleEdit = [{ document: "RESUME", unitId: "experience:e1", text: resume[1].text, previousText: resume[1].text, title: "Responsabile design", previousTitle: "" }];
    await prisma().chatMessage.create({ data: { id: "m3", applicationId: "app-1", role: "AI", text: "Done.", edits: titleEdit } });
    expect(await undoMessage({ id: "app-1", messageId: "m3" })).toMatchObject({ ok: false, error: expect.stringMatching(/^You've changed the Northwind role since/) });
  });

  it("never overwrites skills changed since", async () => {
    await prisma().document.update({
      where: { applicationId_kind: { applicationId: "app-1", kind: "RESUME" } },
      data: { units: [resume[0], { ...resume[1], skills: ["Mine"] }] },
    });
    const skillEdit = [{ document: "RESUME", unitId: "experience:e1", text: resume[1].text, previousText: resume[1].text, skills: ["Kotlin"], previousSkills: [] }];
    await prisma().chatMessage.create({ data: { id: "m3", applicationId: "app-1", role: "AI", text: "Done.", edits: skillEdit } });
    expect(await undoMessage({ id: "app-1", messageId: "m3" })).toMatchObject({ ok: false, error: expect.stringMatching(/^You've changed the Northwind role since/) });
  });

  it("has nothing to undo in a reply without edits", async () => {
    await prisma().chatMessage.create({ data: { id: "m2", applicationId: "app-1", role: "AI", text: "I left it out." } });
    expect(await undoMessage({ id: "app-1", messageId: "m2" })).toEqual({ ok: false, error: "There's nothing to undo in that message." });
  });
});

describe("clearChat", () => {
  const messages = () => prisma().chatMessage.findMany({ where: { applicationId: "app-1" } });

  it("deletes the conversation and keeps the documents", async () => {
    await prisma().chatMessage.createMany({
      data: [
        { applicationId: "app-1", role: "USER", text: "Shorter" },
        { applicationId: "app-1", role: "AI", text: "Done.", edits: [{ document: "RESUME", unitId: "summary", text: resume[0].text, previousText: "Long." }] },
      ],
    });
    expect(await clearChat({ id: "app-1" })).toEqual({ ok: true, data: null });
    expect(await messages()).toEqual([]);
    expect(await units()).toEqual(resume);
  });

  it("waits for the reply that's on its way", async () => {
    await sendMessage({ id: "app-1", text: "Shorter", viewing: "RESUME", target: null });
    expect(await clearChat({ id: "app-1" })).toEqual({ ok: false, error: "I'm still working on your last message. Clear the chat when I'm done." });
    expect(await messages()).toHaveLength(1);
  });

  it("says when the application is gone", async () => {
    expect(await clearChat({ id: "nope" })).toEqual({ ok: false, error: "That application no longer exists." });
  });
});

describe("addMatchSkill (E8-7)", () => {
  const requirement = (text: string, skill: string | null) => ({ text, kind: skill ? "skill" : "other", skill, years: null, language: null });
  const item = (text: string, result: string) => ({ requirement: text, result, skill: null, experienceIds: [], note: "Not in your profile" });

  beforeEach(async () => {
    await prisma().application.update({
      where: { id: "app-1" },
      data: {
        extracted: {
          title: null, company: "Ledgerly", role: null, location: null, mode: null, salary: null, deadline: null,
          requirements: [requirement("Experience with Kubernetes", "Kubernetes"), requirement("Fintech experience", null)],
          asksForReferences: false, language: "English",
        },
        match: { items: [item("Experience with Kubernetes", "gap"), item("Fintech experience", "gap")] },
      },
    });
  });

  it("adds the skill to the profile and marks the requirement partly covered", async () => {
    expect(await addMatchSkill({ id: "app-1", index: 0 })).toEqual({ ok: true, data: { name: "Kubernetes" } });
    expect(await prisma().skill.findMany({ select: { name: true } })).toEqual([{ name: "Kubernetes" }]);
    const { match } = await prisma().application.findUniqueOrThrow({ where: { id: "app-1" } });
    expect(match).toMatchObject({ items: [{ result: "partial", skill: "Kubernetes", note: "In your skills, but not linked to a role yet" }, { result: "gap" }] });
  });

  it("refuses a requirement that isn't a skill", async () => {
    expect(await addMatchSkill({ id: "app-1", index: 1 })).toMatchObject({ ok: false });
    expect(await prisma().skill.count()).toBe(0);
  });
});

describe("notes (E8-9)", () => {
  const notes = () => prisma().note.findMany({ where: { applicationId: "app-1" } });

  it("adds, edits and deletes a note, and Undo brings it back with its dates", async () => {
    expect(await addNote({ id: "app-1", body: "  Called John.  " })).toEqual({ ok: true, data: null });
    const [note] = await notes();
    expect(note.body).toBe("Called John.");

    expect(await updateNote({ id: "app-1", noteId: note.id, body: "Called John; second round next week." })).toEqual({ ok: true, data: null });
    const [edited] = await notes();
    expect(edited.body).toBe("Called John; second round next week.");
    expect(edited.updatedAt.getTime()).toBeGreaterThan(note.updatedAt.getTime());

    const deleted = await deleteNote({ id: "app-1", noteId: note.id });
    expect(deleted).toEqual({
      ok: true,
      data: { body: edited.body, createdAt: edited.createdAt.toISOString(), updatedAt: edited.updatedAt.toISOString() },
    });
    expect(await notes()).toEqual([]);

    expect(await restoreNote({ id: "app-1", ...(deleted.ok ? deleted.data : ({} as never)) })).toEqual({ ok: true, data: null });
    expect(await notes()).toEqual([expect.objectContaining({ body: edited.body, createdAt: edited.createdAt, updatedAt: edited.updatedAt })]);
  });

  it("refuses an empty note", async () => {
    expect(await addNote({ id: "app-1", body: " " })).toMatchObject({ ok: false });
  });

  it("only touches this application's notes", async () => {
    await prisma().application.create({ data: { id: "app-2", notes: { create: { id: "other", body: "Theirs" } } } });
    expect(await updateNote({ id: "app-1", noteId: "other", body: "Mine" })).toEqual({ ok: false, error: "That note no longer exists." });
    expect(await deleteNote({ id: "app-1", noteId: "other" })).toEqual({ ok: false, error: "That note no longer exists." });
  });
});

describe("putBackTrimmed (E10-10)", () => {
  const role = { id: "experience:e3", label: "Studio Brik role", text: "Built things" };
  const trimmed = [
    { kind: "unit", unit: role, index: 1 },
    { kind: "bullets", unitId: "experience:e1", label: "Northwind role", lines: ["Mentored designers"] },
  ];
  const document = () => prisma().document.findUniqueOrThrow({ where: { applicationId_kind: { applicationId: "app-1", kind: "RESUME" } } });

  beforeEach(async () => {
    await prisma().document.updateMany({ where: { applicationId: "app-1" }, data: { trimmed } });
  });

  it("puts a role back where it was", async () => {
    expect(await putBackTrimmed({ id: "app-1", index: 0 })).toEqual({ ok: true, data: null });
    const saved = await document();
    expect((saved.units as typeof resume).map((unit) => unit.id)).toEqual(["summary", "experience:e3", "experience:e1"]);
    expect(saved.trimmed).toEqual([trimmed[1]]);
  });

  it("puts bullets back at the end of their role, and forgets the list once it's empty", async () => {
    await putBackTrimmed({ id: "app-1", index: 1 });
    await putBackTrimmed({ id: "app-1", index: 0 });
    const saved = await document();
    expect((saved.units as typeof resume).find((unit) => unit.id === "experience:e1")!.text).toBe("Led the portal\nBuilt the design system\nMentored designers");
    expect(saved.trimmed).toBeNull();
  });

  it("says so when it's already back", async () => {
    expect(await putBackTrimmed({ id: "app-1", index: 5 })).toMatchObject({ ok: false, error: expect.stringMatching(/^That's already back/) });
  });
});

describe("leaveOutUnit (#217)", () => {
  const document = () => prisma().document.findUniqueOrThrow({ where: { applicationId_kind: { applicationId: "app-1", kind: "RESUME" } } });

  it("takes a part off the resume and lists it after what the page limit left out", async () => {
    const earlier = [{ kind: "unit", unit: { id: "experience:e3", label: "Studio Brik role", text: "Built things" }, index: 2 }];
    await prisma().document.updateMany({ where: { applicationId: "app-1" }, data: { trimmed: earlier } });

    expect(await leaveOutUnit({ id: "app-1", unitId: "summary" })).toEqual({ ok: true, data: { index: 1 } });
    const saved = await document();
    expect((saved.units as typeof resume).map((unit) => unit.id)).toEqual(["experience:e1"]);
    expect(saved.trimmed).toEqual([...earlier, { kind: "unit", unit: resume[0], index: 0, byHand: true }]);
  });

  it("is undone by Put back, with the part where it was", async () => {
    await leaveOutUnit({ id: "app-1", unitId: "summary" });
    expect(await putBackTrimmed({ id: "app-1", index: 0 })).toEqual({ ok: true, data: null });
    const saved = await document();
    expect(saved.units).toEqual(resume);
    expect(saved.trimmed).toBeNull();
  });

  it("keeps a headline left out as an empty part, so the profile's doesn't show instead, and puts it back", async () => {
    const headline = { id: "headline", label: "Headline", text: "Product Designer · Payments" };
    await prisma().document.updateMany({ where: { applicationId: "app-1", kind: "RESUME" }, data: { units: [headline, ...resume] } });
    await leaveOutUnit({ id: "app-1", unitId: "headline" });
    let saved = await document();
    expect(saved.units).toEqual([{ ...headline, text: "" }, ...resume]);
    expect(saved.trimmed).toEqual([{ kind: "unit", unit: headline, index: 0, byHand: true }]);

    await putBackTrimmed({ id: "app-1", index: 0 });
    saved = await document();
    expect(saved.units).toEqual([headline, ...resume]);
  });

  it("says so when the part is gone", async () => {
    await leaveOutUnit({ id: "app-1", unitId: "summary" });
    expect(await leaveOutUnit({ id: "app-1", unitId: "summary" })).toMatchObject({ ok: false, error: expect.stringMatching(/^That part of the document no longer exists/) });
    expect((await document()).trimmed).toHaveLength(1);
  });
});

describe("addFromProfile", () => {
  const document = () => prisma().document.findUniqueOrThrow({ where: { applicationId_kind: { applicationId: "app-1", kind: "RESUME" } } });

  it("puts a role added to the profile on the resume, in the profile's words", async () => {
    const role = await prisma().experience.create({ data: { role: "Designer", company: "Fieldnote", bullets: "Ran research\nShipped the app" } });
    expect(await addFromProfile({ id: "app-1", key: `experience:${role.id}` })).toEqual({ ok: true, data: { unitId: `experience:${role.id}` } });
    expect((await document()).units).toEqual([...resume, { id: `experience:${role.id}`, label: "Fieldnote role", text: "Ran research\nShipped the app" }]);
  });

  it("adds a skill to the line, making it if the resume has none", async () => {
    const skill = await prisma().skill.create({ data: { name: "Kubernetes" } });
    expect(await addFromProfile({ id: "app-1", key: `skill:${skill.id}` })).toEqual({ ok: true, data: { unitId: "skills" } });
    expect((await document()).units).toEqual([...resume, { id: "skills", label: "Skills", text: "Kubernetes" }]);
  });

  it("says so when it's there already, or no longer in the profile", async () => {
    const role = await prisma().experience.create({ data: { role: "Designer", company: "Fieldnote" } });
    await addFromProfile({ id: "app-1", key: `experience:${role.id}` });
    expect(await addFromProfile({ id: "app-1", key: `experience:${role.id}` })).toMatchObject({ ok: false, error: expect.stringMatching(/^That's on the resume already/) });
    expect(await addFromProfile({ id: "app-1", key: "experience:gone" })).toMatchObject({ ok: false, error: expect.stringMatching(/^That's on the resume already/) });
  });

  it("won't add what's waiting in the Left out list, so Put back stays the way back", async () => {
    const role = await prisma().experience.create({ data: { role: "Designer", company: "Fieldnote" } });
    const cut = { kind: "unit", unit: { id: `experience:${role.id}`, label: "Fieldnote role", text: "Tailored" }, index: 1, byHand: true };
    await prisma().document.updateMany({ where: { applicationId: "app-1" }, data: { trimmed: [cut] } });
    expect(await addFromProfile({ id: "app-1", key: `experience:${role.id}` })).toMatchObject({ ok: false });
    expect((await document()).units).toEqual(resume);
  });

  it("says so when the application is gone", async () => {
    expect(await addFromProfile({ id: "gone", key: "skill:s" })).toEqual({ ok: false, error: "That application no longer exists." });
  });
});

describe("addToProfile (.scratch/profile-backprop)", () => {
  const withUnits = (extra: object[]) =>
    prisma().document.updateMany({ where: { applicationId: "app-1", kind: "RESUME" }, data: { units: [...resume, ...extra] } });
  const skillNames = async () => (await prisma().skill.findMany({ select: { name: true }, orderBy: { name: "asc" } })).map((skill) => skill.name);

  it("adds skills, a role's own skills and languages from the resume, and undoes them", async () => {
    const role = await prisma().experience.create({ data: { id: "e1", role: "Designer", company: "Northwind" } });
    await prisma().document.updateMany({
      where: { applicationId: "app-1", kind: "RESUME" },
      data: { units: [resume[0], { ...resume[1], skills: ["Kubernetes"] }, { id: "skills", label: "Skills", text: "Figma · Go" }, { id: "languages", label: "Languages", text: "Spanish: B2" }] },
    });
    const keys = ["skill:figma", "skill:go", `unit-skill:experience:${role.id}:kubernetes`, "language:es"];
    const result = await addToProfile({ id: "app-1", keys });
    expect(result).toMatchObject({ ok: true, data: { message: "Added 4 things to your profile." } });
    expect(await skillNames()).toEqual(["Figma", "Go", "Kubernetes"]);
    const linked = await prisma().experienceSkill.findMany({ where: { experienceId: role.id }, select: { skill: { select: { name: true } } } });
    expect(linked.map((link) => link.skill.name)).toEqual(["Kubernetes"]);
    expect(await prisma().language.findMany({ select: { code: true, level: true } })).toEqual([{ code: "es", level: "B2" }]);

    if (!result.ok) throw new Error(result.error);
    expect(await undoAddToProfile({ undo: result.data.undo })).toEqual({ ok: true, data: { message: "Undone." } });
    expect(await skillNames()).toEqual([]);
    expect(await prisma().language.count()).toBe(0);
  });

  it("links a role's skill without unlinking the ones it has", async () => {
    const figma = await prisma().skill.create({ data: { name: "Figma" } });
    await prisma().experience.create({ data: { id: "e1", role: "Designer", company: "Northwind", skills: { create: [{ skillId: figma.id }] } } });
    await prisma().document.updateMany({ where: { applicationId: "app-1", kind: "RESUME" }, data: { units: [resume[0], { ...resume[1], skills: ["Kubernetes"] }] } });
    await addToProfile({ id: "app-1", keys: ["unit-skill:experience:e1:kubernetes"] });
    const linked = await prisma().experienceSkill.findMany({ where: { experienceId: "e1" }, select: { skill: { select: { name: true } } } });
    expect(linked.map((link) => link.skill.name).sort()).toEqual(["Figma", "Kubernetes"]);
  });

  it("takes the level picked for a language the resume gives none", async () => {
    await withUnits([{ id: "languages", label: "Languages", text: "Polish" }]);
    expect(await addToProfile({ id: "app-1", keys: ["language:pl"] })).toMatchObject({ ok: false });
    expect(await addToProfile({ id: "app-1", keys: ["language:pl"], levels: { "language:pl": "A2" } })).toMatchObject({ ok: true });
    expect(await prisma().language.findMany({ select: { code: true, level: true } })).toEqual([{ code: "pl", level: "A2" }]);
  });

  it("skips and counts what's no longer on the resume or is in the profile already", async () => {
    await prisma().skill.create({ data: { name: "Figma" } });
    await withUnits([{ id: "skills", label: "Skills", text: "Figma · Go" }]);
    expect(await addToProfile({ id: "app-1", keys: ["skill:go", "skill:figma", "skill:rust"] })).toMatchObject({
      ok: true,
      data: { message: "Added Go to your profile. 2 were left out: check them first, or they're in your profile already." },
    });
    expect(await addToProfile({ id: "app-1", keys: ["skill:go"] })).toMatchObject({ ok: false, error: expect.stringMatching(/^Your profile has all of that/) });
  });

  it("in strict mode, adds what the fact guard marked only with the person's say-so", async () => {
    await withUnits([{ id: "skills", label: "Skills", text: "Go · Kubernetes", unverified: ["Kubernetes"] }]);
    expect(await addToProfile({ id: "app-1", keys: ["skill:kubernetes"] })).toMatchObject({ ok: false, error: expect.stringMatching(/^Check the marked words/) });
    await addToProfile({ id: "app-1", keys: ["skill:go", "skill:kubernetes"] });
    expect(await skillNames()).toEqual(["Go"]);
    await addToProfile({ id: "app-1", keys: ["skill:kubernetes"], confirmed: ["skill:kubernetes"] });
    expect(await skillNames()).toEqual(["Go", "Kubernetes"]);
  });

  it("adds marked items without asking when strict mode is off", async () => {
    await prisma().setting.create({ data: { key: "strict", value: "false" } });
    await withUnits([{ id: "skills", label: "Skills", text: "Kubernetes", unverified: ["Kubernetes"] }]);
    expect(await addToProfile({ id: "app-1", keys: ["skill:kubernetes"] })).toMatchObject({ ok: true });
  });

  it("offers interests only when the resume is in the profile's language", async () => {
    await withUnits([{ id: "interests", label: "Interests", text: "Escursionismo" }]);
    await prisma().application.update({ where: { id: "app-1" }, data: { language: "Italian" } });
    expect(await addToProfile({ id: "app-1", keys: ["interest:escursionismo"] })).toMatchObject({ ok: false });
    await prisma().setting.create({ data: { key: "resumeLanguage", value: "Italian" } });
    expect(await addToProfile({ id: "app-1", keys: ["interest:escursionismo"] })).toMatchObject({ ok: true });
  });

  it("says so when the application is gone", async () => {
    expect(await addToProfile({ id: "gone", keys: ["skill:go"] })).toEqual({ ok: false, error: "That application no longer exists." });
  });
});

describe("saving a role's points to the profile (.scratch/profile-backprop)", () => {
  const bullets = async () => (await prisma().experience.findUniqueOrThrow({ where: { id: "e1" } })).bullets;

  beforeEach(async () => {
    await prisma().experience.create({ data: { id: "e1", role: "Designer", company: "Northwind", bullets: "Led the redesign of the customer portal\nBuilt the design system" } });
    await prisma().document.updateMany({
      where: { applicationId: "app-1", kind: "RESUME" },
      data: { units: [resume[0], { ...resume[1], text: "Led the redesign of the customer portal\nRan user interviews with 40 clinics", unverified: ["40"] }] },
    });
  });

  it("lists the unit's lines, marking the ones the entry has already and the fact guard's words", async () => {
    const result = await pointsForProfile({ id: "app-1", unitId: "experience:e1" });
    expect(result).toEqual({
      ok: true,
      data: {
        lines: [
          { text: "Led the redesign of the customer portal", similar: true, marked: [] },
          { text: "Ran user interviews with 40 clinics", similar: false, marked: ["40"] },
        ],
        version: expect.any(String),
        sameLanguage: true,
        resumeLanguage: "English",
        profileLanguage: "English",
      },
    });
  });

  it("adds the picked lines after the entry's own, and undoes it", async () => {
    await prisma().setting.create({ data: { key: "strict", value: "false" } });
    const loaded = await pointsForProfile({ id: "app-1", unitId: "experience:e1" });
    if (!loaded.ok) throw new Error(loaded.error);
    const saved = await saveBulletsToProfile({ id: "app-1", unitId: "experience:e1", bullets: ["Ran user interviews with 40 clinics"], version: loaded.data.version });
    expect(saved).toMatchObject({ ok: true, data: { message: "Saved the point to your profile." } });
    expect(await bullets()).toBe("Led the redesign of the customer portal\nBuilt the design system\nRan user interviews with 40 clinics");
    if (!saved.ok) throw new Error(saved.error);
    await undoAddToProfile({ undo: saved.data.undo });
    expect(await bullets()).toBe("Led the redesign of the customer portal\nBuilt the design system");
  });

  it("in strict mode, needs the person's say-so for a line with a marked word, unless they edited it out", async () => {
    const loaded = await pointsForProfile({ id: "app-1", unitId: "experience:e1" });
    if (!loaded.ok) throw new Error(loaded.error);
    const { version } = loaded.data;
    expect(await saveBulletsToProfile({ id: "app-1", unitId: "experience:e1", bullets: ["Ran user interviews with 40 clinics"], version })).toMatchObject({
      ok: false,
      error: expect.stringMatching(/^Check the marked words/),
    });
    expect(await saveBulletsToProfile({ id: "app-1", unitId: "experience:e1", bullets: ["Ran user interviews with clinics"], version })).toMatchObject({ ok: true });
  });

  it("refuses when the entry changed in the profile since the dialog opened", async () => {
    const loaded = await pointsForProfile({ id: "app-1", unitId: "experience:e1" });
    if (!loaded.ok) throw new Error(loaded.error);
    await prisma().experience.update({ where: { id: "e1" }, data: { role: "Senior designer" } });
    expect(await saveBulletsToProfile({ id: "app-1", unitId: "experience:e1", bullets: ["Ran user interviews"], version: loaded.data.version })).toMatchObject({
      ok: false,
      error: "This role changed in your profile since you opened this. Close it and try again.",
    });
  });

  it("says so for lines the entry has word for word, a unit that isn't a role, and an entry that's gone", async () => {
    const loaded = await pointsForProfile({ id: "app-1", unitId: "experience:e1" });
    if (!loaded.ok) throw new Error(loaded.error);
    expect(await saveBulletsToProfile({ id: "app-1", unitId: "experience:e1", bullets: ["Built the design system"], version: loaded.data.version })).toMatchObject({ ok: false });
    expect(await pointsForProfile({ id: "app-1", unitId: "summary" })).toMatchObject({ ok: false });
    await prisma().experience.delete({ where: { id: "e1" } });
    expect(await pointsForProfile({ id: "app-1", unitId: "experience:e1" })).toEqual({ ok: false, error: "That role isn't in your profile any more." });
  });
});

describe("saving the summary or headline to the profile (.scratch/profile-backprop)", () => {
  const summary = async () => (await prisma().profileField.findUnique({ where: { key: "summary" } }))?.value ?? "";

  beforeEach(async () => {
    await prisma().profileField.create({ data: { key: "summary", value: "Designer of health software." } });
    await prisma().setting.create({ data: { key: "strict", value: "false" } });
  });

  it("replaces the profile's summary with the text as edited, and puts the old one back on undo", async () => {
    const saved = await saveTextToProfile({ id: "app-1", unitId: "summary", text: "  Product designer for clinics. " });
    expect(saved).toMatchObject({ ok: true, data: { message: "Saved the summary to your profile." } });
    expect(await summary()).toBe("Product designer for clinics.");
    if (!saved.ok) throw new Error(saved.error);
    await undoAddToProfile({ undo: saved.data.undo });
    expect(await summary()).toBe("Designer of health software.");
  });

  it("in strict mode, needs the person's say-so while a marked word is still in it", async () => {
    await prisma().setting.update({ where: { key: "strict" }, data: { value: "true" } });
    await prisma().document.updateMany({ where: { applicationId: "app-1", kind: "RESUME" }, data: { units: [{ ...resume[0], unverified: ["40 clinics"] }, resume[1]] } });
    expect(await saveTextToProfile({ id: "app-1", unitId: "summary", text: "Designed for 40 clinics." })).toMatchObject({ ok: false, error: expect.stringMatching(/^Check the marked words/) });
    expect(await saveTextToProfile({ id: "app-1", unitId: "summary", text: "Designed for 40 clinics.", confirmed: true })).toMatchObject({ ok: true });
    expect(await saveTextToProfile({ id: "app-1", unitId: "summary", text: "Designed for clinics." })).toMatchObject({ ok: true });
  });

  it("says so for an empty text, one the profile has already, and a gone application", async () => {
    expect(await saveTextToProfile({ id: "app-1", unitId: "summary", text: " " })).toEqual({ ok: false, error: "Write something to save first." });
    expect(await saveTextToProfile({ id: "app-1", unitId: "summary", text: "Designer of health software." })).toEqual({ ok: false, error: "Your profile has this summary already." });
    expect(await saveTextToProfile({ id: "gone", unitId: "summary", text: "Hi." })).toEqual({ ok: false, error: "That application no longer exists." });
  });
});

describe("versions (E8-10)", () => {
  const document = async () => prisma().document.findUniqueOrThrow({ where: { applicationId_kind: { applicationId: "app-1", kind: "RESUME" } } });
  const versions = async () => {
    const result = await listVersions({ id: "app-1", document: "RESUME" });
    if (!result.ok) throw new Error(result.error);
    return result.data;
  };

  it("makes a version for an AI change, but not for an edit by hand", async () => {
    await saveUnit({ id: "app-1", document: "RESUME", unitId: "summary", text: "By hand.", expected: resume[0].text });
    expect(await versions()).toEqual([]);
    await restoreUnit({ id: "app-1", document: "RESUME", unitId: "summary", text: "The AI's text.", expected: "By hand." });
    expect(await versions()).toEqual([{ id: expect.any(String), cause: "UNDONE", detail: "", createdAt: expect.any(String) }]);
  });

  it("restores a version, saving what was there first, and marks the restored one", async () => {
    const { id: documentId } = await document();
    const written = await prisma().documentVersion.create({ data: { documentId, units: resume, cause: "WRITTEN", createdAt: new Date("2026-09-29T08:00:00Z") } });
    await saveUnit({ id: "app-1", document: "RESUME", unitId: "summary", text: "Rewritten by hand.", expected: resume[0].text });

    const loaded = await loadVersion({ id: "app-1", versionId: written.id });
    expect(loaded).toEqual({ ok: true, data: { document: "RESUME", units: resume } });

    const restored = await restoreVersion({ id: "app-1", versionId: written.id });
    expect(restored).toMatchObject({ ok: true, toast: "Restored the resume as it was then. The version you had is in the history too." });
    expect((await units())[0].text).toBe(resume[0].text);
    const list = await versions();
    expect(list.map((version) => version.cause)).toEqual(["RESTORED", "BEFORE_RESTORE", "WRITTEN"]);
    expect(list[0].detail).toBe("2026-09-29T08:00:00.000Z");
    const before = await loadVersion({ id: "app-1", versionId: list[1].id });
    expect(before.ok && before.data.units[0].text).toBe("Rewritten by hand.");

    // Restoring what's already there changes nothing.
    expect(await restoreVersion({ id: "app-1", versionId: written.id })).toEqual({ ok: false, error: "That's the version you have now." });
  });

  it("doesn't save the current state twice when it's already the newest version", async () => {
    const { id: documentId } = await document();
    const old = await prisma().documentVersion.create({ data: { documentId, units: [{ ...resume[0], text: "Old" }, resume[1]], cause: "WRITTEN", createdAt: new Date("2026-09-29T08:00:00Z") } });
    await prisma().documentVersion.create({ data: { documentId, units: resume, cause: "REGENERATED", detail: "Summary", createdAt: new Date("2026-09-29T09:00:00Z") } });
    await restoreVersion({ id: "app-1", versionId: old.id });
    expect((await versions()).map((version) => version.cause)).toEqual(["RESTORED", "REGENERATED", "WRITTEN"]);
  });

  it("puts parts left out to fit the page limit back in the restored version's list", async () => {
    const { id: documentId } = await document();
    const full = [...resume, { id: "experience:e2", label: "Studio role", text: "Did things" }];
    const written = await prisma().documentVersion.create({ data: { documentId, units: full, cause: "WRITTEN", createdAt: new Date("2026-09-29T08:00:00Z") } });
    await prisma().document.update({ where: { id: documentId }, data: { trimmed: [{ kind: "unit", unit: full[2], index: 2 }] } });
    await restoreVersion({ id: "app-1", versionId: written.id });
    expect((await document()).trimmed).toBeNull();
  });

  it("only shows an application's own versions", async () => {
    const other = await prisma().application.create({ data: { title: "Other", company: "Other", documents: { create: [{ kind: "RESUME", units: resume }] } }, include: { documents: true } });
    const version = await prisma().documentVersion.create({ data: { documentId: other.documents[0].id, units: resume, cause: "WRITTEN" } });
    expect(await loadVersion({ id: "app-1", versionId: version.id })).toMatchObject({ ok: false });
    expect(await restoreVersion({ id: "app-1", versionId: version.id })).toMatchObject({ ok: false });
  });
});

describe("a cover letter written later", () => {
  it("is written in the background, following a job already under way", async () => {
    const first = await startWritingLetter({ id: "app-1" });
    expect(first.ok).toBe(true);
    expect(await prisma().job.findUniqueOrThrow({ where: { id: first.ok ? first.data : "" } })).toMatchObject({
      type: "write-letter",
      key: "letter:app-1",
      applicationId: "app-1",
      input: { applicationId: "app-1" },
    });
    expect(await startWritingLetter({ id: "app-1" })).toEqual(first);
  });

  it("isn't written over one there is, and needs an AI provider and the application", async () => {
    expect(await startWritingLetter({ id: "gone" })).toEqual({ ok: false, error: "That application no longer exists." });
    ai.ready = false;
    expect(await startWritingLetter({ id: "app-1" })).toMatchObject({ ok: false, error: expect.stringMatching(/needs an AI provider/) });
    ai.ready = true;
    await prisma().document.create({ data: { applicationId: "app-1", kind: "COVER_LETTER", units: [] } });
    expect(await startWritingLetter({ id: "app-1" })).toMatchObject({ ok: false, error: expect.stringMatching(/has a cover letter already/) });
  });
});

describe("the email", () => {
  const email = [
    { id: "to", label: "Recipient", text: "john@example.com" },
    { id: "subject", label: "Subject", text: "Application" },
    { id: "body", label: "Message", text: "Dear John,\n\nHello." },
  ];
  const rewritten = email.map((unit) => (unit.id === "body" ? { ...unit, text: "Dear John,\n\nHi again." } : unit));
  const saved = async () => (await prisma().document.findUniqueOrThrow({ where: { applicationId_kind: { applicationId: "app-1", kind: "EMAIL" } } })).units;
  const finishedRewrite = (result: object) =>
    prisma().job.create({ data: { type: "write-email", key: "email:app-1", status: "DONE", input: { applicationId: "app-1" }, result } });

  it("is written in the background, following a job already under way", async () => {
    const first = await startWritingEmail({ id: "app-1" });
    expect(first.ok).toBe(true);
    expect(await prisma().job.findUniqueOrThrow({ where: { id: first.ok ? first.data : "" } })).toMatchObject({
      type: "write-email",
      key: "email:app-1",
      applicationId: "app-1",
      input: { applicationId: "app-1" },
    });
    expect(await startWritingEmail({ id: "app-1" })).toEqual(first);
  });

  it("needs an AI provider and the application", async () => {
    expect(await startWritingEmail({ id: "gone" })).toEqual({ ok: false, error: "That application no longer exists." });
    ai.ready = false;
    expect(await startWritingEmail({ id: "app-1" })).toMatchObject({ ok: false, error: expect.stringMatching(/needs an AI provider/) });
  });

  it("lets the recipient be emptied, but nothing else", async () => {
    await prisma().document.create({ data: { applicationId: "app-1", kind: "EMAIL", units: email } });
    expect(await saveUnit({ id: "app-1", document: "EMAIL", unitId: "to", text: "  ", expected: "john@example.com" })).toMatchObject({ ok: true });
    expect(await saved()).toMatchObject([{ id: "to", text: "" }, { id: "subject" }, { id: "body" }]);
    expect(await saveUnit({ id: "app-1", document: "EMAIL", unitId: "subject", text: "", expected: "Application" })).toMatchObject({ ok: false });
  });

  it("puts back the email a rewrite replaced, with a version", async () => {
    await prisma().document.create({ data: { applicationId: "app-1", kind: "EMAIL", units: rewritten } });
    const job = await finishedRewrite({ units: rewritten, previous: email });
    expect(await undoEmailRewrite({ id: "app-1", jobId: job.id })).toEqual({ ok: true, data: null });
    expect(await saved()).toEqual(email);
    expect(await prisma().documentVersion.findMany({ select: { cause: true } })).toEqual([{ cause: "UNDONE" }]);
  });

  it("never undoes over a change made since, or a first email", async () => {
    await prisma().document.create({ data: { applicationId: "app-1", kind: "EMAIL", units: email } });
    const changed = await finishedRewrite({ units: rewritten, previous: email });
    expect(await undoEmailRewrite({ id: "app-1", jobId: changed.id })).toMatchObject({ ok: false, error: expect.stringMatching(/changed since/) });
    const first = await finishedRewrite({ units: email, previous: null });
    expect(await undoEmailRewrite({ id: "app-1", jobId: first.id })).toEqual({ ok: false, error: "There's nothing to undo." });
    expect(await saved()).toEqual(email);
  });
});
