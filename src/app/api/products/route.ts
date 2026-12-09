import { NextRequest, NextResponse } from "next/server";
import { getAuthStaff } from "@/lib/server/auth";
import { getPermissionsForStaffRole, paiseToRupees } from "@/lib/server/permissions";
import { getSupabaseAdmin } from "@/lib/server/supabase";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const auth = getAuthStaff(req);
  if (!auth) {
    return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
  }
  const perms = await getPermissionsForStaffRole(auth.role);
  const canViewPrices = auth.role === "ADMIN" || perms.canViewPrices;

  const sb = getSupabaseAdmin();
  const { data, error } = await sb
    .from("Product")
    .select("*, variants:Variant(*)")
    .eq("isActive", true)
    .order("isFeatured", { ascending: false })
    .order("name", { ascending: true });

  if (error) {
    return NextResponse.json({ message: error.message }, { status: 500 });
  }

  return NextResponse.json(
    (data ?? []).map((p) => {
      const variants = ((p.variants ?? []) as Array<Record<string, unknown>>)
        .slice()
        .sort((a, b) => Number(a.pricePaise ?? 0) - Number(b.pricePaise ?? 0));
      return {
        id: p.id,
        slug: p.slug,
        name: p.name,
        brand: p.brand,
        category: p.category,
        images: p.images ?? [],
        isActive: p.isActive,
        variants: variants.map((v) => ({
          id: v.id,
          productId: v.productId,
          mlSize: v.mlSize,
          price: canViewPrices
            ? paiseToRupees(Number(v.pricePaise ?? 0))
            : null,
          stock: v.stock,
          sku: v.sku,
          lowStockThreshold: v.lowStockThreshold,
        })),
      };
    })
  );
}

