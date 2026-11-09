"use client";

import { RadioGroup } from "radix-ui";
import { useId, useState, type ReactNode } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { MarkerStyle, PhotoPosition, ThemeFont } from "@/generated/prisma/enums";
import { cn } from "@/lib/cn";
import {
  ACCENTS,
  ALIGNMENTS,
  COURSE_COLUMNS,
  DATE_FORMATS,
  DATE_STYLES,
  DENSITIES,
  EDUCATION_COLUMNS,
  HEADER_STYLES,
  HEADING_STYLES,
  LAYOUTS,
  MARKER_SCOPES,
  MARKER_STYLES,
  PERIOD_DISPLAYS,
  PHOTO_BACKGROUNDS,
  PHOTO_POSITIONS,
  PHOTO_SHAPES,
  SIDEBAR_STYLES,
  THEME_FONTS,
  accentName,
  hasSidebar,
  readableOnWhite,
  type ThemeData,
} from "@/lib/themes";

import {
  AlignSketch,
  ColumnsSketch,
  DateStyleSketch,
  DensitySketch,
  HeaderStyleSketch,
  HeadingSketch,
  LayoutSketch,
  MarkerScopeSketch,
  MarkerSketch,
  PeriodSketch,
  PhotoBackgroundSketch,
  PhotoPositionSketch,
  PhotoShapeSketch,
  SidebarSketch,
} from "./theme-sketches";

/** A theme being customised: a custom theme's id, or null for a new one. */
export type ThemeDraft = Omit<ThemeData, "id" | "builtIn"> & { id: string | null };

/** Where the builder starts: a copy named "My theme" of a built-in, or the custom theme itself. */
export function draftFrom({ builtIn, id, ...theme }: ThemeData): ThemeDraft {
  return builtIn ? { ...theme, id: null, name: "My theme" } : { ...theme, id };
}

const options = <T extends string>(labels: Record<T, { label: string }>) =>
  (Object.keys(labels) as T[]).map((value) => ({ value, label: labels[value].label }));

const FONT_OPTIONS = Object.values(ThemeFont).map((font) => ({
  value: font,
  label: THEME_FONTS[font].label,
  font: THEME_FONTS[font].family,
}));

type ThemeBuilderProps = {
  draft: ThemeDraft;
  onChange: (draft: ThemeDraft) => void;
  onSave: () => void;
  onCancel: () => void;
  saving: boolean;
  /** Whether the profile photo has its background removed, which every background but "As taken" needs. */
  hasCutout?: boolean;
};

