CREATE TABLE report_evidence (
  report_id TEXT PRIMARY KEY REFERENCES reports(id) ON DELETE CASCADE,
  room TEXT NOT NULL,
  messages TEXT NOT NULL CHECK (json_valid(messages)),
  created_at TEXT NOT NULL
);
