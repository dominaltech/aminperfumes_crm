import { NextRequest, NextResponse } from "next/server";
import { requireActiveStaff } from "@/lib/server/auth";
import {
  checkStaffPermission,
  getPermissionsForStaffRole,
  paiseToRupees,
} from "@/lib/server/permissions";
import { createProductRecord, CreateProductInput } from "@/lib/server/products";
import { getSupabaseAdmin } from "@/lib/server/supabase";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const auth = await requireActiveStaff(req);
  if (!auth) {
    return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
  }
  const perms = await getPermissionsForStaffRole(auth.role);
  const canViewPrices = auth.role === "ADMIN" || perms.canViewPrices;
  const includeInactive =
    req.nextUrl.searchParams.get("includeInactive") === "true" &&
    (auth.role === "ADMIN" || perms.canManageProducts);

  const sb = getSupabaseAdmin();
  let query = sb
    .from("Product")
    .select("*, variants:Variant(*)")
    .order("isFeatured", { ascending: false })
    .order("name", { ascending: true });

  if (!includeInactive) {
    query = query.eq("isActive", true);
  }

  const { data, error } = await query;
  if (error) {
    return NextResponse.json({ message: error.message }, { status: 500 });
  }

  return NextResponse.json(
    (data ?? [])
      .filter(
        (p) => !(Array.isArray(p.tags) && (p.tags as string[]).includes("__DELETED__"))
      )
      .map((p) => {
      const variants = ((p.variants ?? []) as Array<Record<string, unknown>>)
        .filter((v) => v.isActive !== false)
        .slice()
        .sort((a, b) => Number(a.pricePaise ?? 0) - Number(b.pricePaise ?? 0));
      return {
        id: p.id,
        slug: p.slug,
        name: p.name,
        brand: p.brand,
        category: p.category,
        scentFamily: p.scentFamily,
        concentration: p.concentration,
        description: p.description,
        images: p.images ?? [],
        stockMode:
          p.stockMode === "BOTTLES"
            ? "BOTTLES"
            : p.stockMode === "ITEMS"
            ? "ITEMS"
            : "ML_POOL",
        stockMl: Number(p.stockMl ?? 0),
        lowStockMlThreshold: Number(p.lowStockMlThreshold ?? 30),
        isActive: p.isActive,
        isFeatured: p.isFeatured,
        variants: variants.map((v) => ({
          id: v.id,
          productId: v.productId,
          mlSize: v.mlSize,
          price: canViewPrices
            ? paiseToRupees(Number(v.pricePaise ?? 0))
            : null,
          mrp:
            canViewPrices && v.mrpPaise != null
              ? paiseToRupees(Number(v.mrpPaise))
              : null,
          stock: v.stock,
          sku: v.sku,
          lowStockThreshold: v.lowStockThreshold,
          isActive: v.isActive !== false,
        })),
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
    "canManageProducts"
  );
  if (!allowed) {
    return NextResponse.json({ message: "Restricted" }, { status: 403 });
  }
  if (auth.role !== "ADMIN" && !permissions.canViewPrices) {
    return NextResponse.json(
      { message: "Price visibility required to create new products." },
      { status: 403 }
    );
  }

  const body = (await req.json()) as CreateProductInput;
  const sb = getSupabaseAdmin();
  const created = await createProductRecord(sb, auth.sub, body);
  if (!created.ok) {
    return NextResponse.json({ message: created.error }, { status: 400 });
  }
  return NextResponse.json(created.product, { status: 201 });
}
