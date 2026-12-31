"use client";

import { useId, useRef, useState, type ReactNode } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/cn";
import { MAX_FOOTER_VERSIONS, type FooterVersion } from "@/lib/settings";

export const footerName = (version: FooterVersion) => version.name || "Untitled footer";

/**
 * The resume footer's versions as a list: pick the one to print, and rename
 * or delete any of them in place, without switching to it first. The one in
 * use opens to show its settings (`children`).
 */
export function FooterVersions({
  versions,
  inUse,
  onUse,
  onRename,
  onDelete,
  onAdd,
  children,
}: {
  versions: FooterVersion[];
  /** The id of the version that prints. */
  inUse: string;
  onUse: (id: string) => void;
  onRename: (id: string, name: string) => void;
  onDelete: (id: string) => void;
  /** Adds a version and returns its id, so its name can be typed right away. */
  onAdd: () => string;
  children: ReactNode;
}) {
  const group = useId();
  const [renaming, setRenaming] = useState<string | null>(null);
  const fieldset = useRef<HTMLFieldSetElement>(null);

  // The control that had the focus goes away on rename and delete, so hand the focus on.
  const focusSoon = (selector: string) =>
    requestAnimationFrame(() => fieldset.current?.querySelector<HTMLElement>(selector)?.focus());

  return (
    <fieldset ref={fieldset} className="flex min-w-0 flex-col gap-3">
      <legend className="mb-1 text-sm font-medium">Footer versions</legend>
      <p className="text-meta text-muted">Keep one for each kind of job ad. The selected one is printed on your resumes.</p>
      <ul className="divide-y divide-line-field rounded-control border border-line-field">
        {versions.map((version) => {
          const selected = version.id === inUse;
          const name = footerName(version);
          return (
            <li key={version.id} className="px-4 py-3">
              <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                {renaming === version.id ? (
                  <NameField
                    name={version.name}
                    onDone={(next, refocus) => {
                      setRenaming(null);
                      if (next && next !== version.name) onRename(version.id, next);
                      if (refocus) focusSoon(`[data-rename="${version.id}"]`);
                    }}
                  />
                ) : (
                  <>
                    <label className="flex min-w-40 flex-1 cursor-pointer items-center gap-3 py-1">
                      <input
                        type="radio"
                        name={group}
                        className="size-4 shrink-0 accent-primary"
                        aria-label={name}
                        checked={selected}
                        onChange={() => onUse(version.id)}
                      />
                      <span className="flex min-w-0 flex-col">
                        <span className={cn("text-sm wrap-anywhere", selected && "font-semibold")}>{name}</span>
                        {!selected && version.text.trim() && <span className="line-clamp-1 text-meta text-muted">{version.text}</span>}
                      </span>
                    </label>
                    <Button variant="text" size="sm" data-rename={version.id} aria-label={`Rename “${name}”`} onClick={() => setRenaming(version.id)}>
                      Rename
                    </Button>
                    {versions.length > 1 && (
                      <Button
                        variant="danger-text"
                        size="sm"
                        aria-label={`Delete “${name}”`}
                        onClick={() => {
                          onDelete(version.id);
                          focusSoon("input[type=radio]:checked");
                        }}
                      >
                        Delete
                      </Button>
                    )}
                  </>
                )}
              </div>
              {selected && <div className="flex flex-col gap-5 pt-4 pb-2">{children}</div>}
            </li>
          );
        })}
      </ul>
      <Button
        variant="secondary"
        className="self-start"
        disabled={versions.length >= MAX_FOOTER_VERSIONS}
        onClick={() => setRenaming(onAdd())}
      >
        Add version
      </Button>
    </fieldset>
  );
}

/** Saves on Enter or when left, and Escape keeps the old name. A blank name also keeps it. */
function NameField({ name, onDone }: { name: string; onDone: (next: string | null, refocus: boolean) => void }) {
  const [draft, setDraft] = useState(name);
  // Closing the field can blur it too, which must not save a cancelled name.
  const done = useRef(false);
  const finish = (next: string | null, refocus: boolean) => {
    if (done.current) return;
    done.current = true;
    onDone(next, refocus);
  };
  return (
    <Input
      autoFocus
      aria-label="Footer name"
      className="min-w-0 flex-1"
      value={draft}
      maxLength={60}
      onFocus={(event) => event.target.select()}
      onChange={(event) => setDraft(event.target.value)}
      onBlur={() => finish(draft.trim(), false)}
      onKeyDown={(event) => {
        if (event.nativeEvent.isComposing) return;
        if (event.key === "Enter") finish(draft.trim(), true);
        if (event.key === "Escape") finish(null, true);
      }}
    />
  );
}
