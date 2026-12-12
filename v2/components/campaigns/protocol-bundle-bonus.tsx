import { PROTOCOL_BONUS_PROJECT } from "@/lib/campaigns/protocol-editions";
import styles from "./protocol-bundle-bonus.module.css";

export function ProtocolBundleBonus() {
  return (
    <p className={styles.callout}>
      <span className={styles.label}>Bundle exclusive</span>
      <strong>Bonus FLP</strong>
      <span className={styles.name}>{PROTOCOL_BONUS_PROJECT}</span>
    </p>
  );
}
