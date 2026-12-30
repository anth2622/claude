"""Fill the knowledge base from official sites, EDGAR and the user's own library folder."""
import json
import re
from collections import deque
from urllib.parse import urldefrag, urljoin

from bs4 import BeautifulSoup

from . import config, db, extract
from .web import Blocked, Web

MANUAL = "Add by hand: save the pages you need and choose the state above."


def crawl(con, web, source, log=print):
    """Follow links from the start pages, staying inside the source's `follow` pattern."""
    follow = re.compile(source["follow"]) if source.get("follow") else None
    limit = source.get("limit", 300)
    queue, seen = deque(source["start"]), set(source["start"])
    done, errors, tried = 0, [], 0
    while queue and tried < limit:
        url = queue.popleft()
        tried += 1
        try:
            r = web.get(url)
            if r.content[:5] == b"%PDF-":
                title, parts = extract.from_pdf(r.content)
            else:
                title, parts = extract.from_html(r.content, url)
                if follow:
                    for a in BeautifulSoup(r.content, "lxml").find_all("a", href=True):
                        link = urldefrag(urljoin(r.url, a["href"].strip()))[0]
                        if link not in seen and follow.match(link):
                            seen.add(link)
                            queue.append(link)
        except Blocked as e:
            errors.append(str(e))
            if tried == len(errors) and tried >= 3:
                break               # nothing works: stop knocking
            continue
        except Exception as e:      # one bad page must not lose the rest
            errors.append(f"{url}: {e}")
            continue
        if parts:
            db.save(con, source["id"], source["kind"], title or source["name"], url, parts)
            done += 1
            log(f"  {source['name']}: {title or url}")
    message = f"{done} pages read"
    if queue:
        message += f"; stopped at the {limit}-page limit with {len(queue)} more found"
    if errors:
        message += f"; {len(errors)} failed, first: {errors[0]}"
    db.note(con, source["id"], done > 0, message)
    return done


def ecfr(con, web, source, log=print):
    titles = web.get("https://www.ecfr.gov/api/versioner/v1/titles.json").json()["titles"]
    date = next(t["up_to_date_as_of"] for t in titles if t["number"] == 17)
    total = 0
    for part, name in source["parts"].items():
        r = web.get(f"https://www.ecfr.gov/api/versioner/v1/full/{date}/title-17.xml", {"part": part})
        _, parts = extract.from_ecfr(r.content, part)
        db.save(con, source["id"], source["kind"], name,
                f"https://www.ecfr.gov/current/title-17/part-{part}", parts)
        total += len(parts)
        log(f"  {name}: {len(parts)} passages, as of {date}")
    db.note(con, source["id"], total > 0, f"{len(source['parts'])} parts, current to {date}")


def letters(con, web, query, count=6, since=None, log=print):
    """Find SEC comment letters and company replies on EDGAR and keep the best matches."""
    params = {"q": query, "forms": "UPLOAD,CORRESP"}
    if since:
        params.update(dateRange="custom", startdt=since, enddt="2100-01-01")
    found = web.get("https://efts.sec.gov/LATEST/search-index", params).json()
    if "hits" not in found:
        raise Blocked("EDGAR search is not answering right now")
    chosen = {}
    for hit in found["hits"]["hits"]:
        name = hit["_id"].split(":", 1)[1]
        s = hit["_source"]
        # A letter is often filed twice, as PDF and as text. Keep the text.
        if s["adsh"] not in chosen or name.endswith(".txt"):
            chosen[s["adsh"]] = (name, s)
    saved = 0
    for adsh, (name, s) in list(chosen.items())[:count]:
        url = f"https://www.sec.gov/Archives/edgar/data/{int(s['ciks'][0])}/{adsh.replace('-', '')}/{name}"
        if db.fresh(con, url, 3650):            # filed letters never change
            saved += 1
            continue
        company = re.sub(r"\s+\(.*", "", (s.get("display_names") or ["Unknown company"])[0])
        what = "SEC staff comment letter to" if s["form"].startswith("UPLOAD") else "Reply to the SEC from"
        try:
            _, parts = extract.any_file(name, web.get(url).content)
        except Blocked:
            raise
        except Exception as e:
            log(f"  skipped {url}: {e}")
            continue
        db.save(con, "letters", "sec_letter", f"{what} {company}, {s['file_date']}", url, parts)
        log(f"  {what} {company}, {s['file_date']}")
        saved += 1
    return saved


