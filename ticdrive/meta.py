"""Metadata Library: Google AI (Gemini, satu-satunya yang memakai key), dibantu Wikipedia. Status: matched / unmatched (yang paling sesuai judul dan tahun langsung dipakai)."""
import base64, ctypes, difflib, itertools, json, re, threading, time, urllib.parse, urllib.request
import tgdrive


def _dpapi(data, protect):                      # enkripsi bawaan Windows, terikat akun pengguna
    if not hasattr(ctypes, "windll"): return data
    class Blob(ctypes.Structure): _fields_ = [("n", ctypes.c_uint32), ("p", ctypes.POINTER(ctypes.c_char))]
    buf = ctypes.create_string_buffer(data, len(data)); src, out = Blob(len(data), buf), Blob()
    fn = ctypes.windll.crypt32.CryptProtectData if protect else ctypes.windll.crypt32.CryptUnprotectData
    if not fn(ctypes.byref(src), None, None, None, None, 0, ctypes.byref(out)): raise OSError("Enkripsi gagal")
    try: return ctypes.string_at(out.p, out.n)
    finally: ctypes.windll.kernel32.LocalFree(out.p)

def keys():
    try: k = json.loads(_dpapi((tgdrive.DATA / "keys.bin").read_bytes(), False))
    except Exception: return {}
    if set(k) - {"gemini"}:                        # key layanan lama dihapus dari komputer
        k = {n: v for n, v in k.items() if n == "gemini"}
        write_keys(k)
    return k
def write_keys(k): (tgdrive.DATA / "keys.bin").write_bytes(_dpapi(json.dumps(k).encode(), True))
def save_keys(new):
    if new.get("gemini"): write_keys({"gemini": str(new["gemini"]).strip()})

def db():
    try: return json.loads((tgdrive.DATA / "meta.json").read_text(encoding="utf-8"))
    except Exception: return {}
LOCK = threading.RLock()
def write_db(d):                              # lewat file sementara: pembaca tidak pernah melihat isi setengah
    tmp = tgdrive.DATA / "meta.tmp"
    tmp.write_text(json.dumps(d), encoding="utf-8")
    for _ in range(20):
        try: return tmp.replace(tgdrive.DATA / "meta.json")
        except PermissionError: time.sleep(.05)       # Windows: sedang dibaca
    tmp.replace(tgdrive.DATA / "meta.json")
def put(key, value):
    with LOCK:
        d = db(); d[key] = value; write_db(d)
def drop(key):
    with LOCK:
        d = db()
        if d.pop(key, None) is not None: write_db(d)

def rename(old, new):
    d = db()
    if any(k.startswith(old) for k in d):
        d = {(new + k[len(old):] if k.startswith(old) else k): v for k, v in d.items()}
        write_db(d)

def http(url, body=None, headers=None):
    req = urllib.request.Request(url, data=body, headers={"User-Agent": "TicDrive/1.0 (+https://github.com/galstd/tic)", "Accept": "application/json", **(headers or {})})
    with urllib.request.urlopen(req, timeout=20) as r: return json.load(r)

def clean(name, game=True):
    """Nama file -> (judul, tahun)."""
    s = re.sub(r"\.(mkv|mp4|avi|mov|webm|m4v|ts|zip|rar|7z|iso|exe|apk|msi|001)$", "", name, flags=re.I)
    s = re.sub(r"\bwww\.[\w-]+\.[a-z]{2,4}|@[A-Za-z0-9]+", " ", s, flags=re.I)        # alamat situs dan nama channel
    s = re.sub(r"\[[^\]]*\]|\{[^}]*\}", " ", s); s = re.sub(r"[._]+", " ", s)
    s = re.sub(r"\b(nonton( film)?|full movie|sub(title)? ?indo(nesia)?|dub(bing)? ?indo(nesia)?)\b", " ", s, flags=re.I)
    years = [m for m in re.finditer(r"\b(19|20)\d\d\b", s) if m.start() > 0]
    year = years[-1].group() if years else ""
    if years: s = s[:years[-1].start()]
    s = re.split(r"\b(2160p|1080p|720p|480p|4k|web[- ]?(dl|rip)|blu[- ]?ray|brrip|hdrip|x26[45]|hevc|s\d\de\d+|season \d|episode \d|repack|fitgirl|dodi|portable|v\d+( \d+)+)\b| - \d{1,4}\b", s, flags=re.I)[0]
    if game: s = re.split(r"\bpart ?\d+\b", s, flags=re.I)[0]     # pada film, "Part 2" bagian dari judul
    return re.sub(r"\s+", " ", s).strip(" -(["), year

