import React, { useMemo, useState } from 'react';
import { ArrowLeft, RotateCcw, Search } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { createSalesReturnTransaction } from '../lib/storeService';
import { ReturnItem, Sale } from '../types/store';
import { formatNpr, round2 } from '../utils/formatters';
import { formatBsShort, todayBsString } from '../utils/nepaliDate';
import { NepaliDatePicker } from './NepaliDatePicker';

export const SalesReturnView: React.FC<{ onBack?: () => void }> = ({ onBack }) => {
  const { store, user, sales, salesReturns, products, customers, showToast } = useStore();

  const [billQuery, setBillQuery] = useState('');
  const [matchedSale, setMatchedSale] = useState<Sale | null>(null);
  const [returnQtyByProduct, setReturnQtyByProduct] = useState<Record<string, number>>({});
  const [bsDate, setBsDate] = useState(todayBsString());
  const [refundMode, setRefundMode] = useState<'credit_adjust' | 'cash' | 'online'>('credit_adjust');
  const [reason, setReason] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const productsById = useMemo(
    () => Object.fromEntries(products.map((p) => [p.id, p])),
    [products]
  );

  // Live synced reference of matchedSale so returnedQtyMap reflects latest Firestore state
  const liveSale = useMemo(
    () => (matchedSale ? sales.find((s) => s.id === matchedSale.id) ?? null : null),
    [matchedSale, sales]
  );

  const handleFetchBill = (billNoInput?: string) => {
    const q = (billNoInput ?? billQuery).trim().toLowerCase();
    if (!q) {
      showToast('Enter a bill number (e.g. VAT-83/84-0001 or PAN-83/84-0001).', 'error');
      return;
    }
    const found = sales.find(
      (s) => s.billNumber.toLowerCase() === q || s.billNumber.toLowerCase().includes(q)
    );
    if (!found) {
      showToast(`No bill found matching "${billNoInput ?? billQuery}".`, 'error');
      setMatchedSale(null);
      return;
    }
    setMatchedSale(found);
    setBillQuery(found.billNumber);
    setRefundMode(found.customerId ? 'credit_adjust' : 'cash');
    const initial: Record<string, number> = {};
    found.items.forEach((it) => {
      initial[it.productId] = 0;
    });
    setReturnQtyByProduct(initial);
  };

  const returnSummary = useMemo(() => {
    if (!liveSale) return { items: [] as ReturnItem[], subtotal: 0, vatReversed: 0, totalRefund: 0 };
    const origDiscRatio = liveSale.subtotal > 0 ? liveSale.discount / liveSale.subtotal : 0;

    const items: ReturnItem[] = [];
    let subtotal = 0;
    let taxableRet = 0;

    liveSale.items.forEach((orig) => {
      const alreadyRet = liveSale.returnedQtyMap?.[orig.productId] || 0;
      const maxRet = Math.max(0, orig.qty - alreadyRet);
      const qty = Math.min(maxRet, Math.max(0, Number(returnQtyByProduct[orig.productId]) || 0));
      if (qty > 0) {
        const netLine = round2(qty * orig.unitPrice * (1 - origDiscRatio));
        subtotal += netLine;
        if (liveSale.billType === 'vat' && orig.hasVat) {
          taxableRet += netLine;
        }
        items.push({
          productId: orig.productId,
          name: orig.name,
          returnQty: qty,
          unitPrice: orig.unitPrice,
          costAtSale: orig.costAtSale,
          hasVat: orig.hasVat,
          lineSubtotal: netLine,
        });
      }
    });

    subtotal = round2(subtotal);
    const vatReversed =
      liveSale.billType === 'vat' ? round2((taxableRet * (liveSale.vatRate || 13)) / 100) : 0;
    const totalRefund = round2(subtotal + vatReversed);
    return { items, subtotal, vatReversed, totalRefund };
  }, [liveSale, returnQtyByProduct]);

  const handleSubmitReturn = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!store || !liveSale) return;
    if (returnSummary.items.length === 0) {
      showToast('Enter return quantity for at least one item.', 'error');
      return;
    }
    setSubmitting(true);
    try {
      const cust = liveSale.customerId
        ? customers.find((c) => c.id === liveSale.customerId) ?? null
        : null;
      const created = await createSalesReturnTransaction({
        store,
        sale: liveSale,
        returnItems: returnSummary.items,
        productsById,
        customer: cust,
        bsDate,
        refundMode: cust ? refundMode : refundMode === 'credit_adjust' ? 'cash' : refundMode,
        reason: reason.trim() || 'Customer return',
        userEmail: user?.email || store.ownerEmail,
      });
      showToast(
        `Sales Return ${created.returnNumber} processed (${formatNpr(created.totalRefund)}). Stock restored.`
      );
      setReason('');
      setReturnQtyByProduct({});
      setMatchedSale(null);
      setBillQuery('');
    } catch {
      showToast('Failed to process sales return.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-5">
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
          <h1 className="text-xl font-bold text-slate-900">Sales Return (Credit Note)</h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Fetch any VAT or PAN bill by bill number to return items, restore stock &amp; adjust VAT/dues
          </p>
        </div>
      </div>

      {/* Bill Number Lookup Card */}
      <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 space-y-3">
        <label className="block text-xs font-semibold text-slate-700">
          Enter Bill Number to Fetch Bill Data
        </label>
        <div className="flex flex-col sm:flex-row gap-2">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={billQuery}
              onChange={(e) => setBillQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  handleFetchBill();
                }
              }}
              placeholder="e.g. VAT-83/84-0001 or PAN-83/84-0001"
              className="w-full min-h-[44px] rounded-xl border border-slate-300 pl-10 pr-4 font-numeric text-sm focus:border-blue-600 focus:outline-none"
            />
          </div>
          <button
            type="button"
            onClick={() => handleFetchBill()}
            className="min-h-[44px] rounded-xl bg-slate-900 px-5 text-sm font-semibold text-white hover:bg-slate-800 whitespace-nowrap"
          >
            Fetch Bill
          </button>
        </div>

        {/* Quick Select Recent Bills */}
        {sales.filter((s) => s.status !== 'full_return').length > 0 && (
          <div className="flex items-center gap-1.5 overflow-x-auto pt-1">
            <span className="text-[11px] text-slate-500 shrink-0">Recent bills:</span>
            {sales
              .filter((s) => s.status !== 'full_return')
              .slice(0, 6)
              .map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => handleFetchBill(s.billNumber)}
                  className="px-2.5 py-1 rounded-lg border border-slate-200 bg-slate-50 font-numeric text-[11px] font-medium text-slate-700 hover:bg-blue-50 hover:border-blue-300 hover:text-blue-800 whitespace-nowrap shrink-0"
                >
                  {s.billNumber}
                </button>
              ))}
          </div>
        )}
      </div>

      {/* Fetched Bill Return Editor */}
      {liveSale && (
        <form
          onSubmit={(e) => void handleSubmitReturn(e)}
          className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-6 space-y-5"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-slate-100">
            <div>
              <div className="text-sm font-bold text-slate-900">
                Bill <span className="font-numeric">{liveSale.billNumber}</span> ·{' '}
                {liveSale.billType === 'vat' ? 'VAT Bill (13%)' : 'PAN / Normal Bill'}
              </div>
              <div className="text-xs text-slate-500 mt-0.5">
                Customer: {liveSale.customerSnapshot.businessName || liveSale.customerSnapshot.name}{' '}
                · Date <span className="font-numeric">{formatBsShort(liveSale.bsDate)}</span> ·
                Total <span className="font-numeric">{formatNpr(liveSale.grandTotal)}</span>
              </div>
            </div>
            {liveSale.status === 'full_return' && (
              <span className="text-xs font-bold text-red-700">Already Fully Returned</span>
            )}
          </div>

          {/* Returnable Items Table */}
          <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden">
            {liveSale.items.map((item) => {
              const alreadyReturned = liveSale.returnedQtyMap?.[item.productId] || 0;
              const remaining = Math.max(0, item.qty - alreadyReturned);
              const val = returnQtyByProduct[item.productId] ?? 0;

              return (
                <div
                  key={item.productId}
                  className="p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div>
                    <div className="text-sm font-semibold text-slate-900">{item.name}</div>
                    <div className="text-xs text-slate-500 font-numeric mt-0.5">
                      Sold: {item.qty} · Already Returned: {alreadyReturned} · Returnable:{' '}
                      <strong>{remaining}</strong> · Rate: {formatNpr(item.unitPrice, false)}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <label className="text-xs text-slate-600">Return Qty:</label>
                    <input
                      type="number"
                      min="0"
                      max={remaining}
                      disabled={remaining === 0}
                      value={val}
                      onChange={(e) =>
                        setReturnQtyByProduct((prev) => ({
                          ...prev,
                          [item.productId]: Math.min(
                            remaining,
                            Math.max(0, Number(e.target.value) || 0)
                          ),
                        }))
                      }
                      className="w-20 min-h-[40px] rounded-lg border border-slate-300 px-2.5 font-numeric text-sm text-center disabled:bg-slate-100"
                    />
                  </div>
                </div>
              );
            })}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <NepaliDatePicker value={bsDate} onChange={setBsDate} label="Return Date" />
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Refund / Adjustment Mode
              </label>
              <select
                value={refundMode}
                onChange={(e) =>
                  setRefundMode(e.target.value as 'credit_adjust' | 'cash' | 'online')
                }
                className="w-full min-h-[42px] rounded-xl border border-slate-300 bg-white px-3 text-sm"
              >
                {liveSale.customerId && (
                  <option value="credit_adjust">Minus from Customer Due Balance</option>
                )}
                <option value="cash">Cash Refund to Customer</option>
                <option value="online">Online / Bank Refund</option>
              </select>
            </div>
          </div>

          <input
            type="text"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="Reason for return (e.g. Defective item, model exchange...)"
            className="w-full min-h-[42px] rounded-xl border border-slate-300 px-3 text-sm focus:border-blue-600 focus:outline-none"
          />

          {/* Summary & Confirm */}
          <div className="rounded-xl bg-slate-900 text-white p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="text-xs space-y-0.5 text-slate-300">
              <div>
                Return Subtotal{' '}
                <span className="font-numeric text-white">
                  {formatNpr(returnSummary.subtotal)}
                </span>
                {returnSummary.vatReversed > 0 &&
                  ` + VAT Reversed ${formatNpr(returnSummary.vatReversed)}`}
              </div>
              <div className="text-base font-bold font-numeric text-white">
                Total Credit Note / Minus: {formatNpr(returnSummary.totalRefund)}
              </div>
            </div>
            <button
              type="submit"
              disabled={submitting || returnSummary.items.length === 0}
              className="min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl bg-red-600 px-5 text-sm font-semibold text-white hover:bg-red-500 disabled:opacity-50 whitespace-nowrap"
            >
              <RotateCcw className="w-4 h-4" />
              {submitting ? 'Processing...' : 'Confirm Return & Restock'}
            </button>
          </div>
        </form>
      )}

      {/* Sales Returns History */}
      <div className="space-y-2.5">
        <h2 className="text-sm font-bold text-slate-900">
          Sales Return History ({salesReturns.length})
        </h2>
        <div className="bg-white border border-slate-200 rounded-2xl divide-y divide-slate-100 overflow-hidden">
          {salesReturns.length === 0 ? (
            <div className="p-6 text-center text-xs text-slate-500">
              No sales returns recorded yet.
            </div>
          ) : (
            salesReturns.map((ret) => (
              <div
                key={ret.id}
                className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
              >
                <div>
                  <div className="text-sm font-bold text-slate-900">
                    <span className="font-numeric">{ret.returnNumber}</span> · Against{' '}
                    <span className="font-numeric">{ret.originalBillNumber}</span>
                  </div>
                  <div className="text-xs text-slate-500 mt-0.5">
                    {ret.customerName} ·{' '}
                    <span className="font-numeric">{formatBsShort(ret.bsDate)}</span> ·{' '}
                    {ret.reason || 'Return'}
                  </div>
                  <div className="text-[11px] text-slate-600 mt-1">
                    {ret.items.map((i, idx) => (
                      <span key={idx} className="mr-3">
                        {i.name} × {i.returnQty}
                      </span>
                    ))}
                  </div>
                </div>
                <div className="text-left sm:text-right">
                  <div className="font-numeric text-sm font-bold text-red-700">
                    -{formatNpr(ret.totalRefund)}
                  </div>
                  {ret.vatReversed > 0 && (
                    <div className="font-numeric text-[11px] text-slate-500">
                      Incl. VAT -{formatNpr(ret.vatReversed, false)}
                    </div>
                  )}
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
};
