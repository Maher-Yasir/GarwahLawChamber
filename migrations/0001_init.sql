CREATE TABLE IF NOT EXISTS associates (
  id TEXT PRIMARY KEY NOT NULL,
  name TEXT NOT NULL,
  phone TEXT
);

CREATE TABLE IF NOT EXISTS chamber_users (
  id TEXT PRIMARY KEY NOT NULL,
  username TEXT NOT NULL UNIQUE,
  email TEXT UNIQUE,
  password_hash TEXT NOT NULL,
  name TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('superadmin', 'associate')),
  associate_id TEXT REFERENCES associates(id) ON DELETE SET NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  session_version INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS cases (
  id TEXT PRIMARY KEY NOT NULL,
  bar TEXT NOT NULL DEFAULT 'Layyah' CHECK (bar IN ('Layyah', 'Multan')),
  title TEXT NOT NULL,
  case_no TEXT,
  court TEXT,
  judge TEXT,
  client_name TEXT,
  client_phone TEXT,
  opposing_party TEXT,
  case_type TEXT,
  type_other TEXT,
  fir_no TEXT,
  police_station TEXT,
  code_station TEXT,
  district TEXT,
  tehsil TEXT,
  sections TEXT,
  stage TEXT,
  stage_other TEXT,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'decided')),
  next_hearing TEXT,
  decided_on TEXT,
  outcome TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE TABLE IF NOT EXISTS case_associates (
  case_id TEXT NOT NULL REFERENCES cases(id) ON DELETE CASCADE,
  associate_id TEXT NOT NULL REFERENCES associates(id) ON DELETE CASCADE,
  PRIMARY KEY (case_id, associate_id)
);

CREATE INDEX IF NOT EXISTS case_associates_associate_idx ON case_associates (associate_id, case_id);

CREATE TABLE IF NOT EXISTS settings (
  key TEXT PRIMARY KEY NOT NULL,
  value TEXT
);

CREATE TABLE IF NOT EXISTS reminder_log (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  case_id TEXT REFERENCES cases(id) ON DELETE CASCADE,
  hearing_date TEXT NOT NULL,
  phone TEXT NOT NULL,
  recipient TEXT,
  body TEXT,
  provider_response TEXT,
  sent_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  UNIQUE (case_id, hearing_date, phone)
);

CREATE INDEX IF NOT EXISTS reminder_log_sent_at_idx ON reminder_log (sent_at DESC);

CREATE TABLE IF NOT EXISTS chamber_backups (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  payload TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE TABLE IF NOT EXISTS contact_messages (
  id TEXT PRIMARY KEY NOT NULL,
  name TEXT NOT NULL CHECK (length(trim(name)) BETWEEN 1 AND 120),
  email TEXT NOT NULL CHECK (length(email) BETWEEN 3 AND 254),
  phone TEXT CHECK (phone IS NULL OR length(phone) <= 40),
  subject TEXT NOT NULL CHECK (length(trim(subject)) BETWEEN 1 AND 160),
  message TEXT NOT NULL CHECK (length(trim(message)) BETWEEN 1 AND 5000),
  locale TEXT NOT NULL CHECK (locale IN ('en', 'ur')),
  email_status TEXT NOT NULL DEFAULT 'pending' CHECK (email_status IN ('pending', 'sent', 'failed')),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE INDEX IF NOT EXISTS contact_messages_created_idx ON contact_messages (created_at DESC);

CREATE TABLE IF NOT EXISTS case_documents (
  id TEXT PRIMARY KEY NOT NULL,
  case_id TEXT NOT NULL REFERENCES cases(id) ON DELETE CASCADE,
  file_name TEXT NOT NULL CHECK (length(trim(file_name)) BETWEEN 1 AND 255),
  content_type TEXT NOT NULL CHECK (content_type IN (
    'application/pdf',
    'application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/vnd.ms-excel',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    'image/jpeg',
    'image/png',
    'image/gif',
    'image/webp',
    'image/avif',
    'image/heic',
    'image/heif',
    'image/bmp',
    'image/tiff',
    'video/mp4',
    'video/x-m4v',
    'video/quicktime',
    'video/webm',
    'video/3gpp',
    'video/x-msvideo',
    'video/x-matroska'
  )),
  file_size INTEGER NOT NULL CHECK (file_size BETWEEN 1 AND 20971520),
  storage_path TEXT NOT NULL UNIQUE,
  uploaded_by TEXT REFERENCES chamber_users(id) ON DELETE SET NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE INDEX IF NOT EXISTS case_documents_case_created_idx ON case_documents (case_id, created_at DESC);

CREATE TABLE IF NOT EXISTS deletion_requests (
  id TEXT PRIMARY KEY NOT NULL,
  target_type TEXT NOT NULL CHECK (target_type IN ('case', 'document')),
  case_id TEXT REFERENCES cases(id) ON DELETE SET NULL,
  document_id TEXT REFERENCES case_documents(id) ON DELETE SET NULL,
  target_label TEXT NOT NULL CHECK (length(trim(target_label)) BETWEEN 1 AND 255),
  requester_id TEXT REFERENCES chamber_users(id) ON DELETE SET NULL,
  requester_name TEXT NOT NULL,
  reason TEXT CHECK (reason IS NULL OR length(reason) <= 500),
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  reviewed_by TEXT REFERENCES chamber_users(id) ON DELETE SET NULL,
  requested_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  reviewed_at TEXT,
  CHECK ((target_type = 'case' AND document_id IS NULL) OR target_type = 'document')
);

CREATE UNIQUE INDEX IF NOT EXISTS deletion_requests_pending_case_idx
  ON deletion_requests (case_id)
  WHERE target_type = 'case' AND status = 'pending' AND case_id IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS deletion_requests_pending_document_idx
  ON deletion_requests (document_id)
  WHERE target_type = 'document' AND status = 'pending' AND document_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS deletion_requests_status_date_idx
  ON deletion_requests (status, requested_at DESC);

CREATE TABLE IF NOT EXISTS case_activity (
  id TEXT PRIMARY KEY NOT NULL,
  case_id TEXT NOT NULL REFERENCES cases(id) ON DELETE CASCADE,
  actor_id TEXT REFERENCES chamber_users(id) ON DELETE SET NULL,
  actor_name TEXT NOT NULL,
  event_type TEXT NOT NULL CHECK (event_type IN (
    'case_created',
    'case_updated',
    'document_added',
    'document_deleted',
    'deletion_requested',
    'deletion_approved',
    'deletion_rejected'
  )),
  summary TEXT NOT NULL CHECK (length(trim(summary)) BETWEEN 1 AND 500),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE INDEX IF NOT EXISTS case_activity_case_created_idx ON case_activity (case_id, created_at DESC);