VIDEO_EXT = r"\.(mkv|mp4|avi|mov|webm|m4v|ts)$"
EPISODE = (r"\bS(?P<s>\d{1,2})[ ._-]?E(?P<e>\d{1,4})\b", r"\b(?P<s>\d{1,2})x(?P<e>\d{2,3})\b",
           r"\b(?:Season[ ._]?(?P<s>\d{1,2})[ ._-]*)?(?:Episode|Eps?)[ ._-]?(?P<e>\d{1,4})\b",
           r" - (?P<e>\d{1,3})(?:v\d)?(?=\s*(?:[\[\(]|$))")
def episode(name):
    """(judul serial, season, episode) atau None bila bukan episode."""
    s = re.sub(VIDEO_EXT, "", name, flags=re.I)
    s = re.sub(r"^\s*\[[^\]]*\]", "", s).replace("_", " ")
    for p in EPISODE:
        m = re.search(p, s, re.I)
        if not m: continue
        head = s[:m.start()]
        sm = re.search(r"\b(?:S|Season[ .]?)(\d{1,2})\b\W*$", head, re.I)
        season = m.groupdict().get("s") or (sm.group(1) if sm else "1")
        if sm: head = head[:sm.start()]
        title = clean(head)[0]
        if title: return title, int(season), int(m.group("e"))

SEARCH = 5     # naikkan bila cara mencari berubah: yang dulu gagal akan dicari ulang
def signature(): return f"s{SEARCH}:" + ",".join(sorted(keys()))

def norm(s): return re.sub(r"[^\w]+", "", str(s).lower())
def likeness(title, c):
    return max(difflib.SequenceMatcher(None, norm(title), norm(t)).ratio() for t in (c.get("title"), c.get("en"), c.get("alt")) if t)

def gap(year, c):
    """Selisih tahun dengan yang tertulis di nama file; None bila salah satunya tidak ada."""
    return abs(int(c["year"]) - int(year)) if year and str(c.get("year") or "").isdigit() else None

def best(title, year, found, sure=False):
    """Kandidat yang paling sesuai judul dan tahun, atau None. sure: sumbernya sendiri sudah yakin (judul boleh beda bahasa)."""
    ranked = []
    for order, c in enumerate(found):
        d, like = gap(year, c), likeness(title, c) if title else 0
        if d is not None and d > 1: continue                       # tahunnya jelas lain
        if not (like >= (.6 if year and d is None else .45) or sure and order == 0): continue
        score = like - .1 * (d or 0) - (.15 if year and d is None else 0)      # paling sesuai: judul, lalu tahun
        ranked.append(((d == 0, round(score, 2), -order), c))
    return max(ranked, key=lambda r: r[0])[1] if ranked else None

WIKI_KIND = {"movies": r"\b(film|movie|serial|series|sinetron|drama|anime|miniseri|miniseries)\b", "games": r"\b(video ?game|game|permainan video)\b"}
WIKI_PROPS = {"action": "query", "format": "json", "redirects": 1, "prop": "pageimages|extracts|description", "exintro": 1, "explaintext": 1, "exlimit": "max",
              "piprop": "thumbnail", "pithumbsize": 500, "pilicense": "any"}     # 500 = ukuran standar; ukuran lain ditolak Wikimedia (429)

