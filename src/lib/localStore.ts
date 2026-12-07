import {
  Customer,
  PaymentRecord,
  Product,
  Purchase,
  Sale,
  SalesReturn,
  SerialUnit,
  StoreProfile,
  Supplier,
} from '../types/store';
import { getCurrentFiscalYear, parseBsString, todayBsString } from '../utils/nepaliDate';

export const LOCAL_STORE_ID = 'local-pihu-store';
const STORAGE_KEY = 'pihu_pos_offline_db_v1';
const AUTO_BACKUP_KEY = 'pihu_pos_auto_backup_v1';
const IDB_NAME = 'pihu_pos_backup_db';
const IDB_STORE = 'snapshots';

export interface AutoBackupMeta {
  savedAt: string;
  recordCount: number;
  storeName: string;
}

interface AutoBackupSnapshot extends AutoBackupMeta {
  state: LocalStoreState;
}

export const PRODUCT_IMAGES = {
  samsungA55: '/src/assets/images/prod_samsung_a55_1796572814188.jpg',
  redmiNote14: '/src/assets/images/prod_redmi_note14_1796572815957.jpg',
  dellInspiron: '/src/assets/images/prod_dell_inspiron_1796572816820.jpg',
  smartTv: '/src/assets/images/prod_smart_tv_1796572818701.jpg',
  ankerCharger: '/src/assets/images/prod_anker_charger_1796572816407.jpg',
  sonyEarbuds: '/src/assets/images/prod_sony_earbuds_1796572819080.jpg',
} as const;

export interface LocalStoreState {
  store: StoreProfile;
  products: Product[];
  serialUnits: SerialUnit[];
  customers: Customer[];
  sales: Sale[];
  salesReturns: SalesReturn[];
  purchases: Purchase[];
  suppliers: Supplier[];
  payments: PaymentRecord[];
}

export function isLocalStoreId(storeId: string | undefined | null): boolean {
  return !storeId || storeId === LOCAL_STORE_ID;
}

