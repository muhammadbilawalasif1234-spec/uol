'use strict';
/**
 * Certificate rules: normalisation, expiry, validation.
 * Kept separate from transport and from Drive so it can be tested directly.
 */

/** " muhammad  ALI " and "Muhammad Ali" are the same person. */
function normName(s) {
  return String(s == null ? '' : s)
    .replace(/[‘’‛]/g, "'")
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

/** Registration number is the unique key: case and spacing are ignored. */
function normReg(s) {
  return String(s == null ? '' : s).replace(/\s+/g, '').trim().toUpperCase();
}

function validReg(s) {
  return /^[A-Z0-9][A-Z0-9\-\/]{2,39}$/.test(normReg(s));
}

function validDate(s) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(s || ''))) return false;
  const d = new Date(s + 'T00:00:00Z');
  return !isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
}

function todayISO() { return new Date().toISOString().slice(0, 10); }

/**
 * Six months on, computed - never hard-coded.
 * 31 August + 6 months lands on 28/29 February, not 2/3 March.
 */
function addMonths(iso, months) {
  const d = new Date(iso + 'T00:00:00Z');
  if (isNaN(d.getTime())) return '';
  const day = d.getUTCDate();
  const target = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + months, 1));
  const lastDay = new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0)).getUTCDate();
  target.setUTCDate(Math.min(day, lastDay));
  return target.toISOString().slice(0, 10);
}

function expiryFor(issueISO) { return addMonths(issueISO, 6); }

function daysBetween(a, b) {
  const x = new Date(a + 'T00:00:00Z'), y = new Date(b + 'T00:00:00Z');
  if (isNaN(x.getTime()) || isNaN(y.getTime())) return null;
  return Math.round((y - x) / 86400000);
}

function isExpired(rec, today = todayISO()) {
  return !rec.expiry_date || rec.expiry_date < today;
}

/** Returns a list of human-readable problems; empty means the record is good. */
function validate(rec, existing, ignoreId) {
  const errors = [];
  if (!String(rec.student_name || '').trim()) errors.push('Student name is required');
  if (!String(rec.certificate_number || '').trim()) errors.push('Certificate number is required');
  if (!validReg(rec.registration_number)) errors.push('Registration number is not valid');
  if (!validDate(rec.issue_date)) errors.push('Issue date must be a real date in YYYY-MM-DD form');

  (existing || []).forEach((r) => {
    if (ignoreId != null && String(r.id) === String(ignoreId)) return;
    if (normReg(r.registration_number) === normReg(rec.registration_number)) {
      errors.push('That registration number already exists');
    }
    if (normName(r.certificate_number) === normName(rec.certificate_number)) {
      errors.push('That certificate number already exists');
    }
  });
  return errors;
}

/** Minimal CSV splitter that understands quoted commas. */
function splitCsvLine(line) {
  const out = [];
  let cur = '', inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (inQuotes) {
      if (ch === '"' && line[i + 1] === '"') { cur += '"'; i++; }
      else if (ch === '"') inQuotes = false;
      else cur += ch;
    } else if (ch === '"') inQuotes = true;
    else if (ch === ',') { out.push(cur); cur = ''; }
    else cur += ch;
  }
  out.push(cur);
  return out;
}

module.exports = {
  normName, normReg, validReg, validDate, todayISO,
  addMonths, expiryFor, daysBetween, isExpired, validate, splitCsvLine
};
