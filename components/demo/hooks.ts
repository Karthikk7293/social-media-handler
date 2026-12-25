"use client";

import { useEffect, useRef, useState, useSyncExternalStore, type RefObject } from "react";

/*
 * Shared by the interactive demo's four stops. React 19's lint rules forbid setting state
 * directly in an effect body, so these hooks only set state from observer and timer callbacks.
 */

const REDUCE = "(prefers-reduced-motion: reduce)";
function onMotionChange(callback: () => void) {
  const query = window.matchMedia(REDUCE);
  query.addEventListener("change", callback);
  return () => query.removeEventListener("change", callback);
}

/** True when the visitor asked for less motion. Always false on the server. */
export function useReducedMotion(): boolean {
  return useSyncExternalStore(
    onMotionChange,
    () => window.matchMedia(REDUCE).matches,
    () => false,
  );
}

/**
 * Becomes true the first time the element is at least `threshold` visible, and stays true.
 * Without IntersectionObserver it turns true straight away.
 */
export function useInView<T extends Element>(
  options: { threshold?: number; rootMargin?: string } = {},
): readonly [RefObject<T | null>, boolean] {
  const { threshold = 0.35, rootMargin = "0px 0px -10% 0px" } = options;
  const ref = useRef<T | null>(null);
  const [inView, setInView] = useState(false);
  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    if (typeof IntersectionObserver === "undefined") {
      const id = window.setTimeout(() => setInView(true), 0);
      return () => window.clearTimeout(id);
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setInView(true);
          observer.disconnect();
        }
      },
      { threshold, rootMargin },
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, [threshold, rootMargin]);
  return [ref, inView] as const;
}

/**
 * Plays a timeline of steps. `delays` are the gaps in milliseconds before step 1, step 2, …
 * (keep the array a module constant so it doesn't restart on every render). Each new `runId`
 * above 0 starts again from step 0; 0 means "not started". Returns the current step,
 * 0 … delays.length. With `skipToEnd`, a run jumps straight to the last step (reduced motion).
 * The step is stored with the run it belongs to, so a new run reads 0 from its very first render
 * instead of showing the previous run's last step for a frame.
 */
export function useTimeline(delays: readonly number[], runId: number, skipToEnd = false): number {
  const [state, setState] = useState({ run: 0, step: 0 });
  useEffect(() => {
    if (runId === 0) return;
    const timers: number[] = [];
    if (skipToEnd) {
      timers.push(window.setTimeout(() => setState({ run: runId, step: delays.length }), 0));
    } else {
      let at = 0;
      delays.forEach((ms, index) => {
        at += ms;
        timers.push(window.setTimeout(() => setState({ run: runId, step: index + 1 }), at));
      });
    }
    return () => timers.forEach((id) => window.clearTimeout(id));
  }, [delays, runId, skipToEnd]);
  return state.run === runId ? state.step : 0;
}
