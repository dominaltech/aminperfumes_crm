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
        .from("Bill")
        .select("id,createdAt,isCancelled,totalPaise", { count: "exact" })
        .order("createdAt", { ascending: false }),
      sb
        .from("Order")
        .select("id,updatedAt,orderStatus", { count: "exact" })
        .order("updatedAt", { ascending: false }),
      sb
        .from("Customer")
        .select("id,updatedAt", { count: "exact" })
        .order("updatedAt", { ascending: false }),
      sb
        .from("StockLedger")
        .select("id,createdAt", { count: "exact" })
        .order("createdAt", { ascending: false })
        .limit(1),
      admin
        ? sb
          .from("User")
          .select("id,name,username,phone,role,isActive,updatedAt")
          .in("role", ["ADMIN", "MANAGER", "HELPER"])
          .order("id", { ascending: true })
        : Promise.resolve({ data: [] as Array<Record<string, unknown>> }),
    ]);

    const visibleBills =
      auth.role === "HELPER"
        ? (billsRes.data ?? []).filter(
            (b) => (b as { createdById?: string }).createdById === auth.sub
          )
        : (billsRes.data ?? []);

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
        `${visibleBills.length}:${visibleBills
          .map((b) => `${b.id}:${b.isCancelled ? 1 : 0}:${b.totalPaise ?? 0}`)
          .join("|")}`
      ),
      orders: fnv1a(
        `${ordersRes.count ?? 0}:${(ordersRes.data ?? [])
          .map((o) => `${o.id}:${o.updatedAt}:${o.orderStatus}`)
          .join("|")}`
      ),
      customers: fnv1a(
        `${customersRes.count ?? 0}:${(customersRes.data ?? [])
          .map((c) => `${c.id}:${c.updatedAt}`)
          .join("|")}`
      ),
      ledger: fnv1a(
        `${ledgerRes.count ?? 0}:${ledgerRes.data?.[0]?.id ?? ""}:${ledgerRes.data?.[0]?.createdAt ?? ""}`
      ),
      staff: fnv1a(
        `${auth.role}:${(staffRes.data ?? [])
          .map((s) => `${s.id}:${s.name}:${s.username}:${s.phone}:${s.isActive}:${s.updatedAt ?? ""}`)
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
