"use client";

import { useLayoutEffect } from "react";

import { skeletonShown } from "@/lib/page-progress";

/** Keeps the progress bar going for as long as the skeleton it sits in is on screen. */
export function SkeletonSignal() {
  useLayoutEffect(skeletonShown, []);
  return null;
}
