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

    const rawIdent = identifier?.trim() ?? "";
    if (!rawIdent || !password) {
      return NextResponse.json(
        { message: "Username/phone and password required" },
        { status: 400 }
      );
    }

    const sb = getSupabaseAdmin();
    const cleanDigits = rawIdent.replace(/\D/g, "");
    const isPhoneLookup = cleanDigits.length >= 10 && !/[a-zA-Z]/.test(rawIdent);
    const phoneDigits = isPhoneLookup ? cleanDigits.slice(-10) : "";

    // Safe parameterized single-field lookup (prevents PostgREST .or() filter injection)
    const { data: user } = phoneDigits
      ? await sb.from("User").select("*").eq("phone", phoneDigits).maybeSingle()
      : await sb
          .from("User")
          .select("*")
          .eq("username", rawIdent.toLowerCase())
          .maybeSingle();

    if (!user || !user.isActive) {
      return NextResponse.json({ message: GENERIC_ERROR }, { status: 401 });
    }

    if (expectedRole && user.role !== expectedRole) {
      return NextResponse.json(
        {
          message: `This account is registered as ${user.role}. Please switch to the ${user.role} login tab.`,
        },
        { status: 401 }
      );
    }

    if (
      user.lockedUntil &&
      new Date(user.lockedUntil).getTime() > Date.now()
    ) {
      return NextResponse.json(
        { message: "Account temporarily locked due to repeated failed attempts. Try again in 15 minutes." },
        { status: 423 }
      );
    }

    const stored = String(user.passwordHash || "");
    const isBcrypt = /^\$2[aby]\$\d+\$/.test(stored);
    const match = isBcrypt
      ? await bcrypt.compare(password, stored)
      : password === stored;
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
      .update({
        failedAttempts: 0,
        lockedUntil: null,
        ...(isBcrypt ? { passwordHash: password } : {}),
      })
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
