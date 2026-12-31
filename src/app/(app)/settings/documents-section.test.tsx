import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { toast } from "@/components/toast";

import { addDocumentLanguage, updateSettings } from "./actions";
import { DocumentsSection, type DocumentSettings } from "./documents-section";

vi.mock("./actions", () => ({
  updateSettings: vi.fn(async () => ({ ok: true, data: null })),
  addDocumentLanguage: vi.fn(async ({ name }: { name: string }) => ({ ok: true, data: { language: name, added: true } })),
}));
vi.mock("@/components/toast", () => ({ toast: vi.fn(), toastResult: (result: unknown) => result }));

const initial: DocumentSettings = {
  paper: "A4",
  dateFormat: "DAY_MONTH_YEAR",
  defaultTone: "WARM",
  docLanguage: null,
  resumeLanguage: null,
  customLanguages: ["Farsi"],
  fileNamePattern: "{name} – {company} – {doc}",
  includeRefs: false,
  pageLimit: "1",
  roleLocations: "never",
  privacyConsent: "never",
  footers: [{ id: "consent", name: "Privacy consent", text: "Autorizzo il trattamento dei dati personali.", placeDate: false, place: "", signature: false }],
  footerId: "consent",
};
const preview = { name: "Jane Doe", company: "Ledgerly", role: "Senior Product Designer" };
const open = () => render(<DocumentsSection initial={initial} preview={preview} signature={null} city="Torino" />);

beforeEach(() => {
  vi.mocked(updateSettings).mockClear();
  vi.mocked(addDocumentLanguage).mockClear();
  vi.mocked(toast).mockClear();
});

