import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import manifest from "../src/app/manifest.ts";

test("PWA manifest defines KeCaS identity and wayfinding theme colors", () => {
  const m = manifest();
  assert.equal(m.short_name, "KeCaS");
  assert.equal(m.display, "standalone");
  assert.equal(m.theme_color, "#173b2d");
  assert.equal(m.background_color, "#efe6d2");
  assert.ok(Array.isArray(m.icons) && m.icons.length >= 2);
});

test("Service worker skips caching auth and SSE event streams", async () => {
  const sw = await readFile(new URL("../public/sw.js", import.meta.url), "utf8");
  assert.match(sw, /\/api\/v1\/auth\//);
  assert.match(sw, /\/api\/v1\/events\/stream/);
  assert.match(sw, /\/api\/v1\/public\/routes/);
});
