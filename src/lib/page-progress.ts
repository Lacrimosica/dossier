/**
 * Follows one change of page at a time, for the bar at the top of the window
 * (src/app/(app)/page-progress.tsx). Next.js says when a change starts
 * (src/instrumentation-client.ts), but not when it's over, so that is worked
 * out here: once the new address is on screen and no loading skeleton is.
 */

export type PageProgress = {
  /** "done" lasts for the moment in which the bar fills up and fades. */
  phase: "idle" | "loading" | "done";
  /** Counts the bars shown, so each one starts from empty. */
  run: number;
};

/** A change quicker than this shows no bar, which would only flicker. */
export const SHOW_AFTER_MS = 100;
/** How long the full bar takes to fade; matches the transitions in page-progress.tsx. */
export const FADE_MS = 400;
/**
 * A change that never lands (one that redirects back to the same address, say)
 * must not leave the bar up for good. Long, since the development server can
 * take a while to build a page the first time.
 */
export const GIVE_UP_MS = 60_000;

const IDLE: PageProgress = { phase: "idle", run: 0 };

let progress = IDLE;
/** The address on screen, as path and query; null until the signed-in shell is up. */
let shown: string | null = null;
/** Started, and its address isn't on screen yet. */
let travelling = false;
/** Started, and not finished: the address may have landed with a skeleton in place of the screen. */
let active = false;
let skeletons = 0;
let showTimer: ReturnType<typeof setTimeout> | undefined;
let giveUpTimer: ReturnType<typeof setTimeout> | undefined;
let fadeTimer: ReturnType<typeof setTimeout> | undefined;
const listeners = new Set<() => void>();

function set(next: PageProgress) {
  progress = next;
  for (const listener of listeners) listener();
}

function finish() {
  active = false;
  travelling = false;
  clearTimeout(showTimer);
  clearTimeout(giveUpTimer);
  if (progress.phase !== "loading") return;
  set({ ...progress, phase: "done" });
  fadeTimer = setTimeout(() => set({ ...progress, phase: "idle" }), FADE_MS);
}

function finishIfReady() {
  if (active && !travelling && skeletons === 0) finish();
}

/** A change of page started, by a link, the code, or the browser's back and forward. */
export function pageChangeStarted(url: string) {
  if (shown === null) return;
  const { pathname, search } = new URL(url, window.location.href);
  // Back to where you already are (a jump within the page, or a change of mind): nothing to wait for.
  if (pathname + search === shown) {
    travelling = false;
    finishIfReady();
    return;
  }
  travelling = true;
  clearTimeout(giveUpTimer);
  giveUpTimer = setTimeout(finish, GIVE_UP_MS);
  // Another click on the way: the same bar carries on.
  if (active) return;
  active = true;
  showTimer = setTimeout(() => {
    clearTimeout(fadeTimer);
    set({ phase: "loading", run: progress.run + 1 });
  }, SHOW_AFTER_MS);
}

/** The address on screen changed, or the signed-in shell appeared (or left, with null). */
export function pageShown(address: string | null) {
  shown = address;
  travelling = false;
  if (address === null) finish();
  else finishIfReady();
}

/** A loading skeleton is standing in for the screen. Returns what to call when it goes. */
export function skeletonShown(): () => void {
  skeletons += 1;
  return () => {
    skeletons -= 1;
    finishIfReady();
  };
}

export const subscribePageProgress = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};
export const pageProgress = () => progress;
export const serverPageProgress = () => IDLE;
