"use client";

import Link from "next/link";
import { Dialog } from "radix-ui";
import { useId, useState, type ReactNode } from "react";

import { toast } from "@/components/toast";
import { Button, buttonClassName } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { controlClassName } from "@/components/ui/field";
import { Select } from "@/components/ui/select";
import type { LanguageLevel } from "@/generated/prisma/enums";
import type { Unit } from "@/lib/application-data";
import { cn } from "@/lib/cn";
import type { OnResumeItem } from "@/lib/on-resume-only";
import { LANGUAGE_LEVELS } from "@/lib/profile";

import { saveTextToProfile, undoAddToProfile } from "./actions";
import type { AddToProfileOptions } from "./not-in-profile";

/** The resume's line units "To profile" takes items from, and the onResumeOnly keys each holds. */
export const LIST_UNITS = { skills: "skill:", languages: "language:", interests: "interest:" } as const;
export type ListUnitId = keyof typeof LIST_UNITS;
export const isListUnit = (unitId: string): unitId is ListUnitId => unitId in LIST_UNITS;
export const isTextUnit = (unitId: string): unitId is "headline" | "summary" => unitId === "headline" || unitId === "summary";

/** The profile chat, opened with this unit's text ready to send (src/lib/profile-chat-draft.ts). */
const chatHref = (applicationId: string, unitId: string) => `/profile?chat=${encodeURIComponent(applicationId)}&from=${encodeURIComponent(unitId)}`;

