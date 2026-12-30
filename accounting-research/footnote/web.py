"""Polite fetching: robots.txt is obeyed, one request at a time per site, with a pause."""
import threading
import time
from urllib.parse import urlsplit
from urllib.robotparser import RobotFileParser

import requests

from . import config

# Services these agencies publish for programs. eCFR's robots.txt keeps search engines from indexing
# API output; its developer documentation offers the same addresses for downloading regulations.
APIS = ("https://efts.sec.gov/LATEST/", "https://data.sec.gov/", "https://www.ecfr.gov/api/versioner/v1/")
AGENT = "FootnoteResearch/1.0"
PAUSE = 1.0


class Blocked(Exception):
    pass


class Web:
    def __init__(self, pause=PAUSE):
        self.http = requests.Session()
        self.pause, self.last, self.robots = pause, {}, {}
        self.lock = threading.Lock()

    def agent(self, host):
        """The SEC refuses programs that do not say who runs them, so it gets the user's contact."""
        if host == "sec.gov" or host.endswith(".sec.gov"):
            contact = config.setting("sec_contact")
            if not contact:
                raise Blocked('The SEC asks programs to identify who runs them. Put '
                              '{"sec_contact": "Your Name you@example.com"} in settings.json.')
            return contact
        return AGENT

    def _wait(self, host):
        rules = self.robots.get(host)
        pause = max(self.pause, float(rules.crawl_delay(AGENT) or 0) if rules else 0)
        gap = pause - (time.time() - self.last.get(host, 0))
        if gap > 0:
            time.sleep(gap)
        self.last[host] = time.time()

    def _allowed(self, url, host, agent):
        if host not in self.robots:
            rules = RobotFileParser()
            self._wait(host)
            r = self.http.get(f"https://{host}/robots.txt", headers={"User-Agent": agent}, timeout=30)
            if r.status_code in (401, 403):
                rules.disallow_all = True
            elif r.status_code >= 500:
                raise Blocked(f"{host} is not answering properly (HTTP {r.status_code})")
            else:
                rules.parse(r.text.splitlines() if r.ok else [])
            self.robots[host] = rules
        return self.robots[host].can_fetch(AGENT, url)

    def get(self, url, params=None):
        host = urlsplit(url).hostname
        agent = self.agent(host)
        with self.lock:
            try:
                if not url.startswith(APIS) and not self._allowed(url, host, agent):
                    raise Blocked(f"{host} does not let programs read this page (robots.txt)")
                self._wait(host)
                r = self.http.get(url, params=params, headers={"User-Agent": agent}, timeout=60)
            except requests.RequestException as e:
                raise Blocked(f"Could not reach {host} ({type(e).__name__})") from e
        if r.status_code != 200:
            raise Blocked(f"{host} answered HTTP {r.status_code}")
        return r
