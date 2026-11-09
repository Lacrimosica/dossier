import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { toast } from "@/components/toast";
import { LanguageLevel } from "@/generated/prisma/enums";
import type { OnResumeItem } from "@/lib/on-resume-only";

import { saveTextToProfile, undoAddToProfile } from "./actions";
import { SaveListDialog, SaveTextDialog } from "./save-section-dialog";

vi.mock("./actions", () => ({
  saveTextToProfile: vi.fn(async () => ({ ok: true, data: { undo: [{ kind: "restoreBasics", before: { summary: "Old" } }], message: "Saved the summary to your profile." } })),
  undoAddToProfile: vi.fn(async () => ({ ok: true, data: { message: "Undone." } })),
}));
vi.mock("@/components/toast", () => ({ toast: vi.fn() }));

const item = (key: string, name: string, fields: Partial<OnResumeItem> = {}): OnResumeItem => ({
  key,
  name,
  place: null,
  unverified: false,
  change: { kind: "addSkills", names: [name] },
  ...fields,
});

describe("SaveListDialog (.scratch/profile-backprop)", () => {
  beforeEach(() => vi.clearAllMocks());

  it("adds the ticked items, once each has a level and, in strict mode, the person's say-so", async () => {
    const user = userEvent.setup();
    const onAdd = vi.fn();
    const onClose = vi.fn();
    const items = [item("language:es", "Spanish: B2"), item("language:pl", "Polish", { change: null, unverified: true }), item("language:fr", "French")];
    render(
      <SaveListDialog
        applicationId="app-1"
        unit={{ id: "languages", label: "Languages", text: "" }}
        items={items}
        strict
        sameLanguage
        onAdd={onAdd}
        onClose={onClose}
      />,
    );
    await user.click(screen.getByRole("checkbox", { name: "French" }));
    const save = screen.getByRole("button", { name: "Save 2 to profile" });
    expect(save).toBeDisabled();
    await user.selectOptions(screen.getByRole("combobox", { name: "Your level in Polish" }), LanguageLevel.A2);
    expect(save).toBeDisabled();
    await user.click(screen.getByRole("checkbox", { name: "This is right" }));
    await user.click(save);
    expect(onAdd).toHaveBeenCalledWith([items[0], items[1]], { confirmed: ["language:pl"], levels: { "language:pl": LanguageLevel.A2 } });
    expect(onClose).toHaveBeenCalled();
  });

  it("sends interests in another language to the profile chat", () => {
    render(
      <SaveListDialog
        applicationId="app-1"
        unit={{ id: "interests", label: "Interests", text: "Escursionismo · Scacchi" }}
        items={[]}
        strict
        sameLanguage={false}
        onAdd={vi.fn()}
        onClose={vi.fn()}
      />,
    );
    expect(screen.getByRole("link", { name: "Add with the profile chat" })).toHaveAttribute("href", "/profile?chat=app-1&from=interests");
  });
});

describe("SaveTextDialog (.scratch/profile-backprop)", () => {
  beforeEach(() => vi.clearAllMocks());

  it("saves the summary as edited, showing the profile's own, with Undo on the toast", async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    render(
      <SaveTextDialog
        applicationId="app-1"
        unit={{ id: "summary", label: "Summary", text: "Designer for clinics." }}
        current="Old summary."
        strict
        sameLanguage
        onClose={onClose}
      />,
    );
    expect(screen.getByText("Old summary.")).toBeInTheDocument();
    await user.type(screen.getByRole("textbox", { name: "The summary to save" }), " Calm tools.");
    await user.click(screen.getByRole("button", { name: "Save to profile" }));
    expect(saveTextToProfile).toHaveBeenCalledWith({ id: "app-1", unitId: "summary", text: "Designer for clinics. Calm tools.", confirmed: true });
    expect(onClose).toHaveBeenCalled();
    const [, options] = vi.mocked(toast).mock.lastCall as unknown as [string, { action: { onClick: () => Promise<void> } }];
    await act(() => options.action.onClick());
    expect(undoAddToProfile).toHaveBeenCalledWith({ undo: [{ kind: "restoreBasics", before: { summary: "Old" } }] });
  });

  it("in strict mode, waits for the say-so while a marked word is still in it", async () => {
    const user = userEvent.setup();
    render(
      <SaveTextDialog
        applicationId="app-1"
        unit={{ id: "headline", label: "Headline", text: "Lead designer, 12 years", unverified: ["12 years"] }}
        current=""
        strict
        sameLanguage
        onClose={vi.fn()}
      />,
    );
    const save = screen.getByRole("button", { name: "Save to profile" });
    expect(save).toBeDisabled();
    await user.click(screen.getByRole("checkbox", { name: "This is right" }));
    expect(save).toBeEnabled();
  });

  it("offers the profile chat when the resume is in another language", () => {
    render(<SaveTextDialog applicationId="app-1" unit={{ id: "summary", label: "Summary", text: "Designer." }} current="" strict sameLanguage={false} onClose={vi.fn()} />);
    expect(screen.getByRole("button", { name: "Save as written" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Add with the profile chat" })).toHaveAttribute("href", "/profile?chat=app-1&from=summary");
  });
});
