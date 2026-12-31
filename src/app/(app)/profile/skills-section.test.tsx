import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useEffect, useState } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { toast } from "@/components/toast";
import type { ProfileData } from "@/lib/profile";

import {
  addLanguage,
  addSkill,
  createSkillGroup,
  createSkillTrack,
  removeLanguage,
  removeSkill,
  removeSkillGroup,
  removeSkillTrack,
  renameSkillGroup,
  reorderSkillGroups,
  restoreSkillGroup,
  saveInterests,
  setLanguageLevel,
  setSkillGroupTrack,
  setSkillsGroup,
} from "./actions";
import { SkillsSection } from "./skills-section";

vi.mock("./actions", () => ({
  addSkill: vi.fn(),
  removeSkill: vi.fn(),
  addLanguage: vi.fn(),
  setLanguageLevel: vi.fn(),
  removeLanguage: vi.fn(),
  saveInterests: vi.fn(),
  createSkillGroup: vi.fn(),
  renameSkillGroup: vi.fn(async () => ({ ok: true, data: null })),
  removeSkillGroup: vi.fn(),
  restoreSkillGroup: vi.fn(),
  reorderSkillGroups: vi.fn(async () => ({ ok: true, data: null })),
  setSkillsGroup: vi.fn(async () => ({ ok: true, data: null })),
  createSkillTrack: vi.fn(),
  renameSkillTrack: vi.fn(async () => ({ ok: true, data: null })),
  removeSkillTrack: vi.fn(async () => ({ ok: true, data: null })),
  setSkillGroupTrack: vi.fn(async () => ({ ok: true, data: null })),
}));
vi.mock("@/components/toast", () => ({ toast: vi.fn() }));

const span = { startYear: null, startMonth: null, endYear: null, endMonth: null, current: false };
const profile = (): ProfileData => ({
  basics: {} as ProfileData["basics"],
  skills: [
    { id: "s1", name: "Figma", groupId: null },
    { id: "s2", name: "User research", groupId: null },
  ],
  languages: [{ id: "l1", code: "nl", name: "Dutch", level: "NATIVE" }],
  interests: ["Chess", "Cycling", "Sourdough baking"],
  experience: [
    { id: "e1", role: "A", company: "", location: "", descriptor: "", bullets: "", skillIds: ["s1", "s2"], groupId: null, careerBreak: false, ...span },
    { id: "e2", role: "B", company: "", location: "", descriptor: "", bullets: "", skillIds: ["s1"], groupId: null, careerBreak: false, ...span },
  ],
  skillGroups: [],
  skillTracks: [],
  experienceGroups: [],
  projects: [],
  education: [],
  courses: [],
  publications: [],
  references: [],
  facts: [],
  photo: null,
});

let latest: ProfileData;
function Harness({ start = profile() }: { start?: ProfileData }) {
  const [state, setState] = useState(start);
  useEffect(() => {
    latest = state;
  });
  return <SkillsSection profile={state} update={(change) => setState(change)} />;
}

