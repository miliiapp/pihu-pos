import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { User } from 'firebase/auth';
import {
  collection,
  limit,
  onSnapshot,
  orderBy,
  query,
  where,
} from 'firebase/firestore';
import {
  db,
  getDriveAccessToken,
  handleFirestoreError,
  initAuthListener,
  OperationType,
  signInWithGoogle,
  signOutUser,
} from '../lib/firebase';
import {
  clearLocalStoreData,
  getLocalStoreState,
  isLocalStoreId,
  LOCAL_STORE_ID,
  LocalStoreState,
  resetLocalDemoStore,
  subscribeLocalStore,
} from '../lib/localStore';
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

export interface ToastMessage {
  id: number;
  type: 'success' | 'error' | 'info';
  text: string;
}

interface StoreContextValue {
  user: User | null;
  authReady: boolean;
  driveAccessToken: string | null;
  signIn: () => Promise<void>;
  signOut: () => Promise<void>;
  refreshDriveToken: () => Promise<string | null>;

  storageMode: 'local' | 'cloud';
  stores: StoreProfile[];
  store: StoreProfile;
  selectStore: (storeId: string) => void;
  storesLoaded: boolean;
  resetDemoData: () => void;
  clearLocalData: () => void;

  products: Product[];
  serialUnits: SerialUnit[];
  customers: Customer[];
  sales: Sale[];
  salesReturns: SalesReturn[];
  purchases: Purchase[];
  suppliers: Supplier[];
  payments: PaymentRecord[];
  loadingData: boolean;

  isOwner: boolean;
  toast: ToastMessage | null;
  showToast: (text: string, type?: ToastMessage['type']) => void;
}

const StoreContext = createContext<StoreContextValue | null>(null);

const ACTIVE_STORE_KEY = 'pihu_pos_active_store';

