"use client";

import Link from "next/link";
import { Dialog } from "radix-ui";
import { useEffect, useId, useState } from "react";

import { toast } from "@/components/toast";
import { Button, buttonClassName } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { controlClassName } from "@/components/ui/field";
import type { Unit } from "@/lib/application-data";
import { cn } from "@/lib/cn";

import { pointsForProfile, saveBulletsToProfile, undoAddToProfile } from "./actions";

type Line = { text: string; ticked: boolean; marked: string[]; confirmed: boolean };
type Loaded = { lines: Line[]; version: string; sameLanguage: boolean; resumeLanguage: string; profileLanguage: string };

/** The fact guard's marks a line still has, as the person edited it. */
const stillMarked = (line: Line) => line.marked.filter((word) => line.text.toLowerCase().includes(word.trim().toLowerCase()));

/**
 * "To profile" on a role or project of a tailored resume (.scratch/profile-backprop):
 * its lines, each to tick and edit, saved as new bullets on the profile entry.
 * Tailored bullets are rewrites, so a line that reads like one the entry has
 * starts unticked. In strict mode a ticked line that still has a word the fact
 * guard marked needs "This is right" first. The toast offers Undo.
 */
export function SavePointsDialog({ applicationId, unit, strict, onClose }: { applicationId: string; unit: Unit; strict: boolean; onClose: () => void }) {
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [saving, setSaving] = useState(false);
  const descriptionId = useId();

  useEffect(() => {
    let current = true;
    void pointsForProfile({ id: applicationId, unitId: unit.id }).then((result) => {
      if (!current) return;
      if (!result.ok) {
        toast(result.error);
        return onClose();
      }
      const { lines, ...rest } = result.data;
      setLoaded({ ...rest, lines: lines.map((line) => ({ text: line.text, ticked: !line.similar, marked: line.marked, confirmed: false })) });
    });
    return () => {
      current = false;
    };
  }, [applicationId, unit.id, onClose]);

  const change = (index: number, patch: Partial<Line>) =>
    setLoaded((state) => state && { ...state, lines: state.lines.map((line, at) => (at === index ? { ...line, ...patch } : line)) });

  const picked = loaded?.lines.filter((line) => line.ticked && line.text.trim()) ?? [];
  // The chat gets the ticked lines by number, so none of their text goes into the address.
  const ticked = loaded?.lines.flatMap((line, index) => (line.ticked && line.text.trim() ? [index] : [])) ?? [];
  const chatHref = `/profile?chat=${encodeURIComponent(applicationId)}&from=${encodeURIComponent(unit.id)}&lines=${ticked.join(",")}`;
  const unsure = strict ? picked.filter((line) => stillMarked(line).length > 0 && !line.confirmed) : [];

  async function save() {
    if (!loaded) return;
    setSaving(true);
    const result = await saveBulletsToProfile({
      id: applicationId,
      unitId: unit.id,
      bullets: picked.map((line) => line.text),
      version: loaded.version,
      confirmed: unsure.length === 0,
    });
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
    <Dialog.Root open onOpenChange={(open) => !open && onClose()}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-40 bg-black/40" />
        <Dialog.Content
          aria-describedby={descriptionId}
          className="fixed top-1/2 left-1/2 z-50 flex max-h-[calc(100vh-32px)] w-[min(560px,calc(100vw-32px))] -translate-x-1/2 -translate-y-1/2 flex-col gap-4 overflow-y-auto rounded-dialog border border-line-popover bg-card p-6 shadow-menu"
        >
          <Dialog.Title className="font-serif text-[22px] leading-tight">Save points to your profile</Dialog.Title>
          <Dialog.Description id={descriptionId} className="text-sm text-muted">
            Tick the points from the <span data-private>{unit.label}</span> that every resume should be able to use. Points that read like one your
            profile has already start unticked. Edit any of them first if they&apos;re written just for this job.
          </Dialog.Description>

          {!loaded ? (
            <p className="text-sm text-muted" role="status">
              Loading…
            </p>
          ) : (
            <>
              {!loaded.sameLanguage && (
                <p className="rounded-control bg-track px-3 py-2 text-meta">
                  This resume is in {loaded.resumeLanguage} and your profile in {loaded.profileLanguage}. The profile chat can add the ticked points in{" "}
                  {loaded.profileLanguage}, or you can save them as written here.
                </p>
              )}
              <ol aria-label="Points" className="flex flex-col gap-3">
                {loaded.lines.map((line, index) => {
                  const marks = stillMarked(line);
                  return (
                    <li key={index} className="flex flex-col gap-1.5">
                      <div className="flex items-start gap-2.5">
                        <input
                          type="checkbox"
                          aria-label={`Save point ${index + 1}`}
                          checked={line.ticked}
                          onChange={(event) => change(index, { ticked: event.target.checked })}
                          className="m-0 mt-3 size-4 shrink-0 accent-primary"
                        />
                        <textarea
                          data-private
                          aria-label={`Point ${index + 1}`}
                          rows={1}
                          maxLength={1000}
                          value={line.text}
                          onChange={(event) => change(index, { text: event.target.value })}
                          className={cn(controlClassName, "min-h-[42px] resize-none px-3 py-[9px] leading-[1.5] [field-sizing:content]", !line.ticked && "text-muted")}
                        />
                      </div>
                      {line.ticked && marks.length > 0 && (
                        <div className="ml-6.5 flex flex-col gap-1.5 rounded-control bg-track px-2.5 py-2">
                          <p className="text-label">
                            Check this: your profile doesn&apos;t have <strong data-private>{marks.join(", ")}</strong>, and the AI wrote it here.
                          </p>
                          {strict && (
                            <Checkbox label="This is right" checked={line.confirmed} onChange={(event) => change(index, { confirmed: event.target.checked })} />
                          )}
                        </div>
                      )}
                    </li>
                  );
                })}
              </ol>
            </>
          )}

          <div className="mt-1 flex justify-end gap-2">
            <Dialog.Close className={buttonClassName("secondary", "sm")}>Cancel</Dialog.Close>
            <Button
              size="sm"
              variant={loaded && !loaded.sameLanguage ? "secondary" : "primary"}
              onClick={() => void save()}
              disabled={!loaded || saving || picked.length === 0 || unsure.length > 0}
            >
              {loaded && !loaded.sameLanguage ? "Save as written" : picked.length > 1 ? `Save ${picked.length} points` : "Save to profile"}
            </Button>
            {loaded && !loaded.sameLanguage && picked.length > 0 && (
              <Link href={chatHref} className={buttonClassName("primary", "sm")}>
                Add with the profile chat
              </Link>
            )}
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