function Frame({ title, description, children, footer, onClose }: { title: string; description: ReactNode; children: ReactNode; footer: ReactNode; onClose: () => void }) {
  const descriptionId = useId();
  return (
    <Dialog.Root open onOpenChange={(open) => !open && onClose()}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-40 bg-black/40" />
        <Dialog.Content
          aria-describedby={descriptionId}
          className="fixed top-1/2 left-1/2 z-50 flex max-h-[calc(100vh-32px)] w-[min(560px,calc(100vw-32px))] -translate-x-1/2 -translate-y-1/2 flex-col gap-4 overflow-y-auto rounded-dialog border border-line-popover bg-card p-6 shadow-menu"
        >
          <Dialog.Title className="font-serif text-[22px] leading-tight">{title}</Dialog.Title>
          <Dialog.Description id={descriptionId} className="text-sm text-muted">
            {description}
          </Dialog.Description>
          {children}
          <div className="mt-1 flex justify-end gap-2">
            <Dialog.Close className={buttonClassName("secondary", "sm")}>Cancel</Dialog.Close>
            {footer}
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

type Pick = { ticked: boolean; confirmed: boolean; level: LanguageLevel | "" };

/**
 * "To profile" on the Skills, Languages or Interests line of a tailored resume
 * (.scratch/profile-backprop): what it has that the profile doesn't, all
 * ticked, added with Add to profile's checks (addToProfile). A language whose
 * level the resume doesn't say asks for one; in strict mode, what the fact
 * guard marked asks "This is right" first. Interests are words, not names, so
 * a resume in another language than the profile sends them to the profile
 * chat instead.
 */
export function SaveListDialog({
  applicationId,
  unit,
  items,
  strict,
  sameLanguage,
  onAdd,
  onClose,
}: {
  applicationId: string;
  unit: Unit;
  items: OnResumeItem[];
  strict: boolean;
  sameLanguage: boolean;
  onAdd: (items: OnResumeItem[], options: AddToProfileOptions) => void;
  onClose: () => void;
}) {
  const [picks, setPicks] = useState<Record<string, Pick>>(() => Object.fromEntries(items.map((item) => [item.key, { ticked: true, confirmed: false, level: "" }])));
  const change = (key: string, patch: Partial<Pick>) => setPicks((state) => ({ ...state, [key]: { ...state[key], ...patch } }));
  const name = unit.label.toLowerCase();
  const toChat = unit.id === "interests" && !sameLanguage;

  const picked = items.filter((item) => picks[item.key]?.ticked);
  const waiting = picked.filter((item) => (!item.change && !picks[item.key].level) || (strict && item.unverified && !picks[item.key].confirmed));

  function save() {
    onAdd(picked, {
      confirmed: picked.filter((item) => picks[item.key].confirmed).map((item) => item.key),
      levels: Object.fromEntries(picked.flatMap((item) => (picks[item.key].level ? [[item.key, picks[item.key].level as LanguageLevel]] : []))),
    });
    onClose();
  }

  if (toChat) {
    return (
      <Frame
        title={`Save ${name} to your profile`}
        description="This resume isn't in your profile's language, so its interests would read oddly next to the rest. The profile chat can add them in your profile's language."
        footer={
          <Link href={chatHref(applicationId, unit.id)} className={buttonClassName("primary", "sm")}>
            Add with the profile chat
          </Link>
        }
        onClose={onClose}
      >
        <p data-private className="text-sm">
          {unit.text}
        </p>
      </Frame>
    );
  }

  return (
    <Frame
      title={`Save ${name} to your profile`}
      description={`Tick what every resume should be able to use. Only what your profile doesn't have yet is listed.`}
      footer={
        <Button size="sm" onClick={save} disabled={picked.length === 0 || waiting.length > 0}>
          {picked.length > 1 ? `Save ${picked.length} to profile` : "Save to profile"}
        </Button>
      }
      onClose={onClose}
    >
      <ul aria-label={unit.label} className="flex flex-col gap-2.5">
        {items.map((item) => {
          const pick = picks[item.key];
          const label = item.name.split(":")[0].trim();
          return (
            <li key={item.key} className="flex flex-col gap-1.5">
              <label className="flex items-center gap-2.5 text-sm">
                <input type="checkbox" checked={pick.ticked} onChange={(event) => change(item.key, { ticked: event.target.checked })} className="m-0 size-4 shrink-0 accent-primary" />
                <span data-private>{item.name}</span>
              </label>
              {pick.ticked && !item.change && (
                <Select
                  aria-label={`Your level in ${label}`}
                  value={pick.level}
                  onChange={(event) => change(item.key, { level: event.target.value as LanguageLevel })}
                  className="ml-6.5 w-fit"
                >
                  <option value="" disabled>
                    Pick your level
                  </option>
                  {LANGUAGE_LEVELS.map((level) => (
                    <option key={level.value} value={level.value}>
                      {level.label}
                    </option>
                  ))}
                </Select>
              )}
              {pick.ticked && strict && item.unverified && (
                <div className="ml-6.5 flex flex-col gap-1.5 rounded-control bg-track px-2.5 py-2">
                  <p className="text-label">Check this: your profile doesn&apos;t have it, and the AI wrote it here.</p>
                  <Checkbox label="This is right" checked={pick.confirmed} onChange={(event) => change(item.key, { confirmed: event.target.checked })} />
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </Frame>
  );
}

/** The fact guard's marks a text still has, as the person edited it. */
const marksIn = (text: string, marked: readonly string[] = []) => marked.filter((word) => text.toLowerCase().includes(word.trim().toLowerCase()));

/**
 * "To profile" on a tailored resume's headline or summary
 * (.scratch/profile-backprop): its text, to edit, replaces the profile's,
 * which is shown for comparison. The toast offers Undo. In strict mode a text
 * that still has a word the fact guard marked needs "This is right" first. A
 * resume in another language than the profile offers the profile chat too.
 */
export function SaveTextDialog({
  applicationId,
  unit,
  current,
  strict,
  sameLanguage,
  onClose,
}: {
  applicationId: string;
  unit: Unit & { id: "headline" | "summary" };
  /** The profile's own headline or summary. */
  current: string;
  strict: boolean;
  sameLanguage: boolean;
  onClose: () => void;
}) {
  const [text, setText] = useState(unit.text);
  const [confirmed, setConfirmed] = useState(false);
  const [saving, setSaving] = useState(false);
  const field = unit.id;
  const marks = marksIn(text, unit.unverified);
  const unsure = strict && marks.length > 0 && !confirmed;

  async function save() {
    setSaving(true);
    const result = await saveTextToProfile({ id: applicationId, unitId: field, text, confirmed: !unsure });
    setSaving(false);
    if (!result.ok) return toast(result.error);
    const { undo } = result.data;
    toast(result.data.message, {
      action: {
        label: "Undo",
        onClick: async () => {
          const undone = await undoAddToProfile({ undo });
          toast(undone.ok ? undone.data.message : undone.error);
        },
      },
    });
    onClose();
  }

  return (
    <Frame
      title={`Save the ${field} to your profile`}
      description={`This replaces your profile's ${field}, so every new resume starts from it. Edit it first if it's written just for this job.`}
      footer={
        <>
          <Button size="sm" variant={sameLanguage ? "primary" : "secondary"} onClick={() => void save()} disabled={saving || !text.trim() || unsure}>
            {sameLanguage ? "Save to profile" : "Save as written"}
          </Button>
          {!sameLanguage && (
            <Link href={chatHref(applicationId, field)} className={buttonClassName("primary", "sm")}>
              Add with the profile chat
            </Link>
          )}
        </>
      }
      onClose={onClose}
    >
      {!sameLanguage && (
        <p className="rounded-control bg-track px-3 py-2 text-meta">This resume isn&apos;t in your profile&apos;s language. The profile chat can write it in your profile&apos;s language, or you can save it as written here.</p>
      )}
      <textarea
        data-private
        aria-label={`The ${field} to save`}
        rows={field === "summary" ? 4 : 1}
        maxLength={field === "summary" ? 5000 : 300}
        value={text}
        onChange={(event) => setText(event.target.value)}
        className={cn(controlClassName, "min-h-[42px] resize-none px-3 py-[9px] leading-[1.5] [field-sizing:content]")}
      />
      {marks.length > 0 && (
        <div className="flex flex-col gap-1.5 rounded-control bg-track px-2.5 py-2">
          <p className="text-label">
            Check this: your profile doesn&apos;t have <strong data-private>{marks.join(", ")}</strong>, and the AI wrote it here.
          </p>
          {strict && <Checkbox label="This is right" checked={confirmed} onChange={(event) => setConfirmed(event.target.checked)} />}
        </div>
      )}
      <div className="flex flex-col gap-1">
        <p className="text-label text-muted">Your profile&apos;s {field} now</p>
        <p data-private className="text-sm whitespace-pre-line text-muted">
          {current.trim() || "Empty."}
        </p>
      </div>
    </Frame>
  );
}
