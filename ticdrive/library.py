"""Library (Movies, Series, Games): membaca file/media dari beberapa grup pilihan. Halamannya terpisah dari TicDrive."""
import hashlib, json, re, threading, time, urllib.request
from pathlib import Path
from urllib.parse import parse_qs, quote, urlparse
from telethon import errors, utils
from telethon.tl.functions.channels import CreateChannelRequest
import tgdrive
import meta

CATS = {"movies": "Tic Movies", "series": "Tic Series", "games": "Tic Games"}
VIDEO = (".mp4", ".mkv", ".avi", ".mov", ".webm", ".m4v", ".ts", ".wmv", ".flv", ".mpg", ".mpeg", ".m2ts", ".3gp")
GAME = (".zip", ".rar", ".7z", ".iso", ".exe", ".apk", ".msi", ".xapk", ".nsp", ".xci",
        ".nsz", ".cso", ".pbp", ".chd", ".nds", ".gba", ".3ds", ".cia", ".wbfs", ".rvz", ".gcm", ".obb")
VOLUME = r"\.([rz]\d\d|\d{3})$"          # potongan arsip: .001, .r00, .z01
PAGE = Path(__file__).with_name("library.js")
CACHE, TTL = {}, 300
LISTED = {}          # daftar terakhir per kategori, supaya pencocokan satu per satu tidak menyusun ulang semuanya

def store(): return tgdrive.DATA / "library.json"
def read(path):
    try: return json.loads(path.read_text(encoding="utf-8"))
    except Exception: return {}
def config():
    """{kategori: {"groups": [{"id", "name"}]}}; id "same" = tempat yang sama dengan TicDrive."""
    migrate()
    saved = read(store())
    return {c: {"groups": saved[c].get("groups", [])} for c in CATS if c in saved}
def groups(cat): return config().get(cat, {}).get("groups", [])

def migrate():
    """Pengaturan versi lama (satu grup per kategori, series ada di dalam Movies) ke bentuk baru."""
    saved = read(store())
    if not any("mode" in v for v in saved.values()): return
    for cat, v in saved.items():
        if "mode" not in v: continue
        g = {"id": "same", "name": "Tempat yang sama dengan TicDrive"} if v["mode"] == "same" else {"id": v["id"], "name": v.get("name", "Grup")}
        saved[cat] = {"groups": [g]}
    old = packs()
    if old.get("movies"):
        old["series"] = old.pop("movies") + old.get("series", [])
        store_packs(old)
    meta.rename("movies:pack:", "series:pack:"); meta.rename("movies:series:", "series:series:")
    store().write_text(json.dumps(saved), encoding="utf-8")

def disk(name): return tgdrive.DATA / "cache" / f"{name}.json"
def keep(name, value):
    """Simpan ke komputer; ditulis ke file sementara dulu supaya tidak terbaca setengah."""
    try:
        path = disk(name); path.parent.mkdir(exist_ok=True)
        tmp = path.with_suffix(f".{threading.get_ident()}.tmp")
        tmp.write_text(json.dumps(value), encoding="utf-8"); tmp.replace(path)
    except OSError: pass
def kept(name):
    try: return json.loads(disk(name).read_text(encoding="utf-8"))
    except Exception: return None

def chats(tg, cached=False):
    old = kept("chats") if cached else None
    if old is not None: return old
    async def go():
        return [{"id": d.id, "name": d.name} async for d in tg.client.iter_dialogs() if d.is_group or d.is_channel]
    out = tg._run(go()); keep("chats", out)
    return out

def entity(tg, gid):
    if str(gid) == "same": return tg.chat
    async def go():
        try: return await tg.client.get_input_entity(int(gid))
        except ValueError:
            await tg.client.get_dialogs()          # isi cache entitas sekali
            return await tg.client.get_input_entity(int(gid))
    return tg._run(go())

def save(tg, body):
    old, new, known = config(), {}, {str(c["id"]): c for c in chats(tg)}
    before = {str(g["id"]): g for c in old.values() for g in c["groups"]}
    for cat, title in CATS.items():
        picked = []
        for want in dict.fromkeys(str(x) for x in body.get(cat) or []):
            if want == "same": picked.append({"id": "same", "name": "Tempat yang sama dengan TicDrive"})
            elif want == "new":
                res = tg._run(tg.client(CreateChannelRequest(title, "Library TicDrive", megagroup=True)))
                picked.append({"id": utils.get_peer_id(res.chats[0]), "name": title})
                store().write_text(json.dumps({**old, **new, cat: {"groups": picked}}), encoding="utf-8")   # grup yang sudah dibuat tidak hilang
            elif want in known: picked.append({"id": known[want]["id"], "name": known[want]["name"]})
            elif want in before: picked.append(before[want])
        new[cat] = {"groups": picked}
    store().write_text(json.dumps(new), encoding="utf-8")
    CACHE.clear(); LISTED.clear()

