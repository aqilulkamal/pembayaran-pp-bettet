'use strict';

/**
 * Zero-dependency ISO/IEC 18004 QR Code encoder (Byte mode, Error Correction Level M, Versions 1-14).
 * Outputs boolean matrix and crisp inline SVG suitable for Indonesian QRIS payloads.
 */

// [totalCodewords, ecPerBlock, g1Blocks, g1Data, g2Blocks, g2Data] for EC Level M
const VERSION_EC_M = {
  1: [26, 10, 1, 16, 0, 0],
  2: [44, 16, 1, 28, 0, 0],
  3: [70, 26, 1, 44, 0, 0],
  4: [100, 18, 2, 32, 0, 0],
  5: [134, 24, 2, 43, 0, 0],
  6: [172, 16, 4, 27, 0, 0],
  7: [196, 18, 4, 31, 0, 0],
  8: [242, 22, 2, 38, 2, 39],
  9: [292, 22, 3, 36, 2, 37],
  10: [346, 26, 4, 43, 1, 44],
  11: [404, 30, 1, 50, 4, 51],
  12: [466, 22, 6, 36, 2, 37],
  13: [532, 22, 8, 37, 1, 38],
  14: [581, 24, 4, 40, 5, 41]
};

const ALIGNMENT_COORDS = {
  1: [],
  2: [6, 18],
  3: [6, 22],
  4: [6, 26],
  5: [6, 30],
  6: [6, 34],
  7: [6, 22, 38],
  8: [6, 24, 42],
  9: [6, 26, 46],
  10: [6, 28, 50],
  11: [6, 30, 54],
  12: [6, 32, 58],
  13: [6, 34, 62],
  14: [6, 26, 46, 66]
};

// GF(256) exp/log tables with primitive polynomial 0x11d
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

function gfMul(a, b) {
  if (a === 0 || b === 0) return 0;
  return GF_EXP[GF_LOG[a] + GF_LOG[b]];
}

function rsGeneratorPoly(degree) {
  let poly = [1];
  for (let i = 0; i < degree; i++) {
    const next = new Array(poly.length + 1).fill(0);
    const root = GF_EXP[i];
    for (let j = 0; j < poly.length; j++) {
      next[j] ^= poly[j];
      next[j + 1] ^= gfMul(poly[j], root);
    }
    poly = next;
  }
  return poly;
}

function rsEncodeBlock(data, ecCount) {
  const gen = rsGeneratorPoly(ecCount);
  const rem = new Uint8Array(data.length + ecCount);
  rem.set(data);
  for (let i = 0; i < data.length; i++) {
    const factor = rem[i];
    if (factor !== 0) {
      for (let j = 0; j < gen.length; j++) {
        rem[i + j] ^= gfMul(gen[j], factor);
      }
    }
  }
  return Array.from(rem.slice(data.length));
}

function getFormatBits(ecLevelBits, maskPattern) {
  const data = (ecLevelBits << 3) | maskPattern;
  let rem = data << 10;
  for (let i = 14; i >= 10; i--) {
    if ((rem >> i) & 1) {
      rem ^= 0x537 << (i - 10);
    }
  }
  return ((data << 10) | rem) ^ 0x5412;
}

function getVersionBits(version) {
  let rem = version << 12;
  for (let i = 17; i >= 12; i--) {
    if ((rem >> i) & 1) {
      rem ^= 0x1f25 << (i - 12);
    }
  }
  return (version << 12) | rem;
}

function pickVersion(byteLength) {
  for (let v = 1; v <= 14; v++) {
    const [, , g1Blocks, g1Data, g2Blocks, g2Data] = VERSION_EC_M[v];
    const dataBytes = g1Blocks * g1Data + g2Blocks * g2Data;
    const countBits = v <= 9 ? 8 : 16;
    const overheadBits = 4 + countBits;
    const maxBytes = Math.floor((dataBytes * 8 - overheadBits) / 8);
    if (byteLength <= maxBytes) return v;
  }
  throw new Error(`Payload QR terlalu panjang (${byteLength} byte, maksimal 362 byte).`);
}

