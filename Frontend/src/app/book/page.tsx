import { Suspense } from "react";
import { CardListSkeleton } from "@/components/ui/Skeleton";
import { getRoutes } from "@/lib/server-data";
import { BookingClient } from "./BookingClient";

type Search = Promise<{ vehicle?: string; route?: string; seats?: string; when?: string }>;

export default function BookPage({ searchParams }: { searchParams: Search }) {
  return (
    <Suspense
      fallback={
        <div style={{ padding: "2rem", maxWidth: "60rem", marginInline: "auto" }} role="status">
          <CardListSkeleton count={3} />
        </div>
      }
    >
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
