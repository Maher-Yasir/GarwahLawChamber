import { Associate, Case, ChamberData, LogEntry, User } from './types';
import { fromRow, toRow } from './mapping';
import { iso } from './dates';
import { serviceDb } from './server-db';
import { removeStoredCaseFiles } from './case-files';
import { hashPassword, isPasswordHash, verifyPassword } from './password';

type UserRow = {
  id: string;
  username: string;
  email: string | null;
  password_hash?: string;
  name: string;
  role: User['role'];
  associate_id: string | null;
  created_at: string;
  session_version: number;
};

type CaseRow = {
  id: string;
  associate_ids: string | null;
  [column: string]: unknown;
};

type AssociateRow = { id: string; name: string; phone: string | null };
type ReminderRow = {
  id: number;
  recipient: string | null;
  phone: string;
  sent_at: string;
};

function assertSuccess(result: D1Result<unknown>, message: string) {
  if (!result.success) throw new Error(result.error || message);
}

async function all<T>(statement: D1PreparedStatement, message: string): Promise<T[]> {
  const result = await statement.all<T>();
  assertSuccess(result, message);
  return result.results;
}

async function first<T>(statement: D1PreparedStatement, message: string): Promise<T | null> {
  const result = await statement.first<T>();
  return result ?? null;
}

function mapUser(row: UserRow): User {
  return {
    id: row.id,
    username: row.username,
    email: row.email ?? '',
    name: row.name,
    role: row.role,
    associateId: row.associate_id ?? undefined,
    createdAt: row.created_at ? iso(new Date(row.created_at)) : iso(new Date()),
    sessionVersion: Number(row.session_version ?? 1),
  };
}

function mapCase(row: CaseRow): Case {
  const associates = (row.associate_ids ?? '').split('|').filter(Boolean);
  return fromRow({
    ...row,
    case_associates: associates.map((associate_id) => ({ associate_id })),
  });
}

function caseSelect(where = '') {
  return `
    SELECT c.*, GROUP_CONCAT(ca.associate_id, '|') AS associate_ids
    FROM cases c
    LEFT JOIN case_associates ca ON ca.case_id = c.id
    ${where}
  `;
}

export async function findUserByLogin(identifier: string, password: string): Promise<User | null> {
  const db = await serviceDb();
  const normalized = identifier.trim().toLowerCase();
  const row = await first<UserRow>(
    db.prepare('SELECT * FROM chamber_users WHERE username = ? COLLATE NOCASE OR email = ? COLLATE NOCASE LIMIT 1')
      .bind(normalized, normalized),
    'Could not load the user account.',
  );
  if (!row) return null;

  const storedPassword = String(row.password_hash ?? '');
  if (!(await verifyPassword(password, storedPassword))) return null;
  if (!isPasswordHash(storedPassword)) {
    row.password_hash = await hashPassword(password);
    const result = await db.prepare('UPDATE chamber_users SET password_hash = ? WHERE id = ?')
      .bind(row.password_hash, row.id)
      .run();
    assertSuccess(result, 'Could not upgrade the account password.');
  }
  return mapUser(row);
}

export async function getUserById(id: string): Promise<User | null> {
  const db = await serviceDb();
  const row = await first<UserRow>(
    db.prepare(`
      SELECT id, username, email, name, role, associate_id, created_at, session_version
      FROM chamber_users WHERE id = ?
    `).bind(id),
    'Could not load the user account.',
  );
  return row ? mapUser(row) : null;
}

export async function bootstrapAdmin(username: string, email: string, passwordHash: string, name: string) {
  const db = await serviceDb();
  const id = crypto.randomUUID();
  const result = await db.prepare(`
    INSERT INTO chamber_users (id, username, email, password_hash, name, role)
    SELECT ?, ?, ?, ?, ?, 'superadmin'
    WHERE NOT EXISTS (SELECT 1 FROM chamber_users)
  `).bind(id, username, email, passwordHash, name).run();
  assertSuccess(result, 'Could not create the initial admin account.');
  if (result.meta.changes !== 1) throw new Error('Initial admin is already configured.');
  return id;
}