describe("Skills", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(removeSkill).mockResolvedValue({ ok: true, data: null });
  });

  it("shows how many roles use each skill", () => {
    render(<Harness />);
    expect(screen.getByText("2 added")).toBeInTheDocument();
    const chips = within(screen.getByRole("list", { name: "Your skills" })).getAllByRole("listitem");
    expect(chips[0]).toHaveTextContent("Figma2 roles");
    expect(chips[1]).toHaveTextContent("User research1 role");
  });

  it("adds a skill with Enter", async () => {
    const user = userEvent.setup();
    vi.mocked(addSkill).mockResolvedValue({ ok: true, data: { added: true, skill: { id: "s3", name: "Accessibility", groupId: null } } });
    render(<Harness />);
    await user.type(screen.getByLabelText("Add a skill"), "Accessibility{Enter}");
    expect(addSkill).toHaveBeenCalledWith({ name: "Accessibility", groupId: null });
    expect(await screen.findByText("Accessibility")).toBeInTheDocument();
    expect(screen.getByLabelText("Add a skill")).toHaveValue("");
    // No roles use it yet, so no count.
    expect(within(screen.getByRole("list", { name: "Your skills" })).getAllByRole("listitem")[2]).not.toHaveTextContent(/role/);
  });

  it("ignores a skill that's already there, in any case", async () => {
    const user = userEvent.setup();
    render(<Harness />);
    await user.type(screen.getByLabelText("Add a skill"), "figma{Enter}");
    expect(addSkill).not.toHaveBeenCalled();
    expect(toast).toHaveBeenCalledWith("“Figma” is already in your skills.");
    expect(within(screen.getByRole("list", { name: "Your skills" })).getAllByRole("listitem")).toHaveLength(2);
  });

  it("removes a skill from the profile and from every role", async () => {
    const user = userEvent.setup();
    render(<Harness />);
    await user.click(screen.getByRole("button", { name: "Remove Figma" }));
    expect(removeSkill).toHaveBeenCalledWith({ id: "s1" });
    expect(screen.queryByText("Figma")).not.toBeInTheDocument();
    expect(latest.experience.map((entry) => entry.skillIds)).toEqual([["s2"], []]);
  });

  it("puts a failed removal back", async () => {
    const user = userEvent.setup();
    vi.mocked(removeSkill).mockResolvedValue({ ok: false, error: "Something went wrong on the server. Please try again." });
    render(<Harness />);
    await user.click(screen.getByRole("button", { name: "Remove Figma" }));
    await waitFor(() => expect(screen.getByText("Figma")).toBeInTheDocument());
    expect(toast).toHaveBeenCalledWith("Something went wrong on the server. Please try again.");
  });
});

describe("Languages", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(setLanguageLevel).mockResolvedValue({ ok: true, data: null });
    vi.mocked(removeLanguage).mockResolvedValue({ ok: true, data: null });
  });

  it("lists languages with their own level select", async () => {
    const user = userEvent.setup();
    render(<Harness />);
    expect(screen.getByText("1 added")).toBeInTheDocument();
    const level = screen.getByLabelText("Dutch level");
    expect(level).toHaveValue("NATIVE");
    await user.selectOptions(level, "Fluent (C2)");
    expect(setLanguageLevel).toHaveBeenCalledWith({ id: "l1", level: "C2" });
    expect(latest.languages[0].level).toBe("C2");
  });

  it("adds a language picked from the list, found in any language, at Intermediate (B1) by default", async () => {
    const user = userEvent.setup();
    vi.mocked(addLanguage).mockResolvedValue({ ok: true, data: { added: true, language: { id: "l2", code: "fr", name: "French", level: "B1" } } });
    render(<Harness />);
    expect(screen.getByLabelText("Level")).toHaveValue("B1");
    const field = screen.getByRole("combobox", { name: "Language" });
    await user.type(field, "Franç");
    expect(field).toHaveAttribute("aria-expanded", "true");
    expect(within(screen.getByRole("listbox", { name: "Languages" })).getAllByRole("option")[0]).toHaveTextContent("FrenchFrançais");
    // Enter picks the first match, Enter again adds it.
    await user.keyboard("{Enter}");
    expect(field).toHaveValue("French");
    await user.keyboard("{Enter}");
    expect(addLanguage).toHaveBeenCalledWith({ name: "French", code: "fr", level: "B1" });
    expect(await screen.findByLabelText("French level")).toHaveValue("B1");
  });

  it("adds a language the list doesn't know, as written", async () => {
    const user = userEvent.setup();
    vi.mocked(addLanguage).mockResolvedValue({ ok: true, data: { added: true, language: { id: "l2", code: null, name: "Sicilian sign language", level: "B1" } } });
    render(<Harness />);
    await user.type(screen.getByRole("combobox", { name: "Language" }), "Sicilian sign language");
    await user.click(screen.getByRole("option", { name: "Add “Sicilian sign language” as written" }));
    await user.click(screen.getByRole("button", { name: "Add" }));
    expect(addLanguage).toHaveBeenCalledWith({ name: "Sicilian sign language", code: null, level: "B1" });
  });

  it("updates the level instead of adding a language twice, under any of its names", async () => {
    const user = userEvent.setup();
    vi.mocked(addLanguage).mockResolvedValue({ ok: true, data: { added: false, language: { id: "l1", code: "nl", name: "Dutch", level: "C1" } } });
    render(<Harness />);
    await user.selectOptions(screen.getByLabelText("Level"), "Advanced (C1)");
    await user.type(screen.getByRole("combobox", { name: "Language" }), "Olandese");
    await user.click(screen.getByRole("button", { name: "Add" }));
    expect(addLanguage).toHaveBeenCalledWith({ name: "Dutch", code: "nl", level: "C1" });
    expect(toast).toHaveBeenCalledWith("Updated Dutch to Advanced (C1).");
    await waitFor(() => expect(latest.languages).toEqual([{ id: "l1", code: "nl", name: "Dutch", level: "C1" }]));
  });

  it("removes a language", async () => {
    const user = userEvent.setup();
    render(<Harness />);
    await user.click(screen.getByRole("button", { name: "Remove Dutch" }));
    expect(removeLanguage).toHaveBeenCalledWith({ id: "l1" });
    expect(screen.queryByLabelText("Dutch level")).not.toBeInTheDocument();
  });
});

