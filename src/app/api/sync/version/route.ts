import { NextRequest, NextResponse } from "next/server";
import { requireActiveStaff } from "@/lib/server/auth";
import { getPermissionsForStaffRole } from "@/lib/server/permissions";
import { getSupabaseAdmin } from "@/lib/server/supabase";

export const dynamic = "force-dynamic";

function fnv1a(input: string): string {
  let hash = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash +=
      (hash << 1) + (hash << 4) + (hash << 7) + (hash << 8) + (hash << 24);
  }
  return (hash >>> 0).toString(36);
}

export async function GET(req: NextRequest) {
  const auth = await requireActiveStaff(req);
  if (!auth) {
    return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
  }

  try {
    const sb = getSupabaseAdmin();
    const perms = await getPermissionsForStaffRole(auth.role);
    const admin = auth.role === "ADMIN";
    const clientV = req.nextUrl.searchParams.get("v") || "";

    const [
      settingsRes,
      productsRes,
      variantsRes,
      billsRes,
      ordersRes,
      customersRes,
      ledgerRes,
      staffRes,
    ] = await Promise.all([
      sb
        .from("ShopSettings")
        .select("updatedAt")
        .eq("id", "default")
        .maybeSingle(),
      sb
        .from("Product")
        .select("id,updatedAt,stockMl,isActive")
        .order("id", { ascending: true }),
      sb
        .from("Variant")
        .select("id,stock,pricePaise,isActive")
        .order("id", { ascending: true }),
      sb
        .from("OfflineBill")
        .select("id,createdAt,isCancelled", { count: "exact" })
        .order("createdAt", { ascending: false })
        .limit(1),
      sb
        .from("Order")
        .select("id,updatedAt,orderStatus", { count: "exact" })
        .order("updatedAt", { ascending: false })
        .limit(1),
      sb
        .from("Customer")
        .select("id,createdAt", { count: "exact" })
        .order("createdAt", { ascending: false })
        .limit(1),
      sb
        .from("StockLedger")
        .select("id,createdAt", { count: "exact" })
        .order("createdAt", { ascending: false })
        .limit(1),
      admin
        ? sb
          .from("StaffUser")
          .select("id,isActive,updatedAt")
          .order("id", { ascending: true })
        : Promise.resolve({ data: [] as Array<Record<string, unknown>> }),
    ]);

    const stamps = {
      settings: fnv1a(
        `${settingsRes.data?.updatedAt ?? ""}:${JSON.stringify(perms)}`
      ),
      products: fnv1a(
        `${(productsRes.data ?? [])
          .map((p) => `${p.id}:${p.updatedAt}:${p.stockMl}:${p.isActive}`)
          .join("|")}#${(variantsRes.data ?? [])
            .map((v) => `${v.id}:${v.stock}:${v.pricePaise}:${v.isActive}`)
            .join("|")}`
      ),
      bills: fnv1a(
        `${billsRes.count ?? 0}:${billsRes.data?.[0]?.id ?? ""}:${billsRes.data?.[0]?.createdAt ?? ""}:${billsRes.data?.[0]?.isCancelled ?? ""}`
      ),
      orders: fnv1a(
        `${ordersRes.count ?? 0}:${ordersRes.data?.[0]?.id ?? ""}:${ordersRes.data?.[0]?.updatedAt ?? ""}:${ordersRes.data?.[0]?.orderStatus ?? ""}`
      ),
      customers: fnv1a(
        `${customersRes.count ?? 0}:${customersRes.data?.[0]?.id ?? ""}:${customersRes.data?.[0]?.createdAt ?? ""}`
      ),
      ledger: fnv1a(
        `${ledgerRes.count ?? 0}:${ledgerRes.data?.[0]?.id ?? ""}:${ledgerRes.data?.[0]?.createdAt ?? ""}`
      ),
      staff: fnv1a(
        `${auth.role}:${(staffRes.data ?? [])
          .map((s) => `${s.id}:${s.isActive}:${s.updatedAt ?? ""}`)
          .join("|")}`
      ),
    };

    const masterV = fnv1a(
      `${auth.sub}:${auth.role}:${stamps.settings}:${stamps.products}:${stamps.bills}:${stamps.orders}:${stamps.customers}:${stamps.ledger}:${stamps.staff}`
    );

    if (clientV && clientV === masterV) {
      return NextResponse.json(
        { u: true, v: masterV },
        { headers: { "Cache-Control": "no-store" } }
      );
    }

    return NextResponse.json(
      { u: false, v: masterV, stamps },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (err) {
    return NextResponse.json(
      { message: err instanceof Error ? err.message : "Sync check failed" },
      { status: 500 }
    );
  }
}
