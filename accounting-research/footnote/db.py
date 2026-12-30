"""The knowledge base: one SQLite file with full-text search over short passages."""
import hashlib
import re
import sqlite3
import time

from . import config

# How much weight a kind of source carries, shown next to every reference.
KINDS = {
    "asc": "Authoritative GAAP (FASB ASC)",
    "sec_rule": "SEC regulation",
    "sec_staff": "SEC staff guidance",
    "sec_letter": "SEC comment letter or company reply",
    "pcaob": "PCAOB",
    "firm": "Firm interpretive guidance (non-authoritative)",
    "statute": "State statute",
    "other": "Other document",
}

SCHEMA = """
create table if not exists docs(
  id integer primary key, source text, kind text, title text, url text unique,
  hash text, fetched real);
create table if not exists passages(
  id integer primary key, doc integer references docs(id) on delete cascade,
  heading text, page integer, url text, body text);
create index if not exists passages_doc on passages(doc);
create virtual table if not exists search using fts5(
  title, heading, body, tokenize='porter unicode61');
create table if not exists status(
  source text primary key, ran real, ok integer, docs integer, message text);
"""


def connect(path=None):
    if path is None:
        config.DATA.mkdir(parents=True, exist_ok=True)
        path = config.DATA / "footnote.db"
    con = sqlite3.connect(path, timeout=30)
    con.row_factory = sqlite3.Row
    con.execute("pragma foreign_keys=on")
    con.execute("pragma journal_mode=wal")
    con.executescript(SCHEMA)
    return con


def save(con, source, kind, title, url, passages):
    """Store one document, replacing its earlier version. Returns True if it changed."""
    digest = hashlib.sha256(repr((title, kind, passages)).encode()).hexdigest()
    old = con.execute("select id, hash from docs where url=?", (url,)).fetchone()
    with con:
        if old and old["hash"] == digest:
            con.execute("update docs set fetched=? where id=?", (time.time(), old["id"]))
            return False
        if old:
            _drop(con, old["id"])
        doc = con.execute(
            "insert into docs(source,kind,title,url,hash,fetched) values(?,?,?,?,?,?)",
            (source, kind, title, url, digest, time.time())).lastrowid
        for p in passages:
            rowid = con.execute(
                "insert into passages(doc,heading,page,url,body) values(?,?,?,?,?)",
                (doc, p.get("heading", ""), p.get("page"), p.get("url"), p["body"])).lastrowid
            con.execute("insert into search(rowid,title,heading,body) values(?,?,?,?)",
                        (rowid, title, p.get("heading", ""), p["body"]))
    return True


def _drop(con, doc):
    con.execute("delete from search where rowid in (select id from passages where doc=?)", (doc,))
    con.execute("delete from docs where id=?", (doc,))


def remove(con, url):
    row = con.execute("select id from docs where url=?", (url,)).fetchone()
    if row:
        with con:
            _drop(con, row["id"])


def fresh(con, url, days):
    row = con.execute("select fetched from docs where url=?", (url,)).fetchone()
    return bool(row and time.time() - row["fetched"] < days * 86400)


def note(con, source, ok, message=""):
    n = con.execute("select count(*) from docs where source=?", (source,)).fetchone()[0]
    with con:
        con.execute("insert or replace into status values(?,?,?,?,?)",
                    (source, time.time(), int(ok), n, message))


STOP = set("a an and are as at be by can do does for from had has have how i if in into is it its "
           "may must my of on or our shall should so that the their them there these they this to "
           "under was we were what when where which who will with would you your".split())


def _terms(query):
    """Words and quoted phrases. '606-10-55-36' becomes the phrase "606 10 55 36"."""
    out = []
    for quoted, word in re.findall(r'"([^"]+)"|([\w][\w.\-§]*)', query):
        parts = re.findall(r"\w+", quoted or word)
        if not parts or (len(parts) == 1 and parts[0].lower() in STOP):
            continue
        out.append('"' + " ".join(parts) + '"')
    return list(dict.fromkeys(out))[:24]


def find(con, query, limit=8, kinds=None, sources=None):
    terms = _terms(query)
    if not terms:
        return []
    where, args = "", []
    for column, values in (("kind", kinds), ("source", sources)):
        if values:
            where += f" and d.{column} in ({','.join('?' * len(values))})"
            args += values
    return [dict(r) for r in con.execute(
        f"""select p.id, d.source, d.kind, d.title, p.heading, p.page, p.body,
                   coalesce(p.url, d.url) url, bm25(search, 3.0, 4.0, 1.0) score
            from search join passages p on p.id=search.rowid join docs d on d.id=p.doc
            where search match ? {where} order by score limit ?""",
        [" OR ".join(terms), *args, limit])]


def gather(con, queries, states=(), per_kind=6, total=36):
    """Search every kind of source separately, so long firm guides cannot crowd out the rules.

    `queries` is a list of search strings. Results are merged by reciprocal rank.
    """
    picked = {}
    for kind in KINDS:
        only = None
        if kind == "statute":
            if not states:
                continue
            only = ["state:" + s for s in states]
        ranks, rows = {}, {}
        for q in queries:
            for i, r in enumerate(find(con, q, 20, [kind], only)):
                rows[r["id"]] = r
                ranks[r["id"]] = ranks.get(r["id"], 0) + 1 / (20 + i)
        picked[kind] = [rows[i] for i in sorted(ranks, key=ranks.get, reverse=True)][:per_kind]
    out = []
    for i in range(per_kind):           # round-robin, so the cap trims every kind evenly
        out += [rows[i] for rows in picked.values() if len(rows) > i]
    out = out[:total]
    order = list(KINDS)
    return sorted(out, key=lambda r: order.index(r["kind"]))
