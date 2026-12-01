import { Suspense } from "react";
import styles from "@/components/app/framed-sheet.module.css";
import { getRoutes } from "@/lib/server-data";
import { BookingClient } from "./BookingClient";

type Search = Promise<{ vehicle?: string; route?: string; seats?: string; when?: string }>;

export default function BookPage({ searchParams }: { searchParams: Search }) {
  return (
    <Suspense fallback={<div className={styles.empty} role="status">Loading seat desk…</div>}>
      <BookContent searchParams={searchParams} />
    </Suspense>
  );
}

async function BookContent({ searchParams }: { searchParams: Search }) {
  const [{ vehicle, route, seats, when }, routes] = await Promise.all([
    searchParams,
    getRoutes(),
  ]);

  return (
    <BookingClient
      routes={routes ?? []}
      initialVehicle={vehicle}
      initialRoute={route}
      initialSeats={seats}
      initialWhen={when}
    />
  );
}
