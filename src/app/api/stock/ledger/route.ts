import { NextRequest, NextResponse } from "next/server";
import { requireActiveStaff } from "@/lib/server/auth";
import { checkStaffPermission } from "@/lib/server/permissions";
import { getSupabaseAdmin } from "@/lib/server/supabase";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const auth = await requireActiveStaff(req);
  if (!auth) {
    return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
  }
  const { allowed } = await checkStaffPermission(auth.role, "canManageStock");
  if (!allowed) {
    return NextResponse.json({ message: "Restricted" }, { status: 403 });
  }

  const sb = getSupabaseAdmin();
  const { data, error } = await sb
    .from("StockLedger")
    .select("*, variant:Variant(mlSize, sku, product:Product(*)), user:User(name)")
    .order("createdAt", { ascending: false })
    .limit(1000);

  if (error) {
    return NextResponse.json({ message: error.message }, { status: 500 });
  }

  return NextResponse.json(
    (data ?? []).map((row) => {
      const v = row.variant as {
        mlSize?: string;
        sku?: string;
        product?: { name?: string; stockMode?: string };
      } | null;
      const u = row.user as { name?: string } | null;
      return {
        id: row.id,
        variantId: row.variantId,
        productName: v?.product?.name ?? "Perfume",
        mlSize: v?.mlSize ?? "",
        sku: v?.sku ?? "",
        change: row.change,
        balanceAfter: row.balanceAfter,
        reason: row.reason,
        refId: row.refId,
        userName: u?.name ?? "System",
        stockMode:
          v?.product?.stockMode === "BOTTLES"
            ? "BOTTLES"
            : v?.product?.stockMode === "ITEMS"
            ? "ITEMS"
            : "ML_POOL",
        note: row.note ?? null,
        timestamp: row.createdAt,
      };
    })
  );
}

