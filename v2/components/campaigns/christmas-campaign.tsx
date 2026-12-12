import styles from "./christmas-campaign.module.css";
import { ProtocolHero } from "./protocol-hero";

const frost = [
  [4, 12], [13, 21], [7, 35], [16, 43], [3, 53], [11, 65], [5, 81], [15, 90],
  [91, 11], [96, 24], [87, 33], [94, 45], [90, 57], [97, 71], [86, 82], [92, 92],
];

export function ChristmasAtmosphere() {
  return (
    <div className={styles.atmosphere} aria-hidden="true" data-christmas-atmosphere>
      <div className={styles.frost}>
        {frost.map(([x, y]) => <i key={x} style={{ left: `${x}%`, top: `${y}%` }} />)}
      </div>
    </div>
  );
}

export function ChristmasLaunch({ launchPreview }: { launchPreview: boolean }) {
  return (
    <section className={styles.launch} id="hard-dance-protocol" aria-labelledby="hard-dance-protocol-title">
      <ProtocolHero launchPreview={launchPreview} videoPreview />
    </section>
  );
}