def wiki_pages(lang, **q):
    res = http(f"https://{lang}.wikipedia.org/w/api.php?" + urllib.parse.urlencode({**WIKI_PROPS, **q}))
    return sorted(res.get("query", {}).get("pages", {}).values(), key=lambda p: p.get("index", 9))

def wiki_item(cat, page):
    intro = page.get("extract") or ""
    head = f"{page.get('description', '')} {intro[:300]}"
    year = re.search(r"\b(19|20)\d\d\b", f"{page.get('title', '')} {head}")
    return {"source": "wikipedia", "ref": page.get("pageid", 0), "title": re.sub(r"\s*\([^)]*\)$", "", page["title"]), "year": year.group() if year else "",
            "type": "game" if cat == "games" else ("series" if re.search(r"\b(serial|series|sinetron|miniseri)", head, re.I) else "movie"),
            "poster": (page.get("thumbnail") or {}).get("source", ""), "backdrop": "", "overview": intro.split("\n")[0][:700], "rating": 0, "genres": []}

def from_wikipedia(cat, title, year=""):
    """Cari di Wikipedia Indonesia lalu Inggris; hanya halaman tentang film/serial (atau game)."""
    out = []
    for lang, q in [(lang, q) for q in ([f"{title} {year}", title] if year else [title]) for lang in ("id", "en")]:
        try: pages = wiki_pages(lang, generator="search", gsrsearch=q, gsrlimit=8)
        except Exception: continue
        for page in pages:
            if not re.search(WIKI_KIND[cat], f"{page.get('title', '')} {page.get('description', '')} {(page.get('extract') or '')[:250]}", re.I): continue
            c = wiki_item(cat, page)
            twin = next((o for o in out if norm(o["title"]) == norm(c["title"]) and (not o["year"] or not c["year"] or o["year"] == c["year"])), None)
            if not twin: out.append(c)
            else:                                   # halaman yang sama di dua bahasa: lengkapi yang kosong
                for k, v in c.items():
                    if not twin.get(k): twin[k] = v
    return out

UPCOMING = {"movies": "Upcoming films", "games": "Upcoming video games"}

def soon_wiki(cat, category, tag="", poster=True):
    kind, now = "games" if cat == "games" else "movies", time.localtime().tm_year
    out = []
    for page in wiki_pages("en", generator="search", gsrsearch=f'incategory:"{category}"', gsrlimit=20):
        c = wiki_item(kind, page)
        year = next((y for y in re.findall(r"\b20\d\d\b", f"{page.get('description', '')} {c['overview']}") if int(y) >= now), "")
        if (c["poster"] or not poster) and not page["title"].startswith("List of"):
            out.append({"title": c["title"], "year": year, "poster": c["poster"], "overview": c["overview"], "tag": tag, "source": "Wikipedia",
                        "url": f"https://en.wikipedia.org/?curid={c['ref']}"})
    out.sort(key=lambda c: (not c["poster"], c["year"] or "9999"))
    return out

def soon_anime():
    res = http("https://api.jikan.moe/v4/seasons/upcoming?sfw=true&limit=25")
    out, seen = [], set()
    for x in sorted(res.get("data") or [], key=lambda x: -(x.get("members") or 0)):      # yang paling ditunggu di depan
        title = x.get("title_english") or x.get("title")
        if not title or title in seen or x.get("type") not in (None, "TV", "ONA"): continue
        seen.add(title)
        year = str(x.get("year") or ((x.get("aired") or {}).get("from") or "")[:4] or "")
        out.append({"title": title, "year": year, "poster": ((x.get("images") or {}).get("jpg") or {}).get("large_image_url") or "",
                    "overview": str(x.get("synopsis") or "").replace("[Written by MAL Rewrite]", "").strip()[:700], "tag": "Anime", "source": "MyAnimeList", "url": x.get("url") or ""})
    return out

