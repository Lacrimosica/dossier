import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { toast } from "@/components/toast";
import { copyText } from "@/lib/copy-text";
import { demoLetterUnits, demoProfile, demoResumeUnits } from "@/lib/demo-profile";
import { BUILT_IN_THEMES } from "@/lib/themes";
import { unitSkills } from "@/lib/unit-text";

import { retry } from "@/lib/jobs/actions";
import type { JobView } from "@/lib/jobs/runner";

import {
  addMatchSkill,
  addNote,
  clearChat,
  deleteNote,
  addFromProfile,
  addToProfile,
  leaveOutUnit,
  listVersions,
  loadVersion,
  putBackTrimmed,
  restoreNote,
  restoreUnit,
  restoreVersion,
  saveUnit,
  sendMessage,
  setApplicationTheme,
  setFollowThemeLayout,
  setProfileGroupOrder,
  setCompanySkills,
  setShowLocations,
  setShowPhoto,
  setSignatureDate,
  startRegenerating,
  startWritingEmail,
  startWritingLetter,
  undoEmailRewrite,
  undoAddToProfile,
  undoMessage,
  updateNote,
} from "./actions";
import { ApplicationView, type ApplicationViewProps } from "./application-view";

vi.mock("./actions", () => ({
  setApplicationTheme: vi.fn(async () => ({ ok: true, data: null })),
  setFollowThemeLayout: vi.fn(async () => ({ ok: true, data: null })),
  setShowPhoto: vi.fn(async () => ({ ok: true, data: null })),
  setShowLocations: vi.fn(async () => ({ ok: true, data: null })),
  setSignatureDate: vi.fn(async () => ({ ok: true, data: null })),
  setProfileGroupOrder: vi.fn(async () => ({ ok: true, data: null })),
  setCompanySkills: vi.fn(async () => ({ ok: true, data: null })),
  saveUnit: vi.fn(async ({ text }: { text: string }) => ({ ok: true, data: { text } })),
  startRegenerating: vi.fn(async () => ({ ok: true, data: "job-1" })),
  restoreUnit: vi.fn(async () => ({ ok: true, data: null })),
  sendMessage: vi.fn(async () => ({ ok: true, data: { jobId: "reply-1" } })),
  undoMessage: vi.fn(async () => ({ ok: true, data: { edited: [{ document: "RESUME", unitId: "summary" }] } })),
  clearChat: vi.fn(async () => ({ ok: true, data: null })),
  addMatchSkill: vi.fn(async () => ({ ok: true, data: { name: "Kubernetes" } })),
  addNote: vi.fn(async () => ({ ok: true, data: null })),
  updateNote: vi.fn(async () => ({ ok: true, data: null })),
  deleteNote: vi.fn(async () => ({ ok: true, data: { body: "Called John.", createdAt: "2026-10-03T13:00:00.000Z", updatedAt: "2026-10-03T13:00:00.000Z" } })),
  restoreNote: vi.fn(async () => ({ ok: true, data: null })),
  putBackTrimmed: vi.fn(async () => ({ ok: true, data: null })),
  leaveOutUnit: vi.fn(async () => ({ ok: true, data: { index: 2 } })),
  addFromProfile: vi.fn(async () => ({ ok: true, data: { unitId: "skills" } })),
  addToProfile: vi.fn(async () => ({ ok: true, data: { undo: [{ kind: "removeSkills", ids: ["s9"] }], applied: 1, message: "Added Go to your profile." } })),
  undoAddToProfile: vi.fn(async () => ({ ok: true, data: { message: "Undone." } })),
  pointsForProfile: vi.fn(async () => ({ ok: true, data: { lines: [{ text: "Led the portal", similar: false, marked: [] }], version: "v1", sameLanguage: true, resumeLanguage: "English", profileLanguage: "English" } })),
  saveBulletsToProfile: vi.fn(),
  listVersions: vi.fn(async () => ({ ok: true, data: [] })),
  loadVersion: vi.fn(),
  restoreVersion: vi.fn(async () => ({ ok: true, data: null, toast: "Restored the resume as it was then." })),
  startWritingEmail: vi.fn(async () => ({ ok: true, data: "email-1" })),
  startWritingLetter: vi.fn(async () => ({ ok: true, data: "letter-1" })),
  undoEmailRewrite: vi.fn(async () => ({ ok: true, data: null })),
}));
vi.mock("@/lib/copy-text", () => ({ copyText: vi.fn(async () => true) }));
vi.mock("@/lib/jobs/actions", () => ({ retry: vi.fn(async () => ({ ok: true, data: null })) }));
const router = vi.hoisted(() => ({ push: vi.fn(), refresh: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => router, usePathname: () => null }));
// Jobs report whatever the test says, as the real hook would.
const jobs = vi.hoisted(() => ({ listeners: new Map<string, (job: unknown) => void>(), revisions: new Map<string, number>() }));
vi.mock("@/hooks/use-job", async () => {
  const { useEffect } = await import("react");
  return {
    useJob: (id: string | null, revision: number, onChange?: (job: unknown) => void) => {
      useEffect(() => {
        if (!id) return;
        jobs.listeners.set(id, (job) => onChange?.(job));
        jobs.revisions.set(id, revision);
        return () => void jobs.listeners.delete(id);
      });
      return null;
    },
  };
});

function report(job: Partial<JobView>) {
  const view = { id: "job-1", type: "regenerate-unit", status: "RUNNING", step: null, error: null, result: null, ...job };
  act(() => jobs.listeners.get(view.id)?.(view));
}
vi.mock("@/components/change-status", () => ({ changeStatus: vi.fn() }));
vi.mock("@/components/toast", () => ({ toast: vi.fn(), toastResult: (result: unknown) => result }));

const theme = (id: string) => BUILT_IN_THEMES.find((entry) => entry.id === id)!;

const props: ApplicationViewProps = {
  application: {
    id: "app-1",
    title: "Senior Product Designer · Ledgerly",
    company: "Ledgerly",
    location: "Amsterdam",
    status: "DRAFT",
    tone: "WARM",
    language: "English",
    followThemeLayout: false,
    showPhoto: null,
    showLocations: false,
    showFooter: false,
    signatureDate: "2026-09-28",
    signatureDatePicked: false,
    profileGroupOrder: false,
    companySkills: false,
    skillCategories: false,
    archived: false,
    nextInterviewAt: null,
  },
  posting: { text: "Ledgerly is hiring.\n\n  - Figma", url: "", pasted: "27 Sep" },
  match: null,
  requirements: [],
  facts: [{ id: "f1", text: "I know their product as a customer." }],
  activity: [{ kind: "created", id: "created", date: "27 Sep" }],
  meta: ["Amsterdam"],
  resume: { units: demoResumeUnits(), theme: theme("editorial") },
  letter: { units: demoLetterUnits(), theme: theme("editorial") },
  writingLetter: null,
  themes: [...BUILT_IN_THEMES, { ...theme("modern"), id: "mine", name: "Mine", builtIn: false }],
  baseThemeId: "modern",
  email: null,
  writingEmail: null,
  attachments: { resume: "Jane Doe – Ledgerly – Resume.pdf", letter: "Jane Doe – Ledgerly – Cover letter.pdf" },
  profile: demoProfile(),
  paper: "A4",
  dateFormat: "DAY_MONTH_YEAR",
  includeReferences: false,
  footer: null,
  strict: true,
  resumeLanguage: null,
  letterDate: new Date(Date.UTC(2026, 8, 28)),
  score: { hit: 5, total: 7 },
  initialTab: "resume",
  aiReady: true,
  rewriting: [],
  messages: [],
  refining: null,
  suggestions: { resume: ["Make the summary shorter"], letter: ["Make it more formal"], email: ["Shorter, under 100 words"] },
};

beforeEach(() => {
  window.history.replaceState(null, "", "/applications/app-1");
  vi.mocked(setFollowThemeLayout).mockClear();
  vi.mocked(setApplicationTheme).mockClear();
  vi.mocked(saveUnit).mockClear();
  vi.mocked(startRegenerating).mockClear();
  vi.mocked(restoreUnit).mockClear();
  vi.mocked(sendMessage).mockClear();
  vi.mocked(undoMessage).mockClear();
  vi.mocked(clearChat).mockClear();
  vi.mocked(startWritingEmail).mockClear();
  vi.mocked(undoEmailRewrite).mockClear();
  vi.mocked(toast).mockClear();
  router.refresh.mockClear();
  router.push.mockClear();
});

const summary = demoResumeUnits().find((unit) => unit.id === "summary")!;

