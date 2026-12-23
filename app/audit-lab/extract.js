// Reads statutory filings: works on text only, so it runs the same in the browser and in tests.
// Input: pages = array of pages, each an array of text lines. Columns in a line are separated by 2+ spaces.
// Every value carries the page and wording it came from. Anything not found stays missing: never guessed.

const MONTHS = 'January|February|March|April|May|June|July|August|September|October|November|December';
const DATE = new RegExp(`\\b(${MONTHS})\\s+(\\d{1,2})\\s*,\\s*(20\\d\\d)\\b`, 'i');
const STATES = 'Alabama|Alaska|Arizona|Arkansas|California|Colorado|Connecticut|Delaware|District of Columbia|Florida|Georgia|Hawaii|Idaho|Illinois|Indiana|Iowa|Kansas|Kentucky|Louisiana|Maine|Maryland|Massachusetts|Michigan|Minnesota|Mississippi|Missouri|Montana|Nebraska|Nevada|New Hampshire|New Jersey|New Mexico|New York|North Carolina|North Dakota|Ohio|Oklahoma|Oregon|Pennsylvania|Rhode Island|South Carolina|South Dakota|Tennessee|Texas|Utah|Vermont|Virginia|Washington|West Virginia|Wisconsin|Wyoming|Puerto Rico';
const ABBR = 'AL|AK|AZ|AR|CA|CO|CT|DE|DC|D\\.C\\.|FL|GA|HI|ID|IL|IN|IA|KS|KY|LA|ME|MD|MA|MI|MN|MS|MO|MT|NE|NV|NH|NJ|NM|NY|NC|ND|OH|OK|OR|PA|RI|SC|SD|TN|TX|UT|VT|VA|WA|WV|WI|WY|PR';
const SHORT = Object.fromEntries(STATES.split('|').map((n, i) => [n, ABBR.replace('|D\\.C\\.', '').split('|')[i]]));
const PLACE = new RegExp(`\\b((?:St\\.\\s|Ft\\.\\s)?[A-Z][A-Za-z.'-]*(?:\\s[A-Z][A-Za-z.'-]*){0,2}),\\s*(${STATES}|${ABBR})(?![A-Za-z])`);

// Usual name first, then how it can appear.
const FIRMS = [
  ['PricewaterhouseCoopers', /pricewaterhouse\s?coopers|\bPwC\b/i], ['Deloitte & Touche', /deloitte/i],
  ['Ernst & Young', /ernst\s*(?:&|and)\s*young/i], ['KPMG', /\bKPMG\b/i], ['BDO', /\bBDO\b/],
  ['Grant Thornton', /grant thornton/i], ['RSM US', /\bRSM\b/], ['Crowe', /\bCrowe\b/], ['Forvis Mazars', /forvis/i],
  ['Baker Tilly', /baker tilly/i], ['CliftonLarsonAllen', /cliftonlarsonallen/i], ['Plante & Moran', /plante\s*(?:&|and)?\s*moran/i],
  ['Johnson Lambert', /johnson lambert/i], ['Strohm Ballweg', /strohm ballweg/i], ['Eide Bailly', /eide bailly/i],
  ['Mazars', /\bmazars\b/i], ['Moss Adams', /moss adams/i], ['CohnReznick', /cohnreznick/i], ['Marcum', /\bmarcum\b/i],
  ['Thomas Howell Ferguson', /thomas howell ferguson/i], ['Saslow Lufkin & Buggy', /saslow lufkin/i], ['EisnerAmper', /eisneramper/i],
  ['Dixon Hughes Goodman', /dixon hughes/i], ['BKD', /\bBKD\b/], ['Brown Smith Wallace', /brown smith wallace/i],
];
const FIRM_SUFFIX = /\b(?:LLP|L\.L\.P\.|PLLC|P\.C\.|PC|CPAs?|LLC|P\.A\.|Certified Public Accountants)(?![A-Za-z])/;

export const firmName = text => {
  const known = FIRMS.find(([, re]) => re.test(text));
  return known ? known[0] : null;
};

const clean = s => s.replace(/\s+/g, ' ').trim();
const hit = (value, page, snippet, extra) => ({ value, page: page + 1, snippet: clean(snippet).slice(0, 400), ...extra });

