import assert from "node:assert/strict";
import test from "node:test";
import { buildBoardingPassPayload, encodeQrMatrix } from "../src/lib/qr-svg.ts";

test("buildBoardingPassPayload normalizes booking and ride codes", () => {
  assert.equal(
    buildBoardingPassPayload(" bkg-3f91a2c7 ", " ride-8812 "),
    "KECAS|BKG-3F91A2C7|RIDE-8812",
  );
});

test("encodeQrMatrix builds a valid square QR matrix with finder & timing patterns", () => {
  const payload = buildBoardingPassPayload("BKG-3F91A2C7", "RIDE-8812");
  const matrix = encodeQrMatrix(payload);

  assert.equal(matrix.length, matrix[0].length);
  assert.ok([21, 25, 29, 33, 37, 41].includes(matrix.length));

  // Top-left 7x7 finder outer ring and 3x3 center
  for (let i = 0; i < 7; i++) {
    assert.equal(matrix[0][i], true);
    assert.equal(matrix[6][i], true);
    assert.equal(matrix[i][0], true);
    assert.equal(matrix[i][6], true);
  }
  assert.equal(matrix[3][3], true);

  // Timing pattern at row 6 alternates
  for (let c = 8; c < matrix.length - 8; c++) {
    assert.equal(matrix[6][c], c % 2 === 0);
  }

  // Deterministic output
  assert.deepEqual(matrix, encodeQrMatrix(payload));
});
