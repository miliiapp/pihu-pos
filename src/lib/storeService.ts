import {
  collection,
  deleteDoc,
  doc,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebase';
import {
  getLocalStoreState,
  isLocalStoreId,
  makeLocalId,
  mutateLocalStore,
  PRODUCT_IMAGES,
} from './localStore';
import {
  Customer,
  PaymentRecord,
  Product,
  Purchase,
  PurchaseItem,
  ReturnItem,
  Sale,
  SaleItem,
  SalePayments,
  SalesReturn,
  SerialUnit,
  StoreProfile,
  Supplier,
} from '../types/store';
import { round2 } from '../utils/formatters';
import { getFiscalYearFromBsString, parseBsString, todayBsString } from '../utils/nepaliDate';

const clampStr = (val: string | undefined, max: number) => (val ?? '').trim().slice(0, max);

// --- Store Workspace ---

export async function createStoreWorkspace(input: {
  companyName: string;
  address: string;
  phone: string;
  vatPanNo: string;
  currentFiscalYear: string;
  vatRate: number;
  ownerUid: string;
  ownerEmail: string;
  staffEmails?: string[];
}): Promise<string> {
  const storeRef = doc(collection(db, 'stores'));
  const path = `stores/${storeRef.id}`;
  const cleanStaff = (input.staffEmails ?? [])
    .map((e) => e.trim().toLowerCase())
    .filter((e) => e.length > 3 && e !== input.ownerEmail.toLowerCase())
    .slice(0, 5);

  try {
    await setDoc(storeRef, {
      companyName: clampStr(input.companyName, 120) || 'PIHU Electronics & Mobiles',
      address: clampStr(input.address, 240),
      phone: clampStr(input.phone, 32),
      vatPanNo: clampStr(input.vatPanNo, 32),
      currentFiscalYear: clampStr(input.currentFiscalYear, 10),
      vatRate: Number.isFinite(input.vatRate) ? Math.min(50, Math.max(0, input.vatRate)) : 13,
      vatBillSeq: 0,
      panBillSeq: 0,
      returnSeq: 0,
      ownerUid: input.ownerUid,
      ownerEmail: input.ownerEmail.trim().toLowerCase().slice(0, 160),
      staffEmails: cleanStaff,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return storeRef.id;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function syncLocalWorkspaceToCloud(input: {
  ownerUid: string;
  ownerEmail: string;
}): Promise<string> {
  const local = getLocalStoreState();
  const storeId = await createStoreWorkspace({
    companyName: local.store.companyName,
    address: local.store.address,
    phone: local.store.phone,
    vatPanNo: local.store.vatPanNo,
    currentFiscalYear: local.store.currentFiscalYear,
    vatRate: local.store.vatRate,
    ownerUid: input.ownerUid,
    ownerEmail: input.ownerEmail,
    staffEmails: local.store.staffEmails,
  });

  const snapshot = buildBackupSnapshot({
    store: local.store,
    products: local.products,
    customers: local.customers,
    suppliers: local.suppliers,
    sales: local.sales,
    salesReturns: local.salesReturns,
    purchases: local.purchases,
    payments: local.payments,
  });

  await restoreStoreSnapshot(storeId, snapshot);
  return storeId;
}

export async function updateStoreProfile(
  storeId: string,
  updates: {
    companyName: string;
    address: string;
    phone: string;
    vatPanNo: string;
    currentFiscalYear: string;
    vatRate: number;
    staffEmails: string[];
  },
  ownerEmail: string
): Promise<void> {
  const cleanStaff = updates.staffEmails
    .map((e) => e.trim().toLowerCase())
    .filter((e) => e.length > 3 && e !== ownerEmail.toLowerCase())
    .slice(0, 5);

  const sanitized = {
    companyName: clampStr(updates.companyName, 120) || 'PIHU Electronics & Mobiles',
    address: clampStr(updates.address, 240),
    phone: clampStr(updates.phone, 32),
    vatPanNo: clampStr(updates.vatPanNo, 32),
    currentFiscalYear: clampStr(updates.currentFiscalYear, 10),
    vatRate: Number.isFinite(updates.vatRate) ? Math.min(50, Math.max(0, updates.vatRate)) : 13,
    staffEmails: cleanStaff,
  };

  if (isLocalStoreId(storeId)) {
    mutateLocalStore((prev) => ({
      ...prev,
      store: { ...prev.store, ...sanitized },
    }));
    return;
  }

  const path = `stores/${storeId}`;
  try {
    await updateDoc(doc(db, 'stores', storeId), {
      ...sanitized,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

// --- Products & Serial Units ---

export async function saveProduct(
  storeId: string,
  input: Omit<Product, 'id' | 'createdAt' | 'updatedAt'>,
  existingId?: string
): Promise<string> {
  const payload = {
    name: clampStr(input.name, 160),
    sku: clampStr(input.sku, 64),
    category: clampStr(input.category, 64) || 'Accessories',
    imageUrl: (input.imageUrl ?? '').slice(0, 60000),
    purchasePrice: Math.max(0, round2(Number(input.purchasePrice) || 0)),
    avgPurchasePrice: Math.max(
      0,
      round2(Number(input.avgPurchasePrice || input.purchasePrice) || 0)
    ),
    sellingPrice: Math.max(0, round2(Number(input.sellingPrice) || 0)),
    stockQty: Number(input.stockQty) || 0,
    lowStockThreshold: Math.max(0, Number(input.lowStockThreshold) || 0),
    hasVat: Boolean(input.hasVat),
    trackSerial: Boolean(input.trackSerial),
  };

  if (isLocalStoreId(storeId)) {
    const id = existingId || makeLocalId('prod');
    mutateLocalStore((prev) => {
      const exists = prev.products.some((p) => p.id === id);
      const nextProducts = exists
        ? prev.products.map((p) => (p.id === id ? { ...p, ...payload } : p))
        : [{ id, ...payload }, ...prev.products];
      return {
        ...prev,
        products: nextProducts.sort((a, b) => a.name.localeCompare(b.name)),
      };
    });
    return id;
  }

  const colRef = collection(db, 'stores', storeId, 'products');
  const docRef = existingId ? doc(colRef, existingId) : doc(colRef);
  const path = `stores/${storeId}/products/${docRef.id}`;

  try {
    if (existingId) {
      await updateDoc(docRef, { ...payload, updatedAt: serverTimestamp() });
    } else {
      await setDoc(docRef, {
        ...payload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    return docRef.id;
  } catch (err) {
    handleFirestoreError(err, existingId ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function deleteProduct(storeId: string, productId: string): Promise<void> {
  if (isLocalStoreId(storeId)) {
    mutateLocalStore((prev) => ({
      ...prev,
      products: prev.products.filter((p) => p.id !== productId),
      serialUnits: prev.serialUnits.filter((u) => u.productId !== productId),
    }));
    return;
  }

  const path = `stores/${storeId}/products/${productId}`;
  try {
    await deleteDoc(doc(db, 'stores', storeId, 'products', productId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function addSerialUnits(
  storeId: string,
  productId: string,
  productName: string,
  serialNumbers: string[]
): Promise<void> {
  const clean = serialNumbers.map((s) => s.trim().slice(0, 80)).filter(Boolean);
  if (clean.length === 0) return;

  if (isLocalStoreId(storeId)) {
    mutateLocalStore((prev) => ({
      ...prev,
      serialUnits: [
        ...clean.map((sn) => ({
          id: makeLocalId('sn'),
          productId,
          productName: clampStr(productName, 160),
          serialNumber: sn,
          status: 'in_stock' as const,
        })),
        ...prev.serialUnits,
      ],
    }));
    return;
  }

  const path = `stores/${storeId}/serialUnits`;
  try {
    const batch = writeBatch(db);
    clean.forEach((sn) => {
      const ref = doc(collection(db, 'stores', storeId, 'serialUnits'));
      batch.set(ref, {
        productId,
        productName: clampStr(productName, 160),
        serialNumber: sn,
        status: 'in_stock',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    });
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

// --- Customers ---

export async function saveCustomer(
  storeId: string,
  input: Omit<Customer, 'id' | 'createdAt' | 'updatedAt'>,
  existingId?: string,
  previousOpeningBalance?: number
): Promise<string> {
  const openingBal = round2(Number(input.openingBalance) || 0);
  const adjustedDue = existingId
    ? round2((Number(input.currentDue) || 0) + (openingBal - (previousOpeningBalance ?? openingBal)))
    : openingBal;

  const payload = {
    name: clampStr(input.name, 120),
    phone: clampStr(input.phone, 32),
    address: clampStr(input.address, 240),
    customerType: (input.customerType === 'business' ? 'business' : 'individual') as
      | 'individual'
      | 'business',
    businessName: clampStr(input.businessName, 160),
    businessAddress: clampStr(input.businessAddress, 240),
    businessPhone: clampStr(input.businessPhone, 32),
    vatPanNo: clampStr(input.vatPanNo, 32),
    needsVatBill: Boolean(input.needsVatBill),
    creditLimit: Math.max(0, round2(Number(input.creditLimit) || 0)),
    openingBalance: openingBal,
    currentDue: adjustedDue,
  };

  if (isLocalStoreId(storeId)) {
    const id = existingId || makeLocalId('cust');
    mutateLocalStore((prev) => {
      const exists = prev.customers.some((c) => c.id === id);
      const next = exists
        ? prev.customers.map((c) => (c.id === id ? { ...c, ...payload } : c))
        : [{ id, ...payload }, ...prev.customers];
      return {
        ...prev,
        customers: next.sort((a, b) => a.name.localeCompare(b.name)),
      };
    });
    return id;
  }

  const colRef = collection(db, 'stores', storeId, 'customers');
  const docRef = existingId ? doc(colRef, existingId) : doc(colRef);
  const path = `stores/${storeId}/customers/${docRef.id}`;

  try {
    if (existingId) {
      await updateDoc(docRef, { ...payload, updatedAt: serverTimestamp() });
    } else {
      await setDoc(docRef, {
        ...payload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    return docRef.id;
  } catch (err) {
    handleFirestoreError(err, existingId ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function deleteCustomer(storeId: string, customerId: string): Promise<void> {
  if (isLocalStoreId(storeId)) {
    mutateLocalStore((prev) => ({
      ...prev,
      customers: prev.customers.filter((c) => c.id !== customerId),
    }));
    return;
  }

  const path = `stores/${storeId}/customers/${customerId}`;
  try {
    await deleteDoc(doc(db, 'stores', storeId, 'customers', customerId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

// --- POS Sale Transaction (Nepal VAT & PAN Bill) ---

export async function createSaleTransaction(params: {
  store: StoreProfile;
  billType: 'vat' | 'pan';
  bsDate: string;
  customer: Customer | null;
  walkInSnapshot: {
    name: string;
    phone: string;
    address: string;
    vatPanNo: string;
  };
  items: SaleItem[];
  productsById: Record<string, Product>;
  serialUnitsBySerial: Record<string, SerialUnit>;
  discount: number;
  payments: SalePayments;
  notes: string;
  userEmail: string;
}): Promise<Sale> {
  const {
    store,
    billType,
    bsDate,
    customer,
    walkInSnapshot,
    items,
    productsById,
    serialUnitsBySerial,
    discount,
    payments,
    notes,
    userEmail,
  } = params;

  const parsedBs = parseBsString(bsDate);
  const fiscalYear = getFiscalYearFromBsString(bsDate);
  const fyShort = fiscalYear.slice(2);
  const nextSeq = (billType === 'vat' ? store.vatBillSeq : store.panBillSeq) + 1;
  const billNumber = `${billType === 'vat' ? 'VAT' : 'PAN'}-${fyShort}-${String(nextSeq).padStart(4, '0')}`;

  const subtotal = round2(items.reduce((sum, item) => sum + item.qty * item.unitPrice, 0));
  const safeDiscount = Math.min(subtotal, Math.max(0, round2(discount)));

  let rawVatSubtotal = 0;
  let rawNonVatSubtotal = 0;
  items.forEach((item) => {
    const line = item.qty * item.unitPrice;
    if (billType === 'vat' && item.hasVat) {
      rawVatSubtotal += line;
    } else {
      rawNonVatSubtotal += line;
    }
  });

  const discountRatio = subtotal > 0 ? safeDiscount / subtotal : 0;
  const taxableAmount = billType === 'vat' ? round2(rawVatSubtotal * (1 - discountRatio)) : 0;
  const nonTaxableAmount =
    billType === 'vat'
      ? round2(rawNonVatSubtotal * (1 - discountRatio))
      : round2(subtotal - safeDiscount);
  const vatRate = billType === 'vat' ? store.vatRate || 13 : 0;
  const vatAmount = billType === 'vat' ? round2((taxableAmount * vatRate) / 100) : 0;
  const grandTotal = round2(taxableAmount + nonTaxableAmount + vatAmount);

  const totalCost = round2(items.reduce((sum, item) => sum + item.qty * item.costAtSale, 0));
  const netRevenueBeforeVat = round2(taxableAmount + nonTaxableAmount);
  const grossProfit = round2(netRevenueBeforeVat - totalCost);

  const cashAmt = Math.max(0, round2(payments.cash));
  const onlineAmt = Math.max(0, round2(payments.online));
  const creditAmt = Math.max(0, round2(payments.credit));
  const paidAmount = round2(cashAmt + onlineAmt);
  const creditDue = creditAmt;

  const activeMethods = [cashAmt > 0, onlineAmt > 0, creditAmt > 0].filter(Boolean).length;
  let paymentMode: 'cash' | 'online' | 'credit' | 'multiple' = 'cash';
  if (activeMethods > 1) paymentMode = 'multiple';
  else if (creditAmt > 0) paymentMode = 'credit';
  else if (onlineAmt > 0) paymentMode = 'online';
  else paymentMode = 'cash';

  const customerSnapshot = customer
    ? {
        name: customer.name,
        phone: customer.phone,
        address: customer.address,
        customerType: customer.customerType,
        businessName: customer.businessName,
        businessAddress: customer.businessAddress,
        businessPhone: customer.businessPhone,
        vatPanNo: customer.vatPanNo,
      }
    : {
        name: clampStr(walkInSnapshot.name, 120) || 'Walk-in Customer',
        phone: clampStr(walkInSnapshot.phone, 32),
        address: clampStr(walkInSnapshot.address, 240),
        customerType: 'individual' as const,
        businessName: '',
        businessAddress: '',
        businessPhone: '',
        vatPanNo: clampStr(walkInSnapshot.vatPanNo, 32),
      };

  const baseSaleData = {
    billNumber,
    billType,
    fiscalYear,
    bsDate,
    bsYear: parsedBs.year,
    bsMonth: parsedBs.month,
    customerId: customer?.id ?? '',
    customerSnapshot,
    items: items.slice(0, 100),
    subtotal,
    discount: safeDiscount,
    taxableAmount,
    nonTaxableAmount,
    vatRate,
    vatAmount,
    grandTotal,
    totalCost,
    grossProfit,
    paymentMode,
    payments: {
      cash: cashAmt,
      online: onlineAmt,
      onlineMethod: clampStr(payments.onlineMethod, 40),
      onlineRef: clampStr(payments.onlineRef, 80),
      credit: creditAmt,
    },
    paidAmount,
    creditDue,
    returnedQtyMap: {},
    status: 'completed' as const,
    notes: clampStr(notes, 300),
    createdByEmail: clampStr(userEmail.toLowerCase(), 160),
  };

  // --- LOCAL OFFLINE EXECUTION (0ms latency) ---
  if (isLocalStoreId(store.id)) {
    const saleId = makeLocalId('sale');
    const createdSale: Sale = { id: saleId, ...baseSaleData };
    const qtyByProduct: Record<string, number> = {};
    const soldSerialSet = new Set<string>();
    items.forEach((item) => {
      qtyByProduct[item.productId] = (qtyByProduct[item.productId] ?? 0) + item.qty;
      item.serialNumbers.forEach((sn) => soldSerialSet.add(sn));
    });

    mutateLocalStore((prev) => ({
      ...prev,
      store: {
        ...prev.store,
        ...(billType === 'vat' ? { vatBillSeq: nextSeq } : { panBillSeq: nextSeq }),
      },
      sales: [createdSale, ...prev.sales],
      products: prev.products.map((p) =>
        qtyByProduct[p.id] ? { ...p, stockQty: p.stockQty - qtyByProduct[p.id] } : p
      ),
      serialUnits: prev.serialUnits.map((u) =>
        soldSerialSet.has(u.serialNumber)
          ? { ...u, status: 'sold', saleId, billNumber }
          : u
      ),
      customers:
        customer && creditDue > 0
          ? prev.customers.map((c) =>
              c.id === customer.id ? { ...c, currentDue: round2(c.currentDue + creditDue) } : c
            )
          : prev.customers,
    }));

    return createdSale;
  }

  // --- FIREBASE FIRESTORE EXECUTION ---
  const saleRef = doc(collection(db, 'stores', store.id, 'sales'));
  const path = `stores/${store.id}/sales/${saleRef.id}`;

  try {
    const batch = writeBatch(db);
    batch.set(saleRef, {
      ...baseSaleData,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    batch.update(doc(db, 'stores', store.id), {
      ...(billType === 'vat' ? { vatBillSeq: nextSeq } : { panBillSeq: nextSeq }),
      updatedAt: serverTimestamp(),
    });

    const qtyByProduct: Record<string, number> = {};
    items.forEach((item) => {
      qtyByProduct[item.productId] = (qtyByProduct[item.productId] ?? 0) + item.qty;
      item.serialNumbers.forEach((sn) => {
        const unit = serialUnitsBySerial[sn];
        if (unit) {
          batch.update(doc(db, 'stores', store.id, 'serialUnits', unit.id), {
            status: 'sold',
            saleId: saleRef.id,
            billNumber,
            updatedAt: serverTimestamp(),
          });
        }
      });
    });

    Object.entries(qtyByProduct).forEach(([pid, soldQty]) => {
      const prod = productsById[pid];
      if (prod) {
        batch.update(doc(db, 'stores', store.id, 'products', pid), {
          stockQty: prod.stockQty - soldQty,
          updatedAt: serverTimestamp(),
        });
      }
    });

    if (customer && creditDue > 0) {
      batch.update(doc(db, 'stores', store.id, 'customers', customer.id), {
        currentDue: round2(customer.currentDue + creditDue),
        updatedAt: serverTimestamp(),
      });
    }

    await batch.commit();

    return {
      id: saleRef.id,
      ...baseSaleData,
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

// --- Sales Return by Bill Number ---

export async function createSalesReturnTransaction(params: {
  store: StoreProfile;
  sale: Sale;
  returnItems: ReturnItem[];
  productsById: Record<string, Product>;
  customer: Customer | null;
  bsDate: string;
  refundMode: 'credit_adjust' | 'cash' | 'online';
  reason: string;
  userEmail: string;
}): Promise<SalesReturn> {
  const { store, sale, returnItems, productsById, customer, bsDate, refundMode, reason, userEmail } =
    params;

  const validItems = returnItems.filter((i) => i.returnQty > 0);
  if (validItems.length === 0) {
    throw new Error('Select at least one item quantity to return.');
  }

  const parsedBs = parseBsString(bsDate);
  const fiscalYear = getFiscalYearFromBsString(bsDate);
  const nextReturnSeq = (store.returnSeq || 0) + 1;
  const returnNumber = `SR-${fiscalYear.slice(2)}-${String(nextReturnSeq).padStart(4, '0')}`;

  const origDiscountRatio = sale.subtotal > 0 ? sale.discount / sale.subtotal : 0;

  let subtotalAfterDisc = 0;
  let taxableReturn = 0;
  let costReversed = 0;

  validItems.forEach((item) => {
    const netLine = round2(item.returnQty * item.unitPrice * (1 - origDiscountRatio));
    subtotalAfterDisc += netLine;
    if (sale.billType === 'vat' && item.hasVat) {
      taxableReturn += netLine;
    }
    costReversed += round2(item.returnQty * item.costAtSale);
  });

  subtotalAfterDisc = round2(subtotalAfterDisc);
  const vatReversed =
    sale.billType === 'vat' ? round2((taxableReturn * (sale.vatRate || 13)) / 100) : 0;
  const totalRefund = round2(subtotalAfterDisc + vatReversed);
  costReversed = round2(costReversed);

  const updatedReturnedMap: Record<string, number> = { ...(sale.returnedQtyMap || {}) };
  validItems.forEach((item) => {
    updatedReturnedMap[item.productId] =
      (updatedReturnedMap[item.productId] || 0) + item.returnQty;
  });

  const allReturned = sale.items.every(
    (orig) => (updatedReturnedMap[orig.productId] || 0) >= orig.qty
  );
  const newStatus: Sale['status'] = allReturned ? 'full_return' : 'partial_return';

  const baseReturnData = {
    returnNumber,
    originalSaleId: sale.id,
    originalBillNumber: sale.billNumber,
    originalBillType: sale.billType,
    fiscalYear,
    bsDate,
    bsYear: parsedBs.year,
    bsMonth: parsedBs.month,
    customerId: sale.customerId,
    customerName: sale.customerSnapshot.businessName || sale.customerSnapshot.name,
    items: validItems,
    subtotal: subtotalAfterDisc,
    vatReversed,
    totalRefund,
    costReversed,
    refundMode,
    reason: clampStr(reason, 240),
    createdByEmail: clampStr(userEmail.toLowerCase(), 160),
  };

  if (isLocalStoreId(store.id)) {
    const returnId = makeLocalId('ret');
    const createdReturn: SalesReturn = { id: returnId, ...baseReturnData };
    const restockByProduct: Record<string, number> = {};
    validItems.forEach((it) => {
      restockByProduct[it.productId] = (restockByProduct[it.productId] || 0) + it.returnQty;
    });

    mutateLocalStore((prev) => ({
      ...prev,
      store: { ...prev.store, returnSeq: nextReturnSeq },
      salesReturns: [createdReturn, ...prev.salesReturns],
      sales: prev.sales.map((s) =>
        s.id === sale.id
          ? { ...s, returnedQtyMap: updatedReturnedMap, status: newStatus }
          : s
      ),
      products: prev.products.map((p) =>
        restockByProduct[p.id] ? { ...p, stockQty: p.stockQty + restockByProduct[p.id] } : p
      ),
      customers:
        refundMode === 'credit_adjust' && customer
          ? prev.customers.map((c) =>
              c.id === customer.id ? { ...c, currentDue: round2(c.currentDue - totalRefund) } : c
            )
          : prev.customers,
    }));

    return createdReturn;
  }

  const returnRef = doc(collection(db, 'stores', store.id, 'salesReturns'));
  const path = `stores/${store.id}/salesReturns/${returnRef.id}`;

  try {
    const batch = writeBatch(db);
    batch.set(returnRef, { ...baseReturnData, createdAt: serverTimestamp() });

    batch.update(doc(db, 'stores', store.id), {
      returnSeq: nextReturnSeq,
      updatedAt: serverTimestamp(),
    });

    batch.update(doc(db, 'stores', store.id, 'sales', sale.id), {
      returnedQtyMap: updatedReturnedMap,
      status: newStatus,
      updatedAt: serverTimestamp(),
    });

    validItems.forEach((item) => {
      const prod = productsById[item.productId];
      if (prod) {
        batch.update(doc(db, 'stores', store.id, 'products', item.productId), {
          stockQty: prod.stockQty + item.returnQty,
          updatedAt: serverTimestamp(),
        });
      }
    });

    if (refundMode === 'credit_adjust' && customer) {
      batch.update(doc(db, 'stores', store.id, 'customers', customer.id), {
        currentDue: round2(customer.currentDue - totalRefund),
        updatedAt: serverTimestamp(),
      });
    }

    await batch.commit();

    return {
      id: returnRef.id,
      ...baseReturnData,
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

// --- Purchase Management with Weighted Average Costing ---

export async function createPurchaseTransaction(params: {
  storeId: string;
  partyName: string;
  supplier: Supplier | null;
  partyBillNo: string;
  bsDate: string;
  rawItems: Array<{
    productId: string;
    name: string;
    qty: number;
    unitPrice: number;
    serialNumbers: string[];
  }>;
  productsById: Record<string, Product>;
  discount: number;
  shippingCharge: number;
  extraCharges: number;
  paidAmount: number;
  notes: string;
  userEmail: string;
}): Promise<string> {
  const {
    storeId,
    partyName,
    supplier,
    partyBillNo,
    bsDate,
    rawItems,
    productsById,
    discount,
    shippingCharge,
    extraCharges,
    paidAmount,
    notes,
    userEmail,
  } = params;

  const parsedBs = parseBsString(bsDate);
  const fiscalYear = getFiscalYearFromBsString(bsDate);

  const subtotal = round2(rawItems.reduce((sum, i) => sum + i.qty * i.unitPrice, 0));
  const safeDiscount = Math.max(0, round2(discount));
  const safeShipping = Math.max(0, round2(shippingCharge));
  const safeExtra = Math.max(0, round2(extraCharges));
  const grandTotal = Math.max(0, round2(subtotal - safeDiscount + safeShipping + safeExtra));
  const safePaid = Math.max(0, round2(paidAmount));
  const balanceDue = round2(grandTotal - safePaid);

  const netAdjustment = safeShipping + safeExtra - safeDiscount;

  const purchaseItems: PurchaseItem[] = rawItems.slice(0, 100).map((item) => {
    const rawLine = item.qty * item.unitPrice;
    const share = subtotal > 0 ? rawLine / subtotal : 0;
    const landedLine = Math.max(0, rawLine + netAdjustment * share);
    const landedUnitCost = item.qty > 0 ? round2(landedLine / item.qty) : round2(item.unitPrice);
    return {
      productId: item.productId,
      name: clampStr(item.name, 160),
      qty: item.qty,
      unitPrice: round2(item.unitPrice),
      landedUnitCost,
      lineTotal: round2(rawLine),
      serialNumbers: item.serialNumbers.map((s) => s.trim().slice(0, 80)).filter(Boolean),
    };
  });

  if (isLocalStoreId(storeId)) {
    const purchaseId = makeLocalId('pur');
    mutateLocalStore((prev) => {
      let supplierId = supplier?.id ?? '';
      let nextSuppliers = [...prev.suppliers];
      if (supplier) {
        nextSuppliers = nextSuppliers.map((s) =>
          s.id === supplier.id
            ? { ...s, balancePayable: round2(s.balancePayable + balanceDue) }
            : s
        );
      } else if (partyName.trim()) {
        supplierId = makeLocalId('sup');
        nextSuppliers = [
          ...nextSuppliers,
          {
            id: supplierId,
            name: clampStr(partyName, 160),
            phone: '',
            address: '',
            vatPanNo: '',
            balancePayable: balanceDue,
          },
        ].sort((a, b) => a.name.localeCompare(b.name));
      }

      const nextProducts = prev.products.map((p) => ({ ...p }));
      const prodLookup = Object.fromEntries(nextProducts.map((p) => [p.id, p]));
      const addedSerials: SerialUnit[] = [];

      purchaseItems.forEach((item) => {
        const prod = prodLookup[item.productId];
        if (prod) {
          const oldStock = Math.max(0, prod.stockQty);
          const oldAvg = prod.avgPurchasePrice || prod.purchasePrice || 0;
          const newStock = oldStock + item.qty;
          const newAvg =
            newStock > 0
              ? round2((oldStock * oldAvg + item.qty * item.landedUnitCost) / newStock)
              : item.landedUnitCost;
          prod.stockQty = prod.stockQty + item.qty;
          prod.purchasePrice = item.landedUnitCost;
          prod.avgPurchasePrice = newAvg;
        }
        item.serialNumbers.forEach((sn) => {
          addedSerials.push({
            id: makeLocalId('sn'),
            productId: item.productId,
            productName: item.name,
            serialNumber: sn,
            status: 'in_stock',
            purchaseId,
          });
        });
      });

      const newPurchase: Purchase = {
        id: purchaseId,
        partyName: clampStr(partyName, 160),
        supplierId,
        partyBillNo: clampStr(partyBillNo, 64),
        fiscalYear,
        bsDate,
        bsYear: parsedBs.year,
        bsMonth: parsedBs.month,
        items: purchaseItems,
        subtotal,
        discount: safeDiscount,
        shippingCharge: safeShipping,
        extraCharges: safeExtra,
        grandTotal,
        paidAmount: safePaid,
        balanceDue,
        notes: clampStr(notes, 300),
        createdByEmail: clampStr(userEmail.toLowerCase(), 160),
      };

      return {
        ...prev,
        suppliers: nextSuppliers,
        products: nextProducts,
        serialUnits: [...addedSerials, ...prev.serialUnits],
        purchases: [newPurchase, ...prev.purchases],
      };
    });
    return purchaseId;
  }

  const purchaseRef = doc(collection(db, 'stores', storeId, 'purchases'));
  const path = `stores/${storeId}/purchases/${purchaseRef.id}`;

  try {
    const batch = writeBatch(db);

    let supplierId = supplier?.id ?? '';
    if (supplier) {
      batch.update(doc(db, 'stores', storeId, 'suppliers', supplier.id), {
        balancePayable: round2(supplier.balancePayable + balanceDue),
        updatedAt: serverTimestamp(),
      });
    } else if (partyName.trim()) {
      const supRef = doc(collection(db, 'stores', storeId, 'suppliers'));
      supplierId = supRef.id;
      batch.set(supRef, {
        name: clampStr(partyName, 160),
        phone: '',
        address: '',
        vatPanNo: '',
        balancePayable: balanceDue,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    batch.set(purchaseRef, {
      partyName: clampStr(partyName, 160),
      supplierId,
      partyBillNo: clampStr(partyBillNo, 64),
      fiscalYear,
      bsDate,
      bsYear: parsedBs.year,
      bsMonth: parsedBs.month,
      items: purchaseItems,
      subtotal,
      discount: safeDiscount,
      shippingCharge: safeShipping,
      extraCharges: safeExtra,
      grandTotal,
      paidAmount: safePaid,
      balanceDue,
      notes: clampStr(notes, 300),
      createdByEmail: clampStr(userEmail.toLowerCase(), 160),
      createdAt: serverTimestamp(),
    });

    const runningProductState: Record<string, { stockQty: number; avgCost: number }> = {};
    purchaseItems.forEach((item) => {
      const prod = productsById[item.productId];
      if (!prod) return;

      const prev = runningProductState[item.productId] ?? {
        stockQty: Math.max(0, prod.stockQty),
        avgCost: prod.avgPurchasePrice || prod.purchasePrice || 0,
      };
      const newStock = prev.stockQty + item.qty;
      const newAvg =
        newStock > 0
          ? round2((prev.stockQty * prev.avgCost + item.qty * item.landedUnitCost) / newStock)
          : item.landedUnitCost;

      runningProductState[item.productId] = { stockQty: newStock, avgCost: newAvg };

      batch.update(doc(db, 'stores', storeId, 'products', item.productId), {
        stockQty: prod.stockQty + item.qty,
        purchasePrice: item.landedUnitCost,
        avgPurchasePrice: newAvg,
        updatedAt: serverTimestamp(),
      });

      item.serialNumbers.forEach((sn) => {
        const snRef = doc(collection(db, 'stores', storeId, 'serialUnits'));
        batch.set(snRef, {
          productId: item.productId,
          productName: item.name,
          serialNumber: sn,
          status: 'in_stock',
          purchaseId: purchaseRef.id,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      });
    });

    await batch.commit();
    return purchaseRef.id;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

// --- Customer / Supplier Payment Ledger ---

export async function recordPaymentTransaction(params: {
  storeId: string;
  partyType: 'customer' | 'supplier';
  partyId: string;
  partyName: string;
  currentBalance: number;
  amount: number;
  method: 'cash' | 'online' | 'bank';
  reference: string;
  note: string;
  bsDate: string;
  userEmail: string;
}): Promise<void> {
  const {
    storeId,
    partyType,
    partyId,
    partyName,
    currentBalance,
    amount,
    method,
    reference,
    note,
    bsDate,
    userEmail,
  } = params;

  const safeAmt = round2(Number(amount) || 0);
  if (safeAmt <= 0) throw new Error('Payment amount must be greater than zero.');

  const parsedBs = parseBsString(bsDate);
  const fiscalYear = getFiscalYearFromBsString(bsDate);

  const payData = {
    partyType,
    partyId,
    partyName: clampStr(partyName, 160),
    fiscalYear,
    bsDate,
    bsYear: parsedBs.year,
    bsMonth: parsedBs.month,
    amount: safeAmt,
    method,
    reference: clampStr(reference, 80),
    note: clampStr(note, 240),
    createdByEmail: clampStr(userEmail.toLowerCase(), 160),
  };

  if (isLocalStoreId(storeId)) {
    mutateLocalStore((prev) => ({
      ...prev,
      payments: [{ id: makeLocalId('pay'), ...payData }, ...prev.payments],
      customers:
        partyType === 'customer'
          ? prev.customers.map((c) =>
              c.id === partyId ? { ...c, currentDue: round2(currentBalance - safeAmt) } : c
            )
          : prev.customers,
      suppliers:
        partyType === 'supplier'
          ? prev.suppliers.map((s) =>
              s.id === partyId ? { ...s, balancePayable: round2(currentBalance - safeAmt) } : s
            )
          : prev.suppliers,
    }));
    return;
  }

  const payRef = doc(collection(db, 'stores', storeId, 'payments'));
  const path = `stores/${storeId}/payments/${payRef.id}`;

  try {
    const batch = writeBatch(db);
    batch.set(payRef, { ...payData, createdAt: serverTimestamp() });

    if (partyType === 'customer') {
      batch.update(doc(db, 'stores', storeId, 'customers', partyId), {
        currentDue: round2(currentBalance - safeAmt),
        updatedAt: serverTimestamp(),
      });
    } else {
      batch.update(doc(db, 'stores', storeId, 'suppliers', partyId), {
        balancePayable: round2(currentBalance - safeAmt),
        updatedAt: serverTimestamp(),
      });
    }

    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

// --- Explicit User-Triggered Sample Nepal Store Data (<= 9 docs) ---

export async function seedSampleNepalData(storeId: string): Promise<void> {
  const sampleProducts = [
    {
      name: 'Samsung Galaxy A55 5G (8/256GB)',
      sku: 'SAM-A55-256',
      category: 'Mobiles',
      imageUrl: PRODUCT_IMAGES.samsungA55,
      purchasePrice: 54500,
      avgPurchasePrice: 54500,
      sellingPrice: 62999,
      stockQty: 6,
      lowStockThreshold: 2,
      hasVat: true,
      trackSerial: true,
    },
    {
      name: 'Redmi Note 14 Pro 5G (8/256GB)',
      sku: 'RED-N14P-256',
      category: 'Mobiles',
      imageUrl: PRODUCT_IMAGES.redmiNote14,
      purchasePrice: 34200,
      avgPurchasePrice: 34200,
      sellingPrice: 39999,
      stockQty: 9,
      lowStockThreshold: 3,
      hasVat: true,
      trackSerial: true,
    },
    {
      name: 'Dell Inspiron 15 i5 13th Gen (16/512GB)',
      sku: 'DEL-INS15-I5',
      category: 'Laptops',
      imageUrl: PRODUCT_IMAGES.dellInspiron,
      purchasePrice: 74000,
      avgPurchasePrice: 74000,
      sellingPrice: 84500,
      stockQty: 3,
      lowStockThreshold: 2,
      hasVat: true,
      trackSerial: true,
    },
    {
      name: 'CG 43" 4K Smart Google TV',
      sku: 'CG-TV43-4K',
      category: 'TV & Audio',
      imageUrl: PRODUCT_IMAGES.smartTv,
      purchasePrice: 31800,
      avgPurchasePrice: 31800,
      sellingPrice: 38500,
      stockQty: 2,
      lowStockThreshold: 2,
      hasVat: true,
      trackSerial: false,
    },
    {
      name: 'Anker 65W GaN Fast Charger + USB-C Cable',
      sku: 'ANK-65W-GAN',
      category: 'Accessories',
      imageUrl: PRODUCT_IMAGES.ankerCharger,
      purchasePrice: 2400,
      avgPurchasePrice: 2400,
      sellingPrice: 3450,
      stockQty: 18,
      lowStockThreshold: 5,
      hasVat: false,
      trackSerial: false,
    },
    {
      name: 'Sony WF-C700N Wireless ANC Earbuds',
      sku: 'SNY-WFC700N',
      category: 'TV & Audio',
      imageUrl: PRODUCT_IMAGES.sonyEarbuds,
      purchasePrice: 11200,
      avgPurchasePrice: 11200,
      sellingPrice: 14500,
      stockQty: 5,
      lowStockThreshold: 2,
      hasVat: true,
      trackSerial: false,
    },
  ];

  if (isLocalStoreId(storeId)) {
    mutateLocalStore((prev) => ({
      ...prev,
      products: [
        ...sampleProducts.map((p) => ({ id: makeLocalId('prod'), ...p })),
        ...prev.products,
      ].sort((a, b) => a.name.localeCompare(b.name)),
    }));
    return;
  }

  const path = `stores/${storeId}/products`;
  try {
    const batch = writeBatch(db);
    sampleProducts.forEach((p) => {
      const ref = doc(collection(db, 'stores', storeId, 'products'));
      batch.set(ref, {
        ...p,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    });

    const c1 = doc(collection(db, 'stores', storeId, 'customers'));
    batch.set(c1, {
      name: 'Ramesh Shrestha',
      phone: '9841223344',
      address: 'New Road, Kathmandu',
      customerType: 'business',
      businessName: 'Himalayan Tech Traders Pvt. Ltd.',
      businessAddress: 'Pako, New Road, Kathmandu',
      businessPhone: '01-5321456',
      vatPanNo: '609841234',
      needsVatBill: true,
      creditLimit: 150000,
      openingBalance: 18500,
      currentDue: 18500,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    const c2 = doc(collection(db, 'stores', storeId, 'customers'));
    batch.set(c2, {
      name: 'Sita Gurung',
      phone: '9856011223',
      address: 'Lakeside, Pokhara',
      customerType: 'individual',
      businessName: '',
      businessAddress: '',
      businessPhone: '',
      vatPanNo: '',
      needsVatBill: false,
      creditLimit: 50000,
      openingBalance: 0,
      currentDue: 0,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    const sup = doc(collection(db, 'stores', storeId, 'suppliers'));
    batch.set(sup, {
      name: 'Kathmandu Digital Distributors',
      phone: '9801099887',
      address: 'Putalisadak, Kathmandu',
      vatPanNo: '302918475',
      balancePayable: 0,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

// --- Restore Store Snapshot from Drive or Local JSON ---

export interface StoreBackupSnapshot {
  version: number;
  exportedAtIso: string;
  exportedBsDate: string;
  storeProfile?: Partial<StoreProfile>;
  products?: Product[];
  customers?: Customer[];
  suppliers?: Supplier[];
  sales?: Sale[];
  salesReturns?: SalesReturn[];
  purchases?: Purchase[];
  payments?: PaymentRecord[];
}

export async function restoreStoreSnapshot(
  storeId: string,
  snapshot: StoreBackupSnapshot,
  existingIds?: {
    products?: Set<string>;
    customers?: Set<string>;
    suppliers?: Set<string>;
  }
): Promise<{ restoredCount: number }> {
  if (isLocalStoreId(storeId)) {
    let count = 0;
    mutateLocalStore((prev) => {
      const prodMap = new Map(prev.products.map((p) => [p.id, p]));
      (snapshot.products ?? []).forEach((p) => {
        if (p?.id && p?.name) {
          prodMap.set(p.id, p);
          count += 1;
        }
      });
      const custMap = new Map(prev.customers.map((c) => [c.id, c]));
      (snapshot.customers ?? []).forEach((c) => {
        if (c?.id && c?.name) {
          custMap.set(c.id, c);
          count += 1;
        }
      });
      const supMap = new Map(prev.suppliers.map((s) => [s.id, s]));
      (snapshot.suppliers ?? []).forEach((s) => {
        if (s?.id && s?.name) {
          supMap.set(s.id, s);
          count += 1;
        }
      });
      const saleMap = new Map(prev.sales.map((s) => [s.id, s]));
      (snapshot.sales ?? []).forEach((s) => {
        if (s?.id && s?.billNumber) saleMap.set(s.id, s);
      });
      const retMap = new Map(prev.salesReturns.map((r) => [r.id, r]));
      (snapshot.salesReturns ?? []).forEach((r) => {
        if (r?.id && r?.returnNumber) retMap.set(r.id, r);
      });
      const purMap = new Map(prev.purchases.map((p) => [p.id, p]));
      (snapshot.purchases ?? []).forEach((p) => {
        if (p?.id) purMap.set(p.id, p);
      });
      const payMap = new Map(prev.payments.map((p) => [p.id, p]));
      (snapshot.payments ?? []).forEach((p) => {
        if (p?.id) payMap.set(p.id, p);
      });

      return {
        ...prev,
        store: snapshot.storeProfile ? { ...prev.store, ...snapshot.storeProfile, id: prev.store.id } : prev.store,
        products: Array.from(prodMap.values()).sort((a, b) => a.name.localeCompare(b.name)),
        customers: Array.from(custMap.values()).sort((a, b) => a.name.localeCompare(b.name)),
        suppliers: Array.from(supMap.values()).sort((a, b) => a.name.localeCompare(b.name)),
        sales: Array.from(saleMap.values()),
        salesReturns: Array.from(retMap.values()),
        purchases: Array.from(purMap.values()),
        payments: Array.from(payMap.values()),
      };
    });
    return { restoredCount: count };
  }

  const path = `stores/${storeId}`;
  let restoredCount = 0;

  const ops: Array<(batch: ReturnType<typeof writeBatch>) => void> = [];

  (snapshot.products ?? []).forEach((p) => {
    if (!p?.id || !p?.name) return;
    const fields = {
      name: clampStr(p.name, 160),
      sku: clampStr(p.sku, 64),
      category: clampStr(p.category, 64) || 'Accessories',
      imageUrl: (p.imageUrl ?? '').slice(0, 60000),
      purchasePrice: Math.max(0, Number(p.purchasePrice) || 0),
      avgPurchasePrice: Math.max(0, Number(p.avgPurchasePrice) || 0),
      sellingPrice: Math.max(0, Number(p.sellingPrice) || 0),
      stockQty: Number(p.stockQty) || 0,
      lowStockThreshold: Math.max(0, Number(p.lowStockThreshold) || 0),
      hasVat: Boolean(p.hasVat),
      trackSerial: Boolean(p.trackSerial),
      updatedAt: serverTimestamp(),
    };
    const ref = doc(db, 'stores', storeId, 'products', p.id);
    ops.push((b) =>
      existingIds?.products?.has(p.id)
        ? b.update(ref, fields)
        : b.set(ref, { ...fields, createdAt: serverTimestamp() })
    );
  });

  (snapshot.customers ?? []).forEach((c) => {
    if (!c?.id || !c?.name) return;
    const fields = {
      name: clampStr(c.name, 120),
      phone: clampStr(c.phone, 32),
      address: clampStr(c.address, 240),
      customerType: c.customerType === 'business' ? 'business' : 'individual',
      businessName: clampStr(c.businessName, 160),
      businessAddress: clampStr(c.businessAddress, 240),
      businessPhone: clampStr(c.businessPhone, 32),
      vatPanNo: clampStr(c.vatPanNo, 32),
      needsVatBill: Boolean(c.needsVatBill),
      creditLimit: Math.max(0, Number(c.creditLimit) || 0),
      openingBalance: Number(c.openingBalance) || 0,
      currentDue: Number(c.currentDue) || 0,
      updatedAt: serverTimestamp(),
    };
    const ref = doc(db, 'stores', storeId, 'customers', c.id);
    ops.push((b) =>
      existingIds?.customers?.has(c.id)
        ? b.update(ref, fields)
        : b.set(ref, { ...fields, createdAt: serverTimestamp() })
    );
  });

  (snapshot.suppliers ?? []).forEach((s) => {
    if (!s?.id || !s?.name) return;
    const fields = {
      name: clampStr(s.name, 160),
      phone: clampStr(s.phone, 32),
      address: clampStr(s.address, 240),
      vatPanNo: clampStr(s.vatPanNo, 32),
      balancePayable: Number(s.balancePayable) || 0,
      updatedAt: serverTimestamp(),
    };
    const ref = doc(db, 'stores', storeId, 'suppliers', s.id);
    ops.push((b) =>
      existingIds?.suppliers?.has(s.id)
        ? b.update(ref, fields)
        : b.set(ref, { ...fields, createdAt: serverTimestamp() })
    );
  });

  try {
    for (let i = 0; i < ops.length; i += 350) {
      const batch = writeBatch(db);
      const chunk = ops.slice(i, i + 350);
      chunk.forEach((fn) => fn(batch));
      await batch.commit();
      restoredCount += chunk.length;
    }
    return { restoredCount };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export function buildBackupSnapshot(data: {
  store: StoreProfile;
  products: Product[];
  customers: Customer[];
  suppliers: Supplier[];
  sales: Sale[];
  salesReturns: SalesReturn[];
  purchases: Purchase[];
  payments: PaymentRecord[];
}): StoreBackupSnapshot {
  return {
    version: 1,
    exportedAtIso: new Date().toISOString(),
    exportedBsDate: todayBsString(),
    storeProfile: {
      companyName: data.store.companyName,
      address: data.store.address,
      phone: data.store.phone,
      vatPanNo: data.store.vatPanNo,
      currentFiscalYear: data.store.currentFiscalYear,
      vatRate: data.store.vatRate,
    },
    products: data.products,
    customers: data.customers,
    suppliers: data.suppliers,
    sales: data.sales,
    salesReturns: data.salesReturns,
    purchases: data.purchases,
    payments: data.payments,
  };
}
