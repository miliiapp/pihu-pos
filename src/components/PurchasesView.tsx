import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  Plus,
  Receipt,
  Trash2,
  Truck,
  Wallet,
  X,
} from 'lucide-react';
import { useStore } from '../context/StoreContext';
import {
  createPurchaseTransaction,
  recordPaymentTransaction,
} from '../lib/storeService';
import { Supplier } from '../types/store';
import { formatNpr, round2 } from '../utils/formatters';
import { formatBsShort, todayBsString } from '../utils/nepaliDate';
import { NepaliDatePicker } from './NepaliDatePicker';

interface DraftPurchaseRow {
  rowId: string;
  productId: string;
  qty: string;
  unitPrice: string;
  serialsText: string;
}

export const PurchasesView: React.FC<{ onBack?: () => void }> = ({ onBack }) => {
  const { store, user, products, purchases, suppliers, showToast } = useStore();

  const [subTab, setSubTab] = useState<'new' | 'history' | 'suppliers'>('new');

  // New purchase form state
  const [selectedSupplierId, setSelectedSupplierId] = useState('');
  const [partyName, setPartyName] = useState('');
  const [partyBillNo, setPartyBillNo] = useState('');
  const [bsDate, setBsDate] = useState(todayBsString());
  const [rows, setRows] = useState<DraftPurchaseRow[]>([
    { rowId: 'row-1', productId: '', qty: '1', unitPrice: '', serialsText: '' },
  ]);
  const [discount, setDiscount] = useState('0');
  const [shippingCharge, setShippingCharge] = useState('0');
  const [extraCharges, setExtraCharges] = useState('0');
  const [paidAmount, setPaidAmount] = useState('');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);

  // Supplier payout modal
  const [payoutSupplier, setPayoutSupplier] = useState<Supplier | null>(null);
  const [payoutAmount, setPayoutAmount] = useState('');
  const [payoutMethod, setPayoutMethod] = useState<'cash' | 'online' | 'bank'>('bank');
  const [payoutRef, setPayoutRef] = useState('');
  const [payoutDate, setPayoutDate] = useState(todayBsString());
  const [savingPayout, setSavingPayout] = useState(false);

  const productsById = useMemo(
    () => Object.fromEntries(products.map((p) => [p.id, p])),
    [products]
  );

  const handleSelectSupplier = (supId: string) => {
    setSelectedSupplierId(supId);
    const sup = suppliers.find((s) => s.id === supId);
    if (sup) setPartyName(sup.name);
  };

  const addRow = () => {
    setRows((prev) => [
      ...prev,
      { rowId: `row-${Date.now()}-${prev.length}`, productId: '', qty: '1', unitPrice: '', serialsText: '' },
    ]);
  };

  const updateRow = (rowId: string, patch: Partial<DraftPurchaseRow>) => {
    setRows((prev) =>
      prev.map((r) => {
        if (r.rowId !== rowId) return r;
        const next = { ...r, ...patch };
        if (patch.productId && !patch.unitPrice) {
          const prod = productsById[patch.productId];
          if (prod) next.unitPrice = String(prod.purchasePrice || prod.avgPurchasePrice || 0);
        }
        return next;
      })
    );
  };

  const removeRow = (rowId: string) => {
    setRows((prev) => (prev.length > 1 ? prev.filter((r) => r.rowId !== rowId) : prev));
  };

  // Live totals + pro-rated landed cost + weighted average preview
  const calculations = useMemo(() => {
    const valid = rows
      .map((r) => {
        const prod = productsById[r.productId];
        const qty = Math.max(0, Number(r.qty) || 0);
        const unitPrice = Math.max(0, Number(r.unitPrice) || 0);
        return { r, prod, qty, unitPrice, lineTotal: round2(qty * unitPrice) };
      })
      .filter((x) => x.prod && x.qty > 0);

    const subtotal = round2(valid.reduce((s, x) => s + x.lineTotal, 0));
    const disc = Math.max(0, Number(discount) || 0);
    const ship = Math.max(0, Number(shippingCharge) || 0);
    const extra = Math.max(0, Number(extraCharges) || 0);
    const grandTotal = Math.max(0, round2(subtotal - disc + ship + extra));
    const netAdj = ship + extra - disc;

    const previewByRow: Record<string, { landedCost: number; newAvgCost: number }> = {};
    valid.forEach(({ r, prod, qty, unitPrice, lineTotal }) => {
      if (!prod) return;
      const share = subtotal > 0 ? lineTotal / subtotal : 0;
      const landedLine = Math.max(0, lineTotal + netAdj * share);
      const landedCost = qty > 0 ? round2(landedLine / qty) : unitPrice;
      const oldStock = Math.max(0, prod.stockQty);
      const oldAvg = prod.avgPurchasePrice || prod.purchasePrice || 0;
      const newAvgCost =
        oldStock + qty > 0
          ? round2((oldStock * oldAvg + qty * landedCost) / (oldStock + qty))
          : landedCost;
      previewByRow[r.rowId] = { landedCost, newAvgCost };
    });

    return { valid, subtotal, disc, ship, extra, grandTotal, previewByRow };
  }, [rows, productsById, discount, shippingCharge, extraCharges]);

  const handleSavePurchase = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!store) return;
    const finalParty = partyName.trim();
    if (!finalParty) {
      showToast('Enter or select a party/supplier name.', 'error');
      return;
    }
    if (calculations.valid.length === 0) {
      showToast('Add at least one product with quantity > 0.', 'error');
      return;
    }

    setSaving(true);
    try {
      const paidNum = paidAmount === '' ? calculations.grandTotal : Math.max(0, Number(paidAmount) || 0);
      const supplierObj = suppliers.find((s) => s.id === selectedSupplierId) ?? null;

      await createPurchaseTransaction({
        storeId: store.id,
        partyName: finalParty,
        supplier: supplierObj,
        partyBillNo: partyBillNo.trim(),
        bsDate,
        rawItems: calculations.valid.map(({ r, prod, qty, unitPrice }) => ({
          productId: prod!.id,
          name: prod!.name,
          qty,
          unitPrice,
          serialNumbers: r.serialsText
            .split(/[\n,]+/)
            .map((s) => s.trim())
            .filter(Boolean),
        })),
        productsById,
        discount: calculations.disc,
        shippingCharge: calculations.ship,
        extraCharges: calculations.extra,
        paidAmount: paidNum,
        notes: notes.trim(),
        userEmail: user?.email || store.ownerEmail,
      });

      showToast('Purchase saved! Stock & weighted-average costs updated.');
      setPartyBillNo('');
      setRows([{ rowId: `row-${Date.now()}`, productId: '', qty: '1', unitPrice: '', serialsText: '' }]);
      setDiscount('0');
      setShippingCharge('0');
      setExtraCharges('0');
      setPaidAmount('');
      setNotes('');
      setSubTab('history');
    } catch {
      showToast('Failed to save purchase.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleSupplierPayout = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!store || !payoutSupplier) return;
    const amt = Number(payoutAmount) || 0;
    if (amt <= 0) {
      showToast('Enter payout amount greater than 0.', 'error');
      return;
    }
    setSavingPayout(true);
    try {
      await recordPaymentTransaction({
        storeId: store.id,
        partyType: 'supplier',
        partyId: payoutSupplier.id,
        partyName: payoutSupplier.name,
        currentBalance: payoutSupplier.balancePayable,
        amount: amt,
        method: payoutMethod,
        reference: payoutRef,
        note: 'Supplier bill payment',
        bsDate: payoutDate,
        userEmail: user?.email || store.ownerEmail,
      });
      showToast(`Recorded supplier payout of ${formatNpr(amt)}.`);
      setPayoutSupplier(null);
      setPayoutAmount('');
      setPayoutRef('');
    } catch {
      showToast('Failed to save supplier payout.', 'error');
    } finally {
      setSavingPayout(false);
    }
  };

  const totalPurchaseSpend = useMemo(
    () => purchases.reduce((sum, p) => sum + p.grandTotal, 0),
    [purchases]
  );

  const totalPayable = useMemo(
    () => suppliers.reduce((sum, s) => sum + Math.max(0, s.balancePayable), 0),
    [suppliers]
  );

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div className="flex items-center gap-3">
          {onBack && (
            <button
              type="button"
              onClick={onBack}
              className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 hover:bg-slate-100"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
          )}
          <div>
            <h1 className="text-xl font-bold text-slate-900">Purchase Management</h1>
            <p className="text-xs text-slate-500 mt-0.5">
              {purchases.length} bills · Total Purchases{' '}
              <span className="font-numeric font-semibold text-slate-800">
                {formatNpr(totalPurchaseSpend, false)}
              </span>{' '}
              · Payable{' '}
              <span className="font-numeric font-semibold text-amber-700">
                {formatNpr(totalPayable, false)}
              </span>
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-xl self-start">
          {(
            [
              ['new', 'New Purchase'],
              ['history', 'History'],
              ['suppliers', 'Suppliers'],
            ] as const
          ).map(([k, label]) => (
            <button
              key={k}
              type="button"
              onClick={() => setSubTab(k)}
              className={`min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors ${
                subTab === k
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* NEW PURCHASE FORM */}
      {subTab === 'new' && (
        <form
          onSubmit={(e) => void handleSavePurchase(e)}
          className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-6 space-y-5"
        >
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Select Existing Supplier
              </label>
              <select
                value={selectedSupplierId}
                onChange={(e) => handleSelectSupplier(e.target.value)}
                className="w-full min-h-[42px] rounded-xl border border-slate-300 bg-white px-3 text-sm focus:border-blue-600 focus:outline-none"
              >
                <option value="">-- New / Custom Party --</option>
                {suppliers.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Party Name *
              </label>
              <input
                type="text"
                required
                value={partyName}
                onChange={(e) => setPartyName(e.target.value)}
                placeholder="Supplier / Distributor Name"
                className="w-full min-h-[42px] rounded-xl border border-slate-300 px-3 text-sm focus:border-blue-600 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Party Invoice / Bill No.
              </label>
              <input
                type="text"
                value={partyBillNo}
                onChange={(e) => setPartyBillNo(e.target.value)}
                placeholder="e.g. SUP-4082"
                className="w-full min-h-[42px] rounded-xl border border-slate-300 px-3 font-numeric text-sm focus:border-blue-600 focus:outline-none"
              />
            </div>
          </div>

          <NepaliDatePicker value={bsDate} onChange={setBsDate} label="Purchase Date" />

          {/* Item Rows */}
          <div className="space-y-3 pt-2 border-t border-slate-100">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-slate-900">Purchased Items</h2>
              <button
                type="button"
                onClick={addRow}
                className="min-h-[36px] inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                <Plus className="w-3.5 h-3.5" />
                Add Item
              </button>
            </div>

            {products.length === 0 ? (
              <div className="rounded-xl bg-amber-50 border border-amber-200 p-4 text-xs text-amber-800">
                Add products in the <strong>Inventory</strong> tab first before recording purchases.
              </div>
            ) : (
              <div className="space-y-3">
                {rows.map((row) => {
                  const prod = productsById[row.productId];
                  const preview = calculations.previewByRow[row.rowId];
                  return (
                    <div
                      key={row.rowId}
                      className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 space-y-2.5"
                    >
                      <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end">
                        <div className="sm:col-span-5">
                          <label className="block text-[11px] font-medium text-slate-600 mb-1">
                            Product *
                          </label>
                          <select
                            value={row.productId}
                            onChange={(e) => updateRow(row.rowId, { productId: e.target.value })}
                            className="w-full min-h-[42px] rounded-lg border border-slate-300 bg-white px-2.5 text-sm focus:border-blue-600 focus:outline-none"
                          >
                            <option value="">Select product...</option>
                            {products.map((p) => (
                              <option key={p.id} value={p.id}>
                                {p.name} (Stock: {p.stockQty})
                              </option>
                            ))}
                          </select>
                        </div>

                        <div className="sm:col-span-2">
                          <label className="block text-[11px] font-medium text-slate-600 mb-1">
                            Qty *
                          </label>
                          <input
                            type="number"
                            min="1"
                            step="1"
                            value={row.qty}
                            onChange={(e) => updateRow(row.rowId, { qty: e.target.value })}
                            className="w-full min-h-[42px] rounded-lg border border-slate-300 bg-white px-2.5 font-numeric text-sm focus:border-blue-600 focus:outline-none"
                          />
                        </div>

                        <div className="sm:col-span-3">
                          <label className="block text-[11px] font-medium text-slate-600 mb-1">
                            Unit Cost (Rs.) *
                          </label>
                          <input
                            type="number"
                            min="0"
                            step="0.01"
                            value={row.unitPrice}
                            onChange={(e) => updateRow(row.rowId, { unitPrice: e.target.value })}
                            placeholder="0.00"
                            className="w-full min-h-[42px] rounded-lg border border-slate-300 bg-white px-2.5 font-numeric text-sm focus:border-blue-600 focus:outline-none"
                          />
                        </div>

                        <div className="sm:col-span-2 flex items-center justify-between sm:justify-end gap-2">
                          <div className="font-numeric text-xs font-bold text-slate-800">
                            {formatNpr((Number(row.qty) || 0) * (Number(row.unitPrice) || 0), false)}
                          </div>
                          {rows.length > 1 && (
                            <button
                              type="button"
                              onClick={() => removeRow(row.rowId)}
                              className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg text-red-600 hover:bg-red-50"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                      </div>

                      {preview && prod && (
                        <div className="text-[11px] text-slate-600 flex flex-wrap items-center gap-x-3 gap-y-1">
                          <span>
                            Landed Unit Cost:{' '}
                            <strong className="font-numeric text-slate-900">
                              {formatNpr(preview.landedCost)}
                            </strong>
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>
                            Updated Avg Cost:{' '}
                            <strong className="font-numeric text-blue-700">
                              {formatNpr(preview.newAvgCost)}
                            </strong>{' '}
                            (was {formatNpr(prod.avgPurchasePrice || prod.purchasePrice, false)})
                          </span>
                        </div>
                      )}

                      {prod?.trackSerial && (
                        <div>
                          <label className="block text-[11px] font-medium text-slate-600 mb-1">
                            Incoming IMEI / Serial Numbers (optional, comma or newline separated)
                          </label>
                          <input
                            type="text"
                            value={row.serialsText}
                            onChange={(e) => updateRow(row.rowId, { serialsText: e.target.value })}
                            placeholder="IMEI-1, IMEI-2..."
                            className="w-full min-h-[38px] rounded-lg border border-slate-300 bg-white px-2.5 font-numeric text-xs focus:border-blue-600 focus:outline-none"
                          />
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Discount, Shipping, Extra Charges & Payment */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2 border-t border-slate-100">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Discount (Rs.)</label>
              <input
                type="number"
                min="0"
                step="0.01"
                value={discount}
                onChange={(e) => setDiscount(e.target.value)}
                className="w-full min-h-[42px] rounded-xl border border-slate-300 px-3 font-numeric text-sm focus:border-blue-600 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Shipping Charge (Rs.)
              </label>
              <input
                type="number"
                min="0"
                step="0.01"
                value={shippingCharge}
                onChange={(e) => setShippingCharge(e.target.value)}
                className="w-full min-h-[42px] rounded-xl border border-slate-300 px-3 font-numeric text-sm focus:border-blue-600 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Extra Charges (Rs.)
              </label>
              <input
                type="number"
                min="0"
                step="0.01"
                value={extraCharges}
                onChange={(e) => setExtraCharges(e.target.value)}
                className="w-full min-h-[42px] rounded-xl border border-slate-300 px-3 font-numeric text-sm focus:border-blue-600 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Paid Now (Rs.)
              </label>
              <input
                type="number"
                min="0"
                step="0.01"
                value={paidAmount}
                onChange={(e) => setPaidAmount(e.target.value)}
                placeholder={String(calculations.grandTotal)}
                className="w-full min-h-[42px] rounded-xl border border-slate-300 px-3 font-numeric text-sm focus:border-blue-600 focus:outline-none"
              />
            </div>
          </div>

          <input
            type="text"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Purchase notes (transport details, customs, remarks...)"
            className="w-full min-h-[42px] rounded-xl border border-slate-300 px-3 text-sm focus:border-blue-600 focus:outline-none"
          />

          {/* Summary Bar */}
          <div className="rounded-xl bg-slate-900 text-white p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="space-y-0.5 text-xs text-slate-300">
              <div>
                Items Subtotal <span className="font-numeric text-white">{formatNpr(calculations.subtotal)}</span>
                {calculations.disc > 0 && ` − Disc ${formatNpr(calculations.disc, false)}`}
                {calculations.ship > 0 && ` + Ship ${formatNpr(calculations.ship, false)}`}
                {calculations.extra > 0 && ` + Extra ${formatNpr(calculations.extra, false)}`}
              </div>
              <div className="text-base font-bold text-white font-numeric">
                Total Purchase: {formatNpr(calculations.grandTotal)}
              </div>
            </div>
            <button
              type="submit"
              disabled={saving || calculations.valid.length === 0}
              className="min-h-[44px] rounded-xl bg-blue-600 px-6 text-sm font-semibold text-white hover:bg-blue-500 disabled:opacity-50 whitespace-nowrap"
            >
              {saving ? 'Saving Purchase...' : 'Save Purchase & Stock In'}
            </button>
          </div>
        </form>
      )}

      {/* PURCHASE HISTORY */}
      {subTab === 'history' && (
        <div className="bg-white border border-slate-200 rounded-2xl divide-y divide-slate-100 overflow-hidden">
          {purchases.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500">
              <Truck className="w-9 h-9 text-slate-400 mx-auto mb-2" />
              No purchases recorded yet.
            </div>
          ) : (
            purchases.map((p) => (
              <div key={p.id} className="p-4 space-y-2">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <div className="text-sm font-bold text-slate-900">{p.partyName}</div>
                    <div className="text-xs text-slate-500 mt-0.5">
                      <span className="font-numeric">{formatBsShort(p.bsDate)}</span> (FY {p.fiscalYear})
                      {p.partyBillNo ? ` · Bill #${p.partyBillNo}` : ''}
                      {' · '}
                      {p.items.reduce((s, i) => s + i.qty, 0)} units across {p.items.length} item(s)
                    </div>
                  </div>
                  <div className="text-left sm:text-right">
                    <div className="font-numeric text-sm font-bold text-slate-900">
                      {formatNpr(p.grandTotal)}
                    </div>
                    <div className="font-numeric text-xs text-slate-500">
                      Paid {formatNpr(p.paidAmount, false)}
                      {p.balanceDue > 0 && (
                        <span className="text-amber-700 font-semibold">
                          {' '}
                          · Due {formatNpr(p.balanceDue, false)}
                        </span>
                      )}
                    </div>
                  </div>
                </div>
                <div className="text-xs text-slate-600 flex flex-wrap gap-x-3 gap-y-1">
                  {p.items.map((it, idx) => (
                    <span key={idx}>
                      {it.name} × {it.qty} (@ {formatNpr(it.landedUnitCost, false)} landed)
                    </span>
                  ))}
                </div>
                {(p.discount > 0 || p.shippingCharge > 0 || p.extraCharges > 0) && (
                  <div className="text-[11px] font-numeric text-slate-500">
                    Subtotal {formatNpr(p.subtotal, false)}
                    {p.discount > 0 ? ` · Discount -${formatNpr(p.discount, false)}` : ''}
                    {p.shippingCharge > 0 ? ` · Shipping +${formatNpr(p.shippingCharge, false)}` : ''}
                    {p.extraCharges > 0 ? ` · Extra +${formatNpr(p.extraCharges, false)}` : ''}
                  </div>
                )}
              </div>
            ))
          )}
        </div>
      )}

      {/* SUPPLIERS LEDGER */}
      {subTab === 'suppliers' && (
        <div className="bg-white border border-slate-200 rounded-2xl divide-y divide-slate-100 overflow-hidden">
          {suppliers.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500">
              <Receipt className="w-9 h-9 text-slate-400 mx-auto mb-2" />
              Suppliers appear automatically when you log a purchase.
            </div>
          ) : (
            suppliers.map((sup) => (
              <div
                key={sup.id}
                className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div>
                  <div className="text-sm font-bold text-slate-900">{sup.name}</div>
                  <div className="text-xs text-slate-500 mt-0.5">
                    {[sup.phone, sup.address, sup.vatPanNo ? `VAT/PAN ${sup.vatPanNo}` : '']
                      .filter(Boolean)
                      .join(' · ') || 'Supplier Account'}
                  </div>
                </div>
                <div className="flex items-center justify-between sm:justify-end gap-4">
                  <div className="text-left sm:text-right">
                    <div className="text-[11px] text-slate-500">Balance Payable</div>
                    <div
                      className={`font-numeric text-sm font-bold ${
                        sup.balancePayable > 0 ? 'text-amber-700' : 'text-emerald-700'
                      }`}
                    >
                      {formatNpr(sup.balancePayable)}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setPayoutSupplier(sup);
                      setPayoutAmount(sup.balancePayable > 0 ? String(sup.balancePayable) : '');
                    }}
                    className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                  >
                    <Wallet className="w-3.5 h-3.5" />
                    Pay Party
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* Supplier Payout Sheet (100% height on mobile) */}
      {payoutSupplier && (
        <div className="fixed inset-0 z-[60] flex items-stretch sm:items-center justify-center bg-slate-900/50 sm:p-4">
          <form
            onSubmit={(e) => void handleSupplierPayout(e)}
            className="w-full h-[100dvh] sm:h-auto sm:max-w-md rounded-none sm:rounded-2xl bg-white sm:border sm:border-slate-200 flex flex-col overflow-hidden"
          >
            <div className="px-5 py-4 border-b border-slate-200 flex items-start justify-between gap-3 shrink-0">
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  Pay Supplier: {payoutSupplier.name}
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Current Payable:{' '}
                  <strong className="font-numeric text-amber-700">
                    {formatNpr(payoutSupplier.balancePayable)}
                  </strong>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPayoutSupplier(null)}
                className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-5 space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Amount (Rs.)
                </label>
                <input
                  type="number"
                  min="1"
                  step="0.01"
                  required
                  value={payoutAmount}
                  onChange={(e) => setPayoutAmount(e.target.value)}
                  className="w-full min-h-[44px] rounded-xl border border-slate-300 px-3 font-numeric text-sm focus:border-blue-600 focus:outline-none"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Method</label>
                  <select
                    value={payoutMethod}
                    onChange={(e) => setPayoutMethod(e.target.value as 'cash' | 'online' | 'bank')}
                    className="w-full min-h-[42px] rounded-xl border border-slate-300 bg-white px-3 text-sm"
                  >
                    <option value="bank">Bank / Cheque</option>
                    <option value="online">Online / ConnectIPS</option>
                    <option value="cash">Cash</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Reference</label>
                  <input
                    type="text"
                    value={payoutRef}
                    onChange={(e) => setPayoutRef(e.target.value)}
                    placeholder="Cheque / Txn #"
                    className="w-full min-h-[42px] rounded-xl border border-slate-300 px-3 text-sm"
                  />
                </div>
              </div>
              <NepaliDatePicker value={payoutDate} onChange={setPayoutDate} label="Payment Date" />
            </div>

            <div className="p-4 border-t border-slate-200 bg-white flex gap-3 shrink-0 pb-safe">
              <button
                type="button"
                onClick={() => setPayoutSupplier(null)}
                className="flex-1 min-h-[46px] rounded-xl border border-slate-300 text-sm font-semibold text-slate-700"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingPayout}
                className="flex-1 min-h-[46px] rounded-xl bg-blue-700 text-sm font-semibold text-white hover:bg-blue-800 disabled:opacity-50"
              >
                {savingPayout ? 'Saving...' : 'Record Payment'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
