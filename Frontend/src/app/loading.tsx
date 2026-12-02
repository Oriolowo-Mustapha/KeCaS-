import styles from "./loading.module.css";

export default function GlobalLoading() {
  return (
    <div className={styles.overlay} role="status" aria-live="polite" aria-label="Loading KeCaS">
      <div className={styles.card}>
        <svg className={styles.track} viewBox="0 0 144 28" aria-hidden="true">
          <line x1="16" y1="14" x2="128" y2="14" className={styles.line} />
          <circle cx="16" cy="14" r="4.5" className={styles.node} />
          <circle cx="72" cy="14" r="4.5" className={styles.node} />
          <circle cx="128" cy="14" r="4.5" className={styles.node} />
        </svg>
        <span className={styles.label}>Loading KeCaS…</span>
      </div>
    </div>
  );
}