describe("the document tabs (E8-2)", () => {
  it("has Resume, Cover letter, Email and the posting with its match", () => {
    render(<ApplicationView {...props} />);
    const tabs = within(screen.getByRole("tablist", { name: "Application" })).getAllByRole("tab");
    expect(tabs.map((tab) => tab.textContent)).toEqual(["Resume", "Cover letter", "Email", "Job posting · 5/7 match", "Notes"]);
    expect(screen.getByRole("tab", { name: "Resume" })).toHaveAttribute("aria-selected", "true");
  });

  it("keeps the tab in the URL", async () => {
    const user = userEvent.setup();
    render(<ApplicationView {...props} />);
    await user.click(screen.getByRole("tab", { name: "Cover letter" }));
    expect(window.location.search).toBe("?tab=letter");
    await user.click(screen.getByRole("tab", { name: "Resume" }));
    expect(window.location.search).toBe("");
  });

  it("opens on the tab from the URL", () => {
    render(<ApplicationView {...props} initialTab="posting" />);
    expect(screen.getByRole("tab", { name: /Job posting/ })).toHaveAttribute("aria-selected", "true");
    expect(screen.getByText(/Ledgerly is hiring\./)).toHaveTextContent("Ledgerly is hiring. - Figma");
    // The application's facts for the AI come first (APP-15).
    const facts = screen.getByRole("region", { name: "Facts for this application" });
    expect(within(facts).getByLabelText("Fact 1")).toHaveValue("I know their product as a customer.");
    expect(within(facts).getByRole("link", { name: "Facts about me" })).toHaveAttribute("href", "/profile?section=facts");
  });

  it("shows the tailored resume in its theme, in a single column by default", () => {
    render(<ApplicationView {...props} />);
    expect(screen.getByText(/^Tailored resume ·/)).toHaveTextContent("Tailored resume · Editorial theme");
    const resume = screen.getByRole("article", { name: "Resume" });
    expect(resume.querySelector('[data-unit="summary"]')).toHaveTextContent(summary.text);
    // Editorial is a single-column theme: nothing to switch.
    expect(screen.queryByRole("switch", { name: "Sidebar layout" })).not.toBeInTheDocument();
  });

  it("lets the headline be edited like any other part (.scratch/tailored-headline)", () => {
    render(<ApplicationView {...props} />);
    const headline = demoResumeUnits().find((unit) => unit.id === "headline")!;
    const group = screen.getByRole("group", { name: "Headline" });
    expect(group).toHaveTextContent(headline.text);
    expect(within(group).getByRole("button", { name: "Edit" })).toBeInTheDocument();
    expect(within(group).getByRole("button", { name: "Regenerate" })).toBeInTheDocument();
  });

  it("lets a sidebar theme use its own layout, saved on the application", async () => {
    const user = userEvent.setup();
    render(<ApplicationView {...props} resume={{ units: demoResumeUnits(), theme: theme("modern") }} />);
    const resume = screen.getByRole("article", { name: "Resume" });
    expect(within(resume).queryByText("Contact")).not.toBeInTheDocument();

    await user.click(screen.getByRole("switch", { name: "Sidebar layout" }));
    expect(setFollowThemeLayout).toHaveBeenCalledWith({ id: "app-1", follow: true });
  });

  it("picks the footer's signature date, saved on leaving the field, and resets it", async () => {
    const footer = { text: "I consent.", placeDate: "Torino, 28 September 2026", signature: null, name: "Jane Doe" };
    const on = { ...props.application, showFooter: true };
    const { rerender } = render(<ApplicationView {...props} footer={footer} application={on} />);
    const field = screen.getByLabelText("Signature date");
    expect(field).toHaveValue("2026-09-28");
    expect(screen.queryByRole("button", { name: "Reset signature date" })).not.toBeInTheDocument();

    // Half a date puts the old one back.
    fireEvent.change(field, { target: { value: "" } });
    fireEvent.blur(field);
    expect(field).toHaveValue("2026-09-28");
    expect(setSignatureDate).not.toHaveBeenCalled();

    fireEvent.change(field, { target: { value: "2026-12-31" } });
    expect(setSignatureDate).not.toHaveBeenCalled();
    await act(async () => void fireEvent.blur(field));
    expect(setSignatureDate).toHaveBeenLastCalledWith({ id: "app-1", date: "2026-12-31" });

    rerender(<ApplicationView {...props} footer={footer} application={{ ...on, signatureDate: "2026-12-31", signatureDatePicked: true }} />);
    expect(screen.getByLabelText("Signature date")).toHaveValue("2026-12-31");
    await act(async () => void fireEvent.click(screen.getByRole("button", { name: "Reset signature date" })));
    expect(setSignatureDate).toHaveBeenLastCalledWith({ id: "app-1", date: null });
  });

  it("has no signature date while the footer is off or prints none", () => {
    const footer = { text: "I consent.", placeDate: null, signature: null, name: null };
    const { rerender } = render(<ApplicationView {...props} footer={footer} application={{ ...props.application, showFooter: true }} />);
    expect(screen.queryByLabelText("Signature date")).not.toBeInTheDocument();
    rerender(<ApplicationView {...props} footer={{ ...footer, placeDate: "Torino, 28 September 2026" }} />);
    expect(screen.queryByLabelText("Signature date")).not.toBeInTheDocument();
  });

  it("has a Photo switch while the profile has a photo, starting from its Show on resumes (#224)", async () => {
    const user = userEvent.setup();
    const png = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=";
    const profile = { ...props.profile, photo: { src: png, onResumes: true, cutout: null } };
    render(<ApplicationView {...props} profile={profile} />);
    const resume = screen.getByRole("article", { name: "Resume" });
    expect(within(resume).getByRole("img", { name: profile.basics.name })).toBeInTheDocument();

    const toggle = screen.getByRole("switch", { name: "Photo" });
    expect(toggle).toHaveAttribute("aria-checked", "true");
    await user.click(toggle);
    expect(setShowPhoto).toHaveBeenCalledWith({ id: "app-1", show: false });
  });

  it("shows the photo as the application says, and has no Photo switch without one (#224)", () => {
    const png = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=";
    const profile = { ...props.profile, photo: { src: png, onResumes: false, cutout: null } };
    const { unmount } = render(<ApplicationView {...props} profile={profile} application={{ ...props.application, showPhoto: true }} />);
    expect(screen.getByRole("switch", { name: "Photo" })).toHaveAttribute("aria-checked", "true");
    expect(within(screen.getByRole("article", { name: "Resume" })).getByRole("img")).toBeInTheDocument();
    unmount();

    render(<ApplicationView {...props} />);
    expect(screen.queryByRole("switch", { name: "Photo" })).not.toBeInTheDocument();
  });

  it("has a Locations switch while a role has a location, starting from the application's choice", async () => {
    const user = userEvent.setup();
    render(<ApplicationView {...props} />);
    const toggle = screen.getByRole("switch", { name: "Locations" });
    expect(toggle).toHaveAttribute("aria-checked", "false");
    await user.click(toggle);
    expect(setShowLocations).toHaveBeenCalledWith({ id: "app-1", show: true });
  });

  it("has no Locations switch when no role or degree has a location", () => {
    const experience = props.profile.experience.map((role) => ({ ...role, location: "" }));
    const education = props.profile.education.map((entry) => ({ ...entry, location: "" }));
    const { unmount } = render(<ApplicationView {...props} profile={{ ...props.profile, experience, education }} />);
    expect(screen.queryByRole("switch", { name: "Locations" })).not.toBeInTheDocument();
    unmount();

    // A degree's place is enough (.scratch/education-locations).
    render(<ApplicationView {...props} profile={{ ...props.profile, experience, education: education.map((entry, index) => (index === 0 ? { ...entry, location: "Delft" } : entry)) }} />);
    expect(screen.getByRole("switch", { name: "Locations" })).toBeInTheDocument();
  });

  it("has a group order switch only while the profile has experience groups", async () => {
    const user = userEvent.setup();
    const { unmount } = render(<ApplicationView {...props} />);
    expect(screen.queryByRole("switch", { name: "Profile's group order" })).not.toBeInTheDocument();
    unmount();

    render(<ApplicationView {...props} profile={{ ...props.profile, skillGroups: [], skillTracks: [], experienceGroups: [{ id: "g1", name: "Design" }] }} />);
    const toggle = screen.getByRole("switch", { name: "Profile's group order" });
    expect(toggle).toHaveAttribute("aria-checked", "false");
    await user.click(toggle);
    expect(setProfileGroupOrder).toHaveBeenCalledWith({ id: "app-1", follow: true });
  });

  it("has a skills per company switch only while the profile has a company with several roles", async () => {
    const user = userEvent.setup();
    const { unmount } = render(<ApplicationView {...props} />);
    expect(screen.queryByRole("switch", { name: "Skills per company" })).not.toBeInTheDocument();
    unmount();

    const [first, ...rest] = props.profile.experience;
    render(<ApplicationView {...props} profile={{ ...props.profile, experience: [{ ...first, id: "lead" }, first, ...rest] }} />);
    const toggle = screen.getByRole("switch", { name: "Skills per company" });
    expect(toggle).toHaveAttribute("aria-checked", "false");
    await user.click(toggle);
    expect(setCompanySkills).toHaveBeenCalledWith({ id: "app-1", gather: true });
  });

  it("changes the resume's and cover letter's theme together from the Theme menu (#226)", async () => {
    const user = userEvent.setup();
    let answer: (result: { ok: true; data: null }) => void = () => {};
    vi.mocked(setApplicationTheme).mockImplementationOnce(() => new Promise((resolve) => (answer = resolve)));
    render(<ApplicationView {...props} />);
    expect(screen.queryByRole("switch", { name: "Sidebar layout" })).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Theme: Editorial" }));
    const menu = screen.getByRole("menu");
    expect(within(menu).getByRole("menuitemradio", { name: "Editorial" })).toHaveAttribute("aria-checked", "true");
    expect(within(menu).getByRole("menuitemradio", { name: "Modern base theme" })).toBeInTheDocument();
    expect(within(menu).getAllByRole("menuitemradio").map((item) => item.textContent).slice(-2)).toEqual(["Brief", "Mine"]);
    expect(within(menu).getByRole("separator")).toBeInTheDocument();

    // Shown in the new theme while it's saved: Modern has a sidebar, so its layout switch appears.
    await user.click(within(menu).getByRole("menuitemradio", { name: "Modern base theme" }));
    expect(setApplicationTheme).toHaveBeenCalledWith({ id: "app-1", themeId: "modern" });
    expect(screen.getByRole("button", { name: "Theme: Modern" })).toBeInTheDocument();
    expect(screen.getByRole("switch", { name: "Sidebar layout" })).toBeInTheDocument();
    await user.click(screen.getByRole("tab", { name: "Cover letter" }));
    expect(screen.getByRole("button", { name: "Theme: Modern" })).toBeInTheDocument();
    await act(async () => answer({ ok: true, data: null }));
  });

  it("doesn't save the theme the documents already have", async () => {
    const user = userEvent.setup();
    render(<ApplicationView {...props} initialTab="letter" />);
    await user.click(screen.getByRole("button", { name: "Theme: Editorial" }));
    await user.click(screen.getByRole("menuitemradio", { name: "Editorial" }));
    expect(setApplicationTheme).not.toHaveBeenCalled();
  });

  it("follows the theme's layout when the application says so", () => {
    render(
      <ApplicationView
        {...props}
        application={{ ...props.application, followThemeLayout: true }}
        resume={{ units: demoResumeUnits(), theme: theme("modern") }}
      />,
    );
    expect(screen.getByRole("switch", { name: "Sidebar layout" })).toHaveAttribute("aria-checked", "true");
    expect(within(screen.getByRole("article", { name: "Resume" })).getByText("Contact")).toBeInTheDocument();
  });

  it("lays out the cover letter with its word count", async () => {
    const user = userEvent.setup();
    render(<ApplicationView {...props} />);
    await user.click(screen.getByRole("tab", { name: "Cover letter" }));
    const letter = screen.getByRole("article", { name: "Cover letter" });
    expect(within(letter).getByText("28 September 2026")).toBeInTheDocument();
    expect(within(letter).getByText("Ledgerly · Hiring team")).toBeInTheDocument();
    expect(within(letter).getByText("Dear Ledgerly team,")).toBeInTheDocument();
    expect(screen.getByText(/^Cover letter · about \d+0 words$/)).toBeInTheDocument();
  });

  it("says so when a document is missing", () => {
    render(<ApplicationView {...props} resume={null} score={null} />);
    expect(screen.getByText("This application has no tailored resume.")).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "Job posting" })).toBeInTheDocument();
  });
});