# ---------- membaca isi grup ----------
def scan(tg, group, fresh):
    """Video dan file game di satu grup; file lain (gambar, dokumen, dsb.) tidak dimuat."""
    gid = str(group["id"])
    hit = CACHE.get(gid)
    if fresh == "cached":
        if hit: return hit[1]
        old = kept(gid)
        if old is not None: return old
    elif hit and not fresh and time.time() - hit[0] < TTL: return hit[1]
    target = entity(tg, gid)
    async def go():
        out = []
        async for m in tg.client.iter_messages(target, limit=2000):
            f = m.file
            if not f or any(getattr(m, x, None) for x in ("gif", "sticker", "video_note", "voice")): continue
            if gid == "same" and not m.fwd_from: continue     # di tempat yang sama: hanya hasil forward
            name = f.name or f"movies-{m.id}{f.ext or ''}"
            low = name.lower()
            video = (f.mime_type or "").startswith("video/") or low.endswith(VIDEO)
            game = not video and (low.endswith(GAME) or bool(re.search(VOLUME, low)))
            if video or game:
                out.append({"id": f"{gid}:{m.id}", "name": name, "caption": (m.message or "")[:300], "size": f.size or 0, "video": video,
                            "forward": bool(m.fwd_from), "date": m.date.strftime("%d/%m/%Y"), "ts": m.date.timestamp(), "group": group["name"]})
        return out
    rows = tg._run(go())
    CACHE[gid] = (time.time(), rows); keep(gid, rows)
    return rows

def gather(tg, cats, video, fresh, warn):
    """Gabungan beberapa grup, terbaru dulu. Tiap file mencatat kategori mana yang memuat grupnya."""
    found = {}
    for cat in cats:
        for g in groups(cat):
            gid = str(g["id"])
            try: rows = scan(tg, g, False if gid in {r.split(":")[0] for r in found} else fresh)
            except Exception as e:
                rows = kept(gid)
                warn.append(f"Grup {g['name']} tidak bisa dibaca{', memakai daftar tersimpan' if rows else ''}: {e}")
                if rows is None: continue
            for r in rows:
                if r["video"] != video: continue
                found.setdefault(r["id"], {**r, "in": set()})["in"].add(cat)
    return sorted(found.values(), key=lambda r: -r["ts"])

# ---------- nama file ----------
TAGS = r"[ ._-]*\b(2160p|1080p|720p|540p|480p|360p|4k|web[- ]?(dl|rip)?|blu[- ]?ray|hdrip|hdtv|x26[45]|h26[45]|hevc|sub(title)?[ ._-]?indo(nesia)?|dub[ ._-]?indo)\b.*$"
def series_of(name, caption=""):
    """(judul, season, nomor) dari S01E01 dsb., atau nomor di akhir nama ("Judul 03", "Judul E05 720p", "Judul 10 END")."""
    if meta.generic(name) or re.match(r"(?i)^(video|vid|movies)[ _-]", name):   # nama otomatis: angkanya bukan nomor episode
        line = (caption.strip().splitlines() or [""])[0]
        return None if not line or meta.generic(line) or line == name else series_of(line)
    ep = meta.episode(name)
    if ep: return ep
    stem = re.sub(r"\[[^\]]*\]|\([^)]*\)", "", re.sub(meta.VIDEO_EXT, "", name, flags=re.I)).strip()
    stem = re.sub(TAGS, "", stem, flags=re.I).strip(" ._-")
    m = re.search(r"^(.*?)[ ._-]+(?:(?:episode|eps?|e)[ ._-]?)?(\d{1,3})(?:[ ._-]*(?:end|tamat))?$", stem, re.I)
    if m:
        title = meta.clean(m.group(1), False)[0]
        if len(title) > 1: return title, 1, int(m.group(2))

def number_of(cat, it):
    """(season, nomor atau None) untuk satu file."""
    name, caption = it["name"], it.get("caption", "")
    if cat != "series":
        m = re.search(r"(?:part|disc|cd)[ ._-]*(\d{1,3})(?!\d)", name, re.I) or re.search(r"\.(\d{3})$", name)
        return 1, int(m.group(1)) if m else None
    ep = series_of(name, caption)
    if ep: return ep[1], ep[2]
    m = re.match(r"(?:(?:episode|eps?|e)[ ._-]?)?(\d{1,3})(?:[ ._-]*(?:end|tamat))?\.\w+$", name, re.I)     # "07.mp4", "Ep 7.mp4"
    m = m or re.search(r"\b(?:episode|eps?)[ .:_-]*(\d{1,4})\b", caption, re.I)
    return 1, int(m.group(1)) if m else None

