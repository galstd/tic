"""TGDrive: drive T: di Windows dengan Telegram sebagai penyimpanan.

File Explorer -> rclone + WinFsp (T:) -> WebDAV lokal (skrip ini) -> channel Telegram privat
"""
import asyncio, base64, hmac, io, json, logging, os, secrets, shutil, sqlite3, subprocess, sys, tempfile, threading, time
from collections import OrderedDict
from pathlib import Path
from urllib.parse import parse_qs

from cheroot import wsgi
from wsgidav.dav_error import DAVError, HTTP_CONFLICT, HTTP_FORBIDDEN
from wsgidav.dav_provider import DAVCollection, DAVNonCollection, DAVProvider
from wsgidav.wsgidav_app import WsgiDAVApp

DATA = Path(os.environ.get("TGDRIVE_HOME", Path.home() / ".tgdrive"))
DRIVE = os.environ.get("TGDRIVE_LETTER", "T:")
PORT = int(os.environ.get("TGDRIVE_PORT", "8765"))
PART_SIZE = int(os.environ.get("TGDRIVE_PART_MB", "1900")) * 1024 * 1024  # akun gratis: maks 2 GB
BLOCK = 512 * 1024
CACHE_GB = int(os.environ.get("TGDRIVE_CACHE_GB", "2"))  # batas cache rclone di disk
DRIVE_SIZE = int(os.environ.get("TGDRIVE_SIZE_TB", "10")) * 1024**4  # ukuran yang tampil di Explorer
TAG = "TGDRIVE-INDEX"
TRASH_DAYS = 30
IMAGES = (".jpg", ".jpeg", ".png", ".gif", ".webp", ".bmp", ".avif", ".ico")
log = logging.getLogger("tgdrive")


class Slice(io.RawIOBase):
    """Potongan sebuah file, supaya file besar bisa diunggah per bagian tanpa disalin."""
    def __init__(self, path, start, length, name):
        self.f, self.start, self.length, self.pos, self.name = open(path, "rb"), start, length, 0, name
    def readable(self): return True
    def seekable(self): return True
    def tell(self): return self.pos
    def seek(self, off, whence=0):
        self.pos = off + (0 if whence == 0 else self.pos if whence == 1 else self.length)
        return self.pos
    def read(self, n=-1):
        left = max(0, self.length - self.pos)
        n = left if n is None or n < 0 else min(n, left)
        self.f.seek(self.start + self.pos)
        data = self.f.read(n)
        self.pos += len(data)
        return data
    def close(self):
        self.f.close()
        super().close()


