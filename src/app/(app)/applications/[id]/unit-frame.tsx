"use client";

import { Popover } from "radix-ui";
import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode, type RefObject } from "react";

import { Button } from "@/components/ui/button";
import type { Unit } from "@/lib/application-data";
import { cn } from "@/lib/cn";
import { isBulletUnit } from "@/lib/unit-text";

import styles from "./unit-frame.module.css";

export type UnitFrameProps = {
  id: string;
  /** The class the document gives this unit, e.g. an entry's spacing. */
  className?: string;
  /** A role's or degree's title line, which stays while the text is edited. */
  head?: ReactNode;
  children: ReactNode;
  unit: Unit;
  /** A role's or project's skills on this resume, edited with its bullets; null for any other unit. */
  skills?: string[] | null;
  editing: boolean;
  /** Saving an edit; the editor stays until it's done. */
  saving: boolean;
  /** The AI is rewriting it (E8-4). */
  busy: boolean;
  flashing: boolean;
  /** Picked with Ask AI: the chat's next message is about it, so it stays highlighted until sent or dropped. */
  asked?: boolean;
  onEdit: () => void;
  onCancel: () => void;
  /** `skills` only when they were changed. */
  onSave: (text: string, skills?: string[]) => void;
  onRegenerate?: () => void;
  onAskAi?: () => void;
  /** Takes it off a tailored resume (#217). */
  onLeaveOut?: () => void;
  /** Saves what the unit has to the profile: a role's points, new skills, the summary… (.scratch/profile-backprop). */
  onSaveToProfile?: () => void;
};

const toolButton =
  "rounded-[6px] px-[9px] py-[5px] text-on-inverse hover:bg-white/14 focus-visible:outline-on-inverse focus-visible:-outline-offset-2";

/**
 * One unit of a tailored document in the preview (APP-5, APP-6). Hovering it
 * or giving it keyboard focus highlights it and shows its toolbar: Edit,
 * Regenerate, Ask AI and, on a resume, Leave out, and To profile when the
 * unit has something the profile doesn't. Edit swaps in a text box.
 */
export function UnitFrame({
  id,
  className,
  head,
  children,
  unit,
  skills = null,
  editing,
  saving,
  busy,
  flashing,
  asked = false,
  onEdit,
  onCancel,
  onSave,
  onRegenerate,
  onAskAi,
  onLeaveOut,
  onSaveToProfile,
}: UnitFrameProps) {
  const frame = useRef<HTMLDivElement>(null);
  const wasEditing = useRef(editing);

  // Leaving the editor puts focus back on the unit, not the top of the page.
  useLayoutEffect(() => {
    if (wasEditing.current && !editing && (!document.activeElement || document.activeElement === document.body)) {
      frame.current?.focus();
    }
    wasEditing.current = editing;
  }, [editing]);

  const flagged = !editing && unit.unverified && unit.unverified.length > 0;

  return (
    <div
      ref={frame}
      className={cn(className, styles.frame, flashing && styles.flash, busy && styles.busy, editing && styles.editing, asked && styles.asked)}
      data-unit={id}
      role="group"
      aria-label={unit.label}
      aria-busy={busy || undefined}
      tabIndex={editing ? -1 : 0}
    >
      <div className={styles.content}>
        {head}
        {!editing && children}
      </div>
      {editing && <UnitEditor unit={unit} skills={skills} saving={saving} onCancel={onCancel} onSave={onSave} />}
      {flagged && <CheckThis facts={unit.unverified!} onEdit={onEdit} />}
      {busy ? (
        <OnTop
          as="span"
          frame={frame}
          always
          className={cn(styles.status, "rounded-[6px] border border-line-popover bg-card px-2 py-1 font-sans text-[11.5px] leading-[1.2] text-muted")}
        >
          Rewriting…
        </OnTop>
      ) : (
        !editing && (
          <OnTop
            frame={frame}
            className={cn(
              styles.toolbar,
              "gap-0.5 rounded-control bg-inverse p-[3px] font-sans text-xs leading-[1.2] font-medium whitespace-nowrap shadow-toolbar",
            )}
          >
            <button type="button" className={toolButton} onClick={onEdit}>
              Edit
            </button>
            {onRegenerate && (
              <button type="button" className={toolButton} onClick={onRegenerate}>
                Regenerate
              </button>
            )}
            {onAskAi && (
              <button type="button" className={toolButton} onClick={onAskAi}>
                Ask AI
              </button>
            )}
            {onLeaveOut && (
              <button type="button" className={toolButton} onClick={onLeaveOut}>
                Leave out
              </button>
            )}
            {onSaveToProfile && (
              <button type="button" className={toolButton} aria-label={isBulletUnit(unit.id) ? `Save points from the ${unit.label} to your profile` : `Save the ${unit.label} to your profile`} onClick={onSaveToProfile}>
                To profile
              </button>
            )}
          </OnTop>
        )
      )}
    </div>
  );
}