# ---------- console game, dibaca dari nama file, caption, dan nama grup ----------
CONSOLES = (("PSP", r"psp"), ("PS Vita", r"ps ?vita|psv"), ("PS1", r"ps1|psx|ps one|playstation 1"), ("PS2", r"ps2|playstation 2"), ("PS3", r"ps3"), ("PS4", r"ps4"), ("PS5", r"ps5"),
            ("Android", r"android"), ("Switch", r"nintendo switch|nsw"), ("Wii U", r"wii ?u"), ("Wii", r"wii"), ("GameCube", r"gamecube|ngc"), ("3DS", r"3ds"), ("NDS", r"nds"),
            ("GBA", r"gba"), ("Xbox 360", r"xbox ?360|x360"), ("Xbox", r"xbox"), ("PC", r"pc|windows|fitgirl|dodi|steamrip|gog|repack"))
EXT_CONSOLE = {"apk": "Android", "xapk": "Android", "obb": "Android", "nsp": "Switch", "xci": "Switch", "nsz": "Switch", "cso": "PSP", "nds": "NDS", "gba": "GBA",
               "3ds": "3DS", "cia": "3DS", "wbfs": "Wii", "gcm": "GameCube", "exe": "PC", "msi": "PC"}
def console_of(it):
    names = [it["name"]] + [e["name"] for e in it.get("episodes") or []]
    find = lambda text: next((c for c, p in CONSOLES if re.search(rf"(?<![a-z0-9])({p})(?![a-z0-9])", re.sub(r"[._-]+", " ", text), re.I)), "")
    by_ext = next((EXT_CONSOLE[x] for x in (n.lower().rsplit(".", 1)[-1] for n in names) if x in EXT_CONSOLE), "")
    return find(" ".join(names)) or by_ext or find(it.get("caption", "")) or find(it.get("group", ""))

# ---------- jenis series ----------
KOREA = r"south korea|south korean|korea selatan|drama korea|drakor|k-?drama"
def kind_of(it):
    """Anime, Drama Korea, atau Series lain. Pilihan sendiri di "Ubah info" menang."""
    m = it.get("meta") or {}
    d = m.get("data") or {} if m.get("status") == "matched" else {}
    if d.get("kind"): return d["kind"]
    where = " ".join([it.get("group", ""), it.get("caption", "")])          # nama grup "Anime" / "Drakor" ikut dibaca
    names = [e["name"] for e in it.get("episodes") or []] or [it["name"]]
    if re.search(r"\banime\b", where, re.I) or d.get("type") == "anime": return "Anime"
    if re.search(rf"\b({KOREA}|korea)\b", where, re.I): return "Drama Korea"
    text = f"{d.get('country', '')} {d.get('overview', '')}"
    if re.search(rf"\b({KOREA})\b", text, re.I) or re.search(r"korea", d.get("country", ""), re.I): return "Drama Korea"
    if re.search(r"\b(anime|japanese animated|animasi jepang)\b", text, re.I): return "Anime"
    if any(re.match(r"\[[^\]]+\].* - \d{1,4}", n) for n in names): return "Anime"       # pola rilis fansub
    if any(re.search(r"(?<![a-z])(drakor|kdrama)(?![a-z])", n, re.I) for n in names): return "Drama Korea"
    return "Series lain"

# ---------- siapa pemilik sebuah file ----------
def follows(cat, it):
    """Tanda judul sebuah file, untuk series/pack hasil pengelompokan otomatis yang sudah diatur sendiri."""
    if cat == "series":
        ep = series_of(it["name"], it.get("caption", ""))
        return [meta.norm(ep[0]), ep[1]] if ep else None
    sp = split_of(it["name"])
    return [meta.norm(sp[0]), 1] if sp else None
def owner_of(cat, it, mine):
    k = member(it)
    for p in mine:
        if k in p["members"]: return p["id"]
    mark = follows(cat, it) if any(p.get("follow") for p in mine) else None
    if mark:
        for p in mine:
            if p.get("follow") == mark and k not in p.get("excluded", []): return p["id"]

def split_of(name):
    """(judul dasar, nomor part) untuk file game yang dipecah, atau None."""
    for p in (r"^(.*?)[ ._\-(\[]*\bpart[ ._-]?(\d{1,3})(?!\d)", r"^(.*?)\.(?:7z|zip|rar|iso|tar)\.(\d{3})$", r"^(.*?)\.(\d{3})$", r"^(.*?)\.[rz](\d\d)$"):
        m = re.search(p, name.replace("_", " ") if "part" in p else name, re.I)
        if m and m.group(1).strip(): return m.group(1), int(m.group(2))

