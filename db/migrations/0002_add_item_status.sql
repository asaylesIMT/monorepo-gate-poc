-- Demo only. Never run against a real database.
ALTER TABLE items ADD COLUMN status text NOT NULL DEFAULT 'new';
