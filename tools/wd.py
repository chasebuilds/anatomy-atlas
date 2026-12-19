"""Tiny polite Wikidata SPARQL client with an on-disk cache (stdlib only)."""
import hashlib, json, os, time, urllib.error, urllib.parse, urllib.request

ENDPOINT = "https://query.wikidata.org/sparql"
UA = "anatomy-atlas/0.1 (side project)"
CACHE = os.path.join(os.path.dirname(os.path.abspath(__file__)), "cache")
SLEEP = 62
SLOW = 62  # the endpoint allows about one request per minute for this client; stay under it


def query(q, label=""):
    global SLEEP
    os.makedirs(CACHE, exist_ok=True)
    path = os.path.join(CACHE, hashlib.sha1(q.encode()).hexdigest() + ".json")
    if os.path.exists(path):
        with open(path, encoding="utf-8") as f:
            return json.load(f)["results"]["bindings"]
    url = ENDPOINT + "?" + urllib.parse.urlencode({"query": q, "format": "json"})
    last = None
    for attempt in range(40):
        time.sleep(SLEEP)
        try:
            req = urllib.request.Request(url, headers={"User-Agent": UA, "Accept": "application/sparql-results+json"})
            with urllib.request.urlopen(req, timeout=120) as r:
                data = json.load(r)
            with open(path, "w", encoding="utf-8") as f:
                json.dump(data, f)
            print("  ok", label, len(data["results"]["bindings"]), flush=True)
            return data["results"]["bindings"]
        except urllib.error.HTTPError as e:
            last = e
            if e.code == 429:
                wait = SLOW + 5
            else:
                wait = 15 * (attempt + 1)
            print("  retry", label, "HTTP", e.code, "in", wait, "s", flush=True)
            time.sleep(wait)
        except (urllib.error.URLError, TimeoutError, json.JSONDecodeError) as e:
            last = e
            print("  retry", label, repr(e)[:70], flush=True)
            time.sleep(10 * (attempt + 1))
    raise RuntimeError(f"query failed: {label}: {last}")


def v(b, k):
    return b[k]["value"] if k in b else None


def qid(uri):
    return uri.rsplit("/", 1)[-1] if uri else None