describe("editing a unit (E8-3)", () => {
  it("gives every unit a focusable frame with its toolbar", () => {
    render(<ApplicationView {...props} />);
    expect(screen.getByText("Hover a section to edit or regenerate it")).toBeInTheDocument();
    const frame = screen.getByRole("group", { name: "Summary" });
    expect(frame).toHaveAttribute("tabindex", "0");
    expect(frame).toHaveAttribute("data-unit", "summary");
    expect(within(frame).getByRole("button", { name: "Edit" })).toBeInTheDocument();
    // Printed parts that aren't units, like the header, have none.
    expect(screen.getAllByRole("group")).toHaveLength(demoResumeUnits().length);
  });

  it("leaves a part of the resume out, with Undo on the toast (#217)", async () => {
    const user = userEvent.setup();
    render(<ApplicationView {...props} />);
    const frame = screen.getByRole("group", { name: "Summary" });
    expect(within(frame).getAllByRole("button").map((button) => button.textContent)).toEqual(["Edit", "Regenerate", "Ask AI", "Leave out", "To profile"]);
    await user.click(within(frame).getByRole("button", { name: "Leave out" }));
    expect(leaveOutUnit).toHaveBeenCalledWith({ id: "app-1", unitId: "summary" });
    expect(toast).toHaveBeenLastCalledWith("Left out: Summary.", { action: expect.objectContaining({ label: "Undo" }) });
    await act(async () => vi.mocked(toast).mock.lastCall?.[1]?.action?.onClick());
    expect(putBackTrimmed).toHaveBeenCalledWith({ id: "app-1", index: 2 });
    expect(toast).toHaveBeenLastCalledWith("Put back.");
  });

  it("keeps a publication as written: Edit and Leave out, no Regenerate or Ask AI (#218)", () => {
    render(<ApplicationView {...props} />);
    const publication = screen.getByRole("group", { name: /^Publication “Doe, J\./ });
    expect(within(publication).getAllByRole("button").map((button) => button.textContent)).toEqual(["Edit", "Leave out"]);
    expect(within(publication).getByText("Doe, J.").tagName).toBe("STRONG");
  });

  it("leaves nothing out of the cover letter", () => {
    render(<ApplicationView {...props} initialTab="letter" />);
    expect(screen.queryByRole("button", { name: "Leave out" })).not.toBeInTheDocument();
  });

  it("edits a role's skills with its bullets, sending them only when they changed", async () => {
    const user = userEvent.setup();
    const role = demoResumeUnits().find((unit) => unit.id.startsWith("experience:"))!;
    const before = unitSkills(role, props.profile)!;
    render(<ApplicationView {...props} />);
    await user.click(within(screen.getByRole("group", { name: role.label })).getByRole("button", { name: "Edit" }));
    const skills = screen.getByRole("textbox", { name: "Skills, separated by commas" });
    expect(skills).toHaveValue(before.join(", "));
    await user.clear(skills);
    await user.type(skills, "Figma, Kotlin");
    await user.click(screen.getByRole("button", { name: "Save" }));
    expect(saveUnit).toHaveBeenLastCalledWith(expect.objectContaining({ unitId: role.id, text: role.text, skills: ["Figma", " Kotlin"] }));

    await user.click(within(screen.getByRole("group", { name: "Summary" })).getByRole("button", { name: "Edit" }));
    expect(screen.queryByRole("textbox", { name: "Skills, separated by commas" })).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Save" }));
    expect(vi.mocked(saveUnit).mock.lastCall?.[0].skills).toBeUndefined();
  });

  it("swaps in a text box and saves what was written", async () => {
    const user = userEvent.setup();
    const { rerender } = render(<ApplicationView {...props} />);
    const frame = screen.getByRole("group", { name: "Summary" });
    await user.click(within(frame).getByRole("button", { name: "Edit" }));

    const box = screen.getByRole("textbox", { name: "Edit Summary" });
    expect(box).toHaveFocus();
    expect(box).toHaveValue(summary.text);
    await user.clear(box);
    await user.type(box, "Calm tools for complex work.");
    await user.click(screen.getByRole("button", { name: "Save" }));

    expect(saveUnit).toHaveBeenCalledWith({
      id: "app-1",
      document: "RESUME",
      unitId: "summary",
      text: "Calm tools for complex work.",
      expected: summary.text,
    });
    expect(screen.queryByRole("textbox", { name: /^Edit / })).not.toBeInTheDocument();
    // The action refreshes the page with the saved text.
    const units = demoResumeUnits().map((unit) => (unit.id === "summary" ? { ...unit, text: "Calm tools for complex work." } : unit));
    rerender(<ApplicationView {...props} resume={{ units, theme: theme("editorial") }} />);
    expect(screen.getByRole("group", { name: "Summary" })).toHaveTextContent("Calm tools for complex work.");
  });

  it("keeps a role's title line while its bullets are edited", async () => {
    const user = userEvent.setup();
    render(<ApplicationView {...props} />);
    const role = screen.getByRole("group", { name: "Studio Brik role" });
    await user.click(within(role).getByRole("button", { name: "Edit" }));
    expect(role).toHaveTextContent(/^UX Designer, Studio Brik/);
    expect(within(role).getByRole("textbox", { name: "Edit Studio Brik role" })).toHaveAccessibleDescription("One bullet per line");
  });

  it("cancels with Escape and keeps the text", async () => {
    const user = userEvent.setup();
    render(<ApplicationView {...props} />);
    await user.click(within(screen.getByRole("group", { name: "Summary" })).getByRole("button", { name: "Edit" }));
    await user.type(screen.getByRole("textbox", { name: "Edit Summary" }), " More.");
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("textbox", { name: /^Edit / })).not.toBeInTheDocument();
    expect(screen.getByRole("group", { name: "Summary" })).toHaveTextContent(summary.text);
    expect(saveUnit).not.toHaveBeenCalled();
  });

  it("keeps the editor open with the text when saving fails", async () => {
    const user = userEvent.setup();
    vi.mocked(saveUnit).mockResolvedValueOnce({ ok: false, error: "This part changed while you were editing it." });
    render(<ApplicationView {...props} />);
    await user.click(within(screen.getByRole("group", { name: "Summary" })).getByRole("button", { name: "Edit" }));
    await user.type(screen.getByRole("textbox", { name: "Edit Summary" }), " More.");
    await user.keyboard("{Control>}{Enter}{/Control}");

    // The save runs in a transition: wait for it to come back.
    await waitFor(() => expect(toast).toHaveBeenCalledWith("This part changed while you were editing it."));
    expect(screen.getByRole("textbox", { name: "Edit Summary" })).toHaveValue(`${summary.text} More.`);
    await waitFor(() => expect(screen.getByRole("button", { name: "Save" })).toBeEnabled());
  });

  it("glows for a moment after a save", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
      render(<ApplicationView {...props} />);
      const frame = screen.getByRole("group", { name: "Summary" });
      await user.click(within(frame).getByRole("button", { name: "Edit" }));
      await user.click(screen.getByRole("button", { name: "Save" }));
      expect(frame.className).toMatch(/flash/);
      act(() => vi.advanceTimersByTime(1700));
      expect(frame.className).not.toMatch(/flash/);
    } finally {
      vi.useRealTimers();
    }
  });

  it("marks details the fact guard couldn't back", async () => {
    const user = userEvent.setup();
    const units = demoResumeUnits().map((unit) => (unit.id === "summary" ? { ...unit, unverified: ["40%", "2019"] } : unit));
    render(<ApplicationView {...props} resume={{ units, theme: theme("editorial") }} />);
    const marker = screen.getByRole("button", { name: "Check this: “40%”, “2019”" });
    await user.click(marker);
    expect(screen.getByText(/I couldn't find “40%”, “2019” in your profile or the posting/)).toBeInTheDocument();
  });

  it("lets the user edit a flagged part from the warning", async () => {
    const user = userEvent.setup();
    const units = demoResumeUnits().map((unit) => (unit.id === "summary" ? { ...unit, unverified: ["40%"] } : unit));
    render(<ApplicationView {...props} resume={{ units, theme: theme("editorial") }} />);

    await user.click(screen.getByRole("button", { name: "Check this: “40%”" }));
    await user.click(screen.getByRole("button", { name: "Edit this part" }));

    expect(screen.getByRole("textbox", { name: "Edit Summary" })).toHaveValue(summary.text);
  });
});