def auto_parts(found):
    """game.part1.rar, game.part2.rar, ... (atau .001, .z01, .r00) menjadi satu judul."""
    base = lambda n: meta.norm(n)
    sets = {}
    for it in found:
        sp = None if it.get("pack") else split_of(it["name"])
        if sp: sets.setdefault(base(sp[0]), [sp[0], []])[1].append(it)
    for it in found:                               # game.zip / game.rar pasangan dari .z01 / .r00
        m = re.search(r"^(.*)\.(zip|rar)$", it["name"], re.I)
        if m and not it.get("pack") and not split_of(it["name"]) and base(m.group(1)) in sets \
                and any(re.search(r"\.[rz]\d\d$", x["name"], re.I) for x in sets[base(m.group(1))][1]):
            sets[base(m.group(1))][1].append(it)
    owner = {x["id"]: k for k, (_, got) in sets.items() if len(got) > 1 for x in got}
    out, done = [], set()
    for it in found:
        k = owner.get(it["id"])
        if k is None: out.append(it); continue
        if k in done: continue
        done.add(k); title, got = sets[k]
        out.append({"group": got[0].get("group", ""), "caption": got[0].get("caption", ""), "id": got[0]["id"], "name": meta.clean(title)[0] or title, "season": 1, "size": sum(x["size"] for x in got),
                    "date": it["date"], "forward": it["forward"], "episodes": parts("games", got)})
    return out

# ---------- duplikat: hanya disembunyikan, file di Telegram tidak disentuh ----------
def resolution(it):
    m = re.search(r"(?<![a-z0-9])(2160p|1440p|1080p|720p|540p|480p|360p|4k)(?![a-z0-9])", f"{it['name']} {it.get('caption', '')}", re.I)
    return m.group(1).lower() if m else ""

def add_variant(kept, other):
    """Salinan dengan ukuran lain disimpan sebagai pilihan kualitas."""
    every = kept.setdefault("variants", [{"id": kept["id"], "label": resolution(kept), "size": kept["size"]}])
    for v in other.get("variants") or [{"id": other["id"], "label": resolution(other), "size": other["size"]}]:
        if all(v["size"] != x["size"] for x in every): every.append(v)
    every.sort(key=lambda v: -v["size"])

def unique(cat, found, owned):
    """Buang salinan; urutan asli (terbaru dulu) dipertahankan."""
    def marks(it):
        out = [("file", it["name"], it["size"])]
        if not it["video"]: return out             # part game sering sama besar: ukuran tidak dibandingkan
        if it["size"] > 1048576: out.append(("size", it["size"]))
        if re.search(r"\b(part|cd|disc)[ ._-]?\d", it["name"], re.I): return out
        if cat == "series":
            ep = series_of(it["name"], it.get("caption", ""))
            if ep: out.append(("ep", meta.norm(ep[0]), ep[1], ep[2]))
        else:
            title, year = meta.clean(it["name"], False)
            if year and len(meta.norm(title)) > 1 and not meta.generic(it["name"]): out.append(("film", meta.norm(title), year))
        return out
    seen, keep, hidden = {}, set(), []
    # yang dipertahankan: anggota series/pack buatan sendiri, lalu ukuran terbesar, lalu terbaru
    for it in sorted(found, key=lambda x: (member(x) not in owned, -x["size"], -x["ts"])):
        k = marks(it)
        twin = next((seen[x] for x in (k[:1] if member(it) in owned else k) if x in seen), None)
        if twin:
            hidden.append({"name": it["name"], "size": it["size"], "group": it["group"], "kept": twin["name"]})
            if it["video"] and it["size"] != twin["size"]: add_variant(twin, it)
        else:
            keep.add(it["id"]); seen.update({x: it for x in k})
    return [it for it in found if it["id"] in keep], hidden

def owned_by_packs(cat): return {k for p in packs().get(cat, []) for k in p["members"]}

def items(tg, cat, fresh=False, warn=None):
    """File mentah milik satu kategori (sudah tanpa duplikat) dan daftar salinan yang disembunyikan."""
    warn = [] if warn is None else warn
    owned = owned_by_packs("games" if cat == "games" else "series")
    if cat == "games": return unique(cat, gather(tg, ["games"], False, fresh, warn), owned)
    split = not groups("series")     # belum memilih grup series: episode S01E01 di grup Movies tetap masuk Series
    def place(it):
        if member(it) in owned: return "series"
        if it["in"] == {"series"}: return "series"
        if it["in"] == {"movies"}: return "series" if split and meta.episode(it["name"]) else "movies"
        return "series" if meta.episode(it["name"]) else "movies"   # grup dicentang di keduanya: dipilah dari nama
    every = gather(tg, ["movies", "series"], True, fresh, warn)
    # salinan dari file yang sudah dimasukkan ke series buatan sendiri ikut disembunyikan di kedua tab
    taken = {it["size"]: it["name"] for it in every if member(it) in owned and it["size"] > 1048576}
    copies = {it["id"] for it in every if member(it) not in owned and it["size"] in taken}
    mine = [it for it in every if place(it) == cat]
    kept, hidden = unique(cat, [it for it in mine if it["id"] not in copies], owned)
    hidden += [{"name": it["name"], "size": it["size"], "group": it["group"], "kept": taken[it["size"]]} for it in mine if it["id"] in copies]
    return kept, hidden

