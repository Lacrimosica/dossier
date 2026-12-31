"use client";

import { useMemo, useState, type KeyboardEvent } from "react";

import { useTrackSave } from "@/components/save-tracker";
import { toast } from "@/components/toast";
import { Button } from "@/components/ui/button";
import { RemovableChip, ToggleChip } from "@/components/ui/chip";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { useAutosave } from "@/hooks/use-autosave";
import { sameName, type ProfileData, type SkillGroupItem, type SkillItem, type SkillTrackItem } from "@/lib/profile";

import {
  addSkill,
  createSkillGroup,
  createSkillTrack,
  removeSkill,
  removeSkillGroup,
  removeSkillTrack,
  renameSkillGroup,
  renameSkillTrack,
  reorderSkillGroups,
  restoreSkillGroup,
  setSkillGroupTrack,
  setSkillsGroup,
} from "./actions";
import { ChipCard } from "./chip-card";
import { MoveButton } from "./entry-card";
import type { UpdateProfile } from "./skills-section";

export const skillGroupTitle = (group: Pick<SkillGroupItem, "name">) => group.name.trim() || "Untitled group";
const trackTitle = (track: SkillTrackItem) => track.name.trim() || "Untitled field";

/** The skill's group, or null when it has none or its group is gone (removed in another tab). */
export const skillGroupOf = (groups: SkillGroupItem[], skill: SkillItem) =>
  groups.some((group) => group.id === skill.groupId) ? skill.groupId : null;

/** The value of "Add to" and "Move to" for no group; a group's value is its id. */
const NO_GROUP = "";

/**
 * Skills (PRO-3), in groups the person names, each in at most one field
 * (.scratch/skill-groups). Organize is a mode of its own, so the everyday view
 * stays a plain list: there, skills are ticked and moved together, because
 * sorting seventy of them one at a time is the chore this exists to end.
 */