describe("regenerating a unit (E8-4)", () => {
  const rewritten = { text: "A new summary.", unverified: undefined };
  const toastAction = () => vi.mocked(toast).mock.lastCall?.[1]?.action;

  it("dims the unit while it's rewritten and leaves the rest usable", async () => {
    const user = userEvent.setup();
    render(<ApplicationView {...props} />);
    const frame = screen.getByRole("group", { name: "Summary" });
    await user.click(within(frame).getByRole("button", { name: "Regenerate" }));

    expect(startRegenerating).toHaveBeenCalledWith({ id: "app-1", document: "RESUME", unitId: "summary" });
    expect(frame).toHaveAttribute("aria-busy", "true");
    expect(within(frame).getByText("Rewriting…")).toBeInTheDocument();
    expect(within(frame).queryByRole("button", { name: "Edit" })).not.toBeInTheDocument();
    expect(within(screen.getByRole("group", { name: "Skills" })).getByRole("button", { name: "Edit" })).toBeInTheDocument();
  });

  it("shows the new text with Undo on the toast", async () => {
    const user = userEvent.setup();
    render(<ApplicationView {...props} />);
    const frame = screen.getByRole("group", { name: "Summary" });
    await user.click(within(frame).getByRole("button", { name: "Regenerate" }));
    report({ status: "DONE", result: { outcome: "rewritten", previous: summary, unit: { ...summary, ...rewritten } } });

    expect(frame).not.toHaveAttribute("aria-busy");
    expect(router.refresh).toHaveBeenCalled();
    expect(frame.className).toMatch(/flash/);
    expect(toast).toHaveBeenLastCalledWith("Rewrote the summary.", { action: expect.objectContaining({ label: "Undo" }) });

    await act(async () => toastAction()?.onClick());
    expect(restoreUnit).toHaveBeenCalledWith({
      id: "app-1",
      document: "RESUME",
      unitId: "summary",
      text: summary.text,
      unverified: undefined,
      expected: "A new summary.",
    });
    expect(toast).toHaveBeenLastCalledWith("Put the summary back.");
  });

  it("keeps an edit made meanwhile", async () => {
    const user = userEvent.setup();
    render(<ApplicationView {...props} />);
    await user.click(within(screen.getByRole("group", { name: "Summary" })).getByRole("button", { name: "Regenerate" }));
    report({ status: "DONE", result: { outcome: "changed" } });
    expect(toast).toHaveBeenLastCalledWith("The summary changed while I was rewriting it, so I left your version.");
    expect(router.refresh).not.toHaveBeenCalled();
  });

  it("restores the unit on failure and offers Retry", async () => {
    const user = userEvent.setup();
    render(<ApplicationView {...props} />);
    const frame = screen.getByRole("group", { name: "Summary" });
    await user.click(within(frame).getByRole("button", { name: "Regenerate" }));
    report({ status: "FAILED", error: "The AI server didn't answer in time." });

    expect(frame).not.toHaveAttribute("aria-busy");
    expect(frame).toHaveTextContent(summary.text);
    expect(toast).toHaveBeenLastCalledWith("The AI server didn't answer in time.", { action: expect.objectContaining({ label: "Retry" }) });

    await act(async () => toastAction()?.onClick());
    expect(retry).toHaveBeenCalledWith({ id: "job-1" });
    expect(frame).toHaveAttribute("aria-busy", "true");
    expect(jobs.revisions.get("job-1")).toBe(1);
  });

  it("picks up a rewrite that was running before a reload", () => {
    render(<ApplicationView {...props} rewriting={[{ jobId: "job-7", document: "COVER_LETTER", unitId: "paragraph:2" }]} initialTab="letter" />);
    expect(screen.getByText("Rewriting…").closest("[data-unit]")).toHaveAttribute("data-unit", "paragraph:2");
  });

  it("points to Settings without an AI provider", async () => {
    const user = userEvent.setup();
    render(<ApplicationView {...props} aiReady={false} />);
    await user.click(within(screen.getByRole("group", { name: "Summary" })).getByRole("button", { name: "Regenerate" }));
    expect(startRegenerating).not.toHaveBeenCalled();
    expect(toast).toHaveBeenLastCalledWith("That needs an AI provider. Choose one in Settings → AI provider.", {
      action: expect.objectContaining({ label: "Open Settings" }),
    });
    toastAction()?.onClick();
    expect(router.push).toHaveBeenCalledWith("/settings?section=ai");
  });
});

describe("the Refine with AI panel (E8-5)", () => {
  const opening = {
    id: "m1",
    role: "AI" as const,
    text: "Here's what I tailored for Ledgerly:\n\n- Rewrote your summary\n- Wrote a warm cover letter\n\nNothing invented: every line comes from your profile.",
    targetUnit: null,
    opening: true,
    canUndo: false,
    undone: false,
  };
  const panel = () => screen.getByRole("complementary", { name: "Refine with AI" });
  const input = () => screen.getByRole("textbox", { name: "Ask for a change" });

  it("shows the conversation, with the opening list and its footnote", () => {
    render(
      <ApplicationView
        {...props}
        messages={[opening, { id: "m2", role: "USER", text: "Shorter please", targetUnit: "Summary", opening: false, canUndo: false, undone: false }]}
      />,
    );
    const log = within(panel()).getByRole("log", { name: "Conversation" });
    expect(within(log).getAllByRole("listitem").map((item) => item.textContent)).toEqual(["Rewrote your summary", "Wrote a warm cover letter"]);
    expect(within(log).getByText("Nothing invented: every line comes from your profile.")).toHaveClass("text-muted");
    expect(within(log).getByText("About: Summary")).toBeInTheDocument();
  });

  it("changes its subtitle and suggestions with the tab", async () => {
    const user = userEvent.setup();
    render(<ApplicationView {...props} />);
    expect(within(panel()).getByText(/^Ask for changes to your tailored resume/)).toBeInTheDocument();
    expect(within(panel()).getByRole("button", { name: "Make the summary shorter" })).toBeInTheDocument();
    await user.click(screen.getByRole("tab", { name: "Cover letter" }));
    expect(within(panel()).getByText(/^Ask for changes to your cover letter/)).toBeInTheDocument();
    expect(within(panel()).getByRole("button", { name: "Make it more formal" })).toBeInTheDocument();
    await user.click(screen.getByRole("tab", { name: /Job posting/ }));
    expect(within(panel()).getByText("Switch to the resume, cover letter or email to make changes.")).toBeInTheDocument();
    expect(within(panel()).queryByRole("button", { name: /Make/ })).not.toBeInTheDocument();
  });

  it("sends a suggestion about the document on screen, then thinks", async () => {
    const user = userEvent.setup();
    render(<ApplicationView {...props} />);
    await user.click(screen.getByRole("button", { name: "Make the summary shorter" }));
    expect(sendMessage).toHaveBeenCalledWith({ id: "app-1", text: "Make the summary shorter", viewing: "RESUME", target: null });
    expect(within(panel()).getByText("Thinking…")).toBeInTheDocument();
  });

  it("sends with Enter and starts a new line with Shift+Enter", async () => {
    const user = userEvent.setup();
    render(<ApplicationView {...props} />);
    await user.type(input(), "Sound more{Shift>}{Enter}{/Shift}confident");
    expect(input()).toHaveValue("Sound more\nconfident");
    await user.keyboard("{Enter}");
    expect(sendMessage).toHaveBeenCalledWith(expect.objectContaining({ text: "Sound more\nconfident" }));
    expect(input()).toHaveValue("");
  });

  it("asks about a unit picked with Ask AI", async () => {
    const user = userEvent.setup();
    render(<ApplicationView {...props} />);
    await user.click(within(screen.getByRole("group", { name: "Summary" })).getByRole("button", { name: "Ask AI" }));
    expect(input()).toHaveFocus();
    expect(input()).toHaveAttribute("placeholder", "What should change in the summary?");
    expect(within(panel()).getByText("About: Summary")).toBeInTheDocument();
    expect(screen.getByRole("group", { name: "Summary" }).className).toMatch(/asked/);

    await user.type(input(), "Mention payments{Enter}");
    expect(sendMessage).toHaveBeenCalledWith({
      id: "app-1",
      text: "Mention payments",
      viewing: "RESUME",
      target: { document: "RESUME", unitIds: ["summary"] },
    });
    expect(within(panel()).queryByRole("button", { name: "Stop asking about the summary" })).not.toBeInTheDocument();
    expect(screen.getByRole("group", { name: "Summary" }).className).not.toMatch(/asked/);
  });

  it("asks about all of an employer's roles together", async () => {
    const user = userEvent.setup();
    const profile = demoProfile();
    const [first, ...rest] = profile.experience;
    const promoted = { ...profile, experience: [{ ...first, id: "lead", role: "Lead Product Designer" }, first, ...rest] };
    const units = demoResumeUnits();
    const role = units.find((unit) => unit.id === `experience:${first.id}`)!;
    const resumeUnits = [...units.slice(0, units.indexOf(role)), { ...role, id: "experience:lead", text: "Led the team" }, ...units.slice(units.indexOf(role))];
    render(<ApplicationView {...props} profile={promoted} resume={{ ...props.resume!, units: resumeUnits }} />);

    const group = screen.getByRole("group", { name: `${role.label}s` });
    await user.click(within(group).getByRole("button", { name: "Ask AI about all roles" }));
    expect(within(panel()).getByText(`About: All 2 ${role.label}s`)).toBeInTheDocument();
    expect(group.className).toMatch(/asked/);

    await user.type(input(), "Condense them{Enter}");
    expect(sendMessage).toHaveBeenCalledWith(
      expect.objectContaining({ target: { document: "RESUME", unitIds: ["experience:lead", `experience:${first.id}`] } }),
    );
  });

  it("drops the picked unit with ×", async () => {
    const user = userEvent.setup();
    render(<ApplicationView {...props} />);
    await user.click(within(screen.getByRole("group", { name: "Summary" })).getByRole("button", { name: "Ask AI" }));
    await user.click(screen.getByRole("button", { name: "Stop asking about the summary" }));
    expect(input()).toHaveAttribute("placeholder", "Ask for a change, e.g. “sound more confident”");
    expect(screen.getByRole("group", { name: "Summary" }).className).not.toMatch(/asked/);
  });

  it("shows the reply's edits, switching to the document they're on", async () => {
    const user = userEvent.setup();
    render(<ApplicationView {...props} />);
    await user.type(input(), "Make the letter more formal{Enter}");
    report({ id: "reply-1", type: "refine", status: "DONE", result: { messageId: "m9", edited: [{ document: "COVER_LETTER", unitId: "paragraph:1" }] } });

    expect(router.refresh).toHaveBeenCalled();
    expect(within(panel()).queryByText("Thinking…")).not.toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "Cover letter" })).toHaveAttribute("aria-selected", "true");
    expect(screen.getByRole("group", { name: demoLetterUnits()[0].label }).className).toMatch(/flash/);
  });

  it("keeps the message in the box when it can't be sent", async () => {
    const user = userEvent.setup();
    vi.mocked(sendMessage).mockResolvedValueOnce({ ok: false, error: "I'm still working on your last message." });
    render(<ApplicationView {...props} />);
    await user.type(input(), "Shorter{Enter}");
    expect(toast).toHaveBeenCalledWith("I'm still working on your last message.");
    expect(input()).toHaveValue("Shorter");
  });

  it("offers Retry when the reply fails", async () => {
    const user = userEvent.setup();
    render(<ApplicationView {...props} />);
    await user.type(input(), "Shorter{Enter}");
    report({ id: "reply-1", type: "refine", status: "FAILED", error: "The AI server didn't answer in time." });
    expect(toast).toHaveBeenLastCalledWith("The AI server didn't answer in time.", { action: expect.objectContaining({ label: "Retry" }) });
    await act(async () => vi.mocked(toast).mock.lastCall?.[1]?.action?.onClick());
    expect(retry).toHaveBeenCalledWith({ id: "reply-1" });
    expect(within(panel()).getByText("Thinking…")).toBeInTheDocument();
  });

  it("keeps thinking about a reply started before a reload", () => {
    render(<ApplicationView {...props} refining="reply-7" />);
    expect(within(panel()).getByText("Thinking…")).toBeInTheDocument();
  });

  it("answers on the Job posting tab without the AI", async () => {
    const user = userEvent.setup();
    render(<ApplicationView {...props} aiReady={false} initialTab="posting" />);
    await user.type(input(), "Change the salary{Enter}");
    expect(sendMessage).toHaveBeenCalledWith({ id: "app-1", text: "Change the salary", viewing: null, target: null });
  });

  it("points to Settings without an AI provider", async () => {
    const user = userEvent.setup();
    render(<ApplicationView {...props} aiReady={false} />);
    expect(within(panel()).getByRole("link", { name: "Choose one in Settings" })).toHaveAttribute("href", "/settings?section=ai");
    await user.type(input(), "Shorter{Enter}");
    expect(sendMessage).not.toHaveBeenCalled();
    expect(input()).toHaveValue("Shorter");
  });
});

