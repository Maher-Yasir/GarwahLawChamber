import { Associate, Bar, Case, ChamberData, LogEntry, User } from './types';
import { addDays, iso } from './dates';

export const LIVE = process.env.NODE_ENV === 'production';

export type Data = ChamberData;

export interface Backend {
  load(): Promise<Data>;
  saveCase(c: Case): Promise<Case>;
  deleteCase(id: string): Promise<void>;
  addAssociate(a: Omit<Associate, 'id'>): Promise<Associate>;
  removeAssociate(id: string): Promise<void>;
  setPhone(p: string): Promise<void>;
  addLog(entries: LogEntry[]): Promise<void>;
  saveUser(u: User): Promise<User>;
  deleteUser(id: string): Promise<void>;
  updatePassword(userId: string, newPass: string, currentPass?: string): Promise<void>;
}

/* ---------------- Demo backend (localStorage) ---------------- */

const KEY = 'glc-next-demo-v2';

function seed(): Data {
  const t = new Date();
  const d = (n: number) => iso(addDays(t, n));
  let i = 1;
  const mk = (
    title: string, bar: Bar, court: string, client: string, phone: string, type: string, stage: string,
    next: number, assoc: string[], dec?: number, out?: string,
  ): Case => ({
    id: 'c' + i++, bar, title, caseNo: '', court, judge: '', clientName: client, clientPhone: phone,
    opposing: 'State', type, typeOther: '', fir: '', station: '', codeStation: '', district: '', tehsil: '',
    sections: '', stage, stageOther: '',
    status: dec ? 'decided' : 'active', next: dec ? '' : d(next), assoc,
    decidedOn: dec ? d(dec) : '', outcome: out ?? '',
  });

  const assocList: Associate[] = [
    { id: 'a1', name: 'Adv. Usman Tariq', phone: '03001234567' },
    { id: 'a2', name: 'Adv. Hina Malik', phone: '03217654321' },
  ];

  const defaultUsers: User[] = [
    {
      id: 'u-superadmin',
      username: 'superadmin',
      email: 'admin@garwahlaw.com',
      password: 'admin123',
      name: 'Maher Yasir Habeeb Garwah',
      role: 'superadmin',
      createdAt: '2026-01-01',
    },
    {
      id: 'u-usman',
      username: 'usman',
      email: 'usman@garwahlaw.com',
      password: 'usman123',
      name: 'Adv. Usman Tariq',
      role: 'associate',
      associateId: 'a1',
      createdAt: '2026-01-01',
    },
    {
      id: 'u-hina',
      username: 'hina',
      email: 'hina@garwahlaw.com',
      password: 'hina123',
      name: 'Adv. Hina Malik',
      role: 'associate',
      associateId: 'a2',
      createdAt: '2026-01-01',
    },
  ];

  return {
    phone: '',
    log: [],
    assoc: assocList,
    users: defaultUsers,
    cases: [
      mk('Ahmed Khan v/s Multi Construction', 'Layyah', 'Civil Judge, Layyah', 'Ahmed Khan', '03004561234', 'Civil suit', 'Evidence', 0, ['a2']),
      mk('Mst. Samina v/s Shahbaz Ali', 'Layyah', 'Family Court, Layyah', 'Samina Bibi', '', 'Family dispute', 'Arguments', 5, []),
      mk('Raza Properties v/s Tenant', 'Layyah', 'Civil Court, Layyah', 'Raza Properties', '03111234567', 'Rent / tenancy', 'Notices', 7, ['a1']),
      mk('State v/s Kamran Ali', 'Multan', 'ATC, Multan', 'Ali Family', '03004561234', 'Criminal case', 'Evidence', 0, ['a2']),
      mk('Bilal Ahmad v/s National Bank', 'Multan', 'Banking Court, Multan', 'Bilal Ahmad', '03217654321', 'Banking matter', 'Arguments', 7, ['a1', 'a2']),
      mk('Rukhsana Bibi v/s State', 'Multan', 'LHC, Multan Bench', 'Rukhsana Bibi', '', 'Constitutional petition', 'Bail hearing', 14, []),
      mk('Tariq Mehmood v/s Municipal Corporation', 'Layyah', 'Civil Court, Layyah', 'Tariq Mehmood', '', 'Property dispute', 'Judgment reserved', 0, ['a1'], -30, 'Dismissed'),
      mk('State v/s Saeed Khan', 'Multan', 'Sessions Court, Multan', 'Khan Family', '', 'Bail application', 'Bail hearing', 0, [], -12, 'Bail granted'),
      mk('Zahid Iqbal v/s Department', 'Multan', 'Service Tribunal, Multan', 'Zahid Iqbal', '', 'Service matter', 'Arguments', 0, ['a2'], -60, 'Dismissed'),
      mk('Asif Raza v/s State', 'Multan', 'Sessions Court, Multan', 'Asif Raza', '', 'Criminal appeal', 'Evidence', 0, [], -90, 'Acquitted'),
    ],
  };
}

