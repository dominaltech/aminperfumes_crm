import bcrypt from "bcryptjs";
import { NextRequest, NextResponse } from "next/server";
import { getAuthStaff } from "@/lib/server/auth";
import { logAudit } from "@/lib/server/permissions";
import { getSupabaseAdmin } from "@/lib/server/supabase";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const auth = getAuthStaff(req);
  if (!auth || auth.role !== "ADMIN") {
    return NextResponse.json({ message: "Admin only" }, { status: 403 });
  }

  const sb = getSupabaseAdmin();
  const { data: users, error } = await sb
    .from("User")
    .select("id, name, username, phone, role, isActive, createdAt")
    .in("role", ["ADMIN", "MANAGER", "HELPER"])
    .order("role", { ascending: true })
    .order("createdAt", { ascending: true });

  if (error) {
    return NextResponse.json({ message: error.message }, { status: 500 });
  }

  return NextResponse.json(users ?? []);
}

export async function POST(req: NextRequest) {
  const auth = getAuthStaff(req);
  if (!auth || auth.role !== "ADMIN") {
    return NextResponse.json({ message: "Admin only" }, { status: 403 });
  }

  try {
    const body = (await req.json()) as {
      name?: string;
      username?: string;
      phone?: string;
      password?: string;
      role?: "MANAGER" | "HELPER" | "ADMIN";
    };

    const name = body.name?.trim() ?? "";
    const cleanPhone = (body.phone ?? "").replace(/\D/g, "").slice(-10);
    const username =
      body.username?.trim().toLowerCase() ||
      (cleanPhone ? `mgr.${cleanPhone}` : "");
    const password = body.password ?? "";
    const targetRole =
      body.role === "ADMIN" || body.role === "HELPER" ? body.role : "MANAGER";

    if (!name) {
      return NextResponse.json(
        { message: "Full name is required" },
        { status: 400 }
      );
    }
    if (!/^[a-z0-9._-]{3,40}$/.test(username)) {
      return NextResponse.json(
        {
          message:
            "Login ID must be 3-40 characters (letters, numbers, dot, underscore, or hyphen)",
        },
        { status: 400 }
      );
    }
    if (cleanPhone.length !== 10) {
      return NextResponse.json(
        { message: "Valid 10-digit mobile number is required" },
        { status: 400 }
      );
    }
    if (password.length < 6) {
      return NextResponse.json(
        { message: "Password must be at least 6 characters" },
        { status: 400 }
      );
    }

    const sb = getSupabaseAdmin();
    const { data: conflict } = await sb
      .from("User")
      .select("id")
      .or(`username.eq.${username},phone.eq.${cleanPhone}`)
      .limit(1)
      .maybeSingle();

    if (conflict) {
      return NextResponse.json(
        { message: "Login ID or mobile number already exists" },
        { status: 409 }
      );
    }

    const passwordHash = await bcrypt.hash(password, 12);
    const { data: created, error } = await sb
      .from("User")
      .insert({
        name,
        username,
        phone: cleanPhone,
        passwordHash,
        role: targetRole,
        isActive: true,
      })
      .select("id, name, username, phone, role, isActive, createdAt")
      .single();

    if (error || !created) {
      return NextResponse.json(
        { message: error?.message || "Could not create staff account" },
        { status: 400 }
      );
    }

    await logAudit(auth.sub, "CREATE_STAFF_ACCOUNT", "User", created.id, {
      username,
      role: targetRole,
    });

    return NextResponse.json(created, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      {
        message:
          err instanceof Error ? err.message : "Failed to create staff account",
      },
      { status: 500 }
    );
  }
}

