CREATE TABLE IF NOT EXISTS returning_checkout_rate_limits (
  budget_key TEXT PRIMARY KEY,
  window_started_at TIMESTAMPTZ NOT NULL,
  requests INTEGER NOT NULL CHECK (requests > 0)
);

CREATE INDEX IF NOT EXISTS returning_checkout_rate_limits_window_idx
  ON returning_checkout_rate_limits (window_started_at);
