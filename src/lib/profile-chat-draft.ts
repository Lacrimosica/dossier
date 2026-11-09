import "server-only";

import { ChatRole, DocumentKind } from "@/generated/prisma/enums";
import { unitsSchema } from "@/lib/application-data";
import { prisma } from "@/lib/prisma";
import { bulletLines } from "@/lib/unit-text";

// What the profile chat opens with when an application sends the person to it
// (.scratch/profile-backprop). The link only names the application, the unit
// or message, and line numbers: the text is read here, so none of it goes
// into the address bar, the browser's history or the server's logs.

export type ChatDraftSource = { applicationId: string; from: string; lines: number[] };

const TEXT_ASKS = { headline: "Use this as my profile's headline", summary: "Use this as my profile's summary" } as const;
const LIST_ASKS = { skills: "Add these skills to my profile", languages: "Add these languages to my profile", interests: "Add these interests to my profile" } as const;

/** A Skills, Languages or Interests line in its parts, as "To profile" numbers them. */
const listParts = (text: string) =>
  text
    .split(/[·•|;\n]/)
    .map((part) => part.trim())
    .filter(Boolean);

/** `?chat=<application>&from=<unit or message>&lines=0,2`, or null without one. */
export function chatDraftSource(params: Record<string, string | string[] | undefined>): ChatDraftSource | null {
  const one = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value)?.trim() ?? "";
  const applicationId = one(params.chat);
  const from = one(params.from);
  if (!applicationId || !from) return null;
  const lines = one(params.lines)
    .split(",")
    .filter((part) => part.trim())
    .map(Number)
    .filter((line) => Number.isInteger(line) && line >= 0);
  return { applicationId, from, lines };
}

/**
 * The message to start the profile chat with, not sent: from a role's or
 * project's points on a tailored resume, those lines; from its headline or
 * summary, that text; from its Skills, Languages or Interests, those items
 * (all, or the ones numbered); from a Refine reply
 * that said the profile lacks something, the request that was turned down.
 * Null when the application, unit or message isn't there any more, and the
 * chat opens empty.
 */
export async function profileChatDraft({ applicationId, from, lines }: ChatDraftSource): Promise<string | null> {
  const application = await prisma.application.findUnique({
    where: { id: applicationId },
    select: { company: true, documents: { where: { kind: DocumentKind.RESUME }, select: { units: true } } },
  });
  if (!application) return null;

  // The headline or summary, to write in the profile's language; picked items
  // of the Skills, Languages or Interests line, by their place in it.
  if (from in TEXT_ASKS || from in LIST_ASKS) {
    const units = unitsSchema.safeParse(application.documents[0]?.units);
    const unit = units.success ? units.data.find((entry) => entry.id === from) : undefined;
    const text = unit?.text.trim();
    if (!text) return null;
    if (from in TEXT_ASKS) return `${TEXT_ASKS[from as keyof typeof TEXT_ASKS]}, in my profile's language:\n${text}`;
    const all = listParts(text);
    const picked = lines.length > 0 ? lines.flatMap((index) => all[index] ?? []) : all;
    if (picked.length === 0) return null;
    return `${LIST_ASKS[from as keyof typeof LIST_ASKS]}, in my profile's language: ${picked.join(", ")}`;
  }

  if (from.startsWith("experience:") || from.startsWith("project:")) {
    const units = unitsSchema.safeParse(application.documents[0]?.units);
    const unit = units.success ? units.data.find((entry) => entry.id === from) : undefined;
    if (!unit) return null;
    const all = bulletLines(unit.text).split("\n").filter(Boolean);
    const picked = lines.length > 0 ? lines.flatMap((index) => all[index] ?? []) : all;
    if (picked.length === 0) return null;
    const entryId = from.slice(from.indexOf(":") + 1);
    const where = from.startsWith("experience:")
      ? await prisma.experience.findUnique({ where: { id: entryId }, select: { role: true, company: true } }).then((role) => role && `my ${[role.role, role.company].filter(Boolean).join(" role at ")}`)
      : await prisma.project.findUnique({ where: { id: entryId }, select: { name: true } }).then((project) => project && `my project ${project.name}`);
    if (!where) return null;
    return `Add these points to ${where}, in my profile's language:\n${picked.map((line) => `- ${line}`).join("\n")}`;
  }

  const reply = await prisma.chatMessage.findFirst({ where: { id: from, applicationId, role: ChatRole.AI, declined: true }, select: { createdAt: true } });
  if (!reply) return null;
  const asked = await prisma.chatMessage.findFirst({
    where: { applicationId, role: ChatRole.USER, createdAt: { lte: reply.createdAt } },
    orderBy: { createdAt: "desc" },
    select: { text: true },
  });
  if (!asked) return null;
  return `On my application to ${application.company || "a job"}, I asked: “${asked.text.trim()}”, and my profile didn't have what that needs. Here's what to add: `;
}
