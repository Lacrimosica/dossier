import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { FADE_MS, GIVE_UP_MS, pageChangeStarted, pageProgress, pageShown, SHOW_AFTER_MS, skeletonShown } from "./page-progress";

const phase = () => pageProgress().phase;

beforeEach(() => {
  vi.useFakeTimers();
  pageShown("/");
});
afterEach(() => {
  pageShown(null);
  vi.runAllTimers();
  vi.useRealTimers();
});

describe("page progress", () => {
  it("loads until the new address is on screen, then fills and goes", () => {
    pageChangeStarted("/jobs");
    expect(phase()).toBe("idle");
    vi.advanceTimersByTime(SHOW_AFTER_MS);
    expect(phase()).toBe("loading");
    pageShown("/jobs");
    expect(phase()).toBe("done");
    vi.advanceTimersByTime(FADE_MS);
    expect(phase()).toBe("idle");
  });

  it("shows nothing for a quick change", () => {
    pageChangeStarted("/jobs");
    vi.advanceTimersByTime(SHOW_AFTER_MS - 1);
    pageShown("/jobs");
    vi.advanceTimersByTime(GIVE_UP_MS);
    expect(phase()).toBe("idle");
  });

  it("carries on while a skeleton stands in for the screen", () => {
    pageChangeStarted("/jobs");
    const gone = skeletonShown();
    pageShown("/jobs");
    vi.advanceTimersByTime(SHOW_AFTER_MS);
    expect(phase()).toBe("loading");
    gone();
    expect(phase()).toBe("done");
  });

  it("keeps one bar when another page is chosen on the way", () => {
    pageChangeStarted("/jobs");
    vi.advanceTimersByTime(SHOW_AFTER_MS);
    const { run } = pageProgress();
    pageChangeStarted("/inbox");
    vi.advanceTimersByTime(SHOW_AFTER_MS);
    expect(pageProgress()).toEqual({ phase: "loading", run });
  });

  it("ignores a jump within the page, and ends when you go back to where you are", () => {
    pageShown("/settings?section=ai");
    pageChangeStarted("/settings?section=ai#keys");
    vi.advanceTimersByTime(SHOW_AFTER_MS);
    expect(phase()).toBe("idle");
    pageChangeStarted("/jobs");
    vi.advanceTimersByTime(SHOW_AFTER_MS);
    pageChangeStarted("/settings?section=ai");
    expect(phase()).toBe("done");
  });

  it("starts a new bar when a change begins while the last one fades", () => {
    pageChangeStarted("/jobs");
    vi.advanceTimersByTime(SHOW_AFTER_MS);
    pageShown("/jobs");
    pageChangeStarted("/inbox");
    vi.advanceTimersByTime(FADE_MS);
    expect(phase()).toBe("loading");
  });

  it("gives up on a change that never lands", () => {
    pageChangeStarted("/calendar");
    vi.advanceTimersByTime(GIVE_UP_MS);
    expect(phase()).toBe("done");
  });
});
