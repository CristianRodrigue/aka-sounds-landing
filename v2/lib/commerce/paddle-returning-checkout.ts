import type { PaddlePurchase } from "./christmas-checkout-discount";
import { CHRISTMAS_RETURNING_PERCENT } from "../campaigns/protocol-editions";
import { PADDLE_DISCOUNT_ID_PATTERN } from "../campaigns/christmas-returning-config";

const validCustomerId = /^ctm_[a-z0-9]{26}$/;

export const PADDLE_SANDBOX_API_KEY_PATTERN = /^pdl_sdbx_apikey_[a-z0-9]{26}_[A-Za-z0-9]{22}_[A-Za-z0-9]{3}$/;
export const PADDLE_LIVE_API_KEY_PATTERN = /^pdl_live_apikey_[a-z0-9]{26}_[A-Za-z0-9]{22}_[A-Za-z0-9]{3}$/;

type Customer = { id: string; email: string; status: string };
type PaddleResponse<T> = { data: T; meta?: { pagination?: { has_more?: boolean; next?: string | null } } };
type PrivateTransactionInput = {
  readonly customer_id: string;
  readonly items: readonly [{ readonly price_id: string; readonly quantity: 1 }];
  readonly custom_data: { readonly purchase_session_id: string };
  readonly discount: { readonly type: "percentage"; readonly amount: string; readonly description: string; readonly recur: false };
  readonly discount_id?: never;
};

type LivePrivateDiscount = { readonly id: string; readonly expiresAt: number; readonly priceIds: readonly string[] };
type DiscountResource = {
  readonly id: string; readonly amount: string; readonly type: string; readonly mode: string;
  readonly enabled_for_checkout: boolean; readonly code: string | null; readonly recur: boolean;
  readonly status: string; readonly expires_at: string | null; readonly restrict_to: readonly string[] | null;
};

export function createPaddleReturningCheckout(apiKey: string, fetchImpl: typeof fetch = fetch, live?: LivePrivateDiscount) {
  const origin = live ? "https://api.paddle.com" : "https://sandbox-api.paddle.com";
  if (!(live ? PADDLE_LIVE_API_KEY_PATTERN : PADDLE_SANDBOX_API_KEY_PATTERN).test(apiKey)) {
    throw new Error(live ? "PADDLE_LIVE_KEY_REQUIRED" : "PADDLE_SANDBOX_KEY_REQUIRED");
  }

  async function request<T>(path: string, payload?: unknown, method = payload === undefined ? "GET" : "POST"): Promise<PaddleResponse<T>> {
    const url = new URL(path, origin);
    if (url.origin !== origin) throw new Error("PADDLE_ORIGIN_MISMATCH");
    const response = await fetchImpl(url, {
      method,
      headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json", "Paddle-Version": "1" },
      body: payload === undefined ? undefined : JSON.stringify(payload),
      redirect: "error", cache: "no-store", signal: AbortSignal.timeout(8000),
    });
    if (!response.ok) throw new Error(`PADDLE_HTTP_${response.status}`);
    return response.json() as Promise<PaddleResponse<T>>;
  }

  return {
    async findCustomer(email: string): Promise<string | null> {
      const query = new URLSearchParams({ email, status: "active" });
      const { data } = await request<Customer[]>(`/customers?${query}`);
      const match = data.find((customer) => customer.status === "active" && customer.email.toLowerCase() === email && validCustomerId.test(customer.id));
      return match?.id ?? null;
    },
    async *completedPurchasePages(customerId: string): AsyncGenerator<readonly PaddlePurchase[]> {
      if (!validCustomerId.test(customerId)) throw new Error("PADDLE_INVALID_CUSTOMER");
      const filters = new URLSearchParams({ customer_id: customerId, status: "completed", include: "adjustments_totals", per_page: "30" });
      for (let page = 0; page < 20; page++) {
        const result = await request<readonly PaddlePurchase[]>(`/transactions?${filters}`);
        // Live eligibility must use Paddle's net total after refunds and adjustments.
        yield live ? result.data.filter((purchase) => typeof purchase.details?.adjusted_totals?.grand_total === "string") : result.data;
        if (!result.meta?.pagination?.has_more) return;
        const next = new URL(result.meta.pagination.next ?? "", origin);
        const after = next.searchParams.get("after");
        if (next.origin !== origin || next.pathname !== "/transactions" || !after || filters.get("after") === after) throw new Error("PADDLE_HISTORY_CURSOR_INVALID");
        filters.set("after", after);
      }
      throw new Error("PADDLE_HISTORY_EXCEEDS_LOOKUP_LIMIT");
    },
    async createPrivateCheckout(input: PrivateTransactionInput) {
      const customerId = input.customer_id;
      if (!validCustomerId.test(customerId)) throw new Error("PADDLE_INVALID_CUSTOMER");
      if (live) {
        if (!PADDLE_DISCOUNT_ID_PATTERN.test(live.id) || !live.priceIds.includes(input.items[0].price_id)
          || Number(input.discount.amount) !== CHRISTMAS_RETURNING_PERCENT || !(live.expiresAt > Date.now())) {
          throw new Error("PADDLE_LIVE_RETURNING_OFFER_NOT_ALLOWED");
        }
        const { data: configured } = await request<DiscountResource>(`/discounts/${live.id}`);
        if (!matchesLiveDiscount(configured, live)) throw new Error("PADDLE_LIVE_RETURNING_DISCOUNT_MISCONFIGURED");
      }
      const auth = await request<{ customer_auth_token: string; expires_at: string }>(`/customers/${customerId}/auth-token`, undefined, "POST");
      if (!/^pca_[A-Za-z0-9_]+$/.test(auth.data.customer_auth_token) || !(Date.parse(auth.data.expires_at) > Date.now())) throw new Error("PADDLE_INVALID_AUTH_TOKEN");
      if (live && !(live.expiresAt > Date.now())) throw new Error("PADDLE_LIVE_RETURNING_OFFER_EXPIRED");
      const { data } = await request<{
        id: string; customer_id: string; status: string;
        discount_id: string; discount: DiscountResource;
      }>("/transactions?include=discount", {
        collection_mode: "automatic",
        customer_id: customerId,
        items: input.items,
        custom_data: input.custom_data,
        ...(live ? { discount_id: live.id } : { discount: input.discount }),
      });
      if (!/^txn_[a-z0-9]{26}$/.test(data.id) || data.customer_id !== customerId || !["draft", "ready"].includes(data.status)
        || !data.discount || data.discount_id !== data.discount.id || data.discount.mode !== (live ? "standard" : "custom") || data.discount.type !== "percentage"
        || (live && !matchesLiveDiscount(data.discount, live))
        || Number(data.discount.amount) !== Number(input.discount.amount) || data.discount.enabled_for_checkout !== false) {
        throw new Error("PADDLE_PRIVATE_DISCOUNT_NOT_CONFIRMED");
      }
      return { transactionId: data.id, customerAuthToken: auth.data.customer_auth_token };
    },
  };
}

function matchesLiveDiscount(discount: DiscountResource, live: LivePrivateDiscount): boolean {
  const restricted = discount.restrict_to;
  return discount.id === live.id && discount.mode === "standard" && discount.status === "active"
    && discount.type === "percentage" && Number(discount.amount) === CHRISTMAS_RETURNING_PERCENT
    && discount.enabled_for_checkout === false && discount.code === null && discount.recur === false
    && Date.parse(discount.expires_at ?? "") === live.expiresAt && Date.now() < live.expiresAt
    && Array.isArray(restricted) && restricted.length === live.priceIds.length && live.priceIds.every((priceId) => restricted.includes(priceId));
}