export function createInitialNepalDemoState(): LocalStoreState {
  const todayBs = todayBsString();
  const parsed = parseBsString(todayBs);
  const fy = getCurrentFiscalYear();
  const fyShort = fy.slice(2);

  const store: StoreProfile = {
    id: LOCAL_STORE_ID,
    companyName: 'PIHU Electronics & Mobiles',
    address: 'New Road, Kathmandu-22, Nepal',
    phone: '9841223344 / 01-5341200',
    vatPanNo: '609845123',
    currentFiscalYear: fy,
    vatRate: 13,
    vatBillSeq: 2,
    panBillSeq: 1,
    returnSeq: 0,
    ownerUid: 'local-owner',
    ownerEmail: 'owner@pihupos.local',
    staffEmails: ['counter1@pihupos.com', 'counter2@pihupos.com'],
  };

  const products: Product[] = [
    {
      id: 'prod-sam-a55',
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
      id: 'prod-red-n14p',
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
      id: 'prod-del-ins15',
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
      id: 'prod-cg-tv43',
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
      id: 'prod-ank-65w',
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
      id: 'prod-sny-c700',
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

  const serialUnits: SerialUnit[] = [
    {
      id: 'sn-1',
      productId: 'prod-sam-a55',
      productName: 'Samsung Galaxy A55 5G (8/256GB)',
      serialNumber: '358912440018201',
      status: 'in_stock',
    },
    {
      id: 'sn-2',
      productId: 'prod-sam-a55',
      productName: 'Samsung Galaxy A55 5G (8/256GB)',
      serialNumber: '358912440018202',
      status: 'in_stock',
    },
    {
      id: 'sn-3',
      productId: 'prod-red-n14p',
      productName: 'Redmi Note 14 Pro 5G (8/256GB)',
      serialNumber: '864219055110901',
      status: 'in_stock',
    },
    {
      id: 'sn-4',
      productId: 'prod-red-n14p',
      productName: 'Redmi Note 14 Pro 5G (8/256GB)',
      serialNumber: '864219055110902',
      status: 'in_stock',
    },
    {
      id: 'sn-5',
      productId: 'prod-del-ins15',
      productName: 'Dell Inspiron 15 i5 13th Gen (16/512GB)',
      serialNumber: 'DL-IN15-99420A',
      status: 'in_stock',
    },
  ];

  const customers: Customer[] = [
    {
      id: 'cust-himalayan',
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
      currentDue: 43138.87,
    },
    {
      id: 'cust-pokhara',
      name: 'Bikash Adhikari',
      phone: '9856022441',
      address: 'Chipledhunga, Pokhara',
      customerType: 'business',
      businessName: 'Pokhara Gadget Hub',
      businessAddress: 'Chipledhunga Main Road, Pokhara',
      businessPhone: '061-540112',
      vatPanNo: '304512987',
      needsVatBill: true,
      creditLimit: 80000,
      openingBalance: 0,
      currentDue: 6385,
    },
    {
      id: 'cust-sita',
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
    },
  ];

  const suppliers: Supplier[] = [
    {
      id: 'sup-ktm-digital',
      name: 'Kathmandu Digital Distributors',
      phone: '9801099887',
      address: 'Putalisadak, Kathmandu',
      vatPanNo: '302918475',
      balancePayable: 45000,
    },
    {
      id: 'sup-nepal-mobile',
      name: 'Nepal Mobile Importers Pvt. Ltd.',
      phone: '9801122334',
      address: 'Tamrakar Complex, New Road',
      vatPanNo: '601234567',
      balancePayable: 0,
    },
  ];

  const purchases: Purchase[] = [
    {
      id: 'pur-001',
      partyName: 'Kathmandu Digital Distributors',
      supplierId: 'sup-ktm-digital',
      partyBillNo: 'KDD-2083-412',
      fiscalYear: fy,
      bsDate: todayBs,
      bsYear: parsed.year,
      bsMonth: parsed.month,
      items: [
        {
          productId: 'prod-sam-a55',
          name: 'Samsung Galaxy A55 5G (8/256GB)',
          qty: 4,
          unitPrice: 54000,
          landedUnitCost: 54500,
          lineTotal: 216000,
          serialNumbers: ['358912440018201', '358912440018202'],
        },
      ],
      subtotal: 216000,
      discount: 0,
      shippingCharge: 1200,
      extraCharges: 800,
      grandTotal: 218000,
      paidAmount: 173000,
      balanceDue: 45000,
      notes: 'Includes Kathmandu transport & transit insurance',
      createdByEmail: 'owner@pihupos.local',
    },
    {
      id: 'pur-002',
      partyName: 'Nepal Mobile Importers Pvt. Ltd.',
      supplierId: 'sup-nepal-mobile',
      partyBillNo: 'NMI-8819',
      fiscalYear: fy,
      bsDate: todayBs,
      bsYear: parsed.year,
      bsMonth: parsed.month,
      items: [
        {
          productId: 'prod-red-n14p',
          name: 'Redmi Note 14 Pro 5G (8/256GB)',
          qty: 5,
          unitPrice: 34400,
          landedUnitCost: 34200,
          lineTotal: 172000,
          serialNumbers: ['864219055110901', '864219055110902'],
        },
      ],
      subtotal: 172000,
      discount: 1500,
      shippingCharge: 500,
      extraCharges: 0,
      grandTotal: 171000,
      paidAmount: 171000,
      balanceDue: 0,
      notes: 'Paid via ConnectIPS',
      createdByEmail: 'owner@pihupos.local',
    },
  ];

  // Sample realistic bills for today (BS) so Dashboard, Reports & Sales Return work immediately
  const sales: Sale[] = [
    {
      id: 'sale-001',
      billNumber: `VAT-${fyShort}-0001`,
      billType: 'vat',
      fiscalYear: fy,
      bsDate: todayBs,
      bsYear: parsed.year,
      bsMonth: parsed.month,
      customerId: 'cust-himalayan',
      customerSnapshot: {
        name: 'Ramesh Shrestha',
        phone: '9841223344',
        address: 'New Road, Kathmandu',
        customerType: 'business',
        businessName: 'Himalayan Tech Traders Pvt. Ltd.',
        businessAddress: 'Pako, New Road, Kathmandu',
        businessPhone: '01-5321456',
        vatPanNo: '609841234',
      },
      items: [
        {
          productId: 'prod-sam-a55',
          name: 'Samsung Galaxy A55 5G (8/256GB)',
          category: 'Mobiles',
          qty: 1,
          unitPrice: 62999,
          originalPrice: 62999,
          costAtSale: 54500,
          hasVat: true,
          lineTotal: 62999,
          serialNumbers: ['358912440018199'],
        },
        {
          productId: 'prod-ank-65w',
          name: 'Anker 65W GaN Fast Charger + USB-C Cable',
          category: 'Accessories',
          qty: 1,
          unitPrice: 3450,
          originalPrice: 3450,
          costAtSale: 2400,
          hasVat: false,
          lineTotal: 3450,
          serialNumbers: [],
        },
      ],
      subtotal: 66449,
      discount: 0,
      taxableAmount: 62999,
      nonTaxableAmount: 3450,
      vatRate: 13,
      vatAmount: 8189.87,
      grandTotal: 74638.87,
      totalCost: 56900,
      grossProfit: 9549,
      paymentMode: 'multiple',
      payments: {
        cash: 30000,
        online: 20000,
        onlineMethod: 'eSewa',
        onlineRef: 'ESW-994120',
        credit: 24638.87,
      },
      paidAmount: 50000,
      creditDue: 24638.87,
      returnedQtyMap: {},
      status: 'completed',
      notes: '1 Year Nepal Official Warranty',
      createdByEmail: 'owner@pihupos.local',
    },
    {
      id: 'sale-002',
      billNumber: `VAT-${fyShort}-0002`,
      billType: 'vat',
      fiscalYear: fy,
      bsDate: todayBs,
      bsYear: parsed.year,
      bsMonth: parsed.month,
      customerId: 'cust-pokhara',
      customerSnapshot: {
        name: 'Bikash Adhikari',
        phone: '9856022441',
        address: 'Chipledhunga, Pokhara',
        customerType: 'business',
        businessName: 'Pokhara Gadget Hub',
        businessAddress: 'Chipledhunga Main Road, Pokhara',
        businessPhone: '061-540112',
        vatPanNo: '304512987',
      },
      items: [
        {
          productId: 'prod-sny-c700',
          name: 'Sony WF-C700N Wireless ANC Earbuds',
          category: 'TV & Audio',
          qty: 1,
          unitPrice: 14500,
          originalPrice: 14500,
          costAtSale: 11200,
          hasVat: true,
          lineTotal: 14500,
          serialNumbers: [],
        },
      ],
      subtotal: 14500,
      discount: 0,
      taxableAmount: 14500,
      nonTaxableAmount: 0,
      vatRate: 13,
      vatAmount: 1885,
      grandTotal: 16385,
      totalCost: 11200,
      grossProfit: 3300,
      paymentMode: 'multiple',
      payments: {
        cash: 0,
        online: 10000,
        onlineMethod: 'Fonepay',
        onlineRef: 'FP-550192',
        credit: 6385,
      },
      paidAmount: 10000,
      creditDue: 6385,
      returnedQtyMap: {},
      status: 'completed',
      notes: '6 Months Warranty',
      createdByEmail: 'owner@pihupos.local',
    },
    {
      id: 'sale-003',
      billNumber: `PAN-${fyShort}-0001`,
      billType: 'pan',
      fiscalYear: fy,
      bsDate: todayBs,
      bsYear: parsed.year,
      bsMonth: parsed.month,
      customerId: 'cust-sita',
      customerSnapshot: {
        name: 'Sita Gurung',
        phone: '9856011223',
        address: 'Lakeside, Pokhara',
        customerType: 'individual',
        businessName: '',
        businessAddress: '',
        businessPhone: '',
        vatPanNo: '',
      },
      items: [
        {
          productId: 'prod-red-n14p',
          name: 'Redmi Note 14 Pro 5G (8/256GB)',
          category: 'Mobiles',
          qty: 1,
          unitPrice: 39500,
          originalPrice: 39999,
          costAtSale: 34200,
          hasVat: true,
          lineTotal: 39500,
          serialNumbers: [],
        },
        {
          productId: 'prod-ank-65w',
          name: 'Anker 65W GaN Fast Charger + USB-C Cable',
          category: 'Accessories',
          qty: 1,
          unitPrice: 3450,
          originalPrice: 3450,
          costAtSale: 2400,
          hasVat: false,
          lineTotal: 3450,
          serialNumbers: [],
        },
      ],
      subtotal: 42950,
      discount: 450,
      taxableAmount: 0,
      nonTaxableAmount: 42500,
      vatRate: 0,
      vatAmount: 0,
      grandTotal: 42500,
      totalCost: 36600,
      grossProfit: 5900,
      paymentMode: 'online',
      payments: {
        cash: 0,
        online: 42500,
        onlineMethod: 'Fonepay',
        onlineRef: 'FP-883210',
        credit: 0,
      },
      paidAmount: 42500,
      creditDue: 0,
      returnedQtyMap: {},
      status: 'completed',
      notes: 'Counter discount applied',
      createdByEmail: 'owner@pihupos.local',
    },
  ];

  const payments: PaymentRecord[] = [
    {
      id: 'pay-001',
      partyType: 'customer',
      partyId: 'cust-himalayan',
      partyName: 'Himalayan Tech Traders Pvt. Ltd.',
      fiscalYear: fy,
      bsDate: todayBs,
      bsYear: parsed.year,
      bsMonth: parsed.month,
      amount: 10000,
      method: 'online',
      reference: 'ESW-882104',
      note: 'Previous due partial settlement',
      createdByEmail: 'owner@pihupos.local',
    },
  ];

  return {
    store,
    products,
    serialUnits,
    customers,
    sales,
    salesReturns: [],
    purchases,
    suppliers,
    payments,
  };
}

let cachedState: LocalStoreState | null = null;
const listeners = new Set<(state: LocalStoreState) => void>();

export function getLocalStoreState(): LocalStoreState {
  if (cachedState) return cachedState;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as LocalStoreState;
      if (parsed && parsed.store && Array.isArray(parsed.products)) {
        cachedState = parsed;
        return cachedState;
      }
    }
  } catch {
    // fallback to clean initial demo state
  }
  cachedState = createInitialNepalDemoState();
  persistLocalStore(cachedState);
  return cachedState;
}

