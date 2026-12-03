"use client";

import { useEffect, useState, type FormEvent } from "react";
import { Eye, EyeOff } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { getMe, login } from "@/lib/app-api";
import { postAuthPath } from "@/lib/auth-validation";
import styles from "./signin.module.css";
import signupStyles from "../signup/signup.module.css";

interface Props {
  route?: string;
  seats?: string;
}

const DEMO_ACCOUNTS = [
  { label: "Passenger", email: "passenger@kecas.test" },
  { label: "Driver", email: "driver@kecas.test" },
  { label: "Operator", email: "operator@kecas.test" },
  { label: "Manager", email: "manager@kecas.test" },
  { label: "Admin", email: "admin@kecas.test" },
] as const;

export function SignInForm({ route, seats }: Props) {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let active = true;
    getMe().then((res) => {
      if (active && res.ok) {
        router.replace(postAuthPath(res.data.roles, route, seats));
      }
    });
    return () => {
      active = false;
    };
  }, [route, seats, router]);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    const res = await login(email.trim(), password);
    setBusy(false);

    if (!res.ok) {
      setError(res.message);
      return;
    }

    router.push(postAuthPath(res.data.roles, route, seats));
  }

  return (
    <>
      <div className={styles.quickRow} role="group" aria-label="Quick-fill seeded test accounts">
        <span className={styles.quickLabel}>Test role:</span>
        {DEMO_ACCOUNTS.map((acct) => (
          <button
            key={acct.email}
            type="button"
            className={styles.quickBtn}
            onClick={() => setEmail(acct.email)}
          >
            {acct.label}
          </button>
        ))}
      </div>

      <form className={styles.form} onSubmit={onSubmit}>
        <div className={styles.field}>
          <label className={styles.label} htmlFor="signin-email">
            Email
          </label>
          <input
            id="signin-email"
            type="email"
            name="email"
            autoComplete="username"
            required
            className={styles.input}
            placeholder="you@funaab.edu.ng"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </div>

        <div className={styles.field}>
          <div className={styles.labelRow}>
            <label className={styles.label} htmlFor="signin-password">
              Password
            </label>
            <Link href="/forgot-password" className={styles.forgotLink}>
              Forgot password?
            </Link>
          </div>
          <div className={signupStyles.passwordWrap}>
            <input
              id="signin-password"
              name="password"
              type={showPassword ? "text" : "password"}
              autoComplete="current-password"
              required
              className={`${styles.input} ${signupStyles.passwordInput}`}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
            <button
              type="button"
              className={signupStyles.eyeBtn}
              aria-controls="signin-password"
              aria-label={showPassword ? "Hide password" : "Show password"}
              onClick={() => setShowPassword((visible) => !visible)}
            >
              {showPassword ? <EyeOff size={18} aria-hidden="true" /> : <Eye size={18} aria-hidden="true" />}
            </button>
          </div>
        </div>

        {error ? (
          <div className={styles.error} role="alert">
            {error}
          </div>
        ) : null}

        <button id="sign-in-submit" type="submit" className={styles.submit} disabled={busy}>
          {busy ? "Signing in…" : "Sign in"}
        </button>
      </form>
    </>
  );
}
