'use client';

import { createContext, ReactNode, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { Associate, Bar, Case, LogEntry, User } from './types';
import { LIVE, backend, resetLocal } from './backend';

interface Store {
  ready: boolean;
  authed: boolean;
  currentUser: User | null;
  users: User[];
  cases: Case[];
  visibleCases: Case[];
  selectedBar: Bar;
  setSelectedBar(bar: Bar): void;
  getCasesByBar(bar: Bar): Case[];
  assoc: Associate[];
  phone: string;
  log: LogEntry[];
  dlg: { open: boolean; c: Case | null; mode: 'edit' | 'view' };
  passDlgOpen: boolean;
  signIn(identifier: string, password: string): Promise<string | null>;
  signOut(): Promise<void>;
  openCase(c: Case | null): void;
  viewCase(c: Case): void;
  closeCase(): void;
  openPassDlg(): void;
  closePassDlg(): void;
  changePassword(newPass: string, oldPass?: string): Promise<string | null>;
  addUser(u: Omit<User, 'id' | 'createdAt'>): Promise<string | null>;
  updateUser(u: User): Promise<string | null>;
  deleteUser(id: string): Promise<string | null>;
  saveCase(c: Case, options?: { keepOpen?: boolean }): Promise<Case | null>;
  deleteCase(id: string): Promise<void>;
  addAssociate(name: string, phone: string): Promise<Associate | null>;
  removeAssociate(id: string): Promise<void>;
  setPhone(p: string): Promise<void>;
  simulateSend(entries: LogEntry[]): Promise<void>;
  resetDemo(): Promise<void>;
  toast(m: string): void;
  showUndoToast(message: string, onUndo: () => void): void;
  clearUndoToast(): void;
  scheduleUndoableAction(message: string, onCommit: () => void, onUndo: () => void): boolean;
}

const Ctx = createContext<Store | null>(null);
export const useStore = () => {
  const s = useContext(Ctx);
  if (!s) throw new Error('useStore must be used inside StoreProvider');
  return s;
};

const AUTH_KEY = 'glc-next-demo-auth';
const USER_KEY = 'glc-current-user-id';
const LOGOUT_SIGNAL_KEY = 'glc-session-logout';

export function StoreProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const [authed, setAuthed] = useState(false);
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [users, setUsers] = useState<User[]>([]);
  const [cases, setCases] = useState<Case[]>([]);
  const [selectedBar, setSelectedBarState] = useState<Bar>('Layyah');
  const [assoc, setAssoc] = useState<Associate[]>([]);
  const [phone, setPhoneState] = useState('');
  const [log, setLog] = useState<LogEntry[]>([]);
  const [dlg, setDlg] = useState<{ open: boolean; c: Case | null; mode: 'edit' | 'view' }>({
    open: false,
    c: null,
    mode: 'edit',
  });
  const [passDlgOpen, setPassDlgOpen] = useState(false);
  const [msg, setMsg] = useState('');
  const [undoNotice, setUndoNotice] = useState<{ message: string; onUndo: () => void } | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>();
  const undoTimer = useRef<ReturnType<typeof setTimeout>>();
  const pendingCaseDeletes = useRef(new Map<string, {
    timer: ReturnType<typeof setTimeout>;
    restore: () => void;
  }>());
  const pendingUndoAction = useRef<{ timer: ReturnType<typeof setTimeout> } | null>(null);

  const toast = useCallback((m: string) => {
    setMsg(m);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setMsg(''), 2400);
  }, []);

  const clearUndoToast = useCallback(() => {
    clearTimeout(undoTimer.current);
    undoTimer.current = undefined;
    setUndoNotice(null);
  }, []);

  const showUndoToast = useCallback((message: string, onUndo: () => void) => {
    clearTimeout(undoTimer.current);
    setUndoNotice({ message, onUndo });
    undoTimer.current = setTimeout(() => {
      undoTimer.current = undefined;
      setUndoNotice(null);
    }, 5000);
  }, []);

  const scheduleUndoableAction = useCallback((message: string, onCommit: () => void, onUndo: () => void) => {
    if (pendingCaseDeletes.current.size > 0 || pendingUndoAction.current) {
      toast('Undo or wait for the pending deletion before approving another deletion.');
      return false;
    }

    const pending = {
      timer: setTimeout(() => {
        if (pendingUndoAction.current !== pending) return;
        pendingUndoAction.current = null;
        clearUndoToast();
        onCommit();
      }, 5000),
    };
    pendingUndoAction.current = pending;
    showUndoToast(message, () => {
      if (pendingUndoAction.current !== pending) return;
      clearTimeout(pending.timer);
      pendingUndoAction.current = null;
      clearUndoToast();
      onUndo();
    });
    return true;
  }, [clearUndoToast, showUndoToast, toast]);

  useEffect(() => () => {
    clearTimeout(timer.current);
    clearTimeout(undoTimer.current);
    pendingCaseDeletes.current.forEach((pending) => clearTimeout(pending.timer));
    pendingCaseDeletes.current.clear();
    if (pendingUndoAction.current) clearTimeout(pendingUndoAction.current.timer);
    pendingUndoAction.current = null;
  }, []);

  const refresh = useCallback(async () => {
    try {
      const d = await backend.load();
      setCases(d.cases.filter((item) => !pendingCaseDeletes.current.has(item.id)));
      setAssoc(d.assoc);
      setUsers(d.users);
      setPhoneState(d.phone);
      setLog(d.log);

      if (LIVE) return;

      const storedUid = typeof window !== 'undefined' ? localStorage.getItem(USER_KEY) : null;
      if (storedUid) {
        const found = d.users.find((u) => u.id === storedUid);
        if (found) {
          setCurrentUser(found);
          setAuthed(true);
        } else {
          setCurrentUser(null);
          setAuthed(false);
        }
      } else if (typeof window !== 'undefined' && localStorage.getItem(AUTH_KEY) === '1') {
        const defAdmin = d.users.find((u) => u.role === 'superadmin') || null;
        setCurrentUser(defAdmin);
        if (defAdmin) {
          localStorage.setItem(USER_KEY, defAdmin.id);
          setAuthed(true);
        } else {
          setAuthed(false);
        }
      }
    } catch (e) {
      toast('Could not load data: ' + (e as Error).message);
    }
  }, [toast]);

  useEffect(() => {
    if (!LIVE || !authed) return;
    const interval = setInterval(() => { void refresh(); }, 15000);
    return () => clearInterval(interval);
  }, [authed, refresh]);

  // Session initialization
  useEffect(() => {
    async function init() {
      try {
        if (!LIVE && process.env.NODE_ENV === 'production') {
          setReady(true);
          return;
        }
        if (LIVE) {
          const me = await fetch('/api/auth/me', { credentials: 'include' });
          const body = await me.json().catch(() => null) as { user?: User | null } | null;
          if (body?.user) {
            setCurrentUser(body.user);
            setAuthed(true);
            try {
              const live = await backend.load();
              setCases(live.cases);
              setAssoc(live.assoc);
              setUsers(live.users);
              setPhoneState(live.phone);
              setLog(live.log);
            } catch (e) {
              console.error(e);
            }
          } else {
            setCurrentUser(null);
            setAuthed(false);
          }
        } else {
          const d = await backend.load();
          setCases(d.cases);
          setAssoc(d.assoc);
          setUsers(d.users);
          setPhoneState(d.phone);
          setLog(d.log);
          const storedUid = localStorage.getItem(USER_KEY);
          if (storedUid) {
            const u = d.users.find((x) => x.id === storedUid);
            if (u) {
              setCurrentUser(u);
              setAuthed(true);
            } else {
              setCurrentUser(null);
              setAuthed(false);
            }
          } else if (localStorage.getItem(AUTH_KEY) === '1') {
            const defAdmin = d.users.find((u) => u.role === 'superadmin') || null;
            setCurrentUser(defAdmin);
            setAuthed(!!defAdmin);
          }
        }
      } catch (e) {
        console.error(e);
      } finally {
        setReady(true);
      }
    }

    init();
  }, []);

  useEffect(() => {
    function handleStorage(event: StorageEvent) {
      if (event.key !== LOGOUT_SIGNAL_KEY) return;
      setAuthed(false);
      setCurrentUser(null);
    }

    window.addEventListener('storage', handleStorage);
    return () => window.removeEventListener('storage', handleStorage);
  }, []);

  const run = useCallback(async (fn: () => Promise<void>) => {
    try { await fn(); } catch (e) { toast((e as Error).message); }
  }, [toast]);

  // Cases filtered by role and authorization
  const roleCases = useMemo(() => {
    if (!currentUser) return cases;
    if (currentUser.role === 'superadmin') return cases;
    if (currentUser.role === 'associate') {
      const assocId = currentUser.associateId;
      if (!assocId) return [];
      return cases.filter((c) => c.assoc.includes(assocId));
    }
    return cases;
  }, [cases, currentUser]);

  const getCasesByBar = useCallback((bar: Bar) =>
    roleCases.filter((c) => c.bar === bar), [roleCases]);
  const visibleCases = useMemo(() => getCasesByBar(selectedBar), [getCasesByBar, selectedBar]);
  const setSelectedBar = useCallback((bar: Bar) => setSelectedBarState(bar), []);
  const signOut = useCallback(async () => {
    if (LIVE) {
      const response = await fetch('/api/auth/logout', { method: 'POST', credentials: 'include' });
      if (!response.ok) throw new Error('Could not securely end the CRM session.');
    }

    try {
      localStorage.removeItem(AUTH_KEY);
      localStorage.removeItem(USER_KEY);
    } catch (error) {
      console.error('Unable to clear local CRM credentials.', error);
      if (!LIVE) throw new Error('Could not securely clear the local CRM session.');
    }

    try {
      localStorage.setItem(LOGOUT_SIGNAL_KEY, `${Date.now()}-${Math.random()}`);
      localStorage.removeItem(LOGOUT_SIGNAL_KEY);
    } catch (error) {
      console.error('Unable to notify other tabs that the CRM session ended.', error);
    }

    setAuthed(false);
    setCurrentUser(null);
  }, []);

  const value = useMemo<Store>(() => ({
    ready,
    authed,
    currentUser,
    users,
    cases,
    visibleCases,
    selectedBar,
    setSelectedBar,
    getCasesByBar,
    assoc,
    phone,
    log,
    dlg,
    passDlgOpen,

    async signIn(identifier: string, password: string) {
      if (!LIVE && process.env.NODE_ENV === 'production') {
        return 'Cloudflare D1 is not configured. Contact the site administrator.';
      }
      if (LIVE) {
        const res = await fetch('/api/auth/login', {
          method: 'POST',
          credentials: 'include',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ identifier, password }),
        });
        const body = await res.json().catch(() => null) as { error?: unknown; user?: User } | null;
        if (!res.ok) return typeof body?.error === 'string' ? body.error : 'Could not sign in.';
        if (!body?.user) return 'Could not sign in.';
        setCurrentUser(body.user);
        setAuthed(true);
        await refresh();
        return null;
      }

      const idTrim = identifier.trim().toLowerCase();
      let userPool = users;
      if (!userPool.length) {
        const d = await backend.load();
        userPool = d.users;
        setUsers(d.users);
      }

      const match = userPool.find(
        (u) => u.username.toLowerCase() === idTrim || u.email.toLowerCase() === idTrim
      );

      if (!match) {
        return 'No user found with that username or email.';
      }

      const localDemoAccount = process.env.NODE_ENV === 'development' && !match.password && Boolean(password);
      if (!localDemoAccount && match.password !== password) {
        return 'Incorrect password.';
      }

      try {
        localStorage.setItem(AUTH_KEY, '1');
        localStorage.setItem(USER_KEY, match.id);
      } catch {}

      setCurrentUser(match);
      setAuthed(true);
      return null;
    },

    signOut,

    openCase: (c) => {
      // Authorization check for associates
      if (c && currentUser?.role === 'associate') {
        const aId = currentUser.associateId;
        if (!aId || !c.assoc.includes(aId)) {
          toast('You are not authorized to view or edit this case.');
          return;
        }
      }
      setDlg({ open: true, c, mode: 'edit' });
    },

    viewCase: (c) => {
      if (currentUser?.role === 'associate') {
        const aId = currentUser.associateId;
        if (!aId || !c.assoc.includes(aId)) {
          toast('You are not authorized to view this case.');
          return;
        }
      }
      setDlg({ open: true, c, mode: 'view' });
    },

    closeCase: () => setDlg((current) => ({ ...current, open: false, c: null })),
    openPassDlg: () => setPassDlgOpen(true),
    closePassDlg: () => setPassDlgOpen(false),

    async changePassword(newPass: string, oldPass?: string) {
      if (!currentUser) return 'Not signed in';
      if (!LIVE && oldPass && oldPass !== currentUser.password) {
        return 'Current password does not match.';
      }
      if (newPass.trim().length < 8 || newPass.length > 256) {
        return 'New password must be 8-256 characters long.';
      }

      try {
        await backend.updatePassword(currentUser.id, newPass, oldPass);
        const updated = LIVE ? currentUser : { ...currentUser, password: newPass };
        setCurrentUser(updated);
        setUsers((prev) => prev.map((u) => (u.id === currentUser.id ? updated : u)));
        toast('Password updated successfully');
        setPassDlgOpen(false);
        return null;
      } catch (e) {
        return (e as Error).message;
      }
    },

    async addUser(u) {
      const usernameLower = u.username.trim().toLowerCase();
      if (users.some((x) => x.username.toLowerCase() === usernameLower)) {
        toast('A user with that username already exists.');
        return 'A user with that username already exists.';
      }
      try {
        const saved = await backend.saveUser({
          ...u,
          id: '',
          createdAt: new Date().toISOString().split('T')[0],
        });
        setUsers((prev) => [...prev, saved]);
        toast('User created successfully');
        return null;
      } catch (e) {
        const m = (e as Error).message;
        toast(m);
        return m;
      }
    },

    async updateUser(u) {
      try {
        const saved = await backend.saveUser(u);
        setUsers((prev) => prev.map((x) => (x.id === saved.id ? saved : x)));
        if (currentUser && currentUser.id === saved.id) {
          setCurrentUser(saved);
        }
        toast('User updated successfully');
        return null;
      } catch (e) {
        const m = (e as Error).message;
        toast(m);
        return m;
      }
    },

    async deleteUser(id: string) {
      const target = users.find((u) => u.id === id);
      if (target?.username === 'superadmin' || target?.role === 'superadmin') {
        toast('Cannot delete the main Super Admin account.');
        return 'Cannot delete the main Super Admin account.';
      }
      if (currentUser && currentUser.id === id) {
        toast('Cannot delete the currently signed in account.');
        return 'Cannot delete the currently signed in account.';
      }
      try {
        await backend.deleteUser(id);
        setUsers((prev) => prev.filter((u) => u.id !== id));
        toast('User deleted');
        return null;
      } catch (e) {
        const m = (e as Error).message;
        toast(m);
        return m;
      }
    },

    saveCase: async (c, options) => {
      // If associate is saving a case, ensure their associate ID is attached
      let caseToSave = c;
      if (currentUser?.role === 'associate' && currentUser.associateId) {
        if (!caseToSave.assoc.includes(currentUser.associateId)) {
          caseToSave = { ...caseToSave, assoc: [...caseToSave.assoc, currentUser.associateId] };
        }
      }
      try {
        const saved = await backend.saveCase(caseToSave);
        setCases((previous) => (c.id
          ? previous.map((item) => (item.id === saved.id ? saved : item))
          : [saved, ...previous]));
        if (!options?.keepOpen) setDlg((current) => ({ ...current, open: false, c: null }));
        toast('Case saved');
        return saved;
      } catch (error) {
        const message = error instanceof Error ? error.message : 'Could not save the case.';
        toast(message);
        return null;
      }
    },

    deleteCase: async (id) => {
      if (currentUser?.role === 'associate') {
        toast('Associates cannot delete cases. Contact chamber super admin.');
        return;
      }
      if (pendingCaseDeletes.current.size > 0 || pendingUndoAction.current) {
        toast('Undo or wait for the pending case deletion before deleting another case.');
        return;
      }

      const caseIndex = cases.findIndex((item) => item.id === id);
      if (caseIndex < 0) {
        toast('Case not found. Refresh the case list and try again.');
        return;
      }

      const caseToDelete = cases[caseIndex];
      const restore = () => {
        setCases((current) => {
          if (current.some((item) => item.id === id)) return current;
          const restored = [...current];
          restored.splice(Math.min(caseIndex, restored.length), 0, caseToDelete);
          return restored;
        });
      };

      setCases((current) => current.filter((item) => item.id !== id));
      setDlg((current) => ({ ...current, open: false, c: null }));
      const undo = () => {
        const pending = pendingCaseDeletes.current.get(id);
        if (!pending) return;
        clearTimeout(pending.timer);
        pendingCaseDeletes.current.delete(id);
        clearUndoToast();
        pending.restore();
        toast('Case deletion undone.');
      };
      const deletionTimer = setTimeout(() => {
        const pending = pendingCaseDeletes.current.get(id);
        if (!pending) return;
        pendingCaseDeletes.current.delete(id);
        clearUndoToast();
        void backend.deleteCase(id).then(
          () => toast('Case permanently deleted.'),
          (error: unknown) => {
            pending.restore();
            toast(`Could not delete the case: ${error instanceof Error ? error.message : 'Please try again.'}`);
          },
        );
      }, 5000);
      pendingCaseDeletes.current.set(id, { timer: deletionTimer, restore });
      showUndoToast(`"${caseToDelete.title}" will be permanently deleted in 5 seconds.`, undo);
    },

    async addAssociate(name, ph) {
      try {
        const a = await backend.addAssociate({ name, phone: ph });
        setAssoc((p) => [...p, a]);
        toast('Associate added');
        return a;
      } catch (e) {
        toast((e as Error).message);
        return null;
      }
    },

    removeAssociate: (id) => run(async () => {
      await backend.removeAssociate(id);
      setAssoc((p) => p.filter((x) => x.id !== id));
      setCases((p) => p.map((c) => ({ ...c, assoc: c.assoc.filter((x) => x !== id) })));
      setUsers((p) => p.map((u) => (u.associateId === id ? { ...u, associateId: undefined } : u)));
    }),

    setPhone: (p) => run(async () => { await backend.setPhone(p); setPhoneState(p); }),

    simulateSend: (entries) => run(async () => {
      await backend.addLog(entries);
      setLog((p) => [...entries, ...p]);
    }),

    resetDemo: async () => {
      resetLocal();
      await refresh();
      toast('Demo data reset');
    },

    toast,
    showUndoToast,
    clearUndoToast,
    scheduleUndoableAction,
  }), [ready, authed, currentUser, users, cases, visibleCases, assoc, phone, log, dlg, passDlgOpen, run, toast, showUndoToast, clearUndoToast, scheduleUndoableAction, refresh, signOut]);

  return (
    <Ctx.Provider value={value}>
      {children}
      <div id="toast" className={msg ? 'show' : ''} role="status">{msg}</div>
      {undoNotice && (
        <div id="undo-toast" className="show" role="status">
          <span>{undoNotice.message}</span>
          <button
            type="button"
            onClick={() => {
              const undo = undoNotice.onUndo;
              clearUndoToast();
              undo();
            }}
          >
            Undo
          </button>
        </div>
      )}
    </Ctx.Provider>
  );
}
