"use client";

import { ArrowLeftRight } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import { PageHeader } from "@/components/page-header";
import { toast, toastResult } from "@/components/toast";
import { Button, buttonClassName } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { Select } from "@/components/ui/select";
import { cn } from "@/lib/cn";
import { canTake, type ComparedPart, type PartSide, type PartStatus, type Take } from "@/lib/resume-compare";

import { restoreVersion } from "../actions";
import { mergeResume } from "./actions";

export type ComparedApplication = { id: string; title: string; company: string; language: string };

const count = (parts: ComparedPart[], status: PartStatus) => parts.filter((part) => part.status === status).length;
const pluralParts = (number: number) => (number === 1 ? "1 part" : `${number} parts`);

/**
 * Two tailored resumes side by side (.scratch/resume-compare). The one on the
 * left takes parts from the one on the right: a single part or bullet at
 * once, the ticked ones together, or every one that's different.
 */
export function CompareScreen({
  here,
  there,
  others,
  parts,
}: {
  /** The application whose resume changes. */
  here: ComparedApplication;
  /** The one its parts come from; null until it's picked. */
  there: ComparedApplication | null;
  others: ComparedApplication[];
  parts: ComparedPart[] | null;
}) {
  const router = useRouter();
  const [show, setShow] = useState<"differences" | "all">("differences");
  const [ticked, setTicked] = useState<string[]>([]);
  const [merging, startMerging] = useTransition();

  const takeable = (parts ?? []).filter(canTake).map((part) => part.unitId);
  // A part that was taken, or caught up some other way, is no longer picked.
  const picked = ticked.filter((id) => takeable.includes(id));
  const visible = (parts ?? []).filter((part) => show === "all" || part.status !== "same");

  const merge = (takes: Take[], what: string) => {
    if (!there || merging) return;
    startMerging(async () => {
      const result = toastResult(await mergeResume({ id: here.id, from: there.id, takes }));
      if (!result.ok) return;
      setTicked((current) => current.filter((id) => !result.data.taken.includes(id)));
      toast(`Took ${what} from the other resume.`, {
        action: {
          label: "Undo",
          onClick: () => void restoreVersion({ id: here.id, versionId: result.data.before }).then((undone) => {
            if (!undone.ok) return void toastResult(undone);
            toast("Undone. The resume is as it was.");
            router.refresh();
          }),
        },
      });
    });
  };

  return (
    <>
      <PageHeader
        title="Compare resumes"
        description="See what two tailored resumes share and where they differ, and take what you like from one into the other. The resume you take from never changes."
        before={
          <Link href={`/applications/${here.id}`} className="text-meta text-muted hover:text-ink">
            <span aria-hidden="true">← </span>Back to the application
          </Link>
        }
      />
      <div className="flex flex-col gap-6 px-10 pb-10">
        <section aria-label="The two resumes" className="grid items-end gap-4 lg:grid-cols-[1fr_auto_1fr]">
          <div className="flex min-w-0 flex-col gap-1.5">
            <span className="text-label text-muted">This resume changes</span>
            <span data-private className="flex min-h-[42px] items-center font-medium break-words">
              {here.title}
            </span>
          </div>
          {there ? (
            <Link href={`/applications/${there.id}/compare?with=${here.id}`} className={buttonClassName("secondary", "md", "mb-1")}>
              <ArrowLeftRight aria-hidden className="size-4" />
              Swap
            </Link>
          ) : (
            <span aria-hidden="true" />
          )}
          <Select
            label="Take parts from"
            data-private
            value={there?.id ?? ""}
            disabled={others.length === 0}
            onChange={(event) => router.replace(`/applications/${here.id}/compare${event.target.value ? `?with=${event.target.value}` : ""}`)}
          >
            <option value="">Pick a resume</option>
            {others.map((other) => (
              <option key={other.id} value={other.id}>
                {other.title}
              </option>
            ))}
          </Select>
        </section>

        {others.length === 0 && <p className="text-sm text-muted">There&apos;s no other application with a resume yet. Create one, and you can compare the two here.</p>}

        {there && parts && (
          <>
            {here.language && there.language && here.language !== there.language && (
              <p role="note" className="rounded-control border border-warning-line bg-warning-surface px-4 py-3 text-sm text-warning">
                This resume is in {here.language} and the other is in {there.language}. Parts come over as they&apos;re written, without being translated.
              </p>
            )}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-sm text-muted">
                {pluralParts(count(parts, "same"))} the same · {count(parts, "different")} different · {count(parts, "only-here")} only on this one · {count(parts, "only-there")} only
                on the other
              </p>
              <SegmentedControl
                aria-label="Parts to show"
                size="sm"
                value={show}
                onValueChange={setShow}
                options={[
                  { value: "differences", label: "Differences" },
                  { value: "all", label: "Everything" },
                ]}
              />
            </div>

            {takeable.length > 0 && (
              <div className="sticky bottom-4 z-10 order-last flex flex-wrap items-center gap-x-5 gap-y-3 rounded-control border border-line-popover bg-card px-4 py-3 shadow-menu">
                <Checkbox
                  label={`Select all ${takeable.length}`}
                  checked={picked.length === takeable.length}
                  onChange={(event) => setTicked(event.target.checked ? takeable : [])}
                />
                <span className="text-meta text-muted">Parts only this resume has always stay.</span>
                <Button
                  className="ml-auto"
                  aria-disabled={merging || picked.length === 0 || undefined}
                  onClick={() =>
                    picked.length === 0
                      ? toast("Tick the parts to take first.")
                      : merge(
                          picked.map((unitId) => ({ unitId })),
                          pluralParts(picked.length),
                        )
                  }
                >
                  {merging ? "Taking…" : `Take ${picked.length === 0 ? "selected" : pluralParts(picked.length)}`}
                </Button>
              </div>
            )}

            {visible.length === 0 ? (
              <p className="text-sm text-muted">These two resumes say the same.</p>
            ) : (
              <ul aria-label="Parts" className="flex flex-col gap-4">
                {visible.map((part) => (
                  <Part
                    key={part.unitId}
                    part={part}
                    here={here}
                    there={there}
                    ticked={picked.includes(part.unitId)}
                    onTick={(on) => setTicked(on ? [...picked, part.unitId] : picked.filter((id) => id !== part.unitId))}
                    busy={merging}
                    onTake={() => merge([{ unitId: part.unitId }], `“${part.name}”`)}
                    onTakePiece={(text) => merge([{ unitId: part.unitId, pieces: [text] }], part.unitId.includes(":") ? "one point" : `“${text}”`)}
                  />
                ))}
              </ul>
            )}
          </>
        )}
      </div>
    </>
  );
}