describe("undoing an AI change (E8-6)", () => {
  const replyWith = (extra: object) => ({
    id: "m3",
    role: "AI" as const,
    text: "Trimmed your summary.",
    targetUnit: null,
    opening: false,
    canUndo: true,
    undone: false,
    ...extra,
  });
  const log = () => screen.getByRole("log", { name: "Conversation" });

  it("offers Undo under a reply that changed something", () => {
    render(
      <ApplicationView
        {...props}
        messages={[replyWith({}), replyWith({ id: "m4", text: "Your profile doesn't mention that.", canUndo: false })]}
      />,
    );
    expect(within(log()).getAllByRole("button", { name: "Undo" })).toHaveLength(1);
  });

  it("puts the change back, marks the units and says Undone", async () => {
    const user = userEvent.setup();
    render(<ApplicationView {...props} messages={[replyWith({})]} />);
    await user.click(within(log()).getByRole("button", { name: "Undo" }));
    expect(undoMessage).toHaveBeenCalledWith({ id: "app-1", messageId: "m3" });
    expect(screen.getByRole("group", { name: "Summary" }).className).toMatch(/flash/);
  });

  it("stays Undone after a reload", () => {
    render(<ApplicationView {...props} messages={[replyWith({ undone: true })]} />);
    expect(within(log()).getByText("Undone")).toBeInTheDocument();
    expect(within(log()).queryByRole("button", { name: "Undo" })).not.toBeInTheDocument();
  });

  it("explains when it can't undo", async () => {
    const user = userEvent.setup();
    const why = "You've changed the summary since, so undoing this would overwrite that. Edit it by hand instead.";
    vi.mocked(undoMessage).mockResolvedValueOnce({ ok: false, error: why });
    render(<ApplicationView {...props} messages={[replyWith({})]} />);
    await user.click(within(log()).getByRole("button", { name: "Undo" }));
    await waitFor(() => expect(toast).toHaveBeenCalledWith(why));
    // Back once the action has finished.
    expect(await within(log()).findByRole("button", { name: "Undo" })).toBeInTheDocument();
  });
});

describe("clearing the chat", () => {
  const reply = { id: "m3", role: "AI" as const, text: "Trimmed your summary.", targetUnit: null, opening: false, canUndo: true, undone: false };
  const log = () => screen.getByRole("log", { name: "Conversation" });

  it("asks first, then empties the conversation", async () => {
    const user = userEvent.setup();
    // Held open: the conversation goes at once, before the server answers. Once it has, the page's
    // revalidated messages take over, which this test doesn't render.
    let answer!: (result: { ok: true; data: null }) => void;
    vi.mocked(clearChat).mockReturnValueOnce(new Promise((resolve) => (answer = resolve)));
    render(<ApplicationView {...props} messages={[reply]} />);
    await user.click(screen.getByRole("button", { name: "Clear chat" }));
    const dialog = screen.getByRole("alertdialog", { name: "Clear the chat?" });
    await user.click(within(dialog).getByRole("button", { name: "Clear chat" }));
    expect(clearChat).toHaveBeenCalledWith({ id: "app-1" });
    expect(within(log()).queryByText("Trimmed your summary.")).not.toBeInTheDocument();
    await act(async () => answer({ ok: true, data: null }));
  });

  it("keeps the conversation on Cancel", async () => {
    const user = userEvent.setup();
    render(<ApplicationView {...props} messages={[reply]} />);
    await user.click(screen.getByRole("button", { name: "Clear chat" }));
    await user.click(screen.getByRole("button", { name: "Cancel" }));
    expect(clearChat).not.toHaveBeenCalled();
    expect(within(log()).getByText("Trimmed your summary.")).toBeInTheDocument();
  });

  it("has nothing to clear in an empty chat", () => {
    render(<ApplicationView {...props} messages={[]} />);
    expect(screen.queryByRole("button", { name: "Clear chat" })).not.toBeInTheDocument();
  });

  it("brings the conversation back when it can't clear it", async () => {
    const user = userEvent.setup();
    const why = "I'm still working on your last message. Clear the chat when I'm done.";
    vi.mocked(clearChat).mockResolvedValueOnce({ ok: false, error: why });
    render(<ApplicationView {...props} messages={[reply]} />);
    await user.click(screen.getByRole("button", { name: "Clear chat" }));
    await user.click(within(screen.getByRole("alertdialog")).getByRole("button", { name: "Clear chat" }));
    await waitFor(() => expect(toast).toHaveBeenCalledWith(why));
    expect(await within(log()).findByText("Trimmed your summary.")).toBeInTheDocument();
  });
});

describe("the Job posting tab (E8-7)", () => {
  const requirements = [
    { text: "Strong prototyping skills in Figma", kind: "skill" as const, skill: "Figma", years: null, language: null },
    { text: "Experience with Kubernetes", kind: "skill" as const, skill: "Kubernetes", years: null, language: null },
  ];
  const match = {
    items: [
      { requirement: requirements[0].text, result: "covered" as const, skill: "Figma", experienceIds: ["e2"], note: "Used at Fieldnote" },
      { requirement: requirements[1].text, result: "gap" as const, skill: null, experienceIds: [], note: "Not in your profile" },
    ],
  };
  const open = (extra: Partial<ApplicationViewProps> = {}) =>
    render(<ApplicationView {...props} match={match} requirements={requirements} initialTab="posting" {...extra} />);

  it("shows how the profile matches, then the posting as pasted", () => {
    open();
    expect(screen.getByRole("heading", { name: "How you match" })).toBeInTheDocument();
    expect(screen.getByText("1 of 2 covered by your profile")).toBeInTheDocument();
    expect(within(screen.getByRole("list", { name: "Requirements" })).getAllByRole("listitem")).toHaveLength(2);
    expect(screen.getByRole("heading", { name: "Original posting" })).toBeInTheDocument();
    expect(screen.getByText(/^Ledgerly is hiring\./)).toHaveClass("whitespace-pre-wrap");
    expect(screen.getByText("Pasted 27 Sep")).toBeInTheDocument();
  });

  it("adds a missing skill to the profile", async () => {
    const user = userEvent.setup();
    open();
    await user.click(screen.getByRole("button", { name: "+ Add to profile" }));
    expect(addMatchSkill).toHaveBeenCalledWith({ id: "app-1", index: 1 });
    expect(toast).toHaveBeenCalledWith("Added “Kubernetes” to your skills. Attach it to a role under Experience to make it count.");
  });

  it("links to the saved posting in a new tab", () => {
    open({ posting: { ...props.posting, url: "https://jobs.ledgerly.com/senior-designer" } });
    const link = within(screen.getByRole("tabpanel")).getByRole("link", { name: "jobs.ledgerly.com/senior-designer (opens in a new tab)" });
    expect(link).toHaveAttribute("href", "https://jobs.ledgerly.com/senior-designer");
    expect(link).toHaveAttribute("target", "_blank");
    expect(link).toHaveAttribute("rel", "noopener noreferrer");
  });

  it("shows only the posting when it wasn't matched", () => {
    open({ match: null });
    expect(screen.queryByRole("heading", { name: "How you match" })).not.toBeInTheDocument();
    expect(within(screen.getByRole("tabpanel")).queryByRole("link", { name: /opens in a new tab/ })).not.toBeInTheDocument();
  });
});

describe("downloading PDFs (E8-8)", () => {
  const download = () => screen.getByRole("link", { name: "Download PDF" });

  it("downloads the document on screen, and the resume from the Job posting tab", async () => {
    const user = userEvent.setup();
    render(<ApplicationView {...props} />);
    expect(download()).toHaveAttribute("href", "/api/pdf?doc=resume&application=app-1");
    await user.click(screen.getByRole("tab", { name: "Cover letter" }));
    expect(download()).toHaveAttribute("href", "/api/pdf?doc=letter&application=app-1");
    await user.click(screen.getByRole("tab", { name: /Job posting/ }));
    expect(download()).toHaveAttribute("href", "/api/pdf?doc=resume&application=app-1");
  });

  it("isn't offered without documents", () => {
    render(<ApplicationView {...props} resume={null} letter={null} />);
    expect(screen.queryByRole("link", { name: "Download PDF" })).not.toBeInTheDocument();
  });
});

