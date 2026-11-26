import { Suspense } from "react";
import Link from "next/link";
import { SignInForm } from "./SignInForm";
import styles from "./signin.module.css";

type Search = Promise<{ route?: string; seats?: string }>;

/**
 * The hand-off from the booking dialog or the footer/staff link.
 * Carries any pre-selected route and seat count forward after sign-in.
 */
export default function SignInPage({ searchParams }: { searchParams: Search }) {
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
  const signupHref = qs ? `/signup?${qs}` : "/signup";

  return (
    <div className={styles.sheet}>
      <Link href="/" className={styles.brand}>KeCaS</Link>
      <h1 className={styles.title} id="sign-in-title">Sign in to KeCaS</h1>
      <p className={styles.body}>
        Passengers sign in to request and track seats; drivers and union staff
        sign in to run the rank.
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
          , selected for this request after sign-in.
        </p>
      ) : null}

      <SignInForm route={route} seats={seats} />

      <div className={styles.footerLinks}>
        <Link href={signupHref} className={styles.back}>
          Create a passenger account
        </Link>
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
