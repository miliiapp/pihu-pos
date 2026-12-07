export type UserRole = 'owner' | 'staff';

export interface AuthorizedUser {
  id: string;
  name: string;
  phone: string;
  pinHash: string;
  role: UserRole;
  active: boolean;
  isDefault?: boolean;
  createdAt: string;
}

export interface AuthSession {
  userId: string;
  name: string;
  phone: string;
  role: UserRole;
  loggedInAt: string;
}

const USERS_STORAGE_KEY = 'pihu_pos_authorized_users_v1';
const SESSION_STORAGE_KEY = 'pihu_pos_auth_session_v1';
const LOCKOUT_STORAGE_KEY = 'pihu_pos_auth_lockout_v1';

const MAX_FAILED_ATTEMPTS = 5;
const LOCKOUT_MS = 30_000;

interface LockoutState {
  attempts: number;
  lockedUntil: number;
}

/**
 * Normalizes a phone number by removing formatting characters and leading Nepal country code (+977 / 977).
 */
export function normalizePhone(raw: string): string {
  const digits = raw.replace(/\D/g, '');
  if (digits.startsWith('977') && digits.length > 10) {
    return digits.slice(3);
  }
  return digits;
}

export function isValidTenDigitPhone(raw: string): boolean {
  return /^\d{10}$/.test(normalizePhone(raw));
}

export function isValidPin(pin: string): boolean {
  return /^\d{4}$/.test(pin);
}

/**
 * Deterministic salted hash that works on both HTTPS and local HTTP LAN origins.
 */
function hashPin(normalizedPhone: string, pin: string): string {
  const input = `pihu_pos::${normalizedPhone}::${pin}::nepal_v1`;
  let h1 = 0x811c9dc5;
  let h2 = 0x01000193;
  for (let i = 0; i < input.length; i++) {
    const ch = input.charCodeAt(i);
    h1 ^= ch;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= ch + ((i + 1) * 31);
    h2 = Math.imul(h2, 0x85ebca6b);
  }
  return `${(h1 >>> 0).toString(16).padStart(8, '0')}${(h2 >>> 0).toString(16).padStart(8, '0')}`;
}

function parseEnvUsers(): AuthorizedUser[] {
  try {
    const raw = import.meta.env.VITE_AUTHORIZED_USERS;
    if (!raw || typeof raw !== 'string') return [];
    const parsed = JSON.parse(raw) as Array<{
      name?: string;
      phone: string;
      pin: string;
      role?: UserRole;
    }>;
    if (!Array.isArray(parsed)) return [];
    const now = new Date().toISOString();
    return parsed
      .map((entry, idx): AuthorizedUser | null => {
        const phone = normalizePhone(String(entry.phone || ''));
        const pin = String(entry.pin || '').trim();
        if (!isValidTenDigitPhone(phone) || !isValidPin(pin)) return null;
        return {
          id: `env-user-${idx + 1}`,
          name: (entry.name || (entry.role === 'owner' ? 'Store Owner' : `Staff ${idx + 1}`)).trim(),
          phone,
          pinHash: hashPin(phone, pin),
          role: entry.role === 'staff' ? 'staff' : 'owner',
          active: true,
          createdAt: now,
        };
      })
      .filter((u): u is AuthorizedUser => u !== null);
  } catch {
    return [];
  }
}

function seedInitialUsers(): AuthorizedUser[] {
  const envUsers = parseEnvUsers();
  if (envUsers.length > 0) {
    saveAuthorizedUsers(envUsers);
    return envUsers;
  }

  const defaultPhone = '9800000000';
  const defaultUser: AuthorizedUser = {
    id: 'owner-default',
    name: 'Store Owner',
    phone: defaultPhone,
    pinHash: hashPin(defaultPhone, '1234'),
    role: 'owner',
    active: true,
    isDefault: true,
    createdAt: new Date().toISOString(),
  };
  saveAuthorizedUsers([defaultUser]);
  return [defaultUser];
}

