import { act, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { ScreenSkeleton } from "@/components/screen-skeleton";
import { onRouterTransitionStart } from "@/instrumentation-client";
import { FADE_MS, SHOW_AFTER_MS } from "@/lib/page-progress";

import { PageProgressBar } from "./page-progress";

let pathname = "/";
let query = "";
vi.mock("next/navigation", () => ({ usePathname: () => pathname, useSearchParams: () => new URLSearchParams(query) }));

const bar = () => screen.queryByRole("progressbar", { name: "Loading the page" });
const wait = (ms: number) => act(() => vi.advanceTimersByTime(ms));

beforeEach(() => {
  vi.useFakeTimers();
  pathname = "/";
  query = "";
});
afterEach(() => vi.useRealTimers());

it("shows from the click until the screen replaces its skeleton", () => {
  const { rerender } = render(<PageProgressBar />);
  expect(bar()).toBeNull();

  act(() => onRouterTransitionStart("/applications?view=board"));
  wait(SHOW_AFTER_MS);
  expect(bar()).toBeInTheDocument();

  pathname = "/applications";
  query = "view=board";
  rerender(<><PageProgressBar /><ScreenSkeleton label="Loading…" variant="list" /></>);
  wait(FADE_MS);
  expect(bar()).toBeInTheDocument();

  rerender(<PageProgressBar />);
  wait(FADE_MS);
  expect(bar()).toBeNull();
});
