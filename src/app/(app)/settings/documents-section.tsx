"use client";

import { useLayoutEffect, useRef, useState } from "react";

import { useTrackSave } from "@/components/save-tracker";
import { toast, toastResult } from "@/components/toast";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { Toggle } from "@/components/ui/toggle";
import { DocumentKind, type DateFormat, type PaperSize, type Tone } from "@/generated/prisma/enums";
import { DOCUMENT_LANGUAGES } from "@/lib/document-language";
import { FILE_NAME_TOKENS, resolveFileName } from "@/lib/file-name";
import {
  DATE_FORMATS,
  PAGE_LIMITS,
  MAX_FOOTER_VERSIONS,
  PRIVACY_CONSENTS,
  ROLE_LOCATIONS,
  type FooterVersion,
  type PageLimit,
  type PrivacyConsent,
  type RoleLocations,
} from "@/lib/settings";
import { PAPER_SIZES } from "@/lib/themes";
import { TONES } from "@/lib/tones";
import { useAutosave } from "@/hooks/use-autosave";

import { addDocumentLanguage, updateSettings } from "./actions";
import { footerName, FooterVersions } from "./footer-versions";
import { SettingsSectionIntro } from "./settings-screen";
import { SignatureField } from "./signature-field";

export type DocumentSettings = {
  paper: PaperSize;
  dateFormat: DateFormat;
  defaultTone: Tone;
  docLanguage: string | null;
  /** The base resume's language; null is English. */
  resumeLanguage: string | null;
  customLanguages: string[];
  fileNamePattern: string;
  includeRefs: boolean;
  pageLimit: PageLimit;
  roleLocations: RoleLocations;
  /** "Resume footer": when it prints. */
  privacyConsent: PrivacyConsent;
  /** Its versions, never none, and the one in use. */
  footers: FooterVersion[];
  footerId: string;
};

const POSTING_LANGUAGE = "__posting";
const OTHER_LANGUAGE = "__other";

/**
 * Settings → Documents (E10-3, SET-6 to SET-9): the defaults for every new
 * application. Choices save at once, the file name once typing pauses.
 */
