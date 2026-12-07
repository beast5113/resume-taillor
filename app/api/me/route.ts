import { NextRequest, NextResponse } from "next/server";
// Bearer token or web cookie: the browser extensions call this with their token.
import { requireAnyAuth } from "@/lib/auth";
import { supabase } from "@/lib/supabase";

export async function GET(request: NextRequest) {
  const session = await requireAnyAuth(request);
  if (!session) return NextResponse.json({ message: "Unauthorized" }, { status: 401 });

  const { data } = await supabase
    .from("team_users")
    .select("name")
    .eq("id", session.userId)
    .maybeSingle();

  return NextResponse.json({
    userId: session.userId,
    role: session.role,
    name: data?.name ?? "",
  });
}
