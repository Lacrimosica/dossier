"use client";

import { ChevronRight } from "lucide-react";
import { useState } from "react";

import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import type { LanguageLevel } from "@/generated/prisma/enums";
import { cn } from "@/lib/cn";
import type { OnResumeItem } from "@/lib/on-resume-only";
import { LANGUAGE_LEVELS } from "@/lib/profile";

/** What adding asks the server for, beyond the items themselves. */
export type AddToProfileOptions = { confirmed?: string[]; levels?: Record<string, LanguageLevel> };

const CHIP = "min-h-6 rounded-full border border-line-card px-2 text-muted hover:text-ink data-[state=open]:text-ink";

/** "Kubernetes" or "Kubernetes · Northwind role", for chips and their labels. */
const nameOf = (item: OnResumeItem) => item.name.split(":")[0].trim();

/**
 * The other way from "In your profile, not on this resume" (.scratch/profile-backprop):
 * what's on the tailored resume that the profile lacks, each with Add to profile,
 * and Add all. Closed behind its count, like the skills there, since some of
 * it may be on this resume on purpose. In strict mode, what the fact guard
 * marked on the resume asks first; a language whose level the resume doesn't
 * say asks for one.
 */
export function NotInProfile({
  items,
  strict,
  onAdd,
}: {
  items: OnResumeItem[];
  strict: boolean;
  onAdd: (items: OnResumeItem[], options?: AddToProfileOptions) => void;
}) {
  const [open, setOpen] = useState(false);
  const [checking, setChecking] = useState<OnResumeItem | null>(null);
  const needsSaySo = (item: OnResumeItem) => strict && item.unverified;
  // Add all takes what needs nothing more; the rest wait for their own click.
  const ready = items.filter((item) => item.change && !needsSaySo(item));

  const chip = (item: OnResumeItem) => {
    const name = nameOf(item);
    const content = (
      <>
        +{" "}
        <span data-private>
          {name}
          {item.place && <span className="text-muted"> · {item.place}</span>}
        </span>
        {needsSaySo(item) && <span className="text-muted"> · check</span>}
      </>
    );
    const label = `Add ${name}${item.place ? ` to your ${item.place}` : ""} in your profile`;
    if (!item.change) {
      return (
        <DropdownMenu key={item.key}>
          <DropdownMenuTrigger className={CHIP} aria-label={`${label}: pick your level`}>
            {content}
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start">
            <DropdownMenuLabel>Your level in {name}</DropdownMenuLabel>
            {LANGUAGE_LEVELS.map((level) => (
              <DropdownMenuItem
                key={level.value}
                onSelect={() => onAdd([item], { levels: { [item.key]: level.value }, confirmed: needsSaySo(item) ? [item.key] : [] })}
              >
                {level.label}
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
      );
    }
    return (
      <button key={item.key} type="button" aria-label={label} onClick={() => (needsSaySo(item) ? setChecking(item) : onAdd([item]))} className={CHIP}>
        {content}
      </button>
    );
  };

  return (
    <div className="flex flex-col gap-1.5">
      <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="flex min-h-6 w-fit items-center gap-1 text-muted hover:text-ink">
        <ChevronRight aria-hidden className={cn("size-3.5 transition-transform", open && "rotate-90")} />
        On this resume, not in your profile · {items.length}
      </button>
      {open && (
        <>
          <div className="flex flex-wrap items-center gap-1.5">{items.map(chip)}</div>
          {ready.length > 1 && (
            <button type="button" onClick={() => onAdd(ready)} className="w-fit text-muted underline underline-offset-2 hover:text-ink">
              Add all {ready.length} to your profile
            </button>
          )}
        </>
      )}
      {checking && (
        <ConfirmDialog
          open
          onOpenChange={(next) => !next && setChecking(null)}
          title={`Add “${nameOf(checking)}” to your profile?`}
          description="Your profile doesn't have it, and the AI wrote it on this resume. Add it only if it's true: every resume can use what's in your profile."
          confirmLabel="It's true, add it"
          tone="primary"
          onConfirm={() => {
            onAdd([checking], { confirmed: [checking.key] });
            setChecking(null);
          }}
        />
      )}
    </div>
  );
}
