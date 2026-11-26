import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const css = await readFile(new URL("../src/app/globals.css", import.meta.url), "utf8");

test("global theme defines the user-approved wayfinding palette", () => {
  assert.match(css, /--color-forest:\s*#173b2d/i);
  assert.match(css, /--color-sand:\s*#efe6d2/i);
  assert.match(css, /--color-electric:\s*#9b36e8/i);
});

test("global theme does not retain the old adire accent variables", () => {
  assert.doesNotMatch(css, /--laterite\s*:/i);
  assert.doesNotMatch(css, /--accent-amber\s*:/i);
});
