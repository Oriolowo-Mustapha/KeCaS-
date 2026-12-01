// Pure TypeScript ISO/IEC 18004 QR Code encoder (Byte mode, EC Level M, Versions 1-6).

const GF_EXP = new Uint8Array(512);
const GF_LOG = new Uint8Array(256);
(() => {
  let x = 1;
  for (let i = 0; i < 255; i++) {
    GF_EXP[i] = x;
    GF_LOG[x] = i;
    x <<= 1;
    if (x & 0x100) x ^= 0x11d;
  }
  for (let i = 255; i < 512; i++) {
    GF_EXP[i] = GF_EXP[i - 255];
  }
})();

function gfMul(a: number, b: number): number {
  if (a === 0 || b === 0) return 0;
  return GF_EXP[GF_LOG[a] + GF_LOG[b]];
}

function rsGeneratorPoly(degree: number): number[] {
  let poly = [1];
  for (let i = 0; i < degree; i++) {
    const next = new Array<number>(poly.length + 1).fill(0);
    const factor = GF_EXP[i];
    for (let j = 0; j < poly.length; j++) {
      next[j] ^= poly[j];
      next[j + 1] ^= gfMul(poly[j], factor);
    }
    poly = next;
  }
  return poly;
}

function rsComputeEc(data: number[], ecCount: number): number[] {
  const gen = rsGeneratorPoly(ecCount);
  const res = [...data, ...new Array<number>(ecCount).fill(0)];
  for (let i = 0; i < data.length; i++) {
    const coef = res[i];
    if (coef !== 0) {
      for (let j = 0; j < gen.length; j++) {
        res[i + j] ^= gfMul(gen[j], coef);
      }
    }
  }
  return res.slice(data.length);
}

// Level M capacity & block structure for versions 1..6:
// [version, dataCodewords, ecPerBlock, blocksG1, dataG1, blocksG2, dataG2, alignmentCenters]
const VERSION_SPECS: ReadonlyArray<{
  version: number;
  dataBytes: number;
  ecPerBlock: number;
  blocks: number;
  alignment: readonly number[];
}> = [
  { version: 1, dataBytes: 16, ecPerBlock: 10, blocks: 1, alignment: [] },
  { version: 2, dataBytes: 28, ecPerBlock: 16, blocks: 1, alignment: [6, 18] },
  { version: 3, dataBytes: 44, ecPerBlock: 26, blocks: 1, alignment: [6, 22] },
  { version: 4, dataBytes: 64, ecPerBlock: 18, blocks: 2, alignment: [6, 26] },
  { version: 5, dataBytes: 86, ecPerBlock: 24, blocks: 2, alignment: [6, 30] },
  { version: 6, dataBytes: 108, ecPerBlock: 16, blocks: 4, alignment: [6, 34] },
];

export function buildBoardingPassPayload(bookingCode: string, rideCode: string): string {
  return `KECAS|${bookingCode.trim().toUpperCase()}|${rideCode.trim().toUpperCase()}`;
}

function encodeDataCodewords(bytes: Uint8Array, spec: (typeof VERSION_SPECS)[number]): number[] {
  const bits: number[] = [];
  const pushBits = (val: number, len: number) => {
    for (let i = len - 1; i >= 0; i--) {
      bits.push((val >> i) & 1);
    }
  };

  // Byte mode (0100), 8-bit char count for versions 1..9
  pushBits(0b0100, 4);
  pushBits(bytes.length, 8);
  for (const b of bytes) pushBits(b, 8);

  const maxBits = spec.dataBytes * 8;
  const termLen = Math.min(4, maxBits - bits.length);
  pushBits(0, termLen);
  while (bits.length % 8 !== 0) bits.push(0);

  const codewords: number[] = [];
  for (let i = 0; i < bits.length; i += 8) {
    let cw = 0;
    for (let j = 0; j < 8; j++) cw = (cw << 1) | bits[i + j];
    codewords.push(cw);
  }

  let padIdx = 0;
  while (codewords.length < spec.dataBytes) {
    codewords.push(padIdx % 2 === 0 ? 0xec : 0x11);
    padIdx++;
  }

  return codewords;
}

