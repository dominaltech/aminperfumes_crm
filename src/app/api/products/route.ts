import { NextRequest, NextResponse } from "next/server";
import { requireActiveStaff } from "@/lib/server/auth";
import {
  checkStaffPermission,
  getPermissionsForStaffRole,
  logAudit,
  paiseToRupees,
  rupeesToPaise,
} from "@/lib/server/permissions";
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
        scentFamily: p.scentFamily,
        concentration: p.concentration,
        description: p.description,
        images: p.images ?? [],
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

  const body = (await req.json()) as {
    name?: string;
    brand?: string;
    category?: string;
    scentFamily?: string;
    concentration?: string;
    description?: string;
    images?: string[];
    isActive?: boolean;
    variants?: Array<{
      mlSize: string;
      price: number;
      mrp?: number | null;
      stock: number;
      sku: string;
      lowStockThreshold?: number;
    }>;
  };

  if (!body.name?.trim() || !body.variants || body.variants.length === 0) {
    return NextResponse.json(
      { message: "Product name and at least one ML variant are required" },
      { status: 400 }
    );
  }

  const slugBase = body.name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
  const slug = `${slugBase}-${Date.now().toString().slice(-4)}`;

  const sb = getSupabaseAdmin();
  const { data: prod, error: prodErr } = await sb
    .from("Product")
    .insert({
      slug,
      name: body.name.trim(),
      brand: body.brand?.trim() || "AMIN Signature",
      category: body.category?.trim() || "Oud",
      tags: [body.category?.trim() || "Oud"],
      scentFamily: body.scentFamily?.trim() || "Oud & Woody",
      concentration: body.concentration?.trim() || "Extrait de Parfum",
      description:
        body.description?.trim() ||
        "Artisanal AMIN Perfumes fine fragrance crafted in small batches.",
      images:
        body.images && body.images.length > 0
          ? body.images
          : ["/images/prod-oud-elixir.webp"],
      isActive: body.isActive ?? true,
      isFeatured: false,
      isNewArrival: true,
    })
    .select("*")
    .single();

  if (prodErr || !prod) {
    return NextResponse.json(
      { message: prodErr?.message || "Failed to create product" },
      { status: 400 }
    );
  }

  for (const v of body.variants) {
    const { data: vRow, error: vErr } = await sb
      .from("Variant")
      .insert({
        productId: prod.id,
        mlSize: v.mlSize.trim(),
        pricePaise: rupeesToPaise(Math.max(0, Number(v.price || 0))),
        mrpPaise: v.mrp ? rupeesToPaise(Math.max(0, Number(v.mrp))) : null,
        stock: Math.max(0, Math.floor(Number(v.stock || 0))),
        sku: v.sku.trim().toUpperCase(),
        lowStockThreshold: Math.max(1, Math.floor(Number(v.lowStockThreshold || 6))),
      })
      .select("*")
      .single();

    if (vErr || !vRow) {
      await sb.from("Product").delete().eq("id", prod.id);
      return NextResponse.json(
        { message: vErr?.message || `Duplicate or invalid SKU: ${v.sku}` },
        { status: 400 }
      );
    }

    if (vRow.stock > 0) {
      await sb.from("StockLedger").insert({
        variantId: vRow.id,
        change: vRow.stock,
        balanceAfter: vRow.stock,
        reason: "MANUAL_ADJUST",
        refId: `CRM-PROD-${Date.now().toString().slice(-4)}`,
        userId: auth.sub,
        note: "Initial product stock created from CRM",
      });
    }
  }

  await logAudit(auth.sub, "CREATE_PRODUCT", "Product", prod.id, {
    name: prod.name,
  });

  const { data: full } = await sb
    .from("Product")
    .select("*, variants:Variant(*)")
    .eq("id", prod.id)
    .single();

  return NextResponse.json(full, { status: 201 });
}
