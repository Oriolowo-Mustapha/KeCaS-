"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { getMe, register } from "@/lib/app-api";
import {
  evaluatePassword,
  postAuthPath,
  validateSignUpInput,
  type SignUpField,
} from "@/lib/auth-validation";
import styles from "./signup.module.css";

interface Props {
  route?: string;
  seats?: string;
}

const SERVER_FIELD_MAP: Record<string, SignUpField> = {
  fullname: "fullName",
  email: "email",
  phone: "phone",
  password: "password",
};

function EyeIcon({ open }: { open: boolean }) {
  if (open) {
    return (
      <svg className={styles.eyeIcon} viewBox="0 0 24 24" aria-hidden="true">
        <path d="M17.94 17.94A10.94 10.94 0 0 1 12 20c-7 0-11-8-11-8a21.77 21.77 0 0 1 5.06-5.94" />
        <path d="M9.9 4.24A10.94 10.94 0 0 1 12 4c7 0 11 8 11 8a21.8 21.8 0 0 1-3.17 4.49" />
        <path d="M14.12 14.12a3 3 0 1 1-4.24-4.24" />
        <line x1="1" y1="1" x2="23" y2="23" />
      </svg>
    );
  }

  return (
    <svg className={styles.eyeIcon} viewBox="0 0 24 24" aria-hidden="true">
      <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
      <circle cx="12" cy="12" r="3" />
    </svg>
  );
}