export function getAuthorizedUsers(): AuthorizedUser[] {
  try {
    const raw = localStorage.getItem(USERS_STORAGE_KEY);
    if (!raw) {
      return seedInitialUsers();
    }
    const parsed = JSON.parse(raw) as AuthorizedUser[];
    if (!Array.isArray(parsed) || parsed.length === 0) {
      return seedInitialUsers();
    }
    return parsed;
  } catch {
    return seedInitialUsers();
  }
}

function saveAuthorizedUsers(users: AuthorizedUser[]): void {
  try {
    localStorage.setItem(USERS_STORAGE_KEY, JSON.stringify(users));
  } catch {
    // Ignore storage quota errors
  }
}

export function hasOnlyDefaultUser(): boolean {
  const users = getAuthorizedUsers();
  return users.length === 1 && Boolean(users[0]?.isDefault);
}

export function getCurrentSession(): AuthSession | null {
  try {
    const raw = localStorage.getItem(SESSION_STORAGE_KEY);
    if (!raw) return null;
    const session = JSON.parse(raw) as AuthSession;
    if (!session?.userId || !session?.phone) return null;
    const users = getAuthorizedUsers();
    const matched = users.find((u) => u.id === session.userId && u.active);
    if (!matched) {
      localStorage.removeItem(SESSION_STORAGE_KEY);
      return null;
    }
    return {
      ...session,
      name: matched.name,
      role: matched.role,
    };
  } catch {
    return null;
  }
}

function getLockoutState(): LockoutState {
  try {
    const raw = sessionStorage.getItem(LOCKOUT_STORAGE_KEY);
    if (!raw) return { attempts: 0, lockedUntil: 0 };
    const parsed = JSON.parse(raw) as LockoutState;
    return {
      attempts: Number(parsed.attempts) || 0,
      lockedUntil: Number(parsed.lockedUntil) || 0,
    };
  } catch {
    return { attempts: 0, lockedUntil: 0 };
  }
}

function saveLockoutState(state: LockoutState): void {
  try {
    sessionStorage.setItem(LOCKOUT_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore
  }
}

export function getRemainingLockoutSeconds(): number {
  const state = getLockoutState();
  const remaining = state.lockedUntil - Date.now();
  return remaining > 0 ? Math.ceil(remaining / 1000) : 0;
}

export function loginWithPhonePin(
  rawPhone: string,
  pin: string
): { ok: true; session: AuthSession } | { ok: false; error: string; lockoutSeconds?: number } {
  const lockoutSec = getRemainingLockoutSeconds();
  if (lockoutSec > 0) {
    return {
      ok: false,
      error: `Too many failed attempts. Try again in ${lockoutSec}s.`,
      lockoutSeconds: lockoutSec,
    };
  }

  const phone = normalizePhone(rawPhone);
  if (!isValidTenDigitPhone(phone)) {
    return { ok: false, error: 'Enter a valid 10-digit mobile number.' };
  }
  if (!isValidPin(pin)) {
    return { ok: false, error: 'Enter your 4-digit numeric PIN.' };
  }

  const users = getAuthorizedUsers();
  const matched = users.find((u) => u.phone === phone);
  const pinMatches = matched ? matched.pinHash === hashPin(phone, pin) : false;

  if (!matched || !pinMatches) {
    const prev = getLockoutState();
    const attempts = prev.attempts + 1;
    if (attempts >= MAX_FAILED_ATTEMPTS) {
      saveLockoutState({ attempts: 0, lockedUntil: Date.now() + LOCKOUT_MS });
      return {
        ok: false,
        error: 'Too many failed attempts. Locked for 30 seconds.',
        lockoutSeconds: Math.ceil(LOCKOUT_MS / 1000),
      };
    }
    saveLockoutState({ attempts, lockedUntil: 0 });
    return {
      ok: false,
      error: !matched
        ? 'This phone number is not authorized to access PIHU POS.'
        : `Incorrect 4-digit PIN. (${MAX_FAILED_ATTEMPTS - attempts} attempts left)`,
    };
  }

  if (!matched.active) {
    return { ok: false, error: 'This account is disabled. Contact the store owner.' };
  }

  saveLockoutState({ attempts: 0, lockedUntil: 0 });
  const session: AuthSession = {
    userId: matched.id,
    name: matched.name,
    phone: matched.phone,
    role: matched.role,
    loggedInAt: new Date().toISOString(),
  };

  try {
    localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(session));
  } catch {
    // Ignore
  }

  return { ok: true, session };
}

