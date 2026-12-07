import React, { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Camera,
  Hash,
  Package,
  Pencil,
  Plus,
  Search,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { useStore } from '../context/StoreContext';
import {
  addSerialUnits,
  deleteProduct,
  saveProduct,
  seedSampleNepalData,
} from '../lib/storeService';
import { Product, PRODUCT_CATEGORIES } from '../types/store';
import { calculateMargin, compressImageToDataUrl, formatNpr } from '../utils/formatters';

interface ProductFormState {
  id?: string;
  name: string;
  sku: string;
  category: string;
  imageUrl: string;
  purchasePrice: string;
  sellingPrice: string;
  stockQty: string;
  lowStockThreshold: string;
  hasVat: boolean;
  trackSerial: boolean;
}

const EMPTY_FORM: ProductFormState = {
  name: '',
  sku: '',
  category: 'Mobiles',
  imageUrl: '',
  purchasePrice: '',
  sellingPrice: '',
  stockQty: '0',
  lowStockThreshold: '3',
  hasVat: true,
  trackSerial: false,
};

export const InventoryView: React.FC = () => {
  const { store, products, serialUnits, isOwner, showToast } = useStore();
  const [search, setSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [showModal, setShowModal] = useState(false);
  const [form, setForm] = useState<ProductFormState>(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [seeding, setSeeding] = useState(false);
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});
  const [pendingDeleteProduct, setPendingDeleteProduct] = useState<Product | null>(null);

  // Serial / IMEI drawer state
  const [serialProduct, setSerialProduct] = useState<Product | null>(null);
  const [bulkSerialText, setBulkSerialText] = useState('');
  const [savingSerials, setSavingSerials] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const categories = useMemo(() => {
    const set = new Set<string>(PRODUCT_CATEGORIES);
    products.forEach((p) => {
      if (p.category) set.add(p.category);
    });
    return ['All', 'Low Stock', ...Array.from(set)];
  }, [products]);

  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return products.filter((p) => {
      if (selectedCategory === 'Low Stock' && p.stockQty > p.lowStockThreshold) return false;
      if (
        selectedCategory !== 'All' &&
        selectedCategory !== 'Low Stock' &&
        p.category !== selectedCategory
      ) {
        return false;
      }
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q)
      );
    });
  }, [products, search, selectedCategory]);

  const stats = useMemo(() => {
    let totalUnits = 0;
    let totalStockValue = 0;
    let lowStockCount = 0;
    products.forEach((p) => {
      const qty = Math.max(0, p.stockQty);
      totalUnits += qty;
      totalStockValue += qty * (p.avgPurchasePrice || p.purchasePrice || 0);
      if (p.stockQty <= p.lowStockThreshold) lowStockCount += 1;
    });
    return { totalUnits, totalStockValue, lowStockCount };
  }, [products]);

  const formMargin = useMemo(() => {
    const cost = Number(form.purchasePrice) || 0;
    const sell = Number(form.sellingPrice) || 0;
    return calculateMargin(cost, sell);
  }, [form.purchasePrice, form.sellingPrice]);

  const openAdd = () => {
    setForm(EMPTY_FORM);
    setShowModal(true);
  };

  const openEdit = (p: Product) => {
    setForm({
      id: p.id,
      name: p.name,
      sku: p.sku,
      category: p.category,
      imageUrl: p.imageUrl || '',
      purchasePrice: String(p.avgPurchasePrice || p.purchasePrice || 0),
      sellingPrice: String(p.sellingPrice || 0),
      stockQty: String(p.stockQty),
      lowStockThreshold: String(p.lowStockThreshold),
      hasVat: p.hasVat,
      trackSerial: p.trackSerial,
    });
    setShowModal(true);
  };

  const handleImagePick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const compressed = await compressImageToDataUrl(file, 220);
      setForm((prev) => ({ ...prev, imageUrl: compressed }));
    } catch {
      showToast('Could not process selected image.', 'error');
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!store) return;
    if (!form.name.trim()) {
      showToast('Product name is required.', 'error');
      return;
    }
    setSaving(true);
    try {
      const costNum = Math.max(0, Number(form.purchasePrice) || 0);
      const sellNum = Math.max(0, Number(form.sellingPrice) || 0);
      const existingProd = form.id ? products.find((p) => p.id === form.id) : undefined;
      await saveProduct(
        store.id,
        {
          name: form.name.trim(),
          sku: form.sku.trim(),
          category: form.category.trim() || 'Accessories',
          imageUrl: form.imageUrl,
          purchasePrice: costNum,
          avgPurchasePrice: existingProd
            ? costNum !== existingProd.avgPurchasePrice
              ? costNum
              : existingProd.avgPurchasePrice
            : costNum,
          sellingPrice: sellNum,
          stockQty: Number(form.stockQty) || 0,
          lowStockThreshold: Math.max(0, Number(form.lowStockThreshold) || 0),
          hasVat: form.hasVat,
          trackSerial: form.trackSerial,
        },
        form.id
      );
      showToast(form.id ? 'Product updated.' : 'Product added to inventory.');
      setShowModal(false);
    } catch {
      showToast('Failed to save product.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!store || !isOwner || !pendingDeleteProduct) return;
    try {
      await deleteProduct(store.id, pendingDeleteProduct.id);
      showToast(`Deleted "${pendingDeleteProduct.name}".`);
      setPendingDeleteProduct(null);
    } catch {
      showToast('Only the store owner can delete products.', 'error');
    }
  };

  const handleSeedDemo = async () => {
    if (!store) return;
    setSeeding(true);
    try {
      await seedSampleNepalData(store.id);
      showToast('Loaded sample Nepal electronics products, customers & supplier.');
    } catch {
      showToast('Could not load sample data.', 'error');
    } finally {
      setSeeding(false);
    }
  };

  const productSerials = useMemo(() => {
    if (!serialProduct) return [];
    return serialUnits.filter((u) => u.productId === serialProduct.id);
  }, [serialProduct, serialUnits]);

  const handleAddSerials = async () => {
    if (!store || !serialProduct) return;
    const lines = bulkSerialText
      .split(/[\n,]+/)
      .map((s) => s.trim())
      .filter(Boolean);
    if (lines.length === 0) return;
    setSavingSerials(true);
    try {
      await addSerialUnits(store.id, serialProduct.id, serialProduct.name, lines);
      setBulkSerialText('');
      showToast(`Added ${lines.length} IMEI/Serial unit(s).`);
    } catch {
      showToast('Failed to add serial numbers.', 'error');
    } finally {
      setSavingSerials(false);
    }
  };

  return (
    <div className="space-y-4 pb-20">
      {/* Search & Category Filter Tabs */}
      <div className="space-y-3">
        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by product name, SKU, or category..."
            className="w-full min-h-[44px] rounded-xl border border-slate-200 bg-white pl-10 pr-4 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none"
          />
        </div>

        <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
          {categories.map((cat) => {
            const active = selectedCategory === cat;
            return (
              <button
                key={cat}
                type="button"
                onClick={() => setSelectedCategory(cat)}
                className={`min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                  active
                    ? 'bg-slate-900 text-white'
                    : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-100'
                }`}
              >
                {cat}
                {cat === 'Low Stock' && stats.lowStockCount > 0 ? ` (${stats.lowStockCount})` : ''}
              </button>
            );
          })}
        </div>
      </div>

      {/* Product List / Empty State */}
      {products.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center space-y-4">
          <Package className="w-10 h-10 text-slate-400 mx-auto" />
          <div className="space-y-1">
            <h2 className="text-base font-bold text-slate-900">No products in inventory yet</h2>
            <p className="text-sm text-slate-500 max-w-md mx-auto">
              Add your electronics products with purchase price, selling price, VAT setting, and low
              stock alerts—or load a sample Nepal showroom catalog to explore.
            </p>
          </div>
          <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-1">
            <button
              type="button"
              onClick={openAdd}
              className="w-full sm:w-auto min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl bg-blue-700 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-800"
            >
              <Plus className="w-4 h-4" />
              Add First Product
            </button>
            <button
              type="button"
              disabled={seeding}
              onClick={() => void handleSeedDemo()}
              className="w-full sm:w-auto min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-5 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
            >
              <Sparkles className="w-4 h-4 text-blue-700" />
              {seeding ? 'Loading...' : 'Load Sample Nepal Catalog'}
            </button>
          </div>
        </div>
      ) : filteredProducts.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center text-sm text-slate-500">
          No products match your filter.
        </div>
      ) : (
        <div className="bg-white border border-slate-200 rounded-2xl divide-y divide-slate-100 overflow-hidden">
          {filteredProducts.map((p) => {
            const avgCost = p.avgPurchasePrice || p.purchasePrice || 0;
            const margin = calculateMargin(avgCost, p.sellingPrice);
            const isOut = p.stockQty <= 0;
            const isLow = !isOut && p.stockQty <= p.lowStockThreshold;
            const inStockSerialsCount = serialUnits.filter(
              (u) => u.productId === p.id && u.status === 'in_stock'
            ).length;

            return (
              <div
                key={p.id}
                className="p-4 flex flex-col md:flex-row md:items-center gap-4 hover:bg-slate-50/70 transition-colors"
              >
                {/* Image + Core Info */}
                <div className="flex items-start gap-3.5 flex-1 min-w-0">
                  <div className="w-14 h-14 rounded-xl border border-slate-200 bg-slate-100 overflow-hidden shrink-0 flex items-center justify-center">
                    {p.imageUrl && !failedImages[p.id] ? (
                      <img
                        src={p.imageUrl}
                        alt={p.name}
                        loading="lazy"
                        referrerPolicy="no-referrer"
                        onError={() =>
                          setFailedImages((prev) => ({ ...prev, [p.id]: true }))
                        }
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <Package className="w-6 h-6 text-slate-400" />
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <h3 className="text-sm font-semibold text-slate-900 truncate">{p.name}</h3>
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500 mt-0.5">
                      <span>{p.category}</span>
                      {p.sku && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-numeric">{p.sku}</span>
                        </>
                      )}
                      <span aria-hidden="true">·</span>
                      <span className={p.hasVat ? 'text-blue-700 font-medium' : 'text-slate-500'}>
                        {p.hasVat ? 'VAT 13%' : 'No VAT'}
                      </span>
                      {p.trackSerial && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>IMEI tracked ({inStockSerialsCount})</span>
                        </>
                      )}
                    </div>
                  </div>
                </div>

                {/* Pricing & Margin */}
                <div className="grid grid-cols-3 sm:flex sm:items-center gap-4 text-left sm:text-right">
                  <div>
                    <div className="text-[11px] text-slate-500">Avg Cost</div>
                    <div className="font-numeric text-xs font-medium text-slate-700">
                      {formatNpr(avgCost, false)}
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] text-slate-500">Selling</div>
                    <div className="font-numeric text-sm font-semibold text-slate-900">
                      {formatNpr(p.sellingPrice, false)}
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] text-slate-500">Margin</div>
                    <div
                      className={`font-numeric text-xs font-semibold ${
                        margin.amount >= 0 ? 'text-emerald-700' : 'text-red-700'
                      }`}
                    >
                      {formatNpr(margin.amount, false)} ({margin.percent}%)
                    </div>
                  </div>
                </div>

                {/* Stock Status & Actions */}
                <div className="flex items-center justify-between md:justify-end gap-3 pt-2 md:pt-0 border-t border-slate-100 md:border-t-0">
                  <div className="text-left md:text-right min-w-[92px]">
                    <div className="font-numeric text-sm font-bold text-slate-900">
                      {p.stockQty} pcs
                    </div>
                    {isOut ? (
                      <div className="text-xs font-semibold text-red-700 flex items-center md:justify-end gap-1">
                        <AlertTriangle className="w-3.5 h-3.5" /> Out of Stock
                      </div>
                    ) : isLow ? (
                      <div className="text-xs font-semibold text-amber-700 flex items-center md:justify-end gap-1">
                        <AlertTriangle className="w-3.5 h-3.5" /> Low Stock (≤{p.lowStockThreshold})
                      </div>
                    ) : (
                      <div className="text-xs text-emerald-700 font-medium">In Stock</div>
                    )}
                  </div>

                  <div className="flex items-center gap-1">
                    {p.trackSerial && (
                      <button
                        type="button"
                        onClick={() => setSerialProduct(p)}
                        title="Manage IMEI / Serial Numbers"
                        className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-100"
                      >
                        <Hash className="w-4 h-4" />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => openEdit(p)}
                      title="Edit Product"
                      className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-100"
                    >
                      <Pencil className="w-4 h-4" />
                    </button>
                    {isOwner && (
                      <button
                        type="button"
                        onClick={() => setPendingDeleteProduct(p)}
                        title="Delete Product"
                        className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg border border-slate-200 text-red-600 hover:bg-red-50"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Floating Add Product Button */}
      <button
        type="button"
        onClick={openAdd}
        aria-label="Add Product"
        className="fixed right-4 bottom-20 lg:bottom-8 lg:right-8 z-30 h-14 w-14 sm:w-auto sm:px-5 rounded-full bg-blue-700 hover:bg-blue-800 text-white shadow-lg shadow-blue-900/25 flex items-center justify-center gap-2 active:scale-95 transition-transform"
      >
        <Plus className="w-6 h-6 stroke-[2.5]" />
        <span className="hidden sm:inline text-sm font-semibold whitespace-nowrap">
          Add Product
        </span>
      </button>

      {/* Add / Edit Product Sheet (100% height on mobile) */}
      {showModal && (
        <div className="fixed inset-0 z-[60] flex items-stretch sm:items-center justify-center bg-slate-900/50 sm:p-4">
          <div className="w-full h-[100dvh] sm:h-auto sm:max-w-lg sm:max-h-[92vh] rounded-none sm:rounded-2xl bg-white sm:border sm:border-slate-200 flex flex-col overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between shrink-0">
              <h2 className="text-lg font-bold text-slate-900">
                {form.id ? 'Edit Product' : 'Add Product'}
              </h2>
              <button
                type="button"
                onClick={() => setShowModal(false)}
                className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form
              onSubmit={(e) => void handleSave(e)}
              className="flex-1 min-h-0 flex flex-col"
            >
              <div className="flex-1 overflow-y-auto p-5 space-y-4">
              {/* Product Image Picker */}
              <div className="flex items-center gap-4">
                <div className="w-20 h-20 rounded-xl border border-slate-200 bg-slate-100 overflow-hidden flex items-center justify-center shrink-0">
                  {form.imageUrl ? (
                    <img
                      src={form.imageUrl}
                      alt="Product preview"
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <Camera className="w-6 h-6 text-slate-400" />
                  )}
                </div>
                <div className="space-y-1.5">
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*"
                    onChange={(e) => void handleImagePick(e)}
                    className="hidden"
                  />
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="min-h-[38px] px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      {form.imageUrl ? 'Change Image' : 'Upload Photo'}
                    </button>
                    {form.imageUrl && (
                      <button
                        type="button"
                        onClick={() => setForm((p) => ({ ...p, imageUrl: '' }))}
                        className="min-h-[38px] px-3 py-1.5 rounded-lg text-xs font-medium text-red-600 hover:bg-red-50"
                      >
                        Remove
                      </button>
                    )}
                  </div>
                  <p className="text-xs text-slate-500">Auto-compressed for fast multi-phone sync.</p>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Product Name *
                </label>
                <input
                  type="text"
                  required
                  value={form.name}
                  onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))}
                  placeholder="e.g. Samsung Galaxy A55 5G (8/256GB)"
                  className="w-full min-h-[44px] rounded-xl border border-slate-300 px-3.5 text-sm focus:border-blue-600 focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Category</label>
                  <select
                    value={form.category}
                    onChange={(e) => setForm((p) => ({ ...p, category: e.target.value }))}
                    className="w-full min-h-[44px] rounded-xl border border-slate-300 bg-white px-3 text-sm focus:border-blue-600 focus:outline-none"
                  >
                    {PRODUCT_CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    SKU / Model Code
                  </label>
                  <input
                    type="text"
                    value={form.sku}
                    onChange={(e) => setForm((p) => ({ ...p, sku: e.target.value }))}
                    placeholder="SAM-A55-256"
                    className="w-full min-h-[44px] rounded-xl border border-slate-300 px-3 font-numeric text-sm focus:border-blue-600 focus:outline-none"
                  />
                </div>
              </div>

              {/* Purchase & Selling Price + Live Margin Preview */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Purchase Price (Rs.) *
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    required
                    value={form.purchasePrice}
                    onChange={(e) => setForm((p) => ({ ...p, purchasePrice: e.target.value }))}
                    placeholder="0"
                    className="w-full min-h-[44px] rounded-xl border border-slate-300 px-3 font-numeric text-sm focus:border-blue-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Selling Price (Rs.) *
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    required
                    value={form.sellingPrice}
                    onChange={(e) => setForm((p) => ({ ...p, sellingPrice: e.target.value }))}
                    placeholder="0"
                    className="w-full min-h-[44px] rounded-xl border border-slate-300 px-3 font-numeric text-sm focus:border-blue-600 focus:outline-none"
                  />
                </div>
              </div>

              {/* Live Margin Display */}
              <div className="rounded-xl bg-slate-50 border border-slate-200 px-4 py-3 flex items-center justify-between text-xs">
                <span className="font-medium text-slate-600">Calculated Margin</span>
                <div
                  className={`font-numeric font-bold text-sm ${
                    formMargin.amount >= 0 ? 'text-emerald-700' : 'text-red-700'
                  }`}
                >
                  {formatNpr(formMargin.amount)} · {formMargin.percent}% markup ({formMargin.marginOnSell}% on sell)
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Current Stock (Qty)
                  </label>
                  <input
                    type="number"
                    step="1"
                    value={form.stockQty}
                    onChange={(e) => setForm((p) => ({ ...p, stockQty: e.target.value }))}
                    className="w-full min-h-[44px] rounded-xl border border-slate-300 px-3 font-numeric text-sm focus:border-blue-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Low Stock Alert At
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="1"
                    value={form.lowStockThreshold}
                    onChange={(e) => setForm((p) => ({ ...p, lowStockThreshold: e.target.value }))}
                    className="w-full min-h-[44px] rounded-xl border border-slate-300 px-3 font-numeric text-sm focus:border-blue-600 focus:outline-none"
                  />
                </div>
              </div>

              {/* VAT & Serial Tracking Toggles */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                <label className="flex items-center gap-3 rounded-xl border border-slate-200 px-3.5 py-3 cursor-pointer hover:bg-slate-50">
                  <input
                    type="checkbox"
                    checked={form.hasVat}
                    onChange={(e) => setForm((p) => ({ ...p, hasVat: e.target.checked }))}
                    className="w-4 h-4 rounded accent-blue-700"
                  />
                  <div>
                    <div className="text-sm font-semibold text-slate-900">VAT Applicable (13%)</div>
                    <div className="text-xs text-slate-500">Taxable on Nepal VAT Bills</div>
                  </div>
                </label>

                <label className="flex items-center gap-3 rounded-xl border border-slate-200 px-3.5 py-3 cursor-pointer hover:bg-slate-50">
                  <input
                    type="checkbox"
                    checked={form.trackSerial}
                    onChange={(e) => setForm((p) => ({ ...p, trackSerial: e.target.checked }))}
                    className="w-4 h-4 rounded accent-blue-700"
                  />
                  <div>
                    <div className="text-sm font-semibold text-slate-900">Track IMEI / Serial</div>
                    <div className="text-xs text-slate-500">Pick serials during POS sale</div>
                  </div>
                </label>
              </div>

              </div>
              <div className="p-4 border-t border-slate-200 bg-white flex items-center gap-3 shrink-0 pb-safe">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="flex-1 min-h-[46px] rounded-xl border border-slate-300 bg-white text-sm font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="flex-1 min-h-[46px] rounded-xl bg-blue-700 text-sm font-semibold text-white hover:bg-blue-800 disabled:opacity-50"
                >
                  {saving ? 'Saving...' : form.id ? 'Save Changes' : 'Add Product'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Serial / IMEI Registry Sheet (100% height on mobile) */}
      {serialProduct && (
        <div className="fixed inset-0 z-[60] flex items-stretch sm:items-center justify-center bg-slate-900/50 sm:p-4">
          <div className="w-full h-[100dvh] sm:h-auto sm:max-w-lg sm:max-h-[88vh] rounded-none sm:rounded-2xl bg-white sm:border sm:border-slate-200 flex flex-col overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between shrink-0">
              <div>
                <h2 className="text-base font-bold text-slate-900">IMEI / Serial Numbers</h2>
                <p className="text-xs text-slate-500">{serialProduct.name}</p>
              </div>
              <button
                type="button"
                onClick={() => setSerialProduct(null)}
                className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-5 space-y-4 pb-safe">

            <div className="space-y-2">
              <label className="block text-xs font-medium text-slate-700">
                Add IMEI / Serial Numbers (one per line or comma separated)
              </label>
              <textarea
                rows={3}
                value={bulkSerialText}
                onChange={(e) => setBulkSerialText(e.target.value)}
                placeholder="358912345678901&#10;358912345678902"
                className="w-full rounded-xl border border-slate-300 p-3 font-numeric text-xs focus:border-blue-600 focus:outline-none"
              />
              <button
                type="button"
                disabled={savingSerials || !bulkSerialText.trim()}
                onClick={() => void handleAddSerials()}
                className="w-full min-h-[42px] rounded-xl bg-blue-700 text-sm font-semibold text-white hover:bg-blue-800 disabled:opacity-50"
              >
                {savingSerials ? 'Adding...' : 'Add Serial Units'}
              </button>
            </div>

            <div className="border-t border-slate-100 pt-3 space-y-2">
              <div className="text-xs font-semibold text-slate-600">
                Registered Units ({productSerials.length})
              </div>
              {productSerials.length === 0 ? (
                <p className="text-xs text-slate-500 py-4 text-center">
                  No serial units logged yet.
                </p>
              ) : (
                <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden">
                  {productSerials.map((u) => (
                    <div
                      key={u.id}
                      className="px-3.5 py-2.5 flex items-center justify-between text-xs"
                    >
                      <span className="font-numeric font-medium text-slate-900">
                        {u.serialNumber}
                      </span>
                      <span
                        className={
                          u.status === 'in_stock'
                            ? 'text-emerald-700 font-semibold'
                            : 'text-slate-500'
                        }
                      >
                        {u.status === 'in_stock'
                          ? 'In Stock'
                          : u.billNumber
                          ? `Sold · ${u.billNumber}`
                          : 'Sold'}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
            </div>
          </div>
        </div>
      )}
      {/* Delete Product Confirmation Modal */}
      {pendingDeleteProduct && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-sm rounded-2xl bg-white border border-slate-200 p-6 space-y-4">
            <h3 className="text-base font-bold text-slate-900">Delete Product?</h3>
            <p className="text-xs text-slate-600 leading-relaxed">
              Remove <strong>{pendingDeleteProduct.name}</strong> from your inventory catalog? Past
              bills remain safely archived.
            </p>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setPendingDeleteProduct(null)}
                className="flex-1 min-h-[42px] rounded-xl border border-slate-300 text-xs font-semibold text-slate-700"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void handleConfirmDelete()}
                className="flex-1 min-h-[42px] rounded-xl bg-red-600 text-xs font-semibold text-white hover:bg-red-700"
              >
                Delete Product
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