export function DocumentsSection({
  initial,
  preview,
  signature: initialSignature,
  city,
}: {
  initial: DocumentSettings;
  /** For the file name's preview: the user's name and the latest application, or sample values. */
  preview: { name: string; company: string; role: string };
  /** The signature for resume footers, or null without one. */
  signature: string | null;
  /** The profile's city, which a footer's place defaults to. */
  city: string;
}) {
  const track = useTrackSave();
  const [settings, setSettings] = useState(initial);
  const [addingLanguage, setAddingLanguage] = useState(false);
  const [newLanguage, setNewLanguage] = useState("");
  const pattern = useRef<HTMLInputElement>(null);
  const [signature, setSignature] = useState(initialSignature);

  const change = (next: Partial<DocumentSettings>) => {
    const previous = settings;
    setSettings({ ...settings, ...next });
    void track(updateSettings(next)).then((result) => {
      if (!toastResult(result).ok) setSettings(previous);
    });
  };

  const { flush } = useAutosave(settings.fileNamePattern, (fileNamePattern) =>
    track(updateSettings({ fileNamePattern })),
  );

  // Typing in a footer saves the whole list once it pauses; adding, deleting and switching save at once.
  const { flush: flushFooters } = useAutosave(settings.footers, (footers) => track(updateSettings({ footers })));
  const footer = settings.footers.find((version) => version.id === settings.footerId) ?? settings.footers[0];

  const editFooter = (changes: Partial<FooterVersion>) =>
    setSettings((current) => ({
      ...current,
      footers: current.footers.map((version) => (version.id === footer.id ? { ...version, ...changes } : version)),
    }));

  // A new version starts as a copy of the one in use, since it's usually that wording with a change or two.
  const addFooter = () => {
    const copy = { ...footer, id: crypto.randomUUID().slice(0, 8), name: `${footer.name || "Footer"} (copy)`.slice(0, 60) };
    change({ footers: [...settings.footers, copy], footerId: copy.id });
    return copy.id;
  };

  const renameFooter = (id: string, name: string) =>
    change({ footers: settings.footers.map((version) => (version.id === id ? { ...version, name } : version)) });

  // Undo runs seconds later, so it restores into the settings as they are by then.
  const latest = useRef(settings);
  useLayoutEffect(() => {
    latest.current = settings;
  });

  const deleteFooter = (id: string) => {
    const index = settings.footers.findIndex((version) => version.id === id);
    const deleted = settings.footers[index];
    const rest = settings.footers.filter((version) => version.id !== id);
    const wasInUse = id === footer.id;
    const next = wasInUse ? rest[Math.min(index, rest.length - 1)] : footer;
    change({ footers: rest, footerId: next.id });

    const undo = () => {
      const { footers } = latest.current;
      if (footers.length >= MAX_FOOTER_VERSIONS) return toast(`Keep up to ${MAX_FOOTER_VERSIONS} footers. Delete one first.`);
      const restored = { footers: footers.toSpliced(index, 0, deleted), ...(wasInUse && { footerId: id }) };
      setSettings((current) => ({ ...current, ...restored }));
      void track(updateSettings(restored)).then(toastResult);
    };
    toast(`Deleted “${footerName(deleted)}”.${wasInUse ? ` “${footerName(next)}” is now in use.` : ""}`, {
      action: { label: "Undo", onClick: undo },
    });
  };

  const insertToken = (token: string) => {
    const input = pattern.current;
    const value = settings.fileNamePattern;
    const start = input?.selectionStart ?? value.length;
    const end = input?.selectionEnd ?? value.length;
    setSettings({ ...settings, fileNamePattern: value.slice(0, start) + token + value.slice(end) });
    requestAnimationFrame(() => {
      input?.focus();
      input?.setSelectionRange(start + token.length, start + token.length);
    });
  };

  const addLanguage = async () => {
    const result = toastResult(await track(addDocumentLanguage({ name: newLanguage })));
    if (!result.ok) return;
    const { language, added } = result.data;
    setSettings((current) => ({
      ...current,
      docLanguage: language,
      customLanguages: added ? [...current.customLanguages, language] : current.customLanguages,
    }));
    setAddingLanguage(false);
    setNewLanguage("");
    if (added) toast(`Added ${language}. Output quality depends on how well your model knows it.`);
  };

  const languages = [...DOCUMENT_LANGUAGES.map((language) => language.name), ...settings.customLanguages];
  const previewName = resolveFileName(settings.fileNamePattern, { ...preview, doc: DocumentKind.RESUME, date: new Date() });

  return (
    <>
      <SettingsSectionIntro title="Documents">Defaults for every new application. You can still change them per job.</SettingsSectionIntro>
      <Card padding="none" className="grid gap-x-[18px] gap-y-5 px-7 py-[26px] sm:grid-cols-2">
        <Select label="Paper size" value={settings.paper} onChange={(event) => change({ paper: event.target.value as PaperSize })}>
          {Object.entries(PAPER_SIZES).map(([value, size]) => (
            <option key={value} value={value}>
              {size.label}
            </option>
          ))}
        </Select>
        <Select label="Date format" value={settings.dateFormat} onChange={(event) => change({ dateFormat: event.target.value as DateFormat })}>
          {DATE_FORMATS.map((format) => (
            <option key={format.value} value={format.value}>
              {format.label}
            </option>
          ))}
        </Select>
        <Select label="Cover letter tone" value={settings.defaultTone} onChange={(event) => change({ defaultTone: event.target.value as Tone })}>
          {Object.entries(TONES).map(([value, tone]) => (
            <option key={value} value={value}>
              {tone.label}
            </option>
          ))}
        </Select>
        <div className="flex flex-col gap-2">
          <Select
            label="Write documents in"
            value={addingLanguage ? OTHER_LANGUAGE : (settings.docLanguage ?? POSTING_LANGUAGE)}
            onChange={(event) => {
              const value = event.target.value;
              if (value === OTHER_LANGUAGE) return setAddingLanguage(true);
              setAddingLanguage(false);
              change({ docLanguage: value === POSTING_LANGUAGE ? null : value });
            }}
          >
            <option value={POSTING_LANGUAGE}>The posting&apos;s language</option>
            {languages.map((language) => (
              <option key={language} value={language}>
                {language}
              </option>
            ))}
            <option value={OTHER_LANGUAGE}>Other language…</option>
          </Select>
          {addingLanguage && (
            <div className="flex gap-1.5">
              <Input
                aria-label="Other language"
                placeholder="e.g. Persian"
                // Picked on request, so the box takes focus.
                autoFocus
                className="min-w-0 flex-1"
                inputClassName="py-[9px]"
                value={newLanguage}
                onChange={(event) => setNewLanguage(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter") {
                    event.preventDefault();
                    void addLanguage();
                  } else if (event.key === "Escape") setAddingLanguage(false);
                }}
              />
              <Button variant="secondary" size="sm" onClick={() => void addLanguage()}>
                Add
              </Button>
            </div>
          )}
        </div>
        <Select
          label="Base resume language"
          hint="For its headings and dates. Tailored documents use their application's language."
          value={settings.resumeLanguage ?? "English"}
          onChange={(event) => change({ resumeLanguage: event.target.value === "English" ? null : event.target.value })}
        >
          {DOCUMENT_LANGUAGES.map(({ name }) => (
            <option key={name} value={name}>
              {name}
            </option>
          ))}
        </Select>
        <Select
          label="Resume length"
          hint="A tailored resume that runs longer is trimmed, oldest roles first, and I'll tell you what was cut."
          value={settings.pageLimit}
          onChange={(event) => change({ pageLimit: event.target.value as PageLimit })}
        >
          {PAGE_LIMITS.map((limit) => (
            <option key={limit.value} value={limit.value}>
              {limit.label}
            </option>
          ))}
        </Select>
        <Select
          label="Locations on resumes"
          hint="The city or country of each role and degree, next to the company or school. “When the posting asks” shows them on your base resume, and on a tailored one when the job cares where you've worked or studied. You can still switch them on or off for each resume."
          value={settings.roleLocations}
          onChange={(event) => change({ roleLocations: event.target.value as RoleLocations })}
        >
          {ROLE_LOCATIONS.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </Select>

        <div className="flex flex-col gap-2.5 sm:col-span-2">
          <Input
            ref={pattern}
            label="PDF file name"
            inputClassName="font-mono text-[13.5px]"
            spellCheck={false}
            value={settings.fileNamePattern}
            onChange={(event) => setSettings({ ...settings, fileNamePattern: event.target.value })}
            onBlur={flush}
          />
          <span id="file-name-tokens" className="text-label text-muted">
            Click to insert
          </span>
          <div role="group" aria-labelledby="file-name-tokens" className="flex flex-wrap gap-1.5">
            {FILE_NAME_TOKENS.map(({ token, description }) => (
              <button
                key={token}
                type="button"
                title={description}
                onClick={() => insertToken(token)}
                className="flex items-baseline gap-2 rounded-control border border-line-field bg-input px-2.5 py-1.5 hover:border-line-strong"
              >
                <span className="font-mono text-label text-ink">{token}</span>{" "}
                <span className="text-xs text-muted">{description}</span>
              </button>
            ))}
          </div>
          <p className="flex flex-wrap items-baseline gap-2 text-meta text-muted">
            <span>Preview</span>
            <output className="font-mono text-label [overflow-wrap:anywhere] text-ink">{previewName}</output>
          </p>
        </div>
      </Card>

      <Card padding="none" className="flex flex-col px-7 pt-1.5 pb-2.5">
        <Toggle
          className="py-4"
          label="Include references"
          description="Add your references to resumes when a posting asks for them. Otherwise they're left out."
          checked={settings.includeRefs}
          onCheckedChange={(includeRefs) => change({ includeRefs })}
        />
      </Card>

      <Card padding="none" className="flex flex-col gap-5 px-7 py-[26px]">
        <Select
          label="Resume footer"
          hint="Small print at the end of resumes, such as the privacy consent many Italian employers expect, with the place, date and your signature if you like. The law no longer requires it, but some job ads still ask for it."
          value={settings.privacyConsent}
          onChange={(event) => change({ privacyConsent: event.target.value as PrivacyConsent })}
        >
          {PRIVACY_CONSENTS.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </Select>
        {settings.privacyConsent !== "never" && (
          <div onBlur={flushFooters}>
            <FooterVersions
              versions={settings.footers}
              inUse={footer.id}
              onUse={(footerId) => {
                flushFooters();
                change({ footerId });
              }}
              onRename={renameFooter}
              onDelete={deleteFooter}
              onAdd={addFooter}
            >
              <Textarea
                label="Wording"
                hint="If a job ad asks for a particular wording, paste it here. Line breaks are kept."
                rows={3}
                maxLength={1000}
                value={footer.text}
                onChange={(event) => editFooter({ text: event.target.value })}
              />
              <Toggle
                label="Place and date"
                description="Adds a line such as “Torino, 13 November 2026” under the wording: the day the application is sent, in the resume's language."
                checked={footer.placeDate}
                onCheckedChange={(placeDate) => editFooter({ placeDate })}
              />
              {footer.placeDate && (
                <Input
                  label="Place"
                  hint={city ? `Leave it blank to use ${city}, from your profile.` : "Leave it blank to use the city in your profile."}
                  placeholder={city}
                  maxLength={100}
                  value={footer.place}
                  onChange={(event) => editFooter({ place: event.target.value })}
                />
              )}
              <Toggle
                label="Signature"
                description="Signs the footer, above the place and date."
                checked={footer.signature}
                onCheckedChange={(on) => editFooter({ signature: on })}
              />
              {footer.signature && <SignatureField signature={signature} onChange={setSignature} />}
            </FooterVersions>
          </div>
        )}
      </Card>
    </>
  );
}
