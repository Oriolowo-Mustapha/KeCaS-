import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const source = await readFile(new URL("../src/components/VerifySection.tsx", import.meta.url), "utf8");

test("the visible transport image starts loading eagerly", () => {
  assert.match(source, /<Image[\s\S]*?loading="eager"/);
});
