import { NextRequest, NextResponse } from "next/server";
import { requireActiveStaff } from "@/lib/server/auth";
import {
  checkStaffPermission,
  logAudit,
  paiseToRupees,
} from "@/lib/server/permissions";
import { getSupabaseAdmin } from "@/lib/server/supabase";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const auth = await requireActiveStaff(req);
  if (!auth) {
    return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
  }
  const { allowed, permissions } = await checkStaffPermission(
    auth.role,
    "canViewCustomers"
  );
  if (!allowed) {
    return NextResponse.json({ message: "Restricted" }, { status: 403 });
  }

  const showSpend =
    auth.role === "ADMIN" ||
    (permissions.canViewTotalSales && permissions.canViewPrices);

  const sb = getSupabaseAdmin();
  const { data, error } = await sb
    .from("Customer")
    .select(
      "*, orders:Order!Order_customerId_fkey(totalPaise, orderStatus), bills:Bill(totalPaise, isCancelled)"
    )
    .order("createdAt", { ascending: false });

  if (error) {
    return NextResponse.json({ message: error.message }, { status: 500 });
  }

  return NextResponse.json(
    (data ?? []).map((c) => {
      const orders = (c.orders ?? []) as Array<{
        totalPaise: number;
        orderStatus: string;
      }>;
      const bills = (c.bills ?? []) as Array<{
        totalPaise: number;
        isCancelled: boolean;
      }>;
      const spend =
        orders
          .filter((o) => o.orderStatus !== "CANCELLED")
          .reduce((s, o) => s + Number(o.totalPaise ?? 0), 0) +
        bills
          .filter((b) => !b.isCancelled)
          .reduce((s, b) => s + Number(b.totalPaise ?? 0), 0);

      return {
        id: c.id,
        name: c.name,
        phone: c.phone,
        email: (c as Record<string, unknown>).email ?? null,
        notes: (c as Record<string, unknown>).notes ?? null,
        visitsCount: orders.length + bills.length,
        totalSpend: showSpend ? paiseToRupees(spend) : null,
      };
    })
  );
}

export async function POST(req: NextRequest) {
  const auth = await requireActiveStaff(req);
  if (!auth) {
    return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
  }
  const { allowed, permissions } = await checkStaffPermission(
    auth.role,
    "canViewCustomers"
  );
  if (!allowed) {
    return NextResponse.json({ message: "Restricted" }, { status: 403 });
  }

  const body = (await req.json()) as {
    name?: string;
    phone?: string;
    email?: string;
    notes?: string;
  };
  const cleanPhone = (body.phone ?? "").replace(/\D/g, "").slice(-10);
  if (!body.name?.trim() || cleanPhone.length !== 10) {
    return NextResponse.json(
      { message: "Customer name and valid 10-digit phone number are required" },
      { status: 400 }
    );
  }

  const sb = getSupabaseAdmin();
  const payload: Record<string, unknown> = {
    name: body.name.trim(),
    phone: cleanPhone,
  };
  if (body.email !== undefined) payload.email = body.email.trim() || null;
  if (body.notes !== undefined) payload.notes = body.notes.trim() || null;

  let { data: created, error } = await sb
    .from("Customer")
    .insert(payload)
    .select("*")
    .single();

  // Fallback gracefully if migration 005 optional columns haven't been run yet
  if (error && (error.message.includes("email") || error.message.includes("notes"))) {
    ({ data: created, error } = await sb
      .from("Customer")
      .insert({ name: body.name.trim(), phone: cleanPhone })
      .select("*")
      .single());
  }

  if (error || !created) {
    return NextResponse.json(
      { message: error?.message ?? "Failed to create customer (phone may already exist)" },
      { status: 400 }
    );
  }

  await logAudit(auth.sub, "CREATE_CUSTOMER", "Customer", created.id);
  const showSpend =
    auth.role === "ADMIN" ||
    (permissions.canViewTotalSales && permissions.canViewPrices);

  return NextResponse.json(
    {
      id: created.id,
      name: created.name,
      phone: created.phone,
      email: (created as Record<string, unknown>).email ?? null,
      notes: (created as Record<string, unknown>).notes ?? null,
      visitsCount: 0,
      totalSpend: showSpend ? 0 : null,
    },
    { status: 201 }
  );
}
