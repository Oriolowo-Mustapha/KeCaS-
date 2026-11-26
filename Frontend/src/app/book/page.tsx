import { Suspense } from "react";
import styles from "@/components/app/framed-sheet.module.css";
import { getRoutes } from "@/lib/server-data";
import { BookingClient } from "./BookingClient";

type Search = Promise<{ route?: string; seats?: string }>;

export default function BookPage({ searchParams }: { searchParams: Search }) {
  return (
    <Suspense fallback={<div className={styles.empty} role="status">Loading seat desk…</div>}>
      <BookContent searchParams={searchParams} />
    </Suspense>
  );
}

async function BookContent({ searchParams }: { searchParams: Search }) {
  const [{ route, seats }, routes] = await Promise.all([
    searchParams,
    getRoutes(),
  ]);

  return (
    <BookingClient
      routes={routes ?? []}
      initialRoute={route}
      initialSeats={seats}
    />
  );
}
