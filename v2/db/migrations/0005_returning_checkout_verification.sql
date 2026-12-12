CREATE TABLE IF NOT EXISTS returning_checkout_verifications (
  email_key TEXT PRIMARY KEY,
  session_id TEXT NOT NULL REFERENCES purchase_access_sessions(session_id) ON DELETE CASCADE,
  customer_id TEXT NOT NULL,
  code_digest TEXT NOT NULL,
  issued_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  expires_at TIMESTAMPTZ NOT NULL,
  window_started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  issued_in_window INTEGER NOT NULL DEFAULT 1 CHECK (issued_in_window BETWEEN 1 AND 3),
  attempts INTEGER NOT NULL DEFAULT 0 CHECK (attempts BETWEEN 0 AND 5),
  consumed_at TIMESTAMPTZ,
  CHECK (expires_at > issued_at)
);
