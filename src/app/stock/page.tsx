"use client";

import React, { useMemo, useState } from "react";
import {
  AlertTriangle,
  Boxes,
  Copy,
  Edit3,
  History,
  ImagePlus,
  Layers,
  Lock,
  MinusCircle,
  PackagePlus,
  PlusCircle,
  Search,
  SlidersHorizontal,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { useCrmState } from "@/components/providers/CrmStateProvider";
import { formatDateIST, formatINR } from "@/lib/format";
import { Product, ProductVariant } from "@/lib/types";

const CATEGORIES = ["Oud", "Attar", "Men", "Women", "Unisex", "Bakhoor", "Gift Sets"];

export default function CrmStockPage() {
  const {
    isAdmin,
    permissions,
    showPrices,
    products,
    stockLedger,
    adjustStock,
    createProduct,
    createProductsBulk,
    uploadProductImage,
    updateProduct,
    deleteProduct,
    showToast,
  } = useCrmState();

  const [tab, setTab] = useState<"STOCK" | "LEDGER">("STOCK");
  const [query, setQuery] = useState("");
  const [lowStockOnly, setLowStockOnly] = useState(false);

  // Batch adjust modal
  const [adjustTarget, setAdjustTarget] = useState<{
    productName: string;
    variant: ProductVariant;
  } | null>(null);
  const [deltaStr, setDeltaStr] = useState("10");
  const [reason, setReason] = useState<"MANUAL_ADJUST" | "CANCEL_RETURN">(
    "MANUAL_ADJUST"
  );
  const [note, setNote] = useState("");

  // Add / Edit Product modal (supports Single & Bulk Add + compressed WebP upload)
  const [prodModalOpen, setProdModalOpen] = useState(false);
  const [modalMode, setModalMode] = useState<"SINGLE" | "BULK">("SINGLE");
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [pName, setPName] = useState("");
  const [pBrand, setPBrand] = useState("AMIN Signature");
  const [pCategory, setPCategory] = useState("Oud");
  const [pImageUrl, setPImageUrl] = useState("/images/prod-oud-elixir.webp");
  const [uploadingSingleImg, setUploadingSingleImg] = useState(false);
  const [pActive, setPActive] = useState(true);
  const [pVariants, setPVariants] = useState<
    Array<{ id?: string; mlSize: string; price: string; stock: string; sku: string }>
  >([{ mlSize: "50ml", price: "2499", stock: "15", sku: "AMN-NEW-050" }]);

  interface BulkProductDraft {
    key: string;
    name: string;
    brand: string;
    category: string;
    imageUrl: string;
    uploading: boolean;
    mlSize: string;
    price: string;
    stock: string;
    sku: string;
  }

  const makeBulkRow = (idx: number): BulkProductDraft => {
    const stamp = Date.now().toString().slice(-4);
    return {
      key: `row-${stamp}-${idx}-${Math.random().toString(36).slice(2, 6)}`,
      name: "",
      brand: "AMIN Signature",
      category: "Oud",
      imageUrl: "/images/prod-oud-elixir.webp",
      uploading: false,
      mlSize: "50ml",
      price: "2499",
      stock: "20",
      sku: `AMN-B${stamp}-${idx + 1}`,
    };
  };

  const [bulkRows, setBulkRows] = useState<BulkProductDraft[]>(() => [
    makeBulkRow(0),
    makeBulkRow(1),
  ]);
  const [saving, setSaving] = useState(false);

  const canStock = isAdmin || permissions.canManageStock;
  const canProducts = isAdmin || permissions.canManageProducts;

  const filteredProducts = useMemo(() => {
    return products.filter((p) => {
      if (
        lowStockOnly &&
        !p.variants.some((v) => v.stock <= v.lowStockThreshold)
      ) {
        return false;
      }
      if (query.trim()) {
        const q = query.toLowerCase();
        return (
          p.name.toLowerCase().includes(q) ||
          p.category.toLowerCase().includes(q) ||
          p.variants.some((v) => v.sku.toLowerCase().includes(q))
        );
      }
      return true;
    });
  }, [products, lowStockOnly, query]);

  if (!canStock && !canProducts) {
    return (
      <div className="rounded-xl border border-black/10 bg-white p-8 text-center text-xs">
        <Lock className="mx-auto h-7 w-7 text-[#0A0A0B]" />
        <p className="mt-2 font-serif text-xl font-bold">
          Inventory Restricted
        </p>
        <p className="mt-1 text-neutral-500">
          Stock &amp; Product controls are disabled by Admin Settings.
        </p>
      </div>
    );
  }

  const openAddProduct = (mode: "SINGLE" | "BULK" = "SINGLE") => {
    setEditingProduct(null);
    setModalMode(mode);
    setPName("");
    setPBrand("AMIN Signature");
    setPCategory("Oud");
    setPImageUrl("/images/prod-oud-elixir.webp");
    setPActive(true);
    setPVariants([
      {
        mlSize: "50ml",
        price: "2499",
        stock: "20",
        sku: `AMN-${Date.now().toString().slice(-4)}`,
      },
    ]);
    setBulkRows([makeBulkRow(0), makeBulkRow(1)]);
    setProdModalOpen(true);
  };

  const openEditProduct = (prod: Product) => {
    setEditingProduct(prod);
    setModalMode("SINGLE");
    setPName(prod.name);
    setPBrand(prod.brand);
    setPCategory(prod.category);
    setPImageUrl(prod.images[0] || "/images/prod-oud-elixir.webp");
    setPActive(prod.isActive);
    setPVariants(
      prod.variants.map((v) => ({
        id: v.id,
        mlSize: v.mlSize,
        price: v.price != null ? String(v.price) : "",
        stock: String(v.stock),
        sku: v.sku,
      }))
    );
    setProdModalOpen(true);
  };

  const handleSinglePhotoUpload = async (file: File | undefined) => {
    if (!file) return;
    setUploadingSingleImg(true);
    try {
      const url = await uploadProductImage(file);
      setPImageUrl(url);
      showToast("Compressed & uploaded product image to Supabase!");
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Image upload failed");
    } finally {
      setUploadingSingleImg(false);
    }
  };

  const handleBulkPhotoUpload = async (rowKey: string, file: File | undefined) => {
    if (!file) return;
    setBulkRows((prev) =>
      prev.map((r) => (r.key === rowKey ? { ...r, uploading: true } : r))
    );
    try {
      const url = await uploadProductImage(file);
      setBulkRows((prev) =>
        prev.map((r) =>
          r.key === rowKey ? { ...r, imageUrl: url, uploading: false } : r
        )
      );
      showToast("Row photo compressed to WebP & uploaded!");
    } catch (err) {
      setBulkRows((prev) =>
        prev.map((r) => (r.key === rowKey ? { ...r, uploading: false } : r))
      );
      showToast(err instanceof Error ? err.message : "Image upload failed");
    }
  };

  const handleSaveProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      if (editingProduct) {
        await updateProduct(editingProduct.id, {
          name: pName,
          brand: pBrand,
          category: pCategory,
          images: pImageUrl.trim() ? [pImageUrl.trim()] : undefined,
          isActive: pActive,
          variants: showPrices
            ? pVariants.map((v) => ({
                id: v.id,
                mlSize: v.mlSize,
                price: Number(v.price) || 0,
                sku: v.sku,
              }))
            : undefined,
        });
      } else {
        await createProduct({
          name: pName,
          brand: pBrand,
          category: pCategory,
          images: pImageUrl.trim() ? [pImageUrl.trim()] : undefined,
          variants: pVariants.map((v) => ({
            mlSize: v.mlSize,
            price: Number(v.price) || 0,
            stock: Number(v.stock) || 0,
            sku: v.sku,
          })),
        });
      }
      setProdModalOpen(false);
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Product save failed");
    } finally {
      setSaving(false);
    }
  };

  const handleSaveBulkProducts = async (e: React.FormEvent) => {
    e.preventDefault();
    const validRows = bulkRows.filter((r) => r.name.trim().length > 0);
    if (validRows.length === 0) {
      showToast("Enter at least one product name to save.");
      return;
    }
    setSaving(true);
    try {
      await createProductsBulk(
        validRows.map((r) => ({
          name: r.name.trim(),
          brand: r.brand.trim() || "AMIN Signature",
          category: r.category || "Oud",
          images: r.imageUrl.trim() ? [r.imageUrl.trim()] : undefined,
          variants: [
            {
              mlSize: r.mlSize.trim() || "50ml",
              price: Number(r.price) || 0,
              stock: Number(r.stock) || 0,
              sku: r.sku.trim(),
            },
          ],
        }))
      );
      setProdModalOpen(false);
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Bulk product save failed");
    } finally {
      setSaving(false);
    }
  };

  const handleBatchAdjust = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adjustTarget) return;
    const delta = parseInt(deltaStr, 10);
    if (!delta || Number.isNaN(delta)) {
      showToast("Enter a non-zero integer quantity");
      return;
    }
    setSaving(true);
    try {
      await adjustStock(adjustTarget.variant.id, delta, reason, note);
      setAdjustTarget(null);
      setNote("");
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Stock adjust failed");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="crm-hero-strip flex flex-wrap items-center justify-between gap-3 rounded-xl p-4 text-white">
        <div>
          <h1 className="font-serif text-2xl font-bold">
            Central Inventory &amp; Products
          </h1>
          <p className="text-xs text-neutral-300">
            Live multi-channel stock &amp; SKU management synced with Website
          </p>
        </div>
        {canProducts && (isAdmin || showPrices) && (
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => openAddProduct("SINGLE")}
              className="inline-flex items-center gap-1.5 rounded-lg bg-white px-3.5 py-2 text-xs font-bold uppercase text-[#0F172A] hover:bg-neutral-200"
            >
              <PackagePlus className="h-3.5 w-3.5" /> Add Product
            </button>
            <button
              type="button"
              onClick={() => openAddProduct("BULK")}
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/30 bg-white/10 px-3.5 py-2 text-xs font-bold uppercase text-white hover:bg-white/20"
            >
              <Layers className="h-3.5 w-3.5 text-[#E7CF9B]" /> Bulk Add
            </button>
          </div>
        )}
      </div>

      {/* Sub-Tabs */}
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => setTab("STOCK")}
          className={`inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-bold uppercase ${
            tab === "STOCK"
              ? "bg-[#0A0A0B] text-white"
              : "border border-black/15 bg-white text-neutral-700"
          }`}
        >
          <Boxes className="h-3.5 w-3.5" /> Inventory ({products.length})
        </button>
        {canStock && (
          <button
            type="button"
            onClick={() => setTab("LEDGER")}
            className={`inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-bold uppercase ${
              tab === "LEDGER"
                ? "bg-[#0A0A0B] text-white"
                : "border border-black/15 bg-white text-neutral-700"
            }`}
          >
            <History className="h-3.5 w-3.5" /> Stock Ledger ({stockLedger.length})
          </button>
        )}
      </div>

      {tab === "STOCK" ? (
        <>
          <div className="flex flex-wrap items-center gap-2 rounded-xl border border-black/10 bg-white p-3.5">
            <div className="relative flex-1 min-w-[200px]">
              <Search className="absolute left-3 top-2.5 h-4 w-4 text-neutral-400" />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search fragrance name, category, or SKU..."
                className="w-full rounded-lg border border-black/15 bg-white py-2 pl-9 pr-3 text-xs text-[#0A0A0B] outline-none focus:border-black"
              />
            </div>
            <button
              type="button"
              onClick={() => setLowStockOnly(!lowStockOnly)}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold ${
                lowStockOnly
                  ? "bg-amber-100 text-amber-900 border border-amber-300"
                  : "border border-black/15 bg-white text-neutral-700"
              }`}
            >
              <AlertTriangle className="h-3.5 w-3.5" /> Low Stock Only
            </button>
          </div>

          <div className="space-y-3">
            {filteredProducts.map((prod) => (
              <div
                key={prod.id}
                className="rounded-xl border border-black/10 bg-white p-4 text-xs shadow-xs"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="flex items-center gap-3 min-w-0">
                    <img
                      src={prod.images[0] || "/images/prod-oud-elixir.webp"}
                      alt={prod.name}
                      className="h-14 w-14 shrink-0 rounded-lg border border-black/10 bg-neutral-50 object-cover"
                    />
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <p className="truncate font-serif text-lg font-bold text-[#0A0A0B]">
                          {prod.name}
                        </p>
                        {!prod.isActive && (
                          <span className="shrink-0 rounded bg-neutral-200 px-2 py-0.5 text-[10px] font-bold uppercase text-neutral-700">
                            Hidden
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-neutral-500">
                        {prod.brand} &middot; {prod.category}
                      </p>
                    </div>
                  </div>
                  {canProducts && (
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => openEditProduct(prod)}
                        aria-label={`Edit ${prod.name}`}
                        className="inline-flex items-center gap-1 rounded-lg border border-black/15 px-2.5 py-1 text-[11px] font-semibold hover:border-black"
                      >
                        <Edit3 className="h-3 w-3" /> Edit
                      </button>
                      {isAdmin && (
                        <button
                          type="button"
                          onClick={async () => {
                            try {
                              await deleteProduct(prod.id);
                            } catch (err) {
                              showToast(
                                err instanceof Error
                                  ? err.message
                                  : "Cannot delete product"
                              );
                            }
                          }}
                          aria-label={`Delete ${prod.name}`}
                          className="rounded-lg border border-red-200 p-1.5 text-red-600 hover:bg-red-50"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  )}
                </div>

                <div className="mt-3 space-y-2">
                  {prod.variants.map((v) => {
                    const isLow = v.stock <= v.lowStockThreshold;
                    return (
                      <div
                        key={v.id}
                        className="flex flex-wrap items-center justify-between gap-2 border-t border-black/10 pt-2.5"
                      >
                        <div>
                          <p className="font-semibold text-[#0A0A0B]">
                            {v.mlSize}
                            {showPrices ? ` · ${formatINR(v.price)}` : ""}
                          </p>
                          <p className="font-mono text-[11px] text-neutral-500">
                            SKU {v.sku}
                          </p>
                        </div>
                        <div className="flex items-center gap-2">
                          <span
                            className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                              isLow
                                ? "bg-amber-100 text-amber-900"
                                : "bg-emerald-50 text-emerald-800"
                            }`}
                          >
                            {v.stock} qty
                          </span>
                          {canStock && (
                            <>
                              <button
                                type="button"
                                onClick={() => void adjustStock(v.id, -1)}
                                className="text-neutral-600 hover:text-red-600"
                                aria-label="Decrease stock by 1"
                              >
                                <MinusCircle className="h-5 w-5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => void adjustStock(v.id, 1)}
                                className="text-neutral-600 hover:text-emerald-700"
                                aria-label="Increase stock by 1"
                              >
                                <PlusCircle className="h-5 w-5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setAdjustTarget({
                                    productName: prod.name,
                                    variant: v,
                                  });
                                  setDeltaStr("10");
                                }}
                                className="inline-flex items-center gap-1 rounded-lg border border-black/15 px-2.5 py-1 text-[11px] font-semibold hover:border-black"
                              >
                                <SlidersHorizontal className="h-3 w-3" /> Batch
                              </button>
                            </>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        </>
      ) : (
        <div className="space-y-2.5">
          {stockLedger.length === 0 ? (
            <div className="rounded-xl border border-black/10 bg-white p-8 text-center text-xs text-neutral-500">
              No stock ledger activity logged yet.
            </div>
          ) : (
            stockLedger.map((entry) => (
              <div
                key={entry.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-black/10 bg-white p-3.5 text-xs"
              >
                <div>
                  <p className="font-bold text-[#0A0A0B]">
                    {entry.productName} ({entry.mlSize}){" "}
                    <span className="font-mono text-[10.5px] font-normal text-neutral-500">
                      {entry.sku}
                    </span>
                  </p>
                  <p className="mt-0.5 text-[11px] text-neutral-500">
                    {entry.reason} &middot; Ref {entry.refId} &middot;{" "}
                    {entry.userName} &middot; {formatDateIST(entry.timestamp)}
                  </p>
                  {entry.note && (
                    <p className="mt-0.5 text-[11px] italic text-neutral-600">
                      {entry.note}
                    </p>
                  )}
                </div>
                <div className="text-right">
                  <span
                    className={`inline-block rounded-full px-2.5 py-0.5 font-bold ${
                      entry.change >= 0
                        ? "bg-emerald-50 text-emerald-700"
                        : "bg-red-50 text-red-700"
                    }`}
                  >
                    {entry.change >= 0 ? `+${entry.change}` : entry.change}
                  </span>
                  <p className="mt-1 text-[11px] font-semibold text-neutral-600">
                    Bal: {entry.balanceAfter}
                  </p>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* Batch Stock Adjust Modal */}
      {adjustTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4">
          <form
            onSubmit={handleBatchAdjust}
            className="w-full max-w-sm space-y-4 rounded-2xl border border-black/10 bg-white p-5 text-xs text-[#0A0A0B] shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-black/10 pb-3">
              <div>
                <h2 className="font-serif text-lg font-bold">
                  Batch Stock Adjustment
                </h2>
                <p className="text-[11px] text-neutral-500">
                  {adjustTarget.productName} ({adjustTarget.variant.mlSize}) &middot; Current:{" "}
                  {adjustTarget.variant.stock}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setAdjustTarget(null)}
                aria-label="Close modal"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div>
              <label className="font-semibold">
                Quantity Change (+ to add, - to deduct)
              </label>
              <input
                type="number"
                required
                value={deltaStr}
                onChange={(e) => setDeltaStr(e.target.value)}
                className="mt-1 w-full rounded-lg border border-black/15 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="font-semibold">Reason</label>
              <select
                value={reason}
                onChange={(e) =>
                  setReason(e.target.value as "MANUAL_ADJUST" | "CANCEL_RETURN")
                }
                className="mt-1 w-full rounded-lg border border-black/15 bg-white px-3 py-2 text-xs"
              >
                <option value="MANUAL_ADJUST">Manual Restock / Audit</option>
                <option value="CANCEL_RETURN">Customer Return</option>
              </select>
            </div>
            <div>
              <label className="font-semibold">Batch / Note</label>
              <input
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="e.g. Fresh Kannauj distillation batch #204"
                className="mt-1 w-full rounded-lg border border-black/15 px-3 py-2 text-xs"
              />
            </div>
            <button
              type="submit"
              disabled={saving}
              className="w-full rounded-lg bg-[#0A0A0B] py-3 font-bold uppercase tracking-wider text-white hover:bg-neutral-800 disabled:opacity-50"
            >
              {saving ? "Applying..." : "Apply Stock Change"}
            </button>
          </form>
        </div>
      )}

      {/* Product Single / Bulk Add & Edit Modal */}
      {prodModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-3 sm:p-4">
          <div
            className={`max-h-[92vh] w-full overflow-y-auto rounded-2xl border border-black/10 bg-white p-5 text-xs text-[#0A0A0B] shadow-2xl ${
              modalMode === "BULK" && !editingProduct ? "max-w-3xl" : "max-w-md"
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-black/10 pb-3">
              <div>
                <h2 className="font-serif text-xl font-bold text-[#0F172A]">
                  {editingProduct
                    ? "Edit Product"
                    : modalMode === "BULK"
                    ? "Bulk Add Products"
                    : "Add New Fragrance"}
                </h2>
                <p className="text-[11px] text-neutral-500">
                  Images compress to WebP &amp; sync directly with Supabase Storage
                </p>
              </div>
              <div className="flex items-center gap-2">
                {!editingProduct && (
                  <div className="flex rounded-lg border border-black/15 bg-neutral-100 p-0.5 text-[10px] font-bold uppercase">
                    <button
                      type="button"
                      onClick={() => setModalMode("SINGLE")}
                      className={`rounded-md px-2.5 py-1 ${
                        modalMode === "SINGLE"
                          ? "bg-[#0F172A] text-white"
                          : "text-neutral-600"
                      }`}
                    >
                      Single Product
                    </button>
                    <button
                      type="button"
                      onClick={() => setModalMode("BULK")}
                      className={`rounded-md px-2.5 py-1 ${
                        modalMode === "BULK"
                          ? "bg-[#0F172A] text-white"
                          : "text-neutral-600"
                      }`}
                    >
                      Bulk Add
                    </button>
                  </div>
                )}
                <button
                  type="button"
                  onClick={() => setProdModalOpen(false)}
                  aria-label="Close modal"
                  className="rounded-lg p-1 text-neutral-500 hover:bg-neutral-100 hover:text-black"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            {modalMode === "SINGLE" || editingProduct ? (
              <form onSubmit={handleSaveProduct} className="mt-4 space-y-3.5">
                {/* Compressed WebP Image Upload */}
                <div className="flex items-center gap-3 rounded-xl border border-slate-900/10 bg-slate-50/70 p-3">
                  <img
                    src={pImageUrl || "/images/prod-oud-elixir.webp"}
                    alt="Product preview"
                    className="h-16 w-16 shrink-0 rounded-lg border border-black/10 bg-white object-cover"
                  />
                  <div className="min-w-0 flex-1 space-y-1.5">
                    <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-[#0F172A] px-3 py-1.5 text-[11px] font-bold text-white hover:opacity-95">
                      <Upload className="h-3.5 w-3.5 text-[#E7CF9B]" />
                      {uploadingSingleImg
                        ? "Compressing & Uploading..."
                        : "Upload Photo (Auto WebP)"}
                      <input
                        type="file"
                        accept="image/*"
                        disabled={uploadingSingleImg}
                        onChange={(e) => {
                          void handleSinglePhotoUpload(e.target.files?.[0]);
                          e.target.value = "";
                        }}
                        className="hidden"
                      />
                    </label>
                    <input
                      type="text"
                      value={pImageUrl}
                      onChange={(e) => setPImageUrl(e.target.value)}
                      placeholder="Image URL or /images/prod-oud-elixir.webp"
                      className="w-full rounded border border-black/15 bg-white px-2.5 py-1 text-[11px]"
                    />
                  </div>
                </div>

                <div>
                  <label className="font-semibold">Product Name</label>
                  <input
                    required
                    value={pName}
                    onChange={(e) => setPName(e.target.value)}
                    placeholder="e.g. Shahi Kashmiri Saffron"
                    className="mt-1 w-full rounded-lg border border-black/15 px-3 py-2 text-sm"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="font-semibold">Brand</label>
                    <input
                      required
                      value={pBrand}
                      onChange={(e) => setPBrand(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-black/15 px-3 py-2 text-xs"
                    />
                  </div>
                  <div>
                    <label className="font-semibold">Category</label>
                    <select
                      value={pCategory}
                      onChange={(e) => setPCategory(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-black/15 bg-white px-3 py-2 text-xs"
                    >
                      {CATEGORIES.map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {editingProduct && (
                  <label className="flex items-center gap-2 font-semibold">
                    <input
                      type="checkbox"
                      checked={pActive}
                      onChange={(e) => setPActive(e.target.checked)}
                    />
                    Visible on POS &amp; Storefront
                  </label>
                )}

                <div className="space-y-2 border-t border-black/10 pt-3">
                  <p className="font-bold uppercase tracking-wider text-neutral-600">
                    ML Variants
                  </p>
                  {pVariants.map((v, idx) => (
                    <div
                      key={idx}
                      className="grid grid-cols-4 gap-2 rounded-lg border border-black/10 bg-neutral-50 p-2"
                    >
                      <input
                        required
                        value={v.mlSize}
                        onChange={(e) =>
                          setPVariants((prev) =>
                            prev.map((it, i) =>
                              i === idx ? { ...it, mlSize: e.target.value } : it
                            )
                          )
                        }
                        placeholder="50ml"
                        className="rounded border border-black/15 bg-white px-2 py-1.5"
                      />
                      {showPrices ? (
                        <input
                          required
                          type="number"
                          value={v.price}
                          onChange={(e) =>
                            setPVariants((prev) =>
                              prev.map((it, i) =>
                                i === idx ? { ...it, price: e.target.value } : it
                              )
                            )
                          }
                          placeholder="Price ₹"
                          className="rounded border border-black/15 bg-white px-2 py-1.5"
                        />
                      ) : (
                        <span className="flex items-center justify-center text-[10px] text-neutral-500">
                          Hidden
                        </span>
                      )}
                      <input
                        required
                        value={v.sku}
                        onChange={(e) =>
                          setPVariants((prev) =>
                            prev.map((it, i) =>
                              i === idx ? { ...it, sku: e.target.value } : it
                            )
                          )
                        }
                        placeholder="SKU"
                        className="rounded border border-black/15 bg-white px-2 py-1.5"
                      />
                      {!editingProduct ? (
                        <input
                          required
                          type="number"
                          value={v.stock}
                          onChange={(e) =>
                            setPVariants((prev) =>
                              prev.map((it, i) =>
                                i === idx ? { ...it, stock: e.target.value } : it
                              )
                            )
                          }
                          placeholder="Stock"
                          className="rounded border border-black/15 bg-white px-2 py-1.5"
                        />
                      ) : (
                        <span className="flex items-center justify-center text-[10px] text-neutral-500">
                          Stock: {v.stock}
                        </span>
                      )}
                    </div>
                  ))}
                  {!editingProduct && (
                    <button
                      type="button"
                      onClick={() =>
                        setPVariants((prev) => [
                          ...prev,
                          {
                            mlSize: "100ml",
                            price: "3999",
                            stock: "10",
                            sku: `AMN-${Date.now().toString().slice(-4)}-${prev.length + 1}`,
                          },
                        ])
                      }
                      className="text-[11px] font-bold text-[#0A0A0B] underline"
                    >
                      + Add another ML variant
                    </button>
                  )}
                </div>

                <button
                  type="submit"
                  disabled={saving || uploadingSingleImg}
                  className="w-full rounded-lg bg-[#0F172A] py-3 font-bold uppercase tracking-wider text-white hover:opacity-95 disabled:opacity-50"
                >
                  {saving
                    ? "Saving..."
                    : editingProduct
                    ? "Save Changes"
                    : "Create Fragrance"}
                </button>
              </form>
            ) : (
              <form onSubmit={handleSaveBulkProducts} className="mt-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-[11px] font-medium text-neutral-600">
                    Add multiple fragrances in one batch ({bulkRows.length} rows)
                  </p>
                  <button
                    type="button"
                    onClick={() =>
                      setBulkRows((prev) => [...prev, makeBulkRow(prev.length)])
                    }
                    className="inline-flex items-center gap-1 rounded-lg border border-black/15 bg-white px-3 py-1.5 text-[11px] font-bold text-[#0F172A] hover:border-[#0F172A]"
                  >
                    <PlusCircle className="h-3.5 w-3.5" /> Add Row
                  </button>
                </div>

                <div className="space-y-2.5 max-h-[55vh] overflow-y-auto pr-1">
                  {bulkRows.map((row, idx) => (
                    <div
                      key={row.key}
                      className="rounded-xl border border-slate-900/10 bg-slate-50/70 p-3 space-y-2"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2.5">
                          <img
                            src={row.imageUrl || "/images/prod-oud-elixir.webp"}
                            alt={`Row ${idx + 1}`}
                            className="h-11 w-11 shrink-0 rounded-lg border border-black/10 bg-white object-cover"
                          />
                          <label className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1 text-[10px] font-bold text-[#0F172A] hover:border-[#0F172A]">
                            <ImagePlus className="h-3 w-3" />
                            {row.uploading ? "Uploading..." : "Upload Photo"}
                            <input
                              type="file"
                              accept="image/*"
                              disabled={row.uploading}
                              onChange={(e) => {
                                void handleBulkPhotoUpload(row.key, e.target.files?.[0]);
                                e.target.value = "";
                              }}
                              className="hidden"
                            />
                          </label>
                          <span className="text-[10px] font-bold text-neutral-400">
                            #{idx + 1}
                          </span>
                        </div>
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() =>
                              setBulkRows((prev) => [
                                ...prev,
                                {
                                  ...row,
                                  key: `row-${Date.now()}-${prev.length}`,
                                  sku: `${row.sku}-C${prev.length + 1}`,
                                },
                              ])
                            }
                            title="Duplicate row"
                            className="rounded p-1 text-neutral-600 hover:bg-white hover:text-black"
                          >
                            <Copy className="h-3.5 w-3.5" />
                          </button>
                          {bulkRows.length > 1 && (
                            <button
                              type="button"
                              onClick={() =>
                                setBulkRows((prev) =>
                                  prev.filter((it) => it.key !== row.key)
                                )
                              }
                              title="Remove row"
                              className="rounded p-1 text-red-500 hover:bg-red-50"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      </div>

                      <div className="grid gap-2 sm:grid-cols-3">
                        <input
                          required
                          value={row.name}
                          onChange={(e) =>
                            setBulkRows((prev) =>
                              prev.map((it) =>
                                it.key === row.key
                                  ? { ...it, name: e.target.value }
                                  : it
                              )
                            )
                          }
                          placeholder="Fragrance Name *"
                          className="rounded-lg border border-black/15 bg-white px-2.5 py-1.5 text-xs"
                        />
                        <input
                          value={row.brand}
                          onChange={(e) =>
                            setBulkRows((prev) =>
                              prev.map((it) =>
                                it.key === row.key
                                  ? { ...it, brand: e.target.value }
                                  : it
                              )
                            )
                          }
                          placeholder="Brand"
                          className="rounded-lg border border-black/15 bg-white px-2.5 py-1.5 text-xs"
                        />
                        <select
                          value={row.category}
                          onChange={(e) =>
                            setBulkRows((prev) =>
                              prev.map((it) =>
                                it.key === row.key
                                  ? { ...it, category: e.target.value }
                                  : it
                              )
                            )
                          }
                          className="rounded-lg border border-black/15 bg-white px-2.5 py-1.5 text-xs"
                        >
                          {CATEGORIES.map((c) => (
                            <option key={c} value={c}>
                              {c}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                        <input
                          required
                          value={row.mlSize}
                          onChange={(e) =>
                            setBulkRows((prev) =>
                              prev.map((it) =>
                                it.key === row.key
                                  ? { ...it, mlSize: e.target.value }
                                  : it
                              )
                            )
                          }
                          placeholder="Size (50ml)"
                          className="rounded-lg border border-black/15 bg-white px-2.5 py-1.5 text-xs"
                        />
                        <input
                          required
                          type="number"
                          value={row.price}
                          onChange={(e) =>
                            setBulkRows((prev) =>
                              prev.map((it) =>
                                it.key === row.key
                                  ? { ...it, price: e.target.value }
                                  : it
                              )
                            )
                          }
                          placeholder="Price ₹"
                          className="rounded-lg border border-black/15 bg-white px-2.5 py-1.5 text-xs"
                        />
                        <input
                          required
                          type="number"
                          value={row.stock}
                          onChange={(e) =>
                            setBulkRows((prev) =>
                              prev.map((it) =>
                                it.key === row.key
                                  ? { ...it, stock: e.target.value }
                                  : it
                              )
                            )
                          }
                          placeholder="Stock"
                          className="rounded-lg border border-black/15 bg-white px-2.5 py-1.5 text-xs"
                        />
                        <input
                          required
                          value={row.sku}
                          onChange={(e) =>
                            setBulkRows((prev) =>
                              prev.map((it) =>
                                it.key === row.key
                                  ? { ...it, sku: e.target.value }
                                  : it
                              )
                            )
                          }
                          placeholder="SKU *"
                          className="rounded-lg border border-black/15 bg-white px-2.5 py-1.5 text-xs"
                        />
                      </div>
                    </div>
                  ))}
                </div>

                <button
                  type="submit"
                  disabled={saving || bulkRows.some((r) => r.uploading)}
                  className="w-full rounded-lg bg-linear-to-r from-[#0F172A] to-[#2C122B] py-3 font-bold uppercase tracking-wider text-white hover:opacity-95 disabled:opacity-50"
                >
                  {saving
                    ? "Saving Batch to Supabase..."
                    : `Save All ${bulkRows.filter((r) => r.name.trim()).length || bulkRows.length} Products`}
                </button>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
