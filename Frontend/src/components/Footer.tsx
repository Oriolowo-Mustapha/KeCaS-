import Link from "next/link";
import styles from "./footer.module.css";

export function Footer() {
  return (
    <footer className={styles.footer} aria-label="About KeCaS">
      <div className={styles.cols}>
        <section className={styles.about}>
          <Link className={styles.brand} href="/" aria-label="KeCaS route board">
            <span className={styles.brandMark} aria-hidden="true">
              <svg viewBox="0 0 28 28">
                <path d="M5 22V6h18" />
                <path d="M5 14h13v8" />
                <circle cx="5" cy="22" r="2.5" />
                <circle cx="23" cy="6" r="2.5" />
                <circle cx="18" cy="14" r="2.5" />
              </svg>
            </span>
            <span>KeCaS</span>
          </Link>
          <p>Keke, cab, and shuttle transport for FUNAAB.</p>
          <p>Federal University of Agriculture, Abeokuta, Ogun State.</p>
        </section>

        <nav className={styles.footerNav} aria-label="Footer navigation">
          <h2>Go to</h2>
          <a href="#routes">Routes and fares</a>
          <a href="#verify">Check a vehicle</a>
          <a href="#notices">Service notices</a>
          <a href="#book">Request a seat</a>
          <Link href="/book">Passenger desk</Link>
          <Link href="/signup">Create account</Link>
          <Link href="/signin">Sign in</Link>
        </nav>

        <section className={styles.dataNote}>
          <h2>Data and privacy</h2>
          <p>
            Plate checks are limited to 20 per hour. Driver licence numbers and
            contact details are not shown to the public.
          </p>
        </section>
      </div>

      <p className={styles.wordmarkPrint} aria-hidden="true">
        KECAS · FUNAAB
      </p>

      <div className={styles.legal}>
        <Link href="#top" className={styles.backToTop}>
          Back to top
        </Link>
        <p>
          Image credit:{" "}
          <a
            href="https://commons.wikimedia.org/w/index.php?curid=187614741"
            rel="license"
          >
            “Keke the Nigerian super transport vehicle 02” by Adesolive, CC BY-SA
            4.0, via Wikimedia Commons
          </a>
          .
        </p>
      </div>
    </footer>
  );
}
