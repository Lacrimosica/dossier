"use client";

import { useId, useRef, useState } from "react";

import { useTrackSave } from "@/components/save-tracker";
import { toast } from "@/components/toast";
import { Button } from "@/components/ui/button";
import { RemovableChip, ToggleChip } from "@/components/ui/chip";
import { Input } from "@/components/ui/input";
import type { ActionResult } from "@/lib/action";
import { mentionedSkills } from "@/lib/mentioned-skills";
import { sameName, type SkillGroupItem, type SkillItem } from "@/lib/profile";

import { skillGroupOf, skillGroupTitle } from "./skills-card";
import type { UpdateProfile } from "./skills-section";

/** A role or project, as far as its skill links go. */
type Linked = { id: string; skillIds: string[]; bullets: string };

/** Enough to see what the search found: the rest of a long list is a few more letters away. */
const MAX_MATCHES = 12;

/**
 * "Skills you used here" (PRO-6): what's attached, a search over the profile's
 * skills that adds a new one too, and the ones the bullets name. Every skill
 * as a toggle stopped working at around seventy of them, on every role, so
 * links got missed and the match read those skills as unused
 * (.scratch/skill-groups). "Browse all" keeps them a click away, by group.
 * Roles and projects (PRO-13) both have one.
 */
export function SkillsUsed({
  entry,
  noun,
  skills,
  groups,
  update,
  setLinks,
  attach,
  attachNew,
}: {
  entry: Linked;
  /** "role" or "project", for the labels. */
  noun: string;
  skills: SkillItem[];
  groups: SkillGroupItem[];
  update: UpdateProfile;
  /** Changes the entry's links in the profile's state. */
  setLinks: (change: (skillIds: string[]) => string[]) => void;
  /** Saves one link, or removes it. */
  attach: (skillId: string, attached: boolean) => Promise<ActionResult<null>>;
  /** Adds a skill by name, if it's new, and attaches it. */
  attachNew: (name: string) => Promise<ActionResult<{ skill: SkillItem; added: boolean }>>;
}) {
  const track = useTrackSave();
  const labelId = useId();
  const [draft, setDraft] = useState("");
  const [browsing, setBrowsing] = useState(false);
  const matchesRef = useRef<HTMLDivElement>(null);

  const isAttached = (skill: SkillItem) => entry.skillIds.includes(skill.id);
  const attached = skills.filter(isAttached);
  const mentioned = mentionedSkills(entry.bullets, skills).filter((skill) => !isAttached(skill));

  const query = draft.trim();
  const exact = query ? skills.find((skill) => sameName(skill.name, query)) : undefined;
  const lowered = query.toLocaleLowerCase();
  const matches = query ? skills.filter((skill) => !isAttached(skill) && skill.name.toLocaleLowerCase().includes(lowered)) : [];

  async function toggle(skillId: string) {
    const on = !entry.skillIds.includes(skillId);
    const before = entry.skillIds;
    setLinks(() => (on ? [...before, skillId] : before.filter((linked) => linked !== skillId)));
    const result = await track(attach(skillId, on));
    if (!result.ok) {
      setLinks(() => before);
      toast(result.error);
    }
  }

  async function addNew() {
    setDraft("");
    const result = await track(attachNew(query));
    if (!result.ok) {
      setDraft(query);
      return toast(result.error);
    }
    const { skill } = result.data;
    update((current) => ({
      ...current,
      skills: current.skills.some((item) => item.id === skill.id) ? current.skills : [...current.skills, skill],
    }));
    setLinks((skillIds) => (skillIds.includes(skill.id) ? skillIds : [...skillIds, skill.id]));
  }

  function pick(skillId: string) {
    setDraft("");
    void toggle(skillId);
  }

  function submit() {
    if (!query) return;
    if (exact) {
      setDraft("");
      if (!isAttached(exact)) void toggle(exact.id);
    } else if (matches.length > 0) {
      // "Kube" is a search, not a new skill, and "Go" shouldn't quietly attach
      // "Google Workspace": Enter goes to the matches, and a second Enter picks one.
      matchesRef.current?.querySelector("button")?.focus();
    } else {
      void addNew();
    }
  }

  const toggles = (items: SkillItem[]) =>
    items.map((skill) => (
      <ToggleChip key={skill.id} check selected={isAttached(skill)} onClick={() => void toggle(skill.id)}>
        <span data-private>{skill.name}</span>
      </ToggleChip>
    ));

  const browseBlocks = [
    ...groups.map((group) => ({ key: group.id, title: skillGroupTitle(group), items: skills.filter((skill) => skillGroupOf(groups, skill) === group.id) })),
    { key: "ungrouped", title: groups.length > 0 ? "Not in a group" : "", items: skills.filter((skill) => skillGroupOf(groups, skill) === null) },
  ].filter((block) => block.items.length > 0);

  return (
    <div role="group" aria-labelledby={labelId} className="flex flex-col gap-2.5 pt-1">
      <div className="flex items-baseline justify-between gap-3">
        <span id={labelId} className="text-label text-muted">
          Skills you used here
        </span>
        <span className="text-xs text-muted">
          {skills.length > 0
            ? `${attached.length} of ${skills.length} attached`
            : "Add skills in Skills & languages, or type one below"}
        </span>
      </div>

      {attached.length > 0 && (
        <ul className="flex flex-wrap gap-1.5" aria-label={`Skills attached to this ${noun}`}>
          {attached.map((skill) => (
            <li key={skill.id}>
              <RemovableChip removeLabel={`Remove ${skill.name} from this ${noun}`} onRemove={() => void toggle(skill.id)}>
                {skill.name}
              </RemovableChip>
            </li>
          ))}
        </ul>
      )}

      {mentioned.length > 0 && (
        <div role="group" aria-label={`Mentioned in this ${noun}'s text`} className="flex flex-col gap-1.5">
          <span className="text-xs text-muted">Mentioned in what you did here. Click to attach:</span>
          <div className="flex flex-wrap gap-1.5">{toggles(mentioned)}</div>
        </div>
      )}

      <Input
        aria-label={`Find or add a skill for this ${noun}`}
        placeholder="Search your skills, or type a new one and press Enter"
        inputClassName="py-[9px] text-control"
        value={draft}
        onChange={(event) => setDraft(event.target.value)}
        onKeyDown={(event) => {
          if (event.key !== "Enter") return;
          event.preventDefault();
          submit();
        }}
      />

      {query && !exact && matches.length > 0 && (
        <div className="flex flex-col gap-1.5">
          <div ref={matchesRef} role="group" aria-label="Matching skills" className="flex flex-wrap gap-1.5">
            {matches.slice(0, MAX_MATCHES).map((skill) => (
              <ToggleChip key={skill.id} selected={false} onClick={() => pick(skill.id)}>
                <span data-private>{skill.name}</span>
              </ToggleChip>
            ))}
          </div>
          <div>
            <Button variant="secondary" size="sm" onClick={() => void addNew()}>
              Add “<span data-private>{query}</span>” as a new skill
            </Button>
          </div>
        </div>
      )}

      {skills.length > 0 && (
        <div className="flex flex-col gap-2">
          <button
            type="button"
            aria-expanded={browsing}
            onClick={() => setBrowsing((open) => !open)}
            className="flex items-baseline gap-1.5 self-start rounded-control text-xs text-muted hover:text-ink"
          >
            <span aria-hidden="true">{browsing ? "▾" : "▸"}</span>
            Browse all {skills.length} skills
          </button>
          {browsing &&
            browseBlocks.map((block) => (
              <div key={block.key} role="group" aria-label={block.title || "All skills"} className="flex flex-col gap-1.5">
                {block.title && (
                  <span data-private className="text-xs font-medium text-muted">
                    {block.title}
                  </span>
                )}
                <div className="flex flex-wrap gap-1.5">{toggles(block.items)}</div>
              </div>
            ))}
        </div>
      )}

      <p className="text-label text-muted">
        The AI uses these links to show where you actually applied a skill when it tailors a resume.
      </p>
    </div>
  );
}
