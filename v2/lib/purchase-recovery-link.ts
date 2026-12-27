export const purchaseRecoveryHref = process.env.NODE_ENV === "development"
  ? "/recover-purchase"
  : process.env.NEXT_PUBLIC_STORE_RECOVERY_LINK_ENABLED === "true"
    ? "https://download.akasounds.com/recover-purchase"
    : null;