def upcoming(cat):
    """Judul yang akan datang, disimpan sehari. Series: gabungan anime dan drakor."""
    path = tgdrive.DATA / "upcoming.json"
    try: cache = json.loads(path.read_text(encoding="utf-8"))
    except Exception: cache = {}
    name = "anime+drakor" if cat == "series" else cat
    old = cache.get(name)
    if old and time.time() < old.get("until", 0): return old["items"]
    sources = ((soon_anime, lambda: soon_wiki(cat, "Upcoming South Korean television series", "Drakor", False)) if cat == "series"
               else (lambda: soon_wiki(cat, UPCOMING[cat]),))
    got, failed = [], 0
    for source in sources:
        try: got.append(source())
        except Exception: failed += 1
    out = [x for pair in itertools.zip_longest(*got) for x in pair if x] if got else []      # selang-seling
    if not out: return old["items"] if old else []
    cache[name] = {"until": time.time() + (3600 if failed else 86400), "items": out}
    path.write_text(json.dumps(cache), encoding="utf-8")
    return out

def wiki_link(cat, url):
    """Link halaman Wikipedia yang ditempel pengguna di kotak Cari."""
    m = re.match(r"\s*https?://([a-z-]+)\.(?:m\.)?wikipedia\.org/wiki/([^?#\s]+)", url)
    if not m: return None
    pages = wiki_pages(m.group(1), titles=urllib.parse.unquote(m.group(2)).replace("_", " "))
    if not pages or "missing" in pages[0]: raise ValueError("Halaman Wikipedia itu tidak ditemukan")
    return wiki_item(cat, pages[0])

def detail(c):
    """Lengkapi gambar kandidat terpilih."""
    return artwork(c)

MODELS = ("gemini-3.8-flash", "gemini-3.5-flash-lite")
SEARCH_MODELS = MODELS + ("gemini-2.5-flash",)      # tidak semua key boleh memakai pencarian Google di semua model
GENRES = {"movies": "Action, Adventure, Animation, Anime, Comedy, Crime, Documentary, Drama, Fantasy, Horror, Mystery, Romance, Sci-Fi, Thriller",
          "games": "Action, Adventure, RPG, Strategy, Simulation, Sports, Racing, Puzzle, Horror, Platformer, Shooter, Indie"}

def gemini(cat, name, caption="", year=""):
    """Gemini mengenali judul dan menulis deskripsi/kategori. Gambar TIDAK diminta: link buatan AI sering palsu."""
    prompt = (f"Nama file {'game' if cat == 'games' else 'film/serial'}: {name!r}. Kenali judul aslinya. Balas HANYA JSON: "
              '{"confidence":"high|low|none","items":[{"title":"","en":"judul resmi bahasa Inggris","year":"","type":"movie|series|anime|game","country":"negara asal","overview":"2-3 kalimat bahasa Indonesia",'
              f'"genres":["pilih dari: {GENRES[cat]}"],"by":"sutradara atau developer"}}]}}. "high" hanya bila yakin satu judul; '
              'bila ragu "low" dengan maksimal 4 kandidat; bila tidak kenal "none". Jangan mengarang.')
    prompt += ' "year" adalah tahun rilis pertama (4 angka). Urutkan items dari yang paling sesuai.'
    if year: prompt += f" Tahun rilis menurut nama file: {year}. Pilih judul yang rilis pada tahun itu (bukan remake atau film lain berjudul sama dari tahun berbeda); bila hanya satu yang cocok judul dan tahunnya, confidence \"high\"."
    if caption: prompt += f" Keterangan (caption) yang menyertai file, hanya sebagai petunjuk judul: {caption[:300]!r}."
    contents = [{"parts": [{"text": prompt}]}]
    error = None
    # semua model dengan pencarian Google dulu; baru tanpa pencarian (tidak tahu judul-judul baru)
    for model, grounded in [(m, True) for m in SEARCH_MODELS] + [(m, False) for m in MODELS]:
        data = {"contents": contents, **({"tools": [{"google_search": {}}]} if grounded else {})}
        try:
            res = http(f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent", json.dumps(data).encode(),
                       {"Content-Type": "application/json", "x-goog-api-key": keys()["gemini"]})
            text = "".join(p.get("text", "") for p in res["candidates"][0]["content"]["parts"])
            out = json.loads(text[text.index("{"):text.rindex("}") + 1])
            out["grounded"] = grounded
            return out
        except Exception as e: error = e
    raise ValueError(f"Gemini gagal ({error}). Periksa API key; bila 429, batas gratis tercapai.")