/**
 * An employer's roles under its one heading, in the preview: hovering the
 * heading, or the space between roles, highlights them all and offers Ask
 * AI, so the chat can take them on together.
 */
export function GroupFrame({
  label,
  className,
  asked,
  onAskAi,
  children,
}: {
  label: string;
  className?: string;
  asked: boolean;
  onAskAi?: () => void;
  children: ReactNode;
}) {
  const frame = useRef<HTMLDivElement>(null);
  return (
    <div ref={frame} className={cn(className, styles.frame, asked && styles.asked)} role="group" aria-label={label} tabIndex={0}>
      <div className={styles.content}>{children}</div>
      {onAskAi && (
        <OnTop
          frame={frame}
          className={cn(
            styles.toolbar,
            "gap-0.5 rounded-control bg-inverse p-[3px] font-sans text-xs leading-[1.2] font-medium whitespace-nowrap shadow-toolbar",
          )}
        >
          <button type="button" className={toolButton} onClick={onAskAi}>
            Ask AI about all roles
          </button>
        </OnTop>
      )}
    </div>
  );
}

/** Room kept between a toolbar and the edge of the visible preview, in pixels. */
const EDGE = 6;

/** The nearest ancestor that scrolls, whose box is the part of the preview on screen. */
function scrollerOf(element: HTMLElement): HTMLElement | null {
  for (let parent = element.parentElement; parent; parent = parent.parentElement) {
    if (/auto|scroll/.test(getComputedStyle(parent).overflowY)) return parent;
  }
  return null;
}

/**
 * Puts a unit's toolbar (or its "Rewriting…" note) where it can always be
 * seen and reached: above the unit, below it when there's no room above, and
 * kept inside the visible part of the preview.
 */
function place(frame: HTMLElement, layer: HTMLElement) {
  const box = frame.getBoundingClientRect();
  const scroller = scrollerOf(frame)?.getBoundingClientRect();
  const top = Math.max(scroller?.top ?? 0, 0) + EDGE;
  const bottom = Math.min(scroller?.bottom ?? innerHeight, innerHeight) - EDGE;
  const left = Math.max(scroller?.left ?? 0, 0) + EDGE;
  const right = Math.min(scroller?.right ?? innerWidth, innerWidth) - EDGE;
  const { offsetWidth: width, offsetHeight: height } = layer;

  // Out of sight, e.g. scrolled away while it's being rewritten: it hides
  // rather than sticking to the edge of the preview.
  layer.style.visibility = box.bottom < top || box.top > bottom ? "hidden" : "";

  // A couple of pixels over the highlight, so the pointer can move onto it
  // without leaving the unit.
  const above = box.top - height - 2;
  const below = box.bottom + 2;
  let y = above;
  if (above < top) y = box.top >= top && below + height <= bottom ? below : top;
  y = Math.min(Math.max(y, top), bottom - height);

  const rtl = getComputedStyle(frame).direction === "rtl";
  let x = rtl ? box.left + 4 : box.right - width - 4;
  x = Math.max(Math.min(x, right - width), left);

  layer.style.top = `${y}px`;
  layer.style.left = `${x}px`;
}