# ---------- Series & Game Pack buatan sendiri ----------
# Anggota disimpan sebagai "nama:ukuran" (bukan id pesan), jadi tetap cocok walau file di-forward ulang.
LOCK = threading.Lock()
def packs():
    try: return json.loads((tgdrive.DATA / "packs.json").read_text(encoding="utf-8"))
    except Exception: return {}
def store_packs(data):
    tmp = tgdrive.DATA / "packs.tmp"
    tmp.write_text(json.dumps(data), encoding="utf-8"); tmp.replace(tgdrive.DATA / "packs.json")
def member(it): return f"{it['name']}:{it['size']}"
def natural(s): return [int(x) if x.isdigit() else x.lower() for x in re.split(r"(\d+)", s)]

def parts(cat, found, numbers=None):
    """Urutkan isi pack dan beri nomor. Nomor yang diatur sendiri menang; yang tidak terbaca mengisi nomor kosong."""
    numbers, rows = numbers or {}, []
    for it in found:
        season, n = number_of(cat, it)
        if member(it) in numbers: season, n = 1, numbers[member(it)]
        elif numbers: season = 1
        rows.append({"id": it["id"], "key": member(it), "name": it["name"], "size": it["size"], "season": season, "n": n, "variants": it.get("variants")})
    rows.sort(key=lambda r: natural(r["name"]))
    if len(rows) > 1 and not numbers and len({r["n"] for r in rows}) == 1:     # angka yang sama di semua nama: bagian dari judul
        for r in rows: r["n"] = None
    used = {(r["season"], r["n"]) for r in rows}
    free = 1
    for r in rows:
        if r["n"] is None:
            while (r["season"], free) in used: free += 1
            r["n"] = free; used.add((r["season"], free))
    rows.sort(key=lambda r: (r["season"], r["n"], natural(r["name"])))
    return rows

def combine(cat, found, mine):
    """File yang masuk pack hilang dari daftar utama; pack muncul sebagai satu judul di posisi file terbarunya."""
    inside, out = {}, []
    for it in found:
        pid = owner_of("games" if cat == "games" else "series", it, mine)
        if pid is None: out.append(it); continue
        if pid not in inside:
            inside[pid] = []; out.append(pid)
        inside[pid].append(it)
    # pack kosong tetap dikirim (untuk Pengaturan), ditaruh di akhir
    out += [p["id"] for p in mine if p["id"] not in inside]
    by_id, rows = {p["id"]: p for p in mine}, []
    for x in out:
        if isinstance(x, dict): rows.append(x); continue
        got, p = inside.get(x, []), by_id[x]
        rows.append({"group": got[0].get("group", "") if got else "", "caption": got[0].get("caption", "") if got else "", "id": -x, "pack": True, "adopted": bool(p.get("follow")), "name": p["name"], "size": sum(i["size"] for i in got),
                     "date": got[0]["date"] if got else "", "episodes": parts(cat, got, p.get("numbers"))})
    return rows

def pool(tg, cat, fresh=False):
    """Semua file yang boleh dipilih ke dalam series/pack (series: dari grup Series maupun Movies)."""
    return gather(tg, ["games"] if cat == "games" else ["movies", "series"], cat != "games", fresh, [])

def files(tg, cat):
    """Daftar pilihan beserta series/pack pemiliknya."""
    mine = packs().get(cat, [])
    by_id, saved, out = {p["id"]: p for p in mine}, meta.db(), []
    for it in pool(tg, cat, True):
        p = by_id.get(owner_of(cat, it, mine))
        title = ((saved.get(f"{cat}:pack:{p['id']}") or {}).get("data") or {}).get("title") if p else None
        known = saved.get(f"{'movies' if cat == 'series' else cat}:{member(it)}") or {}
        label = (known.get("data") or {}).get("title") if known.get("status") == "matched" else ""
        out.append({"id": it["id"], "title": label or "", "key": member(it), "name": it["name"], "size": it["size"], "date": it["date"], "group": it["group"],
                    "pack": -p["id"] if p else None, "packTitle": (title or p["name"]) if p else ""})
    return out

