import { Suspense } from "react";
import { redirect } from "next/navigation";

type Search = Promise<{ class?: string }>;

export default function RoutesPage({ searchParams }: { searchParams: Search }) {
  return (
    <Suspense fallback={null}>
      <RoutesRedirect searchParams={searchParams} />
    </Suspense>
  );
}

async function RoutesRedirect({ searchParams }: { searchParams: Search }) {
  const { class: classParam } = await searchParams;
  const upper = classParam?.trim().toUpperCase();
  if (upper === "KEKE" || upper === "CAB" || upper === "SHUTTLE") {
    redirect(`/book?vehicle=${upper}`);
  }
  redirect("/book");
  return null;
}
