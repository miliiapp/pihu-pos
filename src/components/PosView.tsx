import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Check,
  Hash,
  Minus,
  Package,
  Plus,
  Search,
  ShoppingCart,
  Trash2,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { createSaleTransaction } from '../lib/storeService';
import { Product, PRODUCT_CATEGORIES, Sale, SaleItem } from '../types/store';
import { formatNpr, round2 } from '../utils/formatters';
import { todayBsString } from '../utils/nepaliDate';
import {
  isPosSoundEnabled,
  playBillingSuccessSound,
  playProductAddSound,
  setPosSoundEnabled,
} from '../utils/sound';
import { NepaliDatePicker } from './NepaliDatePicker';
import { NepalInvoiceModal } from './NepalInvoiceModal';

interface CartLine {
  productId: string;
  name: string;
  category: string;
  qty: number;
  unitPrice: number;
  originalPrice: number;
  costAtSale: number;
  hasVat: boolean;
  trackSerial: boolean;
  serialNumbers: string[];
}

export const PosView: React.FC = () => {
  const { store, user, products, serialUnits, customers, showToast } = useStore();

  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [search, setSearch] = useState('');
  const [cart, setCart] = useState<CartLine[]>([]);
  const [mobileCartOpen, setMobileCartOpen] = useState(false);
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});

  // Billing configuration
  const [billType, setBillType] = useState<'pan' | 'vat'>('vat');
  const [bsDate, setBsDate] = useState(todayBsString());
  const [selectedCustomerId, setSelectedCustomerId] = useState<string>('');
  const [walkInName, setWalkInName] = useState('');
  const [walkInPhone, setWalkInPhone] = useState('');
  const [walkInAddress, setWalkInAddress] = useState('');
  const [walkInVatPan, setWalkInVatPan] = useState('');
  const [discount, setDiscount] = useState('0');
  const [notes, setNotes] = useState('');

  // Payment modes: cash | online | credit | multiple
  const [paymentMode, setPaymentMode] = useState<'cash' | 'online' | 'credit' | 'multiple'>('cash');
  const [onlineMethod, setOnlineMethod] = useState('eSewa');
  const [onlineRef, setOnlineRef] = useState('');
  const [splitCash, setSplitCash] = useState('0');
  const [splitOnline, setSplitOnline] = useState('0');
  const [splitCredit, setSplitCredit] = useState('0');
  const [allowOverLimit, setAllowOverLimit] = useState(false);

  // Serial picker modal
  const [serialPickerProductId, setSerialPickerProductId] = useState<string | null>(null);

  // Completed bill modal
  const [completedSale, setCompletedSale] = useState<Sale | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const productsById = useMemo(
    () => Object.fromEntries(products.map((p) => [p.id, p])),
    [products]
  );

  const serialUnitsBySerial = useMemo(
    () => Object.fromEntries(serialUnits.map((u) => [u.serialNumber, u])),
    [serialUnits]
  );

  const selectedCustomer = useMemo(
    () => customers.find((c) => c.id === selectedCustomerId) ?? null,
    [customers, selectedCustomerId]
  );

  const categoryCounts = useMemo(() => {
    const counts: Record<string, number> = { All: products.length };
    products.forEach((p) => {
      if (p.category) counts[p.category] = (counts[p.category] || 0) + 1;
    });
    return counts;
  }, [products]);

  const categories = useMemo(() => {
    const activeSet = new Set<string>();
    products.forEach((p) => {
      if (p.category) activeSet.add(p.category);
    });
    PRODUCT_CATEGORIES.forEach((c) => activeSet.add(c));
    return ['All', ...Array.from(activeSet).filter((c) => (categoryCounts[c] || 0) > 0)];
  }, [products, categoryCounts]);

  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return products.filter((p) => {
      if (selectedCategory !== 'All' && p.category !== selectedCategory) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q)
      );
    });
  }, [products, selectedCategory, search]);

  const cartQtyMap = useMemo(() => {
    const map: Record<string, number> = {};
    cart.forEach((c) => {
      map[c.productId] = c.qty;
    });
    return map;
  }, [cart]);

  const handleCustomerChange = (cid: string) => {
    setSelectedCustomerId(cid);
    setAllowOverLimit(false);
    const cust = customers.find((c) => c.id === cid);
    if (cust) {
      setBillType(cust.needsVatBill ? 'vat' : 'pan');
    }
  };

  const [soundEnabled, setSoundEnabled] = useState<boolean>(() => isPosSoundEnabled());

  const toggleSound = () => {
    const next = !soundEnabled;
    setSoundEnabled(next);
    setPosSoundEnabled(next);
  };

  const addToCart = (p: Product) => {
    playProductAddSound();
    setCart((prev) => {
      const existing = prev.find((line) => line.productId === p.id);
      if (existing) {
        return prev.map((line) =>
          line.productId === p.id ? { ...line, qty: line.qty + 1 } : line
        );
      }
      return [
        ...prev,
        {
          productId: p.id,
          name: p.name,
          category: p.category,
          qty: 1,
          unitPrice: p.sellingPrice,
          originalPrice: p.sellingPrice,
          costAtSale: p.avgPurchasePrice || p.purchasePrice || 0,
          hasVat: p.hasVat,
          trackSerial: p.trackSerial,
          serialNumbers: [],
        },
      ];
    });
  };

  const updateCartQty = (productId: string, delta: number) => {
    setCart((prev) =>
      prev
        .map((line) => {
          if (line.productId !== productId) return line;
          const nextQty = line.qty + delta;
          if (nextQty <= 0) return null;
          return {
            ...line,
            qty: nextQty,
            serialNumbers: line.serialNumbers.slice(0, nextQty),
          };
        })
        .filter(Boolean) as CartLine[]
    );
  };

  const updateCartPrice = (productId: string, newPrice: number) => {
    setCart((prev) =>
      prev.map((line) =>
        line.productId === productId
          ? { ...line, unitPrice: Math.max(0, Number.isFinite(newPrice) ? newPrice : 0) }
          : line
      )
    );
  };

  const toggleSerialForLine = (productId: string, sn: string) => {
    setCart((prev) =>
      prev.map((line) => {
        if (line.productId !== productId) return line;
        const exists = line.serialNumbers.includes(sn);
        if (exists) {
          return { ...line, serialNumbers: line.serialNumbers.filter((x) => x !== sn) };
        }
        if (line.serialNumbers.length >= line.qty) {
          return { ...line, serialNumbers: [...line.serialNumbers.slice(1), sn] };
        }
        return { ...line, serialNumbers: [...line.serialNumbers, sn] };
      })
    );
  };

  // Totals & Nepal 13% VAT computation
  const totals = useMemo(() => {
    const subtotal = round2(cart.reduce((s, line) => s + line.qty * line.unitPrice, 0));
    const safeDiscount = Math.min(subtotal, Math.max(0, round2(Number(discount) || 0)));
    const vatRate = billType === 'vat' ? store.vatRate || 13 : 0;

    let rawVat = 0;
    let rawNonVat = 0;
    cart.forEach((line) => {
      const lt = line.qty * line.unitPrice;
      if (billType === 'vat' && line.hasVat) rawVat += lt;
      else rawNonVat += lt;
    });

    const discRatio = subtotal > 0 ? safeDiscount / subtotal : 0;
    const taxableAmount = billType === 'vat' ? round2(rawVat * (1 - discRatio)) : 0;
    const nonTaxableAmount =
      billType === 'vat'
        ? round2(rawNonVat * (1 - discRatio))
        : round2(subtotal - safeDiscount);
    const vatAmount = billType === 'vat' ? round2((taxableAmount * vatRate) / 100) : 0;
    const grandTotal = round2(taxableAmount + nonTaxableAmount + vatAmount);

    const totalItems = cart.reduce((s, l) => s + l.qty, 0);
    return {
      subtotal,
      safeDiscount,
      vatRate,
      taxableAmount,
      nonTaxableAmount,
      vatAmount,
      grandTotal,
      totalItems,
    };
  }, [cart, discount, billType, store]);

  const resolvedPayments = useMemo(() => {
    if (paymentMode === 'cash') {
      return { cash: totals.grandTotal, online: 0, onlineMethod: '', onlineRef: '', credit: 0 };
    }
    if (paymentMode === 'online') {
      return {
        cash: 0,
        online: totals.grandTotal,
        onlineMethod,
        onlineRef,
        credit: 0,
      };
    }
    if (paymentMode === 'credit') {
      return { cash: 0, online: 0, onlineMethod: '', onlineRef: '', credit: totals.grandTotal };
    }
    return {
      cash: Math.max(0, round2(Number(splitCash) || 0)),
      online: Math.max(0, round2(Number(splitOnline) || 0)),
      onlineMethod,
      onlineRef,
      credit: Math.max(0, round2(Number(splitCredit) || 0)),
    };
  }, [paymentMode, totals.grandTotal, onlineMethod, onlineRef, splitCash, splitOnline, splitCredit]);

  const splitMismatch =
    paymentMode === 'multiple'
      ? round2(
          totals.grandTotal -
            (resolvedPayments.cash + resolvedPayments.online + resolvedPayments.credit)
        )
      : 0;

  const creditExceedsLimit = Boolean(
    selectedCustomer &&
      resolvedPayments.credit > 0 &&
      selectedCustomer.creditLimit > 0 &&
      selectedCustomer.currentDue + resolvedPayments.credit > selectedCustomer.creditLimit
  );

  const handleCheckout = async () => {
    if (cart.length === 0) {
      showToast('Add at least one product to the bill.', 'error');
      return;
    }
    if (resolvedPayments.credit > 0 && !selectedCustomer) {
      showToast('Select a saved customer to issue a Credit Bill.', 'error');
      return;
    }
    if (paymentMode === 'multiple' && Math.abs(splitMismatch) > 0.05) {
      showToast(
        `Split payment does not match Grand Total (difference ${formatNpr(splitMismatch)}).`,
        'error'
      );
      return;
    }
    if (creditExceedsLimit && !allowOverLimit) {
      showToast('Customer credit limit exceeded. Confirm override to proceed.', 'error');
      return;
    }

    setSubmitting(true);
    try {
      const saleItems: SaleItem[] = cart.map((line) => ({
        productId: line.productId,
        name: line.name,
        category: line.category,
        qty: line.qty,
        unitPrice: round2(line.unitPrice),
        originalPrice: round2(line.originalPrice),
        costAtSale: round2(line.costAtSale),
        hasVat: line.hasVat,
        lineTotal: round2(line.qty * line.unitPrice),
        serialNumbers: line.serialNumbers,
      }));

      const sale = await createSaleTransaction({
        store,
        billType,
        bsDate,
        customer: selectedCustomer,
        walkInSnapshot: {
          name: walkInName,
          phone: walkInPhone,
          address: walkInAddress,
          vatPanNo: walkInVatPan,
        },
        items: saleItems,
        productsById,
        serialUnitsBySerial,
        discount: totals.safeDiscount,
        payments: resolvedPayments,
        notes,
        userEmail: user?.email || store.ownerEmail,
      });

      setCompletedSale(sale);
      playBillingSuccessSound();
      setCart([]);
      setDiscount('0');
      setNotes('');
      setOnlineRef('');
      setSplitCash('0');
      setSplitOnline('0');
      setSplitCredit('0');
      setAllowOverLimit(false);
      setMobileCartOpen(false);
      showToast(`Created ${billType === 'vat' ? 'VAT' : 'PAN'} Bill ${sale.billNumber}`);
    } catch {
      showToast('Failed to create bill. Please check inputs.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const renderCartPanel = () => (
    <div className="flex flex-col h-full bg-white lg:border lg:border-slate-200/90 lg:rounded-2xl overflow-hidden">
      {/* Cart Header + Bill Type Switch */}
      <div className="p-4 border-b border-slate-200/80 space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <ShoppingCart className="w-4 h-4 text-blue-700" />
            <h2 className="text-sm font-bold text-slate-900">
              Current Bill ({totals.totalItems} item{totals.totalItems === 1 ? '' : 's'})
            </h2>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={toggleSound}
              title={soundEnabled ? 'Mute POS sounds' : 'Enable POS sounds'}
              aria-label={soundEnabled ? 'Mute POS sounds' : 'Enable POS sounds'}
              className="min-h-[30px] min-w-[30px] rounded-lg border border-slate-200 bg-slate-50 flex items-center justify-center text-slate-600 hover:bg-slate-100"
            >
              {soundEnabled ? <Volume2 className="w-3.5 h-3.5 text-blue-700" /> : <VolumeX className="w-3.5 h-3.5 text-slate-400" />}
            </button>
            {cart.length > 0 && (
              <button
                type="button"
                onClick={() => setCart([])}
                className="text-xs font-semibold text-red-600 hover:underline"
              >
                Clear
              </button>
            )}
            {mobileCartOpen && (
              <button
                type="button"
                onClick={() => setMobileCartOpen(false)}
                aria-label="Close checkout drawer"
                className="lg:hidden min-h-[38px] min-w-[38px] flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            )}
          </div>
        </div>

        {/* Nepal Bill Type Switch: Normal / PAN vs VAT (13%) */}
        <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-xl">
          <button
            type="button"
            onClick={() => setBillType('pan')}
            className={`min-h-[38px] rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
              billType === 'pan'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Normal / PAN Bill
          </button>
          <button
            type="button"
            onClick={() => setBillType('vat')}
            className={`min-h-[38px] rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
              billType === 'vat'
                ? 'bg-blue-700 text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            VAT Bill ({store.vatRate || 13}%)
          </button>
        </div>
      </div>

      {/* Scrollable Cart Body */}
      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        <NepaliDatePicker value={bsDate} onChange={setBsDate} label="Bill Miti" />

        {/* Customer Details */}
        <div className="space-y-2 pt-2 border-t border-slate-100">
          <label className="block text-xs font-semibold text-slate-700">Customer Details</label>
          <select
            value={selectedCustomerId}
            onChange={(e) => handleCustomerChange(e.target.value)}
            className="w-full min-h-[42px] rounded-xl border border-slate-300 bg-white px-3 text-sm focus:border-blue-600 focus:outline-none"
          >
            <option value="">Walk-in Customer (Enter below)</option>
            {customers.map((c) => (
              <option key={c.id} value={c.id}>
                {c.businessName ? `${c.businessName} (${c.name})` : c.name}
                {c.currentDue > 0 ? ` — Due ${formatNpr(c.currentDue, false)}` : ''}
              </option>
            ))}
          </select>

          {selectedCustomer ? (
            <div className="rounded-xl bg-slate-50 border border-slate-200 px-3 py-2 text-xs text-slate-600 space-y-0.5">
              <div className="font-semibold text-slate-900">
                {selectedCustomer.businessName || selectedCustomer.name}
                {selectedCustomer.vatPanNo ? ` · VAT/PAN ${selectedCustomer.vatPanNo}` : ''}
              </div>
              <div className="font-numeric">
                Due {formatNpr(selectedCustomer.currentDue, false)} / Limit{' '}
                {formatNpr(selectedCustomer.creditLimit, false)}
                {selectedCustomer.phone ? ` · ${selectedCustomer.phone}` : ''}
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-2">
              <input
                type="text"
                value={walkInName}
                onChange={(e) => setWalkInName(e.target.value)}
                placeholder="Customer Name"
                className="min-h-[38px] rounded-lg border border-slate-300 px-2.5 text-xs focus:border-blue-600 focus:outline-none"
              />
              <input
                type="tel"
                value={walkInPhone}
                onChange={(e) => setWalkInPhone(e.target.value)}
                placeholder="WhatsApp 98XXXXXXXX"
                className="min-h-[38px] rounded-lg border border-slate-300 px-2.5 font-numeric text-xs focus:border-blue-600 focus:outline-none"
              />
              <input
                type="text"
                value={walkInAddress}
                onChange={(e) => setWalkInAddress(e.target.value)}
                placeholder="Address"
                className="min-h-[38px] rounded-lg border border-slate-300 px-2.5 text-xs focus:border-blue-600 focus:outline-none"
              />
              <input
                type="text"
                value={walkInVatPan}
                onChange={(e) => setWalkInVatPan(e.target.value)}
                placeholder="Buyer VAT/PAN No."
                className="min-h-[38px] rounded-lg border border-slate-300 px-2.5 font-numeric text-xs focus:border-blue-600 focus:outline-none"
              />
            </div>
          )}
        </div>

        {/* Cart Line Items with Inline Editable Selling Price */}
        <div className="space-y-2 pt-2 border-t border-slate-100">
          <div className="text-xs font-semibold text-slate-700">Selected Items</div>
          {cart.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-300 p-6 text-center text-xs text-slate-500">
              Tap products from the catalog to add them to this bill.
            </div>
          ) : (
            <div className="space-y-2.5">
              {cart.map((line) => {
                const lineMargin = round2(line.unitPrice - line.costAtSale);
                const availSerials = serialUnits.filter(
                  (u) => u.productId === line.productId && u.status === 'in_stock'
                );

                return (
                  <div
                    key={line.productId}
                    className="rounded-xl border border-slate-200 p-3 space-y-2 bg-slate-50/60"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-slate-900 leading-snug">
                          {line.name}
                        </div>
                        <div className="text-[11px] text-slate-500 mt-0.5">
                          {line.hasVat ? 'VAT 13%' : 'No VAT'} ·{' '}
                          <span
                            className={`font-numeric ${
                              lineMargin < 0 ? 'text-red-700 font-semibold' : 'text-emerald-700'
                            }`}
                          >
                            {lineMargin < 0
                              ? `Below avg cost (${formatNpr(line.costAtSale, false)})`
                              : `Margin ${formatNpr(lineMargin, false)}/pc`}
                          </span>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => updateCartQty(line.productId, -line.qty)}
                        aria-label={`Remove ${line.name}`}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    {/* Editable Price + Qty Controls */}
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5">
                        <span className="text-[11px] text-slate-500">Rs.</span>
                        <input
                          type="number"
                          min="0"
                          step="1"
                          value={line.unitPrice}
                          onChange={(e) =>
                            updateCartPrice(line.productId, Number(e.target.value))
                          }
                          aria-label={`Selling price for ${line.name}`}
                          className="w-24 h-8 rounded-lg border border-slate-300 bg-white px-2 font-numeric text-xs font-semibold text-slate-900 focus:border-blue-600 focus:outline-none"
                        />
                      </div>

                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => updateCartQty(line.productId, -1)}
                          aria-label="Decrease quantity"
                          className="w-8 h-8 rounded-lg border border-slate-300 bg-white flex items-center justify-center text-slate-700 hover:bg-slate-100"
                        >
                          <Minus className="w-3.5 h-3.5" />
                        </button>
                        <span className="w-7 text-center font-numeric text-xs font-bold">
                          {line.qty}
                        </span>
                        <button
                          type="button"
                          onClick={() => updateCartQty(line.productId, 1)}
                          aria-label="Increase quantity"
                          className="w-8 h-8 rounded-lg border border-slate-300 bg-white flex items-center justify-center text-slate-700 hover:bg-slate-100"
                        >
                          <Plus className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      <div className="font-numeric text-xs font-bold text-slate-900 min-w-[72px] text-right">
                        {formatNpr(line.qty * line.unitPrice, false)}
                      </div>
                    </div>

                    {line.trackSerial && availSerials.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setSerialPickerProductId(line.productId)}
                        className="w-full min-h-[32px] flex items-center justify-between rounded-lg border border-slate-200 bg-white px-2.5 text-[11px] text-slate-700 hover:bg-slate-50"
                      >
                        <span className="flex items-center gap-1.5 truncate">
                          <Hash className="w-3 h-3 text-blue-700 shrink-0" />
                          <span className="truncate font-numeric">
                            {line.serialNumbers.length > 0
                              ? `IMEI: ${line.serialNumbers.join(', ')}`
                              : `Pick IMEI / Serial (${line.qty} needed)`}
                          </span>
                        </span>
                        <span className="font-semibold text-blue-700 shrink-0 ml-2">Select</span>
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Discount & Payment Mode */}
        {cart.length > 0 && (
          <div className="space-y-3 pt-2 border-t border-slate-100">
            <div className="flex items-center justify-between gap-3">
              <label className="text-xs font-medium text-slate-700">Bill Discount (Rs.)</label>
              <input
                type="number"
                min="0"
                step="1"
                value={discount}
                onChange={(e) => setDiscount(e.target.value)}
                className="w-28 h-9 rounded-lg border border-slate-300 px-2.5 font-numeric text-xs text-right focus:border-blue-600 focus:outline-none"
              />
            </div>

            <div className="space-y-2">
              <div className="text-xs font-semibold text-slate-700">Payment Mode</div>
              <div className="grid grid-cols-4 gap-1 p-1 bg-slate-100 rounded-xl">
                {(
                  [
                    ['cash', 'Cash'],
                    ['online', 'Online'],
                    ['credit', 'Credit'],
                    ['multiple', 'Multiple'],
                  ] as const
                ).map(([mode, label]) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => {
                      setPaymentMode(mode);
                      if (mode === 'multiple') {
                        setSplitCash(String(totals.grandTotal));
                        setSplitOnline('0');
                        setSplitCredit('0');
                      }
                    }}
                    className={`min-h-[36px] rounded-lg text-[11px] font-semibold transition-colors whitespace-nowrap ${
                      paymentMode === mode
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              {(paymentMode === 'online' || paymentMode === 'multiple') && (
                <div className="grid grid-cols-2 gap-2">
                  <select
                    value={onlineMethod}
                    onChange={(e) => setOnlineMethod(e.target.value)}
                    className="h-9 rounded-lg border border-slate-300 bg-white px-2 text-xs"
                  >
                    <option value="eSewa">eSewa</option>
                    <option value="Khalti">Khalti</option>
                    <option value="Fonepay">Fonepay QR</option>
                    <option value="Bank Transfer">Bank Transfer</option>
                    <option value="ConnectIPS">ConnectIPS</option>
                  </select>
                  <input
                    type="text"
                    value={onlineRef}
                    onChange={(e) => setOnlineRef(e.target.value)}
                    placeholder="Ref / Txn ID"
                    className="h-9 rounded-lg border border-slate-300 px-2.5 text-xs"
                  />
                </div>
              )}

              {paymentMode === 'multiple' && (
                <div className="space-y-2 rounded-xl bg-slate-50 border border-slate-200 p-3">
                  <div className="grid grid-cols-3 gap-2">
                    <div>
                      <label className="block text-[10px] font-medium text-slate-600 mb-0.5">
                        Cash (Rs.)
                      </label>
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        value={splitCash}
                        onChange={(e) => setSplitCash(e.target.value)}
                        className="w-full h-9 rounded-lg border border-slate-300 bg-white px-2 font-numeric text-xs"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-medium text-slate-600 mb-0.5">
                        Online (Rs.)
                      </label>
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        value={splitOnline}
                        onChange={(e) => setSplitOnline(e.target.value)}
                        className="w-full h-9 rounded-lg border border-slate-300 bg-white px-2 font-numeric text-xs"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-medium text-slate-600 mb-0.5">
                        Credit (Rs.)
                      </label>
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        value={splitCredit}
                        onChange={(e) => setSplitCredit(e.target.value)}
                        className="w-full h-9 rounded-lg border border-slate-300 bg-white px-2 font-numeric text-xs"
                      />
                    </div>
                  </div>
                  {Math.abs(splitMismatch) > 0.05 && (
                    <div className="text-[11px] font-numeric font-semibold text-red-700">
                      Remaining to allocate: {formatNpr(splitMismatch)}
                    </div>
                  )}
                </div>
              )}

              {creditExceedsLimit && selectedCustomer && (
                <div className="rounded-xl bg-amber-50 border border-amber-300 p-3 space-y-2 text-xs text-amber-900">
                  <div className="flex items-start gap-2">
                    <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                    <div>
                      This credit bill puts{' '}
                      <strong>{selectedCustomer.businessName || selectedCustomer.name}</strong> at{' '}
                      <strong className="font-numeric">
                        {formatNpr(selectedCustomer.currentDue + resolvedPayments.credit, false)}
                      </strong>
                      , above credit limit{' '}
                      <strong className="font-numeric">
                        {formatNpr(selectedCustomer.creditLimit, false)}
                      </strong>
                      .
                    </div>
                  </div>
                  <label className="flex items-center gap-2 font-semibold cursor-pointer">
                    <input
                      type="checkbox"
                      checked={allowOverLimit}
                      onChange={(e) => setAllowOverLimit(e.target.checked)}
                      className="w-4 h-4 accent-amber-700"
                    />
                    Override credit limit for this bill
                  </label>
                </div>
              )}
            </div>

            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Warranty / bill note (optional)"
              className="w-full h-9 rounded-lg border border-slate-300 px-3 text-xs focus:border-blue-600 focus:outline-none"
            />
          </div>
        )}
      </div>

      {/* Checkout Footer Summary */}
      <div className="p-4 border-t border-slate-200 bg-slate-50 space-y-2.5">
        <div className="space-y-1 text-xs">
          <div className="flex justify-between text-slate-600">
            <span>Sub-Total</span>
            <span className="font-numeric">{formatNpr(totals.subtotal)}</span>
          </div>
          {totals.safeDiscount > 0 && (
            <div className="flex justify-between text-slate-600">
              <span>Discount</span>
              <span className="font-numeric">-{formatNpr(totals.safeDiscount)}</span>
            </div>
          )}
          {billType === 'vat' && (
            <>
              <div className="flex justify-between text-slate-600">
                <span>Taxable Amount</span>
                <span className="font-numeric">{formatNpr(totals.taxableAmount)}</span>
              </div>
              <div className="flex justify-between text-blue-700 font-medium">
                <span>VAT ({totals.vatRate}%)</span>
                <span className="font-numeric">{formatNpr(totals.vatAmount)}</span>
              </div>
            </>
          )}
          <div className="flex justify-between text-base font-extrabold text-slate-900 pt-1.5 border-t border-slate-200">
            <span>Grand Total</span>
            <span className="font-numeric">{formatNpr(totals.grandTotal)}</span>
          </div>
        </div>

        <button
          type="button"
          disabled={submitting || cart.length === 0}
          onClick={() => void handleCheckout()}
          className="w-full min-h-[48px] rounded-xl bg-blue-700 text-sm font-bold text-white hover:bg-blue-800 active:scale-[0.99] disabled:opacity-50 transition-all"
        >
          {submitting
            ? 'Generating Bill...'
            : `Create ${billType === 'vat' ? 'VAT Bill' : 'PAN Bill'} · ${formatNpr(
                totals.grandTotal,
                false
              )}`}
        </button>
      </div>
    </div>
  );

  const serialPickerLine = cart.find((c) => c.productId === serialPickerProductId) ?? null;
  const serialPickerOptions = serialPickerProductId
    ? serialUnits.filter((u) => u.productId === serialPickerProductId && u.status === 'in_stock')
    : [];

  return (
    <div className="lg:grid lg:grid-cols-12 lg:gap-5 items-start">
      {/* Left: Category Tabs + Visual Product Grid */}
      <div className="lg:col-span-7 xl:col-span-8 space-y-3.5 pb-20 lg:pb-0">
        {/* Search */}
        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search electronics by name, model, or SKU..."
            className="w-full min-h-[44px] rounded-xl border border-slate-200/90 bg-white pl-10 pr-4 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none"
          />
        </div>

        {/* Category Filter Tabs */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
          {categories.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setSelectedCategory(cat)}
              className={`min-h-[38px] px-3.5 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                selectedCategory === cat
                  ? 'bg-slate-900 text-white'
                  : 'bg-white border border-slate-200/90 text-slate-700 hover:bg-slate-100'
              }`}
            >
              {cat} ({categoryCounts[cat] || 0})
            </button>
          ))}
        </div>

        {/* Visual Product Selection Grid */}
        {filteredProducts.length === 0 ? (
          <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center text-sm text-slate-500">
            {products.length === 0
              ? 'No products yet. Go to Inventory to add your first electronics items.'
              : 'No products found matching your search or category.'}
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-4 gap-3">
            {filteredProducts.map((p) => {
              const inCart = cartQtyMap[p.id] || 0;
              const isLow = p.stockQty <= p.lowStockThreshold;
              const showImg = Boolean(p.imageUrl && !failedImages[p.id]);

              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => addToCart(p)}
                  className={`group text-left rounded-2xl border bg-white p-2.5 sm:p-3 transition-all flex flex-col justify-between gap-2.5 active:scale-[0.98] ${
                    inCart > 0
                      ? 'border-blue-700 ring-1 ring-blue-700'
                      : 'border-slate-200/90 hover:border-slate-300'
                  }`}
                >
                  <div className="space-y-2">
                    <div className="relative aspect-[4/3] w-full rounded-xl bg-slate-100 overflow-hidden flex items-center justify-center">
                      {showImg ? (
                        <img
                          src={p.imageUrl}
                          alt={p.name}
                          loading="lazy"
                          referrerPolicy="no-referrer"
                          onError={() =>
                            setFailedImages((prev) => ({ ...prev, [p.id]: true }))
                          }
                          className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-200"
                        />
                      ) : (
                        <div className="flex flex-col items-center justify-center gap-1 text-slate-400">
                          <Package className="w-7 h-7" />
                          <span className="text-[10px] font-medium">{p.category}</span>
                        </div>
                      )}
                      {inCart > 0 && (
                        <span className="absolute top-2 right-2 min-w-[26px] h-6 px-2 rounded-lg bg-blue-700 text-white font-numeric text-xs font-bold flex items-center justify-center shadow-sm">
                          {inCart}
                        </span>
                      )}
                    </div>
                    <div>
                      <div className="text-xs font-semibold text-slate-900 line-clamp-2 leading-snug">
                        {p.name}
                      </div>
                      <div className="text-[11px] text-slate-500 mt-0.5 truncate">
                        {p.category} · {p.hasVat ? 'VAT 13%' : 'No VAT'}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-end justify-between gap-1 pt-2 border-t border-slate-100">
                    <div className="font-numeric text-sm font-extrabold text-slate-900">
                      {formatNpr(p.sellingPrice, false)}
                    </div>
                    <span
                      className={`text-[11px] font-numeric whitespace-nowrap ${
                        p.stockQty <= 0
                          ? 'text-red-700 font-bold'
                          : isLow
                          ? 'text-amber-700 font-semibold'
                          : 'text-slate-500'
                      }`}
                    >
                      Qty {p.stockQty}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Right: Desktop Persistent Cart Panel */}
      <div className="hidden lg:block lg:col-span-5 xl:col-span-4 sticky top-20 h-[calc(100vh-6rem)]">
        {renderCartPanel()}
      </div>

      {/* Mobile Floating Checkout Bar above Bottom Nav */}
      {cart.length > 0 && !mobileCartOpen && (
        <div className="lg:hidden fixed bottom-[70px] left-3 right-3 z-30">
          <button
            type="button"
            onClick={() => setMobileCartOpen(true)}
            className="w-full min-h-[52px] rounded-2xl bg-slate-900 text-white px-4 flex items-center justify-between shadow-lg active:scale-[0.98] transition-transform"
          >
            <div className="flex items-center gap-2.5 text-sm font-semibold">
              <div className="w-7 h-7 rounded-lg bg-blue-600 flex items-center justify-center font-numeric text-xs font-bold">
                {totals.totalItems}
              </div>
              <span>View Bill · {billType === 'vat' ? 'VAT 13%' : 'PAN'}</span>
            </div>
            <div className="font-numeric text-sm font-extrabold text-emerald-300">
              {formatNpr(totals.grandTotal, false)} →
            </div>
          </button>
        </div>
      )}

      {/* Mobile Full-Height (100%) Checkout Sheet */}
      {mobileCartOpen && (
        <div className="lg:hidden fixed inset-0 z-[60] h-[100dvh] w-full bg-white flex flex-col">
          <div className="flex-1 min-h-0 flex flex-col pb-safe">{renderCartPanel()}</div>
        </div>
      )}

      {/* IMEI / Serial Picker Sheet (100% height on mobile) */}
      {serialPickerLine && (
        <div className="fixed inset-0 z-[60] flex items-stretch sm:items-center justify-center bg-slate-900/50 sm:p-4">
          <div className="w-full h-[100dvh] sm:h-auto sm:max-w-md sm:max-h-[85vh] rounded-none sm:rounded-2xl bg-white sm:border sm:border-slate-200 flex flex-col overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between shrink-0">
              <div>
                <h3 className="text-base font-bold text-slate-900">Select IMEI / Serial</h3>
                <p className="text-xs text-slate-500">
                  {serialPickerLine.name} · Pick up to {serialPickerLine.qty}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSerialPickerProductId(null)}
                className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-5">
              <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden">
                {serialPickerOptions.map((u) => {
                  const picked = serialPickerLine.serialNumbers.includes(u.serialNumber);
                  return (
                    <button
                      key={u.id}
                      type="button"
                      onClick={() => toggleSerialForLine(serialPickerLine.productId, u.serialNumber)}
                      className={`w-full px-4 py-3.5 flex items-center justify-between text-sm transition-colors ${
                        picked ? 'bg-blue-50 text-blue-800 font-semibold' : 'bg-white text-slate-800'
                      }`}
                    >
                      <span className="font-numeric">{u.serialNumber}</span>
                      {picked && <Check className="w-4 h-4 text-blue-700" />}
                    </button>
                  );
                })}
              </div>
            </div>
            <div className="p-4 border-t border-slate-200 bg-white shrink-0 pb-safe">
              <button
                type="button"
                onClick={() => setSerialPickerProductId(null)}
                className="w-full min-h-[46px] rounded-xl bg-slate-900 text-sm font-semibold text-white"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Completed Nepal VAT / PAN Invoice Print & WhatsApp Modal */}
      {completedSale && (
        <NepalInvoiceModal
          sale={completedSale}
          store={store}
          onClose={() => setCompletedSale(null)}
        />
      )}
    </div>
  );
};