def pack_post(tg, path, cat, b):
    listed = listing(tg, cat) if path == "/api/lib/pack/adopt" else []
    with LOCK:
        data = packs(); mine = data.setdefault(cat, [])
        if path == "/api/lib/pack/new":
            name = str(b.get("title", "")).strip()[:200]
            if not name: raise ValueError("Judul belum diisi")
            pid = max(int(time.time() * 1000), max((p["id"] for p in mine), default=0) + 1)
            mine.append({"id": pid, "name": name, "members": []}); store_packs(data)
            return {"id": -pid}
        if path == "/api/lib/pack/adopt":        # pengelompokan otomatis dijadikan series/pack yang bisa diatur
            it = next((i for i in listed if i["id"] == b.get("id") and i.get("episodes") and not i.get("pack")), None)
            if not it: raise LookupError("Series tidak ditemukan")
            pid = max(int(time.time() * 1000), max((p["id"] for p in mine), default=0) + 1)
            first = it["episodes"][0]["name"]
            sp = split_of(first) if cat == "games" else None
            mark = [meta.norm(sp[0]) if sp else meta.norm(it["name"]), 1 if cat == "games" else it["season"]]
            mine.append({"id": pid, "name": it["name"], "follow": mark, "members": [e["key"] for e in it["episodes"]]}); store_packs(data)
            old = meta.db().get(key(cat, it))
            if old: meta.put(f"{cat}:pack:{pid}", old)
            return {"id": -pid}
        pack = next((p for p in mine if -p["id"] == b.get("id")), None)
        if not pack: raise LookupError("Pack tidak ditemukan")
        if path == "/api/lib/pack/delete":          # file di Telegram tidak disentuh
            mine.remove(pack); store_packs(data); meta.drop(f"{cat}:pack:{pack['id']}")
        elif path == "/api/lib/pack/members":
            chosen = list(dict.fromkeys(str(k) for k in b.get("keys", [])))
            every = pool(tg, cat)
            visible = {member(i) for i in every}
            current = {member(i) for i in every if owner_of(cat, i, mine) == pack["id"]}
            # yang dilepas dicatat supaya tidak ditarik lagi secara otomatis
            pack["excluded"] = sorted((set(pack.get("excluded", [])) | current) - set(chosen))
            for p in mine: p["members"] = [k for k in p["members"] if k not in chosen]   # satu file hanya di satu pack
            # anggota yang sedang tidak terbaca (mis. grupnya sedang tidak dicentang) dipertahankan
            pack["members"] = [k for k in pack["members"] if k not in visible] + chosen
            store_packs(data)
        elif path == "/api/lib/pack/order":
            numbers = {str(k): int(v) for k, v in (b.get("numbers") or {}).items()}
            if any(v < 0 or v > 9999 for v in numbers.values()) or len(set(numbers.values())) != len(numbers): raise ValueError("Nomor harus berbeda, 0 sampai 9999")
            pack["numbers"] = numbers; store_packs(data)
        else: raise LookupError("Tidak ditemukan")

def key(cat, item):
    if item.get("pack"): return f"{cat}:pack:{-item['id']}"
    if item.get("episodes"): return f"{cat}:series:{meta.norm(item['name'])}:{item['season']}"
    return f"{cat}:{item['name']}:{item['size']}"

def group(found):
    """Episode dari serial dan season yang sama menjadi satu kartu."""
    out, series = [], {}
    for it in found:
        ep = series_of(it["name"], it.get("caption", ""))
        if not ep: out.append(it); continue
        title, season, number = ep
        g = series.get((meta.norm(title), season))
        if not g:
            g = series[meta.norm(title), season] = {"id": it["id"], "name": title, "season": season, "size": 0, "date": it["date"], "forward": it["forward"], "episodes": [],
                                                     "group": it.get("group", ""), "caption": it.get("caption", "")}
            out.append(g)
        g["size"] += it["size"]
        g["episodes"].append({"id": it["id"], "variants": it.get("variants"), "key": member(it), "n": number, "name": it["name"], "size": it["size"]})
    for g in series.values(): g["episodes"].sort(key=lambda e: (e["n"], e["id"]))
    return out

GENRES = (("Aksi", r"action|laga|aksi"), ("Petualangan", r"adventure|petualangan"), ("Animasi", r"animated|animation|animasi|anime"), ("Komedi", r"comedy|komedi"),
          ("Kriminal", r"crime|kriminal"), ("Dokumenter", r"documentary|dokumenter"), ("Drama", r"drama"), ("Keluarga", r"family|keluarga"), ("Fantasi", r"fantasy|fantasi"),
          ("Horor", r"horror|horor"), ("Misteri", r"mystery|misteri"), ("Romantis", r"romance|romantic|romantis"), ("Sci-Fi", r"sci-?fi|science fiction|fiksi ilmiah"),
          ("Thriller", r"thriller"), ("Perang", r"war|perang"), ("Musikal", r"musical|musikal"), ("Sejarah", r"historical|history|sejarah"), ("Olahraga", r"sports?|olahraga"),
          ("RPG", r"rpg|role-playing"), ("Balapan", r"racing|balap(an)?"), ("Strategi", r"strategy|strategi"), ("Simulasi", r"simulation|simulator|simulasi"),
          ("Tembak-menembak", r"shooter"), ("Puzzle", r"puzzle|teka-teki"))

def genres(cat, it):
    """Seragamkan nama genre; bila kosong, ambil dari kalimat pertama deskripsi ("... is a 2025 action comedy film")."""
    d = (it.get("meta") or {}).get("data")
    if not d: return
    find = lambda text: [name for name, p in GENRES if re.search(rf"\b({p})\b", text, re.I)]
    have = d.get("genres") or []
    if have: d["genres"] = list(dict.fromkeys(x for g in have for x in (find(str(g)) or [str(g)])))
    else:
        first = re.split(r"(?<=[a-z\d)])\. ", str(d.get("overview") or ""))[0]
        d["genres"] = find(first.replace(str(d.get("title") or "\0"), " "))[:3]

