// One record per company and year. Handles spreadsheet columns, matching filings to companies, and export.
import { firmName } from './extract.js';

export const FIELDS = [
  ['auditor', 'Auditor'], ['auditorLocation', 'Auditor location'], ['opinionDate', 'Opinion date'], ['opinionType', 'Opinion'],
  ['legalAndAudit', 'Legal and auditing (combined)', 'money'], ['legalFees', 'Legal fees', 'money'],
  ['auditFees', 'Audit and consulting fees', 'money'], ['legalPayments', 'Legal payments (interrogatory)', 'money'],
  ['partner', 'Audit partner'], ['partnerExperience', 'Partner experience (years)', 'number'], ['materialWeakness', 'Material weakness'],
];
export const IDS = [['name', 'Company name'], ['naic', 'NAIC code'], ['state', 'State of domicile'], ['year', 'Year']];

const GUESS = {
  name: /^(?:company|entity|institution|insurer|legal entity)(?: name)?$|company name|entity name/i, naic: /naic.*(?:co|code|number|id)|^naic$/i,
  state: /domicil/i, year: /^(?:fiscal |statement |reporting )?(?:year|period)$/i,
  auditor: /^(?:independent )?audit(?:or|ing firm|or name)$|accounting firm|auditor name/i, auditorLocation: /audit\w*.*(?:city|location|address|state)/i,
  opinionDate: /(?:opinion|audit report).*date/i, opinionType: /opinion.*type|type.*opinion/i,
  legalAndAudit: /legal (?:and|&) audit/i, legalFees: /legal (?:fees|expense)/i, auditFees: /audit\w* (?:fees|expense)|public accountant|auditing, actuarial/i,
  legalPayments: /payments.*legal/i, partner: /partner(?: name)?$/i, partnerExperience: /partner.*(?:experience|years)/i, materialWeakness: /material weakness/i,
};

// Exports often start with title rows, so the header is the early row that matches the most known headings.
export function findHeader(rows) {
  let best = { row: 0, columns: {}, score: 0 };
  rows.slice(0, 25).forEach((cells, row) => {
    const columns = {};
    cells.forEach((c, i) => {
      const text = String(c ?? '').replace(/\s+/g, ' ').trim();
      const key = text.length < 80 && Object.keys(GUESS).find(k => !(k in columns) && GUESS[k].test(text));
      if (key) columns[key] = i;
    });
    const score = Object.keys(columns).length;
    if (score > best.score) best = { row, columns, score };
  });
  const text = rows.slice(0, best.row + 3).flat().map(c => String(c ?? '')).join(' ');
  return { ...best, unit: /\$\s?000|in thousands|\(000s?\)/i.test(text) ? 1000 : /\$\s?M\b|in millions/i.test(text) ? 1e6 : null };
}

export function parseCsv(text) {
  const rows = [[]];
  let cell = '', quoted = false;
  const body = text.replace(/^\uFEFF/, '');
  for (let i = 0; i < body.length; i++) {
    const c = body[i];
    if (quoted) { if (c === '"' && body[i + 1] === '"') { cell += '"'; i++; } else if (c === '"') quoted = false; else cell += c; }
    else if (c === '"') quoted = true;
    else if (c === ',') { rows.at(-1).push(cell); cell = ''; }
    else if (c === '\n') { rows.at(-1).push(cell.replace(/\r$/, '')); cell = ''; rows.push([]); }
    else cell += c;
  }
  rows.at(-1).push(cell);
  return rows.filter(r => r.some(c => c.trim()));
}

