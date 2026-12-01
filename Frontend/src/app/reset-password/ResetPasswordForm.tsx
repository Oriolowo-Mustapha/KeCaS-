"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { resetPassword } from "@/lib/app-api";
import { evaluatePassword } from "@/lib/auth-validation";
import styles from "../signin/signin.module.css";
import signupStyles from "../signup/signup.module.css";

function EyeIcon({ visible }: { visible: boolean }) {
  return visible ? (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
      <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94" />
      <path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19" />
      <line x1="1" y1="1" x2="23" y2="23" />
    </svg>
  ) : (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
      <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
      <circle cx="12" cy="12" r="3" />
    </svg>
  );
}

export function ResetPasswordForm() {
  const searchParams = useSearchParams();
  const [token, setToken] = useState(searchParams.get("token") ?? "");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showNew, setShowNew] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  const checks = evaluatePassword(newPassword);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);

    if (!token.trim()) {
      setError("Paste the reset token from your reset link.");
      return;
    }
    if (!checks.valid) {
      setError("Choose a password that meets all requirements below.");
      return;
    }
    if (newPassword !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }

    setBusy(true);
    const res = await resetPassword(token.trim(), newPassword);
    setBusy(false);

    if (!res.ok) {
      setError(res.message);
      return;
    }

    setDone(true);
  }

  if (done) {
    return (
      <div className={styles.carried} role="status">
        <div>
          <p><strong>Password updated.</strong> All previous sessions have been signed out.</p>
          <p style={{ marginTop: "0.75rem" }}>
            <Link href="/signin" className={styles.forgotLink}>
              Sign in with your new password →
            </Link>
          </p>
        </div>
      </div>
    );
  }

  return (
    <form className={styles.form} onSubmit={onSubmit}>
      <div className={styles.field}>
        <label className={styles.label} htmlFor="reset-token">
          Reset token
        </label>
        <input
          id="reset-token"
          type="text"
          required
          className={styles.input}
          placeholder="Paste your reset token"
          value={token}
          onChange={(e) => setToken(e.target.value)}
        />
      </div>

      <div className={styles.field}>
        <label className={styles.label} htmlFor="reset-password">
          New password
        </label>
        <div className={signupStyles.passwordWrap}>
          <input
            id="reset-password"
            type={showNew ? "text" : "password"}
            autoComplete="new-password"
            required
            className={`${styles.input} ${signupStyles.passwordInput}`}
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
          />
          <button
            type="button"
            className={signupStyles.eyeBtn}
            onClick={() => setShowNew((v) => !v)}
            aria-label={showNew ? "Hide new password" : "Show new password"}
          >
            <EyeIcon visible={showNew} />
          </button>
        </div>
        <ul className={signupStyles.rulesList} aria-label="Password requirements">
          <li className={checks.minLength ? signupStyles.ruleOk : signupStyles.rulePending}>
            At least 10 characters
          </li>
          <li className={checks.hasLetter ? signupStyles.ruleOk : signupStyles.rulePending}>
            At least one letter
          </li>
          <li className={checks.hasDigit ? signupStyles.ruleOk : signupStyles.rulePending}>
            At least one number
          </li>
          <li className={checks.notCommon ? signupStyles.ruleOk : signupStyles.rulePending}>
            Not a common password
          </li>
        </ul>
      </div>

      <div className={styles.field}>
        <label className={styles.label} htmlFor="reset-confirm">
          Confirm new password
        </label>
        <div className={signupStyles.passwordWrap}>
          <input
            id="reset-confirm"
            type={showConfirm ? "text" : "password"}
            autoComplete="new-password"
            required
            className={`${styles.input} ${signupStyles.passwordInput}`}
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
          />
          <button
            type="button"
            className={signupStyles.eyeBtn}
            onClick={() => setShowConfirm((v) => !v)}
            aria-label={showConfirm ? "Hide confirm password" : "Show confirm password"}
          >
            <EyeIcon visible={showConfirm} />
          </button>
        </div>
      </div>

      {error ? (
        <div className={styles.error} role="alert">
          {error}
        </div>
      ) : null}

      <button type="submit" className={styles.submit} disabled={busy}>
        {busy ? "Updating password…" : "Update password"}
      </button>
    </form>
  );
}
