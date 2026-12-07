import React, { useMemo, useState } from 'react';
import {
  Building2,
  MessageCircle,
  Pencil,
  Plus,
  Search,
  Trash2,
  User as UserIcon,
  Wallet,
  X,
} from 'lucide-react';
import { useStore } from '../context/StoreContext';
import {
  deleteCustomer,
  recordPaymentTransaction,
  saveCustomer,
} from '../lib/storeService';
import { Customer } from '../types/store';
import { isValidTenDigitPhone, normalizePhone } from '../lib/authStore';
import { buildWhatsAppUrl, formatNpr } from '../utils/formatters';
import { formatBsShort, todayBsString } from '../utils/nepaliDate';
import { NepaliDatePicker } from './NepaliDatePicker';

interface CustomerFormState {
  id?: string;
  name: string;
  phone: string;
  address: string;
  customerType: 'individual' | 'business';
  businessName: string;
  businessAddress: string;
  businessPhone: string;
  vatPanNo: string;
  needsVatBill: boolean;
  creditLimit: string;
  openingBalance: string;
  currentDue: number;
  previousOpeningBalance?: number;
}

const EMPTY_CUSTOMER: CustomerFormState = {
  name: '',
  phone: '',
  address: '',
  customerType: 'individual',
  businessName: '',
  businessAddress: '',
  businessPhone: '',
  vatPanNo: '',
  needsVatBill: false,
  creditLimit: '50000',
  openingBalance: '0',
  currentDue: 0,
};

