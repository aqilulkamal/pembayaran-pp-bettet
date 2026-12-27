'use strict';

/**
 * Indonesian QRIS (EMVCo Merchant-Presented Mode) payload parser, validator,
 * static-to-dynamic converter, and sandbox payload generator.
 */

function crc16Ccitt(str) {
  let crc = 0xffff;
  const buf = Buffer.from(String(str), 'utf8');
  for (const byte of buf) {
    crc ^= byte << 8;
    for (let i = 0; i < 8; i++) {
      if (crc & 0x8000) {
        crc = ((crc << 1) ^ 0x1021) & 0xffff;
      } else {
        crc = (crc << 1) & 0xffff;
      }
    }
  }
  return crc.toString(16).toUpperCase().padStart(4, '0');
}

function formatTlv(tag, value) {
  const str = String(value);
  const len = String(Buffer.byteLength(str, 'utf8')).padStart(2, '0');
  return `${tag}${len}${str}`;
}

function parseTlv(payload) {
  const tags = [];
  let idx = 0;
  const str = String(payload || '').trim();
  while (idx + 4 <= str.length) {
    const tag = str.slice(idx, idx + 2);
    const len = Number(str.slice(idx + 2, idx + 4));
    if (!Number.isInteger(len) || len < 0 || idx + 4 + len > str.length) {
      throw new Error(`Format TLV QRIS tidak valid pada posisi ${idx} (tag ${tag}).`);
    }
    const value = str.slice(idx + 4, idx + 4 + len);
    tags.push({ tag, value });
    idx += 4 + len;
  }
  if (idx !== str.length) {
    throw new Error('Panjang data QRIS tidak sesuai dengan format TLV.');
  }
  return tags;
}

function validateQrisPayload(payload) {
  const clean = String(payload || '').trim();
  if (clean.length < 20) {
    return { valid: false, error: 'String QRIS terlalu pendek.' };
  }
  const crcIdx = clean.indexOf('6304');
  if (crcIdx === -1 || crcIdx + 8 !== clean.length) {
    return { valid: false, error: 'Tag CRC16 (6304) tidak ditemukan di akhir QRIS.' };
  }
  const withoutCrcValue = clean.slice(0, crcIdx + 4);
  const providedCrc = clean.slice(crcIdx + 4).toUpperCase();
  const computedCrc = crc16Ccitt(withoutCrcValue);
  if (providedCrc !== computedCrc) {
    return {
      valid: false,
      error: `Checksum CRC16 tidak cocok (diterima ${providedCrc}, seharusnya ${computedCrc}).`
    };
  }
  try {
    const tags = parseTlv(clean);
    const tagMap = Object.fromEntries(tags.map((t) => [t.tag, t.value]));
    if (tagMap['00'] !== '01') {
      return { valid: false, error: 'Tag 00 (Payload Format Indicator) harus bernilai 01.' };
    }
    return {
      valid: true,
      merchant_name: tagMap['59'] || '',
      merchant_city: tagMap['60'] || '',
      amount: tagMap['54'] ? Number(tagMap['54']) : null,
      poi: tagMap['01'] || '11',
      tags
    };
  } catch (err) {
    return { valid: false, error: err.message };
  }
}

/**
 * Converts a merchant's real static QRIS string into a Dynamic QRIS string
 * with an exact payment amount (Tag 54), dynamic indicator (Tag 01 = 12),
 * reference number (Tag 62 -> subtag 01), and freshly computed CRC16 (Tag 63).
 */
function buildDynamicQrisFromStatic(staticPayload, amount, referenceId) {
  const check = validateQrisPayload(staticPayload);
  if (!check.valid) {
    throw new Error(`QRIS statis tidak valid: ${check.error}`);
  }
  const amountNum = Math.round(Number(amount));
  if (!Number.isInteger(amountNum) || amountNum <= 0) {
    throw new Error('Nominal QRIS harus lebih dari 0.');
  }

  // Filter out old dynamic/amount/CRC tags and rebuild cleanly
  const out = [];
  let hasPoi = false;
  let injectedAmount = false;
  let existing62 = '';

  for (const { tag, value } of check.tags) {
    if (tag === '63' || tag === '54') continue;
    if (tag === '01') {
      out.push(formatTlv('01', '12')); // Dynamic QR
      hasPoi = true;
      continue;
    }
    if (tag === '62') {
      existing62 = value;
      continue;
    }
    if (!injectedAmount && Number(tag) > 54) {
      out.push(formatTlv('54', String(amountNum)));
      injectedAmount = true;
    }
    out.push(formatTlv(tag, value));
  }

  if (!hasPoi) {
    out.splice(1, 0, formatTlv('01', '12'));
  }
  if (!injectedAmount) {
    out.push(formatTlv('54', String(amountNum)));
  }

  // Add reference ID inside Tag 62 (subtag 01 = Bill Number / Ref)
  const cleanRef = String(referenceId || '').replace(/[^A-Za-z0-9-]/g, '').slice(0, 25);
  if (cleanRef) {
    let subTags = [];
    if (existing62) {
      try {
        subTags = parseTlv(existing62).filter((st) => st.tag !== '01');
      } catch {
        subTags = [];
      }
    }
    subTags.unshift({ tag: '01', value: cleanRef });
    const tag62Val = subTags.map((st) => formatTlv(st.tag, st.value)).join('');
    out.push(formatTlv('62', tag62Val));
  } else if (existing62) {
    out.push(formatTlv('62', existing62));
  }

  const body = out.join('') + '6304';
  return body + crc16Ccitt(body);
}

/**
 * Generates a structurally valid EMVCo QRIS dynamic string for Sandbox / Simulation mode.
 * Clearly marked with SANDBOX merchant tag so operators know it's not a live bank settlement QR.
 */
function buildSandboxQrisPayload({ merchantName, merchantCity, amount, referenceId }) {
  const cleanName = String(merchantName || 'PP BETTET SANDBOX').toUpperCase().slice(0, 25);
  const cleanCity = String(merchantCity || 'PAMEKASAN').toUpperCase().slice(0, 15);
  const cleanRef = String(referenceId || 'QRIS-TEST').replace(/[^A-Za-z0-9-]/g, '').slice(0, 25);
  const amountNum = Math.max(1, Math.round(Number(amount || 0)));

  const merchantAccount =
    formatTlv('00', 'ID.CO.QRIS.WWW') +
    formatTlv('01', 'ID1026000000001') +
    formatTlv('02', 'ID2026BETTET001') +
    formatTlv('03', 'UME');

  const body =
    formatTlv('00', '01') +
    formatTlv('01', '12') + // Dynamic
    formatTlv('51', merchantAccount) +
    formatTlv('52', '8299') + // Educational services MCC
    formatTlv('53', '360') + // IDR
    formatTlv('54', String(amountNum)) +
    formatTlv('58', 'ID') +
    formatTlv('59', cleanName) +
    formatTlv('60', cleanCity) +
    formatTlv('61', '69317') +
    formatTlv('62', formatTlv('01', cleanRef) + formatTlv('05', cleanRef)) +
    '6304';

  return body + crc16Ccitt(body);
}

module.exports = {
  crc16Ccitt,
  parseTlv,
  validateQrisPayload,
  buildDynamicQrisFromStatic,
  buildSandboxQrisPayload
};
