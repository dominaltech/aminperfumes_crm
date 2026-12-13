import { NextRequest, NextResponse } from "next/server";
import { requireActiveStaff } from "@/lib/server/auth";
import { checkStaffPermission, logAudit } from "@/lib/server/permissions";
import { getSupabaseAdmin } from "@/lib/server/supabase";

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireActiveStaff(req);
  if (!auth) {
    return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
  }
  const { allowed } = await checkStaffPermission(auth.role, "canViewCustomers");
  if (!allowed) {
    return NextResponse.json({ message: "Restricted" }, { status: 403 });
  }

  const { id } = await context.params;
  const body = (await req.json()) as {
    name?: string;
    phone?: string;
    email?: string | null;
    notes?: string | null;
  };

  const patch: Record<string, unknown> = { updatedAt: new Date().toISOString() };
  if (body.name !== undefined) {
    if (!body.name.trim()) {
      return NextResponse.json({ message: "Name cannot be empty" }, { status: 400 });
    }
    patch.name = body.name.trim();
  }
  if (body.phone !== undefined) {
    const cleanPhone = body.phone.replace(/\D/g, "").slice(-10);
    if (cleanPhone.length !== 10) {
      return NextResponse.json(
        { message: "Phone must be 10 digits" },
        { status: 400 }
      );
    }
    patch.phone = cleanPhone;
  }
  if (body.email !== undefined) patch.email = body.email?.trim() || null;
  if (body.notes !== undefined) patch.notes = body.notes?.trim() || null;

  const sb = getSupabaseAdmin();
  let { data: updated, error } = await sb
    .from("Customer")
    .update(patch)
    .eq("id", id)
    .select("*")
    .single();

  if (error && (error.message.includes("email") || error.message.includes("notes"))) {
    const { email: _e, notes: _n, ...safePatch } = patch;
    void _e;
    void _n;
    ({ data: updated, error } = await sb
      .from("Customer")
      .update(safePatch)
      .eq("id", id)
      .select("*")
      .single());
  }

  if (error || !updated) {
    return NextResponse.json(
      { message: error?.message ?? "Failed to update customer" },
      { status: 400 }
    );
  }

  await logAudit(auth.sub, "UPDATE_CUSTOMER", "Customer", id);
  return NextResponse.json(updated);
}

export async function DELETE(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireActiveStaff(req);
  if (!auth) {
    return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
  }
  if (auth.role !== "ADMIN") {
    return NextResponse.json(
      { message: "Only Admin can delete customer profiles" },
      { status: 403 }
    );
  }

  const { id } = await context.params;
  const sb = getSupabaseAdmin();

  const [{ count: ordCount }, { count: billCount }] = await Promise.all([
    sb.from("Order").select("id", { count: "exact", head: true }).eq("customerId", id),
    sb.from("Bill").select("id", { count: "exact", head: true }).eq("customerId", id),
  ]);

  if ((ordCount ?? 0) > 0 || (billCount ?? 0) > 0) {
    return NextResponse.json(
      { message: "Cannot delete customer with existing bills or online orders." },
      { status: 409 }
    );
  }

  const { error } = await sb.from("Customer").delete().eq("id", id);
  if (error) {
    return NextResponse.json({ message: error.message }, { status: 400 });
  }

  await logAudit(auth.sub, "DELETE_CUSTOMER", "Customer", id);
  return NextResponse.json({ ok: true });
}