function interleaveBlocks(
  dataCodewords: number[],
  spec: (typeof VERSION_SPECS)[number],
): number[] {
  const blockSize = spec.dataBytes / spec.blocks;
  const dataBlocks: number[][] = [];
  const ecBlocks: number[][] = [];

  for (let b = 0; b < spec.blocks; b++) {
    const slice = dataCodewords.slice(b * blockSize, (b + 1) * blockSize);
    dataBlocks.push(slice);
    ecBlocks.push(rsComputeEc(slice, spec.ecPerBlock));
  }

  const out: number[] = [];
  for (let i = 0; i < blockSize; i++) {
    for (let b = 0; b < spec.blocks; b++) out.push(dataBlocks[b][i]);
  }
  for (let i = 0; i < spec.ecPerBlock; i++) {
    for (let b = 0; b < spec.blocks; b++) out.push(ecBlocks[b][i]);
  }
  return out;
}

function placeFinder(
  grid: (boolean | null)[][],
  reserved: boolean[][],
  row: number,
  col: number,
) {
  const size = grid.length;
  for (let dr = -1; dr <= 7; dr++) {
    for (let dc = -1; dc <= 7; dc++) {
      const r = row + dr;
      const c = col + dc;
      if (r < 0 || r >= size || c < 0 || c >= size) continue;
      reserved[r][c] = true;
      if (dr === -1 || dr === 7 || dc === -1 || dc === 7) {
        grid[r][c] = false;
      } else if (
        dr === 0 ||
        dr === 6 ||
        dc === 0 ||
        dc === 6 ||
        (dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4)
      ) {
        grid[r][c] = true;
      } else {
        grid[r][c] = false;
      }
    }
  }
}

function placeAlignment(
  grid: (boolean | null)[][],
  reserved: boolean[][],
  centerR: number,
  centerC: number,
) {
  if (reserved[centerR][centerC]) return;
  for (let dr = -2; dr <= 2; dr++) {
    for (let dc = -2; dc <= 2; dc++) {
      const r = centerR + dr;
      const c = centerC + dc;
      reserved[r][c] = true;
      grid[r][c] =
        Math.abs(dr) === 2 || Math.abs(dc) === 2 || (dr === 0 && dc === 0);
    }
  }
}

function computeFormatBits(mask: number): number {
  // EC Level M = 00
  const data = (0b00 << 3) | mask;
  let rem = data << 10;
  const poly = 0b10100110111;
  for (let i = 14; i >= 10; i--) {
    if ((rem >> i) & 1) rem ^= poly << (i - 10);
  }
  return ((data << 10) | rem) ^ 0b101010000010010;
}

function applyFormatInfo(grid: boolean[][], mask: number) {
  const size = grid.length;
  const bits = computeFormatBits(mask);
  const bit = (i: number) => ((bits >> i) & 1) === 1;

  for (let i = 0; i <= 5; i++) grid[8][i] = bit(14 - i);
  grid[8][7] = bit(8);
  grid[8][8] = bit(7);
  grid[7][8] = bit(6);
  for (let i = 0; i <= 5; i++) grid[5 - i][8] = bit(5 - i);

  for (let i = 0; i <= 7; i++) grid[8][size - 1 - i] = bit(i);
  for (let i = 0; i <= 6; i++) grid[size - 1 - i][8] = bit(14 - i);
}

function penaltyScore(grid: boolean[][]): number {
  const n = grid.length;
  let score = 0;

  for (let r = 0; r < n; r++) {
    let run = 1;
    for (let c = 1; c < n; c++) {
      if (grid[r][c] === grid[r][c - 1]) {
        run++;
      } else {
        if (run >= 5) score += 3 + (run - 5);
        run = 1;
      }
    }
    if (run >= 5) score += 3 + (run - 5);
  }

  for (let c = 0; c < n; c++) {
    let run = 1;
    for (let r = 1; r < n; r++) {
      if (grid[r][c] === grid[r - 1][c]) {
        run++;
      } else {
        if (run >= 5) score += 3 + (run - 5);
        run = 1;
      }
    }
    if (run >= 5) score += 3 + (run - 5);
  }

  for (let r = 0; r < n - 1; r++) {
    for (let c = 0; c < n - 1; c++) {
      const v = grid[r][c];
      if (v === grid[r][c + 1] && v === grid[r + 1][c] && v === grid[r + 1][c + 1]) {
        score += 3;
      }
    }
  }

  return score;
}

