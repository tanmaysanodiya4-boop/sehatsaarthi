import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import {
  getServerAuthUser,
  refreshAuthTokens,
  setAuthCookies,
  SEHAT_ACCESS_COOKIE,
  SEHAT_REFRESH_COOKIE,
  authCookieOptions,
} from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export async function GET() {
  const user = await getServerAuthUser();
  if (user) {
    return NextResponse.json({ authenticated: true, user });
  }

  // Access token expired? Use the refresh token so the user stays signed in.
  const cookieStore = await cookies();
  const refreshToken = cookieStore.get(SEHAT_REFRESH_COOKIE)?.value;
  if (refreshToken) {
    const tokens = await refreshAuthTokens(refreshToken);
    if (tokens) {
      const refreshed = await getServerAuthUser(tokens.accessToken);
      if (refreshed) {
        const response = NextResponse.json({ authenticated: true, user: refreshed, refreshed: true });
        setAuthCookies(response, tokens);
        return response;
      }
    }
    // Refresh token no longer valid: clear the stale cookies.
    const response = NextResponse.json({ authenticated: false, user: null, expired: true });
    response.cookies.set(SEHAT_ACCESS_COOKIE, "", authCookieOptions(0));
    response.cookies.set(SEHAT_REFRESH_COOKIE, "", authCookieOptions(0));
    return response;
  }

  return NextResponse.json({ authenticated: false, user: null });
}
