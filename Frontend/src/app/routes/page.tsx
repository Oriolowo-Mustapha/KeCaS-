import { Suspense } from "react";
import type { Metadata } from "next";
import { getFares, getRoutes } from "@/lib/server-data";
import type { RouteBoardFilter } from "@/lib/route-board";
import { boardRows } from "@/lib/schemas";
import { RouteBoardClient } from "./RouteBoardClient";
import styles from "./routes.module.css";

export const metadata: Metadata = {
  title: "Route board · KeCaS",
  description:
    "All live FUNAAB keke, cab, and shuttle routes, stop sequences, and published union fares.",
};

type Search = Promise<{ class?: string; q?: string }>;

function parseClassFilter(raw?: string): RouteBoardFilter {
  const upper = raw?.trim().toUpperCase();
  if (upper === "KEKE" || upper === "CAB" || upper === "SHUTTLE") {
    return upper;
  }
  return "ALL";
}

export default function RoutesPage({ searchParams }: { searchParams: Search }) {
  return (
    <Suspense fallback={<div className={styles.page} role="status">Loading route board…</div>}>
      <RoutesContent searchParams={searchParams} />
    </Suspense>
  );
}

async function RoutesContent({ searchParams }: { searchParams: Search }) {
  const [{ class: classParam, q }, routes, fares] = await Promise.all([
    searchParams,
    getRoutes(),
    getFares(),
  ]);

  const rows = routes ? boardRows(routes, fares ?? []) : null;

  return (
    <RouteBoardClient
      rows={rows}
      initialFilter={parseClassFilter(classParam)}
      initialQuery={q ?? ""}
    />
  );
}