class Telegram:
    """Semua urusan dengan Telegram. Telethon berjalan di thread asyncio tersendiri."""
    def __init__(self):
        from telethon import TelegramClient
        cfg_path = DATA / "config.json"
        cfg = json.loads(cfg_path.read_text()) if cfg_path.exists() else {}
        if "api_id" not in cfg:
            print("Ambil api_id dan api_hash di https://my.telegram.org (menu API development tools)")
            cfg["api_id"] = int(input("api_id  : ").strip())
            cfg["api_hash"] = input("api_hash: ").strip()
        self.loop = asyncio.new_event_loop()
        asyncio.set_event_loop(self.loop)
        self.client = TelegramClient(str(DATA / "session"), cfg["api_id"], cfg["api_hash"], loop=self.loop)
        self.client.flood_sleep_threshold = 24 * 3600  # tunggu otomatis kalau dibatasi Telegram
        self.client.start()  # pertama kali: minta nomor HP, kode, dan password 2FA
        self.chat = self.loop.run_until_complete(self._channel(cfg))
        cfg_path.write_text(json.dumps(cfg))
        self.media = {}
        self.slots = asyncio.Semaphore(6)  # batas unduhan bersamaan
        threading.Thread(target=self.loop.run_forever, daemon=True).start()

    async def _channel(self, cfg):
        from telethon import utils
        from telethon.tl.functions.channels import CreateChannelRequest
        dialogs = await self.client.get_dialogs()
        for d in dialogs:  # pakai channel lama kalau ada (misalnya pindah komputer)
            if d.id == cfg.get("chat_id") or ("chat_id" not in cfg and d.is_channel and d.name == "TGDrive Storage"):
                cfg["chat_id"] = d.id
                return d.input_entity
        if "chat_id" in cfg:
            sys.exit("Channel penyimpanan tidak ditemukan. Jangan hapus/keluar dari 'TGDrive Storage'.")
        res = await self.client(CreateChannelRequest("TGDrive Storage", "Penyimpanan TGDrive", broadcast=True))
        cfg["chat_id"] = utils.get_peer_id(res.chats[0])
        return await self.client.get_input_entity(res.chats[0])

    def _run(self, coro):
        return asyncio.run_coroutine_threadsafe(coro, self.loop).result()

    def upload(self, stream, size, name, caption=""):
        from telethon.tl.types import DocumentAttributeFilename
        msg = self._run(self.client.send_file(
            self.chat, stream, file_size=size, force_document=True, caption=caption,
            attributes=[DocumentAttributeFilename(name)], part_size_kb=512))
        return msg.id

    async def _media(self, msg_id, fresh=False):
        media, at = self.media.get(msg_id, (None, 0))
        if fresh or time.time() - at > 600:  # referensi file Telegram bisa kedaluwarsa
            msg = await self.client.get_messages(self.chat, ids=msg_id)
            if not msg or not msg.media:
                raise IOError(f"Pesan {msg_id} hilang dari channel")
            media = msg.media
            self.media[msg_id] = (media, time.time())
        return media

    async def _fetch(self, media, offset):
        # "async with" wajib, kalau tidak koneksi ke server file Telegram tidak dilepas
        async with self.client.iter_download(media, offset=offset, limit=1, request_size=BLOCK) as chunks:
            async for chunk in chunks:
                return bytes(chunk)
        return b""

    async def _read(self, msg_id, offset, want):
        for n in range(4):
            try:
                async with self.slots:
                    media = await asyncio.wait_for(self._media(msg_id, n > 0), 30)
                    data = await asyncio.wait_for(self._fetch(media, offset), 45)
                if len(data) != want:  # jangan pernah terima atau simpan blok terpotong
                    raise IOError(f"blok terpotong {len(data)}/{want}")
                return data
            except Exception as e:
                log.warning("Unduh pesan %s @%s gagal (%d/4): %r", msg_id, offset, n + 1, e)
                if n == 3:
                    raise IOError("Unduhan dari Telegram gagal") from e
                await asyncio.sleep(2 ** n)

    async def _read_many(self, msg_id, wants):
        await self._media(msg_id)  # satu kali saja, bukan sekali per blok
        return await asyncio.gather(*(self._read(msg_id, i * BLOCK, n) for i, n in wants))

    def read_blocks(self, msg_id, wants):
        """Beberapa blok sekaligus (paralel). wants = [(nomor_blok, panjang), ...]"""
        return self._run(self._read_many(msg_id, wants))

    async def _thumb(self, msg_id):
        media = await self._media(msg_id)
        try:  # thumbnail bawaan Telegram (beberapa KB), bukan file aslinya
            data = await self.client.download_media(media, file=bytes, thumb=-1)
        except (AttributeError, TypeError):  # file tidak punya thumbnail
            return None
        return bytes(data) if data else None

    async def _thumb_retry(self, msg_id):
        for n in range(3):
            try:
                async with self.slots:
                    return await asyncio.wait_for(self._thumb(msg_id), 30)
            except Exception as e:
                if n == 2:
                    raise IOError("Thumbnail gagal diambil") from e
                await asyncio.sleep(1 + n)

    def thumb(self, msg_id):
        """Thumbnail disimpan di disk, jadi hanya perlu bertanya ke Telegram sekali per file."""
        folder = DATA / "thumbs"
        ok, none = folder / f"{msg_id}.img", folder / f"{msg_id}.none"
        if ok.exists():
            return ok.read_bytes()
        if none.exists():
            return None
        data = self._run(self._thumb_retry(msg_id))  # kalau error (misalnya dibatasi Telegram), tidak disimpan
        folder.mkdir(exist_ok=True)
        if data:
            ok.write_bytes(data)
        else:
            none.touch()
        return data or None

    def delete(self, ids):
        self._run(self.client.delete_messages(self.chat, ids))

    def backups(self):
        async def go():
            return [m.id async for m in self.client.iter_messages(self.chat, search=TAG)]
        return self._run(go())  # terbaru lebih dulu

    def download(self, msg_id, path):
        async def go():
            msg = await self.client.get_messages(self.chat, ids=msg_id)
            await msg.download_media(file=str(path))
        self._run(go())