describe("notes and activity (E8-9)", () => {
  const activity = [
    { kind: "note" as const, id: "n1", body: "Called John.\nSecond round next week.", date: "3 Oct", edited: false },
    { kind: "status" as const, id: "e2", status: "INTERVIEW" as const, date: "3 Oct" },
    { kind: "note" as const, id: "n2", body: "Sent a thank-you.", date: "1 Oct", edited: true },
    { kind: "status" as const, id: "e1", status: "SENT" as const, date: "1 Oct" },
    { kind: "created" as const, id: "created" as const, date: "28 Sep" },
  ];
  const open = () => render(<ApplicationView {...props} activity={activity} initialTab="notes" />);
  const timeline = () => screen.getByRole("list", { name: "Notes and activity" });

  beforeEach(() => {
    vi.mocked(addNote).mockClear();
    vi.mocked(updateNote).mockClear();
    vi.mocked(deleteNote).mockClear();
    vi.mocked(restoreNote).mockClear();
  });

  it("has a Notes tab with the number of notes", () => {
    open();
    expect(screen.getByRole("tab", { name: "Notes · 2" })).toHaveAttribute("aria-selected", "true");
    expect(screen.getByText("Private and never sent to the AI")).toBeInTheDocument();
  });

  it("shows notes and status changes in one timeline, newest first", () => {
    open();
    const items = within(timeline()).getAllByRole("listitem");
    expect(items.map((item) => item.textContent)).toEqual([
      "Called John.\nSecond round next week.3 OctEditDelete",
      "Moved to Interview3 Oct",
      "Sent a thank-you.1 Oct · editedEditDelete",
      "Moved to Sent1 Oct",
      "Created28 Sep",
    ]);
  });

  it("adds a note", async () => {
    const user = userEvent.setup();
    open();
    await user.type(screen.getByLabelText("Add a note"), "Recruiter said salary is flexible.");
    await user.click(screen.getByRole("button", { name: "Add note" }));
    expect(addNote).toHaveBeenCalledWith({ id: "app-1", body: "Recruiter said salary is flexible." });
    expect(screen.getByLabelText("Add a note")).toHaveValue("");
  });

  it("edits a note in place", async () => {
    const user = userEvent.setup();
    open();
    await user.click(screen.getByRole("button", { name: "Edit the note from 1 Oct" }));
    const box = screen.getByRole("textbox", { name: "Edit note" });
    expect(box).toHaveFocus();
    await user.type(box, " And a follow-up.");
    await user.click(within(timeline()).getByRole("button", { name: "Save" }));
    expect(updateNote).toHaveBeenCalledWith({ id: "app-1", noteId: "n2", body: "Sent a thank-you. And a follow-up." });
  });

  it("deletes a note with Undo on the toast", async () => {
    const user = userEvent.setup();
    open();
    await user.click(screen.getByRole("button", { name: "Delete the note from 3 Oct" }));
    expect(deleteNote).toHaveBeenCalledWith({ id: "app-1", noteId: "n1" });
    expect(toast).toHaveBeenLastCalledWith("Note deleted.", { action: expect.objectContaining({ label: "Undo" }) });
    await act(async () => vi.mocked(toast).mock.lastCall?.[1]?.action?.onClick());
    expect(restoreNote).toHaveBeenCalledWith({
      id: "app-1",
      body: "Called John.",
      createdAt: "2026-10-03T13:00:00.000Z",
      updatedAt: "2026-10-03T13:00:00.000Z",
    });
  });

  it("keeps the refine panel to the documents", () => {
    open();
    expect(within(screen.getByRole("complementary", { name: "Refine with AI" })).getByText("Switch to the resume, cover letter or email to make changes.")).toBeInTheDocument();
  });
});

describe("one-page trimming on the Resume tab (E10-10)", () => {
  it("lists what was left out, each with Put back", async () => {
    const user = userEvent.setup();
    const trimmed = [
      { kind: "unit" as const, unit: { id: "experience:e3", label: "Studio Brik role", text: "Built things" }, index: 3 },
      { kind: "bullets" as const, unitId: "experience:e2", label: "Fieldnote role", lines: ["Ran research"] },
    ];
    render(<ApplicationView {...props} resume={{ units: demoResumeUnits(), theme: theme("editorial"), trimmed }} />);
    const note = screen.getByRole("note");
    expect(note).toHaveTextContent("Left out to fit the page limit:UX Designer role at Studio BrikPut back1 bullet from the Product Designer role at FieldnotePut back");
    await user.click(within(note).getByRole("button", { name: "Put back 1 bullet from the Product Designer role at Fieldnote" }));
    expect(putBackTrimmed).toHaveBeenCalledWith({ id: "app-1", index: 1 });
    expect(toast).toHaveBeenLastCalledWith("Put back. The resume may run over its page limit now.");
  });

  it("lists parts left out by hand with them, and says which the page limit left out (#217)", async () => {
    const user = userEvent.setup();
    const trimmed = [
      { kind: "unit" as const, unit: { id: "experience:e3", label: "Studio Brik role", text: "Built things" }, index: 3 },
      { kind: "unit" as const, unit: { id: "languages", label: "Languages", text: "Dutch: Native" }, index: 9, byHand: true as const },
    ];
    render(<ApplicationView {...props} resume={{ units: demoResumeUnits(), theme: theme("editorial"), trimmed }} />);
    const note = screen.getByRole("note");
    expect(note).toHaveTextContent("Left out of this resume:UX Designer role at Studio Brik · to fit the page limitPut backLanguagesPut back");
    await user.click(within(note).getByRole("button", { name: "Put back the Languages" }));
    expect(putBackTrimmed).toHaveBeenCalledWith({ id: "app-1", index: 1 });
    expect(toast).toHaveBeenLastCalledWith("Put back.");
  });

  it("says nothing when the resume has all the profile does", () => {
    // The demo resume keeps one of the two courses.
    render(<ApplicationView {...props} profile={{ ...props.profile, courses: props.profile.courses.slice(0, 1) }} />);
    expect(screen.queryByRole("note")).not.toBeInTheDocument();
  });
});

describe("what's in the profile but not on the resume", () => {
  const withAdded = {
    ...props.profile,
    skills: [...props.profile.skills, { id: "skill-new", name: "Kubernetes", groupId: null }],
  };

  it("lists an entry tailoring passed over, and adds it as the profile has it", async () => {
    const user = userEvent.setup();
    vi.mocked(addFromProfile).mockResolvedValueOnce({ ok: true, data: { unitId: "course:c2" } });
    render(<ApplicationView {...props} />);
    const note = screen.getByRole("note");
    expect(note).toHaveTextContent("In your profile, not on this resume:UX Writing WorkshopAdd");
    await user.click(within(note).getByRole("button", { name: "Add UX Writing Workshop to this resume" }));
    expect(addFromProfile).toHaveBeenCalledWith({ id: "app-1", key: "course:c2" });
    expect(toast).toHaveBeenLastCalledWith("Added as your profile has it. Regenerate it to tailor it to this job.");
  });

  it("lists a skill added to the profile since, under its section", async () => {
    const user = userEvent.setup();
    render(<ApplicationView {...props} profile={withAdded} />);
    const note = screen.getByRole("note");
    const skills = within(note).getByRole("button", { name: "Skills · 1" });
    await user.click(skills);
    await user.click(within(note).getByRole("button", { name: "Add Kubernetes to this resume" }));
    expect(addFromProfile).toHaveBeenCalledWith({ id: "app-1", key: "skill:skill-new" });
    expect(toast).toHaveBeenLastCalledWith("Added Kubernetes.");
  });

  it("keeps skills closed behind their count until asked for", async () => {
    const user = userEvent.setup();
    render(<ApplicationView {...props} profile={withAdded} />);
    const note = screen.getByRole("note");
    const skills = within(note).getByRole("button", { name: "Skills · 1" });
    expect(skills).toHaveAttribute("aria-expanded", "false");
    expect(within(note).queryByRole("button", { name: "Add Kubernetes to this resume" })).not.toBeInTheDocument();

    await user.click(skills);
    expect(skills).toHaveAttribute("aria-expanded", "true");
    expect(within(note).getByRole("button", { name: "Add Kubernetes to this resume" })).toBeInTheDocument();

    await user.click(skills);
    expect(skills).toHaveAttribute("aria-expanded", "false");
    expect(within(note).queryByRole("button", { name: "Add Kubernetes to this resume" })).not.toBeInTheDocument();
  });

  it("leaves languages and interests open", () => {
    render(<ApplicationView {...props} profile={{ ...props.profile, courses: props.profile.courses.slice(0, 1), interests: [...props.profile.interests, "Bouldering"] }} />);
    expect(screen.getByRole("note")).toHaveTextContent("Interests+ Bouldering");
  });

  it("lists it after what was left out, in the same note", () => {
    const trimmed = [{ kind: "unit" as const, unit: { id: "experience:e3", label: "Studio Brik role", text: "Built things" }, index: 3 }];
    render(<ApplicationView {...props} resume={{ units: demoResumeUnits().filter((unit) => unit.id !== "experience:e3"), theme: theme("editorial"), trimmed }} />);
    expect(screen.getByRole("note")).toHaveTextContent(/^Left out to fit the page limit:UX Designer role at Studio BrikPut backIn your profile, not on this resume:UX Writing WorkshopAdd$/);
  });

  it("says why it couldn't be added", async () => {
    const user = userEvent.setup();
    vi.mocked(addFromProfile).mockResolvedValueOnce({ ok: false, error: "That's on the resume already." });
    render(<ApplicationView {...props} />);
    await user.click(screen.getByRole("button", { name: "Add UX Writing Workshop to this resume" }));
    expect(toast).toHaveBeenLastCalledWith("That's on the resume already.");
  });
});

describe("version history (E8-10)", () => {
  const written = { id: "v1", cause: "WRITTEN" as const, detail: "", createdAt: "2026-09-29T08:05:00.000Z" };
  const refined = { id: "v2", cause: "REFINED" as const, detail: "Make it shorter", createdAt: "2026-09-29T09:10:00.000Z" };

  it("lists the versions with why and when, and says when there are none", async () => {
    const user = userEvent.setup();
    const { unmount } = render(<ApplicationView {...props} />);
    await user.click(screen.getAllByRole("button", { name: "History" })[0]);
    expect(await screen.findByText("No versions yet. The next AI change saves the first one.")).toBeInTheDocument();
    expect(listVersions).toHaveBeenCalledWith({ id: props.application.id, document: "RESUME" });
    unmount();

    vi.mocked(listVersions).mockResolvedValueOnce({ ok: true, data: [refined, written] });
    render(<ApplicationView {...props} />);
    await user.click(screen.getAllByRole("button", { name: "History" })[0]);
    const list = await screen.findByRole("list", { name: "Versions" });
    const items = within(list).getAllByRole("listitem");
    expect(items[0]).toHaveTextContent("Changed from the chat: “Make it shorter”");
    expect(items[0]).toHaveTextContent("· the newest");
    expect(items[1]).toHaveTextContent("Written by the AI");
  });

  it("shows an earlier version in place, restores it, or goes back", async () => {
    const user = userEvent.setup();
    vi.mocked(listVersions).mockResolvedValue({ ok: true, data: [written] });
    const older = demoResumeUnits().map((unit) => (unit.id === "summary" ? { ...unit, text: "An older summary." } : unit));
    vi.mocked(loadVersion).mockResolvedValue({ ok: true, data: { document: "RESUME", units: older } });
    render(<ApplicationView {...props} />);

    await user.click(screen.getAllByRole("button", { name: "History" })[0]);
    await user.click(await screen.findByRole("button", { name: /^Look at the version from/ }));
    expect(loadVersion).toHaveBeenCalledWith({ id: props.application.id, versionId: "v1" });
    expect(screen.getByRole("note")).toHaveTextContent("You're looking at the version from");
    expect(screen.getByRole("note")).toHaveTextContent("Written by the AI.");
    expect(screen.getByText("An older summary.")).toBeInTheDocument();
    // No editing tools on an earlier version.
    expect(screen.queryByRole("button", { name: "Regenerate" })).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Back to the current one" }));
    expect(screen.queryByText("An older summary.")).not.toBeInTheDocument();

    await user.click(screen.getAllByRole("button", { name: "History" })[0]);
    await user.click(await screen.findByRole("button", { name: /^Look at the version from/ }));
    await user.click(screen.getByRole("button", { name: "Restore this version" }));
    expect(restoreVersion).toHaveBeenCalledWith({ id: props.application.id, versionId: "v1" });
    expect(router.refresh).toHaveBeenCalled();
    expect(screen.queryByRole("button", { name: "Restore this version" })).not.toBeInTheDocument();
  });
});

