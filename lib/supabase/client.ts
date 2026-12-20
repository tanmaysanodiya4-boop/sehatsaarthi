"use client";

import { createBrowserClient } from "@supabase/ssr";
import { getPublicSupabaseConfig } from "./config";

/**
 * Browser Supabase client for optional Realtime subscriptions and client auth.
 * Returns null gracefully if NEXT_PUBLIC_SUPABASE_URL / ANON_KEY are omitted,
 * allowing polling fallbacks and Guest Mode to continue working without errors.
 */
export function createBrowserSupabaseClient() {
  const { url, anonKey, enabled } = getPublicSupabaseConfig();
  if (!enabled) return null;
  return createBrowserClient(url, anonKey);
}
