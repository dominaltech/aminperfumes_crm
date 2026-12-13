import { SupabaseClient } from "@supabase/supabase-js";
import { logAudit, rupeesToPaise } from "@/lib/server/permissions";

export interface CreateProductInput {
  name: string;
  brand?: string;
  category?: string;
  scentFamily?: string;
  concentration?: string;
  description?: string;
  images?: string[];
  isActive?: boolean;
  variants: Array<{
    mlSize: string;
    price: number;
    mrp?: number | null;
    stock: number;
    sku: string;
    lowStockThreshold?: number;
  }>;
}

export async function createProductRecord(
  sb: SupabaseClient,
  staffId: string,
  input: CreateProductInput,
  indexOffset = 0
): Promise<{ ok: true; product: Record<string, unknown> } | { ok: false; error: string }> {
  const cleanName = input.name?.trim();
  if (!cleanName || !input.variants || input.variants.length === 0) {
    return {
      ok: false,
      error: "Product name and at least one ML variant are required",
    };
  }

  const slugBase = cleanName
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
  const suffix = `${Date.now().toString().slice(-5)}${indexOffset ? `-${indexOffset}` : ""}`;
  const slug = `${slugBase}-${suffix}`;

  const cleanImages =
    Array.isArray(input.images) && input.images.length > 0
      ? input.images.filter((u) => typeof u === "string" && u.trim())
      : ["/images/prod-oud-elixir.webp"];

  const { data: prod, error: prodErr } = await sb
    .from("Product")
    .insert({
      slug,
      name: cleanName,
      brand: input.brand?.trim() || "AMIN Signature",
      category: input.category?.trim() || "Oud",
      tags: [input.category?.trim() || "Oud"],
      scentFamily: input.scentFamily?.trim() || "Oud & Woody",
      concentration: input.concentration?.trim() || "Extrait de Parfum",
      description:
        input.description?.trim() ||
        "Artisanal AMIN Perfumes fine fragrance crafted in small batches.",
      images: cleanImages.length > 0 ? cleanImages : ["/images/prod-oud-elixir.webp"],
      isActive: input.isActive ?? true,
      isFeatured: false,
      isNewArrival: true,
    })
    .select("*")
    .single();

  if (prodErr || !prod) {
    return { ok: false, error: prodErr?.message || "Failed to create product" };
  }

  for (const v of input.variants) {
    const { data: vRow, error: vErr } = await sb
      .from("Variant")
      .insert({
        productId: prod.id,
        mlSize: v.mlSize.trim(),
        pricePaise: rupeesToPaise(Math.max(0, Number(v.price || 0))),
        mrpPaise: v.mrp ? rupeesToPaise(Math.max(0, Number(v.mrp))) : null,
        stock: Math.max(0, Math.floor(Number(v.stock || 0))),
        sku: v.sku.trim().toUpperCase(),
        lowStockThreshold: Math.max(
          1,
          Math.floor(Number(v.lowStockThreshold || 6))
        ),
      })
      .select("*")
      .single();

    if (vErr || !vRow) {
      await sb.from("Product").delete().eq("id", prod.id);
      return {
        ok: false,
        error: vErr?.message || `Duplicate or invalid SKU: ${v.sku}`,
      };
    }

    if (vRow.stock > 0) {
      await sb.from("StockLedger").insert({
        variantId: vRow.id,
        change: vRow.stock,
        balanceAfter: vRow.stock,
        reason: "MANUAL_ADJUST",
        refId: `CRM-PROD-${Date.now().toString().slice(-4)}`,
        userId: staffId,
        note: "Initial product stock created from CRM",
      });
    }
  }

  await logAudit(staffId, "CREATE_PRODUCT", "Product", prod.id, {
    name: prod.name,
  });

  const { data: full } = await sb
    .from("Product")
    .select("*, variants:Variant(*)")
    .eq("id", prod.id)
    .single();

  return { ok: true, product: (full ?? prod) as Record<string, unknown> };
}

