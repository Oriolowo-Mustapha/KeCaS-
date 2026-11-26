import { problemSchema, vehicleSchema, type Vehicle } from "./schemas";

/**
 * The browser side of the API: the live plate checker (FR-22). Same origin
 * rules apply — the API allows the configured origin with credentials, and
 * every state-changing call must carry the CSRF double-submit token (§8.2):
 * the middleware issues the readable `csrf` cookie on any response, so the
 * client does a cheap GET handshake when the token is missing, then echoes
 * it in the X-CSRF-Token header.
 */
const base = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:5118";
export const API_BASE = base;

export type ApiResult<T> =
  | { ok: true; data: T }
  | {
      ok: false;
      status: number;
      code?: string;
      message: string;
      fields?: Record<string, string[]>;
    };

/**
 * Shared browser API client: sends credentials (`kecas_session` httpOnly cookie)
 * and echoes the `csrf` double-submit token on state-changing requests,
 * refreshing once if missing or stale (403).
 */
export async function apiFetch<T = unknown>(
  path: string,
  options: {
    method?: "GET" | "POST" | "PATCH" | "PUT" | "DELETE";
    body?: unknown;
    signal?: AbortSignal;
    skipCsrf?: boolean;
  } = {},
): Promise<ApiResult<T>> {
  const method = options.method ?? "GET";
  const needsCsrf = method !== "GET" && !options.skipCsrf;

  let csrf = needsCsrf ? readCsrfCookie() : null;
  if (needsCsrf && !csrf) {
    csrf = await refreshCsrf();
  }

  const send = (token: string | null) =>
    fetch(`${base}${path}`, {
      method,
      credentials: "include",
      signal: options.signal,
      headers: {
        accept: "application/json",
        ...(options.body !== undefined ? { "content-type": "application/json" } : {}),
        ...(token ? { "x-csrf-token": token } : {}),
      },
      ...(options.body !== undefined ? { body: JSON.stringify(options.body) } : {}),
    });

  let response: Response;
  try {
    response = await send(csrf);
  } catch {
    return {
      ok: false,
      status: 0,
      message: "Could not reach the KeCaS API. Check that the backend is running.",
    };
  }

  if (needsCsrf && response.status === 403) {
    const fresh = await refreshCsrf();
    try {
      response = await send(fresh);
    } catch {
      return {
        ok: false,
        status: 0,
        message: "Could not reach the KeCaS API. Check that the backend is running.",
      };
    }
  }

  if (response.status === 204) {
    return { ok: true, data: undefined as T };
  }

  const raw = await response.json().catch(() => null);
  if (!response.ok) {
    const problem = problemSchema.safeParse(raw);
    const fields = problem.success ? problem.data.fields : undefined;
    const firstFieldMessage = fields
      ? Object.values(fields).flat().find((msg) => msg.trim().length > 0)
      : undefined;
    return {
      ok: false,
      status: response.status,
      code: problem.success ? problem.data.code : undefined,
      fields,
      message:
        (problem.success && (problem.data.detail || firstFieldMessage || problem.data.title)) ||
        `Request failed (${response.status}).`,
    };
  }

  return { ok: true, data: raw as T };
}

export type VerifyOutcome =
  | { kind: "found"; vehicle: Vehicle }
  | { kind: "unknown"; message: string }
  | { kind: "limited"; message: string }
  | { kind: "unreachable"; message: string };

function readCsrfCookie(): string | null {
  const match = document.cookie.match(/(?:^|;\s*)csrf=([^;]*)/);
  return match ? decodeURIComponent(match[1]) : null;
}

/** Any GET refreshes the `csrf` cookie; use the lightest anonymous read. */
async function refreshCsrf(): Promise<string | null> {
  try {
    await fetch(`${base}/api/v1/public/routes`, {
      method: "GET",
      credentials: "include",
      headers: { accept: "application/json" },
    });
    return readCsrfCookie();
  } catch {
    return null;
  }
}

async function postVerify(
  plate: string,
  csrf: string | null,
  signal?: AbortSignal,
): Promise<Response> {
  return fetch(`${base}/api/v1/public/verify-vehicle`, {
    method: "POST",
    credentials: "include",
    signal,
    headers: {
      "content-type": "application/json",
      accept: "application/json",
      ...(csrf ? { "x-csrf-token": csrf } : {}),
    },
    body: JSON.stringify({ plateNumber: plate }),
  });
}

export async function verifyVehicle(
  plate: string,
  signal?: AbortSignal,
): Promise<VerifyOutcome> {
  let csrf = readCsrfCookie();
  if (!csrf) {
    csrf = await refreshCsrf();
  }

  let response: Response;
  try {
    response = await postVerify(plate, csrf, signal);
  } catch {
    return {
      kind: "unreachable",
      message: "The registry is not answering. Try again in a moment.",
    };
  }

  // §8.2: a stale token 403s without consuming a rate-limit permit — refresh
  // the token once and retry before giving up.
  if (response.status === 403) {
    const fresh = await refreshCsrf();
    try {
      response = await postVerify(plate, fresh, signal);
    } catch {
      return {
        kind: "unreachable",
        message: "The registry is not answering. Try again in a moment.",
      };
    }
  }

  if (response.status === 404) {
    return {
      kind: "unknown",
      message:
        "No KeCaS vehicle wears that plate. Check the plate painted on the vehicle and try again.",
    };
  }

  if (response.status === 429) {
    return {
      kind: "limited",
      message:
        "That was this hour's last check; the registry allows 20 checks per hour from one device, so it cannot be scraped.",
    };
  }

  if (response.status === 422 || response.status === 400) {
    const problem = problemSchema.safeParse(await response.json().catch(() => null));
    return {
      kind: "unknown",
      message: problem.success
        ? (problem.data.detail ?? "Check the plate and try again.")
        : "Check the plate and try again.",
    };
  }

  if (!response.ok) {
    return {
      kind: "unreachable",
      message: "The registry is not answering. Try again in a moment.",
    };
  }

  const parsed = vehicleSchema.safeParse(await response.json().catch(() => null));
  if (!parsed.success) {
    return {
      kind: "unreachable",
      message: "The registry answered in a shape we do not know.",
    };
  }

  return { kind: "found", vehicle: parsed.data };
}