function writeIndexedDbBackup(snapshot: AutoBackupSnapshot): void {
  if (typeof window === 'undefined' || !('indexedDB' in window)) return;
  try {
    const req = window.indexedDB.open(IDB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(IDB_STORE)) {
        db.createObjectStore(IDB_STORE);
      }
    };
    req.onsuccess = () => {
      try {
        const db = req.result;
        const tx = db.transaction(IDB_STORE, 'readwrite');
        tx.objectStore(IDB_STORE).put(snapshot, 'latest');
        tx.oncomplete = () => db.close();
      } catch {
        // Ignore IndexedDB write errors
      }
    };
  } catch {
    // Ignore IndexedDB errors
  }
}

function saveAutoBackupSnapshot(next: LocalStoreState): void {
  const recordCount =
    next.products.length +
    next.customers.length +
    next.sales.length +
    next.purchases.length +
    next.suppliers.length +
    next.payments.length;

  const snapshot: AutoBackupSnapshot = {
    savedAt: new Date().toISOString(),
    recordCount,
    storeName: next.store.companyName,
    state: next,
  };

  try {
    localStorage.setItem(AUTO_BACKUP_KEY, JSON.stringify(snapshot));
  } catch {
    // Ignore storage quota errors
  }

  writeIndexedDbBackup(snapshot);
}

