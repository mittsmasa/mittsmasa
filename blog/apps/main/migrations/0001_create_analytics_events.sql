CREATE TABLE analytics_events (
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

CREATE INDEX analytics_events_occurred_at ON analytics_events (occurred_at);

CREATE INDEX analytics_events_session_id ON analytics_events (session_id);

CREATE INDEX analytics_events_name_occurred_at ON analytics_events (name, occurred_at);
