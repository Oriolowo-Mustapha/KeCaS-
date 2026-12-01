export const SESSION_STORAGE_KEY = "kecas.session.v1";
export const SESSION_EVENT = "kecas:session-changed";
export const SESSION_TTL_MS = 3 * 24 * 60 * 60 * 1000;

export interface CachedSessionUser {
  id: string;
  fullName: string;
  email: string;
  roles: string[];
  permissions: string[];
  expiresAtUtc?: string;
}

interface CachedSession {
  user: CachedSessionUser;
  expiresAtUtc: string;
}

let cachedRaw: string | null | undefined;
let cachedParsed: CachedSessionUser | null = null;

export function isSessionExpired(
  expiresAtUtc: string | undefined,
  nowMs: number = Date.now(),
): boolean {
  if (!expiresAtUtc) return true;
  const parsedMs = Date.parse(expiresAtUtc);
  if (Number.isNaN(parsedMs)) return true;
  return parsedMs <= nowMs;
}

function defaultStorage(): Storage | undefined {
  return typeof window !== "undefined" ? window.localStorage : undefined;
}

function emitSessionChanged(): void {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new Event(SESSION_EVENT));
  }
}

export function readCachedSession(
  storage: Pick<Storage, "getItem" | "removeItem"> | undefined = defaultStorage(),
  nowMs: number = Date.now(),
): CachedSessionUser | null {
  if (!storage) return null;

  let raw: string | null = null;
  try {
    raw = storage.getItem(SESSION_STORAGE_KEY);
  } catch {
    return null;
  }

  if (!raw) return null;

  try {
    const parsed = JSON.parse(raw) as Partial<CachedSession>;
    if (
      !parsed ||
      typeof parsed !== "object" ||
      !parsed.user ||
      typeof parsed.user.id !== "string" ||
      !Array.isArray(parsed.user.roles) ||
      isSessionExpired(parsed.expiresAtUtc, nowMs)
    ) {
      storage.removeItem(SESSION_STORAGE_KEY);
      return null;
    }

    return {
      ...parsed.user,
      expiresAtUtc: parsed.expiresAtUtc,
    };
  } catch {
    try {
      storage.removeItem(SESSION_STORAGE_KEY);
    } catch {
      // Ignore storage failures
    }
    return null;
  }
}

/**
 * Referentially stable snapshot reader for useSyncExternalStore.
 */
export function getCachedSessionSnapshot(): CachedSessionUser | null {
  const storage = defaultStorage();
  if (!storage) return null;

  let raw: string | null = null;
  try {
    raw = storage.getItem(SESSION_STORAGE_KEY);
  } catch {
    return null;
  }

  if (raw === cachedRaw) {
    if (cachedParsed && isSessionExpired(cachedParsed.expiresAtUtc)) {
      clearCachedSession(storage);
      return null;
    }
    return cachedParsed;
  }

  cachedRaw = raw;
  cachedParsed = readCachedSession(storage);
  if (cachedParsed === null) {
    cachedRaw = null;
  }
  return cachedParsed;
}

export function writeCachedSession(
  user: CachedSessionUser,
  storage: Pick<Storage, "setItem"> | undefined = defaultStorage(),
  nowMs: number = Date.now(),
): void {
  if (!storage) return;

  const expiresAtUtc =
    user.expiresAtUtc && !isSessionExpired(user.expiresAtUtc, nowMs)
      ? user.expiresAtUtc
      : new Date(nowMs + SESSION_TTL_MS).toISOString();

  const payload: CachedSession = {
    user: { ...user, expiresAtUtc },
    expiresAtUtc,
  };

  try {
    const serialized = JSON.stringify(payload);
    storage.setItem(SESSION_STORAGE_KEY, serialized);
    cachedRaw = serialized;
    cachedParsed = payload.user;
    emitSessionChanged();
  } catch {
    // Ignore storage quota / private mode failures
  }
}

export function clearCachedSession(
  storage: Pick<Storage, "removeItem"> | undefined = defaultStorage(),
): void {
  cachedRaw = null;
  cachedParsed = null;
  if (!storage) return;

  try {
    storage.removeItem(SESSION_STORAGE_KEY);
  } catch {
    // Ignore storage failures
  }
  emitSessionChanged();
}