def merge_quality(found):
    """Dua file yang dikenali sebagai film yang sama, dengan resolusi berbeda, menjadi satu judul."""
    seen, out = {}, []
    for it in found:
        d = ((it.get("meta") or {}).get("data") or {}) if (it.get("meta") or {}).get("status") == "matched" else {}
        k = (meta.norm(str(d.get("title") or "")), d.get("year"))
        if it.get("episodes") or not k[0] or not k[1] or not resolution(it): out.append(it); continue
        first = seen.get(k)
        if first and resolution(first) != resolution(it) and first["size"] != it["size"]: add_variant(first, it)
        else: seen.setdefault(k, it); out.append(it)
    return out

def listing(tg, cat, fresh=False, extra=None):
    warn = []
    found, hidden = items(tg, cat, fresh, warn)
    if extra is not None: extra.update(dups=hidden, warn=warn)
    saved, now = meta.db(), meta.signature()
    found = combine(cat, found, packs().get(cat, []))
    if cat == "series":      # episode dengan judul dan season yang sama menjadi satu kartu
        loose = group([i for i in found if not i.get("pack")])
        lead = {i["id"]: i for i in loose}
        found = [i if i.get("pack") else lead[i["id"]] for i in found if i.get("pack") or i["id"] in lead]
    if cat == "games": found = auto_parts(found)
    for it in found:
        it.pop("in", None)
        m = saved.get(key(cat, it))
        d = (m or {}).get("data") or {}
        if "upload.wikimedia.org" in str(d.get("poster", "")): d["poster"] = d["poster"].replace("/600px-", "/500px-")   # link lama yang ditolak
        # belum cocok dan sejak itu cara/key pencarian berubah: cari ulang
        it["meta"] = None if m and (m["status"] == "review" or m["status"] != "matched" and "src" in m and m["src"] != now) else m
        if cat == "games": it["console"] = d.get("console") or console_of(it)
    if cat == "movies": found = merge_quality(found)
    if cat != "games":
        for it in found:
            for x in it.get("episodes") or [it]:
                if x.get("variants"):
                    for v in x["variants"]: v["label"] = v["label"] or f"{v['size'] / 1073741824:.2f} GB"
    for it in found:
        genres(cat, it)
        if cat == "series": it["kind"] = kind_of(it)
    LISTED[cat] = found
    return found

def post(tg, path, b):
    if path == "/api/lib/save": return save(tg, b)
    if path == "/api/lib/keys": return meta.save_keys(b)
    cat = b.get("c")
    if path.startswith("/api/lib/pack/"):
        if cat not in CATS: raise LookupError("Tidak ditemukan")
        try: return pack_post(tg, path, cat, b)
        finally: LISTED.clear()
    if cat not in CATS: raise LookupError("File tidak ditemukan")
    find = lambda rows: next((i for i in rows if i["id"] == b.get("id")), None)
    it = find(LISTED.get(cat, [])) or find(listing(tg, cat, "cached"))
    if not it: raise LookupError("File tidak ditemukan")
    if path == "/api/lib/match": meta.match("games" if cat == "games" else "movies", key(cat, it), it["name"], str(b.get("query", "")), it.get("caption", ""), [e["name"] for e in it.get("episodes") or []])
    elif path == "/api/lib/pick": meta.pick(key(cat, it), int(b["n"]))
    elif path == "/api/lib/manual": meta.manual(key(cat, it), b)
    else: raise LookupError("Tidak ditemukan")
    out = {"meta": meta.db().get(key(cat, it))}
    genres(cat, out)
    if cat == "series": out["kind"] = kind_of({**it, **out})
    return out

def send_file(h, tg, ref, label=""):
    gid, _, msg_id = ref.partition(":")
    if gid not in {str(g["id"]) for c in config().values() for g in c["groups"]}: raise LookupError("File tidak ditemukan")
    msg = tg._run(tg.client.get_messages(entity(tg, gid), ids=int(msg_id)))
    if not msg or not msg.file: raise LookupError("File tidak ditemukan")
    size, name = msg.file.size, msg.file.name or f"movies-{msg_id}{msg.file.ext or ''}"
    label = re.sub(r'[\\/:*?"<>|\x00-\x1f]+', " ", label).strip(" .")[:150]
    if label and name.lower().endswith(VIDEO): name = label + Path(name).suffix
    start, end, rng = 0, size - 1, h.headers.get("Range", "")
    if rng.startswith("bytes="):
        a, _, b = rng[6:].partition("-")
        start = int(a) if a else max(0, size - int(b))
        if a and b: end = min(end, int(b))
    h.send_response(206 if rng else 200)
    h.send_header("Content-Type", msg.file.mime_type or "application/octet-stream")
    h.send_header("Content-Length", str(end - start + 1))
    h.send_header("Accept-Ranges", "bytes")
    if rng: h.send_header("Content-Range", f"bytes {start}-{end}/{size}")
    h.send_header("Content-Disposition", "attachment; filename*=UTF-8''" + quote(name))
    h.end_headers()
    chunks = tg.client.iter_download(msg.media, offset=start, request_size=512 * 1024, file_size=size).__aiter__()
    left = end - start + 1
    async def pull():
        try: return bytes(await chunks.__anext__())
        except StopAsyncIteration: return b""
    while left > 0:
        data = tg._run(pull())[:left]
        if not data: break
        h.wfile.write(data); left -= len(data)

