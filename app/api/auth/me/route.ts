import { NextResponse } from "next/server";
import { getServerAuthUser } from "@/lib/supabase/server";

export async function GET() {
  const user = await getServerAuthUser();
  if (!user) {
    return NextResponse.json({ authenticated: false, user: null });
  }
  return NextResponse.json({
    authenticated: true,
    user,
  });
}
