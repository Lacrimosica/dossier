import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";

import { createTestClient, resetDatabase } from "@/test/db";

import { chatDraftSource, profileChatDraft } from "./profile-chat-draft";

const db = vi.hoisted(() => ({ client: undefined as ReturnType<typeof createTestClient> | undefined }));
vi.mock("@/lib/prisma", async () => {
  const { createTestClient } = await import("@/test/db");
  db.client = createTestClient();
  return { prisma: db.client };
});

const prisma = () => db.client!;

beforeEach(async () => {
  await resetDatabase(prisma());
  await prisma().experience.create({ data: { id: "e1", role: "Designer", company: "Northwind" } });
  await prisma().project.create({ data: { id: "p1", name: "Tidewater tokens" } });
  await prisma().application.create({
    data: {
      id: "app-1",
      company: "Ledgerly",
      documents: {
        create: [
          {
            kind: "RESUME",
            units: [
              { id: "experience:e1", label: "Northwind role", text: "- Guidato il redesign\nCondotto interviste\n\nFormato due designer" },
              { id: "project:p1", label: "Tidewater tokens project", text: "Built the tokens" },
              { id: "summary", label: "Summary", text: " Designer per la sanità. " },
              { id: "interests", label: "Interests", text: "Escursionismo · Scacchi · Cucina" },
            ],
          },
        ],
      },
    },
  });
});
afterAll(() => prisma().$disconnect());

describe("chatDraftSource (.scratch/profile-backprop)", () => {
  it("reads the application, the unit or message, and the line numbers from the address", () => {
    expect(chatDraftSource({ chat: "app-1", from: "experience:e1", lines: "1,2,x,-1" })).toEqual({ applicationId: "app-1", from: "experience:e1", lines: [1, 2] });
    expect(chatDraftSource({ chat: ["app-1", "other"], from: "m2" })).toEqual({ applicationId: "app-1", from: "m2", lines: [] });
    expect(chatDraftSource({ section: "skills" })).toBeNull();
    expect(chatDraftSource({ chat: "app-1" })).toBeNull();
  });
});

describe("profileChatDraft (.scratch/profile-backprop)", () => {
  it("asks to add a role's picked points, read from the resume", async () => {
    expect(await profileChatDraft({ applicationId: "app-1", from: "experience:e1", lines: [1, 2, 9] })).toBe(
      "Add these points to my Designer role at Northwind, in my profile's language:\n- Condotto interviste\n- Formato due designer",
    );
    expect(await profileChatDraft({ applicationId: "app-1", from: "project:p1", lines: [] })).toBe(
      "Add these points to my project Tidewater tokens, in my profile's language:\n- Built the tokens",
    );
  });

  it("asks to use the summary, or add the picked interests, in the profile's language", async () => {
    expect(await profileChatDraft({ applicationId: "app-1", from: "summary", lines: [] })).toBe("Use this as my profile's summary, in my profile's language:\nDesigner per la sanità.");
    expect(await profileChatDraft({ applicationId: "app-1", from: "interests", lines: [] })).toBe(
      "Add these interests to my profile, in my profile's language: Escursionismo, Scacchi, Cucina",
    );
    expect(await profileChatDraft({ applicationId: "app-1", from: "interests", lines: [2, 0] })).toBe("Add these interests to my profile, in my profile's language: Cucina, Escursionismo");
    expect(await profileChatDraft({ applicationId: "app-1", from: "headline", lines: [] })).toBeNull();
  });

  it("brings the request a declined Refine reply turned down", async () => {
    await prisma().chatMessage.create({ data: { applicationId: "app-1", role: "USER", text: "Earlier", createdAt: new Date("2026-01-01") } });
    await prisma().chatMessage.create({ data: { applicationId: "app-1", role: "USER", text: " Say I know Kubernetes ", createdAt: new Date("2026-01-02") } });
    await prisma().chatMessage.create({ data: { id: "m2", applicationId: "app-1", role: "AI", text: "Your profile lacks it.", declined: true, createdAt: new Date("2026-01-03") } });
    await prisma().chatMessage.create({ data: { id: "m3", applicationId: "app-1", role: "AI", text: "Done.", createdAt: new Date("2026-01-04") } });
    expect(await profileChatDraft({ applicationId: "app-1", from: "m2", lines: [] })).toBe(
      "On my application to Ledgerly, I asked: “Say I know Kubernetes”, and my profile didn't have what that needs. Here's what to add: ",
    );
    // A reply that wasn't declined, or one from another application, brings nothing.
    expect(await profileChatDraft({ applicationId: "app-1", from: "m3", lines: [] })).toBeNull();
    await prisma().application.create({ data: { id: "app-2", company: "Other" } });
    expect(await profileChatDraft({ applicationId: "app-2", from: "m2", lines: [] })).toBeNull();
  });

  it("brings nothing for an application, unit or entry that's gone", async () => {
    expect(await profileChatDraft({ applicationId: "gone", from: "experience:e1", lines: [] })).toBeNull();
    expect(await profileChatDraft({ applicationId: "app-1", from: "experience:gone", lines: [] })).toBeNull();
    await prisma().experience.delete({ where: { id: "e1" } });
    expect(await profileChatDraft({ applicationId: "app-1", from: "experience:e1", lines: [] })).toBeNull();
  });
});