/**
 * A unit's toolbar, shown in the browser's top layer (a manual popover). In
 * the page it would sit in the paged preview's columns, where a unit at the
 * top of a sheet had its toolbar cut across the page break, painted over by
 * the next page or clipped by the canvas, out of reach. It stays the frame's
 * child in the DOM, so pointer events on it still reach the frame, Tab goes from
 * the unit to Edit (E11-3). It's open, and so shown, while the unit is
 * pointed at or has keyboard focus, and kept in place as the preview scrolls.
 */
function OnTop({
  frame,
  always = false,
  as: Tag = "div",
  className,
  children,
}: {
  frame: RefObject<HTMLDivElement | null>;
  /** Shown for as long as it's there, e.g. "Rewriting…". */
  always?: boolean;
  as?: "div" | "span";
  className: string;
  children: ReactNode;
}) {
  const layer = useRef<HTMLElement>(null);

  useEffect(() => {
    const host = frame.current;
    const element = layer.current;
    // Browsers without popovers, and jsdom, keep it in the page as before.
    if (!host || !element || typeof element.showPopover !== "function") return;
    element.popover = "manual";

    const isOpen = () => element.matches(":popover-open");
    const reposition = () => isOpen() && place(host, element);
    const resizes = new ResizeObserver(reposition);
    const open = () => {
      if (isOpen()) return;
      element.showPopover();
      place(host, element);
      addEventListener("scroll", reposition, { capture: true, passive: true });
      addEventListener("resize", reposition);
      resizes.observe(host);
    };
    const close = () => {
      if (always || !isOpen()) return;
      element.hidePopover();
      removeEventListener("scroll", reposition, { capture: true });
      removeEventListener("resize", reposition);
      resizes.disconnect();
    };
    // Shown while the pointer is on this unit and not on one inside it (an
    // employer's roles in its frame), or while it has keyboard focus, as the
    // :hover and :focus-visible rules in unit-frame.module.css do in the
    // page. Those can't do it here: in the top layer, pointing at the toolbar
    // doesn't count as hovering the unit, so it went away on the way to it.
    const frameClass = `.${CSS.escape(styles.frame)}`;
    const mine = (node: EventTarget | null) => node instanceof Element && node.closest(frameClass) === host;
    let pointedAt = false;
    const update = () => {
      const focused = document.activeElement;
      const keyboard = focused && mine(focused) && focused.matches(":focus-visible");
      if (pointedAt || keyboard) open();
      else close();
    };
    const pointerMoved = (event: PointerEvent) => {
      pointedAt = mine(event.target);
      update();
    };
    const pointerLeft = () => {
      pointedAt = false;
      update();
    };
    // After focus has settled. Focus leaving the unit closes it even under
    // the pointer, e.g. into a dialog opened from the toolbar, which it would
    // otherwise sit on top of until the pointer moved.
    const focusMoved = (event: FocusEvent) => {
      if (event.type === "focusout" && !host.contains(event.relatedTarget as Node | null)) pointedAt = false;
      requestAnimationFrame(update);
    };

    if (always) open();
    host.addEventListener("pointermove", pointerMoved);
    host.addEventListener("pointerleave", pointerLeft);
    host.addEventListener("focusin", focusMoved);
    host.addEventListener("focusout", focusMoved);
    return () => {
      host.removeEventListener("pointermove", pointerMoved);
      host.removeEventListener("pointerleave", pointerLeft);
      host.removeEventListener("focusin", focusMoved);
      host.removeEventListener("focusout", focusMoved);
      removeEventListener("scroll", reposition, { capture: true });
      removeEventListener("resize", reposition);
      resizes.disconnect();
      if (isOpen()) element.hidePopover();
      element.removeAttribute("popover");
    };
  }, [frame, always]);

  return (
    <Tag ref={layer as never} className={className}>
      {children}
    </Tag>
  );
}