def same(a, b): return difflib.SequenceMatcher(None, norm(a), norm(b)).ratio() >= .85

def art_cinemeta(c, q):                          # poster + banner lebar, tanpa key
    for kind in (("series", "movie") if c.get("type") in ("series", "anime") else ("movie", "series")):
        res = http(f"https://v3-cinemeta.strem.io/catalog/{kind}/top/search={urllib.parse.quote(q, safe='')}.json")
        for r in res.get("metas", [])[:6]:
            year = str(r.get("releaseInfo") or "")[:4]
            if same(r["name"], q) and (not c.get("year") or not year or abs(int(year) - int(c["year"])) <= 1) and str(r["id"]).startswith("tt"):
                return {"poster": f"https://images.metahub.space/poster/medium/{r['id']}/img", "backdrop": f"https://images.metahub.space/background/medium/{r['id']}/img"}

def art_tvmaze(c, q):
    for r in http("https://api.tvmaze.com/search/shows?" + urllib.parse.urlencode({"q": q}))[:5]:
        s = r["show"]
        if same(s["name"], q) and s.get("image"): return {"poster": s["image"]["original"]}

def art_wikipedia(c, q):
    cat = "games" if c.get("type") == "game" else "movies"
    for lang in ("id", "en"):
        for page in wiki_pages(lang, generator="search", gsrsearch=f"{q} {c.get('year', '')}".strip(), gsrlimit=6):
            found = wiki_item(cat, page)
            if (found["poster"] and same(found["title"], q) and re.search(WIKI_KIND[cat], f"{page.get('title')} {page.get('description', '')} {(page.get('extract') or '')[:250]}", re.I)
                    and (not c.get("year") or not found["year"] or abs(int(found["year"]) - int(c["year"])) <= 1)):
                return {"poster": found["poster"]}

def art_steam(c, q):
    res = http("https://store.steampowered.com/api/storesearch/?" + urllib.parse.urlencode({"term": q, "cc": "us", "l": "english"}))
    for hit in res.get("items", [])[:5]:
        if same(hit["name"], q):
            base = f"https://cdn.cloudflare.steamstatic.com/steam/apps/{hit['id']}/"
            return {"poster": base + "library_600x900.jpg", "poster2": base + "header.jpg", "backdrop": base + "library_hero.jpg"}

ART = 3
def artwork(c):
    """Isi poster/banner yang masih kosong; tiap sumber dicoba sampai dapat."""
    steps = (art_steam, art_wikipedia) if c.get("type") == "game" else (art_wikipedia, art_cinemeta, art_tvmaze)
    for q in dict.fromkeys(x for x in (c.get("en"), c.get("title")) if x):
        for step in steps:
            if c.get("poster") and c.get("backdrop"): break
            try:
                for k, v in (step(c, q) or {}).items():
                    if not c.get(k): c[k] = v
            except Exception: pass
    c["art"] = ART
    return c