const blank = v => v == null || /^\s*(?:|na|n\/a|nm|--?|#\w+.*)\s*$/i.test(String(v));
const iso = d => d.toISOString().slice(0, 10);

function cellValue(key, raw, unit) {
  const type = FIELDS.find(f => f[0] === key)?.[2];
  if (type) {
    const text = String(raw).trim(), n = Number(text.replace(/[$,()\s]/g, ''));
    if (!Number.isFinite(n)) return null;
    return Math.round((/^\(.*\)$/.test(text) ? -n : n) * (type === 'money' ? unit : 1));
  }
  if (key === 'opinionDate') {
    if (raw instanceof Date) return iso(raw);
    const m = String(raw).trim().match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
    return m ? `${m[3]}-${m[1].padStart(2, '0')}-${m[2].padStart(2, '0')}` : String(raw).trim();
  }
  return String(raw).trim();
}

// Returns filings in the same shape readFiling gives, so both go through merge().
export function rowsToFilings(rows, { row, columns, unit, year }) {
  const out = [];
  for (let r = row + 1; r < rows.length; r++) {
    const get = k => (columns[k] == null || blank(rows[r][columns[k]]) ? null : rows[r][columns[k]]);
    const code = get('naic') == null ? null : String(get('naic')).trim().replace(/\.0+$/, '');
    const naic = code && /^\d{1,5}$/.test(code) ? code.padStart(5, '0') : null;
    const name = get('name') == null ? null : String(get('name')).trim();
    if (!name || (naic === null && /^(?:source|total|note|copyright|©)/i.test(name))) continue;
    const y = get('year');
    const rowYear = y instanceof Date ? y.getUTCFullYear() : Number(String(y ?? '').match(/20\d\d/)?.[0]) || year;
    const fields = {};
    for (const [key] of FIELDS) {
      const raw = get(key), value = raw == null ? null : cellValue(key, raw, unit);
      if (value != null) fields[key] = { value, page: null, snippet: `Row ${r + 1}` };
    }
    out.push({ name, naic, state: get('state') ? String(get('state')).trim() : null, year: rowYear, kinds: ['table'], fields });
  }
  return out;
}

export const nameKey = s => String(s ?? '').toLowerCase().replace(/&/g, ' and ').replace(/[^a-z0-9 ]/g, ' ')
  .replace(/\b(?:the|inc|incorporated|corp|corporation|company|co|ltd|limited|llc)\b/g, ' ').replace(/\binsurance\b/g, 'ins').replace(/\s+/g, ' ').trim();

const same = (key, a, b) => (key === 'auditor' ? (firmName(String(a)) ?? nameKey(a)) === (firmName(String(b)) ?? nameKey(b)) : String(a).toLowerCase() === String(b).toLowerCase());

// Adds a filing to the records. Returns the record, or null when the company or year isn't known.
export function merge(records, filing, source) {
  if (!filing.year || (!filing.name && !filing.naic)) return null;
  const key = nameKey(filing.name);
  // A letter without an NAIC code borrows it from a company already listed under that name, if only one fits.
  let { naic, name, state } = filing;
  if (naic) { const known = records.find(r => r.naic === naic); if (known) { name = known.name; state ??= known.state; } }
  else {
    const codes = [...new Set(records.filter(r => r.naic && nameKey(r.name) === key).map(r => r.naic))];
    if (codes.length === 1) { [naic] = codes; const k = records.find(r => r.naic === naic); name = k.name; state ??= k.state; }
  }
  let rec = records.find(r => r.year === filing.year && (naic ? r.naic === naic || (!r.naic && nameKey(r.name) === key) : !r.naic && nameKey(r.name) === key));
  if (!rec) { rec = { id: crypto.randomUUID(), name: name ?? `NAIC ${naic}`, naic: null, state: null, year: filing.year, fields: {}, sources: [] }; records.push(rec); }
  rec.naic ??= naic; rec.state ??= state ?? null;
  if (!rec.sources.some(s => s.file === source)) rec.sources.push({ file: source, kinds: filing.kinds });
  for (const [k, v] of Object.entries(filing.fields)) {
    const now = rec.fields[k], entry = { ...v, file: source };
    if (!now || (now.file === source && !now.by)) rec.fields[k] = entry;
    else if (!same(k, now.value, v.value)) {
      now.others = [...(now.others ?? []).filter(o => o.file !== source), { ...entry }];
      if (now.by) now.others = now.others.filter(o => !same(k, o.value, now.value));
    }
  }
  return rec;
}

export const problems = f => !f || f.by ? [] : [...(f.check ? [f.check] : []), ...(f.others?.length ? ['Sources disagree'] : [])];
export const needsReview = r => Object.values(r.fields).some(f => problems(f).length > 0);

const DOCS = [['annual', 'Annual statement'], ['audit', 'Audited report'], ['controls', 'Internal control letter'], ['qualifications', 'Qualifications letter']];
export const missingDocs = r => DOCS.filter(([k]) => !r.sources.some(s => s.kinds.includes(k))).map(d => d[1]);

export function toCsv(records) {
  // A leading = + - @ would run as a formula in Excel, except on real numbers.
  const cell = v => { let s = v == null ? '' : String(v); if (typeof v !== 'number' && /^[=+\-@\t\r]/.test(s)) s = `'${s}`; return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
  const head = [...IDS.map(i => i[1]), ...FIELDS.flatMap(([, l]) => [l, `${l}: source`]), 'To review', 'Filings missing'];
  const where = f => (f ? (f.by ? `${f.by}${f.file ? `; ${f.file}` : ''}` : f.file) + (f.page ? ` p.${f.page}` : '') : '');
  return '\uFEFF' + [head, ...records.map(r => [...IDS.map(([k]) => r[k]),
    ...FIELDS.flatMap(([k]) => [r.fields[k]?.value, where(r.fields[k])]),
    FIELDS.filter(([k]) => problems(r.fields[k]).length).map(([, l]) => l).join('; '), missingDocs(r).join('; ')])]
    .map(r => r.map(cell).join(',')).join('\r\n');
}