function encodeDataCodewords(bytes, version) {
  const [, , g1Blocks, g1Data, g2Blocks, g2Data] = VERSION_EC_M[version];
  const totalDataBytes = g1Blocks * g1Data + g2Blocks * g2Data;
  const countBits = version <= 9 ? 8 : 16;

  const bits = [];
  const pushBits = (val, len) => {
    for (let i = len - 1; i >= 0; i--) {
      bits.push((val >> i) & 1);
    }
  };

  // Mode: Byte (0100)
  pushBits(0b0100, 4);
  pushBits(bytes.length, countBits);
  for (const b of bytes) pushBits(b, 8);

  // Terminator (up to 4 zeros)
  const capacityBits = totalDataBytes * 8;
  const terminatorLen = Math.min(4, capacityBits - bits.length);
  pushBits(0, terminatorLen);

  // Pad to byte boundary
  while (bits.length % 8 !== 0) bits.push(0);

  const codewords = [];
  for (let i = 0; i < bits.length; i += 8) {
    let val = 0;
    for (let j = 0; j < 8; j++) val = (val << 1) | bits[i + j];
    codewords.push(val);
  }

  // Pad bytes alternating 0xEC, 0x11
  let padIdx = 0;
  while (codewords.length < totalDataBytes) {
    codewords.push(padIdx % 2 === 0 ? 0xec : 0x11);
    padIdx += 1;
  }
  return codewords;
}

function interleaveCodewords(dataCodewords, version) {
  const [, ecPerBlock, g1Blocks, g1Data, g2Blocks, g2Data] = VERSION_EC_M[version];
  const blocks = [];
  const ecBlocks = [];
  let offset = 0;

  for (let i = 0; i < g1Blocks; i++) {
    const block = dataCodewords.slice(offset, offset + g1Data);
    offset += g1Data;
    blocks.push(block);
    ecBlocks.push(rsEncodeBlock(block, ecPerBlock));
  }
  for (let i = 0; i < g2Blocks; i++) {
    const block = dataCodewords.slice(offset, offset + g2Data);
    offset += g2Data;
    blocks.push(block);
    ecBlocks.push(rsEncodeBlock(block, ecPerBlock));
  }

  const maxDataLen = Math.max(g1Data, g2Data);
  const result = [];
  for (let i = 0; i < maxDataLen; i++) {
    for (const block of blocks) {
      if (i < block.length) result.push(block[i]);
    }
  }
  for (let i = 0; i < ecPerBlock; i++) {
    for (const ec of ecBlocks) {
      result.push(ec[i]);
    }
  }
  return { interleaved: result, blocks, ecBlocks };
}

function buildMatrixBase(version) {
  const size = 4 * version + 17;
  const modules = Array.from({ length: size }, () => new Array(size).fill(false));
  const isFunc = Array.from({ length: size }, () => new Array(size).fill(false));

  const setFunc = (r, c, dark) => {
    if (r < 0 || c < 0 || r >= size || c >= size) return;
    modules[r][c] = dark;
    isFunc[r][c] = true;
  };

  // Finder patterns + separators
  const drawFinder = (top, left) => {
    for (let r = -1; r <= 7; r++) {
      for (let c = -1; c <= 7; c++) {
        const rr = top + r;
        const cc = left + c;
        if (rr < 0 || cc < 0 || rr >= size || cc >= size) continue;
        const inBorder = r === 0 || r === 6 || c === 0 || c === 6;
        const inCenter = r >= 2 && r <= 4 && c >= 2 && c <= 4;
        const inside = r >= 0 && r <= 6 && c >= 0 && c <= 6;
        setFunc(rr, cc, inside && (inBorder || inCenter));
      }
    }
  };

  drawFinder(0, 0);
  drawFinder(0, size - 7);
  drawFinder(size - 7, 0);

  // Timing patterns
  for (let i = 8; i < size - 8; i++) {
    if (!isFunc[6][i]) setFunc(6, i, i % 2 === 0);
    if (!isFunc[i][6]) setFunc(i, 6, i % 2 === 0);
  }

  // Alignment patterns
  const coords = ALIGNMENT_COORDS[version];
  for (const rCenter of coords) {
    for (const cCenter of coords) {
      // Skip finder overlaps
      if (isFunc[rCenter][cCenter]) continue;
      for (let r = -2; r <= 2; r++) {
        for (let c = -2; c <= 2; c++) {
          const dist = Math.max(Math.abs(r), Math.abs(c));
          setFunc(rCenter + r, cCenter + c, dist !== 1);
        }
      }
    }
  }

  // Reserve format info areas
  for (let i = 0; i <= 8; i++) {
    if (!isFunc[8][i]) setFunc(8, i, false);
    if (!isFunc[i][8]) setFunc(i, 8, false);
  }
  for (let i = size - 8; i < size; i++) {
    if (!isFunc[8][i]) setFunc(8, i, false);
  }
  for (let i = size - 7; i < size; i++) {
    if (!isFunc[i][8]) setFunc(i, 8, false);
  }
  // Dark module
  setFunc(size - 8, 8, true);

  // Reserve & write version info (v >= 7)
  if (version >= 7) {
    const vBits = getVersionBits(version);
    for (let i = 0; i < 18; i++) {
      const bit = ((vBits >> i) & 1) === 1;
      const a = Math.floor(i / 3);
      const b = i % 3;
      setFunc(size - 11 + b, a, bit);
      setFunc(a, size - 11 + b, bit);
    }
  }

  return { size, modules, isFunc };
}

