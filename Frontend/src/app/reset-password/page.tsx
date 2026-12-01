import { Suspense } from "react";
import Link from "next/link";
import { ResetPasswordForm } from "./ResetPasswordForm";
import styles from "../signin/signin.module.css";

export default function ResetPasswordPage() {
  return (
    <main className={styles.main}>
      <div className={styles.sheet}>
        <Link href="/" className={styles.brand}>KeCaS</Link>
        <h1 className={styles.title}>Choose a new password</h1>
        <p className={styles.body}>
          Set a strong password with at least 10 characters, including letters and numbers.
        </p>

        <Suspense fallback={<p className={styles.body}>Loading reset form…</p>}>
          <ResetPasswordForm />
        </Suspense>

        <div className={styles.footerLinks}>
          <Link href="/signin" className={styles.back}>
            Back to sign in
          </Link>
          <Link href="/forgot-password" className={styles.back}>
            Request a new token
          </Link>
        </div>
      </div>
    </main>
  );
}
