"use client";

import React, { useMemo, useState } from "react";
import {
  AlertTriangle,
  Boxes,
  Edit3,
  History,
  Lock,
  MinusCircle,
  PackagePlus,
  PlusCircle,
  Search,
  SlidersHorizontal,
  Trash2,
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

  // Add / Edit Product modal
  const [prodModalOpen, setProdModalOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [pName, setPName] = useState("");
  const [pBrand, setPBrand] = useState("AMIN Signature");
  const [pCategory, setPCategory] = useState("Oud");
  const [pActive, setPActive] = useState(true);
  const [pVariants, setPVariants] = useState<
    Array<{ id?: string; mlSize: string; price: string; stock: string; sku: string }>
  >([{ mlSize: "50ml", price: "2499", stock: "15", sku: "AMN-NEW-050" }]);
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

  const openAddProduct = () => {
    setEditingProduct(null);
    setPName("");
    setPBrand("AMIN Signature");
    setPCategory("Oud");
    setPActive(true);
    setPVariants([
      {
        mlSize: "50ml",
        price: "2499",
        stock: "20",
        sku: `AMN-${Date.now().toString().slice(-4)}`,
      },
    ]);
    setProdModalOpen(true);
  };

  const openEditProduct = (prod: Product) => {
    setEditingProduct(prod);
    setPName(prod.name);
    setPBrand(prod.brand);
    setPCategory(prod.category);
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

  const handleSaveProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      if (editingProduct) {
        await updateProduct(editingProduct.id, {
          name: pName,
          brand: pBrand,
          category: pCategory,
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
          <button
            type="button"
            onClick={openAddProduct}
            className="inline-flex items-center gap-1.5 rounded-lg bg-white px-3.5 py-2 text-xs font-bold uppercase text-[#0A0A0B] hover:bg-neutral-200"
          >
            <PackagePlus className="h-3.5 w-3.5" /> Add Product
          </button>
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
                  <div>
                    <div className="flex items-center gap-2">
                      <p className="font-serif text-lg font-bold text-[#0A0A0B]">
                        {prod.name}
                      </p>
                      {!prod.isActive && (
                        <span className="rounded bg-neutral-200 px-2 py-0.5 text-[10px] font-bold uppercase text-neutral-700">
                          Hidden
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-neutral-500">
                      {prod.brand} &middot; {prod.category}
                    </p>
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

      {/* Product Add/Edit Modal */}
      {prodModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4">
          <form
            onSubmit={handleSaveProduct}
            className="max-h-[90vh] w-full max-w-md space-y-3.5 overflow-y-auto rounded-2xl border border-black/10 bg-white p-5 text-xs text-[#0A0A0B] shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-black/10 pb-3">
              <h2 className="font-serif text-xl font-bold">
                {editingProduct ? "Edit Product" : "Add New Fragrance"}
              </h2>
              <button
                type="button"
                onClick={() => setProdModalOpen(false)}
                aria-label="Close modal"
              >
                <X className="h-4 w-4" />
              </button>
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
              disabled={saving}
              className="w-full rounded-lg bg-[#0A0A0B] py-3 font-bold uppercase tracking-wider text-white hover:bg-neutral-800 disabled:opacity-50"
            >
              {saving
                ? "Saving..."
                : editingProduct
                ? "Save Changes"
                : "Create Fragrance"}
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
