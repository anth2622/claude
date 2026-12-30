import json
import threading
import urllib.error
import urllib.request
from http.server import ThreadingHTTPServer
from types import SimpleNamespace as NS

import pytest

from footnote import answer, config, db, extract, ingest, server
from footnote.web import Blocked, Web


@pytest.fixture
def con(tmp_path, monkeypatch):
    monkeypatch.setattr(config, "DATA", tmp_path / "data")
    monkeypatch.setattr(config, "LIBRARY", tmp_path / "library")
    monkeypatch.setattr(config, "SETTINGS", tmp_path / "none.json")
    monkeypatch.delenv("FOOTNOTE_SEC_CONTACT", raising=False)
    c = db.connect()
    yield c
    c.close()


def add(con, kind, title, body, source="x", heading=""):
    db.save(con, source, kind, title, f"https://e.com/{title}", [{"heading": heading, "body": body}])


class FakeWeb:
    def __init__(self, pages):
        self.pages, self.asked = pages, []

    def get(self, url, params=None):
        self.asked.append(url)
        if url not in self.pages:
            raise Blocked("HTTP 404")
        data = self.pages[url]
        return NS(content=data if isinstance(data, bytes) else json.dumps(data).encode(),
                  url=url, json=lambda: data)


def test_finds_asc_paragraph_numbers(con):
    add(con, "asc", "Principal", "606-10-55-36 When another party is involved the entity shall determine")
    add(con, "asc", "Other", "606-10-55-99 and 36 unrelated items 55 10")
    assert db.find(con, "606-10-55-36")[0]["title"] == "Principal"
    assert len(db.find(con, "606-10-55-36")) == 1


def test_odd_queries_do_not_break_search(con):
    for q in ['', '"', 'AND OR NOT', "it's (net) * ^ : -", "§ 170(a)"]:
        db.find(con, q)


def test_saving_again_replaces(con):
    add(con, "firm", "Guide", "old wording about leases")
    add(con, "firm", "Guide", "new wording about warranties")
    assert not db.find(con, "leases")
    assert len(db.find(con, "warranties")) == 1


def test_rules_are_not_crowded_out_and_states_are_filtered(con):
    for i in range(60):
        add(con, "firm", f"Guide {i}", "dividend dividend surplus dividend")
    add(con, "sec_rule", "S-X", "restrictions on dividend payments are disclosed under this rule")
    add(con, "statute", "DGCL", "dividend out of surplus", source="state:DE")
    add(con, "statute", "TX", "dividend out of surplus", source="state:TX")
    got = [r["title"] for r in db.gather(con, ["dividend surplus"], ["DE"])]
    assert "S-X" in got and "DGCL" in got and "TX" not in got


def test_html_keeps_headings_and_drops_menus():
    title, parts = extract.from_html(
        b"<title>Act</title><body><nav>Menu menu menu menu menu menu</nav><h2>Sec. 170 Dividends</h2>"
        b"<p>The directors may declare and pay dividends out of surplus.</p><h2>Sec. 171 Reserves</h2>"
        b"<p>The directors may set apart funds as a reserve for any purpose.</p>", "u")
    assert [p["heading"] for p in parts] == ["Sec. 170 Dividends", "Sec. 171 Reserves"]
    assert "Menu" not in str(parts)


def test_split_loses_nothing():
    words = [f"word{i}" for i in range(3000)]
    parts = extract.passages([("h", 1, None, " ".join(words))])
    assert set(" ".join(p["body"] for p in parts).split()) == set(words)
    assert max(len(p["body"]) for p in parts) <= extract.SIZE


def test_ecfr_sections_link_to_themselves():
    xml = b'<DIV5><DIV8 N="210.4-08" TYPE="SECTION"><HEAD>\xc2\xa7 210.4-08 General notes.</HEAD><P>(e) Restrictions which limit the payment of dividends.</P></DIV8></DIV5>'
    _, parts = extract.from_ecfr(xml, "210")
    assert parts[0]["url"].endswith("section-210.4-08") and "4-08" in parts[0]["heading"]


def test_ecfr_delay_notices_are_kept():
    xml = (b'<DIV5><DIV6><XREF>Delayed indefinitely at 89 FR 25804.</XREF><DIV8 N="229.1500"><HEAD>229.1500 Definitions</HEAD>'
           b'<P>Climate-related risks means the actual or potential impacts.</P></DIV8></DIV6></DIV5>')
    assert "Delayed indefinitely" in extract.from_ecfr(xml, "229")[1][0]["body"]


def test_crawl_stays_inside_pattern_and_reports(con):
    page = b"<body><h1>Law</h1><p>Text of the statute about distributions here.</p>%s</body>"
    web = FakeWeb({"https://s.gov/8/": page % b'<a href="a.html#x">a</a><a href="/9/">no</a><a href="gone.html">g</a>',
                   "https://s.gov/8/a.html": page % b""})
    src = dict(id="state:DE", kind="statute", name="DE", start=["https://s.gov/8/"], follow=r"https://s\.gov/8/")
    assert ingest.crawl(con, web, src, log=lambda *_: None) == 2
    assert "https://s.gov/9/" not in web.asked
    assert "1 failed" in con.execute("select message from status").fetchone()[0]