export function SignUpForm({ route, seats }: Props) {
  const router = useRouter();
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  const [fieldErrors, setFieldErrors] = useState<Partial<Record<SignUpField, string>>>({});
  const [error, setError] = useState<string | null>(null);
  const [isDuplicateEmail, setIsDuplicateEmail] = useState(false);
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

  const checks = evaluatePassword(password);

  const params = new URLSearchParams();
  if (route) params.set("route", route);
  if (seats) params.set("seats", seats);
  const qs = params.toString();
  const signinHref = qs ? `/signin?${qs}` : "/signin";

  function clearFieldError(field: SignUpField) {
    setFieldErrors((prev) => {
      if (!prev[field]) return prev;
      const next = { ...prev };
      delete next[field];
      return next;
    });
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setIsDuplicateEmail(false);

    const validation = validateSignUpInput({
      fullName,
      email,
      phone,
      password,
      confirmPassword,
    });
    if (!validation.valid) {
      setFieldErrors(validation.errors);
      return;
    }

    setFieldErrors({});
    setBusy(true);
    const res = await register({
      fullName: fullName.trim(),
      email: email.trim(),
      password,
      phone: phone.trim() || null,
    });
    setBusy(false);

    if (!res.ok) {
      if (res.fields) {
        const mapped: Partial<Record<SignUpField, string>> = {};
        for (const [key, messages] of Object.entries(res.fields)) {
          const target = SERVER_FIELD_MAP[key.toLowerCase()];
          if (target && messages[0]) {
            mapped[target] = messages[0];
          }
        }
        setFieldErrors(mapped);
      }

      if (res.status === 409 || res.code === "User.EmailDuplicate") {
        setIsDuplicateEmail(true);
      }
      setError(res.message);
      return;
    }

    router.push(postAuthPath(res.data.roles, route, seats));
  }

  return (
    <form className={styles.form} onSubmit={onSubmit} noValidate>
      <div className={styles.field}>
        <label className={styles.label} htmlFor="signup-fullname">
          Full name
        </label>
        <input
          id="signup-fullname"
          type="text"
          autoComplete="name"
          maxLength={120}
          required
          className={styles.input}
          placeholder="e.g. Adebayo Oluwaseun"
          value={fullName}
          onChange={(e) => {
            setFullName(e.target.value);
            clearFieldError("fullName");
          }}
          aria-invalid={Boolean(fieldErrors.fullName)}
        />
        {fieldErrors.fullName ? (
          <span className={styles.fieldError}>{fieldErrors.fullName}</span>
        ) : null}
      </div>

      <div className={styles.field}>
        <label className={styles.label} htmlFor="signup-email">
          Email
        </label>
        <input
          id="signup-email"
          type="email"
          autoComplete="email"
          required
          className={styles.input}
          placeholder="you@funaab.edu.ng"
          value={email}
          onChange={(e) => {
            setEmail(e.target.value);
            clearFieldError("email");
          }}
          aria-invalid={Boolean(fieldErrors.email)}
        />
        {fieldErrors.email ? (
          <span className={styles.fieldError}>{fieldErrors.email}</span>
        ) : null}
      </div>

      <div className={styles.field}>
        <label className={styles.label} htmlFor="signup-phone">
          Phone number (optional)
        </label>
        <input
          id="signup-phone"
          type="tel"
          autoComplete="tel"
          maxLength={20}
          className={styles.input}
          placeholder="e.g. 0803 123 4567"
          value={phone}
          onChange={(e) => {
            setPhone(e.target.value);
            clearFieldError("phone");
          }}
          aria-invalid={Boolean(fieldErrors.phone)}
        />
        {fieldErrors.phone ? (
          <span className={styles.fieldError}>{fieldErrors.phone}</span>
        ) : null}
      </div>

      <div className={styles.field}>
        <label className={styles.label} htmlFor="signup-password">
          Password
        </label>
        <div className={styles.passwordWrap}>
          <input
            id="signup-password"
            type={showPassword ? "text" : "password"}
            autoComplete="new-password"
            required
            className={styles.input}
            value={password}
            onChange={(e) => {
              setPassword(e.target.value);
              clearFieldError("password");
            }}
            aria-invalid={Boolean(fieldErrors.password)}
          />
          <button
            type="button"
            className={styles.eyeBtn}
            aria-label={showPassword ? "Hide password" : "Show password"}
            aria-pressed={showPassword}
            title={showPassword ? "Hide password" : "Show password"}
            onClick={() => setShowPassword((prev) => !prev)}
          >
            <EyeIcon open={showPassword} />
          </button>
        </div>
        <ul className={styles.checklist} aria-label="Password requirements">
          <li className={checks.minLength ? styles.checkItemMet : styles.checkItem}>
            {checks.minLength ? "✓" : "○"} 10+ characters
          </li>
          <li className={checks.hasLetter ? styles.checkItemMet : styles.checkItem}>
            {checks.hasLetter ? "✓" : "○"} At least one letter
          </li>
          <li className={checks.hasDigit ? styles.checkItemMet : styles.checkItem}>
            {checks.hasDigit ? "✓" : "○"} At least one number
          </li>
        </ul>
        {fieldErrors.password ? (
          <span className={styles.fieldError}>{fieldErrors.password}</span>
        ) : null}
      </div>

      <div className={styles.field}>
        <label className={styles.label} htmlFor="signup-confirm">
          Confirm password
        </label>
        <div className={styles.passwordWrap}>
          <input
            id="signup-confirm"
            type={showConfirmPassword ? "text" : "password"}
            autoComplete="new-password"
            required
            className={styles.input}
            value={confirmPassword}
            onChange={(e) => {
              setConfirmPassword(e.target.value);
              clearFieldError("confirmPassword");
            }}
            aria-invalid={Boolean(fieldErrors.confirmPassword)}
          />
          <button
            type="button"
            className={styles.eyeBtn}
            aria-label={showConfirmPassword ? "Hide confirm password" : "Show confirm password"}
            aria-pressed={showConfirmPassword}
            title={showConfirmPassword ? "Hide confirm password" : "Show confirm password"}
            onClick={() => setShowConfirmPassword((prev) => !prev)}
          >
            <EyeIcon open={showConfirmPassword} />
          </button>
        </div>
        {fieldErrors.confirmPassword ? (
          <span className={styles.fieldError}>{fieldErrors.confirmPassword}</span>
        ) : null}
      </div>

      {error ? (
        <div className={styles.error} role="alert">
          <span>{error}</span>
          {isDuplicateEmail ? (
            <>
              {" "}
              <Link href={signinHref} className={styles.back}>
                Sign in instead
              </Link>
            </>
          ) : null}
        </div>
      ) : null}

      <button id="sign-up-submit" type="submit" className={styles.submit} disabled={busy}>
        {busy ? "Creating account…" : "Create passenger account"}
      </button>
    </form>
  );
}
