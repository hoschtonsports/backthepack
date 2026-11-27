/**
 * Hoschton Giving — Store.gs
 * Small helpers for reading/writing the Google Sheet tabs as objects.
 */

let _ss = null;
const _cache = {};

function ss_() {
  if (!_ss) {
    const id = PropertiesService.getScriptProperties().getProperty('SHEET_ID');
    _ss = id ? SpreadsheetApp.openById(id) : SpreadsheetApp.getActiveSpreadsheet();
  }
  return _ss;
}

function sheet_(name) {
  const s = ss_().getSheetByName(name);
  if (!s) throw new Error('Missing sheet "' + name + '" — run setup() in Apps Script');
  return s;
}

/** All rows of a tab as objects; each object carries _row (sheet row number). */
function rows_(name) {
  if (_cache[name]) return _cache[name];
  const s = sheet_(name), h = SCHEMA[name], n = s.getLastRow();
  const out = [];
  if (n > 1) {
    s.getRange(2, 1, n - 1, h.length).getValues().forEach((r, i) => {
      if (r.every(v => v === '')) return;
      const o = { _row: i + 2 };
      h.forEach((k, j) => { o[k] = r[j]; });
      out.push(o);
    });
  }
  _cache[name] = out;
  return out;
}

function insert_(name, obj) { insertMany_(name, [obj]); }

function insertMany_(name, objs) {
  if (!objs.length) return;
  const h = SCHEMA[name], s = sheet_(name);
  const values = objs.map(o => h.map(k => (o[k] === undefined || o[k] === null) ? '' : o[k]));
  s.getRange(s.getLastRow() + 1, 1, values.length, h.length).setValues(values);
  delete _cache[name];
}

function update_(name, row, patch) {
  const h = SCHEMA[name], s = sheet_(name);
  Object.keys(patch).forEach(k => {
    const c = h.indexOf(k);
    if (c >= 0) s.getRange(row, c + 1).setValue(patch[k]);
  });
  delete _cache[name];
}

function find_(name, key, val) {
  return rows_(name).find(r => String(r[key]) === String(val)) || null;
}

function truthy_(v) { return v === true || String(v).toUpperCase() === 'TRUE' || String(v).toUpperCase() === 'YES'; }

function newId_(prefix) { return prefix + Utilities.getUuid().replace(/-/g, '').slice(0, 10); }
function newToken_() { return Utilities.getUuid().replace(/-/g, '') + Utilities.getUuid().replace(/-/g, '').slice(0, 8); }

function slugify_(s) {
  return String(s).toLowerCase().replace(/&/g, 'and').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40) || 'group';
}

function money_(n) {
  const v = Number(n) || 0;
  return '$' + v.toFixed(v % 1 === 0 ? 0 : 2).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}

function cleanEmail_(e) {
  const v = String(e || '').trim().toLowerCase();
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v) ? v : '';
}

function cleanPhone_(p) {
  const d = String(p || '').replace(/\D/g, '');
  if (d.length === 10) return d.replace(/(\d{3})(\d{3})(\d{4})/, '($1) $2-$3');
  if (d.length === 11 && d[0] === '1') return d.slice(1).replace(/(\d{3})(\d{3})(\d{4})/, '($1) $2-$3');
  return '';
}

function iso_(d) { return d ? new Date(d).toISOString() : ''; }
