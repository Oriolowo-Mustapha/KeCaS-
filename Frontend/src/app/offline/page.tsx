"use client";

import Link from "next/link";
import styles from "../signin/signin.module.css";

export default function OfflinePage() {
  return (
    <main className={styles.main}>
      <div className={styles.sheet}>
        <Link href="/" className={styles.brand}>KeCaS</Link>
        <h1 className={styles.title}>You&apos;re offline</h1>
        <p className={styles.body}>
          KeCaS couldn&apos;t reach the campus network just now. Cached routes and fares
          remain available on the route board once reconnected or previously visited.
        </p>
        <div className={styles.footerLinks} style={{ marginTop: "1.5rem" }}>
          <button
            type="button"
            className={styles.submit}
            onClick={() => window.location.reload()}
          >
            Retry connection
          </button>
          <Link href="/" className={styles.back}>
            Open cached route board
          </Link>
        </div>
      </div>
    </main>
  );
}