def stars(d):
    """Lengkapi rating (skala 10): IMDb lewat Cinemeta, TVMaze, atau Metacritic lewat Steam. Gagal jaringan: dicoba lagi nanti."""
    if d.get("rating"): d["stars"] = 1; return
    q = d.get("en") or d.get("title")
    if not q: return
    fits = lambda year: not d.get("year") or not year or abs(int(year) - int(d["year"])) <= 1
    failed = False
    def game():
        res = http("https://store.steampowered.com/api/storesearch/?" + urllib.parse.urlencode({"term": q, "cc": "us", "l": "english"}))
        for hit in res.get("items", [])[:5]:
            if same(hit["name"], q):
                data = http(f"https://store.steampowered.com/api/appdetails?appids={hit['id']}&filters=metacritic")[str(hit["id"])].get("data") or {}
                return ((data.get("metacritic") or {}).get("score") or 0) / 10
    def cinemeta():
        for kind in (("series", "movie") if d.get("type") in ("series", "anime") else ("movie", "series")):
            res = http(f"https://v3-cinemeta.strem.io/catalog/{kind}/top/search={urllib.parse.quote(q, safe='')}.json")
            for r in res.get("metas", [])[:6]:
                year = str(r.get("releaseInfo") or "")[:4]
                if same(r["name"], q) and fits(year if year.isdigit() else "") and str(r["id"]).startswith("tt"):
                    full = http(f"https://v3-cinemeta.strem.io/meta/{kind}/{r['id']}.json").get("meta") or {}
                    if not d.get("year") and year.isdigit(): d["year"] = year
                    return float(full.get("imdbRating") or 0)
    def tvmaze():
        for r in http("https://api.tvmaze.com/search/shows?" + urllib.parse.urlencode({"q": q}))[:5]:
            s = r["show"]
            if same(s["name"], q) and fits(str(s.get("premiered") or "")[:4]): return float((s.get("rating") or {}).get("average") or 0)
    for step in ((game,) if d.get("type") == "game" else (cinemeta, tvmaze) if d.get("type") in ("series", "anime") else (cinemeta,)):
        try: got = step()
        except Exception: failed = True; continue
        if got: d["rating"] = round(got, 1); break
    if d.get("rating") or not failed: d["stars"] = 1

def from_gemini(cat, name, caption="", title="", year=""):
    res = gemini(cat, name, caption, year)
    found = [{"source": "gemini", "ref": 0, "title": str(i["title"]), "en": str(i.get("en") or ""), "year": str(i.get("year") or "")[:4], "type": i.get("type") or ("game" if cat == "games" else "movie"),
              "overview": str(i.get("overview") or ""), "genres": [str(g) for g in i.get("genres") or []], "country": str(i.get("country") or ""), "poster": "", "backdrop": "", "rating": 0,
              "info": {"Developer" if cat == "games" else "Sutradara": str(i.get("by") or "")}} for i in (res.get("items") or [])[:4] if i.get("title")]
    note = "" if res.get("grounded") else "Gemini menjawab tanpa pencarian Google (key ini tidak bisa memakainya saat itu)."
    chosen = best(title, year, found, res.get("confidence") == "high" or len(found) == 1)
    return ("matched", [chosen], note) if chosen else ("unmatched", [], note)

def classic(cat, title, year):
    """Cadangan bila Gemini gagal atau tidak menemukan: cocokkan judul ke Wikipedia."""
    try: found = from_wikipedia(cat, title, year)
    except Exception: return "unmatched", []
    chosen = best(title, year, found)
    return ("matched", [chosen]) if chosen else ("unmatched", [])

def generic(name):
    """Nama yang tidak mengandung judul, mis. forward tanpa nama file."""
    stem = re.sub(r"\.\w{2,4}$", "", name)
    return bool(re.match(r"(?i)^((movies|games)-\d+|(video|vid|document|file)[ _-]?[\d_ -]*(wa\d+)?|[\d_ -]+)$", stem))

