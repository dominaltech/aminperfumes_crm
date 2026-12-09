import { NextRequest, NextResponse } from "next/server";
import {
  getRefreshSecret,
  issueStaffTokens,
  verifyJwt,
} from "@/lib/server/auth";
import { getSupabaseAdmin } from "@/lib/server/supabase";
import { StaffRole } from "@/lib/types";

export async function POST(req: NextRequest) {
  try {
    const { refreshToken } = (await req.json()) as { refreshToken?: string };
    if (!refreshToken) {
      return NextResponse.json(
        { message: "Refresh token required" },
        { status: 400 }
      );
    }
    const decoded = verifyJwt(refreshToken, getRefreshSecret());
    if (!decoded || decoded.type !== "staff") {
      return NextResponse.json({ message: "Invalid token" }, { status: 401 });
    }

    const sb = getSupabaseAdmin();
    const { data: user } = await sb
      .from("User")
      .select("id, role, isActive")
      .eq("id", decoded.sub)
      .maybeSingle();

    if (!user || !user.isActive) {
      return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
    }
    return NextResponse.json(issueStaffTokens(user.id, user.role as StaffRole));
  } catch {
    return NextResponse.json({ message: "Refresh failed" }, { status: 401 });
  }
}

