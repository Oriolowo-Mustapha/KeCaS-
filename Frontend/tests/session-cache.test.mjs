import assert from "node:assert/strict";
import test from "node:test";
import {
  SESSION_STORAGE_KEY,
  SESSION_TTL_MS,
  clearCachedSession,
  isSessionExpired,
  readCachedSession,
  writeCachedSession,
} from "../src/lib/session-cache.ts";

function createMemoryStorage() {
  const map = new Map();
  return {
    getItem: (key) => (map.has(key) ? map.get(key) : null),
    setItem: (key, value) => map.set(key, value),
    removeItem: (key) => map.delete(key),
  };
}

test("writeCachedSession stores user for 3 days and readCachedSession returns it before expiry", () => {
  const storage = createMemoryStorage();
  const now = Date.UTC(2026, 11, 1, 12, 0, 0);
  const user = {
    id: "u-1",
    fullName: "Ada Lovelace",
    email: "ada@funaab.edu.ng",
    roles: ["PASSENGER"],
    permissions: [],
  };

  writeCachedSession(user, storage, now);

  const beforeExpiry = readCachedSession(storage, now + SESSION_TTL_MS - 1000);
  assert.equal(beforeExpiry?.id, "u-1");
  assert.equal(beforeExpiry?.expiresAtUtc, new Date(now + SESSION_TTL_MS).toISOString());

  const afterExpiry = readCachedSession(storage, now + SESSION_TTL_MS + 1000);
  assert.equal(afterExpiry, null);
  assert.equal(storage.getItem(SESSION_STORAGE_KEY), null);
});

test("readCachedSession clears corrupt JSON and clearCachedSession removes entry", () => {
  const storage = createMemoryStorage();
  storage.setItem(SESSION_STORAGE_KEY, "{not-valid-json");
  assert.equal(readCachedSession(storage), null);
  assert.equal(storage.getItem(SESSION_STORAGE_KEY), null);

  writeCachedSession(
    {
      id: "u-2",
      fullName: "Driver",
      email: "driver@kecas.test",
      roles: ["DRIVER"],
      permissions: [],
      expiresAtUtc: new Date(Date.now() + 60_000).toISOString(),
    },
    storage,
  );
  clearCachedSession(storage);
  assert.equal(readCachedSession(storage), null);
  assert.equal(isSessionExpired(undefined), true);
});