describe("Interests", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(saveInterests).mockImplementation(async ({ interests }) => ({ ok: true, data: { interests } }));
  });

  it("adds an interest with Enter, after the others", async () => {
    const user = userEvent.setup();
    render(<Harness />);
    await user.type(screen.getByLabelText("Add an interest"), "Bouldering{Enter}");
    expect(saveInterests).toHaveBeenCalledWith({ interests: ["Chess", "Cycling", "Sourdough baking", "Bouldering"] });
    expect(within(screen.getByRole("list", { name: "Your interests" })).getAllByRole("listitem")[3]).toHaveTextContent("Bouldering");
    expect(screen.getByLabelText("Add an interest")).toHaveValue("");
  });

  it("ignores an interest that's already there, in any case", async () => {
    const user = userEvent.setup();
    render(<Harness />);
    await user.type(screen.getByLabelText("Add an interest"), "chess{Enter}");
    expect(saveInterests).not.toHaveBeenCalled();
    expect(toast).toHaveBeenCalledWith("“Chess” is already in your interests.");
  });

  it("removes an interest, and puts it back when saving fails", async () => {
    const user = userEvent.setup();
    render(<Harness />);
    await user.click(screen.getByRole("button", { name: "Remove Chess" }));
    expect(saveInterests).toHaveBeenCalledWith({ interests: ["Cycling", "Sourdough baking"] });
    expect(latest.interests).toEqual(["Cycling", "Sourdough baking"]);

    vi.mocked(saveInterests).mockResolvedValue({ ok: false, error: "Something went wrong on the server. Please try again." });
    await user.type(screen.getByLabelText("Add an interest"), "Chess{Enter}");
    await waitFor(() => expect(latest.interests).toEqual(["Cycling", "Sourdough baking"]));
    expect(screen.getByLabelText("Add an interest")).toHaveValue("Chess");
    expect(toast).toHaveBeenCalledWith("Something went wrong on the server. Please try again.");
  });
});

