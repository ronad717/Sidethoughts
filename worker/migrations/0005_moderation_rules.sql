CREATE TRIGGER bans_applied AFTER INSERT ON bans WHEN NEW.active = 1 BEGIN
  UPDATE accounts SET ban_count = ban_count + 1 WHERE id = NEW.account_id;
  UPDATE messages SET hidden_by_ban = 1 WHERE account_id = NEW.account_id;
END;
CREATE TRIGGER bans_lifted AFTER UPDATE OF active ON bans WHEN OLD.active = 1 AND NEW.active = 0 BEGIN
  UPDATE messages SET hidden_by_ban = 0 WHERE account_id = NEW.account_id
    AND NOT EXISTS (SELECT 1 FROM bans WHERE account_id = NEW.account_id AND active = 1 AND lift_at > strftime('%Y-%m-%dT%H:%M:%fZ','now'));
END;
CREATE TRIGGER messages_strikes BEFORE INSERT ON messages
WHEN EXISTS (SELECT 1 FROM accounts WHERE id = NEW.account_id AND is_creator = 0 AND strikes >= 3) BEGIN
  SELECT RAISE(ABORT, 'three strikes');
END;