export async function loadChamber(actor: User): Promise<ChamberData> {
  const db = await serviceDb();
  const caseFilter = actor.role === 'associate'
    ? 'WHERE EXISTS (SELECT 1 FROM case_associates own WHERE own.case_id = c.id AND own.associate_id = ?)'
    : '';
  const caseQuery = db.prepare(`${caseSelect(caseFilter)} GROUP BY c.id ORDER BY c.created_at DESC`);
  const casesStatement = actor.role === 'associate'
    ? caseQuery.bind(actor.associateId ?? '')
    : caseQuery;

  const [caseRows, associates, settings, userRows, reminderRows] = await Promise.all([
    all<CaseRow>(casesStatement, 'Could not load cases.'),
    actor.role === 'associate'
      ? all<AssociateRow>(db.prepare(`
        SELECT a.id, a.name, NULL AS phone
        FROM associates a
        WHERE EXISTS (
          SELECT 1
          FROM case_associates own
          JOIN case_associates shared ON shared.case_id = own.case_id
          WHERE own.associate_id = ? AND shared.associate_id = a.id
        )
        ORDER BY a.name
      `).bind(actor.associateId ?? ''), 'Could not load associates.')
      : all<AssociateRow>(
        db.prepare('SELECT id, name, phone FROM associates ORDER BY name'),
        'Could not load associates.',
      ),
    first<{ value: string | null }>(
      db.prepare('SELECT value FROM settings WHERE key = ?').bind('advocate_phone'),
      'Could not load chamber settings.',
    ),
    all<UserRow>(
      db.prepare(`
        SELECT id, username, email, name, role, associate_id, created_at, session_version
        FROM chamber_users ORDER BY created_at ASC
      `),
      'Could not load users.',
    ),
    actor.role === 'superadmin'
      ? all<ReminderRow>(
        db.prepare('SELECT id, recipient, phone, sent_at FROM reminder_log ORDER BY sent_at DESC LIMIT 15'),
        'Could not load reminder history.',
      )
      : all<ReminderRow>(
        db.prepare(`
          SELECT r.id, r.recipient, r.phone, r.sent_at
          FROM reminder_log r
          WHERE r.case_id IN (
            SELECT case_id FROM case_associates WHERE associate_id = ?
          )
          ORDER BY r.sent_at DESC LIMIT 15
        `).bind(actor.associateId ?? ''),
        'Could not load reminder history.',
      ),
  ]);

  return {
    cases: caseRows.map(mapCase),
    assoc: associates.map((row) => ({ id: row.id, name: row.name, phone: row.phone ?? '' })),
    users: userRows
      .filter((user) => actor.role === 'superadmin' || user.id === actor.id)
      .map(mapUser),
    phone: settings?.value ?? '',
    log: reminderRows.map((row) => ({
      key: String(row.id),
      to: row.recipient ?? '',
      num: row.phone,
      t: new Date(row.sent_at).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }),
    })),
  };
}

export type SecurityAuditEvent = {
  id: string;
  actor_id: string | null;
  actor_role: User['role'] | null;
  action: string;
  target_type: string | null;
  target_id: string | null;
  outcome: 'success' | 'denied' | 'failure';
  created_at: string;
};

export class SecurityAuditLogError extends Error {
  constructor() {
    super('Could not write a security audit event.');
    this.name = 'SecurityAuditLogError';
  }
}

export async function recordSecurityEvent(event: {
  actorId?: string | null;
  actorRole?: User['role'] | null;
  action: string;
  targetType?: string | null;
  targetId?: string | null;
  outcome: SecurityAuditEvent['outcome'];
}) {
  try {
    const db = await serviceDb();
    const result = await db.prepare(`
      INSERT INTO security_audit_log (id, actor_id, actor_role, action, target_type, target_id, outcome)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `).bind(
      crypto.randomUUID(),
      event.actorId ?? null,
      event.actorRole ?? null,
      event.action.slice(0, 80),
      event.targetType?.slice(0, 40) ?? null,
      event.targetId?.slice(0, 120) ?? null,
      event.outcome,
    ).run();
    assertSuccess(result, 'Could not record the security event.');
  } catch (error) {
    console.error('Could not write the CRM security audit event:', error);
    throw new SecurityAuditLogError();
  }
}

export async function getSecurityEvents(limit = 100): Promise<SecurityAuditEvent[]> {
  const db = await serviceDb();
  return all<SecurityAuditEvent>(
    db.prepare(`
      SELECT id, actor_id, actor_role, action, target_type, target_id, outcome, created_at
      FROM security_audit_log ORDER BY created_at DESC, id DESC LIMIT ?
    `).bind(Math.min(Math.max(Math.trunc(limit), 1), 100)),
    'Could not load the security audit log.',
  );
}

export async function getCaseById(id: string): Promise<Case | null> {
  const db = await serviceDb();
  const rows = await all<CaseRow>(
    db.prepare(`${caseSelect('WHERE c.id = ?')} GROUP BY c.id LIMIT 1`).bind(id),
    'Could not load the case.',
  );
  return rows.length ? mapCase(rows[0]) : null;
}

