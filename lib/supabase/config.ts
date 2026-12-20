/**
 * Shared Supabase configuration helpers.
 * Public browser config strictly reads NEXT_PUBLIC_* env vars and NEVER falls back to service keys.
 */

export function getPublicSupabaseConfig(): {
  url: string;
  anonKey: string;
  enabled: boolean;
} {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() || "";
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim() || "";
  return {
    url,
    anonKey,
    enabled: Boolean(url && anonKey),
  };
}

export function getServerSupabaseConfig(): {
  url: string;
  anonKey: string;
  serviceRoleKey: string;
  enabled: boolean;
} {
  const url =
    process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() ||
    process.env.SUPABASE_URL?.trim() ||
    "";
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim() || "";
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() || "";

  return {
    url,
    anonKey,
    serviceRoleKey,
    enabled: Boolean(url && (anonKey || serviceRoleKey)),
  };
}
