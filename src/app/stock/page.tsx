"use client";

import React, { useMemo, useState } from "react";
import {
  AlertTriangle,
  Camera,
  Copy,
  Edit3,
  History,
  ImagePlus,
  Layers,
  Lock,
  PackagePlus,
  PlusCircle,
  Search,
  SlidersHorizontal,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { InventoryIcon } from "@/components/FlutterIcons";
import { useCrmState } from "@/components/providers/CrmStateProvider";
import {
  formatDateIST,
  formatINR,
  formatVolumeMl,
  parseMlAmount,
} from "@/lib/format";
import { Product, ProductVariant } from "@/lib/types";

const CATEGORIES = [
  "Oud",
  "Attar",
  "Men",
  "Women",
  "Unisex",
  "Bakhoor",
  "Gift Sets",
  "Items",
  "Accessories",
];

function makeDefaultVariants(
  skuPrefix: string,
  stockMode: "ML_POOL" | "BOTTLES" | "ITEMS" = "ML_POOL"
) {
  if (stockMode === "BOTTLES") {
    return [
      { mlSize: "50ml", price: "1499", stock: "10", sku: `${skuPrefix}-50` },
      { mlSize: "100ml", price: "2499", stock: "10", sku: `${skuPrefix}-100` },
      { mlSize: "200ml", price: "3999", stock: "5", sku: `${skuPrefix}-200` },
    ];
  }
  if (stockMode === "ITEMS") {
    return [
      { mlSize: "1 pc", price: "499", stock: "10", sku: `${skuPrefix}-01` },
    ];
  }
  return [
    { mlSize: "3ml", price: "350", stock: "", sku: `${skuPrefix}-03` },
    { mlSize: "6ml", price: "650", stock: "", sku: `${skuPrefix}-06` },
    { mlSize: "12ml", price: "1199", stock: "", sku: `${skuPrefix}-12` },
  ];
}

export default function CrmStockPage() {
  const {
    isAdmin,
    permissions,
    showPrices,
    products,
    stockLedger,
    adjustProductMlStock,
    adjustBottleStock,
    createProduct,
    createProductsBulk,
    uploadProductImage,
    updateProduct,
    deleteProduct,
    showToast,
  } = useCrmState();

  const [tab, setTab] = useState<"STOCK" | "LEDGER">("STOCK");
  const [query, setQuery] = useState("");
  const [stockTypeFilter, setStockTypeFilter] = useState<
    "ALL" | "ML_POOL" | "BOTTLES" | "ITEMS"
  >("ALL");
  const [lowStockOnly, setLowStockOnly] = useState(false);

  // Dedicated Edit ML Stock Modal (Attars)
  const [mlTarget, setMlTarget] = useState<Product | null>(null);
  const [mlMode, setMlMode] = useState<"DELTA" | "SET">("DELTA");
  const [mlAmountStr, setMlAmountStr] = useState("100");
  const [mlNote, setMlNote] = useState("");

  // Dedicated Edit Bottle Pieces Modal (Perfumes)
  const [bottleTarget, setBottleTarget] = useState<{
    product: Product;
    variant: ProductVariant;
  } | null>(null);
  const [bottleMode, setBottleMode] = useState<"DELTA" | "SET">("DELTA");
  const [bottleAmountStr, setBottleAmountStr] = useState("5");
  const [bottleNote, setBottleNote] = useState("");

  const [deleteTarget, setDeleteTarget] = useState<Product | null>(null);
  const [deleting, setDeleting] = useState(false);

  // Add / Edit Product modal (supports Attar ML Pool & Perfume Bottle Pieces + Single / Bulk)
  const [prodModalOpen, setProdModalOpen] = useState(false);
  const [modalMode, setModalMode] = useState<"SINGLE" | "BULK">("SINGLE");
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [pStockMode, setPStockMode] = useState<"ML_POOL" | "BOTTLES" | "ITEMS">(
    "ML_POOL"
  );
  const [pName, setPName] = useState("");
  const [pBrand, setPBrand] = useState("AMIN Signature");
  const [pCategory, setPCategory] = useState("Oud");
  const [pStockMl, setPStockMl] = useState("500");
  const [pImageUrl, setPImageUrl] = useState("/images/prod-oud-elixir.webp");
  const [uploadingSingleImg, setUploadingSingleImg] = useState(false);
  const [pActive, setPActive] = useState(true);
  const [pVariants, setPVariants] = useState<
    Array<{
      id?: string;
      mlSize: string;
      price: string;
      stock: string;
      sku: string;
    }>
  >(() => makeDefaultVariants("AMN-NEW", "ML_POOL"));

  interface BulkProductDraft {
    key: string;
    stockMode: "ML_POOL" | "BOTTLES" | "ITEMS";
    name: string;
    brand: string;
    category: string;
    imageUrl: string;
    uploading: boolean;
    stockMl: string;
    price3ml: string;
    price6ml: string;
    price12ml: string;
    price50ml: string;
    stock50ml: string;
    price100ml: string;
    stock100ml: string;
    price200ml: string;
    stock200ml: string;
    priceItem: string;
    stockItem: string;
    skuPrefix: string;
  }

  const [bulkDefaultType, setBulkDefaultType] = useState<
    "ML_POOL" | "BOTTLES" | "ITEMS"
  >("ML_POOL");

  const makeBulkRow = (
    idx: number,
    stockMode: "ML_POOL" | "BOTTLES" | "ITEMS" = "ML_POOL"
  ): BulkProductDraft => {
    const stamp = Date.now().toString().slice(-4);
    return {
      key: `row-${stamp}-${idx}-${Math.random().toString(36).slice(2, 6)}`,
      stockMode,
      name: "",
      brand: "AMIN Signature",
      category:
        stockMode === "BOTTLES"
          ? "Men"
          : stockMode === "ITEMS"
          ? "Items"
          : "Oud",
      imageUrl: "/images/prod-oud-elixir.webp",
      uploading: false,
      stockMl: "500",
      price3ml: "350",
      price6ml: "650",
      price12ml: "1199",
      price50ml: "1499",
      stock50ml: "10",
      price100ml: "2499",
      stock100ml: "10",
      price200ml: "3999",
      stock200ml: "5",
      priceItem: "499",
      stockItem: "10",
      skuPrefix: `AMN-B${stamp}-${idx + 1}`,
    };
  };

  const [bulkRows, setBulkRows] = useState<BulkProductDraft[]>(() => [
    makeBulkRow(0, "ML_POOL"),
    makeBulkRow(1, "ML_POOL"),
  ]);
  const [saving, setSaving] = useState(false);

  const canStock = isAdmin || permissions.canManageStock;
  const canProducts = isAdmin || permissions.canManageProducts;

  const filteredProducts = useMemo(() => {
    return products.filter((p) => {
      const mode =
        p.stockMode === "BOTTLES"
          ? "BOTTLES"
          : p.stockMode === "ITEMS"
          ? "ITEMS"
          : "ML_POOL";
      if (stockTypeFilter !== "ALL" && mode !== stockTypeFilter) {
        return false;
      }
      if (lowStockOnly) {
        if (mode === "BOTTLES" || mode === "ITEMS") {
          const anyLow = (p.variants ?? []).some(
            (v) => v.isActive !== false && v.stock <= (v.lowStockThreshold ?? 5)
          );
          if (!anyLow) return false;
        } else if ((p.stockMl ?? 0) > (p.lowStockMlThreshold ?? 50)) {
          return false;
        }
      }
      if (query.trim()) {
        const q = query.toLowerCase();
        return (
          p.name.toLowerCase().includes(q) ||
          p.category.toLowerCase().includes(q) ||
          p.brand.toLowerCase().includes(q) ||
          (p.variants ?? []).some((v) => v.sku.toLowerCase().includes(q))
        );
      }
      return true;
    });
  }, [products, stockTypeFilter, lowStockOnly, query]);

  const filteredLedger = useMemo(() => {
    const lowVariantIds = new Set<string>();
    for (const p of products) {
      const mode =
        p.stockMode === "BOTTLES"
          ? "BOTTLES"
          : p.stockMode === "ITEMS"
          ? "ITEMS"
          : "ML_POOL";
      if (mode === "BOTTLES" || mode === "ITEMS") {
        for (const v of p.variants ?? []) {
          if (v.isActive !== false && v.stock <= (v.lowStockThreshold ?? 5)) {
            lowVariantIds.add(v.id);
          }
        }
      } else if ((p.stockMl ?? 0) <= (p.lowStockMlThreshold ?? 50)) {
        for (const v of p.variants ?? []) {
          lowVariantIds.add(v.id);
        }
      }
    }

    return stockLedger.filter((entry) => {
      const mode =
        entry.stockMode === "BOTTLES"
          ? "BOTTLES"
          : entry.stockMode === "ITEMS"
          ? "ITEMS"
          : "ML_POOL";
      if (stockTypeFilter !== "ALL" && mode !== stockTypeFilter) {
        return false;
      }
      if (lowStockOnly && !lowVariantIds.has(entry.variantId)) {
        return false;
      }
      if (query.trim()) {
        const q = query.toLowerCase();
        return (
          entry.productName.toLowerCase().includes(q) ||
          entry.sku.toLowerCase().includes(q) ||
          entry.refId.toLowerCase().includes(q) ||
          (entry.note ?? "").toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [stockLedger, products, stockTypeFilter, lowStockOnly, query]);

  if (!canStock && !canProducts) {
    return (
      <div className="amin-card p-8 text-center text-xs">
        <Lock className="mx-auto h-7 w-7 text-[#121212]" />
        <p className="mt-2 font-serif text-xl font-bold text-[#121212]">
          Inventory Restricted
        </p>
        <p className="mt-1 text-[#666666]">
          Stock &amp; Product controls are disabled by Admin Settings.
        </p>
      </div>
    );
  }

  const openAddProduct = (
    mode: "SINGLE" | "BULK" = "SINGLE",
    stockMode: "ML_POOL" | "BOTTLES" | "ITEMS" = "ML_POOL"
  ) => {
    const stamp = Date.now().toString().slice(-4);
    setEditingProduct(null);
    setModalMode(mode);
    setPStockMode(stockMode);
    setBulkDefaultType(stockMode);
    setPName("");
    setPBrand("AMIN Signature");
    setPCategory(
      stockMode === "BOTTLES" ? "Men" : stockMode === "ITEMS" ? "Items" : "Oud"
    );
    setPStockMl("500");
    setPImageUrl("/images/prod-oud-elixir.webp");
    setPActive(true);
    setPVariants(makeDefaultVariants(`AMN-${stamp}`, stockMode));
    setBulkRows([
      makeBulkRow(0, stockMode),
      makeBulkRow(1, stockMode),
    ]);
    setProdModalOpen(true);
  };

  const switchSingleStockMode = (
    nextMode: "ML_POOL" | "BOTTLES" | "ITEMS"
  ) => {
    if (editingProduct || pStockMode === nextMode) return;
    const stamp = Date.now().toString().slice(-4);
    setPStockMode(nextMode);
    setPCategory(
      nextMode === "BOTTLES" ? "Men" : nextMode === "ITEMS" ? "Items" : "Oud"
    );
    setPVariants(makeDefaultVariants(`AMN-${stamp}`, nextMode));
  };

  const openEditProduct = (prod: Product) => {
    const mode =
      prod.stockMode === "BOTTLES"
        ? "BOTTLES"
        : prod.stockMode === "ITEMS"
        ? "ITEMS"
        : "ML_POOL";
    setEditingProduct(prod);
    setModalMode("SINGLE");
    setPStockMode(mode);
    setPName(prod.name);
    setPBrand(prod.brand);
    setPCategory(prod.category);
    setPStockMl(String(prod.stockMl ?? 0));
    setPImageUrl(prod.images[0] || "/images/prod-oud-elixir.webp");
    setPActive(prod.isActive);
    setPVariants(
      prod.variants.map((v) => ({
        id: v.id,
        mlSize: v.mlSize,
        price: v.price != null ? String(v.price) : "",
        stock: String(v.stock ?? 0),
        sku: v.sku,
      }))
    );
    setProdModalOpen(true);
  };

  const openEditMlModal = (prod: Product) => {
    setMlTarget(prod);
    setMlMode("DELTA");
    setMlAmountStr("100");
    setMlNote("");
  };

  const openEditBottleModal = (product: Product, variant: ProductVariant) => {
    setBottleTarget({ product, variant });
    setBottleMode("DELTA");
    setBottleAmountStr("5");
    setBottleNote("");
  };

  const handleSinglePhotoUpload = async (file: File | undefined) => {
    if (!file) return;
    setUploadingSingleImg(true);
    try {
      const url = await uploadProductImage(file);
      setPImageUrl(url);
      showToast("Product photo saved");
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Image upload failed");
    } finally {
      setUploadingSingleImg(false);
    }
  };

  const handleBulkPhotoUpload = async (
    rowKey: string,
    file: File | undefined
  ) => {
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
      showToast("Row photo saved");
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
    const isPieceMode = pStockMode === "BOTTLES" || pStockMode === "ITEMS";
    const totalMl = isPieceMode ? 0 : Math.max(0, parseInt(pStockMl, 10) || 0);
    try {
      if (editingProduct) {
        await updateProduct(editingProduct.id, {
          name: pName,
          brand: pBrand,
          category: pCategory,
          stockMode: pStockMode,
          stockMl: pStockMode === "ML_POOL" && canStock ? totalMl : undefined,
          images: pImageUrl.trim() ? [pImageUrl.trim()] : undefined,
          isActive: pActive,
          variants:
            showPrices || (isPieceMode && canStock)
              ? pVariants.map((v) => ({
                  id: v.id,
                  mlSize: v.mlSize,
                  price: showPrices ? Number(v.price) || 0 : undefined,
                  stock:
                    isPieceMode && canStock
                      ? Math.max(0, parseInt(v.stock, 10) || 0)
                      : undefined,
                  sku: v.sku,
                }))
              : undefined,
        });
      } else {
        await createProduct({
          name: pName,
          brand: pBrand,
          category: pCategory,
          stockMode: pStockMode,
          stockMl: isPieceMode ? 0 : totalMl,
          images: pImageUrl.trim() ? [pImageUrl.trim()] : undefined,
          variants: pVariants.map((v) => {
            const sizeMl = parseMlAmount(v.mlSize);
            return {
              mlSize: v.mlSize,
              price: Number(v.price) || 0,
              stock: isPieceMode
                ? Math.max(0, parseInt(v.stock, 10) || 0)
                : Math.floor(totalMl / Math.max(1, sizeMl)),
              sku: v.sku,
            };
          }),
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
        validRows.map((r) => {
          if (r.stockMode === "ITEMS") {
            return {
              name: r.name.trim(),
              brand: r.brand.trim() || "AMIN Signature",
              category: r.category || "Items",
              stockMode: "ITEMS",
              stockMl: 0,
              images: r.imageUrl.trim() ? [r.imageUrl.trim()] : undefined,
              variants: [
                {
                  mlSize: "1 pc",
                  price: Number(r.priceItem) || 0,
                  stock: Math.max(0, parseInt(r.stockItem, 10) || 0),
                  sku: `${r.skuPrefix.trim()}-01`,
                },
              ],
            };
          }
          if (r.stockMode === "BOTTLES") {
            return {
              name: r.name.trim(),
              brand: r.brand.trim() || "AMIN Signature",
              category: r.category || "Men",
              stockMode: "BOTTLES",
              stockMl: 0,
              images: r.imageUrl.trim() ? [r.imageUrl.trim()] : undefined,
              variants: [
                {
                  mlSize: "50ml",
                  price: Number(r.price50ml) || 0,
                  stock: Math.max(0, parseInt(r.stock50ml, 10) || 0),
                  sku: `${r.skuPrefix.trim()}-50`,
                },
                {
                  mlSize: "100ml",
                  price: Number(r.price100ml) || 0,
                  stock: Math.max(0, parseInt(r.stock100ml, 10) || 0),
                  sku: `${r.skuPrefix.trim()}-100`,
                },
                {
                  mlSize: "200ml",
                  price: Number(r.price200ml) || 0,
                  stock: Math.max(0, parseInt(r.stock200ml, 10) || 0),
                  sku: `${r.skuPrefix.trim()}-200`,
                },
              ],
            };
          }
          const totalMl = Math.max(0, parseInt(r.stockMl, 10) || 0);
          return {
            name: r.name.trim(),
            brand: r.brand.trim() || "AMIN Signature",
            category: r.category || "Oud",
            stockMode: "ML_POOL",
            stockMl: totalMl,
            images: r.imageUrl.trim() ? [r.imageUrl.trim()] : undefined,
            variants: [
              {
                mlSize: "3ml",
                price: Number(r.price3ml) || 0,
                stock: Math.floor(totalMl / 3),
                sku: `${r.skuPrefix.trim()}-03`,
              },
              {
                mlSize: "6ml",
                price: Number(r.price6ml) || 0,
                stock: Math.floor(totalMl / 6),
                sku: `${r.skuPrefix.trim()}-06`,
              },
              {
                mlSize: "12ml",
                price: Number(r.price12ml) || 0,
                stock: Math.floor(totalMl / 12),
                sku: `${r.skuPrefix.trim()}-12`,
              },
            ],
          };
        })
      );
      setProdModalOpen(false);
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "Bulk product save failed"
      );
    } finally {
      setSaving(false);
    }
  };

  const handleSaveMlAdjustment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!mlTarget) return;
    const val = parseInt(mlAmountStr, 10);
    if (Number.isNaN(val) || (mlMode === "DELTA" && val === 0) || (mlMode === "SET" && val < 0)) {
      showToast(
        mlMode === "SET"
          ? "Enter a valid non-negative ML total"
          : "Enter a non-zero ML adjustment amount"
      );
      return;
    }
    setSaving(true);
    try {
      await adjustProductMlStock(mlTarget.id, val, mlMode, mlNote);
      setMlTarget(null);
      setMlNote("");
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Stock update failed");
    } finally {
      setSaving(false);
    }
  };

  const handleSaveBottleAdjustment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!bottleTarget) return;
    const val = parseInt(bottleAmountStr, 10);
    if (
      Number.isNaN(val) ||
      (bottleMode === "DELTA" && val === 0) ||
      (bottleMode === "SET" && val < 0)
    ) {
      showToast(
        bottleMode === "SET"
          ? "Enter a valid non-negative piece count"
          : "Enter a non-zero piece adjustment"
      );
      return;
    }
    setSaving(true);
    try {
      await adjustBottleStock(
        bottleTarget.variant.id,
        val,
        bottleMode,
        bottleNote
      );
      setBottleTarget(null);
      setBottleNote("");
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Bottle qty update failed");
    } finally {
      setSaving(false);
    }
  };

  const previewNewMl = mlTarget
    ? mlMode === "SET"
      ? Math.max(0, parseInt(mlAmountStr, 10) || 0)
      : Math.max(0, (mlTarget.stockMl ?? 0) + (parseInt(mlAmountStr, 10) || 0))
    : 0;

  const previewNewBottleQty = bottleTarget
    ? bottleMode === "SET"
      ? Math.max(0, parseInt(bottleAmountStr, 10) || 0)
      : Math.max(
          0,
          (bottleTarget.variant.stock ?? 0) + (parseInt(bottleAmountStr, 10) || 0)
        )
    : 0;

  return (
    <div className="space-y-4 pb-10">
      {/* Obsidian Hero Strip (Flutter OwnerStockScreen style) */}
      <div className="crm-hero-strip flex flex-wrap items-center justify-between gap-3 rounded-[4px] p-4 text-white">
        <div className="flex items-center gap-3">
          <span className="flex h-10 w-10 items-center justify-center rounded-[4px] border border-[#C5A059]/30 bg-white/5 text-[#D4AF37]">
            <InventoryIcon className="h-5 w-5" />
          </span>
          <div>
            <h1 className="font-serif text-xl font-bold text-white sm:text-2xl">
              Central Inventory &amp; Stock
            </h1>
            <p className="text-xs text-[#C5A059]">
              Attars in bulk ML &middot; Perfumes in bottles &middot; Individual
              products in pieces
            </p>
          </div>
        </div>
        {canProducts && (isAdmin || showPrices) && (
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => openAddProduct("SINGLE", "ML_POOL")}
              className="inline-flex items-center gap-1.5 rounded-[4px] bg-[#D4AF37] px-3.5 py-2 text-xs font-bold uppercase text-[#121212] hover:bg-[#C5A059]"
            >
              <PackagePlus className="h-3.5 w-3.5" /> Add Attar
            </button>
            <button
              type="button"
              onClick={() => openAddProduct("SINGLE", "BOTTLES")}
              className="inline-flex items-center gap-1.5 rounded-[4px] border border-[#D4AF37]/60 bg-white/10 px-3.5 py-2 text-xs font-bold uppercase text-[#D4AF37] hover:bg-white/20"
            >
              <PackagePlus className="h-3.5 w-3.5" /> Add Perfume
            </button>
            <button
              type="button"
              onClick={() => openAddProduct("SINGLE", "ITEMS")}
              className="inline-flex items-center gap-1.5 rounded-[4px] border border-[#D4AF37]/60 bg-white/10 px-3.5 py-2 text-xs font-bold uppercase text-white hover:bg-white/20"
            >
              <PackagePlus className="h-3.5 w-3.5 text-[#D4AF37]" /> Add Item
            </button>
            <button
              type="button"
              onClick={() => openAddProduct("BULK", "ML_POOL")}
              className="inline-flex items-center gap-1.5 rounded-[4px] border border-[#C5A059]/45 bg-white/10 px-3.5 py-2 text-xs font-bold uppercase text-white hover:bg-white/20"
            >
              <Layers className="h-3.5 w-3.5 text-[#D4AF37]" /> Bulk Add
            </button>
          </div>
        )}
      </div>

      {/* Sub-Tabs */}
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => setTab("STOCK")}
          className={`inline-flex items-center gap-1.5 rounded-[4px] px-4 py-2 text-xs font-bold uppercase transition-colors ${
            tab === "STOCK"
              ? "bg-[#121212] text-[#D4AF37]"
              : "border border-[#E5DFD3] bg-white text-[#666666] hover:border-[#121212]"
          }`}
        >
          <InventoryIcon className="h-3.5 w-3.5" /> Inventory ({products.length})
        </button>
        {canStock && (
          <button
            type="button"
            onClick={() => setTab("LEDGER")}
            className={`inline-flex items-center gap-1.5 rounded-[4px] px-4 py-2 text-xs font-bold uppercase transition-colors ${
              tab === "LEDGER"
                ? "bg-[#121212] text-[#D4AF37]"
                : "border border-[#E5DFD3] bg-white text-[#666666] hover:border-[#121212]"
            }`}
          >
            <History className="h-3.5 w-3.5" /> Stock Ledger (
            {stockLedger.length})
          </button>
        )}
      </div>

      {tab === "STOCK" ? (
        <>
          <div className="amin-card flex flex-wrap items-center gap-2 p-3.5">
            <div className="relative min-w-[200px] flex-1">
              <Search className="absolute left-3 top-2.5 h-4 w-4 text-[#666666]" />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search fragrance name, category, or SKU..."
                className="w-full rounded-[4px] border border-[#E5DFD3] bg-[#F9F6F0] py-2 pl-9 pr-3 text-xs text-[#121212] outline-none focus:border-[#C5A059] focus:bg-white"
              />
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  { id: "ALL", label: "All Items" },
                  { id: "ML_POOL", label: "Attars (ML)" },
                  { id: "BOTTLES", label: "Perfumes (Bottles)" },
                  { id: "ITEMS", label: "Products / Items (Pcs)" },
                ] as const
              ).map((f) => {
                const isActivePill = !lowStockOnly && stockTypeFilter === f.id;
                return (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => {
                      setStockTypeFilter(f.id);
                      setLowStockOnly(false);
                    }}
                    className={`rounded-[4px] border px-2.5 py-2 text-[11px] font-bold transition-colors ${
                      isActivePill
                        ? "border-[#121212] bg-[#121212] text-[#D4AF37]"
                        : "border-[#E5DFD3] bg-white text-[#666666] hover:border-[#121212]"
                    }`}
                  >
                    {f.label}
                  </button>
                );
              })}
              <button
                type="button"
                onClick={() => {
                  setStockTypeFilter("ALL");
                  setLowStockOnly((prev) => !prev);
                }}
                className={`inline-flex items-center gap-1.5 rounded-[4px] border px-3 py-2 text-xs font-bold transition-colors ${
                  lowStockOnly
                    ? "border-[#B45309] bg-[#B45309] text-white"
                    : "border-[#E5DFD3] bg-white text-[#666666] hover:border-[#121212]"
                }`}
              >
                <AlertTriangle className="h-3.5 w-3.5" /> Low Stock Only
              </button>
            </div>
          </div>

          <div className="space-y-3">
            {filteredProducts.length === 0 ? (
              <div className="amin-card p-8 text-center text-xs">
                <p className="font-serif text-base font-bold text-[#121212]">
                  {lowStockOnly
                    ? "No Low Stock Items Right Now"
                    : stockTypeFilter === "BOTTLES"
                    ? "No Perfume Bottle Products Added Yet"
                    : stockTypeFilter === "ITEMS"
                    ? "No Individual Items / Products Added Yet"
                    : "No Matching Fragrances Found"}
                </p>
                <p className="mt-1 text-[#666666]">
                  {lowStockOnly
                    ? "All attar ML pools (above 50 ml) and piece stocks (above 5 pcs) are healthy."
                    : stockTypeFilter === "BOTTLES"
                    ? 'Click "Add Perfume" above to add 50ml / 100ml / 200ml bottle perfumes.'
                    : stockTypeFilter === "ITEMS"
                    ? 'Click "Add Item" above to add standalone products with name, photo, price, and piece count.'
                    : "Try clearing search text or viewing all inventory items."}
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setLowStockOnly(false);
                    setStockTypeFilter("ALL");
                    setQuery("");
                  }}
                  className="mt-3 rounded-[4px] bg-[#121212] px-4 py-2 text-[11px] font-bold uppercase text-[#D4AF37] hover:bg-neutral-800"
                >
                  Show All Items
                </button>
              </div>
            ) : (
              filteredProducts.map((prod) => {
              const isPieceMode =
                prod.stockMode === "BOTTLES" || prod.stockMode === "ITEMS";
              const isItemMode = prod.stockMode === "ITEMS";
              const isBottleMode = isPieceMode;
              const activeVariants = prod.variants.filter(
                (v) => v.isActive !== false
              );
              const totalMl = prod.stockMl ?? 0;
              const lowMl = totalMl <= (prod.lowStockMlThreshold ?? 50);
              const totalPcs = activeVariants.reduce(
                (s, v) => s + Math.max(0, v.stock),
                0
              );
              const lowBottles = activeVariants.some(
                (v) => v.stock <= (v.lowStockThreshold ?? 5)
              );

              return (
                <div key={prod.id} className="amin-card p-4 text-xs">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="flex min-w-0 items-center gap-3">
                      <img
                        src={prod.images[0] || "/images/prod-oud-elixir.webp"}
                        alt={prod.name}
                        onError={(e) => {
                          e.currentTarget.onerror = null;
                          e.currentTarget.src = "/images/prod-oud-elixir.webp";
                        }}
                        className="h-14 w-14 shrink-0 rounded-[4px] border border-[#E5DFD3] bg-[#F4EFE4] object-cover"
                      />
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="truncate font-serif text-lg font-bold text-[#121212]">
                            {prod.name}
                          </p>
                          {isBottleMode ? (
                            <span
                              className={`rounded-[4px] px-2.5 py-0.5 text-[11px] font-bold ${
                                totalPcs <= 0
                                  ? "bg-[#B91C1C]/10 text-[#B91C1C]"
                                  : lowBottles
                                  ? "bg-[#B45309]/15 text-[#B45309]"
                                  : "bg-[#157A4F]/10 text-[#157A4F]"
                              }`}
                            >
                              {totalPcs}{" "}
                              {isItemMode
                                ? "pcs available"
                                : "bottles available"}
                            </span>
                          ) : (
                            <span
                              className={`rounded-[4px] px-2.5 py-0.5 text-[11px] font-bold ${
                                totalMl <= 0
                                  ? "bg-[#B91C1C]/10 text-[#B91C1C]"
                                  : lowMl
                                  ? "bg-[#B45309]/15 text-[#B45309]"
                                  : "bg-[#157A4F]/10 text-[#157A4F]"
                              }`}
                            >
                              {formatVolumeMl(totalMl)} available
                            </span>
                          )}
                          <span className="shrink-0 rounded-[4px] border border-[#C5A059]/40 bg-[#F9F6F0] px-2 py-0.5 text-[10px] font-bold uppercase text-[#9C7A38]">
                            {isItemMode
                              ? "Item · Pieces"
                              : isBottleMode
                              ? "Perfume · Bottles"
                              : "Attar · ML Pool"}
                          </span>
                          {!prod.isActive && (
                            <span className="shrink-0 rounded-[4px] bg-neutral-200 px-2 py-0.5 text-[10px] font-bold uppercase text-neutral-700">
                              Hidden
                            </span>
                          )}
                        </div>
                        <p className="mt-0.5 text-[11px] text-[#666666]">
                          {prod.brand} &middot; {prod.category}
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      {canStock && !isBottleMode && (
                        <button
                          type="button"
                          onClick={() => openEditMlModal(prod)}
                          aria-label={`Edit Stock for ${prod.name}`}
                          className="inline-flex items-center gap-1 rounded-[4px] bg-[#121212] px-3 py-1.5 text-[11px] font-bold text-[#D4AF37] hover:bg-neutral-800"
                        >
                          <SlidersHorizontal className="h-3.5 w-3.5" /> Edit
                          Stock
                        </button>
                      )}
                      {canProducts && (
                        <button
                          type="button"
                          onClick={() => openEditProduct(prod)}
                          aria-label={`Edit ${prod.name}`}
                          className="inline-flex items-center gap-1 rounded-[4px] border border-[#E5DFD3] bg-white px-2.5 py-1.5 text-[11px] font-semibold text-[#121212] hover:border-[#121212]"
                        >
                          <Edit3 className="h-3 w-3" /> Edit Details
                        </button>
                      )}
                      {isAdmin && (
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(prod)}
                          aria-label={`Delete ${prod.name}`}
                          className="rounded-[4px] border border-[#B91C1C]/25 p-1.5 text-[#B91C1C] hover:bg-[#B91C1C]/10"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Variants: per-bottle pieces & Edit Qty for Perfumes OR derived ML deduction for Attars */}
                  <div className="mt-3 grid gap-2 border-t border-[#E5DFD3] pt-3 sm:grid-cols-3">
                    {activeVariants.map((v) => {
                      const unitMl = parseMlAmount(v.mlSize);
                      return (
                        <div
                          key={v.id}
                          className="flex items-center justify-between gap-2 rounded-[4px] border border-[#E5DFD3] bg-[#F9F6F0] px-3 py-2"
                        >
                          <div className="min-w-0">
                            <p className="font-bold text-[#121212]">
                              {v.mlSize}
                              {showPrices ? ` · ${formatINR(v.price)}` : ""}
                            </p>
                            <p className="truncate font-mono text-[10px] text-[#666666]">
                              SKU {v.sku}
                            </p>
                          </div>
                          {isBottleMode ? (
                            <div className="flex shrink-0 items-center gap-1.5">
                              <span
                                className={`rounded-[4px] border px-2 py-0.5 text-[10.5px] font-bold ${
                                  v.stock <= 0
                                    ? "border-[#B91C1C]/30 bg-[#B91C1C]/10 text-[#B91C1C]"
                                    : v.stock <= (v.lowStockThreshold ?? 5)
                                    ? "border-[#B45309]/30 bg-[#B45309]/10 text-[#B45309]"
                                    : "border-[#157A4F]/30 bg-[#157A4F]/10 text-[#157A4F]"
                                }`}
                              >
                                {v.stock} pcs
                              </span>
                              {canStock && (
                                <button
                                  type="button"
                                  onClick={() => openEditBottleModal(prod, v)}
                                  className="rounded-[4px] bg-[#121212] px-2 py-1 text-[10px] font-bold text-[#D4AF37] hover:bg-neutral-800"
                                >
                                  Edit Qty
                                </button>
                              )}
                            </div>
                          ) : (
                            <span
                              className={`rounded-[4px] border px-2 py-0.5 text-[10.5px] font-bold ${
                                totalMl < unitMl
                                  ? "border-[#B91C1C]/30 bg-[#B91C1C]/10 text-[#B91C1C]"
                                  : "border-[#E5DFD3] bg-white text-[#121212]"
                              }`}
                            >
                              -{unitMl} ml / sale
                            </span>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
              })
            )}
          </div>
        </>
      ) : (
        <div className="space-y-3">
          <div className="amin-card flex flex-wrap items-center gap-2 p-3.5">
            <div className="relative min-w-[200px] flex-1">
              <Search className="absolute left-3 top-2.5 h-4 w-4 text-[#666666]" />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search ledger by perfume, SKU, or ref..."
                className="w-full rounded-[4px] border border-[#E5DFD3] bg-[#F9F6F0] py-2 pl-9 pr-3 text-xs text-[#121212] outline-none focus:border-[#C5A059] focus:bg-white"
              />
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  { id: "ALL", label: "All Items" },
                  { id: "ML_POOL", label: "Attars (ML)" },
                  { id: "BOTTLES", label: "Perfumes (Bottles)" },
                  { id: "ITEMS", label: "Products / Items (Pcs)" },
                ] as const
              ).map((f) => {
                const isActivePill = !lowStockOnly && stockTypeFilter === f.id;
                return (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => {
                      setStockTypeFilter(f.id);
                      setLowStockOnly(false);
                    }}
                    className={`rounded-[4px] border px-2.5 py-2 text-[11px] font-bold transition-colors ${
                      isActivePill
                        ? "border-[#121212] bg-[#121212] text-[#D4AF37]"
                        : "border-[#E5DFD3] bg-white text-[#666666] hover:border-[#121212]"
                    }`}
                  >
                    {f.label}
                  </button>
                );
              })}
              <button
                type="button"
                onClick={() => {
                  setStockTypeFilter("ALL");
                  setLowStockOnly((prev) => !prev);
                }}
                className={`inline-flex items-center gap-1.5 rounded-[4px] border px-3 py-2 text-xs font-bold transition-colors ${
                  lowStockOnly
                    ? "border-[#B45309] bg-[#B45309] text-white"
                    : "border-[#E5DFD3] bg-white text-[#666666] hover:border-[#121212]"
                }`}
              >
                <AlertTriangle className="h-3.5 w-3.5" /> Low Stock Only
              </button>
            </div>
          </div>

          {filteredLedger.length === 0 ? (
            <div className="amin-card p-8 text-center text-xs text-[#666666]">
              No matching stock ledger activity.
              <div className="mt-3">
                <button
                  type="button"
                  onClick={() => {
                    setLowStockOnly(false);
                    setStockTypeFilter("ALL");
                    setQuery("");
                  }}
                  className="rounded-[4px] bg-[#121212] px-4 py-2 text-[11px] font-bold uppercase text-[#D4AF37]"
                >
                  Show All Entries
                </button>
              </div>
            </div>
          ) : (
            filteredLedger.map((entry) => (
              <div
                key={entry.id}
                className="amin-card flex flex-wrap items-center justify-between gap-2 p-3.5 text-xs"
              >
                <div>
                  <p className="font-bold text-[#121212]">
                    {entry.productName} ({entry.mlSize}){" "}
                    <span className="font-mono text-[10.5px] font-normal text-[#666666]">
                      {entry.sku}
                    </span>
                  </p>
                  <p className="mt-0.5 text-[11px] text-[#666666]">
                    {entry.reason} &middot; Ref {entry.refId} &middot;{" "}
                    {entry.userName} &middot; {formatDateIST(entry.timestamp)}
                  </p>
                  {entry.note && (
                    <p className="mt-0.5 text-[11px] italic text-[#666666]">
                      {entry.note}
                    </p>
                  )}
                </div>
                <div className="text-right">
                  <span
                    className={`inline-block rounded-[4px] px-2.5 py-0.5 font-bold ${
                      entry.change >= 0
                        ? "bg-[#157A4F]/10 text-[#157A4F]"
                        : "bg-[#B91C1C]/10 text-[#B91C1C]"
                    }`}
                  >
                    {entry.change >= 0 ? `+${entry.change}` : entry.change}{" "}
                    {entry.stockMode === "BOTTLES" ||
                    entry.stockMode === "ITEMS"
                      ? "pcs"
                      : "ml"}
                  </span>
                  <p className="mt-1 text-[11px] font-semibold text-[#666666]">
                    Bal: {entry.balanceAfter}{" "}
                    {entry.stockMode === "BOTTLES" ||
                    entry.stockMode === "ITEMS"
                      ? "pcs"
                      : "ml"}
                  </p>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* Intentional Edit Stock ML Modal */}
      {mlTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <form
            onSubmit={handleSaveMlAdjustment}
            className="w-full max-w-sm space-y-4 rounded-[4px] border border-[#E5DFD3] bg-[#F9F6F0] p-5 text-xs text-[#121212] shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-[#E5DFD3] pb-3">
              <div>
                <h2 className="font-serif text-lg font-bold text-[#121212]">
                  Edit Stock Pool (ML)
                </h2>
                <p className="text-[11px] text-[#666666]">
                  {mlTarget.name} &middot; Current:{" "}
                  <strong className="text-[#121212]">
                    {mlTarget.stockMl ?? 0} ml
                  </strong>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setMlTarget(null)}
                aria-label="Close stock modal"
                className="rounded-[4px] p-1 text-[#666666] hover:bg-white hover:text-[#121212]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => {
                  setMlMode("DELTA");
                  setMlAmountStr("100");
                }}
                className={`rounded-[4px] border py-2 text-[11px] font-bold uppercase ${
                  mlMode === "DELTA"
                    ? "border-[#121212] bg-[#121212] text-[#D4AF37]"
                    : "border-[#E5DFD3] bg-white text-[#666666]"
                }`}
              >
                Add / Deduct ML
              </button>
              <button
                type="button"
                onClick={() => {
                  setMlMode("SET");
                  setMlAmountStr(String(mlTarget.stockMl ?? 0));
                }}
                className={`rounded-[4px] border py-2 text-[11px] font-bold uppercase ${
                  mlMode === "SET"
                    ? "border-[#121212] bg-[#121212] text-[#D4AF37]"
                    : "border-[#E5DFD3] bg-white text-[#666666]"
                }`}
              >
                Set Exact Total ML
              </button>
            </div>

            <div>
              <label className="font-semibold">
                {mlMode === "SET"
                  ? "New Total Stock (ml)"
                  : "Change in ml (+ to restock, - to deduct)"}
              </label>
              <input
                type="number"
                required
                value={mlAmountStr}
                onChange={(e) => setMlAmountStr(e.target.value)}
                className="mt-1 w-full rounded-[4px] border border-[#E5DFD3] bg-white px-3 py-2 text-sm font-bold text-[#121212] outline-none focus:border-[#C5A059]"
              />
              {mlMode === "DELTA" && (
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {["50", "100", "250", "500", "-50"].map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setMlAmountStr(preset)}
                      className="rounded-[4px] border border-[#E5DFD3] bg-white px-2.5 py-1 text-[10px] font-bold text-[#121212] hover:border-[#C5A059]"
                    >
                      {Number(preset) > 0 ? `+${preset}ml` : `${preset}ml`}
                    </button>
                  ))}
                </div>
              )}
              <p className="mt-2 rounded-[4px] border border-[#C5A059]/30 bg-white px-3 py-1.5 text-[11px] font-semibold text-[#121212]">
                New Balance Preview:{" "}
                <span className="text-[#157A4F]">{previewNewMl} ml</span>
              </p>
            </div>

            <div>
              <label className="font-semibold">Batch / Reason Note</label>
              <input
                value={mlNote}
                onChange={(e) => setMlNote(e.target.value)}
                placeholder="e.g. Fresh Kannauj distillation batch"
                className="mt-1 w-full rounded-[4px] border border-[#E5DFD3] bg-white px-3 py-2 text-xs outline-none focus:border-[#C5A059]"
              />
            </div>

            <button
              type="submit"
              disabled={saving}
              className="w-full rounded-[4px] bg-[#121212] py-3 font-bold uppercase tracking-wider text-[#D4AF37] hover:bg-neutral-800 disabled:opacity-50"
            >
              {saving ? "Updating Stock..." : "Save Stock Update"}
            </button>
          </form>
        </div>
      )}

      {/* Intentional Edit Bottle Pieces Modal (Perfumes) */}
      {bottleTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <form
            onSubmit={handleSaveBottleAdjustment}
            className="w-full max-w-sm space-y-4 rounded-[4px] border border-[#E5DFD3] bg-[#F9F6F0] p-5 text-xs text-[#121212] shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-[#E5DFD3] pb-3">
              <div>
                <h2 className="font-serif text-lg font-bold text-[#121212]">
                  Edit Bottle Quantity ({bottleTarget.variant.mlSize})
                </h2>
                <p className="text-[11px] text-[#666666]">
                  {bottleTarget.product.name} &middot; Current:{" "}
                  <strong className="text-[#121212]">
                    {bottleTarget.variant.stock} pcs
                  </strong>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setBottleTarget(null)}
                aria-label="Close bottle stock modal"
                className="rounded-[4px] p-1 text-[#666666] hover:bg-white hover:text-[#121212]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => {
                  setBottleMode("DELTA");
                  setBottleAmountStr("5");
                }}
                className={`rounded-[4px] border py-2 text-[11px] font-bold uppercase ${
                  bottleMode === "DELTA"
                    ? "border-[#121212] bg-[#121212] text-[#D4AF37]"
                    : "border-[#E5DFD3] bg-white text-[#666666]"
                }`}
              >
                Add / Deduct Pcs
              </button>
              <button
                type="button"
                onClick={() => {
                  setBottleMode("SET");
                  setBottleAmountStr(String(bottleTarget.variant.stock ?? 0));
                }}
                className={`rounded-[4px] border py-2 text-[11px] font-bold uppercase ${
                  bottleMode === "SET"
                    ? "border-[#121212] bg-[#121212] text-[#D4AF37]"
                    : "border-[#E5DFD3] bg-white text-[#666666]"
                }`}
              >
                Set Exact Pieces
              </button>
            </div>

            <div>
              <label className="font-semibold">
                {bottleMode === "SET"
                  ? "New Bottle Count (pcs)"
                  : "Change in pieces (+ to restock, - to deduct)"}
              </label>
              <input
                type="number"
                required
                value={bottleAmountStr}
                onChange={(e) => setBottleAmountStr(e.target.value)}
                className="mt-1 w-full rounded-[4px] border border-[#E5DFD3] bg-white px-3 py-2 text-sm font-bold text-[#121212] outline-none focus:border-[#C5A059]"
              />
              {bottleMode === "DELTA" && (
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {["1", "5", "10", "25", "-1"].map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setBottleAmountStr(preset)}
                      className="rounded-[4px] border border-[#E5DFD3] bg-white px-2.5 py-1 text-[10px] font-bold text-[#121212] hover:border-[#C5A059]"
                    >
                      {Number(preset) > 0 ? `+${preset} pcs` : `${preset} pc`}
                    </button>
                  ))}
                </div>
              )}
              <p className="mt-2 rounded-[4px] border border-[#C5A059]/30 bg-white px-3 py-1.5 text-[11px] font-semibold text-[#121212]">
                New Balance Preview:{" "}
                <span className="text-[#157A4F]">
                  {previewNewBottleQty} pcs
                </span>
              </p>
            </div>

            <div>
              <label className="font-semibold">Reason / Batch Note</label>
              <input
                value={bottleNote}
                onChange={(e) => setBottleNote(e.target.value)}
                placeholder="e.g. Restocked 100ml boxed bottles"
                className="mt-1 w-full rounded-[4px] border border-[#E5DFD3] bg-white px-3 py-2 text-xs outline-none focus:border-[#C5A059]"
              />
            </div>

            <button
              type="submit"
              disabled={saving}
              className="w-full rounded-[4px] bg-[#121212] py-3 font-bold uppercase tracking-wider text-[#D4AF37] hover:bg-neutral-800 disabled:opacity-50"
            >
              {saving ? "Updating Bottles..." : "Save Bottle Stock"}
            </button>
          </form>
        </div>
      )}

      {/* Product Single / Bulk Add & Edit Modal */}
      {prodModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-3 sm:p-4">
          <div
            className={`max-h-[92vh] w-full overflow-y-auto rounded-[4px] border border-[#E5DFD3] bg-[#F9F6F0] p-5 text-xs text-[#121212] shadow-2xl ${
              modalMode === "BULK" && !editingProduct ? "max-w-3xl" : "max-w-md"
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E5DFD3] pb-3">
              <div>
                <h2 className="font-serif text-xl font-bold text-[#121212]">
                  {editingProduct
                    ? "Edit Product Details"
                    : modalMode === "BULK"
                    ? "Bulk Add Fragrances"
                    : "Add New Fragrance"}
                </h2>
                <p className="text-[11px] text-[#666666]">
                  Upload from camera or phone gallery &middot; syncs across store
                </p>
              </div>
              <div className="flex items-center gap-2">
                {!editingProduct && (
                  <div className="flex rounded-[4px] border border-[#E5DFD3] bg-white p-0.5 text-[10px] font-bold uppercase">
                    <button
                      type="button"
                      onClick={() => setModalMode("SINGLE")}
                      className={`rounded-[3px] px-2.5 py-1 ${
                        modalMode === "SINGLE"
                          ? "bg-[#121212] text-[#D4AF37]"
                          : "text-[#666666]"
                      }`}
                    >
                      Single
                    </button>
                    <button
                      type="button"
                      onClick={() => setModalMode("BULK")}
                      className={`rounded-[3px] px-2.5 py-1 ${
                        modalMode === "BULK"
                          ? "bg-[#121212] text-[#D4AF37]"
                          : "text-[#666666]"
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
                  className="rounded-[4px] p-1 text-[#666666] hover:bg-white hover:text-[#121212]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            {modalMode === "SINGLE" || editingProduct ? (
              <form onSubmit={handleSaveProduct} className="mt-4 space-y-3.5">
                {/* Three Product Type Sections: Attar (ML Pool), Perfume (Bottles), or Individual Items (Pieces) */}
                {!editingProduct ? (
                  <div className="space-y-1.5">
                    <p className="text-[10.5px] font-bold uppercase tracking-wider text-[#666666]">
                      Select Product Type Section
                    </p>
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                      <button
                        type="button"
                        onClick={() => switchSingleStockMode("ML_POOL")}
                        className={`rounded-[4px] border p-2.5 text-left transition-colors ${
                          pStockMode === "ML_POOL"
                            ? "border-[#121212] bg-[#121212] text-white"
                            : "border-[#E5DFD3] bg-white text-[#121212] hover:border-[#121212]"
                        }`}
                      >
                        <p
                          className={`text-xs font-bold ${
                            pStockMode === "ML_POOL"
                              ? "text-[#D4AF37]"
                              : "text-[#121212]"
                          }`}
                        >
                          Attar (Liters / ML Pool)
                        </p>
                        <p
                          className={`mt-0.5 text-[10px] ${
                            pStockMode === "ML_POOL"
                              ? "text-white/75"
                              : "text-[#666666]"
                          }`}
                        >
                          Bulk ml for 3ml, 6ml, 12ml
                        </p>
                      </button>
                      <button
                        type="button"
                        onClick={() => switchSingleStockMode("BOTTLES")}
                        className={`rounded-[4px] border p-2.5 text-left transition-colors ${
                          pStockMode === "BOTTLES"
                            ? "border-[#121212] bg-[#121212] text-white"
                            : "border-[#E5DFD3] bg-white text-[#121212] hover:border-[#121212]"
                        }`}
                      >
                        <p
                          className={`text-xs font-bold ${
                            pStockMode === "BOTTLES"
                              ? "text-[#D4AF37]"
                              : "text-[#121212]"
                          }`}
                        >
                          Perfume (Per-Bottle Qty)
                        </p>
                        <p
                          className={`mt-0.5 text-[10px] ${
                            pStockMode === "BOTTLES"
                              ? "text-white/75"
                              : "text-[#666666]"
                          }`}
                        >
                          Pieces per 50, 100, 200ml
                        </p>
                      </button>
                      <button
                        type="button"
                        onClick={() => switchSingleStockMode("ITEMS")}
                        className={`rounded-[4px] border p-2.5 text-left transition-colors ${
                          pStockMode === "ITEMS"
                            ? "border-[#121212] bg-[#121212] text-white"
                            : "border-[#E5DFD3] bg-white text-[#121212] hover:border-[#121212]"
                        }`}
                      >
                        <p
                          className={`text-xs font-bold ${
                            pStockMode === "ITEMS"
                              ? "text-[#D4AF37]"
                              : "text-[#121212]"
                          }`}
                        >
                          Products / Items (Pieces)
                        </p>
                        <p
                          className={`mt-0.5 text-[10px] ${
                            pStockMode === "ITEMS"
                              ? "text-white/75"
                              : "text-[#666666]"
                          }`}
                        >
                          Name, photo &amp; piece count
                        </p>
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="rounded-[4px] border border-[#C5A059]/40 bg-white px-3 py-1.5 text-[11px] font-bold text-[#121212]">
                    Tracking Mode:{" "}
                    <span className="text-[#9C7A38]">
                      {pStockMode === "ITEMS"
                        ? "Products / Items (Piece Count)"
                        : pStockMode === "BOTTLES"
                        ? "Perfume (Per-Bottle Pieces)"
                        : "Attar (Bulk ML Pool)"}
                    </span>
                  </div>
                )}

                <div className="flex items-center gap-3 rounded-[4px] border border-[#E5DFD3] bg-white p-3">
                  <img
                    src={pImageUrl || "/images/prod-oud-elixir.webp"}
                    alt="Product preview"
                    className="h-16 w-16 shrink-0 rounded-[4px] border border-[#E5DFD3] bg-[#F4EFE4] object-cover"
                  />
                  <div className="min-w-0 flex-1 space-y-1.5">
                    <div className="flex flex-wrap gap-1.5">
                      <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-[4px] bg-[#121212] px-3 py-1.5 text-[11px] font-bold text-[#D4AF37] hover:bg-neutral-800">
                        <Upload className="h-3.5 w-3.5" />
                        {uploadingSingleImg ? "Uploading..." : "Upload Photo"}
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
                      <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-[4px] border border-[#E5DFD3] bg-[#F9F6F0] px-2.5 py-1.5 text-[11px] font-bold text-[#121212] hover:border-[#121212]">
                        <Camera className="h-3.5 w-3.5" />
                        Camera
                        <input
                          type="file"
                          accept="image/*"
                          capture="environment"
                          disabled={uploadingSingleImg}
                          onChange={(e) => {
                            void handleSinglePhotoUpload(e.target.files?.[0]);
                            e.target.value = "";
                          }}
                          className="hidden"
                        />
                      </label>
                    </div>
                    <input
                      type="text"
                      value={pImageUrl}
                      onChange={(e) => setPImageUrl(e.target.value)}
                      placeholder="Image URL or /images/prod-oud-elixir.webp"
                      className="w-full rounded-[4px] border border-[#E5DFD3] bg-[#F9F6F0] px-2.5 py-1 text-[11px]"
                    />
                  </div>
                </div>

                <div>
                  <label className="font-semibold">
                    {pStockMode === "ITEMS"
                      ? "Product / Item Name"
                      : pStockMode === "BOTTLES"
                      ? "Perfume Name"
                      : "Attar Name"}
                  </label>
                  <input
                    required
                    value={pName}
                    onChange={(e) => setPName(e.target.value)}
                    placeholder={
                      pStockMode === "ITEMS"
                        ? "e.g. Electric Bakhoor Stand / Gift Box"
                        : pStockMode === "BOTTLES"
                        ? "e.g. Velvet Amber Noir EDP"
                        : "e.g. Shahi Kashmiri Saffron"
                    }
                    className="mt-1 w-full rounded-[4px] border border-[#E5DFD3] bg-white px-3 py-2 text-sm"
                  />
                </div>

                <div
                  className={`grid gap-2.5 ${
                    pStockMode === "BOTTLES" || pStockMode === "ITEMS"
                      ? "grid-cols-2"
                      : "grid-cols-3"
                  }`}
                >
                  <div>
                    <label className="font-semibold">Brand</label>
                    <input
                      required
                      value={pBrand}
                      onChange={(e) => setPBrand(e.target.value)}
                      className="mt-1 w-full rounded-[4px] border border-[#E5DFD3] bg-white px-2.5 py-2 text-xs"
                    />
                  </div>
                  <div>
                    <label className="font-semibold">Category</label>
                    <select
                      value={pCategory}
                      onChange={(e) => setPCategory(e.target.value)}
                      className="mt-1 w-full rounded-[4px] border border-[#E5DFD3] bg-white px-2.5 py-2 text-xs"
                    >
                      {CATEGORIES.map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </select>
                  </div>
                  {pStockMode === "ML_POOL" && (
                    <div>
                      <label className="font-semibold">Stock Pool (ml)</label>
                      <input
                        required
                        type="number"
                        min={0}
                        value={pStockMl}
                        onChange={(e) => setPStockMl(e.target.value)}
                        className="mt-1 w-full rounded-[4px] border border-[#E5DFD3] bg-white px-2.5 py-2 text-xs font-bold"
                      />
                    </div>
                  )}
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

                <div className="space-y-2 border-t border-[#E5DFD3] pt-3">
                  <p className="font-bold uppercase tracking-wider text-[#666666]">
                    {pStockMode === "ITEMS"
                      ? "Item Price & Piece Quantity Stock"
                      : pStockMode === "BOTTLES"
                      ? "Bottle Sizes, Prices & Pieces (50ml / 100ml / 200ml)"
                      : "Bottle Sizes & Prices (3ml / 6ml / 12ml)"}
                  </p>
                  {pVariants.map((v, idx) => (
                    <div
                      key={idx}
                      className={`grid gap-2 rounded-[4px] border border-[#E5DFD3] bg-white p-2 ${
                        pStockMode === "BOTTLES" || pStockMode === "ITEMS"
                          ? "grid-cols-4"
                          : "grid-cols-3"
                      }`}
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
                        placeholder={
                          pStockMode === "ITEMS"
                            ? "1 pc"
                            : pStockMode === "BOTTLES"
                            ? "50ml"
                            : "3ml"
                        }
                        aria-label="Unit or size"
                        className="rounded-[4px] border border-[#E5DFD3] bg-[#F9F6F0] px-2 py-1.5"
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
                          aria-label="Item price in rupees"
                          className="rounded-[4px] border border-[#E5DFD3] bg-[#F9F6F0] px-2 py-1.5"
                        />
                      ) : (
                        <span className="flex items-center justify-center text-[10px] text-[#666666]">
                          Hidden
                        </span>
                      )}
                      {(pStockMode === "BOTTLES" || pStockMode === "ITEMS") && (
                        <input
                          required
                          type="number"
                          min={0}
                          value={v.stock}
                          onChange={(e) =>
                            setPVariants((prev) =>
                              prev.map((it, i) =>
                                i === idx ? { ...it, stock: e.target.value } : it
                              )
                            )
                          }
                          placeholder="Qty (pcs)"
                          aria-label={`Pieces qty for ${v.mlSize || `row ${idx + 1}`}`}
                          className="rounded-[4px] border border-[#E5DFD3] bg-[#F9F6F0] px-2 py-1.5 font-bold"
                        />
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
                        className="rounded-[4px] border border-[#E5DFD3] bg-[#F9F6F0] px-2 py-1.5 font-mono"
                      />
                    </div>
                  ))}
                  {!editingProduct && pStockMode !== "ITEMS" && (
                    <button
                      type="button"
                      onClick={() =>
                        setPVariants((prev) => [
                          ...prev,
                          pStockMode === "BOTTLES"
                            ? {
                                mlSize: "150ml",
                                price: "2999",
                                stock: "5",
                                sku: `AMN-${Date.now().toString().slice(-4)}-${prev.length + 1}`,
                              }
                            : {
                                mlSize: "24ml",
                                price: "2199",
                                stock: "",
                                sku: `AMN-${Date.now().toString().slice(-4)}-${prev.length + 1}`,
                              },
                        ])
                      }
                      className="text-[11px] font-bold text-[#9C7A38] underline"
                    >
                      + Add another bottle size
                    </button>
                  )}
                </div>

                <button
                  type="submit"
                  disabled={saving || uploadingSingleImg}
                  className="w-full rounded-[4px] bg-[#121212] py-3 font-bold uppercase tracking-wider text-[#D4AF37] hover:bg-neutral-800 disabled:opacity-50"
                >
                  {saving
                    ? "Saving..."
                    : editingProduct
                    ? "Save Changes"
                    : pStockMode === "ITEMS"
                    ? "Create Product / Item"
                    : pStockMode === "BOTTLES"
                    ? "Create Perfume (Bottles)"
                    : "Create Attar (ML Pool)"}
                </button>
              </form>
            ) : (
              <form
                onSubmit={handleSaveBulkProducts}
                className="mt-4 space-y-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-[11px] font-bold text-[#121212]">
                      Bulk Section:
                    </span>
                    <div className="flex rounded-[4px] border border-[#E5DFD3] bg-white p-0.5 text-[10px] font-bold uppercase">
                      <button
                        type="button"
                        onClick={() => {
                          setBulkDefaultType("ML_POOL");
                          setBulkRows((prev) =>
                            prev.map((r) =>
                              !r.name.trim()
                                ? { ...r, stockMode: "ML_POOL", category: "Oud" }
                                : r
                            )
                          );
                        }}
                        className={`rounded-[3px] px-2.5 py-1 ${
                          bulkDefaultType === "ML_POOL"
                            ? "bg-[#121212] text-[#D4AF37]"
                            : "text-[#666666]"
                        }`}
                      >
                        Attars (ML)
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setBulkDefaultType("BOTTLES");
                          setBulkRows((prev) =>
                            prev.map((r) =>
                              !r.name.trim()
                                ? { ...r, stockMode: "BOTTLES", category: "Men" }
                                : r
                            )
                          );
                        }}
                        className={`rounded-[3px] px-2.5 py-1 ${
                          bulkDefaultType === "BOTTLES"
                            ? "bg-[#121212] text-[#D4AF37]"
                            : "text-[#666666]"
                        }`}
                      >
                        Perfumes (Bottles)
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setBulkDefaultType("ITEMS");
                          setBulkRows((prev) =>
                            prev.map((r) =>
                              !r.name.trim()
                                ? { ...r, stockMode: "ITEMS", category: "Items" }
                                : r
                            )
                          );
                        }}
                        className={`rounded-[3px] px-2.5 py-1 ${
                          bulkDefaultType === "ITEMS"
                            ? "bg-[#121212] text-[#D4AF37]"
                            : "text-[#666666]"
                        }`}
                      >
                        Items (Pieces)
                      </button>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      setBulkRows((prev) => [
                        ...prev,
                        makeBulkRow(prev.length, bulkDefaultType),
                      ])
                    }
                    className="inline-flex items-center gap-1 rounded-[4px] border border-[#E5DFD3] bg-white px-3 py-1.5 text-[11px] font-bold text-[#121212] hover:border-[#121212]"
                  >
                    <PlusCircle className="h-3.5 w-3.5" /> Add Row
                  </button>
                </div>

                <div className="max-h-[55vh] space-y-2.5 overflow-y-auto pr-1">
                  {bulkRows.map((row, idx) => (
                    <div
                      key={row.key}
                      className="space-y-2 rounded-[4px] border border-[#E5DFD3] bg-white p-3"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2.5">
                          <img
                            src={row.imageUrl || "/images/prod-oud-elixir.webp"}
                            alt={`Row ${idx + 1}`}
                            className="h-11 w-11 shrink-0 rounded-[4px] border border-[#E5DFD3] bg-[#F4EFE4] object-cover"
                          />
                          <label className="inline-flex cursor-pointer items-center gap-1 rounded-[4px] border border-[#E5DFD3] bg-[#F9F6F0] px-2.5 py-1 text-[10px] font-bold text-[#121212] hover:border-[#121212]">
                            <ImagePlus className="h-3 w-3" />
                            {row.uploading ? "Uploading..." : "Upload Photo"}
                            <input
                              type="file"
                              accept="image/*"
                              disabled={row.uploading}
                              onChange={(e) => {
                                void handleBulkPhotoUpload(
                                  row.key,
                                  e.target.files?.[0]
                                );
                                e.target.value = "";
                              }}
                              className="hidden"
                            />
                          </label>
                          <label className="inline-flex cursor-pointer items-center gap-1 rounded-[4px] border border-[#E5DFD3] bg-white px-2 py-1 text-[10px] font-bold text-[#121212] hover:border-[#121212]">
                            <Camera className="h-3 w-3" />
                            Camera
                            <input
                              type="file"
                              accept="image/*"
                              capture="environment"
                              disabled={row.uploading}
                              onChange={(e) => {
                                void handleBulkPhotoUpload(
                                  row.key,
                                  e.target.files?.[0]
                                );
                                e.target.value = "";
                              }}
                              className="hidden"
                            />
                          </label>
                          <span className="text-[10px] font-bold text-[#666666]">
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
                                  skuPrefix: `${row.skuPrefix}-C${prev.length + 1}`,
                                },
                              ])
                            }
                            title="Duplicate row"
                            className="rounded p-1 text-[#666666] hover:bg-[#F9F6F0] hover:text-[#121212]"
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
                              className="rounded p-1 text-[#B91C1C] hover:bg-[#B91C1C]/10"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      </div>

                      <div className="grid gap-2 sm:grid-cols-4">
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
                          placeholder={
                            row.stockMode === "ITEMS"
                              ? "Product / Item Name *"
                              : row.stockMode === "BOTTLES"
                              ? "Perfume Name *"
                              : "Attar Name *"
                          }
                          className="rounded-[4px] border border-[#E5DFD3] bg-[#F9F6F0] px-2.5 py-1.5 text-xs sm:col-span-2"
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
                          className="rounded-[4px] border border-[#E5DFD3] bg-[#F9F6F0] px-2.5 py-1.5 text-xs"
                        >
                          {CATEGORIES.map((c) => (
                            <option key={c} value={c}>
                              {c}
                            </option>
                          ))}
                        </select>
                        {row.stockMode === "ML_POOL" ? (
                          <input
                            required
                            type="number"
                            min={0}
                            value={row.stockMl}
                            onChange={(e) =>
                              setBulkRows((prev) =>
                                prev.map((it) =>
                                  it.key === row.key
                                    ? { ...it, stockMl: e.target.value }
                                    : it
                                )
                              )
                            }
                            placeholder="Stock Pool (ml)"
                            className="rounded-[4px] border border-[#E5DFD3] bg-[#F9F6F0] px-2.5 py-1.5 text-xs font-bold"
                          />
                        ) : (
                          <input
                            required
                            value={row.skuPrefix}
                            onChange={(e) =>
                              setBulkRows((prev) =>
                                prev.map((it) =>
                                  it.key === row.key
                                    ? { ...it, skuPrefix: e.target.value }
                                    : it
                                )
                              )
                            }
                            placeholder="SKU Prefix *"
                            className="rounded-[4px] border border-[#E5DFD3] bg-[#F9F6F0] px-2.5 py-1.5 font-mono text-xs"
                          />
                        )}
                      </div>

                      {row.stockMode === "ITEMS" ? (
                        <div className="grid grid-cols-2 gap-2">
                          <input
                            required
                            type="number"
                            value={row.priceItem}
                            onChange={(e) =>
                              setBulkRows((prev) =>
                                prev.map((it) =>
                                  it.key === row.key
                                    ? { ...it, priceItem: e.target.value }
                                    : it
                                )
                              )
                            }
                            placeholder="Item Price ₹"
                            className="rounded-[4px] border border-[#E5DFD3] bg-[#F9F6F0] px-2.5 py-1.5 text-xs"
                          />
                          <input
                            required
                            type="number"
                            min={0}
                            value={row.stockItem}
                            onChange={(e) =>
                              setBulkRows((prev) =>
                                prev.map((it) =>
                                  it.key === row.key
                                    ? { ...it, stockItem: e.target.value }
                                    : it
                                )
                              )
                            }
                            placeholder="Quantity (Pieces)"
                            className="rounded-[4px] border border-[#E5DFD3] bg-[#F9F6F0] px-2.5 py-1.5 text-xs font-bold"
                          />
                        </div>
                      ) : row.stockMode === "BOTTLES" ? (
                        <div className="grid grid-cols-3 gap-2">
                          <div className="space-y-1 rounded-[4px] border border-[#E5DFD3] bg-[#F9F6F0] p-1.5">
                            <span className="block text-[10px] font-bold text-[#666666]">
                              50ml Bottle
                            </span>
                            <div className="grid grid-cols-2 gap-1">
                              <input
                                required
                                type="number"
                                value={row.price50ml}
                                onChange={(e) =>
                                  setBulkRows((prev) =>
                                    prev.map((it) =>
                                      it.key === row.key
                                        ? { ...it, price50ml: e.target.value }
                                        : it
                                    )
                                  )
                                }
                                placeholder="₹ Price"
                                className="rounded-[3px] border border-[#E5DFD3] bg-white px-1.5 py-1 text-[11px]"
                              />
                              <input
                                required
                                type="number"
                                min={0}
                                value={row.stock50ml}
                                onChange={(e) =>
                                  setBulkRows((prev) =>
                                    prev.map((it) =>
                                      it.key === row.key
                                        ? { ...it, stock50ml: e.target.value }
                                        : it
                                    )
                                  )
                                }
                                placeholder="Pcs"
                                className="rounded-[3px] border border-[#E5DFD3] bg-white px-1.5 py-1 text-[11px] font-bold"
                              />
                            </div>
                          </div>
                          <div className="space-y-1 rounded-[4px] border border-[#E5DFD3] bg-[#F9F6F0] p-1.5">
                            <span className="block text-[10px] font-bold text-[#666666]">
                              100ml Bottle
                            </span>
                            <div className="grid grid-cols-2 gap-1">
                              <input
                                required
                                type="number"
                                value={row.price100ml}
                                onChange={(e) =>
                                  setBulkRows((prev) =>
                                    prev.map((it) =>
                                      it.key === row.key
                                        ? { ...it, price100ml: e.target.value }
                                        : it
                                    )
                                  )
                                }
                                placeholder="₹ Price"
                                className="rounded-[3px] border border-[#E5DFD3] bg-white px-1.5 py-1 text-[11px]"
                              />
                              <input
                                required
                                type="number"
                                min={0}
                                value={row.stock100ml}
                                onChange={(e) =>
                                  setBulkRows((prev) =>
                                    prev.map((it) =>
                                      it.key === row.key
                                        ? { ...it, stock100ml: e.target.value }
                                        : it
                                    )
                                  )
                                }
                                placeholder="Pcs"
                                className="rounded-[3px] border border-[#E5DFD3] bg-white px-1.5 py-1 text-[11px] font-bold"
                              />
                            </div>
                          </div>
                          <div className="space-y-1 rounded-[4px] border border-[#E5DFD3] bg-[#F9F6F0] p-1.5">
                            <span className="block text-[10px] font-bold text-[#666666]">
                              200ml Bottle
                            </span>
                            <div className="grid grid-cols-2 gap-1">
                              <input
                                required
                                type="number"
                                value={row.price200ml}
                                onChange={(e) =>
                                  setBulkRows((prev) =>
                                    prev.map((it) =>
                                      it.key === row.key
                                        ? { ...it, price200ml: e.target.value }
                                        : it
                                    )
                                  )
                                }
                                placeholder="₹ Price"
                                className="rounded-[3px] border border-[#E5DFD3] bg-white px-1.5 py-1 text-[11px]"
                              />
                              <input
                                required
                                type="number"
                                min={0}
                                value={row.stock200ml}
                                onChange={(e) =>
                                  setBulkRows((prev) =>
                                    prev.map((it) =>
                                      it.key === row.key
                                        ? { ...it, stock200ml: e.target.value }
                                        : it
                                    )
                                  )
                                }
                                placeholder="Pcs"
                                className="rounded-[3px] border border-[#E5DFD3] bg-white px-1.5 py-1 text-[11px] font-bold"
                              />
                            </div>
                          </div>
                        </div>
                      ) : (
                        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                          <input
                            required
                            type="number"
                            value={row.price3ml}
                            onChange={(e) =>
                              setBulkRows((prev) =>
                                prev.map((it) =>
                                  it.key === row.key
                                    ? { ...it, price3ml: e.target.value }
                                    : it
                                )
                              )
                            }
                            placeholder="3ml ₹"
                            className="rounded-[4px] border border-[#E5DFD3] bg-[#F9F6F0] px-2.5 py-1.5 text-xs"
                          />
                          <input
                            required
                            type="number"
                            value={row.price6ml}
                            onChange={(e) =>
                              setBulkRows((prev) =>
                                prev.map((it) =>
                                  it.key === row.key
                                    ? { ...it, price6ml: e.target.value }
                                    : it
                                )
                              )
                            }
                            placeholder="6ml ₹"
                            className="rounded-[4px] border border-[#E5DFD3] bg-[#F9F6F0] px-2.5 py-1.5 text-xs"
                          />
                          <input
                            required
                            type="number"
                            value={row.price12ml}
                            onChange={(e) =>
                              setBulkRows((prev) =>
                                prev.map((it) =>
                                  it.key === row.key
                                    ? { ...it, price12ml: e.target.value }
                                    : it
                                )
                              )
                            }
                            placeholder="12ml ₹"
                            className="rounded-[4px] border border-[#E5DFD3] bg-[#F9F6F0] px-2.5 py-1.5 text-xs"
                          />
                          <input
                            required
                            value={row.skuPrefix}
                            onChange={(e) =>
                              setBulkRows((prev) =>
                                prev.map((it) =>
                                  it.key === row.key
                                    ? { ...it, skuPrefix: e.target.value }
                                    : it
                                )
                              )
                            }
                            placeholder="SKU Prefix *"
                            className="rounded-[4px] border border-[#E5DFD3] bg-[#F9F6F0] px-2.5 py-1.5 font-mono text-xs"
                          />
                        </div>
                      )}
                    </div>
                  ))}
                </div>

                <button
                  type="submit"
                  disabled={saving || bulkRows.some((r) => r.uploading)}
                  className="w-full rounded-[4px] bg-[#121212] py-3 font-bold uppercase tracking-wider text-[#D4AF37] hover:bg-neutral-800 disabled:opacity-50"
                >
                  {saving
                    ? "Saving Batch..."
                    : `Save All ${bulkRows.filter((r) => r.name.trim()).length || bulkRows.length} Products`}
                </button>
              </form>
            )}
          </div>
        </div>
      )}

      {/* Confirm Delete Product Popup */}
      {deleteTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div className="w-full max-w-sm space-y-4 rounded-[4px] border border-[#E5DFD3] bg-[#F9F6F0] p-5 text-xs text-[#121212] shadow-2xl">
            <div className="flex items-start justify-between gap-2 border-b border-[#E5DFD3] pb-3">
              <div>
                <h2 className="font-serif text-lg font-bold text-[#121212]">
                  Delete Product?
                </h2>
                <p className="mt-0.5 text-[11px] text-[#666666]">
                  Are you sure you want to delete{" "}
                  <strong className="text-[#121212]">
                    {deleteTarget.name}
                  </strong>
                  ?
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                aria-label="Cancel delete"
                className="rounded-[4px] p-1 text-[#666666] hover:bg-white hover:text-[#121212]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="rounded-[4px] border border-[#B91C1C]/20 bg-white px-3 py-2 text-[11px] text-[#666666]">
              This removes the perfume from Inventory, Counter POS, and the
              online store while keeping past bills intact.
            </p>
            <div className="flex gap-2">
              <button
                type="button"
                disabled={deleting}
                onClick={() => setDeleteTarget(null)}
                className="flex-1 rounded-[4px] border border-[#E5DFD3] bg-white py-2.5 font-bold text-[#121212] hover:border-[#121212]"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={async () => {
                  setDeleting(true);
                  try {
                    await deleteProduct(deleteTarget.id);
                    setDeleteTarget(null);
                  } catch (err) {
                    showToast(
                      err instanceof Error
                        ? err.message
                        : "Could not delete product"
                    );
                  } finally {
                    setDeleting(false);
                  }
                }}
                className="flex-1 rounded-[4px] bg-[#B91C1C] py-2.5 font-bold uppercase text-white hover:opacity-90 disabled:opacity-50"
              >
                {deleting ? "Deleting..." : "Yes, Delete"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
