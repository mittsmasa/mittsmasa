CREATE TABLE events (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  source TEXT NOT NULL CHECK (source IN ('client', 'server')),
  occurred_at TEXT NOT NULL,
  received_at TEXT NOT NULL,
  anonymous_id TEXT,
  user_id TEXT,
  session_id TEXT,
  path TEXT,
  referrer TEXT,
  user_agent TEXT,
  country TEXT,
  properties TEXT NOT NULL DEFAULT '{}'
);

CREATE INDEX events_occurred_at ON events (occurred_at);

CREATE INDEX events_session_id ON events (session_id);

CREATE INDEX events_name_occurred_at ON events (name, occurred_at);
