import { neon } from "@neondatabase/serverless";

export interface ReturningCheckoutProofStore {
  issue(input: { emailKey: string; sessionId: string; customerId: string; codeDigest: string }): Promise<boolean>;
  consume(input: { emailKey: string; sessionId: string; codeDigest: string }): Promise<string | null>;
}

export function createReturningCheckoutProofStore(databaseUrl: string): ReturningCheckoutProofStore & {
  reserveRequest(ipKey: string): Promise<boolean>;
} {
  const sql = neon(databaseUrl);
  return {
    async reserveRequest(ipKey) {
      const rows = await sql`
        WITH per_ip AS (
          INSERT INTO returning_checkout_rate_limits AS budgets (budget_key, window_started_at, requests)
          VALUES (${ipKey}, NOW(), 1)
          ON CONFLICT (budget_key) DO UPDATE SET
            requests = CASE WHEN budgets.window_started_at <= NOW() - INTERVAL '15 minutes' THEN 1 ELSE budgets.requests + 1 END,
            window_started_at = CASE WHEN budgets.window_started_at <= NOW() - INTERVAL '15 minutes' THEN NOW() ELSE budgets.window_started_at END
          WHERE budgets.window_started_at <= NOW() - INTERVAL '15 minutes' OR budgets.requests < 12
          RETURNING budget_key
        )
        INSERT INTO returning_checkout_rate_limits AS budgets (budget_key, window_started_at, requests)
        SELECT 'returning:global', NOW(), 1 FROM per_ip
        ON CONFLICT (budget_key) DO UPDATE SET
          requests = CASE WHEN budgets.window_started_at <= NOW() - INTERVAL '15 minutes' THEN 1 ELSE budgets.requests + 1 END,
          window_started_at = CASE WHEN budgets.window_started_at <= NOW() - INTERVAL '15 minutes' THEN NOW() ELSE budgets.window_started_at END
        WHERE budgets.window_started_at <= NOW() - INTERVAL '15 minutes' OR budgets.requests < 150
        RETURNING budget_key
      `;
      return rows.length === 1;
    },
    async issue({ emailKey, sessionId, customerId, codeDigest }) {
      const rows = await sql`
        INSERT INTO returning_checkout_verifications (email_key, session_id, customer_id, code_digest, expires_at)
        VALUES (${emailKey}, ${sessionId}, ${customerId}, ${codeDigest}, NOW() + INTERVAL '10 minutes')
        ON CONFLICT (email_key) DO UPDATE SET
          session_id = EXCLUDED.session_id, customer_id = EXCLUDED.customer_id, code_digest = EXCLUDED.code_digest,
          issued_at = NOW(), expires_at = EXCLUDED.expires_at, attempts = 0, consumed_at = NULL,
          window_started_at = CASE WHEN returning_checkout_verifications.window_started_at <= NOW() - INTERVAL '1 hour'
            THEN NOW() ELSE returning_checkout_verifications.window_started_at END,
          issued_in_window = CASE WHEN returning_checkout_verifications.window_started_at <= NOW() - INTERVAL '1 hour'
            THEN 1 ELSE returning_checkout_verifications.issued_in_window + 1 END
        WHERE returning_checkout_verifications.issued_at <= NOW() - INTERVAL '1 minute'
          AND (returning_checkout_verifications.window_started_at <= NOW() - INTERVAL '1 hour' OR returning_checkout_verifications.issued_in_window < 3)
        RETURNING session_id
      `;
      return rows.length === 1;
    },
    async consume({ emailKey, sessionId, codeDigest }) {
      const rows = await sql`
        UPDATE returning_checkout_verifications
        SET attempts = attempts + 1, consumed_at = CASE WHEN code_digest = ${codeDigest} THEN NOW() ELSE NULL END
        WHERE email_key = ${emailKey} AND session_id = ${sessionId} AND consumed_at IS NULL AND expires_at > NOW() AND attempts < 5
        RETURNING CASE WHEN consumed_at IS NOT NULL THEN customer_id ELSE NULL END AS verified_customer_id
      `;
      const customerId = rows[0]?.verified_customer_id;
      return typeof customerId === "string" ? customerId : null;
    },
  };
}
