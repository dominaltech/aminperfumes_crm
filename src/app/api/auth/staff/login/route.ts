import bcrypt from "bcryptjs";
import { NextRequest, NextResponse } from "next/server";
import { issueStaffTokens } from "@/lib/server/auth";
import { getPermissionsForStaffRole } from "@/lib/server/permissions";
import { getSupabaseAdmin } from "@/lib/server/supabase";
import { StaffRole } from "@/lib/types";

const GENERIC_ERROR = "Invalid credentials. Please check and try again.";

export async function POST(req: NextRequest) {
  try {
    const { identifier, password, expectedRole } = (await req.json()) as {
      identifier?: string;
      password?: string;
      expectedRole?: "ADMIN" | "MANAGER";
    };

    if (!identifier?.trim() || !password) {
      return NextResponse.json(
        { message: "Username/phone and password required" },
        { status: 400 }
      );
    }

    const sb = getSupabaseAdmin();
    const ident = identifier.trim();
    const { data: user } = await sb
      .from("User")
      .select("*")
      .or(`username.eq.${ident},phone.eq.${ident}`)
      .maybeSingle();

    if (!user || !user.isActive) {
      return NextResponse.json({ message: GENERIC_ERROR }, { status: 401 });
    }

    if (expectedRole && user.role !== expectedRole) {
      return NextResponse.json(
        {
          message: `This account is not registered as ${expectedRole}. Please switch login tab.`,
        },
        { status: 401 }
      );
    }

    if (
      user.lockedUntil &&
      new Date(user.lockedUntil).getTime() > Date.now()
    ) {
      return NextResponse.json({ message: GENERIC_ERROR }, { status: 401 });
    }

    const match = await bcrypt.compare(password, user.passwordHash);
    if (!match) {
      const nextAttempts = Number(user.failedAttempts ?? 0) + 1;
      await sb
        .from("User")
        .update({
          failedAttempts: nextAttempts,
          lockedUntil:
            nextAttempts >= 5
              ? new Date(Date.now() + 15 * 60 * 1000).toISOString()
              : null,
        })
        .eq("id", user.id);
      return NextResponse.json({ message: GENERIC_ERROR }, { status: 401 });
    }

    await sb
      .from("User")
      .update({ failedAttempts: 0, lockedUntil: null })
      .eq("id", user.id);

    const role = user.role as StaffRole;
    const tokens = issueStaffTokens(user.id, role);
    const managerPermissions = await getPermissionsForStaffRole(role);

    return NextResponse.json({
      ...tokens,
      user: {
        id: user.id,
        name: user.name,
        username: user.username,
        phone: user.phone,
        role,
      },
      managerPermissions,
    });
  } catch (err) {
    return NextResponse.json(
      { message: err instanceof Error ? err.message : "Login failed" },
      { status: 500 }
    );
  }
}