/** The Customize tab (RES-3): every change shows in the preview as you make it. */
export function ThemeBuilder({ draft, onChange, onSave, onCancel, saving, hasCutout = false }: ThemeBuilderProps) {
  const set = <K extends keyof ThemeDraft>(key: K) => (value: ThemeDraft[K]) => onChange({ ...draft, [key]: value });
  // Minimal's grey and custom colours aren't swatches; keep them on offer while they're the draft's colour.
  const accents = ACCENTS.some((accent) => accent.value === draft.accent)
    ? ACCENTS
    : [{ value: draft.accent, name: accentName(draft.accent) }, ...ACCENTS];
  const split = hasSidebar(draft.layout);
  const { accent, photoShape, markerStyle } = draft;

  return (
    <form
      className="flex flex-col gap-[22px]"
      onSubmit={(event) => {
        event.preventDefault();
        onSave();
      }}
    >
      <Input
        label="Theme name"
        value={draft.name}
        maxLength={60}
        placeholder="My theme"
        onChange={(event) => set("name")(event.target.value)}
      />
      <Choices label="Heading font" value={draft.headFont} options={FONT_OPTIONS} onChange={set("headFont")} />
      <Choices label="Body font" value={draft.bodyFont} options={FONT_OPTIONS} onChange={set("bodyFont")} />
      <Group
        label="Accent"
        hint={readableOnWhite(draft.accent) ? undefined : "This color is light, so text in it is hard to read. A darker one works better."}
      >
        {(labelId) => (
          <>
            <RadioGroup.Root
              aria-labelledby={labelId}
              orientation="horizontal"
              value={draft.accent}
              onValueChange={set("accent")}
              className="flex flex-wrap gap-1.5"
            >
              {accents.map((accent) => (
                <RadioGroup.Item
                  key={accent.value}
                  value={accent.value}
                  aria-label={accent.name}
                  title={accent.name}
                  className="size-7 rounded-full data-[state=checked]:shadow-[0_0_0_2px_var(--color-paper),0_0_0_4px_var(--color-ink)]"
                  style={{ background: accent.value }}
                />
              ))}
            </RadioGroup.Root>
            <CustomColor value={draft.accent} onChange={set("accent")} />
          </>
        )}
      </Group>
      <Tiles label="Layout" value={draft.layout} options={options(LAYOUTS)} onChange={set("layout")} sketch={(value) => <LayoutSketch value={value} accent={accent} />} />
      {split && (
        <Tiles
          label="Sidebar"
          value={draft.sidebarStyle}
          options={options(SIDEBAR_STYLES)}
          onChange={set("sidebarStyle")}
          sketch={(value) => <SidebarSketch value={value} accent={accent} />}
        />
      )}
      <Tiles
        label="Header"
        value={split ? "LEFT" : draft.align}
        options={options(ALIGNMENTS)}
        onChange={set("align")}
        sketch={(value) => <AlignSketch value={value} accent={accent} />}
        disabled={split}
        hint={split ? "Sidebar layouts always align the header left." : undefined}
      />
      <Tiles
        label="Header style"
        value={draft.headerStyle}
        options={options(HEADER_STYLES)}
        onChange={set("headerStyle")}
        sketch={(value) => <HeaderStyleSketch value={value} accent={accent} />}
      />
      <Tiles
        label="Photo"
        value={draft.photoShape}
        options={options(PHOTO_SHAPES)}
        onChange={set("photoShape")}
        sketch={(value) => <PhotoShapeSketch value={value} />}
        hint="Your photo from Profile → Basics, while it's shown on resumes."
      />
      <Tiles
        label="Photo position"
        // Only sidebar layouts have a sidebar to put it in; the others show it at the end of the header.
        value={!split && draft.photoPosition === PhotoPosition.SIDEBAR ? PhotoPosition.HEADER_END : draft.photoPosition}
        options={options(PHOTO_POSITIONS).filter((option) => split || option.value !== PhotoPosition.SIDEBAR)}
        onChange={set("photoPosition")}
        sketch={(value) => <PhotoPositionSketch value={value} accent={accent} photoShape={photoShape} />}
      />
      <Tiles
        label="Photo background"
        value={draft.photoBackground}
        options={options(PHOTO_BACKGROUNDS)}
        onChange={set("photoBackground")}
        sketch={(value) => <PhotoBackgroundSketch value={value} accent={accent} photoShape={photoShape} />}
        hint={
          hasCutout
            ? "White or a tint go behind your photo without its background."
            : "White and a tint need your photo without its background: Profile → Basics → Remove background. Until then, resumes show it as taken."
        }
      />
      <Tiles
        label="Section titles"
        value={draft.headingStyle}
        options={options(HEADING_STYLES)}
        onChange={set("headingStyle")}
        sketch={(value) => <HeadingSketch value={value} accent={accent} />}
      />
      <Tiles
        label="Dates"
        value={draft.dateStyle}
        options={options(DATE_STYLES)}
        onChange={set("dateStyle")}
        sketch={(value) => <DateStyleSketch value={value} accent={accent} />}
      />
      <Choices label="Date format" value={draft.dateFormat} options={options(DATE_FORMATS)} onChange={set("dateFormat")} />
      <Tiles
        label="Period"
        value={draft.periodDisplay}
        options={options(PERIOD_DISPLAYS)}
        onChange={set("periodDisplay")}
        sketch={(value) => <PeriodSketch value={value} accent={accent} />}
        hint="For roles: their dates, how long each lasted (“2 yrs 3 mths”), or both."
      />
      <Tiles
        label="Education"
        value={draft.educationColumns}
        options={options(EDUCATION_COLUMNS)}
        onChange={set("educationColumns")}
        sketch={(value) => <ColumnsSketch value={value} accent={accent} />}
        hint="Degrees, one under another or side by side."
      />
      <Tiles
        label="Courses"
        value={draft.courseColumns}
        options={options(COURSE_COLUMNS)}
        onChange={set("courseColumns")}
        sketch={(value) => <ColumnsSketch value={value} accent={accent} />}
        hint="Courses & certificates, one under another or side by side."
      />
      <Tiles
        label="Block markers"
        value={draft.markerStyle}
        options={options(MARKER_STYLES)}
        onChange={set("markerStyle")}
        sketch={(value) => <MarkerSketch value={value} accent={accent} />}
        hint="Shows where a block of content starts and ends, across pages too."
      />
      {draft.markerStyle !== MarkerStyle.NONE && (
        <Tiles
          label="Mark"
          value={draft.markerScope}
          options={options(MARKER_SCOPES)}
          onChange={set("markerScope")}
          sketch={(value) => <MarkerScopeSketch value={value} accent={accent} markerStyle={markerStyle} />}
        />
      )}
      <Tiles
        label="Spacing"
        value={draft.density}
        options={options(DENSITIES)}
        onChange={set("density")}
        sketch={(value) => <DensitySketch value={value} accent={accent} />}
      />
      <div className="flex gap-2 pt-1.5">
        <Button type="submit" className="flex-1" disabled={saving}>
          {saving ? "Saving…" : "Save theme"}
        </Button>
        <Button type="button" variant="secondary" onClick={onCancel}>
          Cancel
        </Button>
      </div>
    </form>
  );
}