# ---------- gambar disimpan di komputer ----------
IMAGE_HOSTS = ("upload.wikimedia.org", "images.metahub.space", "static.tvmaze.com", "cdn.cloudflare.steamstatic.com", "cdn.myanimelist.net")
def image_type(raw):
    if raw[:3] == b"\xff\xd8\xff": return "image/jpeg"
    if raw[:8] == b"\x89PNG\r\n\x1a\n": return "image/png"
    if raw[:4] == b"RIFF" and raw[8:12] == b"WEBP": return "image/webp"
    if raw[:4] == b"GIF8": return "image/gif"

def send_image(h, url):
    u = urlparse(url)
    if u.scheme != "https" or u.netloc not in IMAGE_HOSTS: raise LookupError("Gambar tidak ditemukan")
    path = tgdrive.DATA / "cache" / "img" / hashlib.sha1(url.encode()).hexdigest()
    try: raw = path.read_bytes()
    except OSError:
        with urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": "TicDrive/1.0 (+https://github.com/galstd/tic)"}), timeout=20) as r:
            raw = r.read(8_000_000)
        if not image_type(raw): raise LookupError("Gambar tidak ditemukan")
        try:
            path.parent.mkdir(parents=True, exist_ok=True)
            tmp = path.with_suffix(f".{threading.get_ident()}.tmp"); tmp.write_bytes(raw); tmp.replace(path)
        except OSError: pass
    h.send_response(200); h.send_header("Content-Type", image_type(raw) or "application/octet-stream")
    h.send_header("Content-Length", str(len(raw))); h.send_header("Cache-Control", "max-age=31536000"); h.end_headers(); h.wfile.write(raw)

def handle(h, method, tg):
    """True bila permintaan ini milik Library."""
    u = urlparse(h.path)
    if u.path != "/library.js" and not u.path.startswith("/api/lib"): return False
    q = {k: v[0] for k, v in parse_qs(u.query).items()}
    sent = False
    try:
        h.guard()
        if method == "GET" and u.path == "/library.js":
            raw = PAGE.read_bytes()
            h.send_response(200); h.send_header("Content-Type", "text/javascript; charset=utf-8")
            h.send_header("Content-Length", str(len(raw))); h.end_headers(); h.wfile.write(raw)
        elif method == "GET" and u.path == "/api/lib": h.reply(200, {"config": config(), "chats": chats(tg, not q.get("fresh")), "keys": sorted(meta.keys())})
        elif method == "GET" and u.path == "/api/lib/items" and q.get("c") in CATS:
            # cached=1: tampilkan dulu daftar yang tersimpan; halaman meminta yang baru setelahnya
            need = ["games"] if q["c"] == "games" else ["movies", "series"]
            ready = q.get("cached") and all(str(g["id"]) in CACHE or disk(g["id"]).exists() for c in need for g in groups(c))
            extra = {"cached": True} if ready else {}
            rows = listing(tg, q["c"], "cached" if ready else True, extra)
            h.reply(200, {"items": rows, **extra})
        elif method == "GET" and u.path == "/api/lib/files" and q.get("c") in CATS: h.reply(200, {"files": files(tg, q["c"])})
        elif method == "GET" and u.path == "/api/lib/upcoming" and q.get("c") in CATS: h.reply(200, {"items": meta.upcoming(q["c"])})
        elif method == "GET" and u.path == "/api/lib/img": send_image(h, q.get("u", ""))
        elif method == "GET" and u.path == "/api/lib/file":
            sent = True; send_file(h, tg, q["m"], q.get("n", ""))
        elif method == "POST" and h.headers.get("X-GAL") == "1":
            out = post(tg, u.path, json.loads(h.rfile.read(min(int(h.headers.get("Content-Length", 0)), 500000))))
            h.reply(200, out or {"ok": True})
        else: h.reply(404, {"error": "Tidak ditemukan"})
    except (ConnectionError, BrokenPipeError): pass
    except Exception as e:
        msg = "Telegram menolak membuat grup (akun dibatasi). Pilih 'Tempat yang sama' atau grup yang sudah ada." if isinstance(e, errors.RPCError) and "spam" in str(e).lower() else str(e)
        if not sent: h.reply(getattr(e, "code", 400) if isinstance(getattr(e, "code", None), int) else 400, {"error": msg})
    return True