export function SkillsCard({ profile, update }: { profile: ProfileData; update: UpdateProfile }) {
  const track = useTrackSave();
  const { skills, skillGroups: groups, skillTracks: tracks } = profile;
  const [draft, setDraft] = useState("");
  const [addTo, setAddTo] = useState(NO_GROUP);
  const [organizing, setOrganizing] = useState(false);
  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set());
  const [filter, setFilter] = useState<string | null>(null);
  const [collapsed, setCollapsed] = useState<ReadonlySet<string>>(new Set());
  const [busy, setBusy] = useState(false);
  const [createdGroupId, setCreatedGroupId] = useState<string | null>(null);
  const [createdTrackId, setCreatedTrackId] = useState<string | null>(null);

  // A field or group removed since it was chosen is as good as none.
  const activeFilter = tracks.some((item) => item.id === filter) ? filter : null;
  const target = groups.some((group) => group.id === addTo) ? addTo : NO_GROUP;

  const roleCount = (skillId: string) => profile.experience.filter((entry) => entry.skillIds.includes(skillId)).length;
  const inGroup = (groupId: string | null) => skills.filter((skill) => skillGroupOf(groups, skill) === groupId);

  async function add() {
    const name = draft.trim();
    if (!name) return;
    const existing = skills.find((skill) => sameName(skill.name, name));
    if (existing) {
      setDraft("");
      toast(`“${existing.name}” is already in your skills.`);
      return;
    }
    setDraft("");
    const result = await track(addSkill({ name, groupId: target || null }));
    if (!result.ok) {
      setDraft(name);
      toast(result.error);
      return;
    }
    const { skill } = result.data;
    update((current) =>
      current.skills.some((entry) => entry.id === skill.id) ? current : { ...current, skills: [...current.skills, skill] },
    );
  }

  async function remove(id: string) {
    const before = profile;
    // Removing a skill detaches it from every role too (PRO-3).
    update((current) => ({
      ...current,
      skills: current.skills.filter((skill) => skill.id !== id),
      experience: current.experience.map((entry) => ({
        ...entry,
        skillIds: entry.skillIds.filter((skillId) => skillId !== id),
      })),
    }));
    const result = await track(removeSkill({ id }));
    if (!result.ok) {
      update(() => before);
      toast(result.error);
    }
  }

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key !== "Enter") return;
    event.preventDefault();
    void add();
  };

  const toggle = (id: string) =>
    setSelected((current) => {
      const next = new Set(current);
      if (!next.delete(id)) next.add(id);
      return next;
    });

  async function moveSelected(groupId: string | null) {
    const ids = [...selected];
    const previous = new Map(skills.map((skill) => [skill.id, skill.groupId]));
    update((current) => ({ ...current, skills: current.skills.map((skill) => (selected.has(skill.id) ? { ...skill, groupId } : skill)) }));
    setSelected(new Set());
    const result = await track(setSkillsGroup({ ids, groupId }));
    if (!result.ok) {
      update((current) => ({ ...current, skills: current.skills.map((skill) => (ids.includes(skill.id) ? { ...skill, groupId: previous.get(skill.id) ?? null } : skill)) }));
      setSelected(new Set(ids));
      return toast(result.error);
    }
    const count = ids.length === 1 ? "1 skill" : `${ids.length} skills`;
    const group = groups.find(({ id }) => id === groupId);
    toast(group ? `Moved ${count} to “${skillGroupTitle(group)}”.` : `${count} no longer in a group.`);
  }

  async function addGroup() {
    setBusy(true);
    const result = await track(createSkillGroup({ name: "" }));
    setBusy(false);
    if (!result.ok) return toast(result.error);
    update((current) => ({ ...current, skillGroups: [...current.skillGroups, result.data] }));
    setCreatedGroupId(result.data.id);
    setOrganizing(true);
  }

  async function moveGroup(from: number, to: number) {
    if (to < 0 || to >= groups.length) return;
    const before = groups;
    const next = groups.toSpliced(from, 1).toSpliced(to, 0, groups[from]);
    update((current) => ({ ...current, skillGroups: next }));
    const result = await track(reorderSkillGroups({ ids: next.map((group) => group.id) }));
    if (!result.ok) {
      update((current) => ({ ...current, skillGroups: before }));
      toast(result.error);
    }
  }

  /** Sets these skills' group in the list. */
  const regroup = (ids: ReadonlySet<string>, groupId: string | null) => (skill: SkillItem) => (ids.has(skill.id) ? { ...skill, groupId } : skill);

  async function removeGroup(group: SkillGroupItem) {
    const index = groups.findIndex(({ id }) => id === group.id);
    const members = new Set(inGroup(group.id).map((skill) => skill.id));
    update((current) => ({
      ...current,
      skillGroups: current.skillGroups.filter(({ id }) => id !== group.id),
      skills: current.skills.map(regroup(members, null)),
    }));
    const result = await track(removeSkillGroup({ id: group.id }));
    if (!result.ok) {
      update((current) => ({
        ...current,
        skillGroups: current.skillGroups.toSpliced(index, 0, group),
        skills: current.skills.map(regroup(members, group.id)),
      }));
      return toast(result.error);
    }
    toast(`Removed the group “${skillGroupTitle(group)}”. Its skills are still in your profile.`, {
      action: {
        label: "Undo",
        onClick: async () => {
          const restored = await track(restoreSkillGroup({ id: group.id, name: group.name, trackId: group.trackId, skillIds: result.data, index }));
          if (!restored.ok) return toast(restored.error);
          update((current) => ({
            ...current,
            skillGroups: current.skillGroups.toSpliced(Math.min(index, current.skillGroups.length), 0, restored.data.group),
            skills: current.skills.map(regroup(new Set(restored.data.skillIds), group.id)),
          }));
          toast(`Put back the group “${skillGroupTitle(group)}”.`);
        },
      },
    });
  }

  async function changeGroupTrack(group: SkillGroupItem, trackId: string | null) {
    const setTrack = (value: string | null) => (current: ProfileData) => ({
      ...current,
      skillGroups: current.skillGroups.map((item) => (item.id === group.id ? { ...item, trackId: value } : item)),
    });
    update(setTrack(trackId));
    const result = await track(setSkillGroupTrack({ id: group.id, trackId }));
    if (!result.ok) {
      update(setTrack(group.trackId));
      toast(result.error);
    }
  }

  async function addTrack() {
    setBusy(true);
    const result = await track(createSkillTrack({ name: "" }));
    setBusy(false);
    if (!result.ok) return toast(result.error);
    update((current) => ({ ...current, skillTracks: [...current.skillTracks, result.data] }));
    setCreatedTrackId(result.data.id);
  }

  async function removeTrack(item: SkillTrackItem) {
    const before = profile;
    update((current) => ({
      ...current,
      skillTracks: current.skillTracks.filter(({ id }) => id !== item.id),
      skillGroups: current.skillGroups.map((group) => (group.trackId === item.id ? { ...group, trackId: null } : group)),
    }));
    const result = await track(removeSkillTrack({ id: item.id }));
    if (!result.ok) {
      update(() => before);
      return toast(result.error);
    }
    toast(`Removed the field “${trackTitle(item)}”. Its groups are still here.`);
  }

  function finishOrganizing() {
    setOrganizing(false);
    setSelected(new Set());
    setCreatedGroupId(null);
    setCreatedTrackId(null);
  }

  const chips = (items: SkillItem[], label: string) =>
    items.length > 0 && (
      <ul className="flex flex-wrap gap-2" aria-label={label}>
        {items.map((skill) => {
          const roles = roleCount(skill.id);
          return (
            <li key={skill.id}>
              <RemovableChip
                meta={roles > 0 ? `${roles} ${roles === 1 ? "role" : "roles"}` : undefined}
                removeLabel={`Remove ${skill.name}`}
                onRemove={() => void remove(skill.id)}
              >
                {skill.name}
              </RemovableChip>
            </li>
          );
        })}
      </ul>
    );

  const tickable = (items: SkillItem[], label: string) =>
    items.length > 0 ? (
      <div role="group" aria-label={label} className="flex flex-wrap gap-1.5">
        {items.map((skill) => (
          <ToggleChip key={skill.id} check selected={selected.has(skill.id)} onClick={() => toggle(skill.id)}>
            <span data-private>{skill.name}</span>
          </ToggleChip>
        ))}
      </div>
    ) : (
      <p className="text-meta text-muted">No skills here yet. Tick some above or below, then move them here.</p>
    );

  /** A block of the everyday view: its name and count, opening and closing what's under it. */
  const block = (key: string, title: string, items: SkillItem[], label: string) => {
    const open = !collapsed.has(key);
    return (
      <section key={key} aria-label={label} className="flex flex-col gap-2">
        <button
          type="button"
          aria-expanded={open}
          onClick={() =>
            setCollapsed((current) => {
              const next = new Set(current);
              if (!next.delete(key)) next.add(key);
              return next;
            })
          }
          className="flex items-baseline gap-2 self-start rounded-control text-left text-sm font-medium hover:text-primary-text"
        >
          <span aria-hidden="true" className="text-xs text-muted">
            {open ? "▾" : "▸"}
          </span>
          <span data-private>{title}</span>
          <span className="font-normal text-meta text-muted">{items.length}</span>
        </button>
        {open && chips(items, `Skills in ${title}`)}
      </section>
    );
  };

  const ungrouped = inGroup(null);
  const visibleGroups = groups.filter((group) => activeFilter === null || group.trackId === activeFilter);

  return (
    <ChipCard title="Skills" count={skills.length}>
      {!organizing && tracks.length > 0 && (
        <div role="group" aria-label="Show skills in field" className="flex flex-wrap gap-1.5">
          <ToggleChip selected={activeFilter === null} onClick={() => setFilter(null)}>
            All
          </ToggleChip>
          {tracks.map((item) => (
            <ToggleChip key={item.id} selected={activeFilter === item.id} onClick={() => setFilter(item.id)}>
              <span data-private>{trackTitle(item)}</span>
            </ToggleChip>
          ))}
        </div>
      )}

      {organizing ? (
        <>
          <div className="sticky top-0 z-10 flex flex-wrap items-center gap-3 rounded-control border border-line bg-card px-3 py-2">
            <span className="text-meta text-muted" aria-live="polite">
              {selected.size === 0 ? "Tick skills to move them together." : `${selected.size} selected`}
            </span>
            <Select
              aria-label="Move selected skills to"
              selectClassName="w-auto text-sm"
              disabled={selected.size === 0}
              value="choose"
              onChange={(event) => {
                if (event.target.value !== "choose") void moveSelected(event.target.value || null);
              }}
            >
              <option value="choose" disabled>
                Move to…
              </option>
              {groups.map((group) => (
                <option key={group.id} value={group.id}>
                  {skillGroupTitle(group)}
                </option>
              ))}
              <option value={NO_GROUP}>Not in a group</option>
            </Select>
          </div>

          {groups.map((group, index) => (
            <SkillGroupEditor
              key={group.id}
              group={group}
              tracks={tracks}
              first={index === 0}
              last={index === groups.length - 1}
              autoFocus={createdGroupId === group.id}
              onRename={(name) =>
                update((current) => ({
                  ...current,
                  skillGroups: current.skillGroups.map((item) => (item.id === group.id ? { ...item, name } : item)),
                }))
              }
              onTrackChange={(trackId) => void changeGroupTrack(group, trackId)}
              onMoveUp={() => void moveGroup(index, index - 1)}
              onMoveDown={() => void moveGroup(index, index + 1)}
              onRemove={() => void removeGroup(group)}
            >
              {tickable(inGroup(group.id), `Skills in ${skillGroupTitle(group)}`)}
            </SkillGroupEditor>
          ))}

          {ungrouped.length > 0 && (
            <section aria-label="Skills not in a group" className="flex flex-col gap-2 rounded-card border border-line p-3">
              <h4 className="text-sm font-medium">Not in a group</h4>
              {tickable(ungrouped, "Skills not in a group")}
            </section>
          )}

          <section aria-label="Fields" className="flex flex-col gap-2 border-t border-line pt-4">
            <h4 className="text-sm font-medium">Fields</h4>
            <p className="text-meta text-muted">
              Give a group a field, like Tech or Hospitality, to show one kind of work at a time. Fields never appear on a resume.
            </p>
            {tracks.map((item) => (
              <SkillTrackRow
                key={item.id}
                item={item}
                autoFocus={createdTrackId === item.id}
                onRename={(name) =>
                  update((current) => ({
                    ...current,
                    skillTracks: current.skillTracks.map((other) => (other.id === item.id ? { ...other, name } : other)),
                  }))
                }
                onRemove={() => void removeTrack(item)}
              />
            ))}
            <div>
              <Button variant="secondary" size="sm" onClick={() => void addTrack()} disabled={busy}>
                Add a field
              </Button>
            </div>
          </section>
        </>
      ) : groups.length === 0 ? (
        chips(skills, "Your skills")
      ) : (
        <>
          {visibleGroups.map((group) => block(group.id, skillGroupTitle(group), inGroup(group.id), `Group: ${skillGroupTitle(group)}`))}
          {/* Ungrouped skills have no field, so a filter hides them. */}
          {activeFilter === null && ungrouped.length > 0 && block("ungrouped", "Not in a group", ungrouped, "Not in a group")}
          {visibleGroups.length === 0 && activeFilter !== null && (
            <p className="text-meta text-muted">No groups in this field yet. Choose Organize to give a group this field.</p>
          )}
        </>
      )}

      {!organizing && (
        <div className="flex flex-wrap gap-2">
          <Input
            className="min-w-0 flex-[1_1_180px]"
            aria-label="Add a skill"
            placeholder="e.g. Accessibility"
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            onKeyDown={onKeyDown}
            enterKeyHint="done"
          />
          {groups.length > 0 && (
            <Select
              className="flex-[0_1_220px]"
              aria-label="Add the skill to"
              selectClassName="text-sm"
              value={target}
              onChange={(event) => setAddTo(event.target.value)}
            >
              <option value={NO_GROUP}>Not in a group</option>
              {groups.map((group) => (
                <option key={group.id} value={group.id}>
                  {skillGroupTitle(group)}
                </option>
              ))}
            </Select>
          )}
        </div>
      )}

      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        {(organizing || groups.length === 0) && (
          <Button variant="secondary" size="sm" onClick={() => void addGroup()} disabled={busy}>
            Add a group
          </Button>
        )}
        {organizing ? (
          <Button variant="secondary" size="sm" onClick={finishOrganizing}>
            Done
          </Button>
        ) : groups.length === 0 ? (
          <span className="text-meta text-muted">A long list is easier to read and use in groups, like Backend or Customer service.</span>
        ) : (
          <Button variant="secondary" size="sm" onClick={() => setOrganizing(true)}>
            Organize
          </Button>
        )}
      </div>
    </ChipCard>
  );
}