describe("a cover letter written later", () => {
  it("offers to write one from the resume, then shows it", async () => {
    const user = userEvent.setup();
    const { rerender } = render(<ApplicationView {...props} initialTab="letter" letter={null} />);
    expect(screen.getByRole("heading", { name: "No cover letter yet" })).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Download PDF" })).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Write a cover letter" }));
    expect(startWritingLetter).toHaveBeenCalledWith({ id: "app-1" });
    expect(screen.getByRole("button", { name: "Writing your cover letter…" })).toHaveAttribute("aria-disabled", "true");

    report({ id: "letter-1", type: "write-letter", status: "DONE", result: { units: demoLetterUnits() } });
    expect(router.refresh).toHaveBeenCalled();
    expect(toast).toHaveBeenLastCalledWith("Wrote your cover letter. Refine it like the resume.");
    rerender(<ApplicationView {...props} initialTab="letter" />);
    expect(screen.getByRole("article", { name: "Cover letter" })).toBeInTheDocument();
  });

  it("keeps writing one started before a reload, and offers Retry when it fails", () => {
    render(<ApplicationView {...props} initialTab="letter" letter={null} writingLetter="letter-7" />);
    expect(screen.getByRole("button", { name: "Writing your cover letter…" })).toBeInTheDocument();
    report({ id: "letter-7", type: "write-letter", status: "FAILED", error: "The AI server didn't answer in time." });
    expect(screen.getByRole("button", { name: "Write a cover letter" })).toBeInTheDocument();
    expect(toast).toHaveBeenLastCalledWith("The AI server didn't answer in time.", { action: expect.objectContaining({ label: "Retry" }) });
  });
});

describe("the Email tab", () => {
  const email = [
    { id: "to", label: "Recipient", text: "John Doe <john@example.com>" },
    { id: "subject", label: "Subject", text: "Application: Senior Product Designer, Jane Doe" },
    { id: "body", label: "Message", text: "Dear John,\n\nI'd love to bring calm to Ledgerly's payments.\n\nWarm regards,\nJane Doe" },
  ];
  const toastAction = () => vi.mocked(toast).mock.lastCall?.[1]?.action;
  const panel = () => screen.getByRole("complementary", { name: "Refine with AI" });

  it("offers to write the email, then shows it", async () => {
    const user = userEvent.setup();
    const { rerender } = render(<ApplicationView {...props} initialTab="email" />);
    await user.click(screen.getByRole("button", { name: "Write the email" }));
    expect(startWritingEmail).toHaveBeenCalledWith({ id: "app-1" });
    expect(screen.getByRole("button", { name: "Writing the email…" })).toHaveAttribute("aria-disabled", "true");

    report({ id: "email-1", type: "write-email", status: "DONE", result: { units: email, previous: null } });
    expect(router.refresh).toHaveBeenCalled();
    // The first email just appears.
    expect(toast).not.toHaveBeenCalled();
    rerender(<ApplicationView {...props} initialTab="email" email={email} />);
    const article = screen.getByRole("article", { name: "Email" });
    expect(within(article).getByRole("group", { name: "Recipient" })).toHaveTextContent("John Doe <john@example.com>");
    expect(within(article).getByRole("group", { name: "Subject" })).toHaveTextContent("Application: Senior Product Designer, Jane Doe");
    expect(within(article).getByRole("group", { name: "Message" })).toHaveTextContent("I'd love to bring calm to Ledgerly's payments.");
  });

  it("points to Settings without an AI provider", async () => {
    const user = userEvent.setup();
    render(<ApplicationView {...props} initialTab="email" aiReady={false} />);
    await user.click(screen.getByRole("button", { name: "Write the email" }));
    expect(startWritingEmail).not.toHaveBeenCalled();
    expect(toast).toHaveBeenLastCalledWith("That needs an AI provider. Choose one in Settings → AI provider.", {
      action: expect.objectContaining({ label: "Open Settings" }),
    });
  });

  it("keeps writing one started before a reload", () => {
    render(<ApplicationView {...props} initialTab="email" writingEmail="email-7" />);
    expect(screen.getByRole("button", { name: "Writing the email…" })).toBeInTheDocument();
  });

  it("copies each part and opens the email in the mail app", async () => {
    const user = userEvent.setup();
    render(<ApplicationView {...props} initialTab="email" email={email} />);
    await user.click(screen.getByRole("button", { name: "Copy the recipient" }));
    expect(copyText).toHaveBeenLastCalledWith("John Doe <john@example.com>");
    await user.click(screen.getByRole("button", { name: "Copy the subject" }));
    expect(copyText).toHaveBeenLastCalledWith("Application: Senior Product Designer, Jane Doe");
    expect(toast).toHaveBeenLastCalledWith("Copied the subject.");
    await user.click(screen.getByRole("button", { name: "Copy message" }));
    expect(copyText).toHaveBeenLastCalledWith(email[2].text);

    const mailto = screen.getByRole("link", { name: "Open in mail app" }).getAttribute("href")!;
    expect(mailto).toMatch(/^mailto:john@example\.com\?subject=Application%3A%20Senior/);
    expect(mailto).toContain("body=Dear%20John%2C%0D%0A%0D%0AI'd%20love");
  });

  it("lists the resume and cover letter to attach, each with its download", () => {
    render(<ApplicationView {...props} initialTab="email" email={email} />);
    expect(screen.getByRole("link", { name: "Download Jane Doe – Ledgerly – Resume.pdf" })).toHaveAttribute(
      "href",
      "/api/pdf?doc=resume&application=app-1",
    );
    expect(screen.getByRole("link", { name: "Download Jane Doe – Ledgerly – Cover letter.pdf" })).toHaveAttribute(
      "href",
      "/api/pdf?doc=letter&application=app-1",
    );
  });

  it("says when the posting gives no address, and only edits the recipient", () => {
    render(<ApplicationView {...props} initialTab="email" email={[{ ...email[0], text: "" }, email[1], email[2]]} />);
    const recipient = screen.getByRole("group", { name: "Recipient" });
    expect(recipient).toHaveTextContent("The posting doesn't give an address. Edit to add one.");
    expect(within(recipient).getAllByRole("button").map((button) => button.textContent)).toEqual(["Edit"]);
    expect(screen.queryByRole("button", { name: "Copy the recipient" })).not.toBeInTheDocument();
    expect(within(screen.getByRole("group", { name: "Subject" })).getAllByRole("button").map((button) => button.textContent)).toEqual([
      "Edit",
      "Regenerate",
      "Ask AI",
    ]);
  });

  it("rewrites it, with Undo on the toast", async () => {
    const user = userEvent.setup();
    render(<ApplicationView {...props} initialTab="email" email={email} />);
    await user.click(screen.getByRole("button", { name: "Rewrite" }));
    expect(startWritingEmail).toHaveBeenCalledWith({ id: "app-1" });
    expect(screen.getByRole("article", { name: "Email" })).toHaveAttribute("aria-busy", "true");

    report({ id: "email-1", type: "write-email", status: "DONE", result: { units: email, previous: email } });
    expect(screen.getByRole("group", { name: "Message" }).className).toMatch(/flash/);
    expect(toast).toHaveBeenLastCalledWith("Rewrote the email.", { action: expect.objectContaining({ label: "Undo" }) });
    await act(async () => toastAction()?.onClick());
    expect(undoEmailRewrite).toHaveBeenCalledWith({ id: "app-1", jobId: "email-1" });
    expect(toast).toHaveBeenLastCalledWith("Put the email back.");
  });

  it("offers Retry when writing fails", async () => {
    const user = userEvent.setup();
    render(<ApplicationView {...props} initialTab="email" />);
    await user.click(screen.getByRole("button", { name: "Write the email" }));
    report({ id: "email-1", type: "write-email", status: "FAILED", error: "The AI server didn't answer in time." });
    expect(screen.getByRole("button", { name: "Write the email" })).toBeInTheDocument();
    expect(toast).toHaveBeenLastCalledWith("The AI server didn't answer in time.", { action: expect.objectContaining({ label: "Retry" }) });
    await act(async () => toastAction()?.onClick());
    expect(retry).toHaveBeenCalledWith({ id: "email-1" });
    expect(screen.getByRole("button", { name: "Writing the email…" })).toBeInTheDocument();
  });

  it("refines the email from the chat once there is one", async () => {
    const user = userEvent.setup();
    const { unmount } = render(<ApplicationView {...props} initialTab="email" />);
    expect(within(panel()).queryByRole("button", { name: "Shorter, under 100 words" })).not.toBeInTheDocument();
    unmount();

    render(<ApplicationView {...props} initialTab="email" email={email} />);
    expect(within(panel()).getByText(/^Ask for changes to your email/)).toBeInTheDocument();
    await user.click(within(panel()).getByRole("button", { name: "Shorter, under 100 words" }));
    expect(sendMessage).toHaveBeenCalledWith({ id: "app-1", text: "Shorter, under 100 words", viewing: "EMAIL", target: null });
  });

  it("switches to the email when a reply changed it", async () => {
    const user = userEvent.setup();
    render(<ApplicationView {...props} email={email} />);
    await user.type(screen.getByRole("textbox", { name: "Ask for a change" }), "Make the email shorter{Enter}");
    report({ id: "reply-1", type: "refine", status: "DONE", result: { messageId: "m9", edited: [{ document: "EMAIL", unitId: "body" }] } });
    expect(screen.getByRole("tab", { name: "Email" })).toHaveAttribute("aria-selected", "true");
    expect(screen.getByRole("group", { name: "Message" }).className).toMatch(/flash/);
  });

  it("has a history of its own", async () => {
    const user = userEvent.setup();
    render(<ApplicationView {...props} initialTab="email" email={email} />);
    await user.click(screen.getByRole("button", { name: "History" }));
    expect(await screen.findByRole("heading", { name: "History of the email" })).toBeInTheDocument();
    expect(listVersions).toHaveBeenLastCalledWith({ id: "app-1", document: "EMAIL" });
  });
});

