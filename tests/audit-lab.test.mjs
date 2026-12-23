// Run with: node --test tests/*.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFiling } from '../app/audit-lab/extract.js';
import { findHeader, merge, missingDocs, needsReview, parseCsv, rowsToFilings, toCsv } from '../app/audit-lab/records.js';
import { SAMPLE } from '../app/audit-lab/sample.js';

const values = f => Object.fromEntries(Object.entries(f.fields).map(([k, v]) => [k, v.value]));
const controls = s => values(readFiling([['In planning and performing our audit of the statements of Test Insurance Company as of December 31, 2025, we considered internal control.', s]])).materialWeakness;

test('four filings make one complete record', () => {
  const records = [];
  for (const s of SAMPLE) merge(records, readFiling(s.pages), s.file);
  assert.equal(records.length, 1);
  const [r] = records;
  assert.deepEqual([r.name, r.naic, r.state, r.year], ['Harbor Example Insurance Company', '99901', 'OH', 2025]);
  assert.deepEqual(values(r), { auditor: 'Ernst & Young', auditorLocation: 'Columbus, OH', legalAndAudit: 1340000, legalPayments: 412000, opinionDate: '2026-05-22',
    opinionType: 'Unmodified (statutory); adverse on GAAP', partner: 'Jordan A. Sample', partnerExperience: 24, materialWeakness: 'Reported' });
  assert.deepEqual(missingDocs(r), []);
  assert.equal(needsReview(r), false);
  assert.equal(r.fields.legalAndAudit.page, 2);
});

test('material weakness: definitions are not findings, and silence is not "none"', () => {
  const define = 'A material weakness is a deficiency in internal control such that there is a reasonable possibility of misstatement.';
  assert.equal(controls(define), undefined);
  assert.equal(controls(`${define} Given these limitations, during our audit we did not identify any deficiencies in internal control that we consider to be material weaknesses.`), 'None reported');
  assert.equal(controls(`${define} However, material weaknesses may exist that have not been identified.`), undefined);
  assert.equal(controls('We identified certain deficiencies in internal control that we consider to be material weaknesses.'), 'Reported');
  assert.equal(controls('We consider the following deficiency to be a material weakness in internal control.'), 'Reported');
  assert.equal(controls('The material weakness identified in the prior year has been remediated.'), 'Unclear');
  assert.equal(controls('We noted no unremediated material weaknesses.'), 'None reported');
});

test('life and health expense lines use the total column', () => {
  const v = values(readFiling([['ANNUAL STATEMENT FOR THE YEAR 2025 OF THE Test Life Insurance Company', '4.1 Legal fees and expenses   1,000   20   30   0   450   1,500',
    '4.4 Fees of public accountants and consulting actuaries   700   0   0   0   200   900', '4.5 Expense of investigation and settlement of policy claims   5   5']]));
  assert.deepEqual([v.legalFees, v.auditFees], [1500, 900]);
});

test('an unanswered auditor question stays empty', () => {
  const v = values(readFiling([['ANNUAL STATEMENT FOR THE YEAR 2025 OF THE Test Insurance Company', 'What is the name and address of the independent certified public accountant or accounting firm',
    'retained to conduct the annual audit?', '10.1 Has the insurer been granted any exemptions']]));
  assert.equal(v.auditor, undefined);
});

test('spreadsheet import finds headings, scales amounts and pads codes', () => {
  const rows = parseCsv('Insurance screen,,,\n"Amounts in ($000)",,,\nEntity Name,NAIC Company Code,Legal and Auditing,Auditor,Year\n"Test, Inc.",1234,"1,340",Deloitte & Touche LLP,2025\nOther Co,22222,NA,,2025\n');
  const h = findHeader(rows);
  assert.deepEqual([h.row, h.unit], [2, 1000]);
  const f = rowsToFilings(rows, { ...h, year: null });
  assert.deepEqual([f[0].naic, f[0].fields.legalAndAudit.value, f[0].fields.auditor.value], ['01234', 1340000, 'Deloitte & Touche LLP']);
  assert.deepEqual(f[1].fields, {});
});

test('disagreements are flagged, hand entries kept, and years stay apart', () => {
  const records = [], f = (auditor, year = 2025) => ({ name: 'Test Insurance Co', naic: '12345', year, kinds: ['annual'], fields: { auditor: { value: auditor, page: 1 } } });
  merge(records, f('KPMG LLP'), 'a'); merge(records, f('KPMG'), 'b');
  assert.equal(needsReview(records[0]), false);
  merge(records, f('Deloitte'), 'c');
  assert.equal(needsReview(records[0]), true);
  records[0].fields.auditor = { value: 'BDO', by: 'Entered by hand' };
  merge(records, f('KPMG'), 'd');
  assert.equal(records[0].fields.auditor.value, 'BDO');
  merge(records, f('KPMG', 2024), 'e');
  assert.equal(records.length, 2);
  assert.equal(merge(records, { ...f('KPMG'), year: null }, 'x'), null);
});

test('CSV cells cannot run as formulas', () => {
  const csv = toCsv([{ name: '=HYPERLINK("x")', year: 2025, fields: {}, sources: [] }]);
  assert.ok(csv.includes(`"'=HYPERLINK(""x"")"`));
});

test('opinion date is the signing date, not a balance sheet date at the start of a wrapped line', () => {
  const report = (...end) => values(readFiling([['Independent Auditor’s Report', 'Opinion', 'We have audited the statutory financial statements of Test Insurance Company (the Company) as of',
    'December 31, 2025 and 2024.', 'December 31, 2025', 'In our opinion, they present fairly, in all material respects, the position.'], end]));
  assert.equal(report('KPMG LLP', 'Chicago, Illinois', 'May 29, 2026').opinionDate, '2026-05-29');
  assert.equal(report('KPMG LLP', 'Chicago, Illinois', 'May 29, 2026').auditorLocation, 'Chicago, IL');
  assert.equal(report('KPMG LLP', 'Chicago, Illinois   May 29, 2026').opinionDate, '2026-05-29');
  assert.equal(report('KPMG LLP', 'Charleston, West Virginia', 'May 29, 2026').auditorLocation, 'Charleston, WV');
  assert.equal(report('KPMG LLP').opinionDate, undefined);
});

test('official form layout: the auditor question wraps and "ti" is one odd character', () => {
  const page = (...answer) => values(readFiling([['ANNUAL STATEMENT FOR THE YEAR 2026 OF THE Test Insurance Company',
    '9.   What is the name and address of the independent cer\u019Ffied public accountant or accoun\u019Fng firm retained to conduct the annual', 'audit?', ...answer,
    '10.1   Has the insurer been granted any exemptions to the prohibited non-audit services', '42.2   Amount of payments for legal expenses, if any?   $   5,000']]));
  assert.deepEqual(page('Johnson Lambert LLP, 1 Example Road, Raleigh, NC 27601'), { auditor: 'Johnson Lambert', auditorLocation: 'Raleigh, NC', legalPayments: 5000 });
  assert.deepEqual(page(), { legalPayments: 5000 });
});

test('an unfilled form gives no company or state', () => {
  const f = readFiling([['Organized under the Laws of ____, State of Domicile or Port of Entry ____'], ['ANNUAL STATEMENT FOR THE YEAR 2026 OF THE', 'by the state of domicile or the reporting entity']]);
  assert.deepEqual([f.name, f.state], [null, null]);
});
