CREATE TABLE IF NOT EXISTS security_audit_log (
  id TEXT PRIMARY KEY NOT NULL,
  actor_id TEXT,
  actor_role TEXT CHECK (actor_role IS NULL OR actor_role IN ('superadmin', 'associate')),
  action TEXT NOT NULL CHECK (length(trim(action)) BETWEEN 1 AND 80),
  target_type TEXT CHECK (target_type IS NULL OR length(target_type) <= 40),
  target_id TEXT CHECK (target_id IS NULL OR length(target_id) <= 120),
  outcome TEXT NOT NULL CHECK (outcome IN ('success', 'denied', 'failure')),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE INDEX IF NOT EXISTS security_audit_log_created_idx
  ON security_audit_log (created_at DESC, id DESC);
CREATE INDEX IF NOT EXISTS security_audit_log_actor_idx
  ON security_audit_log (actor_id, created_at DESC);

CREATE TRIGGER IF NOT EXISTS security_audit_log_no_update
BEFORE UPDATE ON security_audit_log
BEGIN
  SELECT RAISE(ABORT, 'security audit entries are append-only');
END;

CREATE TRIGGER IF NOT EXISTS security_audit_log_no_delete
BEFORE DELETE ON security_audit_log
BEGIN
  SELECT RAISE(ABORT, 'security audit entries are append-only');
END;
