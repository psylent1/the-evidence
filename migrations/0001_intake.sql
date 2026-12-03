CREATE TABLE intake (
  id TEXT PRIMARY KEY,
  target TEXT NOT NULL,
  reason TEXT NOT NULL,
  url TEXT NOT NULL,
  note TEXT NOT NULL,
  fingerprint TEXT NOT NULL,
  received_at TEXT NOT NULL DEFAULT (datetime('now')),
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','in-review','dismissed','accepted')),
  reviewer TEXT,
  decision TEXT,
  UNIQUE (fingerprint, reason, note)
);

CREATE INDEX intake_queue ON intake (status, received_at);
CREATE INDEX intake_groups ON intake (fingerprint);

CREATE TABLE moderation_log (
  id INTEGER PRIMARY KEY,
  submission_id TEXT NOT NULL,
  previous_status TEXT NOT NULL,
  status TEXT NOT NULL,
  reviewer TEXT NOT NULL,
  decision TEXT NOT NULL,
  changed_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TRIGGER moderation_audit AFTER UPDATE OF status ON intake
WHEN old.status <> new.status
BEGIN
  INSERT INTO moderation_log (submission_id, previous_status, status, reviewer, decision)
  VALUES (new.id, old.status, new.status, new.reviewer, new.decision);
END;
