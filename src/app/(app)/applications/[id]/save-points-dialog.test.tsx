import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { toast } from "@/components/toast";

import { pointsForProfile, saveBulletsToProfile, undoAddToProfile } from "./actions";
import { SavePointsDialog } from "./save-points-dialog";

vi.mock("./actions", () => ({
  pointsForProfile: vi.fn(),
  saveBulletsToProfile: vi.fn(async () => ({ ok: true, data: { undo: [{ kind: "removeSkills", ids: [] }], message: "Saved 2 points to your profile." } })),
  undoAddToProfile: vi.fn(async () => ({ ok: true, data: { message: "Undone." } })),
}));
vi.mock("@/components/toast", () => ({ toast: vi.fn() }));

const unit = { id: "experience:e1", label: "Northwind role", text: "" };
const loaded = (lines: { text: string; similar?: boolean; marked?: string[] }[], language: Partial<{ sameLanguage: boolean; resumeLanguage: string; profileLanguage: string }> = {}) =>
  vi.mocked(pointsForProfile).mockResolvedValue({
    ok: true,
    data: {
      lines: lines.map((line) => ({ similar: false, marked: [], ...line })),
      version: "v1",
      sameLanguage: true,
      resumeLanguage: "English",
      profileLanguage: "English",
      ...language,
    },
  });

const open = (strict = true, onClose = vi.fn()) => {
  render(<SavePointsDialog applicationId="app-1" unit={unit} strict={strict} onClose={onClose} />);
  return onClose;
};

describe("SavePointsDialog (.scratch/profile-backprop)", () => {
  beforeEach(() => vi.clearAllMocks());

  it("starts lines like the profile's own unticked, and saves the ticked ones as edited, with Undo", async () => {
    const user = userEvent.setup();
    loaded([{ text: "Led the portal redesign", similar: true }, { text: "Ran user interviews" }, { text: "Mentored two designers" }]);
    const onClose = open();
    expect(await screen.findByRole("checkbox", { name: "Save point 1" })).not.toBeChecked();
    expect(screen.getByRole("checkbox", { name: "Save point 2" })).toBeChecked();

    await user.clear(screen.getByRole("textbox", { name: "Point 3" }));
    await user.type(screen.getByRole("textbox", { name: "Point 3" }), "Mentored junior designers");
    await user.click(screen.getByRole("button", { name: "Save 2 points" }));
    expect(saveBulletsToProfile).toHaveBeenCalledWith({
      id: "app-1",
      unitId: "experience:e1",
      bullets: ["Ran user interviews", "Mentored junior designers"],
      version: "v1",
      confirmed: true,
    });
    expect(onClose).toHaveBeenCalled();
    expect(toast).toHaveBeenLastCalledWith("Saved 2 points to your profile.", { action: expect.objectContaining({ label: "Undo" }) });
    const [, options] = vi.mocked(toast).mock.lastCall as unknown as [string, { action: { onClick: () => Promise<void> } }];
    await act(() => options.action.onClick());
    expect(undoAddToProfile).toHaveBeenCalledWith({ undo: [{ kind: "removeSkills", ids: [] }] });
  });

  it("can't save with nothing ticked", async () => {
    const user = userEvent.setup();
    loaded([{ text: "Ran user interviews" }]);
    open();
    await user.click(await screen.findByRole("checkbox", { name: "Save point 1" }));
    expect(screen.getByRole("button", { name: "Save to profile" })).toBeDisabled();
  });

  it("in strict mode, holds a marked line until it's confirmed or the word is edited out", async () => {
    const user = userEvent.setup();
    loaded([{ text: "Ran interviews with 40 clinics", marked: ["40"] }]);
    open();
    expect(await screen.findByText("40")).toBeInTheDocument();
    const save = screen.getByRole("button", { name: "Save to profile" });
    expect(save).toBeDisabled();
    await user.click(screen.getByRole("checkbox", { name: "This is right" }));
    expect(save).toBeEnabled();
    await user.click(screen.getByRole("checkbox", { name: "This is right" }));
    await user.clear(screen.getByRole("textbox", { name: "Point 1" }));
    await user.type(screen.getByRole("textbox", { name: "Point 1" }), "Ran interviews with clinics");
    expect(screen.queryByText(/^Check this/)).not.toBeInTheDocument();
    expect(save).toBeEnabled();
  });

  it("shows marked words without holding them back when strict mode is off", async () => {
    loaded([{ text: "Ran interviews with 40 clinics", marked: ["40"] }]);
    open(false);
    expect(await screen.findByText(/^Check this/)).toBeInTheDocument();
    expect(screen.queryByRole("checkbox", { name: "This is right" })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Save to profile" })).toBeEnabled();
  });

  it("offers the profile chat when the resume isn't in the profile's language, by line number only", async () => {
    const user = userEvent.setup();
    loaded([{ text: "Guidato il redesign", similar: true }, { text: "Condotto interviste" }, { text: "Formato due designer" }], { sameLanguage: false, resumeLanguage: "Italian" });
    open();
    expect(await screen.findByText(/^This resume is in Italian and your profile in English\./)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Add with the profile chat" })).toHaveAttribute("href", "/profile?chat=app-1&from=experience%3Ae1&lines=1,2");
    await user.click(screen.getByRole("button", { name: "Save as written" }));
    expect(saveBulletsToProfile).toHaveBeenCalledWith(expect.objectContaining({ bullets: ["Condotto interviste", "Formato due designer"] }));
  });

  it("closes with the reason when the points can't be loaded", async () => {
    vi.mocked(pointsForProfile).mockResolvedValue({ ok: false, error: "That role isn't in your profile any more." });
    const onClose = open();
    await waitFor(() => expect(onClose).toHaveBeenCalled());
    expect(toast).toHaveBeenCalledWith("That role isn't in your profile any more.");
  });
});
