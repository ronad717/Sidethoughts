CREATE TABLE moderator_invites (
  code_hash TEXT PRIMARY KEY,
  expires_at TEXT NOT NULL,
  used_at TEXT
);
CREATE TABLE login_failures (
  ip TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE INDEX login_failures_ip_idx ON login_failures(ip, created_at);
