import { NextRequest, NextResponse } from "next/server";
import { cookies } from "next/headers";
import { getServerSupabaseConfig } from "@/lib/supabase/config";
import {
  createSsrSupabaseClient,
  SEHAT_ACCESS_COOKIE,
  SEHAT_REFRESH_COOKIE,
} from "@/lib/supabase/server";

export async function POST(req: NextRequest) {
  let everywhere = false;
  try {
    const body = (await req.json()) as { everywhere?: boolean };
    everywhere = body.everywhere === true;
  } catch {
    // Allow empty POST body
  }

  const { url, anonKey, serviceRoleKey } = getServerSupabaseConfig();
  const apiKey = anonKey || serviceRoleKey;
  const cookieStore = await cookies();
  const accessToken = cookieStore.get(SEHAT_ACCESS_COOKIE)?.value;

  if (anonKey) {
    try {
      const ssr = await createSsrSupabaseClient();
      await ssr?.auth.signOut({ scope: everywhere ? "global" : "local" });
    } catch {
      // Proceed to clear cookies cleanly
    }
  }

  if (url && apiKey && accessToken) {
    try {
      await fetch(
        `${url.replace(/\/$/, "")}/auth/v1/logout?scope=${
          everywhere ? "global" : "local"
        }`,
        {
          method: "POST",
          headers: {
            apikey: apiKey,
            Authorization: `Bearer ${accessToken}`,
          },
        }
      );
    } catch {
      // Ignore network errors while clearing session cookies locally
    }
  }

  const response = NextResponse.json({ ok: true, everywhere });
  response.cookies.delete(SEHAT_ACCESS_COOKIE);
  response.cookies.delete(SEHAT_REFRESH_COOKIE);

  // Clear any standard sb-* auth cookies cleanly
  for (const c of cookieStore.getAll()) {
    if (c.name.startsWith("sb-")) {
      response.cookies.delete(c.name);
    }
  }

  return response;
}