function read(): Data {
  try {
    const s = localStorage.getItem(KEY);
    if (s) {
      const data = JSON.parse(s) as Data;
      let migratedData = false;
      data.cases = (data.cases ?? []).map((c) => {
        let migrated = c;
        if (!c.bar) {
          migratedData = true;
          migrated = { ...migrated, bar: /layyah/i.test(c.court || c.district || '') ? 'Layyah' : 'Multan' };
        }
        if (c.outcome?.trim().toLowerCase() === 'sentence reduced') {
          migratedData = true;
          migrated = { ...migrated, outcome: 'Convicted' };
        }
        return migrated;
      });
      data.users = (data.users ?? []).map((user) => {
        if (user.username !== 'superadmin' || user.role !== 'superadmin' || user.name === 'Maher Yasir Habeeb Garwah') {
          return user;
        }
        migratedData = true;
        return { ...user, name: 'Maher Yasir Habeeb Garwah' };
      });
      if (!data.users || data.users.length === 0) {
        data.users = seed().users;
        write(data);
      } else if (migratedData) {
        write(data);
      }
      return data;
    }
  } catch {}
  const d = seed();
  write(d);
  return d;
}

function write(d: Data) {
  try { localStorage.setItem(KEY, JSON.stringify(d)); } catch {}
}

export const resetLocal = () => {
  try {
    localStorage.removeItem(KEY);
    localStorage.removeItem('glc-next-demo-v1');
    localStorage.removeItem('glc-current-user');
  } catch {}
};

export const localBackend: Backend = {
  async load() { return read(); },
  async saveCase(c) {
    const d = read();
    const saved = c.id ? c : { ...c, id: 'c' + Date.now() };
    d.cases = c.id ? d.cases.map((x) => (x.id === c.id ? saved : x)) : [saved, ...d.cases];
    write(d);
    return saved;
  },
  async deleteCase(id) {
    const d = read();
    d.cases = d.cases.filter((c) => c.id !== id);
    write(d);
  },
  async addAssociate(a) {
    const d = read();
    const n = { ...a, id: 'a' + Date.now() };
    d.assoc.push(n);
    write(d);
    return n;
  },
  async removeAssociate(id) {
    const d = read();
    d.assoc = d.assoc.filter((a) => a.id !== id);
    d.cases = d.cases.map((c) => ({ ...c, assoc: c.assoc.filter((x) => x !== id) }));
    d.users = d.users.map((u) => (u.associateId === id ? { ...u, associateId: undefined } : u));
    write(d);
  },
  async setPhone(p) { const d = read(); d.phone = p; write(d); },
  async addLog(entries) { const d = read(); d.log = [...entries, ...d.log].slice(0, 100); write(d); },
  async saveUser(u) {
    const d = read();
    const id = u.id || ('u-' + Date.now());
    const saved: User = { ...u, id, createdAt: u.createdAt || iso(new Date()) };
    d.users = u.id ? d.users.map((x) => (x.id === u.id ? saved : x)) : [saved, ...d.users];
    write(d);
    return saved;
  },
  async deleteUser(id) {
    const d = read();
    d.users = d.users.filter((x) => x.id !== id);
    write(d);
  },
  async updatePassword(userId, newPass) {
    const d = read();
    d.users = d.users.map((u) => (u.id === userId ? { ...u, password: newPass } : u));
    write(d);
  },
};

/* ---------------- Live backend (Cloudflare D1 via server API) ---------------- */

async function api<T>(action: string, payload?: unknown): Promise<T> {
  const r = await fetch('/api/chamber', {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ action, payload }),
  });
  const j = await r.json().catch(() => null) as { error?: unknown; data?: T } | null;
  if (!r.ok) throw new Error(typeof j?.error === 'string' ? j.error : 'Could not reach Cloudflare D1.');
  return j?.data as T;
}

export const liveBackend: Backend = {
  async load() { return api<Data>('load'); },
  async saveCase(c) { return api<Case>('saveCase', c); },
  async deleteCase(id) { await api('deleteCase', id); },
  async addAssociate(a) { return api<Associate>('addAssociate', a); },
  async removeAssociate(id) { await api('removeAssociate', id); },
  async setPhone(p) { await api('setPhone', p); },
  async addLog(entries) { await api('addLog', entries); },
  async saveUser(u) { return api<User>('saveUser', u); },
  async deleteUser(id) { await api('deleteUser', id); },
  async updatePassword(userId, newPass, currentPass) {
    await api('updatePassword', { userId, newPass, currentPass });
  },
};

export const backend: Backend = LIVE ? liveBackend : localBackend;