// Whole-number dollars at the end of a line; brackets mean negative.
function amounts(rest) {
  return [...rest.matchAll(/(\()?\$?\s?(-?\d{1,3}(?:,\d{3})+|-?\d+)(\))?(?![\d.,]*\d|%)/g)]
    .map(m => Number(m[2].replace(/,/g, '')) * (m[1] && m[3] ? -1 : 1));
}

function sentences(page) {
  return clean(page.join(' ')).replace(/\b(Mr|Ms|Mrs|Dr|No|St|Inc|Co|Corp|U\.S|D\.C|L\.P|[A-Z])\./g, '$1\u2024')
    .split(/(?<=[.;:])\s+(?=[A-Z"“(•])/).map(s => s.replace(/\u2024/g, '.'));
}

export function documentKinds(pages) {
  const kinds = new Set();
  for (const p of pages) {
    const t = clean(p.join(' '));
    if (/annual statement (?:for the year|of the)/i.test(t)) kinds.add('annual');
    if (/independent auditor[’'`]?s?[’'`]? report|report of independent (?:certified public accountants|auditors)/i.test(t)
      && /\bopinion\b/i.test(t) && /we have audited/i.test(t)) kinds.add('audit');
    if (/material weakness/i.test(t) && /(?:in planning and performing our audit|internal control related matters|did not identify any deficienc)/i.test(t)) kinds.add('controls');
    if (/letter of qualifications|independent (?:certified public accountants?|auditors?) with respect to|(?:background|experience)[^.]{0,120}\bprofessional staff|CPE|rotation of the (?:lead|engagement)/i.test(t)
      && /commissioner|insurance department|department of insurance|domiciliary|NAIC/i.test(t) && /partner/i.test(t) && !kinds.has('annual')) kinds.add('qualifications');
  }
  return [...kinds];
}

function identify(pages) {
  const out = {};
  for (let i = 0; i < pages.length; i++) {
    const t = clean(pages[i].join(' '));
    for (const line of pages[i]) {
      const m = !out.annualName && line.match(/annual statement for the year\s+(20\d\d)\s+of\s+(?:the\s+)?(?!the\s*$)(\S.+)$/i);
      if (m) { out.year ??= Number(m[1]); out.annualName = clean(m[2]); }
    }
    out.naic ??= t.match(/NAIC Company Code:?\s*(\d{5})\b/i)?.[1];
    out.state ??= t.match(new RegExp(`[Ss]tate of [Dd]omicile(?: or Port of Entry)?:?\\s+(${STATES}|${ABBR})\\b`))?.[1];
    out.opinionName ??= t.match(/(?:statutory|financial)[\w\s,-]{0,60}statements of (?:the )?([A-Z][^“"(]{3,90}?)\s*(?:\((?:the|a )|,? which comprise|,? \(?as of)/)?.[1];
    if (i < 3) out.addressee ??= pages[i].map((l, k) => (/^\s*(?:the )?(?:board of directors|audit committee)/i.test(l) ? pages[i][k + 1] : null))
      .find(l => l && /insurance|assurance|indemnity|casualty|life|health|mutual|reinsurance/i.test(l));
  }
  const name = out.annualName ?? out.opinionName ?? out.addressee;
  if (!out.year) {
    const years = pages.slice(0, 6).flatMap(p => [...clean(p.join(' ')).matchAll(/December 31,\s*(20\d\d)/g)].map(m => Number(m[1])));
    if (years.length) out.year = Math.max(...years);
  }
  return { name: name ? clean(name).replace(/[,.]$/, '') : null, naic: out.naic ?? null, state: out.state ?? null, year: out.year ?? null };
}

function fromAnnual(pages, f) {
  pages.forEach((page, i) => page.forEach((line, k) => {
    // The question wraps on the official forms ("...conduct the annual" / "audit?"). The answer follows the question mark.
    if (!f.auditor && /independent certified public accountant/i.test(line)) {
      let last = k, asked = clean(line);
      while (!/conduct the annual audit/i.test(asked) && last < k + 2 && last + 1 < page.length) asked += ` ${clean(page[++last])}`;
      const answer = [asked.match(/conduct the annual audit\s*\??\s*(.*)$/i)?.[1]];
      if (answer[0] != null) {
        for (let n = last + 1; n < page.length && n < last + 5; n++) {
          if (/^\s*\d{1,2}(?:\.\d{1,2})?\.?\s+(?:What|Has|Have|Is|Are|Does|Do|Did|If|List|State|Total|Were|Was|Give)\b/.test(page[n])) break;
          answer.push(page[n]);
        }
        const text = clean(answer.join(' ').replace(/[._]{3,}/g, ' '));
        if (text) {
          f.auditor = hit(firmName(text) ?? text.split(/,|\s\d/)[0].trim(), i, text);
          const place = text.match(PLACE);
          if (place) f.auditorLocation = hit(cityFrom(place), i, text);
        }
      }
    }
    fee(line, i, f, 'legalAndAudit', /^\s*(?:\d{1,2}[.\s]\s*)?Legal and auditing\b/i);
    fee(line, i, f, 'legalFees', /^\s*(?:\d{1,2}(?:\.\d{1,2})?\.?\s+)?Legal fees and expenses\b(?!.*(?:investigation|settlement))/i);
    fee(line, i, f, 'auditFees', /^\s*(?:\d{1,2}(?:\.\d{1,2})?\.?\s+)?(?:Fees of public accountants and consulting actuaries|Auditing, actuarial and other consulting services)\b/i);
    if (!f.legalPayments && /amount of payments for legal expenses/i.test(line)) {
      const same = line.replace(/^.*if any\s*\??/i, '');
      const n = /\d/.test(same) ? amounts(same) : [];
      if (n.length) f.legalPayments = hit(n.at(-1), i, line);
    }
  }));
}

// The total is the last column of the expense exhibits.
function fee(line, i, f, key, re) {
  const m = line.match(re);
  if (!m || f[key]) return;
  const n = amounts(line.slice(m[0].length));
  if (n.length) f[key] = hit(n.at(-1), i, line);
}

// Street words end up in front of the city when an address is on one line.
function cityFrom(m) {
  const city = m[1].replace(/^.*\b(?:Street|St|Avenue|Ave|Road|Rd|Drive|Dr|Boulevard|Blvd|Plaza|Suite|Floor|Center|Way|Parkway|LLP|PC)\b\.?\s+(?=[A-Z])/, '');
  return `${city}, ${SHORT[m[2]] ?? m[2].replace(/\./g, '')}`;
}

function fromAudit(pages, f, statementYear) {
  const start = pages.findIndex(p => /we have audited/i.test(clean(p.join(' '))));
  if (start < 0) return;
  // The report runs from the page before "We have audited" to the first signed and dated page.
  let end = -1, at = -1;
  // A report date stands alone on its line (a place or "except for" may share it) and falls after the balance
  // sheet date. Wrapped sentences can also start with "December 31, 2025", so both checks matter.
  const alone = new RegExp(`^\\W*(?:${PLACE.source}\\W*)?(?:dated?:?\\s*)?${DATE.source}\\s*(?:$|[,(]?\\s*except\\b)`, 'i');
  const isDate = l => alone.test(l.trim()) && !/^\W*December 31\b/i.test(l.trim()) && (!statementYear || Number(l.match(DATE)[3]) > statementYear);
  for (let i = start; i < Math.min(pages.length, start + 6) && end < 0; i++) {
    const body = i === start ? pages[i].findIndex(l => /we have audited/i.test(l)) : -1;
    pages[i].forEach((line, k) => { if (k > body && isDate(line)) { end = i; at = k; } });
  }
  // Some firms date the report in the letterhead instead.
  if (end < 0) { const k = pages[start].findIndex(isDate); if (k >= 0) { end = start; at = k; } }
  const last = end < 0 ? Math.min(pages.length - 1, start + 4) : end;
  const report = pages.slice(start, last + 1);
  const text = clean(report.flat().join(' '));
  if (end >= 0) {
    const page = pages[end], line = page[at], d = line.match(DATE);
    const month = String(MONTHS.toLowerCase().split('|').indexOf(d[1].toLowerCase()) + 1).padStart(2, '0');
    const dual = /except (?:for|as to)/i.test(clean(page.slice(at).join(' ')).slice(0, 200));
    f.opinionDate = hit(`${d[3]}-${month}-${d[2].padStart(2, '0')}`, end, dual ? page.slice(at, at + 3).join(' ') : line, dual ? { check: 'Dual-dated report' } : {});
    const near = page.slice(Math.max(0, at - 5), at + 4).filter(l => l.length < 120);
    const place = near.map(l => l.match(PLACE)).find(Boolean);
    if (place) f.auditorLocation = hit(cityFrom(place), end, near.join(' '));
    const signature = near.find(l => firmName(l) || FIRM_SUFFIX.test(l));
    if (signature) f.auditor = hit(firmName(signature) ?? clean(signature.replace(/^\W*\/s\/\s*/i, '')), end, signature);
  }
  if (!f.auditor) {
    // Unsigned copy: use the letterhead of the report itself.
    const head = pages[start].slice(0, 8).find(l => firmName(l));
    if (head) f.auditor = hit(firmName(head), start, head, { check: 'From the letterhead, no signature found' });
  }
  const type = /disclaimer of opinion|we do not express an opinion on the (?:accompanying )?(?:statutory|financial)/i.test(text) ? 'Disclaimer'
    : /basis for qualified opinion|\bqualified opinion\b/i.test(text) ? 'Qualified'
      : /present fairly, in all material respects/i.test(text) ? (/adverse opinion on (?:U\.S\.|accounting principles|generally)|do not present fairly/i.test(text) ? 'Unmodified (statutory); adverse on GAAP' : 'Unmodified')
        : /adverse opinion/i.test(text) ? 'Adverse' : null;
  if (type) f.opinionType = hit(type, start, (text.match(/[^.]*(?:qualified opinion|present fairly|adverse opinion|disclaimer)[^.]*\./i) ?? [''])[0]);
  if (/substantial doubt about (?:the Company[’']s|its) ability to continue/i.test(text) && /substantial doubt[^.]{0,80}(?:exists|raise)|raise substantial doubt/i.test(text)) f.opinionType && (f.opinionType.check = 'Mentions going-concern doubt');
}

function fromControls(pages, f) {
  let none = null, found = null, unclear = null;
  pages.forEach((page, i) => sentences(page).forEach(s => {
    if (!/material weakness/i.test(s)) return;
    if (/\bmay exist|is a deficiency|are defined|\bdefined as|there is a reasonable possibility|might be|not (?:necessarily )?(?:designed|been identified)|for the purpose of/i.test(s)
      && !/(?:did not|have not) (?:identify|note)|we (?:did )?(?:identified|noted|consider the)/i.test(s)) return;
    if (/(?:did not|have not|not) (?:identify|identified|note|noted|become aware)[^.]*material weakness|no (?:unremediated )?material weakness|(?:none|not)[^.]{0,60}(?:considered to be|to be|a) material weakness/i.test(s)) none ??= hit('None reported', i, s);
    else if (/remediated|prior year/i.test(s) && !/unremediated/i.test(s)) unclear ??= hit('Unclear', i, s);
    else if (/(?:we|audit) (?:have |did |also )?(?:identified|identify|noted)[^.]*material weakness|consider(?:ed)? (?:the following|this|these|certain|it)[^.]*material weakness|(?:following|this|these)[^.]*(?:constitutes?|is|are|was|were|represents?)[^.]*unremediated material weakness|unremediated material weakness(?:es)? (?:was|were|existed|is|are|as follows)/i.test(s)) found ??= hit('Reported', i, s);
  }));
  if (found && none) f.materialWeakness = { ...found, check: 'The letter has wording both ways' };
  else if (found || none) f.materialWeakness = found ?? none;
  else if (unclear) f.materialWeakness = { ...unclear, check: 'Mentions a weakness but not clearly whether it is open' };
}

const PERSON = "((?:[A-Z][a-zA-Z'’-]+\\s+)(?:[A-Z]\\.?\\s+)?[A-Z][a-zA-Z'’-]+)";
const WORD_NUMBERS = { five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, fifteen: 15, twenty: 20, thirty: 30 };
const NOT_PERSON = /\b(?:The|Lead|Engagement|Audit|Partner|Insurance|Company|Commissioner|Certified|Public|Accountant|Our|Each|Assurance|Senior|Managing|LLP|Department|Mr|Ms|Mrs)\b/;

function fromQualifications(pages, f) {
  pages.forEach((page, i) => sentences(page).forEach(s => {
    if (!/partner/i.test(s)) return;
    if (!f.partner) {
      const m = s.match(new RegExp(`${PERSON},?\\s+(?:CPA,?\\s+)?(?:is|as|serves as|will serve as|our|the)?\\s*(?:the |our |an? )?(?:lead |engagement |audit |assurance |coordinating )+(?:audit |engagement )?partner`))
        ?? s.match(new RegExp(`(?:[Ll]ead|[Ee]ngagement|[Aa]udit)(?: [Aa]udit| [Ee]ngagement)? [Pp]artner(?: (?:is|for|on)(?: (?:the|this) (?:engagement|audit))?(?: is)?)?[,:]?\\s+(?:is\\s+)?(?:Mr\\.\\s|Ms\\.\\s)?${PERSON}`));
      if (m && !NOT_PERSON.test(m[1])) f.partner = hit(m[1], i, s);
    }
    if (!f.partnerExperience) {
      const m = s.match(/(?:(?:over|more than|approximately|at least)\s+)?(\d{1,2}|[A-Za-z]+)(?:\s*\(\d+\))?\+?\s+years(?:[’']|\s+of)?\s+(?:\w+\s+){0,4}experience/i);
      const n = m && (Number(m[1]) || WORD_NUMBERS[m[1].toLowerCase()]);
      // "Partners average 20 years" describes the firm, not this partner.
      if (n) f.partnerExperience = hit(n, i, s, /\baverage|partners\b|\bstaff\b|\bmanagers?\b/i.test(s) ? { check: 'May describe the team, not this partner' } : {});
    }
  }));
  // Experience often sits in the sentence after the partner is named.
  if (!f.partnerExperience && f.partner) {
    const all = pages.flatMap((p, i) => sentences(p).map(s => [s, i]));
    const k = all.findIndex(([s]) => s.includes(f.partner.value));
    for (const [s, i] of all.slice(k, k + 4)) {
      const m = s.match(/(\d{1,2})\+?\s+years(?:[’']|\s+of)?\s+(?:\w+\s+){0,4}experience/i);
      if (m) { f.partnerExperience = hit(Number(m[1]), i, s); break; }
    }
  }
}

// Some PDFs store letter pairs as one odd character: the official NAIC forms turn "ti" into U+019F.
const LIGATURES = { '\u019F': 'ti', '\uFB00': 'ff', '\uFB01': 'fi', '\uFB02': 'fl', '\uFB03': 'ffi', '\uFB04': 'ffl', '\u00A0': ' ' };
const plain = l => l.replace(/[\u019F\uFB00-\uFB04\u00A0]/g, c => LIGATURES[c]);

export function readFiling(raw) {
  const pages = raw.map(p => p.map(plain));
  const letters = pages.flat().join('').replace(/\s/g, '').length;
  const id = identify(pages), kinds = documentKinds(pages), fields = {};
  const blank = pages.filter(p => p.join('').replace(/\s/g, '').length < 25).length;
  if (kinds.includes('audit')) fromAudit(pages, fields, id.year);
  if (kinds.includes('annual')) {
    const annual = {};
    fromAnnual(pages, annual);
    for (const k in annual) fields[k] ??= annual[k];
  }
  if (kinds.includes('controls')) fromControls(pages, fields);
  if (kinds.includes('qualifications')) fromQualifications(pages, fields);
  return { ...id, kinds, fields, scanned: letters < 40 * pages.length, blankPages: blank };
}

// Turns positioned PDF text into lines, keeping column gaps as double spaces.
export function toLines(items) {
  const rows = [];
  for (const it of items) {
    if (!it.str.trim()) continue;
    const x = it.transform[4], y = it.transform[5], h = Math.abs(it.transform[3]) || it.height || 10;
    const row = rows.find(r => Math.abs(r.y - y) < h * 0.4);
    const part = { x, end: x + it.width, str: it.str, h };
    if (row) row.parts.push(part); else rows.push({ y, parts: [part] });
  }
  return rows.sort((a, b) => b.y - a.y).map(r => {
    r.parts.sort((a, b) => a.x - b.x);
    let s = '', end = null;
    for (const p of r.parts) {
      const gap = end === null ? 0 : p.x - end;
      s += (end === null || gap < p.h * 0.12 ? '' : gap > p.h * 0.9 ? '   ' : ' ') + p.str;
      end = p.end;
    }
    return s;
  });
}
