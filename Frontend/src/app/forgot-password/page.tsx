"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { forgotPassword } from "@/lib/app-api";
import styles from "../signin/signin.module.css";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<{
    message: string;
    devResetUrl?: string;
    devResetToken?: string;
  } | null>(null);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setResult(null);
    setBusy(true);
    const res = await forgotPassword(email.trim());
    setBusy(false);

    if (!res.ok) {
      setError(res.message);
      return;
    }

    setResult({
      message: res.data.message,
      devResetUrl: res.data.devResetUrl,
      devResetToken: res.data.devResetToken,
    });
  }

  return (
    <main className={styles.main}>
      <div className={styles.sheet}>
        <Link href="/" className={styles.brand}>KeCaS</Link>
        <h1 className={styles.title}>Reset your password</h1>
        <p className={styles.body}>
          Enter the email address for your KeCaS account. We&apos;ll issue a single-use
          reset token valid for 15 minutes.
        </p>

        <form className={styles.form} onSubmit={onSubmit}>
          <div className={styles.field}>
            <label className={styles.label} htmlFor="forgot-email">
              Email
            </label>
            <input
              id="forgot-email"
              type="email"
              autoComplete="email"
              required
              className={styles.input}
              placeholder="you@funaab.edu.ng"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </div>

          {error ? (
            <div className={styles.error} role="alert">
              {error}
            </div>
          ) : null}

          {result ? (
            <div className={styles.carried} role="status">
              <div>
                <p>{result.message}</p>
                {result.devResetUrl ? (
                  <p style={{ marginTop: "0.5rem" }}>
                    <Link href={result.devResetUrl} className={styles.forgotLink}>
                      Open password reset page →
                    </Link>
                  </p>
                ) : null}
              </div>
            </div>
          ) : null}

          <button type="submit" className={styles.submit} disabled={busy}>
            {busy ? "Issuing reset link…" : "Send reset instructions"}
          </button>
        </form>

        <div className={styles.footerLinks}>
          <Link href="/signin" className={styles.back}>
            Back to sign in
          </Link>
          <Link href="/reset-password" className={styles.back}>
            Have a reset token?
          </Link>
        </div>
      </div>
    </main>
  );
}