function writeFormatInfo(modules, size, maskPattern) {
  // EC Level M = 00 (ISO/IEC 18004 Fig. 25, bit 14 MSB -> bit 0 LSB)
  const bits = getFormatBits(0b00, maskPattern);
  const bitAt = (i) => ((bits >> i) & 1) === 1;

  // Copy 1: around top-left finder
  for (let i = 0; i <= 5; i++) modules[i][8] = bitAt(i);
  modules[7][8] = bitAt(6);
  modules[8][8] = bitAt(7);
  modules[8][7] = bitAt(8);
  for (let i = 9; i < 15; i++) modules[8][14 - i] = bitAt(i);

  // Copy 2: around top-right and bottom-left finders
  for (let i = 0; i < 8; i++) modules[8][size - 1 - i] = bitAt(i);
  for (let i = 8; i < 15; i++) modules[size - 15 + i][8] = bitAt(i);
  modules[size - 8][8] = true;
}

function maskCondition(mask, r, c) {
  switch (mask) {
    case 0: return (r + c) % 2 === 0;
    case 1: return r % 2 === 0;
    case 2: return c % 3 === 0;
    case 3: return (r + c) % 3 === 0;
    case 4: return (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0;
    case 5: return ((r * c) % 2) + ((r * c) % 3) === 0;
    case 6: return (((r * c) % 2) + ((r * c) % 3)) % 2 === 0;
    case 7: return (((r + c) % 2) + ((r * c) % 3)) % 2 === 0;
    default: return false;
  }
}

function placeDataBits(modules, isFunc, size, codewords) {
  let bitIdx = 0;
  const totalBits = codewords.length * 8;
  let goingUp = true;

  for (let right = size - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5;
    for (let vert = 0; vert < size; vert++) {
      const r = goingUp ? size - 1 - vert : vert;
      for (let j = 0; j < 2; j++) {
        const c = right - j;
        if (!isFunc[r][c]) {
          let dark = false;
          if (bitIdx < totalBits) {
            dark = ((codewords[bitIdx >> 3] >> (7 - (bitIdx & 7))) & 1) === 1;
            bitIdx += 1;
          }
          modules[r][c] = dark;
        }
      }
    }
    goingUp = !goingUp;
  }
}

function penaltyScore(modules, size) {
  let score = 0;

  // Rule 1: adjacent runs >= 5
  const scoreLine = (line) => {
    let run = 1;
    let pts = 0;
    for (let i = 1; i < line.length; i++) {
      if (line[i] === line[i - 1]) {
        run += 1;
      } else {
        if (run >= 5) pts += run - 2;
        run = 1;
      }
    }
    if (run >= 5) pts += run - 2;
    return pts;
  };

  for (let r = 0; r < size; r++) score += scoreLine(modules[r]);
  for (let c = 0; c < size; c++) {
    const col = [];
    for (let r = 0; r < size; r++) col.push(modules[r][c]);
    score += scoreLine(col);
  }

  // Rule 2: 2x2 blocks
  for (let r = 0; r < size - 1; r++) {
    for (let c = 0; c < size - 1; c++) {
      const v = modules[r][c];
      if (v === modules[r][c + 1] && v === modules[r + 1][c] && v === modules[r + 1][c + 1]) {
        score += 3;
      }
    }
  }

  // Rule 3: finder-like patterns
  const p1 = [true, false, true, true, true, false, true, false, false, false, false];
  const p2 = [false, false, false, false, true, false, true, true, true, false, true];
  const matchPat = (arr, start, pat) => {
    for (let i = 0; i < pat.length; i++) {
      if (arr[start + i] !== pat[i]) return false;
    }
    return true;
  };
  for (let r = 0; r < size; r++) {
    for (let c = 0; c <= size - 11; c++) {
      if (matchPat(modules[r], c, p1) || matchPat(modules[r], c, p2)) score += 40;
    }
  }
  for (let c = 0; c < size; c++) {
    const col = [];
    for (let r = 0; r < size; r++) col.push(modules[r][c]);
    for (let r = 0; r <= size - 11; r++) {
      if (matchPat(col, r, p1) || matchPat(col, r, p2)) score += 40;
    }
  }

  // Rule 4: dark ratio
  let darkCount = 0;
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      if (modules[r][c]) darkCount += 1;
    }
  }
  const pct = (darkCount * 100) / (size * size);
  const k = Math.floor(Math.abs(pct - 50) / 5);
  score += k * 10;

  return score;
}

