import { readFiling, toLines } from './extract.js';
import { FIELDS, IDS, findHeader, merge, missingDocs, nameKey, needsReview, parseCsv, problems, rowsToFilings, toCsv } from './records.js';

const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const MONEY = new Set(FIELDS.filter(f => f[2] === 'money').map(f => f[0]));
const LABEL = Object.fromEntries([...FIELDS, ...IDS]);
const PAGE = 100;
const TOO_BIG = 300 * 1024 * 1024;

let records = [], pending = [], log = [], busy = '';
let query = '', filter = 'all', year = '', shown = PAGE;

// ---------- Saving (this device only) ----------
const db = new Promise((ok, no) => {
  const r = indexedDB.open('audit-lab', 1);
  r.onupgradeneeded = () => r.result.createObjectStore('kv');
  r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error);
});
async function load() {
  const store = (await db).transaction('kv').objectStore('kv');
  const get = k => new Promise((ok, no) => { const r = store.get(k); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
  [records, pending] = await Promise.all([get('records'), get('pending')]).then(a => a.map(x => x ?? []));
}
async function save() {
  try {
    const tx = (await db).transaction('kv', 'readwrite');
    tx.objectStore('kv').put(records, 'records'); tx.objectStore('kv').put(pending, 'pending');
    await new Promise((ok, no) => { tx.oncomplete = ok; tx.onerror = tx.onabort = () => no(tx.error); });
  } catch { toast("Couldn't save on this device. Download the CSV before closing."); }
}

let toastTimer;
function toast(text) { const t = $('#toast'); t.textContent = text; t.classList.add('show'); clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('show'), 5000); }

// ---------- Reading files ----------
async function pdfPages(file, onPage) {
  const pdfjs = await import('./vendor/pdf.mjs');
  pdfjs.GlobalWorkerOptions.workerSrc = new URL('vendor/pdf.worker.mjs', location.href).href;
  const task = pdfjs.getDocument({ data: await file.arrayBuffer(), isEvalSupported: false, verbosity: 0 });
  const pdf = await task.promise, pages = [];
  try {
    for (let i = 1; i <= pdf.numPages; i++) {
      const page = await pdf.getPage(i);
      pages.push(toLines((await page.getTextContent()).items.filter(t => 'str' in t)));
      page.cleanup();
      if (i % 10 === 0) onPage(i, pdf.numPages);
    }
  } finally { await task.destroy(); }
  return pages;
}

function addFiling(filing, name) {
  if (!filing.kinds.length) {
    log.unshift({ name, bad: true, text: filing.scanned ? "This is a scan with no readable text. Run it through OCR (Adobe Acrobat: Scan & OCR), then add it again." : "Not recognized as a statutory filing, so nothing was read." });
    return;
  }
  const rec = merge(records, filing, name);
  if (!rec) { pending = [...pending.filter(p => p.file !== name), { file: name, filing }]; log.unshift({ name, bad: true, text: "Couldn't tell which company or year. Assign it below." }); return; }
  const got = Object.keys(filing.fields).map(k => LABEL[k].toLowerCase());
  const scans = filing.blankPages > 2 ? ` ${filing.blankPages} pages have no readable text, so something may be missed.` : '';
  log.unshift({ name, bad: !got.length, text: `${rec.name}, ${rec.year}: ${got.length ? `found ${got.join(', ')}` : 'none of the fields were found'}.${scans}` });
}

async function addFiles(files) {
  if (busy) return toast('Still reading the last files.');
  const list = [...files];
  // Spreadsheets first: filings then match to the companies in them.
  list.sort((a, b) => /\.pdf$/i.test(a.name) - /\.pdf$/i.test(b.name));
  for (const [n, file] of list.entries()) {
    const step = extra => { busy = `Reading ${file.name} (${n + 1} of ${list.length})${extra ?? ''}`; renderStatus(); };
    step();
    try {
      if (file.size > TOO_BIG) throw new Error('The file is over 300 MB. Split it first.');
      if (/\.pdf$/i.test(file.name)) addFiling(readFiling(await pdfPages(file, (i, all) => step(`: page ${i} of ${all}`))), file.name);
      else if (/\.(xlsx|csv)$/i.test(file.name)) await openTable(file);
      else throw new Error('Use PDF, XLSX or CSV. Save older .xls files as .xlsx first.');
    } catch (e) {
      log.unshift({ name: file.name, bad: true, text: e?.name === 'PasswordException' ? 'This PDF needs a password. Save an unlocked copy first.' : e?.message || 'Could not be read.' });
    }
    await save();
  }
  busy = ''; render();
}

async function openTable(file) {
  const sheets = /\.csv$/i.test(file.name) ? [{ sheet: file.name, data: parseCsv(await file.text()) }]
    : await (await import('./vendor/xlsx.js')).readWorkbook(file);
  const guess = s => findHeader(s.data);
  let at = sheets.map((s, i) => [guess(s).score, i]).sort((a, b) => b[0] - a[0])[0][1];
  await new Promise(done => {
    const d = $('#dialog');
    const draw = () => {
      const rows = sheets[at].data, g = guess(sheets[at]);
      const width = Math.max(0, ...rows.slice(0, 30).map(r => r.length));
      const names = Array.from({ length: width }, (_, i) => String(rows[g.row]?.[i] ?? '').trim() || `Column ${i + 1}`);
      const option = (k, i) => `<option value="${i}" ${g.columns[k] === i ? 'selected' : ''}>${esc(names[i])}</option>`;
      d.innerHTML = `<form method="dialog"><h2>Match the columns</h2><p class="muted">${esc(file.name)}. Check each one: a wrong match puts wrong data in the list.</p>
        ${sheets.length > 1 ? `<label class="field"><span>Sheet</span><select id="sheet">${sheets.map((s, i) => `<option value="${i}" ${i === at ? 'selected' : ''}>${esc(s.sheet)}</option>`).join('')}</select></label>` : ''}
        <label class="field"><span>Headings are in row</span><input id="hrow" type="number" min="1" max="${rows.length}" value="${g.row + 1}"></label>
        ${[...IDS, ...FIELDS].map(([k, l]) => `<label class="field"><span>${l}</span><select data-k="${k}"><option value="">Not in this file</option>${names.map((_, i) => option(k, i)).join('')}</select></label>`).join('')}
        <label class="field"><span>Year, if there is no column</span><input id="tyear" type="number" min="2000" max="2100" placeholder="e.g. ${new Date().getFullYear() - 1}"></label>
        <label class="field"><span>Dollar amounts are in</span><select id="unit"><option value="">Choose…</option>${[[1, 'Dollars'], [1000, 'Thousands ($000)'], [1e6, 'Millions']].map(([v, l]) => `<option value="${v}" ${g.unit === v ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
        <p id="terr" class="error" role="alert"></p><div class="row end"><button class="btn" value="cancel">Skip file</button><button class="btn primary" id="go" type="button">Import</button></div></form>`;
      $('#sheet')?.addEventListener('change', e => { at = Number(e.target.value); draw(); });
      $('#hrow').addEventListener('change', e => {
        const r = Math.max(0, Math.min(rows.length, Number(e.target.value)) - 1);
        d.querySelectorAll('select[data-k] option').forEach(o => { if (o.value !== '') o.textContent = String(rows[r]?.[o.value] ?? '').trim() || `Column ${Number(o.value) + 1}`; });
      });
      $('#go').onclick = () => {
        const columns = {};
        d.querySelectorAll('select[data-k]').forEach(s => { if (s.value !== '') columns[s.dataset.k] = Number(s.value); });
        const unit = Number($('#unit').value), y = Number($('#tyear').value);
        const err = columns.name == null ? 'Choose the column with the company name.' : columns.year == null && !y ? 'Choose a year column or type the year.'
          : Object.keys(columns).some(k => MONEY.has(k)) && !unit ? 'Choose what the dollar amounts are in.' : '';
        if (err) { $('#terr').textContent = err; return; }
        const filings = rowsToFilings(rows, { row: Number($('#hrow').value) - 1, columns, unit: unit || 1, year: y || null });
        const added = filings.filter(f => merge(records, f, file.name)).length;
        log.unshift({ name: file.name, bad: !added, text: `Imported ${added} of ${filings.length} rows.${added < filings.length ? ' The rest have no year.' : ''}` });
        d.close();
      };
    };
    d.onclose = () => { d.onclose = null; if (log[0]?.name !== file.name) log.unshift({ name: file.name, bad: true, text: 'Skipped.' }); done(); };
    draw(); d.showModal();
  });
}

// ---------- Showing ----------
const show = (k, v) => (v == null ? '' : MONEY.has(k) ? `$${v.toLocaleString('en-US')}` : k === 'opinionDate' && /^\d{4}-\d\d-\d\d$/.test(v)
  ? new Date(`${v}T12:00`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : String(v));

function cell(r, k) {
  const f = r.fields[k];
  if (!f) return '<span class="muted">Not found</span>';
  return `${k === 'materialWeakness' && f.value !== 'None reported' ? `<b class="bad">${esc(f.value)}</b>` : esc(show(k, f.value))}${problems(f).length ? ' <span class="tag">Check</span>' : ''}`;
}

const FEES = [['legalAndAudit', 'Legal + audit'], ['legalFees', 'Legal'], ['auditFees', 'Audit + consulting']];
const fees = r => FEES.filter(([k]) => r.fields[k]).map(([k, l]) => `<div><span class="muted small">${l}</span> ${cell(r, k)}</div>`).join('') || '<span class="muted">Not found</span>';

const FILTERS = [['all', 'All', () => true], ['review', 'To check', needsReview],
  ['weak', 'Material weakness', r => r.fields.materialWeakness && r.fields.materialWeakness.value !== 'None reported'],
  ['missing', 'Filings missing', r => missingDocs(r).length > 0]];

function visible() {
  const q = query.trim().toLowerCase(), test = FILTERS.find(f => f[0] === filter)[2];
  return records.filter(r => (!year || r.year === Number(year)) && test(r)
    && (!q || [r.name, r.naic, r.state, r.fields.auditor?.value, r.fields.partner?.value].some(v => String(v ?? '').toLowerCase().includes(q))))
    .sort((a, b) => a.name.localeCompare(b.name) || b.year - a.year);
}

function renderStatus() {
  const s = $('#status'); if (!s) return;
  s.innerHTML = (busy ? `<p class="busy">${esc(busy)}</p>` : '') + (log.length ? `<details ${log.length < 6 ? 'open' : ''}><summary>Files added (${log.length})</summary><ul class="log">${log.slice(0, 200).map(l => `<li><b>${esc(l.name)}</b> <span class="${l.bad ? 'bad' : 'muted'}">${esc(l.text)}</span></li>`).join('')}</ul></details>` : '')
    + pending.map((p, i) => `<div class="card row"><span class="grow"><b>${esc(p.file)}</b><br><span class="muted">${esc([p.filing.name ?? 'Company not found', p.filing.year ?? 'year not found'].join(', '))}</span></span><button class="btn" data-assign="${i}">Assign</button><button class="btn" data-drop="${i}">Discard</button></div>`).join('');
}

function renderTable() {
  const list = visible();
  $('#count').textContent = `${list.length.toLocaleString()} of ${records.length.toLocaleString()} company years`;
  $('#table').innerHTML = list.length ? `<table><thead><tr><th>Company</th><th>Year</th><th>Auditor</th><th>Opinion date</th><th>Fees</th><th>Audit partner</th><th>Material weakness</th></tr></thead><tbody>
    ${list.slice(0, shown).map(r => `<tr><td><button class="link" data-open="${r.id}">${esc(r.name)}</button><div class="muted small">${esc([r.naic && `NAIC ${r.naic}`, r.state].filter(Boolean).join(', '))}</div></td><td>${r.year}</td>
      <td>${cell(r, 'auditor')}<div class="small muted">${r.fields.auditorLocation ? cell(r, 'auditorLocation') : ''}</div></td><td class="num">${cell(r, 'opinionDate')}</td><td class="num">${fees(r)}</td>
      <td>${cell(r, 'partner')}${r.fields.partnerExperience ? `<div class="small muted">${cell(r, 'partnerExperience')} years’ experience</div>` : ''}</td><td>${cell(r, 'materialWeakness')}</td></tr>`).join('')}</tbody></table>
    ${list.length > shown ? '<button class="btn more" id="more">Show more</button>' : ''}` : '<p class="muted pad">No companies match.</p>';
}

function render() {
  $('#export').hidden = !records.length;
  const years = [...new Set(records.map(r => r.year))].sort((a, b) => b - a);
  if (year && !years.includes(Number(year))) year = '';
  $('#view').innerHTML = `<div id="status"></div>${records.length ? `
    <div class="row tools"><input id="q" type="search" placeholder="Company, NAIC code, auditor or partner" aria-label="Search" value="${esc(query)}">
      <select id="year" aria-label="Year"><option value="">All years</option>${years.map(y => `<option ${String(y) === String(year) ? 'selected' : ''}>${y}</option>`).join('')}</select></div>
    <div class="row">${FILTERS.map(([k, l, t]) => `<button class="btn ${k === filter ? 'on' : ''}" aria-pressed="${k === filter}" data-filter="${k}">${l} ${records.filter(t).length.toLocaleString()}</button>`).join('')}</div>
    <p id="count" class="muted small"></p><div id="table"></div><p class="row"><button class="btn" id="clear">Delete everything</button></p>` : `
    <div class="empty"><h2>Add statutory filings to start</h2>
      <p>Drop files anywhere on this page, or use <b>Add files</b>. They are read on this device and not uploaded.</p>
      <ul><li><b>Capital IQ Pro export</b> (Excel or CSV): your company list, fees and any other columns.</li>
        <li><b>Annual statement</b>: auditor, address, legal and auditing expenses.</li><li><b>Audited statutory report</b>: opinion date, opinion type, signing office.</li>
        <li><b>Accountant’s letter of qualifications</b>: partner and experience.</li><li><b>Internal control letter</b>: material weaknesses.</li></ul>
      <button class="btn" id="sample">Try it with a made-up company</button></div>`}`;
  renderStatus();
  if (records.length) renderTable();
}

function openRecord(r) {
  const d = $('#dialog');
  const others = f => (f.others ?? []).map((o, i) => `<div class="row small"><span class="grow">${esc(o.file)}${o.page ? `, page ${o.page}` : ''} says <b>${esc(show(f.key, o.value))}</b></span><button class="btn" data-use="${f.key}:${i}">Use this</button></div>`).join('');
  d.innerHTML = `<h2>${esc(r.name)}, ${r.year}</h2><p class="muted">${esc([r.naic && `NAIC ${r.naic}`, r.state].filter(Boolean).join(', '))}</p>
    ${missingDocs(r).length ? `<p><b>Not added yet:</b> ${missingDocs(r).join(', ')}</p>` : ''}
    ${FIELDS.map(([k, l]) => { const f = r.fields[k]; return `<section><div class="row"><span class="grow"><span class="muted small">${l}</span><br>${cell(r, k)}</span>
      ${f && !f.by ? `<button class="btn" data-ok="${k}">Confirm</button>` : ''}<button class="btn" data-edit="${k}">${f ? 'Edit' : 'Enter'}</button></div>
      ${f ? `<p class="small muted">${f.by ? `${f.by}. ` : ''}${esc(f.file ?? '')}${f.page ? `, page ${f.page}` : ''}${f.snippet ? `: “${esc(f.snippet)}”` : ''}</p>${problems(f).length ? `<p class="small warn">${esc(problems(f).join('. '))}</p>` : ''}${others({ ...f, key: k })}` : ''}</section>`; }).join('')}
    <div class="row end"><button class="btn" data-remove>Delete company year</button><button class="btn primary" data-close>Done</button></div>`;
  d.onclick = async e => {
    const b = e.target.closest('button'); if (!b) return;
    const { ok, edit, use } = b.dataset;
    if ('close' in b.dataset) return d.close();
    if ('remove' in b.dataset) { if (!confirm(`Delete ${r.name}, ${r.year}?`)) return; records = records.filter(x => x !== r); await save(); return d.close(); }
    if (ok) { Object.assign(r.fields[ok], { by: 'Confirmed', others: [] }); }
    if (use) { const [k, i] = use.split(':'); r.fields[k] = { ...r.fields[k].others[i], by: 'Confirmed', others: [] }; }
    if (edit) {
      const old = r.fields[edit]?.value, type = FIELDS.find(f => f[0] === edit)[2];
      const text = prompt(`${LABEL[edit]}${edit === 'opinionDate' ? ' (YYYY-MM-DD)' : edit === 'materialWeakness' ? ' (Reported or None reported)' : ''}. Leave blank to clear.`, old ?? '');
      if (text === null) return;
      const v = type ? Number(text.replace(/[$,\s]/g, '')) : text.trim();
      if (!text.trim()) delete r.fields[edit];
      else if ((type && !Number.isFinite(v)) || (edit === 'opinionDate' && (!/^\d{4}-\d\d-\d\d$/.test(v) || Number.isNaN(Date.parse(v))))) return toast(type ? 'Enter a number.' : 'Enter the date as YYYY-MM-DD.');
      else if (edit === 'materialWeakness' && !['Reported', 'None reported'].includes(v)) return toast('Enter Reported or None reported.');
      else r.fields[edit] = { value: v, by: 'Entered by hand' };
    }
    if (ok || use || edit) { await save(); const y = d.scrollTop; openRecord(r); d.scrollTop = y; }
  };
  d.onclose = () => { d.onclick = d.onclose = null; render(); };
  if (!d.open) d.showModal();
}

function assign(i) {
  const p = pending[i], d = $('#dialog');
  const names = [...new Map(records.map(r => [r.naic ?? nameKey(r.name), r])).values()].sort((a, b) => a.name.localeCompare(b.name));
  d.innerHTML = `<form method="dialog"><h2>Which company is this?</h2><p class="muted">${esc(p.file)}</p><label class="field"><span>Company</span><input id="aname" list="names" value="${esc(p.filing.name ?? '')}"></label>
    <datalist id="names">${names.map(r => `<option value="${esc(r.name)}">`).join('')}</datalist><label class="field"><span>Statement year</span><input id="ayear" type="number" min="2000" max="2100" value="${p.filing.year ?? ''}"></label>
    <p id="aerr" class="error" role="alert"></p><div class="row end"><button class="btn" value="cancel">Cancel</button><button class="btn primary" type="button" id="aok">Save</button></div></form>`;
  $('#aok').onclick = async () => {
    const name = $('#aname').value.trim(), y = Number($('#ayear').value);
    if (!name || !(y >= 2000 && y <= 2100)) { $('#aerr').textContent = 'Enter the company and the statement year.'; return; }
    const known = names.find(r => r.name === name);
    merge(records, { ...p.filing, name, naic: known?.naic ?? p.filing.naic, year: y }, p.file);
    pending.splice(i, 1); await save(); d.close(); render();
  };
  d.showModal();
}

// ---------- Events ----------
$('#files').onchange = e => { const f = [...e.target.files]; e.target.value = ''; addFiles(f); };
$('#export').onclick = () => {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([toCsv(visible())], { type: 'text/csv' }));
  a.download = `audit-lab-${new Date().toISOString().slice(0, 10)}.csv`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
};
addEventListener('dragover', e => { e.preventDefault(); document.body.classList.add('drag'); });
addEventListener('dragleave', e => { if (!e.relatedTarget) document.body.classList.remove('drag'); });
addEventListener('drop', e => { e.preventDefault(); document.body.classList.remove('drag'); if (e.dataTransfer.files.length && !$('#dialog').open) addFiles(e.dataTransfer.files); });
$('#view').addEventListener('input', e => { if (e.target.id === 'q') { query = e.target.value; shown = PAGE; renderTable(); } if (e.target.id === 'year') { year = e.target.value; renderTable(); } });
$('#view').addEventListener('click', async e => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.open) openRecord(records.find(r => r.id === b.dataset.open));
  if (b.dataset.filter) { filter = b.dataset.filter; shown = PAGE; render(); }
  if (b.dataset.assign) assign(Number(b.dataset.assign));
  if (b.dataset.drop) { pending.splice(Number(b.dataset.drop), 1); await save(); renderStatus(); }
  if (b.id === 'more') { shown += PAGE; renderTable(); }
  if (b.id === 'clear' && confirm(`Delete all ${records.length} company years from this device, including anything you entered by hand?`)) { records = []; pending = []; log = []; query = ''; filter = 'all'; await save(); render(); }
  if (b.id === 'sample') { const { SAMPLE } = await import('./sample.js'); SAMPLE.forEach(s => addFiling(readFiling(s.pages), s.file)); await save(); render(); }
});

try { await load(); } catch { toast("This browser won't let the app save. Download the CSV before closing."); }
render();
navigator.storage?.persist?.();
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
