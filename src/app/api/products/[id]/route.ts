import { NextRequest, NextResponse } from "next/server";
import { requireActiveStaff } from "@/lib/server/auth";
import {
  checkStaffPermission,
  logAudit,
  rupeesToPaise,
} from "@/lib/server/permissions";
import { getSupabaseAdmin } from "@/lib/server/supabase";

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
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

  const { id } = await context.params;
  const body = (await req.json()) as {
    name?: string;
    brand?: string;
    category?: string;
    isActive?: boolean;
    stockMode?: "ML_POOL" | "BOTTLES" | "ITEMS";
    stockMl?: number;
    images?: string[];
    variants?: Array<{
      id?: string;
      mlSize: string;
      price?: number | null;
      stock?: number;
      sku: string;
      lowStockThreshold?: number;
    }>;
  };

  const sb = getSupabaseAdmin();
  const patch: Record<string, unknown> = { updatedAt: new Date().toISOString() };
  if (body.name !== undefined) patch.name = body.name.trim();
  if (body.brand !== undefined) patch.brand = body.brand.trim();
  if (body.category !== undefined) patch.category = body.category.trim();
  if (body.isActive !== undefined) patch.isActive = Boolean(body.isActive);
  if (Array.isArray(body.images) && body.images.length > 0) {
    patch.images = body.images.filter((u) => typeof u === "string" && u.trim());
  }

  const { error } = await sb.from("Product").update(patch).eq("id", id);
  if (error) {
    return NextResponse.json({ message: error.message }, { status: 400 });
  }

  if (typeof body.stockMl === "number" && Number.isFinite(body.stockMl)) {
    const cleanMl = Math.max(0, Math.floor(body.stockMl));
    await sb.rpc("adjust_product_ml_stock_tx", {
      p_product_id: id,
      p_amount_ml: cleanMl,
      p_mode: "SET",
      p_user_id: auth.sub,
      p_note: `Stock edited to ${cleanMl} ml`,
    });
  }

  if (body.variants) {
    for (const v of body.variants) {
      if (v.id) {
        const vPatch: Record<string, unknown> = {
          mlSize: v.mlSize.trim(),
          sku: v.sku.trim().toUpperCase(),
          updatedAt: new Date().toISOString(),
        };
        if (
          (auth.role === "ADMIN" || permissions.canViewPrices) &&
          typeof v.price === "number"
        ) {
          vPatch.pricePaise = rupeesToPaise(Math.max(0, v.price));
        }
        if (typeof v.lowStockThreshold === "number") {
          vPatch.lowStockThreshold = Math.max(1, Math.floor(v.lowStockThreshold));
        }
        await sb.from("Variant").update(vPatch).eq("id", v.id).eq("productId", id);

        if (
          typeof v.stock === "number" &&
          Number.isFinite(v.stock) &&
          (body.stockMode === "BOTTLES" || body.stockMode === "ITEMS")
        ) {
          const cleanPcs = Math.max(0, Math.floor(v.stock));
          await sb.rpc("adjust_bottle_stock_tx", {
            p_variant_id: v.id,
            p_amount: cleanPcs,
            p_mode: "SET",
            p_user_id: auth.sub,
            p_note: `Stock qty updated for ${v.mlSize.trim()} to ${cleanPcs} pcs`,
          });
        }
      }
    }
  }

  await logAudit(auth.sub, "UPDATE_PRODUCT", "Product", id);
  return NextResponse.json({ ok: true });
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
      { message: "Only Admin can delete products (Managers can deactivate)" },
      { status: 403 }
    );
  }

  const { id } = await context.params;
  const sb = getSupabaseAdmin();
  const { error } = await sb.from("Product").delete().eq("id", id);
  if (error) {
    const { data: prod } = await sb
      .from("Product")
      .select("slug, tags")
      .eq("id", id)
      .maybeSingle();

    const existingTags = Array.isArray(prod?.tags) ? (prod.tags as string[]) : [];
    const nextTags = existingTags.includes("__DELETED__")
      ? existingTags
      : [...existingTags, "__DELETED__"];

    const { error: archErr } = await sb
      .from("Product")
      .update({
        isActive: false,
        tags: nextTags,
        slug: `${prod?.slug || id}-deleted-${Date.now()}`,
        updatedAt: new Date().toISOString(),
      })
      .eq("id", id);

    if (archErr) {
      return NextResponse.json(
        { message: archErr.message || "Could not delete product" },
        { status: 400 }
      );
    }
    await sb
      .from("Variant")
      .update({ isActive: false, stock: 0, updatedAt: new Date().toISOString() })
      .eq("productId", id);
  }

  await logAudit(auth.sub, "DELETE_PRODUCT", "Product", id);
  return NextResponse.json({ ok: true });
}

