CREATE TABLE guides (
  slug TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  input TEXT NOT NULL,
  url TEXT,
  status TEXT NOT NULL CHECK (status IN ('queued', 'running', 'ready', 'failed')),
  origin TEXT NOT NULL CHECK (origin IN ('library', 'live')),
  guide_json TEXT,
  difficulty TEXT,
  uncertain_share REAL,
  error TEXT,
  verified_at TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE TABLE guide_events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  slug TEXT NOT NULL REFERENCES guides (slug) ON DELETE CASCADE,
  step TEXT NOT NULL,
  detail TEXT,
  at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE INDEX guide_events_slug ON guide_events (slug, id);
CREATE INDEX guides_updated ON guides (updated_at DESC);
