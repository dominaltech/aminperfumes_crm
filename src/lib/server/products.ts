import { SupabaseClient } from "@supabase/supabase-js";
import { logAudit, rupeesToPaise } from "@/lib/server/permissions";

export function parseMlNumber(mlSize: string): number {
  const m = String(mlSize || "").match(/(\d+)/);
  return m ? Math.max(1, parseInt(m[1], 10)) : 1;
}

export interface CreateProductInput {
  name: string;
  brand?: string;
  category?: string;
  scentFamily?: string;
  concentration?: string;
  description?: string;
  images?: string[];
  stockMode?: "ML_POOL" | "BOTTLES" | "ITEMS";
  stockMl?: number;
  lowStockMlThreshold?: number;
  isActive?: boolean;
  variants: Array<{
    mlSize: string;
    price: number;
    mrp?: number | null;
    stock?: number;
    sku: string;
    lowStockThreshold?: number;
  }>;
}

export async function createProductRecord(
  sb: SupabaseClient,
  staffId: string,
  input: CreateProductInput,
  indexOffset = 0
): Promise<
  { ok: true; product: Record<string, unknown> } | { ok: false; error: string }
> {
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

  const stockMode =
    input.stockMode === "BOTTLES"
      ? "BOTTLES"
      : input.stockMode === "ITEMS"
      ? "ITEMS"
      : "ML_POOL";
  const isPieceMode = stockMode === "BOTTLES" || stockMode === "ITEMS";
  const poolMl = isPieceMode
    ? 0
    : input.stockMl !== undefined
    ? Math.max(0, Math.floor(Number(input.stockMl) || 0))
    : input.variants.reduce(
        (sum, v) =>
          sum +
          Math.max(0, Math.floor(Number(v.stock || 0))) *
            parseMlNumber(v.mlSize),
        0
      );

  const lowThreshMl = Math.max(
    6,
    Math.floor(Number(input.lowStockMlThreshold ?? 30))
  );

  const baseProdInsert: Record<string, unknown> = {
    slug,
    name: cleanName,
    brand: input.brand?.trim() || "AMIN Signature",
    category: input.category?.trim() || (stockMode === "ITEMS" ? "Items" : "Oud"),
    tags: [input.category?.trim() || (stockMode === "ITEMS" ? "Items" : "Oud")],
    scentFamily:
      input.scentFamily?.trim() ||
      (stockMode === "ITEMS"
        ? "Fragrance Item"
        : stockMode === "BOTTLES"
        ? "Eau de Parfum"
        : "Oud & Woody"),
    concentration:
      input.concentration?.trim() ||
      (stockMode === "ITEMS"
        ? "Retail Item"
        : stockMode === "BOTTLES"
        ? "Eau de Parfum"
        : "Extrait de Parfum"),
    description:
      input.description?.trim() ||
      "Artisanal AMIN Perfumes fine fragrance crafted in small batches.",
    images:
      cleanImages.length > 0
        ? cleanImages
        : ["/images/prod-oud-elixir.webp"],
    stockMode,
    stockMl: poolMl,
    lowStockMlThreshold: lowThreshMl,
    isActive: input.isActive ?? true,
    isFeatured: false,
    isNewArrival: true,
  };

  let prodRes = await sb.from("Product").insert(baseProdInsert).select("*").single();
  if (prodRes.error && /stockMode/i.test(prodRes.error.message || "")) {
    const legacyInsert = { ...baseProdInsert };
    delete legacyInsert.stockMode;
    prodRes = await sb.from("Product").insert(legacyInsert).select("*").single();
  }
  const { data: prod, error: prodErr } = prodRes;

  if (prodErr || !prod) {
    return { ok: false, error: prodErr?.message || "Failed to create product" };
  }

  let firstVariantId: string | null = null;

  for (const v of input.variants) {
    const mlVal = parseMlNumber(v.mlSize);
    const derivedBottles = isPieceMode
      ? Math.max(0, Math.floor(Number(v.stock ?? 0)))
      : Math.max(0, Math.floor(poolMl / mlVal));
    const { data: vRow, error: vErr } = await sb
      .from("Variant")
      .insert({
        productId: prod.id,
        mlSize: v.mlSize.trim(),
        pricePaise: rupeesToPaise(Math.max(0, Number(v.price || 0))),
        mrpPaise: v.mrp ? rupeesToPaise(Math.max(0, Number(v.mrp))) : null,
        stock: derivedBottles,
        sku: v.sku.trim().toUpperCase(),
        lowStockThreshold: Math.max(
          1,
          Math.floor(Number(v.lowStockThreshold || 5))
        ),
        isActive: true,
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

    if (!firstVariantId) firstVariantId = vRow.id;

    if (isPieceMode && derivedBottles > 0) {
      await sb.from("StockLedger").insert({
        variantId: vRow.id,
        change: derivedBottles,
        balanceAfter: derivedBottles,
        reason: "MANUAL_ADJUST",
        refId: `CRM-PCS-${Date.now().toString().slice(-4)}`,
        userId: staffId,
        note: `Initial stock created (${derivedBottles} pcs · ${v.mlSize.trim()})`,
      });
    }
  }

  if (stockMode === "ML_POOL" && poolMl > 0 && firstVariantId) {
    await sb.from("StockLedger").insert({
      variantId: firstVariantId,
      change: poolMl,
      balanceAfter: poolMl,
      reason: "MANUAL_ADJUST",
      refId: `CRM-PROD-${Date.now().toString().slice(-4)}`,
      userId: staffId,
      note: `Initial ML stock created (${poolMl} ml)`,
    });
  }

  await logAudit(staffId, "CREATE_PRODUCT", "Product", prod.id, {
    name: prod.name,
    stockMode,
    stockMl: poolMl,
  });

  const { data: full } = await sb
    .from("Product")
    .select("*, variants:Variant(*)")
    .eq("id", prod.id)
    .single();

  return { ok: true, product: (full ?? prod) as Record<string, unknown> };
}
