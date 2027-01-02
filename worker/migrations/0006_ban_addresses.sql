CREATE TABLE ban_ips (
  ban_id TEXT NOT NULL REFERENCES bans(id) ON DELETE CASCADE,
  ip TEXT NOT NULL,
  PRIMARY KEY (ban_id, ip)
);
CREATE INDEX ban_ips_ip_idx ON ban_ips(ip);
CREATE TRIGGER accounts_new_ip AFTER UPDATE OF ip ON accounts WHEN NEW.ip IS NOT OLD.ip BEGIN
  INSERT OR IGNORE INTO ban_ips (ban_id, ip) SELECT id, NEW.ip FROM bans WHERE account_id = NEW.id AND active = 1 AND ip IS NOT NULL;
END;
