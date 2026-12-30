"""Turn HTML, PDF, text and eCFR XML into short passages that keep their heading and page."""
import io
import re

from bs4 import BeautifulSoup
from pypdf import PdfReader

SIZE = 1800        # characters in a passage
OVERLAP = 200


def _split(text):
    """Cut on paragraph, then sentence, then space. Consecutive passages overlap a little."""
    text = re.sub(r"[ \t\xa0]+", " ", text)
    text = re.sub(r"\n\s*\n+", "\n\n", text).strip()
    while len(text) > SIZE:
        cut = max(text.rfind("\n\n", SIZE // 2, SIZE), text.rfind(". ", SIZE // 2, SIZE) + 1)
        if cut <= 0:
            cut = text.rfind(" ", SIZE // 2, SIZE)
        if cut <= 0:
            cut = SIZE
        yield text[:cut].strip()
        back = text.find(" ", cut - OVERLAP)
        text = text[back if 0 < back < cut else cut:].strip()
    if text:
        yield text


def passages(sections):
    """sections: (heading, page, url, text) tuples."""
    out = []
    for heading, page, url, text in sections:
        for part in _split(text):
            if len(re.findall(r"\w", part)) > 20:
                out.append({"heading": heading[:300], "page": page, "url": url, "body": part})
    return out


def from_pdf(data):
    reader = PdfReader(io.BytesIO(data))
    if reader.is_encrypted and not reader.decrypt(""):
        raise ValueError("this PDF needs a password")
    heads, sections = {}, []

    def walk(items, trail):
        last = trail
        for item in items:
            if isinstance(item, list):
                walk(item, last)
                continue
            last = trail + [str(item.title).strip()]
            page = reader.get_destination_page_number(item)
            if page is not None:
                heads[page] = " > ".join(last[-3:])

    try:
        walk(reader.outline, [])
    except Exception:          # a broken bookmark tree only costs us headings
        pass
    heading = ""
    for i, page in enumerate(reader.pages):
        heading = heads.get(i, heading)
        sections.append((heading, i + 1, None, page.extract_text() or ""))
    title = str((reader.metadata or {}).get("/Title") or "").strip()
    found = passages(sections)
    if not found:
        raise ValueError("no text in this PDF; it is probably a scan and needs OCR first")
    return title, found


BLOCKS = {"p", "li", "tr", "pre", "blockquote", "dd", "dt", "div", "section", "article"}


def from_html(data, url=None):
    soup = BeautifulSoup(data, "lxml")
    title = soup.title.get_text(" ", strip=True) if soup.title else ""
    for tag in soup(["script", "style", "nav", "header", "footer", "form", "noscript", "svg", "aside"]):
        # legislatures often wrap a whole page in <form>, so keep long ones
        if tag.name == "form" and len(tag.get_text()) > 1500:
            continue
        tag.decompose()
    main = soup.find("main") or soup.find(id=re.compile("^(main|content)", re.I)) or soup.body or soup
    if len(main.get_text()) < 400 and soup.body:
        main = soup.body
    sections, heading, buf = [], "", []

    def flush():
        text = "".join(buf)
        if text.strip():
            sections.append((heading or title, None, url, text))
        buf.clear()

    def walk(node):
        nonlocal heading
        for child in node.children:
            name = getattr(child, "name", None)
            if name is None:
                if type(child).__name__ == "NavigableString":
                    buf.append(re.sub(r"\s+", " ", str(child)))
            elif re.fullmatch("h[1-6]", name):
                flush()
                heading = child.get_text(" ", strip=True)
            elif name == "br":
                buf.append("\n")
            else:
                walk(child)
                if name in ("td", "th"):
                    buf.append(" | ")
                elif name in BLOCKS:
                    buf.append("\n\n")

    walk(main)
    flush()
    return title, passages(sections)


def from_text(data):
    text = data.decode("utf-8", "replace") if isinstance(data, bytes) else data
    return "", passages([("", None, None, text)])


def from_ecfr(data, part):
    """One section of the regulation per heading, each linking to its own eCFR page."""
    soup = BeautifulSoup(data, "xml")
    sections = []
    for div in soup.find_all("DIV8"):
        head = div.find("HEAD")
        heading = head.get_text(" ", strip=True) if head else div.get("N", "")
        body = "\n\n".join(p.get_text(" ", strip=True) for p in div.find_all(["P", "FP", "TR"]))
        number = div.get("N", "").replace("§", "").strip()
        sections.append((heading, None, f"https://www.ecfr.gov/current/title-17/section-{number}", body))
    return "", passages(sections)


def any_file(name, data):
    low = name.lower()
    if data[:5] == b"%PDF-" or low.endswith(".pdf"):
        return from_pdf(data)
    if low.endswith((".htm", ".html")) or re.match(rb"\s*<(!doctype|html)", data[:200], re.I):
        return from_html(data)
    if low.endswith((".txt", ".md")):
        return from_text(data)
    raise ValueError("only PDF, HTML, text and Markdown files can be read")