describe("Documents settings (E10-3)", () => {
  it("has the defaults for every new application", () => {
    open();
    expect(screen.getByRole("heading", { name: "Documents" })).toBeInTheDocument();
    expect(screen.getByText("Defaults for every new application. You can still change them per job.")).toBeInTheDocument();
    expect(screen.getByLabelText("Paper size")).toHaveDisplayValue("A4");
    expect(screen.getByLabelText("Date format")).toHaveDisplayValue("27 September 2026");
    expect(screen.getByLabelText("Cover letter tone")).toHaveDisplayValue("Warm");
    expect(screen.getByRole("switch", { name: "Include references" })).toHaveAttribute("aria-checked", "false");
    expect(screen.getByLabelText("Resume length")).toHaveDisplayValue("One page");
  });

  it("offers the posting's language, the 21 built-in ones and the user's own", () => {
    open();
    const options = [...(screen.getByLabelText("Write documents in") as HTMLSelectElement).options].map((option) => option.text);
    expect(options[0]).toBe("The posting's language");
    expect(options).toHaveLength(1 + 21 + 1 + 1);
    expect(options.slice(-2)).toEqual(["Farsi", "Other language…"]);
  });

  it("saves each choice at once", async () => {
    const user = userEvent.setup();
    open();
    await user.selectOptions(screen.getByLabelText("Paper size"), "LETTER");
    expect(updateSettings).toHaveBeenLastCalledWith({ paper: "LETTER" });
    await user.selectOptions(screen.getByLabelText("Write documents in"), "Dutch");
    expect(updateSettings).toHaveBeenLastCalledWith({ docLanguage: "Dutch" });
    await user.selectOptions(screen.getByLabelText("Write documents in"), "The posting's language");
    expect(updateSettings).toHaveBeenLastCalledWith({ docLanguage: null });
    await user.click(screen.getByRole("switch", { name: "Include references" }));
    expect(updateSettings).toHaveBeenLastCalledWith({ includeRefs: true });
  });

  it("limits resumes to one page, two pages or no limit (SET-9)", async () => {
    const user = userEvent.setup();
    open();
    const select = screen.getByLabelText("Resume length") as HTMLSelectElement;
    expect([...select.options].map((option) => option.text)).toEqual(["One page", "Up to two pages", "No limit"]);
    expect(select).toHaveAccessibleDescription(
      "A tailored resume that runs longer is trimmed, oldest roles first, and I'll tell you what was cut.",
    );
    await user.selectOptions(select, "Up to two pages");
    expect(updateSettings).toHaveBeenLastCalledWith({ pageLimit: "2" });
    await user.selectOptions(select, "No limit");
    expect(updateSettings).toHaveBeenLastCalledWith({ pageLimit: "none" });
  });

  it("leaves locations off resumes until chosen", async () => {
    const user = userEvent.setup();
    open();
    const select = screen.getByLabelText("Locations on resumes") as HTMLSelectElement;
    expect([...select.options].map((option) => option.text)).toEqual(["Never", "When the posting asks", "Always"]);
    expect(select).toHaveValue("never");
    await user.selectOptions(select, "When the posting asks");
    expect(updateSettings).toHaveBeenLastCalledWith({ roleLocations: "posting" });
  });

  it("leaves the resume footer off until chosen, then shows its wording", async () => {
    const user = userEvent.setup();
    open();
    const select = screen.getByLabelText("Resume footer") as HTMLSelectElement;
    expect([...select.options].map((option) => option.text)).toEqual(["Never", "On resumes in Italian", "On every resume"]);
    expect(screen.queryByLabelText("Wording")).not.toBeInTheDocument();
    await user.selectOptions(select, "On resumes in Italian");
    expect(updateSettings).toHaveBeenLastCalledWith({ privacyConsent: "italian" });
    const wording = screen.getByLabelText("Wording");
    expect(wording).toHaveValue("Autorizzo il trattamento dei dati personali.");
    await user.clear(wording);
    await user.type(wording, "Testo del bando");
    await user.tab();
    expect(updateSettings).toHaveBeenLastCalledWith({ footers: [{ ...initial.footers[0], text: "Testo del bando" }] });
  });

  it("keeps footer versions to switch between, each a copy of the one in use to start with", async () => {
    const user = userEvent.setup();
    render(<DocumentsSection initial={{ ...initial, privacyConsent: "always" }} preview={preview} signature={null} city="Torino" />);
    expect(screen.queryByRole("button", { name: /^Delete/ })).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Add version" }));
    const { footers, footerId } = vi.mocked(updateSettings).mock.lastCall![0];
    expect(footers).toHaveLength(2);
    expect(footers![1]).toMatchObject({ name: "Privacy consent (copy)", text: initial.footers[0].text, id: footerId });
    // Its name is ready to type over.
    expect(screen.getByLabelText("Footer name")).toHaveFocus();
    await user.keyboard("Waiver{Enter}");
    expect(updateSettings).toHaveBeenLastCalledWith({ footers: [initial.footers[0], { ...footers![1], name: "Waiver" }] });
    expect(screen.getByRole("radio", { name: "Waiver" })).toBeChecked();

    await user.click(screen.getByRole("radio", { name: "Privacy consent" }));
    expect(updateSettings).toHaveBeenLastCalledWith({ footerId: "consent" });
  });

  describe("with two footer versions", () => {
    const [consent] = initial.footers;
    const waiver = { ...consent, id: "waiver", name: "Waiver", text: "I authorise it." };
    const openTwo = () =>
      render(
        <DocumentsSection
          initial={{ ...initial, privacyConsent: "always", footers: [consent, waiver] }}
          preview={preview}
          signature={null}
          city="Torino"
        />,
      );

    it("renames one that isn't in use, and keeps the name on Escape or when left blank", async () => {
      const user = userEvent.setup();
      openTwo();
      const rename = (name: string) => user.click(screen.getByRole("button", { name: `Rename “${name}”` }));
      await rename("Waiver");
      await user.keyboard("Nope{Escape}");
      await rename("Waiver");
      await user.clear(screen.getByLabelText("Footer name"));
      await user.tab();
      expect(updateSettings).not.toHaveBeenCalled();

      await rename("Waiver");
      await user.keyboard("Full waiver");
      await user.tab();
      expect(updateSettings).toHaveBeenCalledWith({ footers: [consent, { ...waiver, name: "Full waiver" }] });
      expect(screen.getByRole("radio", { name: "Privacy consent" })).toBeChecked();
    });

    it("deletes one that isn't in use, leaving the choice alone", async () => {
      const user = userEvent.setup();
      openTwo();
      await user.click(screen.getByRole("button", { name: "Delete “Waiver”" }));
      expect(updateSettings).toHaveBeenLastCalledWith({ footers: [consent], footerId: "consent" });
      expect(vi.mocked(toast).mock.lastCall![0]).toBe("Deleted “Waiver”.");
    });

    it("moves to the next one when the one in use is deleted, and Undo brings it back in its place", async () => {
      const user = userEvent.setup();
      openTwo();
      await user.click(screen.getByRole("button", { name: "Delete “Privacy consent”" }));
      expect(updateSettings).toHaveBeenLastCalledWith({ footers: [waiver], footerId: "waiver" });
      const [message, options] = vi.mocked(toast).mock.lastCall!;
      expect(message).toBe("Deleted “Privacy consent”. “Waiver” is now in use.");
      // Edits made before Undo are kept.
      await user.type(screen.getByLabelText("Wording"), "!");
      act(() => options!.action!.onClick());
      expect(updateSettings).toHaveBeenLastCalledWith({ footers: [consent, { ...waiver, text: "I authorise it.!" }], footerId: "consent" });
      expect(screen.getByRole("radio", { name: "Privacy consent" })).toBeChecked();
    });
  });

  it("adds the place, defaulting to the profile's city, and the signature to a footer", async () => {
    const user = userEvent.setup();
    render(<DocumentsSection initial={{ ...initial, privacyConsent: "always" }} preview={preview} signature={null} city="Torino" />);
    expect(screen.queryByLabelText("Place")).not.toBeInTheDocument();
    await user.click(screen.getByRole("switch", { name: "Place and date" }));
    expect(screen.getByLabelText("Place")).toHaveAttribute("placeholder", "Torino");
    await user.click(screen.getByRole("switch", { name: "Signature" }));
    expect(screen.getByRole("button", { name: "Draw signature" })).toBeInTheDocument();
    await user.tab();
    expect(updateSettings).toHaveBeenLastCalledWith({ footers: [{ ...initial.footers[0], placeDate: true, signature: true }] });
  });

  it("picks the base resume's language from the built-in ones, English by default", async () => {
    const user = userEvent.setup();
    open();
    const select = screen.getByLabelText("Base resume language") as HTMLSelectElement;
    expect(select).toHaveDisplayValue("English");
    expect(select.options).toHaveLength(21);
    expect(select).toHaveAccessibleDescription("For its headings and dates. Tailored documents use their application's language.");
    await user.selectOptions(select, "German");
    expect(updateSettings).toHaveBeenLastCalledWith({ resumeLanguage: "German" });
    await user.selectOptions(select, "English");
    expect(updateSettings).toHaveBeenLastCalledWith({ resumeLanguage: null });
  });

  it("adds another language", async () => {
    const user = userEvent.setup();
    open();
    await user.selectOptions(screen.getByLabelText("Write documents in"), "Other language…");
    const box = screen.getByRole("textbox", { name: "Other language" });
    expect(box).toHaveAttribute("placeholder", "e.g. Persian");
    await user.type(box, "Hebrew{Enter}");
    expect(addDocumentLanguage).toHaveBeenCalledWith({ name: "Hebrew" });
    expect(toast).toHaveBeenCalledWith("Added Hebrew. Output quality depends on how well your model knows it.");
    expect(screen.getByLabelText("Write documents in")).toHaveDisplayValue("Hebrew");
  });

  it("picks a language that's already there without a toast", async () => {
    const user = userEvent.setup();
    vi.mocked(addDocumentLanguage).mockResolvedValueOnce({ ok: true, data: { language: "Dutch", added: false } });
    open();
    await user.selectOptions(screen.getByLabelText("Write documents in"), "Other language…");
    await user.type(screen.getByRole("textbox", { name: "Other language" }), "dutch");
    await user.click(screen.getByRole("button", { name: "Add" }));
    expect(screen.getByLabelText("Write documents in")).toHaveDisplayValue("Dutch");
    expect(toast).not.toHaveBeenCalled();
  });

  it("inserts file name tokens at the cursor and previews the name", async () => {
    const user = userEvent.setup();
    open();
    expect(screen.getByRole("status")).toHaveTextContent("Jane Doe – Ledgerly – Resume.pdf");
    const input = screen.getByLabelText("PDF file name") as HTMLInputElement;
    input.setSelectionRange(0, 0);
    await user.click(screen.getByRole("button", { name: "{date} Download date" }));
    expect(input).toHaveValue("{date}{name} – {company} – {doc}");
    expect(screen.getByRole("status").textContent).toMatch(/^\d{4}-\d{2}-\d{2}Jane Doe – Ledgerly – Resume\.pdf$/);
  });
});
