"""The local web app. It listens on this computer only."""
import json
import mimetypes
import re
import threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import parse_qs, unquote, urlsplit

from . import answer, config, db, ingest

MAX_UPLOAD = 200 * 1024 * 1024
job = {"running": False, "log": []}
job_lock = threading.Lock()


def run_update(only):
    con = db.connect()
    try:
        ingest.update(con, only, log=lambda m: job["log"].append(str(m)))
    except Exception as e:
        job["log"].append(f"Update stopped: {e}")
    finally:
        con.close()
        job["running"] = False


def overview(con):
    status = {r["source"]: dict(r) for r in con.execute("select * from status")}
    counts = {r["source"]: r["n"] for r in con.execute("select source, count(*) n from docs group by source")}
    rows = [{"id": s["id"], "name": s["name"], "kind": s["kind"], "site": s["site"], "type": s["type"],
             "why": s.get("why", ingest.MANUAL) if s["type"] == "manual" else "",
             "docs": counts.get(s["id"], 0), "status": status.get(s["id"])} for s in ingest.all_sources()]
    docs = [dict(r) for r in con.execute(
        "select title, url, kind from docs where url like 'library/%' order by kind, title")]
    return {"sources": rows, "library": docs, "letters": counts.get("letters", 0),
            "catalog": config.sources()["catalog"], "kinds": db.KINDS,
            "sec_contact": bool(config.setting("sec_contact")),
            "running": job["running"], "log": job["log"][-12:]}


class Handler(BaseHTTPRequestHandler):
    def log_message(self, *_):
        pass

    def reply(self, code, body, kind="application/json"):
        if not isinstance(body, bytes):
            body = json.dumps(body).encode()
        self.send_response(code)
        self.send_header("Content-Type", kind)
        self.send_header("Content-Length", str(len(body)))
        self.send_header("X-Content-Type-Options", "nosniff")
        # Library files may be saved web pages: show them, but never run their scripts.
        if self.path.startswith("/library/") and "pdf" not in kind:
            self.send_header("Content-Security-Policy", "sandbox; default-src 'none'; style-src 'unsafe-inline'")
        self.end_headers()
        self.wfile.write(body)

    def local(self):
        """Other websites must not reach this server through the user's browser."""
        host = (self.headers.get("Host") or "").rsplit(":", 1)[0]
        ok = host in ("127.0.0.1", "localhost")
        if self.command == "POST":
            ok = ok and self.headers.get("X-Footnote") == "1"
        if not ok:
            self.reply(403, {"error": "forbidden"})
        return ok

    def do_GET(self):
        if not self.local():
            return
        path = unquote(urlsplit(self.path).path)
        if path == "/":
            return self.reply(200, (config.ROOT / "web/index.html").read_bytes(), "text/html; charset=utf-8")
        if path == "/api/sources":
            con = db.connect()
            try:
                return self.reply(200, overview(con))
            finally:
                con.close()
        if path.startswith("/library/"):
            file = (config.LIBRARY / path[9:]).resolve()
            if file.is_relative_to(config.LIBRARY.resolve()) and file.is_file():
                return self.reply(200, file.read_bytes(), mimetypes.guess_type(file.name)[0] or "text/plain")
        self.reply(404, {"error": "not found"})

    def do_POST(self):
        if not self.local():
            return
        url = urlsplit(self.path)
        size = int(self.headers.get("Content-Length") or 0)
        if size > MAX_UPLOAD:
            self.close_connection = True
            return self.reply(413, {"error": "That file is over 200 MB."})
        body = self.rfile.read(size)
        if url.path == "/api/upload":
            query = parse_qs(url.query)
            return self.upload(query.get("name", [""])[0], query.get("state", [""])[0], body)
        try:
            data = json.loads(body or b"{}")
        except ValueError:
            return self.reply(400, {"error": "bad request"})
        if url.path == "/api/update":
            with job_lock:
                if job["running"]:
                    return self.reply(409, {"error": "An update is already running."})
                job.update(running=True, log=[])
            threading.Thread(target=run_update, args=(data.get("only"),), daemon=True).start()
            return self.reply(200, {"ok": True})
        if url.path == "/api/ask" and str(data.get("question", "")).strip():
            return self.ask(data)
        self.reply(404, {"error": "not found"})

    def upload(self, name, state, body):
        name = re.sub(r"[^\w .,()&+-]", "_", name.replace("\\", "/").rsplit("/", 1)[-1]).strip(". ")
        if not name:
            return self.reply(400, {"error": "The file needs a name."})
        folder = config.LIBRARY / state if state in config.sources()["states"] else config.LIBRARY
        folder.mkdir(parents=True, exist_ok=True)
        path = folder / name
        old = path.read_bytes() if path.exists() else None
        path.write_bytes(body)
        con = db.connect()
        try:
            ingest.library_file(con, path)
        except Exception as e:
            path.write_bytes(old) if old is not None else path.unlink()
            return self.reply(422, {"error": f"{name}: {e}"})
        finally:
            con.close()
        self.reply(200, {"ok": True})

    def ask(self, data):
        self.send_response(200)
        self.send_header("Content-Type", "application/x-ndjson")
        self.send_header("Connection", "close")
        self.end_headers()
        con = db.connect()
        try:
            for event in answer.ask(con, data["question"].strip(), data.get("history")):
                self.wfile.write(json.dumps(event).encode() + b"\n")
                self.wfile.flush()
        except (BrokenPipeError, ConnectionResetError):
            pass
        except Exception as e:
            self.wfile.write(json.dumps({"type": "error", "text": f"Something went wrong: {e}"}).encode() + b"\n")
        finally:
            con.close()
            self.close_connection = True


def serve(port=8765):
    server = ThreadingHTTPServer(("127.0.0.1", port), Handler)
    print(f"Footnote is running at http://localhost:{port}  (Ctrl+C to stop)")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