export function logoutSession(): void {
  try {
    localStorage.removeItem(SESSION_STORAGE_KEY);
  } catch {
    // Ignore
  }
}

export function addAuthorizedUser(input: {
  name: string;
  phone: string;
  pin: string;
  role: UserRole;
}): { ok: true; user: AuthorizedUser } | { ok: false; error: string } {
  const name = input.name.trim();
  const phone = normalizePhone(input.phone);
  const pin = input.pin.trim();

  if (!name) return { ok: false, error: 'Name is required.' };
  if (!isValidTenDigitPhone(phone)) return { ok: false, error: 'Enter a valid 10-digit mobile number.' };
  if (!isValidPin(pin)) return { ok: false, error: 'PIN must be exactly 4 digits.' };

  const users = getAuthorizedUsers();
  if (users.some((u) => u.phone === phone)) {
    return { ok: false, error: 'An authorized user with this phone number already exists.' };
  }

  const newUser: AuthorizedUser = {
    id: `user-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    name,
    phone,
    pinHash: hashPin(phone, pin),
    role: input.role,
    active: true,
    createdAt: new Date().toISOString(),
  };

  // Clear default flag once owner adds a custom user
  const updated = [...users.map((u) => ({ ...u, isDefault: false })), newUser];
  saveAuthorizedUsers(updated);
  return { ok: true, user: newUser };
}

export function updateAuthorizedUserPin(
  userId: string,
  newPin: string
): { ok: true } | { ok: false; error: string } {
  const pin = newPin.trim();
  if (!isValidPin(pin)) {
    return { ok: false, error: 'PIN must be exactly 4 digits.' };
  }

  const users = getAuthorizedUsers();
  const target = users.find((u) => u.id === userId);
  if (!target) {
    return { ok: false, error: 'User not found.' };
  }

  const updated = users.map((u) =>
    u.id === userId
      ? { ...u, pinHash: hashPin(u.phone, pin), isDefault: false }
      : u
  );
  saveAuthorizedUsers(updated);
  return { ok: true };
}

export function toggleAuthorizedUserActive(
  userId: string
): { ok: true } | { ok: false; error: string } {
  const users = getAuthorizedUsers();
  const target = users.find((u) => u.id === userId);
  if (!target) return { ok: false, error: 'User not found.' };

  if (target.active && target.role === 'owner') {
    const activeOwners = users.filter((u) => u.role === 'owner' && u.active);
    if (activeOwners.length <= 1) {
      return { ok: false, error: 'Cannot disable the last active owner account.' };
    }
  }

  const updated = users.map((u) => (u.id === userId ? { ...u, active: !u.active } : u));
  saveAuthorizedUsers(updated);
  return { ok: true };
}

export function removeAuthorizedUser(
  userId: string
): { ok: true } | { ok: false; error: string } {
  const users = getAuthorizedUsers();
  const target = users.find((u) => u.id === userId);
  if (!target) return { ok: false, error: 'User not found.' };

  if (target.role === 'owner') {
    const activeOwners = users.filter((u) => u.role === 'owner' && u.active);
    if (activeOwners.length <= 1 && target.active) {
      return { ok: false, error: 'Cannot remove the last active owner account.' };
    }
  }

  saveAuthorizedUsers(users.filter((u) => u.id !== userId));
  return { ok: true };
}
