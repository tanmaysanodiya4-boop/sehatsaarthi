"use client";

import { useSyncExternalStore } from "react";

export interface PremiumState {
  signedIn: boolean;
  role?: string;
  active: boolean;
  expiresAt: string | null;
  /** Instant doctor calls left this month. Null without Premium. */
  callsLeft: number | null;
}

const KEY = "sehat_premium";
const GUEST: PremiumState = { signedIn: false, active: false, expiresAt: null, callsLeft: null };
const listeners = new Set<() => void>();
let state: PremiumState | null = null;
let request = 0;

/** Remembers only yes or no, so a member never sees "buy Premium" flash while the page loads. The server still decides. */
function wasPremium(): boolean {
  try {
    return localStorage.getItem(KEY) === "1";
  } catch {
    return false;
  }
}

function set(next: PremiumState) {
  state = next;
  try {
    if (next.active) localStorage.setItem(KEY, "1");
    else localStorage.removeItem(KEY);
  } catch {
    // Private mode: only the first paint is affected.
  }
  listeners.forEach((l) => l());
}

/** Asks the server again. Only the newest answer counts; a failed request keeps what we knew. */
export async function refreshPremium(): Promise<void> {
  const mine = ++request;
  const next = await fetch("/api/business/premium", { cache: "no-store" })
    .then((r) => (r.ok ? (r.json() as Promise<PremiumState>) : null))
    .catch(() => null);
  if (mine !== request) return;
  if (next) set(next);
  else if (!state) set(GUEST);
}

/** Signed out: no request needed. */
export function clearPremium() {
  request++;
  set(GUEST);
}

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
};

/** `state` is null until the server has answered. `isPremium` is what the page should look like right now. */
export function usePremium(): { state: PremiumState | null; isPremium: boolean } {
  const current = useSyncExternalStore(subscribe, () => state, () => null);
  const isPremium = useSyncExternalStore(subscribe, () => (state ? state.active : wasPremium()), () => false);
  return { state: current, isPremium };
}
