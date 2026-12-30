import argparse

from . import answer, db, ingest, server
from .web import Web


def main():
    ap = argparse.ArgumentParser(prog="footnote", description="Accounting research with references.")
    sub = ap.add_subparsers(dest="cmd")
    s = sub.add_parser("serve", help="open the app (default)")
    s.add_argument("--port", type=int, default=8765)
    u = sub.add_parser("update", help="download sources; name some to limit it, e.g. ecfr state:DE")
    u.add_argument("only", nargs="*")
    a = sub.add_parser("ask", help="ask from the command line")
    a.add_argument("question")
    f = sub.add_parser("find", help="search the passages without using Claude")
    f.add_argument("query")
    c = sub.add_parser("letters", help="add SEC comment letters that match a search")
    c.add_argument("query")
    c.add_argument("--count", type=int, default=20)
    args = ap.parse_args()
    if args.cmd in (None, "serve"):
        return server.serve(getattr(args, "port", 8765))
    con = db.connect()
    if args.cmd == "update":
        ingest.update(con, args.only or None)
        for r in con.execute("select * from status order by source"):
            print("ok    " if r["ok"] else "FAILED", r["source"], "-", r["message"])
    elif args.cmd == "find":
        for p in db.find(con, args.query):
            print(f"\n[{db.KINDS[p['kind']]}] {answer.label(p)}\n{p['url']}\n{p['body'][:400]}")
    elif args.cmd == "letters":
        print(ingest.letters(con, Web(), args.query, args.count), "letters")
    elif args.cmd == "ask":
        for e in answer.ask(con, args.question):
            if e["type"] == "status":
                print(e["text"] + "...")
            elif e["type"] in ("answer", "error"):
                print("\n" + e["text"])
                for r in e.get("references", []):
                    page = f", PDF page {r['page']}" if r["page"] else ""
                    print(f"\n[{r['n']}] {r['title']} | {r['heading']}{page}\n    {r['weight']}\n    {r['url']}")
                for w in e.get("warnings", []):
                    print("\nNote:", w)


main()