export function encodeQrMatrix(text: string): boolean[][] {
  const bytes = new TextEncoder().encode(text);
  // Byte mode header is 12 bits (4 mode + 8 length) + 4-bit terminator -> reserve 2 bytes overhead
  const spec = VERSION_SPECS.find((s) => bytes.length + 2 <= s.dataBytes);
  if (!spec) {
    throw new Error("QR payload exceeds supported length.");
  }

  const size = 17 + 4 * spec.version;
  const base: (boolean | null)[][] = Array.from({ length: size }, () =>
    Array<boolean | null>(size).fill(null),
  );
  const reserved: boolean[][] = Array.from({ length: size }, () =>
    Array<boolean>(size).fill(false),
  );

  placeFinder(base, reserved, 0, 0);
  placeFinder(base, reserved, 0, size - 7);
  placeFinder(base, reserved, size - 7, 0);

  for (let i = 8; i < size - 8; i++) {
    reserved[6][i] = true;
    reserved[i][6] = true;
    base[6][i] = i % 2 === 0;
    base[i][6] = i % 2 === 0;
  }

  for (const r of spec.alignment) {
    for (const c of spec.alignment) {
      placeAlignment(base, reserved, r, c);
    }
  }

  // Reserve format info areas and dark module
  for (let i = 0; i <= 8; i++) {
    if (i !== 6) {
      reserved[8][i] = true;
      reserved[i][8] = true;
    }
  }
  for (let i = size - 8; i < size; i++) {
    reserved[8][i] = true;
    reserved[i][8] = true;
  }
  reserved[4 * spec.version + 9][8] = true;
  base[4 * spec.version + 9][8] = true;

  const data = encodeDataCodewords(bytes, spec);
  const fullStream = interleaveBlocks(data, spec);
  const streamBits: boolean[] = [];
  for (const cw of fullStream) {
    for (let i = 7; i >= 0; i--) streamBits.push(((cw >> i) & 1) === 1);
  }

  let bitIdx = 0;
  let goingUp = true;
  for (let col = size - 1; col > 0; col -= 2) {
    if (col === 6) col--;
    for (let i = 0; i < size; i++) {
      const r = goingUp ? size - 1 - i : i;
      for (let dc = 0; dc < 2; dc++) {
        const c = col - dc;
        if (!reserved[r][c]) {
          base[r][c] = bitIdx < streamBits.length ? streamBits[bitIdx] : false;
          bitIdx++;
        }
      }
    }
    goingUp = !goingUp;
  }

  const maskFn = (mask: number, r: number, c: number): boolean => {
    switch (mask) {
      case 0:
        return (r + c) % 2 === 0;
      case 1:
        return r % 2 === 0;
      case 2:
        return c % 3 === 0;
      case 3:
        return (r + c) % 3 === 0;
      case 4:
        return (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0;
      case 5:
        return ((r * c) % 2) + ((r * c) % 3) === 0;
      case 6:
        return (((r * c) % 2) + ((r * c) % 3)) % 2 === 0;
      default:
        return (((r + c) % 2) + ((r * c) % 3)) % 2 === 0;
    }
  };

  let bestGrid: boolean[][] | null = null;
  let bestScore = Number.POSITIVE_INFINITY;

  for (let mask = 0; mask < 8; mask++) {
    const candidate = base.map((row, r) =>
      row.map((cell, c) => {
        const val = Boolean(cell);
        return reserved[r][c] ? val : maskFn(mask, r, c) ? !val : val;
      }),
    );
    applyFormatInfo(candidate, mask);
    const score = penaltyScore(candidate);
    if (score < bestScore) {
      bestScore = score;
      bestGrid = candidate;
    }
  }

  return bestGrid!;
}
