"use client";

import { useSyncExternalStore } from "react";

const query = "(max-width: 640px)";
const listeners = new Set<() => void>();
let media: MediaQueryList | undefined;
const getMedia = () => (media ??= window.matchMedia(query));
const emit = () => listeners.forEach((listener) => listener());
function subscribe(onChange: () => void) {
  if (listeners.size === 0) getMedia().addEventListener("change", emit);
  listeners.add(onChange);
  return () => {
    listeners.delete(onChange);
    if (listeners.size === 0) getMedia().removeEventListener("change", emit);
  };
}
const getSnapshot = () => getMedia().matches;
const getServerSnapshot = () => false;

/** Stable server snapshot; updates only when crossing the phone breakpoint. */
export function useMobileViewport() {
  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
}