class Index:
    """Daftar folder dan file (SQLite). Salinannya dicadangkan otomatis ke channel."""
    def __init__(self, store, backup_delay=30):
        self.store, self.delay, self.timer = store, backup_delay, None
        self.lock, self.backup_lock = threading.RLock(), threading.Lock()
        self.path = DATA / "index.db"
        if not self.path.exists():
            old = store.backups()
            if old:
                log.warning("Memulihkan daftar file dari Telegram...")
                store.download(old[0], self.path)
        self.db = sqlite3.connect(self.path, check_same_thread=False)
        self.db.executescript("""
            CREATE TABLE IF NOT EXISTS nodes(path TEXT PRIMARY KEY, parent TEXT, is_dir INT,
                                             size INT, mtime REAL, parts TEXT);
            CREATE INDEX IF NOT EXISTS by_parent ON nodes(parent);
            INSERT OR IGNORE INTO nodes VALUES('/', '', 1, 0, 0, '[]');
            CREATE TABLE IF NOT EXISTS trash(id INTEGER PRIMARY KEY AUTOINCREMENT, path TEXT, is_dir INT,
                                             size INT, deleted REAL, items TEXT);
            CREATE TABLE IF NOT EXISTS stars(path TEXT PRIMARY KEY);
            CREATE TABLE IF NOT EXISTS recent(path TEXT PRIMARY KEY, at REAL);
            CREATE TABLE IF NOT EXISTS activity(id INTEGER PRIMARY KEY AUTOINCREMENT, at REAL,
                                                action TEXT, path TEXT, extra TEXT);""")
        self.db.commit()

    def get(self, path):
        with self.lock:
            r = self.db.execute("SELECT is_dir,size,mtime,parts FROM nodes WHERE path=?", (path,)).fetchone()
        return None if r is None else dict(is_dir=r[0], size=r[1], mtime=r[2], parts=json.loads(r[3]))

    def children(self, path):
        with self.lock:
            rows = self.db.execute("SELECT path FROM nodes WHERE parent=?", (path,)).fetchall()
        return [p.rsplit("/", 1)[1] for (p,) in rows]

    def put(self, path, is_dir=False, size=0, parts=()):
        """Simpan/timpa satu entri; bagian lama yang tak terpakai dihapus dari Telegram."""
        with self.lock:
            old = self.get(path)
            self.db.execute("INSERT OR REPLACE INTO nodes VALUES(?,?,?,?,?,?)",
                            (path, parent_of(path), int(is_dir), size, time.time(), json.dumps(list(parts))))
            self.db.commit()
        self._gc(old["parts"] if old else [])
        self.changed()

    def remove(self, path):
        """Hapus = pindah ke Trash. Pesan di Telegram baru dihapus setelah TRASH_DAYS hari."""
        with self.lock:
            where, args = "path=? OR substr(path,1,?)=?", (path, len(path) + 1, path + "/")
            rows = self.db.execute(f"SELECT path,is_dir,size,mtime,parts FROM nodes WHERE {where} "
                                   "ORDER BY length(path)", args).fetchall()
            if not rows:
                return
            starred = {p for (p,) in self.db.execute(f"SELECT path FROM stars WHERE {where}", args)}
            root, size = rows[0], sum(r[2] for r in rows)
            if root[1] or not is_junk(path, size):
                items = [list(r) + [r[0] in starred] for r in rows]
                self.db.execute("INSERT INTO trash(path,is_dir,size,deleted,items) VALUES(?,?,?,?,?)",
                                (path, root[1], size, time.time(), json.dumps(items)))
                self._log("delete", path)
            for table in ("nodes", "stars", "recent"):
                self.db.execute(f"DELETE FROM {table} WHERE {where}", args)
            self.db.commit()
        if not root[1] and is_junk(path, size):  # file sementara/kosong tidak masuk Trash
            self._gc(json.loads(root[4]))
        self.changed()

    def move(self, src, dst):
        with self.lock:
            args = (src, len(src) + 1, src + "/")
            for table in ("nodes", "stars", "recent"):
                for (p,) in self.db.execute(f"SELECT path FROM {table} WHERE path=? OR substr(path,1,?)=?",
                                            args).fetchall():
                    new = dst + p[len(src):]
                    if table == "nodes":
                        self.db.execute("UPDATE nodes SET path=?, parent=? WHERE path=?", (new, parent_of(new), p))
                    else:
                        self.db.execute(f"UPDATE OR REPLACE {table} SET path=? WHERE path=?", (new, p))
            self._log("rename" if parent_of(src) == parent_of(dst) else "move", src, dst)
            self.db.commit()
        self.changed()

    def _log(self, action, path, extra=""):  # pemanggil memegang self.lock
        self.db.execute("INSERT INTO activity(at,action,path,extra) VALUES(?,?,?,?)",
                        (time.time(), action, path, extra))
        self.db.execute("DELETE FROM activity WHERE id <= (SELECT MAX(id) FROM activity) - 300")

    def log_event(self, action, path):
        with self.lock:
            self._log(action, path)
            self.db.commit()
        self.changed()

    def touch(self, path, action):
        """Catat file yang baru dibuka/diunduh lewat tampilan web."""
        if not self.get(path):
            return
        with self.lock:
            self.db.execute("INSERT OR REPLACE INTO recent VALUES(?,?)", (path, time.time()))
            self.db.execute("DELETE FROM recent WHERE path NOT IN (SELECT path FROM recent ORDER BY at DESC LIMIT 200)")
            if action == "download":
                self._log("download", path)
            self.db.commit()
        self.changed()

    def star(self, path, on):
        if not self.get(path):
            return
        with self.lock:
            self.db.execute("INSERT OR IGNORE INTO stars VALUES(?)" if on else "DELETE FROM stars WHERE path=?", (path,))
            self.db.commit()
        self.changed()

    def _rows(self, sql, args=()):
        """Jalankan query yang menghasilkan (path,is_dir,size,mtime,...) menjadi daftar item."""
        with self.lock:
            stars = {p for (p,) in self.db.execute("SELECT path FROM stars")}
            rows = self.db.execute(sql, args).fetchall()
        return [dict(path=r[0], name=r[0].rsplit("/", 1)[1], dir=bool(r[1]), size=r[2], mtime=r[3],
                     starred=r[0] in stars, **({"at": r[4]} if len(r) > 4 else {})) for r in rows]

    COLS = "n.path,n.is_dir,n.size,n.mtime"

    def recent(self):
        return self._rows(f"SELECT {self.COLS},r.at FROM recent r JOIN nodes n ON n.path=r.path ORDER BY r.at DESC")

    def starred(self):
        return self._rows(f"SELECT {self.COLS} FROM stars s JOIN nodes n ON n.path=s.path ORDER BY n.is_dir DESC, n.path")

    def search(self, q):
        items = self._rows(f"SELECT {self.COLS} FROM nodes n WHERE n.path!='/' ORDER BY n.is_dir DESC, n.mtime DESC")
        return [i for i in items if q.lower() in i["name"].lower()][:1000]

    def activity(self, limit=200):
        with self.lock:
            rows = self.db.execute("SELECT at,action,path,extra FROM activity ORDER BY id DESC LIMIT ?", (limit,)).fetchall()
        return [dict(at=a, action=b, path=c, extra=d) for a, b, c, d in rows]

    def home(self):
        with self.lock:
            files, = self.db.execute("SELECT COUNT(*) FROM nodes WHERE is_dir=0").fetchone()
        return dict(
            folders=self._rows(f"SELECT {self.COLS} FROM nodes n WHERE parent='/' AND is_dir=1 "
                               "ORDER BY n.path IN (SELECT path FROM stars) DESC, mtime DESC LIMIT 4"),
            files=self._rows(f"SELECT {self.COLS} FROM stars s JOIN nodes n ON n.path=s.path WHERE n.is_dir=0 ORDER BY n.mtime DESC LIMIT 4"),
            activity=self.activity(5), count=files)

    def stats(self):
        with self.lock:
            trash, = self.db.execute("SELECT COALESCE(SUM(size),0) FROM trash").fetchone()
        return dict(used=self.used() + trash, total=DRIVE_SIZE, trash=trash)

    def trash(self):
        self.purge_expired()
        with self.lock:
            rows = self.db.execute("SELECT id,path,is_dir,size,deleted FROM trash ORDER BY deleted DESC").fetchall()
        return [dict(id=i, path=p, name=p.rsplit("/", 1)[1], dir=bool(d), size=s, deleted=t,
                     days=max(0, int((t + TRASH_DAYS * 86400 - time.time()) // 86400) + 1))
                for i, p, d, s, t in rows]

    def restore(self, tid):
        with self.lock:
            row = self.db.execute("SELECT path,items FROM trash WHERE id=?", (tid,)).fetchone()
            if not row:
                return
            path, items = row[0], json.loads(row[1])
            # buat lagi folder induk yang sudah tidak ada; kalau nama terpakai, beri (1), (2), ...
            parent = ""
            for name in path.split("/")[1:-1]:
                parent += "/" + name
                n = 1
                while (node := self.get(parent)) and not node["is_dir"]:
                    parent = parent_of(parent).rstrip("/") + f"/{name} ({n})"
                    n += 1
                if not node:
                    self.db.execute("INSERT INTO nodes VALUES(?,?,1,0,?,'[]')", (parent, parent_of(parent), time.time()))
            name = path.rsplit("/", 1)[1]
            stem, dot, ext = name.rpartition(".")
            if not stem or items[0][1]:
                stem, dot, ext = name, "", ""
            new, n = f"{parent}/{name}", 1
            while self.get(new):
                new, n = f"{parent}/{stem} ({n}){dot}{ext}", n + 1
            for p, is_dir, size, mtime, parts, starred in items:
                q = new + p[len(path):]
                self.db.execute("INSERT INTO nodes VALUES(?,?,?,?,?,?)", (q, parent_of(q), is_dir, size, mtime, parts))
                if starred:
                    self.db.execute("INSERT OR IGNORE INTO stars VALUES(?)", (q,))
            self.db.execute("DELETE FROM trash WHERE id=?", (tid,))
            self._log("restore", new)
            self.db.commit()
        self.changed()

    def purge(self, where="1", args=()):
        """Hapus permanen dari Trash (dan dari Telegram)."""
        with self.lock:
            rows = self.db.execute(f"SELECT items FROM trash WHERE {where}", args).fetchall()
            if not rows:
                return
            self.db.execute(f"DELETE FROM trash WHERE {where}", args)
            self.db.commit()
        self._gc([p for (j,) in rows for item in json.loads(j) for p in json.loads(item[4])])
        self.changed()

    def purge_expired(self):
        self.purge("deleted < ?", (time.time() - TRASH_DAYS * 86400,))

    def _gc(self, parts):
        if not parts:
            return
        with self.lock:  # salinan file berbagi pesan yang sama, jadi cek dulu
            used = {p[0] for (j,) in self.db.execute("SELECT parts FROM nodes") for p in json.loads(j)}
            for (j,) in self.db.execute("SELECT items FROM trash"):  # isi Trash masih dipakai
                used.update(p[0] for item in json.loads(j) for p in json.loads(item[4]))
        dead = [p[0] for p in parts if p[0] not in used]
        if dead:
            try:
                self.store.delete(dead)
            except Exception:
                log.exception("Gagal menghapus pesan %s", dead)

    def used(self):
        with self.lock:
            return self.db.execute("SELECT COALESCE(SUM(size),0) FROM nodes").fetchone()[0]

    def changed(self):
        with self.lock:
            if self.timer:
                self.timer.cancel()
            self.timer = threading.Timer(self.delay, self.backup)
            self.timer.daemon = True
            self.timer.start()

    def backup(self):
        with self.backup_lock:
            snap = DATA / "index.backup.db"
            try:
                with self.lock:
                    dst = sqlite3.connect(snap)
                    self.db.backup(dst)
                    dst.close()
                with open(snap, "rb") as f:
                    new = self.store.upload(f, snap.stat().st_size, "index.db", TAG)
                old = [i for i in self.store.backups() if i < new][2:]  # simpan 3 cadangan
                if old:
                    self.store.delete(old)
            except Exception:
                log.exception("Cadangan daftar file gagal")

    def close(self):
        if self.timer and self.timer.is_alive():
            self.timer.cancel()
            self.backup()


def is_junk(path, size):
    name = path.rsplit("/", 1)[1].lower()
    return (size == 0 or name in ("thumbs.db", "desktop.ini", ".ds_store")
            or name.startswith(("~$", "._")) or name.endswith((".tmp", ".partial")))


def parent_of(path):
    return path.rsplit("/", 1)[0] or "/"


class Reader(io.RawIOBase):
    """Membaca file dari Telegram secara acak (seek), jadi video bisa diputar tanpa unduh penuh."""
    cache, lock = OrderedDict(), threading.Lock()  # cache 128 MB

    def __init__(self, store, parts):
        self.store, self.parts, self.pos = store, parts, 0
        self.size = sum(n for _, n in parts)
        self.nxt, self.win = -1, 1  # jendela baca-awal: membesar kalau dibaca berurutan
    def readable(self): return True
    def seekable(self): return True
    def tell(self): return self.pos
    def seek(self, off, whence=0):
        self.pos = off + (0 if whence == 0 else self.pos if whence == 1 else self.size)
        return self.pos

    def _block(self, msg_id, i, length):
        with self.lock:
            if (msg_id, i) in self.cache:
                self.cache.move_to_end((msg_id, i))
                return self.cache[msg_id, i]
        # Baca kecil (misalnya 128 KB awal sebuah foto) cukup 1 blok. Baca berurutan (video, unduhan)
        # mengambil 2, 4, 8 blok sekaligus secara paralel.
        self.win = min(8, self.win * 2) if i == self.nxt else 1
        last = (length - 1) // BLOCK
        with self.lock:
            want = [k for k in range(i, min(i + self.win, last + 1)) if (msg_id, k) not in self.cache]
        got = self.store.read_blocks(msg_id, [(k, min(BLOCK, length - k * BLOCK)) for k in want])
        self.nxt = want[-1] + 1
        with self.lock:
            for k, d in zip(want, got):
                self.cache[msg_id, k] = d
            while len(self.cache) > 256:
                self.cache.popitem(last=False)
        return got[0]

    def read(self, n=-1):
        n = self.size - self.pos if n is None or n < 0 else min(n, self.size - self.pos)
        out = bytearray()
        while n > 0:
            start = 0
            for msg_id, length in self.parts:
                if self.pos < start + length:
                    break
                start += length
            inner = self.pos - start
            chunk = self._block(msg_id, inner // BLOCK, length)[inner % BLOCK:][:n]
            if not chunk:
                raise IOError("Data dari Telegram terpotong")
            out += chunk
            self.pos += len(chunk)
            n -= len(chunk)
        return bytes(out)


class Common:
    def _init(self, index):
        self.index, self.node = index, index.get(self.path)
    def get_creation_date(self): return self.node["mtime"]
    def get_last_modified(self): return self.node["mtime"]
    def support_recursive_move(self, dest): return True
    def move_recursive(self, dest): self.index.move(self.path, dest.rstrip("/"))
    def copy_move_single(self, dest, *, is_move):
        dest = dest.rstrip("/")
        if is_move:
            return self.index.move(self.path, dest)
        n = self.node  # salin: cukup catat ulang, tanpa unggah lagi
        self.index.put(dest, n["is_dir"], n["size"], n["parts"])


class Folder(Common, DAVCollection):
    def __init__(self, path, environ, index):
        super().__init__(path, environ)
        self.path = path.rstrip("/") or "/"
        self._init(index)
    def _child(self, name): return self.path.rstrip("/") + "/" + name
    def get_used_bytes(self): return self.index.used()
    def get_available_bytes(self): return max(0, DRIVE_SIZE - self.index.used())
    def get_member_names(self): return self.index.children(self.path)
    def get_member(self, name): return self.provider.get_resource_inst(self._child(name), self.environ)
    def support_recursive_delete(self): return True
    def delete(self):
        if self.path == "/":
            raise DAVError(HTTP_FORBIDDEN)
        self.index.remove(self.path)
    def create_empty_resource(self, name):
        self.index.put(self._child(name))
        return self.get_member(name)
    def create_collection(self, name):
        if self.index.get(self._child(name)):
            raise DAVError(HTTP_CONFLICT)
        self.index.put(self._child(name), is_dir=True)
        self.index.log_event("folder", self._child(name))


class File(Common, DAVNonCollection):
    def __init__(self, path, environ, index):
        super().__init__(path, environ)
        self._init(index)
        self.tmp = None
    def get_content_length(self): return self.node["size"]
    def get_content_type(self): return "application/octet-stream"
    def get_etag(self): return f"{int(self.node['mtime'] * 1000)}-{self.node['size']}"
    def support_etag(self): return True
    def support_ranges(self): return True
    def get_content(self): return Reader(self.index.store, self.node["parts"])
    def delete(self): self.index.remove(self.path)

    def begin_write(self, *, content_type=None):
        (DATA / "tmp").mkdir(exist_ok=True)
        fd, self.tmp = tempfile.mkstemp(dir=DATA / "tmp")
        return os.fdopen(fd, "wb")

    def end_write(self, *, with_errors):
        parts = []
        try:
            if with_errors:
                return
            size = os.path.getsize(self.tmp)
            want = self.environ.get("CONTENT_LENGTH")
            if want and int(want) != size:
                raise IOError("Unggahan terputus")
            name = self.path.rsplit("/", 1)[1]
            for i, start in enumerate(range(0, size, PART_SIZE)):  # file 0 byte: tanpa bagian
                length = min(PART_SIZE, size - start)
                label = f"{name}.part{i + 1:03d}" if size > PART_SIZE else name
                log.info("Mengunggah %s (%.1f MB)", label, length / 1048576)
                with Slice(self.tmp, start, length, label) as piece:
                    parts.append([self.index.store.upload(piece, length, label, self.path[:900]), length])
            self.index.put(self.path, size=size, parts=parts)
            if not is_junk(self.path, size):
                self.index.log_event("upload", self.path)
            log.info("Selesai: %s", self.path)
        except Exception:
            log.exception("Unggah gagal: %s", self.path)
            if parts:
                self.index.store.delete([p[0] for p in parts])
            raise
        finally:
            os.remove(self.tmp)


class Provider(DAVProvider):
    def __init__(self, index):
        super().__init__()
        self.index = index

    def get_resource_inst(self, path, environ):
        path = path.rstrip("/") or "/"
        node = self.index.get(path)
        if node is None:
            return None
        return (Folder if node["is_dir"] else File)(path, environ, self.index)


class Thumbs:
    """Lapisan di depan WebDAV: GET /.thumb/<path> mengembalikan thumbnail bawaan Telegram
    (dipakai GALDRIVE Web). Selain itu semua permintaan diteruskan ke WebDAV seperti biasa."""
    def __init__(self, app, index, password):
        self.app, self.index = app, index
        self.auth = "Basic " + base64.b64encode(f"tgdrive:{password}".encode()).decode()

    def __call__(self, environ, start_response):
        raw = environ.get("PATH_INFO", "")
        if raw.startswith("/.gal/"):
            return self.api(raw[6:], environ, start_response)
        if environ.get("REQUEST_METHOD") == "GET" and raw.startswith("/.thumb/"):
            return self.serve(raw[7:], environ, start_response)
        return self.app(environ, start_response)

    def api(self, op, environ, start_response):
        status, result = "200 OK", {"ok": True}
        if not hmac.compare_digest(environ.get("HTTP_AUTHORIZATION", "").encode(), self.auth.encode()):
            status, result = "401 Unauthorized", {}
        else:
            q = {k: v[0] for k, v in parse_qs(environ.get("QUERY_STRING", "")).items()}
            idx, post = self.index, environ.get("REQUEST_METHOD") == "POST"
            try:
                if not post and op in ("home", "recent", "starred", "trash", "activity"):
                    result = {"data": getattr(idx, op)()}
                elif not post and op == "search":
                    result = {"data": idx.search(q.get("q", ""))}
                elif not post and op == "stats":
                    result = {"data": idx.stats(), "stars": [i["path"] for i in idx.starred()]}
                elif post and op == "star":
                    idx.star(q["path"], q.get("on") == "1")
                elif post and op == "touch":
                    idx.touch(q["path"], q.get("action", "open"))
                elif post and op == "restore":
                    idx.restore(int(q["id"]))
                elif post and op == "purge":
                    idx.purge("id=?", (int(q["id"]),))
                elif post and op == "empty":
                    idx.purge()
                else:
                    status, result = "404 Not Found", {}
            except Exception:
                log.exception("API %s gagal", op)
                status, result = "500 Internal Server Error", {}
        body = json.dumps(result).encode()
        start_response(status, [("Content-Type", "application/json"), ("Content-Length", str(len(body)))])
        return [body]

    def serve(self, raw, environ, start_response):
        def out(status, body=b"", ctype="text/plain", *extra):
            start_response(status, [("Content-Type", ctype), ("Content-Length", str(len(body))), *extra])
            return [body]
        if not hmac.compare_digest(environ.get("HTTP_AUTHORIZATION", ""), self.auth):
            return out("401 Unauthorized")
        try:
            path = raw.encode("latin-1").decode("utf-8")
        except UnicodeError:
            path = raw
        node = self.index.get("/" + path.strip("/"))
        if not node or node["is_dir"] or not node["parts"]:
            return out("204 No Content")
        try:
            data = self.index.store.thumb(node["parts"][0][0]) or self.shrink(path, node)
        except Exception:
            log.exception("Thumbnail gagal: %s", path)
            return out("502 Bad Gateway")
        if not data:
            return out("204 No Content")
        kind = "image/png" if data[:4] == b"\x89PNG" else "image/webp" if data[8:12] == b"WEBP" else "image/jpeg"
        return out("200 OK", data, kind)

    slots = threading.Semaphore(2)

    def shrink(self, path, node):
        """Cadangan kalau Telegram tidak punya thumbnail: unduh foto sekali, perkecil, simpan di disk."""
        if not path.lower().endswith(IMAGES) or node["size"] > 40 * 1024 * 1024:
            return None
        try:
            from PIL import Image, ImageOps
        except ImportError:
            return None
        cache = DATA / "thumbs" / f"{node['parts'][0][0]}.small"
        if cache.exists():
            return cache.read_bytes()
        with self.slots:
            raw = Reader(self.index.store, node["parts"]).read()
            try:
                with Image.open(io.BytesIO(raw)) as im:
                    im = ImageOps.exif_transpose(im).convert("RGB")
                    im.thumbnail((400, 400))
                    buf = io.BytesIO()
                    im.save(buf, "JPEG", quality=80)
            except (OSError, ValueError, Image.DecompressionBombError):
                return None
        cache.write_bytes(buf.getvalue())
        return buf.getvalue()


def make_server(index, password):
    app = WsgiDAVApp({
        "provider_mapping": {"/": Provider(index)},
        "simple_dc": {"user_mapping": {"*": {"tgdrive": {"password": password}}}},
        "http_authenticator": {"accept_basic": True, "accept_digest": False, "default_to_digest": False},
        "lock_storage": True, "verbose": 1, "logging": {"enable": False},
    })
    # hanya 127.0.0.1: tidak bisa diakses dari jaringan
    return wsgi.Server(("127.0.0.1", PORT), Thumbs(app, index, password), numthreads=16, timeout=3600)


def rclone_config(rclone):
    """Dibuat sekali saja, supaya antrean unggah rclone tetap tersambung setelah dibuka ulang."""
    pw_file, conf = DATA / "webdav.key", DATA / "rclone.conf"
    if not (pw_file.exists() and conf.exists()):
        password = secrets.token_urlsafe(24)
        obscured = subprocess.check_output([rclone, "obscure", password], text=True).strip()
        pw_file.write_text(password)
        conf.write_text(f"[tgdrive]\ntype = webdav\nurl = http://127.0.0.1:{PORT}\n"
                        f"vendor = other\nuser = tgdrive\npass = {obscured}\n")
    return pw_file.read_text(), conf


def mount_command(rclone, conf, target):
    return [rclone, "mount", "tgdrive:", target, "--config", str(conf), "--volname", "TGDrive",
            "--vfs-cache-mode", "full", "--vfs-cache-max-size", f"{CACHE_GB}G", "--vfs-cache-max-age", "10m", "--vfs-write-back", "5s",
            "--dir-cache-time", "5s", "--timeout", "24h", "--transfers", "2"]


def main():
    DATA.mkdir(parents=True, exist_ok=True)
    hidden = sys.stderr is None  # dijalankan lewat pyw: tidak ada jendela, tulis ke log.txt
    if hidden:
        sys.stdout = sys.stderr = open(DATA / "log.txt", "a", encoding="utf-8", buffering=1)
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(message)s")
    logging.getLogger("telethon").setLevel(logging.WARNING)
    logging.getLogger("wsgidav").setLevel(logging.WARNING)
    rclone = shutil.which("rclone")
    if not rclone:
        sys.exit("rclone tidak ditemukan. Jalankan install.bat lalu buka ulang jendela ini.")
    shutil.rmtree(DATA / "tmp", ignore_errors=True)
    index = Index(Telegram())

    def housekeeping():  # buang isi Trash yang sudah lewat 30 hari
        while True:
            try:
                index.purge_expired()
            except Exception:
                log.exception("Pembersihan Trash gagal")
            time.sleep(6 * 3600)
    threading.Thread(target=housekeeping, daemon=True).start()
    password, conf = rclone_config(rclone)
    server = make_server(index, password)
    server.prepare()
    threading.Thread(target=server.serve, daemon=True).start()

    quiet = dict(creationflags=subprocess.CREATE_NO_WINDOW, stdout=sys.stderr,
                 stderr=sys.stderr) if hidden and os.name == "nt" else {}
    mount = subprocess.Popen(mount_command(rclone, conf, DRIVE), **quiet)
    print(f"\nDrive {DRIVE} aktif. Biarkan jendela ini terbuka. Ctrl+C untuk berhenti.\n")
    try:
        mount.wait()
    except KeyboardInterrupt:
        pass
    finally:
        mount.terminate()
        index.close()
        server.stop()


if __name__ == "__main__":
    main()
