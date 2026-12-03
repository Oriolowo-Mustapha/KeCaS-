"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { forgotPassword } from "@/lib/app-api";
import styles from "../signin/signin.module.css";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setMessage(null);
    setBusy(true);
    const res = await forgotPassword(email.trim());
    setBusy(false);

    if (!res.ok) {
      setError(res.message);
      return;
    }

    setMessage(res.data.message);
  }

  return (
    <main className={styles.main}>
      <div className={styles.sheet}>
        <Link href="/" className={styles.brand}>KeCaS</Link>
        <h1 className={styles.title}>Reset your password</h1>
        <p className={styles.body}>
          Enter the email address for your KeCaS account to request a password reset link.
          The link expires in 15 minutes.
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

          {message ? (
            <div className={styles.carried} role="status">
              <p>{message}</p>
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
        </div>
      </div>
    </main>
  );
}