const HEX = /^#[0-9a-f]{6}$/i;

/**
 * Any accent: the system colour picker, and the colour as hex to type or
 * paste ("1f6f5c" works too). Typing takes effect once it's a whole colour;
 * the rest of the time the field shows the draft's.
 */
function CustomColor({ value, onChange }: { value: string; onChange: (accent: string) => void }) {
  const [typing, setTyping] = useState<string | null>(null);
  return (
    <div className="flex items-center gap-2">
      <input
        type="color"
        aria-label="Custom color"
        title="Custom color"
        value={value}
        onChange={(event) => onChange(event.target.value.toLowerCase())}
        className="size-[34px] flex-none cursor-pointer rounded-control border border-line-field bg-card p-[3px] hover:border-line-strong"
      />
      <Input
        aria-label="Hex color"
        value={typing ?? value}
        maxLength={7}
        spellCheck={false}
        autoComplete="off"
        onFocus={() => setTyping(value)}
        onBlur={() => setTyping(null)}
        onChange={(event) => {
          const text = event.target.value.trim();
          setTyping(text);
          const hex = text.startsWith("#") ? text : `#${text}`;
          if (HEX.test(hex)) onChange(hex.toLowerCase());
        }}
        className="w-[112px]"
        inputClassName="py-[7px] font-mono text-control"
      />
    </div>
  );
}

function Group({ label, hint, children }: { label: string; hint?: string; children: (labelId: string) => ReactNode }) {
  const labelId = useId();
  return (
    <div className="flex flex-col gap-[9px]">
      <span id={labelId} className="text-label text-muted">
        {label}
      </span>
      {children(labelId)}
      {hint && <p className="text-label text-muted">{hint}</p>}
    </div>
  );
}

/** One choice out of a few, shown as chips; a radio group underneath. */
function Choices<T extends string>({
  label,
  value,
  options,
  onChange,
  disabled,
  hint,
}: {
  label: string;
  value: T;
  options: { value: T; label: string; font?: string }[];
  onChange: (value: T) => void;
  disabled?: boolean;
  hint?: string;
}) {
  return (
    <Group label={label} hint={hint}>
      {(labelId) => (
        <RadioGroup.Root
          aria-labelledby={labelId}
          orientation="horizontal"
          value={value}
          onValueChange={(next) => onChange(next as T)}
          disabled={disabled}
          className="flex flex-wrap gap-1.5"
        >
          {options.map((option) => (
            <RadioGroup.Item
              key={option.value}
              value={option.value}
              className={cn(
                "rounded-control border border-line-field bg-card px-3 py-[7px] text-control text-ink hover:border-line-strong",
                "data-[state=checked]:border-primary data-[state=checked]:bg-primary data-[state=checked]:text-on-primary",
                "disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:border-line-field",
              )}
              style={option.font ? { fontFamily: option.font } : undefined}
            >
              {option.label}
            </RadioGroup.Item>
          ))}
        </RadioGroup.Root>
      )}
    </Group>
  );
}

/**
 * One choice out of a few, each shown as a small drawing of what it does
 * (theme-sketches.tsx) with its name underneath, so a setting reads at a
 * glance rather than by its wording. A radio group underneath, named by the
 * words alone; the drawings are decoration.
 */
function Tiles<T extends string>({
  label,
  value,
  options,
  onChange,
  disabled,
  hint,
  sketch,
}: {
  label: string;
  value: T;
  options: { value: T; label: string }[];
  onChange: (value: T) => void;
  disabled?: boolean;
  hint?: string;
  sketch: (value: T) => ReactNode;
}) {
  return (
    <Group label={label} hint={hint}>
      {(labelId) => (
        <RadioGroup.Root
          aria-labelledby={labelId}
          orientation="horizontal"
          value={value}
          onValueChange={(next) => onChange(next as T)}
          disabled={disabled}
          // Four options sit two by two, bigger; the rest three to a row.
          className={cn("grid gap-x-2.5 gap-y-3", options.length === 4 ? "grid-cols-2" : "grid-cols-3")}
        >
          {options.map((option) => (
            <RadioGroup.Item
              key={option.value}
              value={option.value}
              className={cn(
                "group/tile flex flex-col gap-1.5 rounded-control text-left text-xs leading-snug text-muted hover:text-ink",
                "data-[state=checked]:font-medium data-[state=checked]:text-ink",
                "disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:text-muted",
              )}
            >
              <span
                aria-hidden
                className={cn(
                  "block overflow-hidden rounded-control ring-1 ring-line-field group-hover/tile:ring-line-strong",
                  "group-data-[state=checked]/tile:ring-2 group-data-[state=checked]/tile:ring-primary",
                  "group-disabled/tile:group-hover/tile:ring-line-field",
                )}
              >
                {sketch(option.value)}
              </span>
              {option.label}
            </RadioGroup.Item>
          ))}
        </RadioGroup.Root>
      )}
    </Group>
  );
}