const STATUS: Record<PartStatus, string> = {
  same: "The same",
  different: "Different",
  "only-here": "Only on this resume",
  "only-there": "Only on the other",
};

function Part({
  part,
  here,
  there,
  ticked,
  onTick,
  busy,
  onTake,
  onTakePiece,
}: {
  part: ComparedPart;
  here: ComparedApplication;
  there: ComparedApplication;
  ticked: boolean;
  onTick: (on: boolean) => void;
  busy: boolean;
  onTake: () => void;
  onTakePiece: (text: string) => void;
}) {
  const name = <span data-private>{part.name}</span>;
  // Different, with nothing marked on either side: the same words in another order or in other groups.
  const reordered =
    part.status === "different" &&
    [part.here!, part.there!].every((side) => !side.skills.some((skill) => skill.changed) && !side.lines.flat().some((segment) => segment.changed)) &&
    part.here!.title === part.there!.title &&
    part.here!.place === part.there!.place;
  return (
    <li aria-label={part.name} className="flex flex-col rounded-control border border-line-card bg-card">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-line px-4 py-3">
        {canTake(part) ? (
          <Checkbox label={<span className="font-medium">{name}</span>} checked={ticked} onChange={(event) => onTick(event.target.checked)} />
        ) : (
          <span className="text-sm font-medium">{name}</span>
        )}
        <span className="text-meta text-muted">{reordered ? "The same, arranged differently" : STATUS[part.status]}</span>
        {canTake(part) && (
          <Button variant="secondary" size="sm" className="ml-auto" aria-label={`${part.status === "only-there" ? "Add to this resume" : "Use the other one"}: ${part.name}`} aria-disabled={busy || undefined} onClick={onTake}>
            {part.status === "only-there" ? "Add to this resume" : "Use the other one"}
          </Button>
        )}
      </div>
      <div className="grid md:grid-cols-2">
        <Side side={part.here} other={part.there} application={here} />
        <div className="flex flex-col border-t border-line md:border-t-0 md:border-l">
          <Side side={part.there} other={part.here} application={there} />
          {part.pieces.length > 0 && (
            <div className="flex flex-col gap-1.5 px-4 pb-4">
              <span className="text-meta text-muted">Add just one, and keep the rest of yours:</span>
              <ul className="flex flex-wrap gap-1.5">
                {part.pieces.map((piece) => (
                  <li key={piece.text}>
                    <button
                      type="button"
                      aria-disabled={busy || undefined}
                      onClick={() => onTakePiece(piece.text)}
                      className="min-h-6 rounded-[12px] border border-line-field px-2.5 py-1 text-left text-meta text-muted hover:border-line-strong hover:text-ink"
                    >
                      + <span data-private>{piece.text}</span>
                      {piece.similar && " (you have a similar point)"}
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </div>
    </li>
  );
}

/** What only this side has, underlined as well as tinted, so it doesn't rest on colour. */
const CHANGED = "rounded-[2px] bg-flash text-ink underline decoration-line-input decoration-1 underline-offset-3";

function Side({ side, other, application }: { side: PartSide | null; other: PartSide | null; application: ComparedApplication }) {
  const mark = (text: string, changed: boolean) => {
    if (!changed) return text;
    // The space after the last marked word isn't part of the change.
    const words = text.trimEnd();
    return (
      <>
        <mark className={CHANGED}>{words}</mark>
        {text.slice(words.length)}
      </>
    );
  };
  const bullets = side !== null && side.lines.length > 1;
  return (
    <div className="flex min-w-0 flex-col gap-2 px-4 py-3">
      <span data-private className="text-label text-muted">
        {application.company}
      </span>
      {side === null ? (
        <p className="text-sm text-muted">Not on this resume.</p>
      ) : (
        <div data-private className="flex flex-col gap-2 text-sm break-words">
          {(side.title || side.place) && (
            <p className="text-muted">
              {mark(side.title, other !== null && other.title !== side.title)}
              {side.title && side.place && " · "}
              {mark(side.place, other !== null && other.place !== side.place)}
            </p>
          )}
          {side.lines.length > 0 && (
            <ul className={cn("flex flex-col gap-1", bullets && "list-disc pl-4")}>
              {side.lines.map((line, index) => (
                <li key={index}>
                  {line.map((segment, position) => (
                    <span key={position}>{mark(segment.text, segment.changed)}</span>
                  ))}
                </li>
              ))}
            </ul>
          )}
          {side.skills.length > 0 && (
            <p className="text-meta text-muted">
              Skills:{" "}
              {side.skills.map((skill, index) => (
                <span key={skill.name}>
                  {index > 0 && " · "}
                  {mark(skill.name, skill.changed)}
                </span>
              ))}
            </p>
          )}
          {!side.title && !side.place && side.lines.length === 0 && side.skills.length === 0 && <p className="text-muted">No text of its own.</p>}
        </div>
      )}
    </div>
  );
}