def test_letters_prefer_text_copy(con):
    hit = lambda adsh, name, form: {"_id": f"{adsh}:{name}", "_source": {
        "adsh": adsh, "ciks": ["0001333822"], "form": form, "file_date": "2026-01-12",
        "display_names": ["SemiLEDs Corp  (LEDS)  (CIK 0001333822)"]}}
    base = "https://www.sec.gov/Archives/edgar/data/1333822/000000000026000340/"
    web = FakeWeb({"https://efts.sec.gov/LATEST/search-index": {"hits": {"hits": [
        hit("0000000000-26-000340", "filename1.pdf", "UPLOAD"), hit("0000000000-26-000340", "filename2.txt", "UPLOAD")]}},
        base + "filename2.txt": b"Please explain why you present revenue gross rather than net."})
    assert ingest.letters(con, web, "gross net", log=lambda *_: None) == 1
    row = db.find(con, "revenue gross")[0]
    assert row["title"] == "SEC staff comment letter to SemiLEDs Corp, 2026-01-12"


def test_sec_needs_a_contact(con):
    with pytest.raises(Blocked, match="sec_contact"):
        Web().get("https://www.sec.gov/x")


def test_library_sync_classifies_and_removes(con):
    config.LIBRARY.mkdir()
    f = config.LIBRARY / "handbook-leases-kpmg.txt"
    f.write_text("A lessee classifies a lease as a finance lease when any criterion is met.")
    ingest.library(con, log=lambda *_: None)
    assert db.find(con, "finance lease")[0]["kind"] == "firm"
    f.unlink()
    ingest.library(con, log=lambda *_: None)
    assert not db.find(con, "finance lease")


def test_saved_statute_belongs_to_its_state(con):
    (config.LIBRARY / "CA").mkdir(parents=True)
    (config.LIBRARY / "CA" / "corp 500.txt").write_text("Neither a corporation nor its subsidiaries shall make any distribution unless")
    ingest.library(con, log=lambda *_: None)
    assert db.gather(con, ["distribution"], ["CA"])[0]["source"] == "state:CA"
    assert not db.gather(con, ["distribution"], ["NV"])


def text(t, cites=()):
    return NS(type="text", text=t, citations=[NS(document_index=i, cited_text=q) for i, q in cites] or None)


class FakeAPI:
    """Stands in for the Anthropic client and records what it was sent."""

    def __init__(self, plan, final):
        self.sent = []
        outer = self

        class Stream:
            def __enter__(self): return self
            def __exit__(self, *a): return False
            def __iter__(self): return iter([NS(type="text", text="Net")])
            def get_final_message(self): return final

        def create(**k):
            outer.sent.append(k)
            return NS(stop_reason="end_turn", content=[text(json.dumps(plan))])

        def stream(**k):
            outer.sent.append(k)
            return Stream()
        self.beta = NS(messages=NS(create=create, stream=stream))


def test_answer_numbers_references_and_warns(con):
    add(con, "firm", "KPMG: Revenue", "An agent reports revenue net", heading="Ch. 9")
    final = NS(stop_reason="end_turn", content=[
        text("Report net.", [(0, "An agent reports revenue net"), (0, "net")]), text(" Confirm facts.")])
    api = FakeAPI({"searches": ["agent net revenue"], "edgar_query": "", "states": ["DE"]}, final)
    events = list(answer.ask(con, "Gross or net?", api=api))
    last = events[-1]
    assert last["type"] == "answer"
    assert last["text"] == "Report net. [1] Confirm facts."
    assert last["references"][0]["quote"] == "An agent reports revenue net"
    assert any("No ASC text" in w for w in last["warnings"]) and any("DE statutes" in w for w in last["warnings"])
    docs = api.sent[1]["messages"][-1]["content"]
    assert docs[0]["citations"] == {"enabled": True} and docs[-1]["text"] == "Gross or net?"


def test_uncited_answer_is_flagged(con):
    add(con, "firm", "G", "revenue net")
    api = FakeAPI({"searches": [], "edgar_query": "", "states": []}, NS(stop_reason="end_turn", content=[text("Hm.")]))
    assert any("unverified" in w for w in list(answer.ask(con, "revenue", api=api))[-1]["warnings"])


def test_server_is_local_only(con):
    srv = ThreadingHTTPServer(("127.0.0.1", 0), server.Handler)
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    base = f"http://127.0.0.1:{srv.server_port}"

    def call(path, data=None, **headers):
        try:
            return urllib.request.urlopen(urllib.request.Request(base + path, data, headers)).status
        except urllib.error.HTTPError as e:
            return e.code
    try:
        assert call("/api/sources") == 200
        assert call("/", Host="evil.com") == 403
        assert call("/api/update", b"{}") == 403
        assert call("/library/..%2f..%2fetc%2fpasswd") == 404
        body = b"An entity recognizes revenue when control transfers."
        assert call("/api/upload?name=..%2F..%2Fasc%20606.txt", body, **{"X-Footnote": "1"}) == 200
        assert (config.LIBRARY / "asc 606.txt").exists()
        assert call("/api/upload?name=x.exe", b"MZ", **{"X-Footnote": "1"}) == 422
        assert not (config.LIBRARY / "x.exe").exists()
    finally:
        srv.shutdown()


def test_registry_is_complete():
    cfg = config.sources()
    assert len(cfg["states"]) == 51
    import re
    for s in ingest.all_sources():
        if s.get("follow"):
            re.compile(s["follow"])
