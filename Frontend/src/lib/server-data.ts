import { cacheLife } from "next/cache";
import {
  faresResponseSchema,
  noticesResponseSchema,
  routesResponseSchema,
  type FareItem,
  type Notice,
  type Route,
} from "./schemas";

/**
 * Server-side reads of the anonymous public endpoints. Each fetch is cached
 * ("use cache") — the API itself caches these responses for 60 seconds
 * (DD-10) — and every response is validated at the boundary before it
 * renders. A failed or unexpected response returns null and the section
 * shows its honest empty state; the page never renders unvalidated data.
 */
const base = (
  process.env.API_URL ??
  process.env.NEXT_PUBLIC_API_URL ??
  "http://localhost:5118"
).replace(/\/+$/, "");

async function getJson<T>(
  path: string,
  parse: (body: unknown) => { success: true; data: T } | { success: false },
): Promise<T | null> {
  try {
    const response = await fetch(`${base}${path}`, {
      headers: { accept: "application/json" },
    });
    if (!response.ok) {
      return null;
    }
    const parsed = parse(await response.json());
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

export async function getRoutes(): Promise<Route[] | null> {
  "use cache";
  cacheLife("minutes");
  const body = await getJson("/api/v1/public/routes", (raw) =>
    routesResponseSchema.safeParse(raw),
  );
  return body?.items ?? null;
}

export async function getFares(): Promise<FareItem[] | null> {
  "use cache";
  cacheLife("minutes");
  const body = await getJson("/api/v1/public/fares", (raw) =>
    faresResponseSchema.safeParse(raw),
  );
  return body?.items ?? null;
}

export async function getNotices(): Promise<Notice[] | null> {
  "use cache";
  cacheLife("minutes");
  const body = await getJson("/api/v1/public/notices", (raw) =>
    noticesResponseSchema.safeParse(raw),
  );
  return body?.items ?? null;
}