/** Organize: a group's name (autosaved), field, place among the groups and Remove, above its skills. */
function SkillGroupEditor({
  group,
  tracks,
  first,
  last,
  autoFocus,
  onRename,
  onTrackChange,
  onMoveUp,
  onMoveDown,
  onRemove,
  children,
}: {
  group: SkillGroupItem;
  tracks: SkillTrackItem[];
  first: boolean;
  last: boolean;
  autoFocus: boolean;
  onRename: (name: string) => void;
  onTrackChange: (trackId: string | null) => void;
  onMoveUp: () => void;
  onMoveDown: () => void;
  onRemove: () => void;
  children: React.ReactNode;
}) {
  const track = useTrackSave();
  const { id, name } = group;
  const fields = useMemo(() => ({ id, name }), [id, name]);
  const { flush } = useAutosave(fields, (value) => track(renameSkillGroup(value)));
  const title = skillGroupTitle(group);
  return (
    <section aria-label={`Group: ${title}`} className="flex flex-col gap-3 rounded-card border border-line p-3">
      <div className="flex flex-wrap items-end gap-2">
        <Input
          className="min-w-0 flex-[1_1_180px]"
          label="Group name"
          placeholder="Backend"
          value={group.name}
          onChange={(event) => onRename(event.target.value)}
          onBlur={flush}
          autoFocus={autoFocus}
        />
        {tracks.length > 0 && (
          <Select
            className="flex-[0_1_180px]"
            label="Field"
            selectClassName="text-sm"
            value={tracks.some((item) => item.id === group.trackId) ? group.trackId! : ""}
            onChange={(event) => onTrackChange(event.target.value || null)}
          >
            <option value="">No field</option>
            {tracks.map((item) => (
              <option key={item.id} value={item.id}>
                {trackTitle(item)}
              </option>
            ))}
          </Select>
        )}
        <span className="flex flex-none items-center gap-0.5 pb-2.5">
          <MoveButton label={`Move the group “${title}” up`} disabled={first} onClick={onMoveUp}>
            ↑
          </MoveButton>
          <MoveButton label={`Move the group “${title}” down`} disabled={last} onClick={onMoveDown}>
            ↓
          </MoveButton>
        </span>
        <Button variant="danger-text" size="sm" className="mb-2" onClick={onRemove}>
          Remove group
        </Button>
      </div>
      {children}
    </section>
  );
}

/** Organize: a field's name (autosaved) and Remove. */
function SkillTrackRow({
  item,
  autoFocus,
  onRename,
  onRemove,
}: {
  item: SkillTrackItem;
  autoFocus: boolean;
  onRename: (name: string) => void;
  onRemove: () => void;
}) {
  const track = useTrackSave();
  const { id, name } = item;
  const fields = useMemo(() => ({ id, name }), [id, name]);
  const { flush } = useAutosave(fields, (value) => track(renameSkillTrack(value)));
  return (
    <div className="flex items-center gap-2">
      <Input
        className="min-w-0 flex-1"
        aria-label="Field name"
        placeholder="Tech"
        value={item.name}
        onChange={(event) => onRename(event.target.value)}
        onBlur={flush}
        autoFocus={autoFocus}
      />
      <Button variant="danger-text" size="sm" aria-label={`Remove the field “${trackTitle(item)}”`} onClick={onRemove}>
        Remove
      </Button>
    </div>
  );
}