def match(cat, key, name, query="", caption="", files=()):
    old = db().get(key)
    if not query and old and old["status"] == "matched" and (not old["data"].get("poster") or old["data"].get("stars") != 1):
        d = old["data"]                          # sudah dikenali: cukup lengkapi gambar dan rating, hemat kuota
        d.setdefault("type", "game" if cat == "games" else "movie")
        if not d.get("poster"): artwork(d)
        stars(d); put(key, old)
        return old
    linked = wiki_link(cat, query)
    if linked:
        value = {"status": "matched", "candidates": [], "src": signature(), "data": detail(linked)}
        put(key, value); return value
    game = cat == "games"
    caption = re.sub(r"^\W*(judul|title)\s*[:\-]\s*", "", (caption.strip().splitlines() or [""])[0], flags=re.I)[:150]
    raw = [query] if query else ([caption, name] if generic(name) else [name, caption])
    if game:                                     # nama console bukan bagian dari judul
        raw = [re.sub(r"(?i)(?<![a-z0-9])(psp|psx|ps[1-5]|ps ?vita|android|apk|nsw|nsp|xci|nds|3ds|gba|wii ?u?|gamecube|ngc|xbox( ?360)?)(?![a-z0-9])", " ", x) for x in raw]
    titles = list(dict.fromkeys(t for t in (clean(x, game) for x in raw if x and not generic(x)) if len(t[0]) > 1))
    # tahun dari nama file, caption, atau nama episodenya; angka di masa depan adalah bagian judul
    limit = time.localtime().tm_year + 1
    years = [y for _, y in titles] + ([] if query else [clean(f, game)[1] for f in files])
    year = next((y for y in years if y and int(y) <= limit), "")
    titles = [(t, year) for t, _ in titles]
    status, found, why, failure = "unmatched", [], "", None
    if keys().get("gemini"):
        try: status, found, why = from_gemini(cat, query or name, "" if query else caption, titles[0][0] if titles else "", year)
        except ValueError as e: failure, why = e, str(e)
    if status != "matched":                      # Gemini tidak menemukan / gagal: cocokkan sendiri ke database
        for title, _ in titles:
            got, more = classic(cat, title, year)
            if got == "matched": status, found = got, more; break
    if query and status != "matched" and old and old["status"] == "matched": raise ValueError("Tidak ketemu. Coba tulis judul beserta tahunnya.")
    if failure and status != "matched" and "429" in str(failure): raise failure   # tunggu kuota, lalu dicoba lagi
    value = {"status": status, "candidates": [], "src": signature(), "ts": int(time.time())}
    if status != "matched":
        value["why"] = " ".join(x for x in ("Dicari sebagai: " + (" / ".join(t for t, _ in titles) or "(nama file tidak berisi judul)") + (f", tahun {year}" if year else "") + ".", why) if x)[:400]
    if status == "matched":
        if year and not found[0].get("year"): found[0]["year"] = year
        d = value["data"] = detail(found[0])
        d.setdefault("type", "game" if game else "movie")
        if not d.get("poster") or not d.get("backdrop"): artwork(d)
        stars(d)
    put(key, value)
    return value

def pick(key, index):
    put(key, {"status": "matched", "candidates": [], "data": detail(db()[key]["candidates"][index])})

def manual(key, b):
    """Isian sendiri menimpa teks; gambar dan data lain yang sudah ada dipertahankan."""
    poster = str(b.get("poster", ""))
    d = (db().get(key) or {}).get("data") or {"poster": "", "backdrop": "", "year": "", "rating": 0, "genres": []}
    d.update(title=str(b.get("title", ""))[:200], overview=str(b.get("overview", ""))[:2000], art=ART)
    if "console" in b: d["console"] = str(b["console"])[:20]
    if "kind" in b: d["kind"] = str(b["kind"])[:20]
    if poster.startswith(("data:image/", "https://", "http://")): d.update(poster=poster, poster2="", backdrop="")
    put(key, {"status": "matched", "candidates": [], "data": d})
