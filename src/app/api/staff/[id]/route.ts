import bcrypt from "bcryptjs";
import { NextRequest, NextResponse } from "next/server";
import { getAuthStaff } from "@/lib/server/auth";
import { logAudit } from "@/lib/server/permissions";
import { getSupabaseAdmin } from "@/lib/server/supabase";

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = getAuthStaff(req);
  if (!auth || auth.role !== "ADMIN") {
    return NextResponse.json({ message: "Admin only" }, { status: 403 });
  }

  try {
    const { id } = await context.params;
    const body = (await req.json()) as {
      name?: string;
      username?: string;
      phone?: string;
      password?: string;
      isActive?: boolean;
    };

    const sb = getSupabaseAdmin();
    const { data: target, error: findErr } = await sb
      .from("User")
      .select("id, name, username, phone, role, isActive")
      .eq("id", id)
      .maybeSingle();

    if (findErr || !target) {
      return NextResponse.json(
        { message: "Staff account not found" },
        { status: 404 }
      );
    }

    const updates: Record<string, unknown> = {
      updatedAt: new Date().toISOString(),
    };

    if (body.name !== undefined) {
      const cleanName = body.name.trim();
      if (!cleanName) {
        return NextResponse.json(
          { message: "Name cannot be empty" },
          { status: 400 }
        );
      }
      updates.name = cleanName;
    }

    if (body.username !== undefined) {
      const cleanUsername = body.username.trim().toLowerCase();
      if (!/^[a-z0-9._-]{3,40}$/.test(cleanUsername)) {
        return NextResponse.json(
          {
            message:
              "Login ID must be 3-40 characters (letters, numbers, dot, underscore, or hyphen)",
          },
          { status: 400 }
        );
      }
      if (cleanUsername !== target.username) {
        const { data: conflictUser } = await sb
          .from("User")
          .select("id")
          .eq("username", cleanUsername)
          .neq("id", id)
          .maybeSingle();
        if (conflictUser) {
          return NextResponse.json(
            { message: "This Login ID is already used by another account" },
            { status: 409 }
          );
        }
      }
      updates.username = cleanUsername;
    }

    if (body.phone !== undefined) {
      const cleanPhone = body.phone.replace(/\D/g, "").slice(-10);
      if (cleanPhone.length !== 10) {
        return NextResponse.json(
          { message: "Mobile number must be 10 digits" },
          { status: 400 }
        );
      }
      if (cleanPhone !== target.phone) {
        const { data: conflictPhone } = await sb
          .from("User")
          .select("id")
          .eq("phone", cleanPhone)
          .neq("id", id)
          .maybeSingle();
        if (conflictPhone) {
          return NextResponse.json(
            { message: "This mobile number is already used by another account" },
            { status: 409 }
          );
        }
      }
      updates.phone = cleanPhone;
    }

    if (body.password !== undefined && body.password !== "") {
      if (body.password.length < 6) {
        return NextResponse.json(
          { message: "Password must be at least 6 characters" },
          { status: 400 }
        );
      }
      updates.passwordHash = await bcrypt.hash(body.password, 12);
      updates.failedAttempts = 0;
      updates.lockedUntil = null;
    }

    if (typeof body.isActive === "boolean") {
      if (id === auth.sub && !body.isActive) {
        return NextResponse.json(
          { message: "You cannot deactivate your own active Admin account" },
          { status: 400 }
        );
      }
      updates.isActive = body.isActive;
    }

    const { data: updated, error } = await sb
      .from("User")
      .update(updates)
      .eq("id", id)
      .select("id, name, username, phone, role, isActive, createdAt")
      .single();

    if (error || !updated) {
      return NextResponse.json(
        { message: error?.message || "Failed to update credentials" },
        { status: 400 }
      );
    }

    await logAudit(auth.sub, "UPDATE_STAFF_CREDENTIALS", "User", id, {
      updatedFields: Object.keys(updates).filter(
        (k) => !["passwordHash", "updatedAt", "failedAttempts", "lockedUntil"].includes(k)
      ),
      passwordChanged: Boolean(updates.passwordHash),
    });

    return NextResponse.json({ ok: true, user: updated });
  } catch (err) {
    return NextResponse.json(
      {
        message:
          err instanceof Error ? err.message : "Failed to update credentials",
      },
      { status: 500 }
    );
  }
}