export function getAutoBackupMeta(): AutoBackupMeta | null {
  try {
    const raw = localStorage.getItem(AUTO_BACKUP_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as AutoBackupSnapshot;
    if (!parsed?.savedAt || !parsed?.state) return null;
    return {
      savedAt: parsed.savedAt,
      recordCount: parsed.recordCount || 0,
      storeName: parsed.storeName || 'PIHU POS',
    };
  } catch {
    return null;
  }
}

export function restoreFromAutoBackup(): { ok: true; recordCount: number } | { ok: false; error: string } {
  try {
    const raw = localStorage.getItem(AUTO_BACKUP_KEY);
    if (!raw) return { ok: false, error: 'No auto-backup snapshot found yet.' };
    const parsed = JSON.parse(raw) as AutoBackupSnapshot;
    if (!parsed?.state?.store) return { ok: false, error: 'Auto-backup snapshot is invalid.' };
    persistLocalStore(parsed.state);
    return { ok: true, recordCount: parsed.recordCount || 0 };
  } catch {
    return { ok: false, error: 'Failed to read auto-backup snapshot.' };
  }
}

export function getLatestAutoBackupSnapshot(): AutoBackupSnapshot | null {
  try {
    const raw = localStorage.getItem(AUTO_BACKUP_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as AutoBackupSnapshot;
  } catch {
    return null;
  }
}

function persistLocalStore(next: LocalStoreState) {
  cachedState = next;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // ignore storage quota errors
  }
  saveAutoBackupSnapshot(next);
  listeners.forEach((fn) => fn(next));
}

export function mutateLocalStore(updater: (prev: LocalStoreState) => LocalStoreState): LocalStoreState {
  const current = getLocalStoreState();
  const next = updater(current);
  persistLocalStore(next);
  return next;
}

export function resetLocalDemoStore(): LocalStoreState {
  const fresh = createInitialNepalDemoState();
  persistLocalStore(fresh);
  return fresh;
}

export function clearLocalStoreData(): LocalStoreState {
  const current = getLocalStoreState();
  const cleared: LocalStoreState = {
    store: {
      ...current.store,
      vatBillSeq: 0,
      panBillSeq: 0,
      returnSeq: 0,
    },
    products: [],
    serialUnits: [],
    customers: [],
    sales: [],
    salesReturns: [],
    purchases: [],
    suppliers: [],
    payments: [],
  };
  persistLocalStore(cleared);
  return cleared;
}

export function subscribeLocalStore(listener: (state: LocalStoreState) => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function makeLocalId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}