export const CustomersView: React.FC = () => {
  const { store, user, customers, sales, salesReturns, payments, isOwner, showToast } = useStore();

  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<'all' | 'due' | 'business' | 'individual' | 'over_limit'>('all');
  const [showModal, setShowModal] = useState(false);
  const [form, setForm] = useState<CustomerFormState>(EMPTY_CUSTOMER);
  const [saving, setSaving] = useState(false);
  const [pendingDeleteCustomer, setPendingDeleteCustomer] = useState<Customer | null>(null);

  // Ledger & Payment Drawer
  const [selectedCustomer, setSelectedCustomer] = useState<Customer | null>(null);
  const [payAmount, setPayAmount] = useState('');
  const [payMethod, setPayMethod] = useState<'cash' | 'online' | 'bank'>('cash');
  const [payRef, setPayRef] = useState('');
  const [payNote, setPayNote] = useState('');
  const [payDate, setPayDate] = useState(todayBsString());
  const [recordingPay, setRecordingPay] = useState(false);

  const liveSelectedCustomer = useMemo(
    () => (selectedCustomer ? customers.find((c) => c.id === selectedCustomer.id) ?? null : null),
    [selectedCustomer, customers]
  );

  const totalDue = useMemo(
    () => customers.reduce((sum, c) => sum + Math.max(0, c.currentDue), 0),
    [customers]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return customers.filter((c) => {
      if (filter === 'due' && c.currentDue <= 0) return false;
      if (filter === 'business' && c.customerType !== 'business') return false;
      if (filter === 'individual' && c.customerType !== 'individual') return false;
      if (filter === 'over_limit' && !(c.creditLimit > 0 && c.currentDue > c.creditLimit)) return false;
      if (!q) return true;
      return (
        c.name.toLowerCase().includes(q) ||
        c.phone.toLowerCase().includes(q) ||
        c.businessName.toLowerCase().includes(q) ||
        c.vatPanNo.toLowerCase().includes(q) ||
        c.address.toLowerCase().includes(q)
      );
    });
  }, [customers, search, filter]);

  const openAdd = () => {
    setForm(EMPTY_CUSTOMER);
    setShowModal(true);
  };

  const openEdit = (c: Customer) => {
    setForm({
      id: c.id,
      name: c.name,
      phone: c.phone,
      address: c.address,
      customerType: c.customerType,
      businessName: c.businessName,
      businessAddress: c.businessAddress,
      businessPhone: c.businessPhone,
      vatPanNo: c.vatPanNo,
      needsVatBill: c.needsVatBill,
      creditLimit: String(c.creditLimit),
      openingBalance: String(c.openingBalance),
      currentDue: c.currentDue,
      previousOpeningBalance: c.openingBalance,
    });
    setShowModal(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!store) return;
    if (!form.name.trim()) {
      showToast('Customer name is required.', 'error');
      return;
    }
    const cleanPhone = normalizePhone(form.phone);
    if (cleanPhone && !isValidTenDigitPhone(cleanPhone)) {
      showToast('Mobile number must be exactly 10 digits.', 'error');
      return;
    }
    setSaving(true);
    try {
      await saveCustomer(
        store.id,
        {
          name: form.name.trim(),
          phone: cleanPhone,
          address: form.address.trim(),
          customerType: form.customerType,
          businessName: form.customerType === 'business' ? form.businessName.trim() : '',
          businessAddress: form.customerType === 'business' ? form.businessAddress.trim() : '',
          businessPhone: form.customerType === 'business' ? form.businessPhone.trim() : '',
          vatPanNo: form.vatPanNo.trim(),
          needsVatBill: form.needsVatBill,
          creditLimit: Math.max(0, Number(form.creditLimit) || 0),
          openingBalance: Number(form.openingBalance) || 0,
          currentDue: form.currentDue,
        },
        form.id,
        form.previousOpeningBalance
      );
      showToast(form.id ? 'Customer updated.' : 'Customer added.');
      setShowModal(false);
    } catch {
      showToast('Failed to save customer.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!store || !isOwner || !pendingDeleteCustomer) return;
    try {
      await deleteCustomer(store.id, pendingDeleteCustomer.id);
      if (selectedCustomer?.id === pendingDeleteCustomer.id) setSelectedCustomer(null);
      showToast(`Deleted "${pendingDeleteCustomer.businessName || pendingDeleteCustomer.name}".`);
      setPendingDeleteCustomer(null);
    } catch {
      showToast('Could not delete customer.', 'error');
    }
  };

  const handleRecordPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!store || !liveSelectedCustomer) return;
    const amt = Number(payAmount) || 0;
    if (amt <= 0) {
      showToast('Enter a payment amount greater than 0.', 'error');
      return;
    }
    setRecordingPay(true);
    try {
      await recordPaymentTransaction({
        storeId: store.id,
        partyType: 'customer',
        partyId: liveSelectedCustomer.id,
        partyName: liveSelectedCustomer.businessName || liveSelectedCustomer.name,
        currentBalance: liveSelectedCustomer.currentDue,
        amount: amt,
        method: payMethod,
        reference: payRef,
        note: payNote,
        bsDate: payDate,
        userEmail: user?.email || store.ownerEmail,
      });
      setPayAmount('');
      setPayRef('');
      setPayNote('');
      showToast(`Recorded payment of ${formatNpr(amt)}.`);
    } catch {
      showToast('Failed to record payment.', 'error');
    } finally {
      setRecordingPay(false);
    }
  };

  const customerLedger = useMemo(() => {
    if (!liveSelectedCustomer) return [];
    const cid = liveSelectedCustomer.id;
    const entries: Array<{
      id: string;
      bsDate: string;
      title: string;
      meta: string;
      amount: number;
      kind: 'debit' | 'credit';
    }> = [];

    if (liveSelectedCustomer.openingBalance !== 0) {
      entries.push({
        id: 'opening',
        bsDate: '0000-00-00',
        title: 'Opening Balance',
        meta: 'Initial account balance',
        amount: liveSelectedCustomer.openingBalance,
        kind: liveSelectedCustomer.openingBalance > 0 ? 'debit' : 'credit',
      });
    }

    sales
      .filter((s) => s.customerId === cid)
      .forEach((s) => {
        entries.push({
          id: `sale-${s.id}`,
          bsDate: s.bsDate,
          title: `${s.billType === 'vat' ? 'VAT Bill' : 'PAN Bill'} ${s.billNumber}`,
          meta: `Total ${formatNpr(s.grandTotal, false)} · Paid ${formatNpr(s.paidAmount, false)}`,
          amount: s.creditDue,
          kind: 'debit',
        });
      });

    salesReturns
      .filter((r) => r.customerId === cid && r.refundMode === 'credit_adjust')
      .forEach((r) => {
        entries.push({
          id: `ret-${r.id}`,
          bsDate: r.bsDate,
          title: `Sales Return ${r.returnNumber}`,
          meta: `Against ${r.originalBillNumber}`,
          amount: r.totalRefund,
          kind: 'credit',
        });
      });

    payments
      .filter((p) => p.partyType === 'customer' && p.partyId === cid)
      .forEach((p) => {
        entries.push({
          id: `pay-${p.id}`,
          bsDate: p.bsDate,
          title: `Payment Received (${p.method.toUpperCase()})`,
          meta: [p.reference, p.note].filter(Boolean).join(' · ') || 'Due settlement',
          amount: p.amount,
          kind: 'credit',
        });
      });

    return entries.sort((a, b) => b.bsDate.localeCompare(a.bsDate));
  }, [liveSelectedCustomer, sales, salesReturns, payments]);

  const sendWhatsAppReminder = (c: Customer) => {
    const msg = [
      `Namaste ${c.businessName || c.name},`,
      `This is a polite payment reminder from ${store?.companyName || 'our store'}.`,
      `Current Outstanding Due: ${formatNpr(c.currentDue)}`,
      c.creditLimit > 0 ? `Credit Limit: ${formatNpr(c.creditLimit)}` : '',
      `Date (BS): ${todayBsString()}`,
      store?.phone ? `Contact: ${store.phone}` : '',
      `Thank you!`,
    ]
      .filter(Boolean)
      .join('\n');
    const url = buildWhatsAppUrl(c.phone || c.businessPhone, msg);
    const a = document.createElement('a');
    a.href = url;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    a.click();
  };

  return (
    <div className="space-y-4 pb-20">
      {/* Search + Filters */}
      <div className="space-y-3">
        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search name, business name, phone, or VAT/PAN no..."
            className="w-full min-h-[44px] rounded-xl border border-slate-200 bg-white pl-10 pr-4 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none"
          />
        </div>

        <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
          {(
            [
              ['all', 'All'],
              ['due', 'With Due'],
              ['business', 'Business (VAT/PAN)'],
              ['individual', 'Individual'],
              ['over_limit', 'Over Limit'],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setFilter(key)}
              className={`min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                filter === key
                  ? 'bg-slate-900 text-white'
                  : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-100'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* Customer List */}
      {filtered.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center space-y-3">
          <UserIcon className="w-9 h-9 text-slate-400 mx-auto" />
          <p className="text-sm text-slate-500">
            {customers.length === 0
              ? 'No customers added yet. Add individual or business accounts with credit limits and opening balances.'
              : 'No customers match your filter.'}
          </p>
        </div>
      ) : (
        <div className="bg-white border border-slate-200 rounded-2xl divide-y divide-slate-100 overflow-hidden">
          {filtered.map((c) => {
            const overLimit = c.creditLimit > 0 && c.currentDue > c.creditLimit;
            return (
              <div
                key={c.id}
                onClick={() => setSelectedCustomer(c)}
                className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-slate-50 cursor-pointer transition-colors"
              >
                <div className="flex items-start gap-3 min-w-0">
                  <div className="w-10 h-10 rounded-xl bg-slate-100 border border-slate-200 flex items-center justify-center shrink-0 text-slate-600">
                    {c.customerType === 'business' ? (
                      <Building2 className="w-5 h-5" />
                    ) : (
                      <UserIcon className="w-5 h-5" />
                    )}
                  </div>
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-slate-900 truncate">
                      {c.customerType === 'business' && c.businessName
                        ? c.businessName
                        : c.name}
                    </div>
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500 mt-0.5">
                      {c.customerType === 'business' && c.businessName && (
                        <>
                          <span>{c.name}</span>
                          <span aria-hidden="true">·</span>
                        </>
                      )}
                      {c.phone && <span className="font-numeric">{c.phone}</span>}
                      {c.vatPanNo && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-numeric">VAT/PAN {c.vatPanNo}</span>
                        </>
                      )}
                      <span aria-hidden="true">·</span>
                      <span className={c.needsVatBill ? 'text-blue-700 font-medium' : ''}>
                        {c.needsVatBill ? 'VAT Bill' : 'Normal / PAN'}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="flex items-center justify-between sm:justify-end gap-4">
                  <div className="text-left sm:text-right">
                    <div className="text-[11px] text-slate-500">
                      Due · Limit {formatNpr(c.creditLimit, false)}
                    </div>
                    <div
                      className={`font-numeric text-sm font-bold ${
                        overLimit
                          ? 'text-red-700'
                          : c.currentDue > 0
                          ? 'text-amber-700'
                          : 'text-emerald-700'
                      }`}
                    >
                      {formatNpr(c.currentDue)}
                      {overLimit ? ' (Over Limit)' : ''}
                    </div>
                  </div>

                  <div
                    className="flex items-center gap-1"
                    onClick={(e) => e.stopPropagation()}
                  >
                    {c.currentDue > 0 && (c.phone || c.businessPhone) && (
                      <button
                        type="button"
                        onClick={() => sendWhatsAppReminder(c)}
                        title="Send WhatsApp Due Reminder"
                        className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg border border-slate-200 text-emerald-700 hover:bg-emerald-50"
                      >
                        <MessageCircle className="w-4 h-4" />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => openEdit(c)}
                      title="Edit Customer"
                      className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-100"
                    >
                      <Pencil className="w-4 h-4" />
                    </button>
                    {isOwner && (
                      <button
                        type="button"
                        onClick={() => setPendingDeleteCustomer(c)}
                        title="Delete Customer"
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

      {/* Floating Add Customer Button */}
      <button
        type="button"
        onClick={openAdd}
        aria-label="Add Customer"
        className="fixed right-4 bottom-20 lg:bottom-8 lg:right-8 z-30 h-14 w-14 sm:w-auto sm:px-5 rounded-full bg-blue-700 hover:bg-blue-800 text-white shadow-lg shadow-blue-900/25 flex items-center justify-center gap-2 active:scale-95 transition-transform"
      >
        <Plus className="w-6 h-6 stroke-[2.5]" />
        <span className="hidden sm:inline text-sm font-semibold whitespace-nowrap">
          Add Customer
        </span>
      </button>

      {/* Add / Edit Customer Sheet (100% height on mobile) */}
      {showModal && (
        <div className="fixed inset-0 z-[60] flex items-stretch sm:items-center justify-center bg-slate-900/50 sm:p-4">
          <div className="w-full h-[100dvh] sm:h-auto sm:max-w-lg sm:max-h-[92vh] rounded-none sm:rounded-2xl bg-white sm:border sm:border-slate-200 flex flex-col overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between shrink-0">
              <h2 className="text-lg font-bold text-slate-900">
                {form.id ? 'Edit Customer' : 'Add Customer'}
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
              {/* Individual vs Business Switch */}
              <div className="grid grid-cols-2 gap-1.5 p-1 bg-slate-100 rounded-xl">
                <button
                  type="button"
                  onClick={() => setForm((p) => ({ ...p, customerType: 'individual' }))}
                  className={`min-h-[40px] rounded-lg text-xs font-semibold transition-colors ${
                    form.customerType === 'individual'
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Individual
                </button>
                <button
                  type="button"
                  onClick={() => setForm((p) => ({ ...p, customerType: 'business' }))}
                  className={`min-h-[40px] rounded-lg text-xs font-semibold transition-colors ${
                    form.customerType === 'business'
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Business / Company
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Contact Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={form.name}
                    onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))}
                    placeholder="Full name"
                    className="w-full min-h-[44px] rounded-xl border border-slate-300 px-3 text-sm focus:border-blue-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Mobile Number (10 digits)
                  </label>
                  <input
                    type="tel"
                    inputMode="numeric"
                    pattern="\d{10}"
                    maxLength={10}
                    value={form.phone}
                    onChange={(e) =>
                      setForm((p) => ({
                        ...p,
                        phone: normalizePhone(e.target.value).slice(0, 10),
                      }))
                    }
                    placeholder="98XXXXXXXX"
                    className="w-full min-h-[44px] rounded-xl border border-slate-300 px-3 font-numeric text-sm focus:border-blue-600 focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Address</label>
                <input
                  type="text"
                  value={form.address}
                  onChange={(e) => setForm((p) => ({ ...p, address: e.target.value }))}
                  placeholder="City, Ward / Street"
                  className="w-full min-h-[44px] rounded-xl border border-slate-300 px-3 text-sm focus:border-blue-600 focus:outline-none"
                />
              </div>

              {/* Business-specific fields */}
              {form.customerType === 'business' && (
                <div className="space-y-3 pt-2 border-t border-slate-100">
                  <div className="text-xs font-semibold text-slate-700">Business Details</div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Business / Firm Name *
                    </label>
                    <input
                      type="text"
                      required={form.customerType === 'business'}
                      value={form.businessName}
                      onChange={(e) => setForm((p) => ({ ...p, businessName: e.target.value }))}
                      placeholder="e.g. Himalayan Tech Pvt. Ltd."
                      className="w-full min-h-[44px] rounded-xl border border-slate-300 px-3 text-sm focus:border-blue-600 focus:outline-none"
                    />
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        Business Address
                      </label>
                      <input
                        type="text"
                        value={form.businessAddress}
                        onChange={(e) =>
                          setForm((p) => ({ ...p, businessAddress: e.target.value }))
                        }
                        placeholder="Office / shop address"
                        className="w-full min-h-[44px] rounded-xl border border-slate-300 px-3 text-sm focus:border-blue-600 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        Business Phone
                      </label>
                      <input
                        type="tel"
                        value={form.businessPhone}
                        onChange={(e) => setForm((p) => ({ ...p, businessPhone: e.target.value }))}
                        placeholder="01-XXXXXXX"
                        className="w-full min-h-[44px] rounded-xl border border-slate-300 px-3 font-numeric text-sm focus:border-blue-600 focus:outline-none"
                      />
                    </div>
                  </div>
                </div>
              )}

              {/* VAT / PAN & Need VAT Bill */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    VAT / PAN Number
                  </label>
                  <input
                    type="text"
                    value={form.vatPanNo}
                    onChange={(e) => setForm((p) => ({ ...p, vatPanNo: e.target.value }))}
                    placeholder="9-digit PAN/VAT No."
                    className="w-full min-h-[44px] rounded-xl border border-slate-300 px-3 font-numeric text-sm focus:border-blue-600 focus:outline-none"
                  />
                </div>
                <label className="flex items-center gap-3 rounded-xl border border-slate-200 px-3.5 py-2.5 cursor-pointer hover:bg-slate-50 self-end min-h-[44px]">
                  <input
                    type="checkbox"
                    checked={form.needsVatBill}
                    onChange={(e) => setForm((p) => ({ ...p, needsVatBill: e.target.checked }))}
                    className="w-4 h-4 rounded accent-blue-700"
                  />
                  <div>
                    <div className="text-xs font-semibold text-slate-900">Needs VAT Bill</div>
                    <div className="text-[11px] text-slate-500">Auto-selects VAT in POS</div>
                  </div>
                </label>
              </div>

              {/* Credit Limit & Opening Balance */}
              <div className="grid grid-cols-2 gap-3 pt-1">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Credit Limit (Rs.)
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="1"
                    value={form.creditLimit}
                    onChange={(e) => setForm((p) => ({ ...p, creditLimit: e.target.value }))}
                    className="w-full min-h-[44px] rounded-xl border border-slate-300 px-3 font-numeric text-sm focus:border-blue-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Opening Balance (Rs.)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    value={form.openingBalance}
                    onChange={(e) => setForm((p) => ({ ...p, openingBalance: e.target.value }))}
                    className="w-full min-h-[44px] rounded-xl border border-slate-300 px-3 font-numeric text-sm focus:border-blue-600 focus:outline-none"
                  />
                </div>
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
                  {saving ? 'Saving...' : form.id ? 'Save Changes' : 'Add Customer'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Customer Ledger & Collect Payment Sheet (100% height on mobile) */}
      {liveSelectedCustomer && (
        <div className="fixed inset-0 z-[60] flex items-stretch sm:items-center justify-center bg-slate-900/50 sm:p-4">
          <div className="w-full h-[100dvh] sm:h-auto sm:max-w-2xl sm:max-h-[92vh] rounded-none sm:rounded-2xl bg-white sm:border sm:border-slate-200 flex flex-col overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 flex items-start justify-between gap-3 shrink-0">
              <div>
                <h2 className="text-lg font-bold text-slate-900">
                  {liveSelectedCustomer.businessName || liveSelectedCustomer.name}
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  {liveSelectedCustomer.customerType === 'business'
                    ? `${liveSelectedCustomer.name} · `
                    : ''}
                  {liveSelectedCustomer.phone || 'No phone'}
                  {liveSelectedCustomer.vatPanNo ? ` · VAT/PAN ${liveSelectedCustomer.vatPanNo}` : ''}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedCustomer(null)}
                className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-5 space-y-5 pb-safe">

            {/* Balance Summary */}
            <div className="grid grid-cols-3 gap-3 rounded-xl bg-slate-50 border border-slate-200 p-4">
              <div>
                <div className="text-[11px] text-slate-500">Opening Balance</div>
                <div className="font-numeric text-sm font-semibold text-slate-800 mt-0.5">
                  {formatNpr(liveSelectedCustomer.openingBalance, false)}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-slate-500">Credit Limit</div>
                <div className="font-numeric text-sm font-semibold text-slate-800 mt-0.5">
                  {formatNpr(liveSelectedCustomer.creditLimit, false)}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-slate-500">Current Due</div>
                <div
                  className={`font-numeric text-base font-bold mt-0.5 ${
                    liveSelectedCustomer.currentDue > 0 ? 'text-red-700' : 'text-emerald-700'
                  }`}
                >
                  {formatNpr(liveSelectedCustomer.currentDue)}
                </div>
              </div>
            </div>

            {/* Record Payment Form */}
            <form
              onSubmit={(e) => void handleRecordPayment(e)}
              className="space-y-3 rounded-xl border border-slate-200 p-4"
            >
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                  <Wallet className="w-4 h-4 text-blue-700" />
                  Receive Due Payment
                </h3>
                {liveSelectedCustomer.currentDue > 0 && (
                  <button
                    type="button"
                    onClick={() => setPayAmount(String(liveSelectedCustomer.currentDue))}
                    className="text-xs font-semibold text-blue-700 hover:underline"
                  >
                    Fill Full Due
                  </button>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    Amount Received (Rs.) *
                  </label>
                  <input
                    type="number"
                    min="1"
                    step="0.01"
                    required
                    value={payAmount}
                    onChange={(e) => setPayAmount(e.target.value)}
                    placeholder="0.00"
                    className="w-full min-h-[42px] rounded-lg border border-slate-300 px-3 font-numeric text-sm focus:border-blue-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">Method</label>
                  <select
                    value={payMethod}
                    onChange={(e) => setPayMethod(e.target.value as 'cash' | 'online' | 'bank')}
                    className="w-full min-h-[42px] rounded-lg border border-slate-300 bg-white px-3 text-sm focus:border-blue-600 focus:outline-none"
                  >
                    <option value="cash">Cash</option>
                    <option value="online">Online (eSewa / Khalti / Fonepay)</option>
                    <option value="bank">Bank Transfer / Cheque</option>
                  </select>
                </div>
              </div>

              <NepaliDatePicker value={payDate} onChange={setPayDate} label="Payment Date" />

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input
                  type="text"
                  value={payRef}
                  onChange={(e) => setPayRef(e.target.value)}
                  placeholder="Ref / Txn ID (optional)"
                  className="w-full min-h-[40px] rounded-lg border border-slate-300 px-3 text-sm focus:border-blue-600 focus:outline-none"
                />
                <input
                  type="text"
                  value={payNote}
                  onChange={(e) => setPayNote(e.target.value)}
                  placeholder="Note (optional)"
                  className="w-full min-h-[40px] rounded-lg border border-slate-300 px-3 text-sm focus:border-blue-600 focus:outline-none"
                />
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="submit"
                  disabled={recordingPay}
                  className="flex-1 min-h-[42px] rounded-xl bg-blue-700 text-sm font-semibold text-white hover:bg-blue-800 disabled:opacity-50"
                >
                  {recordingPay ? 'Saving...' : 'Save Payment'}
                </button>
                {liveSelectedCustomer.currentDue > 0 &&
                  (liveSelectedCustomer.phone || liveSelectedCustomer.businessPhone) && (
                    <button
                      type="button"
                      onClick={() => sendWhatsAppReminder(liveSelectedCustomer)}
                      className="min-h-[42px] inline-flex items-center gap-1.5 rounded-xl border border-emerald-300 bg-emerald-50 px-3.5 text-xs font-semibold text-emerald-800 hover:bg-emerald-100 whitespace-nowrap"
                    >
                      <MessageCircle className="w-4 h-4" />
                      WhatsApp Due
                    </button>
                  )}
              </div>
            </form>

            {/* Ledger Timeline */}
            <div className="space-y-2">
              <h3 className="text-xs font-semibold text-slate-600">
                Transaction History ({customerLedger.length})
              </h3>
              {customerLedger.length === 0 ? (
                <p className="text-xs text-slate-500 py-4 text-center">No ledger activity yet.</p>
              ) : (
                <div className="border border-slate-200 rounded-xl divide-y divide-slate-100 overflow-hidden">
                  {customerLedger.map((entry) => (
                    <div
                      key={entry.id}
                      className="px-3.5 py-3 flex items-center justify-between gap-3 text-xs"
                    >
                      <div className="min-w-0">
                        <div className="font-semibold text-slate-900">{entry.title}</div>
                        <div className="text-slate-500 mt-0.5">
                          {entry.bsDate === '0000-00-00' ? 'Opening' : formatBsShort(entry.bsDate)}{' '}
                          · {entry.meta}
                        </div>
                      </div>
                      <div
                        className={`font-numeric font-bold whitespace-nowrap ${
                          entry.kind === 'debit' ? 'text-red-700' : 'text-emerald-700'
                        }`}
                      >
                        {entry.kind === 'debit' ? '+' : '-'}
                        {formatNpr(Math.abs(entry.amount), false)}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
            </div>
          </div>
        </div>
      )}
      {/* Delete Customer Confirmation Modal */}
      {pendingDeleteCustomer && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-sm rounded-2xl bg-white border border-slate-200 p-6 space-y-4">
            <h3 className="text-base font-bold text-slate-900">Delete Customer?</h3>
            <p className="text-xs text-slate-600 leading-relaxed">
              Remove{' '}
              <strong>{pendingDeleteCustomer.businessName || pendingDeleteCustomer.name}</strong>{' '}
              from your customer list? Past bills remain archived.
            </p>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setPendingDeleteCustomer(null)}
                className="flex-1 min-h-[42px] rounded-xl border border-slate-300 text-xs font-semibold text-slate-700"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void handleConfirmDelete()}
                className="flex-1 min-h-[42px] rounded-xl bg-red-600 text-xs font-semibold text-white hover:bg-red-700"
              >
                Delete Customer
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
