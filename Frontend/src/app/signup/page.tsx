import { Suspense } from "react";
import Link from "next/link";
import { SignUpForm } from "./SignUpForm";
import styles from "./signup.module.css";

type Search = Promise<{ route?: string; seats?: string }>;

/**
 * Public passenger self-registration.
 * Carries any pre-selected route and seat count forward after sign-up.
 */
export default function SignUpPage({ searchParams }: { searchParams: Search }) {
  return (
    <main className={styles.main}>
      <Suspense fallback={<div className={styles.sheet} aria-busy="true" />}>
        <Sheet searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function Sheet({ searchParams }: { searchParams: Search }) {
  const { route, seats } = await searchParams;

  const params = new URLSearchParams();
  if (route) params.set("route", route);
  if (seats) params.set("seats", seats);
  const qs = params.toString();
  const signinHref = qs ? `/signin?${qs}` : "/signin";

  return (
    <div className={styles.sheet}>
      <Link href="/" className={styles.brand}>
        KeCaS
      </Link>
      <h1 className={styles.title} id="sign-up-title">
        Create your KeCaS account
      </h1>
      <p className={styles.body}>
        Register as a passenger to request seats and track your ride codes across
        campus. Drivers and union staff receive accounts from an administrator.
      </p>

      {route || seats ? (
        <p className={styles.carried}>
          {route ? (
            <>
              Route <strong>{route}</strong>
            </>
          ) : null}
          {route && seats ? " · " : ""}
          {seats ? (
            <>
              <strong>{seats}</strong> seat{seats === "1" ? "" : "s"} requested
            </>
          ) : null}
          , selected for this request after sign-up.
        </p>
      ) : null}

      <SignUpForm route={route} seats={seats} />

      <div className={styles.switchBanner}>
        <span>Already have a KeCaS account?</span>
        <Link href={signinHref} className={styles.back}>
          Sign in instead
        </Link>
      </div>

      <div className={styles.footerLinks}>
        <Link href="/" className={styles.back}>
          Back to the route board
        </Link>
        <Link href="/book" className={styles.back}>
          Send anonymous feedback
        </Link>
      </div>
    </div>
  );
}
