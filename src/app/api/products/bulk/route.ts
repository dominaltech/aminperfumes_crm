import { NextRequest, NextResponse } from "next/server";
import { requireActiveStaff } from "@/lib/server/auth";
import { checkStaffPermission } from "@/lib/server/permissions";
import { createProductRecord, CreateProductInput } from "@/lib/server/products";
import { getSupabaseAdmin } from "@/lib/server/supabase";

export async function POST(req: NextRequest) {
  const auth = await requireActiveStaff(req);
  if (!auth) {
    return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
  }
  const { allowed, permissions } = await checkStaffPermission(
    auth.role,
    "canManageProducts"
  );
  if (!allowed) {
    return NextResponse.json({ message: "Restricted" }, { status: 403 });
  }
  if (auth.role !== "ADMIN" && !permissions.canViewPrices) {
    return NextResponse.json(
      { message: "Price visibility required to create products." },
      { status: 403 }
    );
  }

  const body = (await req.json()) as { items?: CreateProductInput[] };
  if (!Array.isArray(body.items) || body.items.length === 0) {
    return NextResponse.json(
      { message: "Provide at least one product row to create." },
      { status: 400 }
    );
  }

  const sb = getSupabaseAdmin();
  const createdIds: string[] = [];
  const errors: Array<{ index: number; name: string; error: string }> = [];

  for (let i = 0; i < body.items.length; i += 1) {
    const item = body.items[i];
    const res = await createProductRecord(sb, auth.sub, item, i + 1);
    if (res.ok) {
      createdIds.push(String(res.product.id ?? ""));
    } else {
      errors.push({
        index: i,
        name: item.name || `Row ${i + 1}`,
        error: res.error,
      });
    }
  }

  if (createdIds.length === 0) {
    return NextResponse.json(
      {
        message: errors[0]?.error || "Bulk product creation failed",
        errors,
      },
      { status: 400 }
    );
  }

  return NextResponse.json(
    { createdCount: createdIds.length, createdIds, errors },
    { status: 201 }
  );
}