/** The text box that replaces a unit while it's edited: a role's bullets one per line, and its skills below. */
function UnitEditor({
  unit,
  skills,
  saving,
  onCancel,
  onSave,
}: {
  unit: Unit;
  skills: string[] | null;
  saving: boolean;
  onCancel: () => void;
  onSave: (text: string, skills?: string[]) => void;
}) {
  const [value, setValue] = useState(unit.text);
  const startingSkills = skills?.join(", ") ?? "";
  const [skillsValue, setSkillsValue] = useState(startingSkills);
  const save = () => onSave(value, skills && skillsValue !== startingSkills ? skillsValue.split(",") : undefined);
  const keys = (event: KeyboardEvent) => {
    if (event.key === "Escape") {
      event.preventDefault();
      onCancel();
    } else if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) {
      event.preventDefault();
      save();
    }
  };
  // Grows with the text where the browser can (field-sizing); elsewhere, about a row per 70 characters.
  const rows = Math.max(3, value.split("\n").reduce((total, line) => total + Math.max(1, Math.ceil(line.length / 70)), 1));
  return (
    <div className={cn(styles.editor, "mt-1 flex flex-col gap-2 font-sans")} dir="auto">
      <textarea
        aria-label={`Edit ${unit.label}`}
        aria-describedby={isBulletUnit(unit.id) ? `${unit.id}-hint` : undefined}
        // Opened on request, so the text box takes focus.
        autoFocus
        value={value}
        rows={rows}
        disabled={saving}
        onChange={(event) => setValue(event.target.value)}
        onKeyDown={keys}
        className="max-h-[calc(60vh/var(--preview-scale,1))] w-full resize-y rounded-control border border-primary bg-input px-3 py-2.5 text-control leading-[1.55] text-ink [field-sizing:content] focus-visible:outline-offset-0 disabled:opacity-60"
      />
      {skills && (
        <label className="flex flex-col gap-1 text-xs text-muted">
          Skills, separated by commas
          <input
            value={skillsValue}
            disabled={saving}
            onChange={(event) => setSkillsValue(event.target.value)}
            onKeyDown={keys}
            className="w-full rounded-control border border-line-input bg-input px-3 py-2 text-control text-ink focus-visible:border-primary focus-visible:outline-offset-0 disabled:opacity-60"
          />
        </label>
      )}
      <div className="flex items-center justify-end gap-1.5">
        {isBulletUnit(unit.id) && (
          <span id={`${unit.id}-hint`} className="mr-auto text-xs text-muted">
            One bullet per line
          </span>
        )}
        <Button variant="secondary" size="sm" className="min-h-[calc(var(--px)*30)] bg-input" onClick={onCancel} disabled={saving}>
          Cancel
        </Button>
        <Button size="sm" className="min-h-[calc(var(--px)*30)]" onClick={save} disabled={saving}>
          {saving ? "Saving…" : "Save"}
        </Button>
      </div>
    </div>
  );
}

/** The fact guard's hint (E6-6): details the profile and the posting don't back. */
function CheckThis({ facts, onEdit }: { facts: string[]; onEdit: () => void }) {
  const quoted = facts.map((fact) => `“${fact}”`).join(", ");
  return (
    <Popover.Root>
      <Popover.Trigger
        aria-label={`Check this: ${quoted}`}
        title="Check this"
        className={cn(
          styles.check,
          "grid size-4 place-items-center rounded-full border border-warning-line bg-warning-surface font-sans text-[11px] leading-none font-bold text-warning",
        )}
      >
        !
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content
          side="bottom"
          align="start"
          sideOffset={6}
          collisionPadding={16}
          className="z-30 flex max-w-[280px] flex-col gap-1 rounded-card border border-line-popover bg-card px-3.5 py-3 text-meta shadow-menu"
        >
          <p className="font-medium">Check this</p>
          <p className="text-muted">
            I couldn&apos;t find {quoted} in your profile or the posting. If {facts.length === 1 ? "it isn't" : "they aren't"}{" "}
            right, edit this part before you send it.
          </p>
          <Button variant="secondary" size="sm" className="mt-1 self-start bg-input" onClick={onEdit}>
            Edit this part
          </Button>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