export const StoreProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [driveAccessToken, setDriveAccessToken] = useState<string | null>(null);

  // Instant Offline-First Local State (available at 0ms on mount — zero blocking gate!)
  const [localState, setLocalState] = useState<LocalStoreState>(() => getLocalStoreState());

  const [ownedStores, setOwnedStores] = useState<StoreProfile[]>([]);
  const [staffStores, setStaffStores] = useState<StoreProfile[]>([]);
  const [ownedLoaded, setOwnedLoaded] = useState(false);
  const [staffLoaded, setStaffLoaded] = useState(false);
  const [activeStoreId, setActiveStoreId] = useState<string>(() => {
    try {
      return localStorage.getItem(ACTIVE_STORE_KEY) || LOCAL_STORE_ID;
    } catch {
      return LOCAL_STORE_ID;
    }
  });

  const [cloudProducts, setCloudProducts] = useState<Product[]>([]);
  const [cloudSerialUnits, setCloudSerialUnits] = useState<SerialUnit[]>([]);
  const [cloudCustomers, setCloudCustomers] = useState<Customer[]>([]);
  const [cloudSales, setCloudSales] = useState<Sale[]>([]);
  const [cloudSalesReturns, setCloudSalesReturns] = useState<SalesReturn[]>([]);
  const [cloudPurchases, setCloudPurchases] = useState<Purchase[]>([]);
  const [cloudSuppliers, setCloudSuppliers] = useState<Supplier[]>([]);
  const [cloudPayments, setCloudPayments] = useState<PaymentRecord[]>([]);
  const [loadingData, setLoadingData] = useState(false);

  const [toast, setToast] = useState<ToastMessage | null>(null);

  const showToast = useCallback((text: string, type: ToastMessage['type'] = 'success') => {
    const id = Date.now();
    setToast({ id, type, text });
    window.setTimeout(() => {
      setToast((prev) => (prev?.id === id ? null : prev));
    }, 3400);
  }, []);

  // Subscribe to offline local store updates
  useEffect(() => {
    return subscribeLocalStore((next) => setLocalState(next));
  }, []);

  // Background Auth Listener (never blocks the UI from launching offline)
  useEffect(() => {
    const unsub = initAuthListener((u, token) => {
      setUser(u);
      setDriveAccessToken(token);
      setAuthReady(true);
      if (!u) {
        setOwnedStores([]);
        setStaffStores([]);
        setOwnedLoaded(false);
        setStaffLoaded(false);
        setActiveStoreId(LOCAL_STORE_ID);
      }
    });
    return unsub;
  }, []);

  const signIn = useCallback(async () => {
    const result = await signInWithGoogle();
    setUser(result.user);
    setDriveAccessToken(result.accessToken);
  }, []);

  const signOut = useCallback(async () => {
    await signOutUser();
    setUser(null);
    setDriveAccessToken(null);
    setActiveStoreId(LOCAL_STORE_ID);
    try {
      localStorage.setItem(ACTIVE_STORE_KEY, LOCAL_STORE_ID);
    } catch {
      // ignore
    }
    setCloudProducts([]);
    setCloudSerialUnits([]);
    setCloudCustomers([]);
    setCloudSales([]);
    setCloudSalesReturns([]);
    setCloudPurchases([]);
    setCloudSuppliers([]);
    setCloudPayments([]);
    showToast('Switched to Offline Device Mode.', 'info');
  }, [showToast]);

  const refreshDriveToken = useCallback(async (): Promise<string | null> => {
    const existingToken = getDriveAccessToken();
    if (existingToken) {
      setDriveAccessToken(existingToken);
      return existingToken;
    }
    const result = await signInWithGoogle();
    setUser(result.user);
    setDriveAccessToken(result.accessToken);
    return result.accessToken;
  }, []);

  // Discover accessible Cloud Store Workspaces when signed in
  const uid = user?.uid ?? '';
  const userEmailLower = (user?.email ?? '').toLowerCase();

  useEffect(() => {
    if (!authReady || !uid) return;

    const ownerQ = query(collection(db, 'stores'), where('ownerUid', '==', uid), limit(10));
    const unsubOwner = onSnapshot(
      ownerQ,
      (snap) => {
        setOwnedStores(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<StoreProfile, 'id'>) })));
        setOwnedLoaded(true);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'stores')
    );

    let unsubStaff = () => {};
    if (userEmailLower) {
      const staffQ = query(
        collection(db, 'stores'),
        where('staffEmails', 'array-contains', userEmailLower),
        limit(10)
      );
      unsubStaff = onSnapshot(
        staffQ,
        (snap) => {
          setStaffStores(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<StoreProfile, 'id'>) })));
          setStaffLoaded(true);
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'stores')
      );
    } else {
      setStaffLoaded(true);
    }

    return () => {
      unsubOwner();
      unsubStaff();
    };
  }, [authReady, uid, userEmailLower]);

  const cloudStores = useMemo(() => {
    const map = new Map<string, StoreProfile>();
    ownedStores.forEach((s) => map.set(s.id, s));
    staffStores.forEach((s) => {
      if (!map.has(s.id)) map.set(s.id, s);
    });
    return Array.from(map.values());
  }, [ownedStores, staffStores]);

  // Always include Local Offline Store alongside any Cloud Synced Stores
  const stores = useMemo(
    () => [localState.store, ...cloudStores],
    [localState.store, cloudStores]
  );

  const storesLoaded = !user || (ownedLoaded && staffLoaded);

  const store = useMemo(() => {
    const found = stores.find((s) => s.id === activeStoreId);
    return found ?? localState.store;
  }, [stores, activeStoreId, localState.store]);

  const storageMode: 'local' | 'cloud' = isLocalStoreId(store.id) ? 'local' : 'cloud';

  const selectStore = useCallback((storeId: string) => {
    setActiveStoreId(storeId);
    try {
      localStorage.setItem(ACTIVE_STORE_KEY, storeId);
    } catch {
      // ignore storage quota errors
    }
  }, []);

  const resetDemoData = useCallback(() => {
    resetLocalDemoStore();
    showToast('Sample Nepal electronics catalog & bills restored.');
  }, [showToast]);

  const clearLocalData = useCallback(() => {
    clearLocalStoreData();
    showToast('Local offline data cleared. Ready for fresh entries.', 'info');
  }, [showToast]);

  // Subscribe to Cloud Firestore subcollections ONLY when a cloud store is active
  const currentCloudStoreId = storageMode === 'cloud' ? store.id : '';

  useEffect(() => {
    if (!authReady || !uid || !currentCloudStoreId) {
      setLoadingData(false);
      return;
    }

    setLoadingData(true);
    let settled = 0;
    const markSettled = () => {
      settled += 1;
      if (settled >= 3) setLoadingData(false);
    };

    const unsubs = [
      onSnapshot(
        query(collection(db, 'stores', currentCloudStoreId, 'products'), orderBy('name'), limit(500)),
        (snap) => {
          setCloudProducts(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Product, 'id'>) })));
          markSettled();
        },
        (err) => handleFirestoreError(err, OperationType.LIST, `stores/${currentCloudStoreId}/products`)
      ),
      onSnapshot(
        query(collection(db, 'stores', currentCloudStoreId, 'serialUnits'), limit(500)),
        (snap) => {
          setCloudSerialUnits(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<SerialUnit, 'id'>) })));
        },
        (err) => handleFirestoreError(err, OperationType.LIST, `stores/${currentCloudStoreId}/serialUnits`)
      ),
      onSnapshot(
        query(collection(db, 'stores', currentCloudStoreId, 'customers'), orderBy('name'), limit(500)),
        (snap) => {
          setCloudCustomers(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Customer, 'id'>) })));
          markSettled();
        },
        (err) => handleFirestoreError(err, OperationType.LIST, `stores/${currentCloudStoreId}/customers`)
      ),
      onSnapshot(
        query(
          collection(db, 'stores', currentCloudStoreId, 'sales'),
          orderBy('createdAt', 'desc'),
          limit(500)
        ),
        (snap) => {
          setCloudSales(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Sale, 'id'>) })));
          markSettled();
        },
        (err) => handleFirestoreError(err, OperationType.LIST, `stores/${currentCloudStoreId}/sales`)
      ),
      onSnapshot(
        query(
          collection(db, 'stores', currentCloudStoreId, 'salesReturns'),
          orderBy('createdAt', 'desc'),
          limit(300)
        ),
        (snap) => {
          setCloudSalesReturns(
            snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<SalesReturn, 'id'>) }))
          );
        },
        (err) =>
          handleFirestoreError(err, OperationType.LIST, `stores/${currentCloudStoreId}/salesReturns`)
      ),
      onSnapshot(
        query(
          collection(db, 'stores', currentCloudStoreId, 'purchases'),
          orderBy('createdAt', 'desc'),
          limit(400)
        ),
        (snap) => {
          setCloudPurchases(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Purchase, 'id'>) })));
        },
        (err) => handleFirestoreError(err, OperationType.LIST, `stores/${currentCloudStoreId}/purchases`)
      ),
      onSnapshot(
        query(collection(db, 'stores', currentCloudStoreId, 'suppliers'), orderBy('name'), limit(200)),
        (snap) => {
          setCloudSuppliers(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Supplier, 'id'>) })));
        },
        (err) => handleFirestoreError(err, OperationType.LIST, `stores/${currentCloudStoreId}/suppliers`)
      ),
      onSnapshot(
        query(
          collection(db, 'stores', currentCloudStoreId, 'payments'),
          orderBy('createdAt', 'desc'),
          limit(400)
        ),
        (snap) => {
          setCloudPayments(
            snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<PaymentRecord, 'id'>) }))
          );
        },
        (err) => handleFirestoreError(err, OperationType.LIST, `stores/${currentCloudStoreId}/payments`)
      ),
    ];

    return () => {
      unsubs.forEach((u) => u());
    };
  }, [authReady, uid, currentCloudStoreId]);

  const isOwner = storageMode === 'local' ? true : Boolean(user && store.ownerUid === user.uid);

  const value: StoreContextValue = {
    user,
    authReady,
    driveAccessToken,
    signIn,
    signOut,
    refreshDriveToken,
    storageMode,
    stores,
    store,
    selectStore,
    storesLoaded,
    resetDemoData,
    clearLocalData,
    products: storageMode === 'local' ? localState.products : cloudProducts,
    serialUnits: storageMode === 'local' ? localState.serialUnits : cloudSerialUnits,
    customers: storageMode === 'local' ? localState.customers : cloudCustomers,
    sales: storageMode === 'local' ? localState.sales : cloudSales,
    salesReturns: storageMode === 'local' ? localState.salesReturns : cloudSalesReturns,
    purchases: storageMode === 'local' ? localState.purchases : cloudPurchases,
    suppliers: storageMode === 'local' ? localState.suppliers : cloudSuppliers,
    payments: storageMode === 'local' ? localState.payments : cloudPayments,
    loadingData,
    isOwner,
    toast,
    showToast,
  };

  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>;
};

export function useStore(): StoreContextValue {
  const ctx = useContext(StoreContext);
  if (!ctx) throw new Error('useStore must be used inside StoreProvider');
  return ctx;
}