describe("skill groups and fields", () => {
  beforeEach(() => vi.clearAllMocks());

  const sorted = (): ProfileData => ({
    ...profile(),
    skills: [
      { id: "s1", name: "Figma", groupId: "g1" },
      { id: "s2", name: "User research", groupId: "g2" },
      { id: "s3", name: "Writing", groupId: null },
    ],
    skillGroups: [
      { id: "g1", name: "Design", trackId: "t1" },
      { id: "g2", name: "Research", trackId: "t2" },
    ],
    skillTracks: [
      { id: "t1", name: "Tech" },
      { id: "t2", name: "Terzo settore" },
    ],
  });

  it("looks as it did without groups, apart from Add a group, and has no filter or Organize", () => {
    render(<Harness />);
    expect(screen.getByRole("list", { name: "Your skills" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Add a group" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Organize" })).not.toBeInTheDocument();
    expect(screen.queryByRole("group", { name: "Show skills in field" })).not.toBeInTheDocument();
    expect(screen.queryByLabelText("Add the skill to")).not.toBeInTheDocument();
  });

  it("shows skills under their groups, with counts, and closes a group", async () => {
    const user = userEvent.setup();
    render(<Harness start={sorted()} />);
    expect(within(screen.getByRole("list", { name: "Skills in Design" })).getByText("Figma")).toBeInTheDocument();
    expect(within(screen.getByRole("list", { name: "Skills in Not in a group" })).getByText("Writing")).toBeInTheDocument();
    expect(screen.queryByRole("list", { name: "Your skills" })).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /Design\s*1/, expanded: true }));
    expect(screen.queryByRole("list", { name: "Skills in Design" })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Design\s*1/, expanded: false })).toBeInTheDocument();
  });

  it("filters by field, leaving out other fields and what's ungrouped", async () => {
    const user = userEvent.setup();
    render(<Harness start={sorted()} />);
    const filter = screen.getByRole("group", { name: "Show skills in field" });
    expect(within(filter).getByRole("button", { name: "All", pressed: true })).toBeInTheDocument();

    await user.click(within(filter).getByRole("button", { name: "Tech" }));
    expect(screen.getByRole("list", { name: "Skills in Design" })).toBeInTheDocument();
    expect(screen.queryByRole("list", { name: "Skills in Research" })).not.toBeInTheDocument();
    expect(screen.queryByRole("list", { name: "Skills in Not in a group" })).not.toBeInTheDocument();

    await user.click(within(filter).getByRole("button", { name: "All" }));
    expect(screen.getByRole("list", { name: "Skills in Research" })).toBeInTheDocument();
  });

  it("adds a new skill to the group chosen", async () => {
    const user = userEvent.setup();
    vi.mocked(addSkill).mockResolvedValue({ ok: true, data: { added: true, skill: { id: "s4", name: "Sketch", groupId: "g1" } } });
    render(<Harness start={sorted()} />);
    await user.selectOptions(screen.getByLabelText("Add the skill to"), "g1");
    await user.type(screen.getByLabelText("Add a skill"), "Sketch{Enter}");
    expect(addSkill).toHaveBeenCalledWith({ name: "Sketch", groupId: "g1" });
    expect(await within(screen.getByRole("list", { name: "Skills in Design" })).findByText("Sketch")).toBeInTheDocument();
  });

  it("makes the first group and goes straight to organizing, with its name in focus", async () => {
    const user = userEvent.setup();
    vi.mocked(createSkillGroup).mockResolvedValue({ ok: true, data: { id: "g1", name: "", trackId: null } });
    render(<Harness />);
    await user.click(screen.getByRole("button", { name: "Add a group" }));
    expect(await screen.findByLabelText("Group name")).toHaveFocus();
    expect(screen.getByRole("button", { name: "Done" })).toBeInTheDocument();
  });

  it("moves several ticked skills together, then clears the ticks", async () => {
    const user = userEvent.setup();
    const start = sorted();
    start.skills = start.skills.map((skill) => ({ ...skill, groupId: null }));
    render(<Harness start={start} />);
    await user.click(screen.getByRole("button", { name: "Organize" }));
    expect(screen.getByLabelText("Move selected skills to")).toBeDisabled();

    await user.click(screen.getByRole("button", { name: "Figma" }));
    await user.click(screen.getByRole("button", { name: "Writing" }));
    expect(screen.getByText("2 selected")).toBeInTheDocument();
    await user.selectOptions(screen.getByLabelText("Move selected skills to"), "g2");

    expect(setSkillsGroup).toHaveBeenCalledWith({ ids: ["s1", "s3"], groupId: "g2" });
    expect(latest.skills.map((skill) => skill.groupId)).toEqual(["g2", null, "g2"]);
    await waitFor(() => expect(toast).toHaveBeenCalledWith("Moved 2 skills to “Research”."));
    expect(screen.getByLabelText("Move selected skills to")).toBeDisabled();
  });

  it("puts skills back and keeps them ticked when the move fails", async () => {
    const user = userEvent.setup();
    vi.mocked(setSkillsGroup).mockResolvedValueOnce({ ok: false, error: "No luck." });
    render(<Harness start={sorted()} />);
    await user.click(screen.getByRole("button", { name: "Organize" }));
    await user.click(screen.getByRole("button", { name: "Figma" }));
    await user.selectOptions(screen.getByLabelText("Move selected skills to"), "g2");
    await waitFor(() => expect(toast).toHaveBeenCalledWith("No luck."));
    expect(latest.skills[0].groupId).toBe("g1");
    expect(screen.getByText("1 selected")).toBeInTheDocument();
  });

  it("renames, reorders and gives a group a field", async () => {
    const user = userEvent.setup();
    render(<Harness start={sorted()} />);
    await user.click(screen.getByRole("button", { name: "Organize" }));
    const design = screen.getByRole("region", { name: "Group: Design" });

    await user.selectOptions(within(design).getByLabelText("Field"), "");
    expect(setSkillGroupTrack).toHaveBeenCalledWith({ id: "g1", trackId: null });

    await user.click(within(design).getByRole("button", { name: "Move the group “Design” down" }));
    expect(reorderSkillGroups).toHaveBeenCalledWith({ ids: ["g2", "g1"] });

    const name = within(screen.getByRole("region", { name: "Group: Design" })).getByLabelText("Group name");
    await user.type(name, " tools");
    await user.tab();
    await waitFor(() => expect(renameSkillGroup).toHaveBeenCalledWith({ id: "g1", name: "Design tools" }));
  });

  it("removes a group, keeps its skills, and Undo puts them back", async () => {
    const user = userEvent.setup();
    vi.mocked(removeSkillGroup).mockResolvedValue({ ok: true, data: ["s1"] });
    vi.mocked(restoreSkillGroup).mockResolvedValue({ ok: true, data: { group: { id: "g1", name: "Design", trackId: "t1" }, skillIds: ["s1"] } });
    render(<Harness start={sorted()} />);
    await user.click(screen.getByRole("button", { name: "Organize" }));
    await user.click(within(screen.getByRole("region", { name: "Group: Design" })).getByRole("button", { name: "Remove group" }));

    expect(latest.skills.find((skill) => skill.id === "s1")?.groupId).toBeNull();
    await waitFor(() => expect(toast).toHaveBeenCalled());
    const [message, options] = vi.mocked(toast).mock.calls[0];
    expect(message).toBe("Removed the group “Design”. Its skills are still in your profile.");

    await options?.action?.onClick();
    expect(restoreSkillGroup).toHaveBeenCalledWith({ id: "g1", name: "Design", trackId: "t1", skillIds: ["s1"], index: 0 });
    await waitFor(() => expect(latest.skillGroups.map((group) => group.id)).toEqual(["g1", "g2"]));
    expect(latest.skills.find((skill) => skill.id === "s1")?.groupId).toBe("g1");
  });

  it("adds a field, and removing one keeps its groups and resets the filter", async () => {
    const user = userEvent.setup();
    vi.mocked(createSkillTrack).mockResolvedValue({ ok: true, data: { id: "t3", name: "" } });
    render(<Harness start={sorted()} />);
    await user.click(within(screen.getByRole("group", { name: "Show skills in field" })).getByRole("button", { name: "Tech" }));
    await user.click(screen.getByRole("button", { name: "Organize" }));

    await user.click(screen.getByRole("button", { name: "Add a field" }));
    await waitFor(() => expect(latest.skillTracks).toHaveLength(3));

    await user.click(screen.getByRole("button", { name: "Remove the field “Tech”" }));
    expect(removeSkillTrack).toHaveBeenCalledWith({ id: "t1" });
    expect(latest.skillGroups[0]).toEqual({ id: "g1", name: "Design", trackId: null });

    await user.click(screen.getByRole("button", { name: "Done" }));
    expect(within(screen.getByRole("group", { name: "Show skills in field" })).getByRole("button", { name: "All", pressed: true })).toBeInTheDocument();
    expect(screen.getByRole("list", { name: "Skills in Research" })).toBeInTheDocument();
  });
});
