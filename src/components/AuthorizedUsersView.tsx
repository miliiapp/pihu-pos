import React, { useState } from 'react';
import {
  ArrowLeft,
  KeyRound,
  Lock,
  Plus,
  ShieldCheck,
  Trash2,
  UserCheck,
  UserX,
} from 'lucide-react';
import { useStore } from '../context/StoreContext';
import {
  addAuthorizedUser,
  AuthorizedUser,
  AuthSession,
  getAuthorizedUsers,
  normalizePhone,
  removeAuthorizedUser,
  toggleAuthorizedUserActive,
  updateAuthorizedUserPin,
  UserRole,
} from '../lib/authStore';

interface AuthorizedUsersViewProps {
  authSession: AuthSession;
  onBack: () => void;
  onLogout: () => void;
}

export const AuthorizedUsersView: React.FC<AuthorizedUsersViewProps> = ({
  authSession,
  onBack,
  onLogout,
}) => {
  const { showToast } = useStore();
  const [users, setUsers] = useState<AuthorizedUser[]>(() => getAuthorizedUsers());

  // Add User Form (Owner only)
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [pin, setPin] = useState('');
  const [role, setRole] = useState<UserRole>('staff');

  // Change / Reset PIN State
  const [editingPinUserId, setEditingPinUserId] = useState<string | null>(null);
  const [newPin, setNewPin] = useState('');

  const isOwnerRole = authSession.role === 'owner';

  const refreshUsers = () => {
    setUsers(getAuthorizedUsers());
  };

  const handleAddUser = (e: React.FormEvent) => {
    e.preventDefault();
    const res = addAuthorizedUser({ name, phone, pin, role });
    if (!res.ok) {
      showToast(res.error, 'error');
      return;
    }
    showToast(`Authorized ${res.user.name} (${res.user.phone}).`);
    setName('');
    setPhone('');
    setPin('');
    setRole('staff');
    refreshUsers();
  };

  const handleSavePin = (userId: string) => {
    const res = updateAuthorizedUserPin(userId, newPin);
    if (!res.ok) {
      showToast(res.error, 'error');
      return;
    }
    showToast('4-digit PIN updated.');
    setEditingPinUserId(null);
    setNewPin('');
    refreshUsers();
  };

  const handleToggleActive = (u: AuthorizedUser) => {
    const res = toggleAuthorizedUserActive(u.id);
    if (!res.ok) {
      showToast(res.error, 'error');
      return;
    }
    showToast(`${u.name} ${u.active ? 'disabled' : 'enabled'}.`);
    refreshUsers();
  };

  const handleRemoveUser = (u: AuthorizedUser) => {
    const res = removeAuthorizedUser(u.id);
    if (!res.ok) {
      showToast(res.error, 'error');
      return;
    }
    showToast(`Removed ${u.name}.`);
    refreshUsers();
  };

  return (
    <div className="space-y-5 max-w-2xl">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onBack}
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 hover:bg-slate-100"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <div>
            <h1 className="text-xl font-bold text-slate-900">Authorized Users &amp; PINs</h1>
            <p className="text-xs text-slate-500">
              Only authorized phone numbers and 4-digit PINs can access PIHU POS
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={onLogout}
          className="min-h-[38px] px-3 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 inline-flex items-center gap-1.5 shrink-0"
        >
          <Lock className="w-3.5 h-3.5" />
          Lock POS
        </button>
      </div>

      {isOwnerRole ? (
        <>
          {/* Add Authorized User Form */}
          <form
            onSubmit={handleAddUser}
            className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4"
          >
            <div className="flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-blue-700" />
              <h2 className="text-sm font-bold text-slate-900">Add Authorized User</h2>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Full Name</label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g., Ramesh Thapa"
                  className="w-full min-h-[44px] rounded-xl border border-slate-300 px-3.5 text-sm focus:border-blue-600 focus:outline-none"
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
                  required
                  value={phone}
                  onChange={(e) => setPhone(normalizePhone(e.target.value).slice(0, 10))}
                  placeholder="98XXXXXXXX"
                  className="w-full min-h-[44px] rounded-xl border border-slate-300 px-3.5 font-numeric text-sm focus:border-blue-600 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">4-Digit PIN</label>
                <input
                  type="password"
                  inputMode="numeric"
                  pattern="\d{4}"
                  maxLength={4}
                  required
                  value={pin}
                  onChange={(e) => setPin(e.target.value.replace(/\D/g, '').slice(0, 4))}
                  placeholder="••••"
                  className="w-full min-h-[44px] rounded-xl border border-slate-300 px-3.5 font-numeric text-sm tracking-[0.35em] focus:border-blue-600 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Role</label>
                <select
                  value={role}
                  onChange={(e) => setRole(e.target.value as UserRole)}
                  className="w-full min-h-[44px] rounded-xl border border-slate-300 bg-white px-3 text-sm focus:border-blue-600 focus:outline-none"
                >
                  <option value="staff">Counter Staff</option>
                  <option value="owner">Owner (Full Access)</option>
                </select>
              </div>
            </div>

            <button
              type="submit"
              className="w-full sm:w-auto min-h-[44px] px-5 rounded-xl bg-blue-700 text-sm font-semibold text-white hover:bg-blue-800 inline-flex items-center justify-center gap-2"
            >
              <Plus className="w-4 h-4" />
              Authorize User
            </button>
          </form>

          {/* Existing Authorized Users List */}
          <div className="bg-white border border-slate-200 rounded-2xl divide-y divide-slate-100 overflow-hidden">
            {users.map((u) => {
              const isSelf = u.id === authSession.userId;
              const isEditingPin = editingPinUserId === u.id;

              return (
                <div key={u.id} className="p-4 space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-sm font-bold text-slate-900">{u.name}</span>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wide ${
                            u.role === 'owner'
                              ? 'bg-blue-50 text-blue-700 border border-blue-200'
                              : 'bg-slate-100 text-slate-700 border border-slate-200'
                          }`}
                        >
                          {u.role}
                        </span>
                        {!u.active && (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase bg-red-50 text-red-700 border border-red-200">
                            Disabled
                          </span>
                        )}
                        {isSelf && (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                            You
                          </span>
                        )}
                      </div>
                      <div className="text-xs font-numeric text-slate-500 mt-0.5">{u.phone}</div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingPinUserId(isEditingPin ? null : u.id);
                          setNewPin('');
                        }}
                        title="Change 4-digit PIN"
                        className="min-h-[36px] px-2.5 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 inline-flex items-center gap-1"
                      >
                        <KeyRound className="w-3.5 h-3.5" />
                        PIN
                      </button>

                      {!isSelf && (
                        <>
                          <button
                            type="button"
                            onClick={() => handleToggleActive(u)}
                            title={u.active ? 'Disable user' : 'Enable user'}
                            className="min-h-[36px] min-w-[36px] rounded-lg border border-slate-200 bg-white flex items-center justify-center text-slate-600 hover:bg-slate-50"
                          >
                            {u.active ? (
                              <UserX className="w-3.5 h-3.5 text-amber-600" />
                            ) : (
                              <UserCheck className="w-3.5 h-3.5 text-emerald-600" />
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={() => handleRemoveUser(u)}
                            title="Remove user"
                            className="min-h-[36px] min-w-[36px] rounded-lg border border-red-200 bg-red-50 flex items-center justify-center text-red-600 hover:bg-red-100"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </>
                      )}
                    </div>
                  </div>

                  {isEditingPin && (
                    <div className="flex items-center gap-2 pt-1">
                      <input
                        type="password"
                        inputMode="numeric"
                        maxLength={4}
                        value={newPin}
                        onChange={(e) => setNewPin(e.target.value.replace(/\D/g, '').slice(0, 4))}
                        placeholder="New 4-digit PIN"
                        className="flex-1 min-h-[40px] rounded-xl border border-slate-300 px-3 font-numeric text-sm tracking-[0.25em] focus:border-blue-600 focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => handleSavePin(u.id)}
                        className="min-h-[40px] px-4 rounded-xl bg-blue-700 text-xs font-semibold text-white hover:bg-blue-800"
                      >
                        Save PIN
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </>
      ) : (
        <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
          <div>
            <div className="text-sm font-bold text-slate-900">{authSession.name}</div>
            <div className="text-xs font-numeric text-slate-500 mt-0.5">
              {authSession.phone} · Counter Staff
            </div>
          </div>

          <div className="pt-3 border-t border-slate-100 space-y-2">
            <label className="block text-xs font-semibold text-slate-700">
              Change My 4-Digit PIN
            </label>
            <div className="flex items-center gap-2">
              <input
                type="password"
                inputMode="numeric"
                maxLength={4}
                value={newPin}
                onChange={(e) => setNewPin(e.target.value.replace(/\D/g, '').slice(0, 4))}
                placeholder="New 4-digit PIN"
                className="flex-1 min-h-[42px] rounded-xl border border-slate-300 px-3.5 font-numeric text-sm tracking-[0.25em] focus:border-blue-600 focus:outline-none"
              />
              <button
                type="button"
                onClick={() => handleSavePin(authSession.userId)}
                className="min-h-[42px] px-4 rounded-xl bg-blue-700 text-xs font-semibold text-white hover:bg-blue-800"
              >
                Update PIN
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
