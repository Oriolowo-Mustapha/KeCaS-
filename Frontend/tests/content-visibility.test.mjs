import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const reveal = await readFile(new URL("../src/components/Reveal.tsx", import.meta.url), "utf8");
const globalCss = await readFile(new URL("../src/app/globals.css", import.meta.url), "utf8");

test("content wrappers do not hide sections until a scroll event", () => {
  assert.doesNotMatch(reveal, /IntersectionObserver|data-revealed="false"/);
  assert.doesNotMatch(globalCss, /\[data-revealed="false"\][\s\S]*?opacity:\s*0/);
});
