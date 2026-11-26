import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const css = await readFile(new URL("../src/components/verify.module.css", import.meta.url), "utf8");

test("plate field keeps its control height when the form stacks on narrow screens", () => {
  const mobileRules = css.match(/@media \(max-width: 30rem\) \{([\s\S]*?)\n\}/)?.[1] ?? "";
  assert.match(mobileRules, /\.field\s*\{[^}]*flex:\s*0\s+0\s+auto/s);
});
