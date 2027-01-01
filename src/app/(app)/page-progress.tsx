"use client";

import { usePathname, useSearchParams } from "next/navigation";
import { useEffect, useSyncExternalStore } from "react";

import { cn } from "@/lib/cn";
import { pageProgress, pageShown, serverPageProgress, subscribePageProgress } from "@/lib/page-progress";

/**
 * A thin bar along the top of the window while the next page loads. How far
 * along a page is can't be known, so the bar runs quickly at first and ever
 * slower towards the end, and only fills up once the page is there. Without
 * motion, it's a still line for as long as the page takes.
 */
export function PageProgressBar() {
  const pathname = usePathname();
  const query = useSearchParams().toString();
  const { phase, run } = useSyncExternalStore(subscribePageProgress, pageProgress, serverPageProgress);

  // After the skeleton's layout effect, so a page that arrives as a skeleton isn't taken for finished.
  useEffect(() => pageShown(query ? `${pathname}?${query}` : pathname), [pathname, query]);
  useEffect(() => () => pageShown(null), []);

  if (phase === "idle") return null;
  const done = phase === "done";
  return (
    <div
      key={run}
      role="progressbar"
      aria-label="Loading the page"
      className={cn("pointer-events-none fixed inset-x-0 top-0 z-50 h-[3px] transition-opacity duration-200", done && "opacity-0 delay-200")}
    >
      <div
        className={cn(
          "h-full origin-left bg-primary motion-safe:transition-transform",
          done
            ? "scale-x-100 duration-200 ease-out"
            : "motion-safe:scale-x-90 motion-safe:duration-[12s] motion-safe:ease-[cubic-bezier(0.05,0.7,0.1,1)] motion-safe:starting:scale-x-0",
        )}
      />
    </div>
  );
}