function encodeQrMatrix(text) {
  const bytes = Array.from(Buffer.from(String(text), 'utf8'));
  const version = pickVersion(bytes.length);
  const dataCodewords = encodeDataCodewords(bytes, version);
  const { interleaved } = interleaveCodewords(dataCodewords, version);
  const { size, modules: baseModules, isFunc } = buildMatrixBase(version);

  placeDataBits(baseModules, isFunc, size, interleaved);

  let bestMask = 0;
  let bestScore = Infinity;
  let bestMatrix = null;

  for (let mask = 0; mask < 8; mask++) {
    const candidate = baseModules.map((row) => row.slice());
    for (let r = 0; r < size; r++) {
      for (let c = 0; c < size; c++) {
        if (!isFunc[r][c] && maskCondition(mask, r, c)) {
          candidate[r][c] = !candidate[r][c];
        }
      }
    }
    writeFormatInfo(candidate, size, mask);
    const sc = penaltyScore(candidate, size);
    if (sc < bestScore) {
      bestScore = sc;
      bestMask = mask;
      bestMatrix = candidate;
    }
  }

  return { version, size, mask: bestMask, modules: bestMatrix };
}

function renderQrSvg(text, options = {}) {
  const { size, modules } = encodeQrMatrix(text);
  const margin = options.margin !== undefined ? options.margin : 4;
  const pixelSize = options.pixelSize || 260;
  const viewSize = size + margin * 2;
  const fg = options.fg || '#111827';
  const bg = options.bg || '#FFFFFF';

  const paths = [];
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      if (modules[r][c]) {
        paths.push(`M${c + margin},${r + margin}h1v1h-1z`);
      }
    }
  }

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${viewSize} ${viewSize}" width="${pixelSize}" height="${pixelSize}" shape-rendering="crispEdges" role="img" aria-label="Kode QRIS Pembayaran"><rect width="100%" height="100%" fill="${bg}"/><path d="${paths.join('')}" fill="${fg}"/></svg>`;
}

module.exports = {
  encodeQrMatrix,
  renderQrSvg,
  // Exposed for mathematical verification tests
  _internals: {
    VERSION_EC_M,
    getFormatBits,
    getVersionBits,
    rsEncodeBlock,
    gfMul,
    encodeDataCodewords,
    interleaveCodewords,
    buildMatrixBase
  }
};
