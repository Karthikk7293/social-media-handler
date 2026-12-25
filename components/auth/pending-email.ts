"use client";

import { useSyncExternalStore } from "react";

/**
 * The address someone just signed up with or asked a reset link for, kept
 * in this tab's sessionStorage (never in the URL, never sent anywhere), so
 * /check-email can say where the link went and "send again" knows the
 * address. Gone when the tab closes.
 */
const KEY = "smh:pending-email";

export function rememberPendingEmail(email: string): void {
  try {
    const value = email.trim().toLowerCase();
    if (value) window.sessionStorage.setItem(KEY, value.slice(0, 254));
  } catch {
    // Storage off (private mode, settings): the page asks for the address instead.
  }
}

function read(): string | null {
  try {
    return window.sessionStorage.getItem(KEY);
  } catch {
    return null;
  }
}

const subscribe = () => () => {};

/** The remembered address, or null (also during the server render and hydration). */
export function usePendingEmail(): string | null {
  return useSyncExternalStore(subscribe, read, () => null);
}