describe("what's on the resume but not in the profile (.scratch/profile-backprop)", () => {
  const withUnits = (change: (units: ReturnType<typeof demoResumeUnits>) => void) => {
    const units = demoResumeUnits();
    change(units);
    return { units, theme: theme("editorial"), trimmed: [] };
  };
  const line = (id: string, text: string, unverified?: string[]) =>
    withUnits((units) => {
      const unit = units.find((entry) => entry.id === id)!;
      unit.text = text;
      if (unverified) unit.unverified = unverified;
    });

  it("stays closed behind its count, and adds one item with Undo on the toast", async () => {
    const user = userEvent.setup();
    render(<ApplicationView {...props} resume={line("skills", "Figma · Go")} />);
    const note = screen.getByRole("note");
    const toggle = within(note).getByRole("button", { name: /^On this resume, not in your profile · \d+$/ });
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    await user.click(toggle);
    await user.click(within(note).getByRole("button", { name: "Add Go in your profile" }));
    expect(addToProfile).toHaveBeenCalledWith({ id: "app-1", keys: ["skill:go"], confirmed: [], levels: {} });
    expect(toast).toHaveBeenLastCalledWith("Added Go to your profile.", { action: expect.objectContaining({ label: "Undo" }) });

    const [, options] = vi.mocked(toast).mock.lastCall as unknown as [string, { action: { onClick: () => void } }];
    await act(async () => options.action.onClick());
    expect(undoAddToProfile).toHaveBeenCalledWith({ undo: [{ kind: "removeSkills", ids: ["s9"] }] });
    expect(toast).toHaveBeenLastCalledWith("Undone.");
  });

  it("names the role a skill is attached to, and adds everything ready with Add all", async () => {
    const user = userEvent.setup();
    const role = props.profile.experience[0];
    const resume = withUnits((units) => {
      units.find((unit) => unit.id === "skills")!.text = "Go";
      units.find((unit) => unit.id === `experience:${role.id}`)!.skills = ["Kubernetes"];
    });
    render(<ApplicationView {...props} resume={resume} />);
    const note = screen.getByRole("note");
    await user.click(within(note).getByRole("button", { name: /^On this resume, not in your profile/ }));
    expect(within(note).getByRole("button", { name: `Add Kubernetes to your ${role.company} role in your profile` })).toBeInTheDocument();
    await user.click(within(note).getByRole("button", { name: "Add all 2 to your profile" }));
    expect(addToProfile).toHaveBeenLastCalledWith({ id: "app-1", keys: ["skill:go", `unit-skill:experience:${role.id}:kubernetes`], confirmed: [], levels: {} });
  });

  it("in strict mode, asks before adding what the fact guard marked, and leaves it out of Add all", async () => {
    const user = userEvent.setup();
    render(<ApplicationView {...props} resume={line("skills", "Go · Kubernetes", ["Kubernetes"])} />);
    const note = screen.getByRole("note");
    await user.click(within(note).getByRole("button", { name: /^On this resume, not in your profile/ }));
    expect(within(note).queryByRole("button", { name: /^Add all/ })).not.toBeInTheDocument();
    await user.click(within(note).getByRole("button", { name: "Add Kubernetes in your profile" }));
    expect(addToProfile).not.toHaveBeenCalled();
    await user.click(screen.getByRole("button", { name: "It's true, add it" }));
    expect(addToProfile).toHaveBeenCalledWith({ id: "app-1", keys: ["skill:kubernetes"], confirmed: ["skill:kubernetes"], levels: {} });
  });

  it("adds marked items at once when strict mode is off", async () => {
    const user = userEvent.setup();
    render(<ApplicationView {...props} strict={false} resume={line("skills", "Kubernetes", ["Kubernetes"])} />);
    const note = screen.getByRole("note");
    await user.click(within(note).getByRole("button", { name: /^On this resume, not in your profile/ }));
    await user.click(within(note).getByRole("button", { name: "Add Kubernetes in your profile" }));
    expect(addToProfile).toHaveBeenCalledWith({ id: "app-1", keys: ["skill:kubernetes"], confirmed: [], levels: {} });
  });

  it("asks for the level of a language the resume gives none", async () => {
    const user = userEvent.setup();
    render(<ApplicationView {...props} resume={line("languages", "Dutch: NATIVE · Polish")} />);
    const note = screen.getByRole("note");
    await user.click(within(note).getByRole("button", { name: /^On this resume, not in your profile/ }));
    await user.click(within(note).getByRole("button", { name: "Add Polish in your profile: pick your level" }));
    await user.click(await screen.findByRole("menuitem", { name: "Elementary (A2)" }));
    expect(addToProfile).toHaveBeenCalledWith({ id: "app-1", keys: ["language:pl"], confirmed: [], levels: { "language:pl": "A2" } });
  });

  it("leaves out interests when the resume isn't in the profile's language", () => {
    const resume = line("interests", "Escursionismo");
    const { unmount } = render(<ApplicationView {...props} application={{ ...props.application, language: "Italian" }} resume={resume} />);
    expect(screen.queryByRole("button", { name: /^On this resume, not in your profile/ })).not.toBeInTheDocument();
    unmount();
    render(<ApplicationView {...props} application={{ ...props.application, language: "Italian" }} resumeLanguage="Italian" resume={resume} />);
    expect(screen.getByRole("button", { name: "On this resume, not in your profile · 1" })).toBeInTheDocument();
  });
});

describe("To profile on a role (.scratch/profile-backprop)", () => {
  it("opens the dialog for a role the profile has, and not for other parts", async () => {
    const user = userEvent.setup();
    render(<ApplicationView {...props} />);
    const role = props.profile.experience[0];
    expect(screen.queryByRole("button", { name: /^Save points from the Summary/ })).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: `Save points from the ${role.company} role to your profile` }));
    expect(await screen.findByRole("dialog", { name: "Save points to your profile" })).toBeInTheDocument();
    expect(await screen.findByRole("textbox", { name: "Point 1" })).toHaveValue("Led the portal");
  });
});

describe("To profile on the other parts of a resume (.scratch/profile-backprop)", () => {
  const withText = (id: string, text: string) => {
    const units = demoResumeUnits();
    units.find((unit) => unit.id === id)!.text = text;
    return { units, theme: theme("editorial"), trimmed: [] };
  };

  it("shows on a line only while it has something the profile doesn't", async () => {
    const user = userEvent.setup();
    const { unmount } = render(<ApplicationView {...props} />);
    expect(screen.queryByRole("button", { name: "Save the Skills to your profile" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Save the Interests to your profile" })).not.toBeInTheDocument();
    unmount();

    const interests = demoResumeUnits().find((unit) => unit.id === "interests")!.text;
    render(<ApplicationView {...props} resume={withText("interests", `${interests} · Bouldering`)} />);
    await user.click(screen.getByRole("button", { name: "Save the Interests to your profile" }));
    const dialog = await screen.findByRole("dialog", { name: "Save interests to your profile" });
    expect(within(dialog).getByRole("checkbox", { name: "Bouldering" })).toBeChecked();
    await user.click(within(dialog).getByRole("button", { name: "Save to profile" }));
    expect(addToProfile).toHaveBeenCalledWith({ id: "app-1", keys: ["interest:bouldering"], confirmed: [], levels: {} });
  });

  it("in another language, offers interests to the profile chat only when there are more than the profile has", async () => {
    const user = userEvent.setup();
    const italian = { ...props.application, language: "Italian" };
    const translated = props.profile.interests.map((_, index) => `Interesse ${index}`);
    const { unmount } = render(<ApplicationView {...props} application={italian} resume={withText("interests", translated.join(" · "))} />);
    expect(screen.queryByRole("button", { name: "Save the Interests to your profile" })).not.toBeInTheDocument();
    unmount();

    render(<ApplicationView {...props} application={italian} resume={withText("interests", [...translated, "Arrampicata"].join(" · "))} />);
    await user.click(screen.getByRole("button", { name: "Save the Interests to your profile" }));
    expect(await screen.findByRole("link", { name: "Add with the profile chat" })).toHaveAttribute("href", "/profile?chat=app-1&from=interests");
  });

  it("leaves a summary in another language alone, since a translation always differs", () => {
    render(<ApplicationView {...props} application={{ ...props.application, language: "Italian" }} resume={withText("summary", "Designer per la sanità.")} />);
    expect(screen.queryByRole("button", { name: "Save the Summary to your profile" })).not.toBeInTheDocument();
  });

  it("shows on the summary only when it differs from the profile's", async () => {
    const user = userEvent.setup();
    const { unmount } = render(<ApplicationView {...props} resume={withText("summary", props.profile.basics.summary)} />);
    expect(screen.queryByRole("button", { name: "Save the Summary to your profile" })).not.toBeInTheDocument();
    unmount();

    render(<ApplicationView {...props} resume={withText("summary", "Designer for clinics.")} />);
    await user.click(screen.getByRole("button", { name: "Save the Summary to your profile" }));
    expect(await screen.findByRole("textbox", { name: "The summary to save" })).toHaveValue("Designer for clinics.");
  });
});

describe("a Refine reply that needs the profile (.scratch/profile-backprop)", () => {
  it("links to the profile chat from a declined reply only", () => {
    const messages = [
      { id: "m1", role: "USER" as const, text: "Say I know Kubernetes", targetUnit: null, opening: false, canUndo: false, undone: false },
      { id: "m2", role: "AI" as const, text: "Your profile doesn't mention Kubernetes yet.", targetUnit: null, opening: false, canUndo: false, undone: false, declined: true },
      { id: "m3", role: "AI" as const, text: "Sure.", targetUnit: null, opening: false, canUndo: false, undone: false },
    ];
    render(<ApplicationView {...props} messages={messages} />);
    const links = screen.getAllByRole("link", { name: "Add it to my profile" });
    expect(links).toHaveLength(1);
    expect(links[0]).toHaveAttribute("href", "/profile?chat=app-1&from=m2");
  });
});
