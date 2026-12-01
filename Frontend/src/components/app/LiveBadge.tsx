import styles from "./framed-sheet.module.css";

export function LiveBadge({ connected }: { connected: boolean }) {
  return (
    <span
      className={`${styles.badge} ${connected ? styles.badgeOk : styles.badgeWarn}`}
      title={connected ? "Receiving real-time updates" : "Reconnecting to live stream"}
    >
      {connected ? "● Live" : "○ Syncing"}
    </span>
  );
}
