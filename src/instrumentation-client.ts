import { pageChangeStarted } from "@/lib/page-progress";

/**
 * Next.js calls this for every change of page, whether from a link, the code
 * or the back button, so the progress bar needs no wiring in each of them.
 */
export function onRouterTransitionStart(url: string) {
  pageChangeStarted(url);
}
