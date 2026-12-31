import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { toast } from "@/components/toast";
import type { ComparedPart, PartSide } from "@/lib/resume-compare";

import { mergeResume } from "./actions";
import { CompareScreen } from "./compare-screen";

const router = vi.hoisted(() => ({ replace: vi.fn(), refresh: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => router, usePathname: () => "/applications/a/compare" }));
vi.mock("../actions", () => ({ restoreVersion: vi.fn(async () => ({ ok: true, data: null })) }));
vi.mock("./actions", () => ({ mergeResume: vi.fn(async ({ takes }: { takes: { unitId: string }[] }) => ({ ok: true, data: { before: "v1", taken: takes.map((take) => take.unitId) } })) }));
vi.mock("@/components/toast", () => ({ toast: vi.fn(), toastResult: (result: unknown) => result }));

const side = (text: string, changed = false): PartSide => ({ title: "", place: "", skills: [], lines: [[{ text, changed }]] });
const parts: ComparedPart[] = [
  { unitId: "headline", name: "Headline", status: "same", here: side("Designer"), there: side("Designer"), pieces: [] },
  { unitId: "summary", name: "Summary", status: "different", here: side("Mine", true), there: side("Theirs", true), pieces: [] },
  { unitId: "experience:e", name: "Lead at Northwind", status: "different", here: side("Led"), there: side("Built", true), pieces: [{ text: "Built", similar: true }] },
  { unitId: "interests", name: "Interests", status: "only-here", here: side("Chess"), there: null, pieces: [] },
];
const app = (id: string) => ({ id, title: `Title ${id}`, company: `Company ${id}`, language: "English" });
const show = (props: Partial<Parameters<typeof CompareScreen>[0]> = {}) => render(<CompareScreen here={app("a")} there={app("b")} others={[app("b"), app("c")]} parts={parts} {...props} />);

beforeEach(() => vi.clearAllMocks());

describe("Compare resumes (.scratch/resume-compare)", () => {
  it("asks for the other resume first", async () => {
    show({ there: null, parts: null });
    expect(screen.queryByRole("link", { name: "Swap" })).not.toBeInTheDocument();
    await userEvent.selectOptions(screen.getByLabelText("Take parts from"), "c");
    expect(router.replace).toHaveBeenCalledWith("/applications/a/compare?with=c");
  });

  it("shows what differs, and everything when asked", async () => {
    show();
    expect(screen.queryByRole("listitem", { name: "Headline" })).not.toBeInTheDocument();
    // Nothing to take where only this resume has it.
    const interests = screen.getByRole("listitem", { name: "Interests" });
    expect(within(interests).queryByRole("button")).not.toBeInTheDocument();
    expect(within(interests).getByText("Not on this resume.")).toBeVisible();
    await userEvent.click(screen.getByRole("radio", { name: "Everything" }));
    expect(screen.getByRole("listitem", { name: "Headline" })).toBeVisible();
  });

  it("takes one point, the ticked parts or all of them", async () => {
    show();
    await userEvent.click(screen.getByRole("button", { name: "+ Built (you have a similar point)" }));
    expect(mergeResume).toHaveBeenLastCalledWith({ id: "a", from: "b", takes: [{ unitId: "experience:e", pieces: ["Built"] }] });
    await userEvent.click(await screen.findByRole("button", { name: "Take selected" }));
    expect(toast).toHaveBeenLastCalledWith("Tick the parts to take first.");
    await userEvent.click(screen.getByRole("checkbox", { name: "Summary" }));
    await userEvent.click(screen.getByRole("button", { name: "Take 1 part" }));
    expect(mergeResume).toHaveBeenLastCalledWith({ id: "a", from: "b", takes: [{ unitId: "summary" }] });
    await userEvent.click(await screen.findByRole("checkbox", { name: "Select all 2" }));
    await userEvent.click(screen.getByRole("button", { name: "Take 2 parts" }));
    expect(mergeResume).toHaveBeenLastCalledWith({ id: "a", from: "b", takes: [{ unitId: "summary" }, { unitId: "experience:e" }] });
  });
});