export async function saveCase(c: Case): Promise<Case> {
  const db = await serviceDb();
  const id = c.id || crypto.randomUUID();
  const row = toRow(c);
  const columns = [
    'bar', 'title', 'case_no', 'court', 'judge', 'client_name', 'client_phone', 'opposing_party',
    'case_type', 'type_other', 'fir_no', 'police_station', 'code_station', 'district', 'tehsil',
    'sections', 'stage', 'stage_other', 'status', 'next_hearing', 'decided_on', 'outcome',
  ];
  const values = columns.map((column) => row[column as keyof typeof row] ?? null);
  const caseStatement = c.id
    ? db.prepare(`UPDATE cases SET ${columns.map((column) => `${column} = ?`).join(', ')} WHERE id = ?`)
      .bind(...values, id)
    : db.prepare(`INSERT INTO cases (id, ${columns.join(', ')}) VALUES (${columns.map(() => '?').concat('?').join(', ')})`)
      .bind(id, ...values);
  const statements = [
    caseStatement,
    db.prepare('DELETE FROM case_associates WHERE case_id = ?').bind(id),
    ...c.assoc.map((associateId) =>
      db.prepare('INSERT INTO case_associates (case_id, associate_id) VALUES (?, ?)').bind(id, associateId),
    ),
  ];
  const results = await db.batch(statements);
  for (const result of results) assertSuccess(result, 'Could not save the case.');
  return { ...c, id };
}

export type CaseActivityType =
  | 'case_created'
  | 'case_updated'
  | 'document_added'
  | 'document_deleted'
  | 'deletion_requested'
  | 'deletion_approved'
  | 'deletion_rejected';

export async function addCaseActivity(
  caseId: string,
  actor: Pick<User, 'id' | 'name'>,
  eventType: CaseActivityType,
  summary: string,
) {
  const db = await serviceDb();
  const result = await db.prepare(`
    INSERT INTO case_activity (id, case_id, actor_id, actor_name, event_type, summary)
    VALUES (?, ?, ?, ?, ?, ?)
  `).bind(crypto.randomUUID(), caseId, actor.id, actor.name, eventType, summary.slice(0, 500)).run();
  assertSuccess(result, 'Could not record case activity.');
}

export async function deleteCase(id: string) {
  const db = await serviceDb();
  const documents = await all<{ storage_path: string }>(
    db.prepare('SELECT storage_path FROM case_documents WHERE case_id = ?').bind(id),
    'Could not load case documents for deletion.',
  );
  await removeStoredCaseFiles(documents.map((document) => document.storage_path));
  const result = await db.prepare('DELETE FROM cases WHERE id = ?').bind(id).run();
  assertSuccess(result, 'Could not delete the case.');
}

export async function addAssociate(associate: Omit<Associate, 'id'>): Promise<Associate> {
  const db = await serviceDb();
  const id = crypto.randomUUID();
  const result = await db.prepare('INSERT INTO associates (id, name, phone) VALUES (?, ?, ?)')
    .bind(id, associate.name, associate.phone || null)
    .run();
  assertSuccess(result, 'Could not add the associate.');
  return { id, name: associate.name, phone: associate.phone || '' };
}

export async function removeAssociate(id: string) {
  const db = await serviceDb();
  const result = await db.prepare('DELETE FROM associates WHERE id = ?').bind(id).run();
  assertSuccess(result, 'Could not remove the associate.');
}

export async function setPhone(phone: string) {
  const db = await serviceDb();
  const result = await db.prepare(`
    INSERT INTO settings (key, value) VALUES ('advocate_phone', ?)
    ON CONFLICT(key) DO UPDATE SET value = excluded.value
  `).bind(phone).run();
  assertSuccess(result, 'Could not save the chamber phone number.');
}

export async function addLog(entries: LogEntry[]) {
  if (!entries.length) return;
  const db = await serviceDb();
  const date = iso(new Date());
  const results = await db.batch(entries.map((entry) =>
    db.prepare('INSERT INTO reminder_log (case_id, hearing_date, phone, recipient, body) VALUES (NULL, ?, ?, ?, ?)')
      .bind(date, entry.num, entry.to, ''),
  ));
  for (const result of results) assertSuccess(result, 'Could not save reminder history.');
}