FIRMS = [("KPMG", r"kpmg|frv"), ("Deloitte", r"deloitte|\bdart\b"), ("EY", r"\bey\b|\bey-|ernst"),
         ("PwC", r"pwc|pricewaterhouse|viewpoint")]


def classify(name, title, parts):
    """Work out what a library file is from its folder, name, title and first pages."""
    front = " ".join(p["body"] for p in parts[:4])
    for text in (name.replace("_", " "), title, front[:3000]):
        for firm, pattern in FIRMS:
            if re.search(pattern, text, re.I):
                return "firm", firm
        state = re.match(r"([A-Z]{2})/", name)
        if state and state[1] in config.sources()["states"]:
            return "statute", state[1]
        if re.search(r"\bfasb\b|\basc\b|\basu\b|accounting standards (codification|update)", text, re.I):
            return "asc", "FASB"
        if re.search(r"\bpcaob\b|auditing_standards", text, re.I):
            return "pcaob", "PCAOB"
    return "other", ""


def library_file(con, path):
    rel = path.relative_to(config.LIBRARY).as_posix()
    title, parts = extract.any_file(path.name, path.read_bytes())
    if not parts:
        raise ValueError("no readable text")
    kind, who = classify(rel, title, parts)
    if len(title) < 6 or re.search(r"untitled|microsoft word|\.(docx?|indd|pdf)$", title, re.I):
        title = re.sub(r"[-_]+", " ", path.stem)
    if who and who.lower() not in title.lower():
        title = f"{who}: {title}"
    source = f"state:{who}" if kind == "statute" else "library"
    return db.save(con, source, kind, title, "library/" + rel, parts)


def library(con, log=print):
    config.LIBRARY.mkdir(parents=True, exist_ok=True)
    have, bad = set(), []
    for path in sorted(config.LIBRARY.rglob("*")):
        if not path.is_file() or path.name.startswith("."):
            continue
        url = "library/" + path.relative_to(config.LIBRARY).as_posix()
        have.add(url)
        row = con.execute("select fetched from docs where url=?", (url,)).fetchone()
        if row and row["fetched"] > path.stat().st_mtime:
            continue
        try:
            library_file(con, path)
            log(f"  Library: {path.name}")
        except Exception as e:
            bad.append(f"{path.name}: {e}")
            log(f"  Library: could not read {path.name}: {e}")
    for row in con.execute("select url from docs where url like 'library/%'").fetchall():
        if row["url"] not in have:
            db.remove(con, row["url"])
    db.note(con, "library", not bad, "; ".join(bad))


def all_sources():
    """Every automatic source, states included, as crawl/ecfr definitions."""
    cfg = config.sources()
    out = list(cfg["sources"])
    for code, s in cfg["states"].items():
        out.append({"id": "state:" + code, "kind": "statute", "name": s["name"] + " statutes",
                    "limit": 400, **s, "type": "crawl" if s.get("start") else "manual"})
    return out


def update(con, only=None, web=None, log=print):
    web = web or Web()
    for source in all_sources():
        if only and source["id"] not in only:
            continue
        if source["type"] == "manual":
            db.note(con, source["id"], False, source.get("why", MANUAL))
            continue
        log(f"{source['name']}...")
        try:
            {"crawl": crawl, "ecfr": ecfr}[source["type"]](con, web, source, log)
        except Exception as e:
            db.note(con, source["id"], False, str(e))
            log(f"  failed: {e}")
    if not only or "library" in only:
        library(con, log)