export async function saveUser(user: User): Promise<User> {
  const db = await serviceDb();
  const username = user.username.trim().toLowerCase();
  const email = user.email.trim().toLowerCase();
  const name = user.name.trim();
  const associateId = user.associateId || null;
  const newPassword = user.password;

  if (newPassword && (newPassword.trim().length < 8 || newPassword.length > 256)) {
    throw new Error('Passwords must be 8-256 characters long.');
  }

  if (user.id && !user.id.startsWith('u-')) {
    const existing = await getUserById(user.id);
    if (!existing) throw new Error('User not found.');
    const passwordHash = newPassword ? await hashPassword(newPassword) : null;
    const result = await db.prepare(`
      UPDATE chamber_users
      SET username = ?, email = ?, name = ?, role = ?, associate_id = ?,
        password_hash = COALESCE(?, password_hash),
        session_version = session_version + ?
      WHERE id = ?
    `).bind(username, email, name, user.role, associateId, passwordHash, newPassword ? 1 : 0, user.id).run();
    assertSuccess(result, 'Could not update the user.');
    const updated = await getUserById(user.id);
    if (!updated) throw new Error('User was updated but could not be loaded.');
    return updated;
  }

  if (!newPassword) throw new Error('A password is required when creating a user.');
  const id = crypto.randomUUID();
  const result = await db.prepare(`
    INSERT INTO chamber_users (id, username, email, password_hash, name, role, associate_id)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `).bind(id, username, email, await hashPassword(newPassword), name, user.role, associateId).run();
  assertSuccess(result, 'Could not create the user.');
  const created = await getUserById(id);
  if (!created) throw new Error('User was created but could not be loaded.');
  return created;
}

export async function deleteUser(id: string) {
  const db = await serviceDb();
  const result = await db.prepare('DELETE FROM chamber_users WHERE id = ?').bind(id).run();
  assertSuccess(result, 'Could not delete the user.');
}

export async function verifyUserPassword(userId: string, password: string) {
  const db = await serviceDb();
  const row = await first<{ password_hash: string }>(
    db.prepare('SELECT password_hash FROM chamber_users WHERE id = ?').bind(userId),
    'Could not load account credentials.',
  );
  if (!row) return false;

  const valid = await verifyPassword(password, String(row.password_hash ?? ''));
  if (valid && !isPasswordHash(row.password_hash)) {
    const result = await db.prepare('UPDATE chamber_users SET password_hash = ? WHERE id = ?')
      .bind(await hashPassword(password), userId)
      .run();
    assertSuccess(result, 'Could not upgrade the account password.');
  }
  return valid;
}

export async function updatePassword(userId: string, newPassword: string) {
  if (newPassword.trim().length < 8 || newPassword.length > 256) {
    throw new Error('Passwords must be 8-256 characters long.');
  }
  const db = await serviceDb();
  const result = await db.prepare(`
    UPDATE chamber_users SET password_hash = ?, session_version = session_version + 1 WHERE id = ?
  `).bind(await hashPassword(newPassword), userId).run();
  assertSuccess(result, 'Could not update the password.');
  if (result.meta.changes !== 1) throw new Error('User not found.');
}

export async function snapshotBackup() {
  const db = await serviceDb();
  const [cases, associates, users, settings, reminderLog] = await Promise.all([
    all<CaseRow>(db.prepare(`${caseSelect()} GROUP BY c.id`), 'Could not back up cases.'),
    all<AssociateRow>(db.prepare('SELECT * FROM associates'), 'Could not back up associates.'),
    all<Omit<UserRow, 'password_hash'>>(
      db.prepare('SELECT id, username, email, name, role, associate_id, created_at FROM chamber_users'),
      'Could not back up users.',
    ),
    all<{ key: string; value: string | null }>(db.prepare('SELECT * FROM settings'), 'Could not back up settings.'),
    all<Record<string, unknown>>(db.prepare('SELECT * FROM reminder_log'), 'Could not back up reminder history.'),
  ]);
  const payload = JSON.stringify({
    cases: cases.map(mapCase),
    associates,
    users,
    settings,
    reminder_log: reminderLog,
  });
  const result = await db.batch([
    db.prepare('INSERT INTO chamber_backups (payload) VALUES (?)').bind(payload),
    db.prepare(`
      DELETE FROM chamber_backups
      WHERE id NOT IN (SELECT id FROM chamber_backups ORDER BY created_at DESC, id DESC LIMIT 14)
    `),
  ]);
  for (const item of result) assertSuccess(item, 'Could not store the chamber backup.');
  const count = await first<{ count: number }>(db.prepare('SELECT COUNT(*) AS count FROM chamber_backups'), 'Could not count backups.');
  return { kept: Math.min(count?.count ?? 0, 14) };
}
