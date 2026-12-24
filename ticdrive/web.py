"""GALDRIVE Web: tampilan web lokal untuk TGDrive.

Biasanya dijalankan lewat MULAI.bat (bersama TGDrive). Bisa juga web.bat kalau start.bat sudah jalan.
Skrip ini hanya berbicara dengan server WebDAV TGDrive di 127.0.0.1, tanpa library tambahan.
"""
import base64, http.client, json, mimetypes, os, socket, sys, threading, time, webbrowser
import xml.etree.ElementTree as ET
from email.utils import parsedate_to_datetime
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import parse_qs, quote, unquote, urlparse

DATA = Path(os.environ.get("TGDRIVE_HOME", Path.home() / ".tgdrive"))
DAV_PORT = int(os.environ.get("TGDRIVE_PORT", "8765"))
WEB_PORT = int(os.environ.get("GALDRIVE_WEB_PORT", "8766"))
HERE = Path(__file__).resolve().parent
UI = DATA / "ui"  # nama, header, dan foto profil pilihanmu (aman saat folder GALDRIVE ditimpa)
TYPES = {".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".png": "image/png", ".gif": "image/gif",
         ".webp": "image/webp", ".svg": "image/svg+xml", ".avif": "image/avif", ".mp4": "video/mp4",
         ".webm": "video/webm", ".pdf": "application/pdf"}

PROPFIND = ('<?xml version="1.0"?><propfind xmlns="DAV:"><prop><resourcetype/><getcontentlength/>'
            '<getlastmodified/><quota-used-bytes/><quota-available-bytes/></prop></propfind>')


class Fail(Exception):
    def __init__(self, msg, code=400):
        super().__init__(msg)
        self.code = code


def safe(p):
    parts = [s for s in (p or "/").split("/") if s]
    if any(s in (".", "..") for s in parts):
        raise Fail("Path tidak valid")
    return "/" + "/".join(parts)


def auth():
    try:
        pw = (DATA / "webdav.key").read_text().strip()
    except OSError:
        raise Fail("TGDrive belum pernah dijalankan. Jalankan start.bat dulu.", 503)
    return "Basic " + base64.b64encode(f"tgdrive:{pw}".encode()).decode()


def dav(method, path, headers=None, body=None):
    h = {"Authorization": auth(), **(headers or {})}
    conn = http.client.HTTPConnection("127.0.0.1", DAV_PORT, timeout=3600)
    try:
        conn.request(method, quote(path), body=body, headers=h)
        return conn, conn.getresponse()
    except OSError:
        conn.close()
        raise Fail("TGDrive belum berjalan. Jalankan start.bat lalu muat ulang halaman ini.", 503)


def check(resp, ok=(200, 201, 204, 207)):
    if resp.status in ok:
        return
    msg = {404: "Tidak ditemukan", 405: "Sudah ada", 409: "Folder tujuan tidak ada atau konflik",
           403: "Tidak diizinkan", 412: "Tujuan sudah ada", 401: "Ditolak oleh TGDrive (password tidak cocok)"}
    raise Fail(msg.get(resp.status, f"TGDrive membalas {resp.status}"), 502 if resp.status >= 500 else 400)


def local(tag):
    return tag.rsplit("}", 1)[-1]


def listing(path):
    conn, r = dav("PROPFIND", path, {"Depth": "1", "Content-Type": "application/xml"}, PROPFIND)
    try:
        check(r)
        root = ET.fromstring(r.read())
    finally:
        conn.close()
    items, used, avail = [], None, None
    for resp in root:
        if local(resp.tag) != "response":
            continue
        href, info = "", {"dir": False, "size": 0, "mtime": 0}
        for el in resp.iter():
            t, name = (el.text or "").strip(), local(el.tag)
            if name == "href":
                href = t
            elif name == "collection":
                info["dir"] = True
            elif name == "getcontentlength" and t:
                info["size"] = int(t)
            elif name == "getlastmodified" and t:
                try:
                    info["mtime"] = parsedate_to_datetime(t).timestamp()
                except (TypeError, ValueError):
                    pass
            elif name == "quota-used-bytes" and t:
                used = int(t)
            elif name == "quota-available-bytes" and t:
                avail = int(t)
        p = "/" + unquote(urlparse(href).path).strip("/")
        if p == path:
            continue
        items.append({"name": p.rsplit("/", 1)[1], **info})
    return {"path": path, "items": items, "used": used, "avail": avail}


class Limited:
    """Membaca tepat n byte dari badan permintaan (untuk unggahan streaming)."""
    def __init__(self, rfile, n):
        self.rfile, self.left = rfile, n

    def read(self, size=-1):
        size = self.left if size is None or size < 0 else min(size, self.left)
        data = self.rfile.read(size) if size else b""
        self.left -= len(data)
        return data


class Handler(BaseHTTPRequestHandler):
    server_version = "GALDRIVE"

    def log_message(self, *a):
        pass

    def reply(self, code, obj):
        raw = json.dumps(obj).encode()
        self.send_response(code)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(raw)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(raw)

    started = False  # header sudah terkirim: jangan menyisipkan pesan error ke isi file

    def guard(self):
        if self.headers.get("Host", "") not in (f"127.0.0.1:{WEB_PORT}", f"localhost:{WEB_PORT}"):
            raise Fail("Host tidak diizinkan", 403)

    def route(self, method):
        try:
            self.guard()
            u = urlparse(self.path)
            q = {k: v[0] for k, v in parse_qs(u.query).items()}
            if method == "GET" and u.path in ("/", "/index.html"):
                return self.page()
            if method == "GET" and u.path in ("/banner.jpg", "/avatar.jpg", "/tic-drive.png", "/marin.webp"):
                return self.picture(u.path[1:])
            if not u.path.startswith("/api/"):
                raise Fail("Tidak ditemukan", 404)
            if method == "POST" and self.headers.get("X-GAL") != "1":
                raise Fail("Permintaan ditolak", 403)
            name = (method, u.path)
            if u.path in ("/api/ui", "/api/ui/image"):
                return self.settings(method, u.path, q)
            if u.path.startswith("/api/gal/"):
                return self.gal(method, u.path[len("/api/gal/"):], u.query)
            if name == ("GET", "/api/list"):
                return self.reply(200, listing(safe(q.get("path"))))
            if name == ("GET", "/api/file"):
                return self.file(safe(q.get("path")), bool(q.get("inline")))
            if name == ("GET", "/api/thumb"):
                return self.thumb(safe(q.get("path")))
            if name == ("POST", "/api/upload"):
                return self.upload(safe(q.get("path")))
            if name == ("POST", "/api/mkdir"):
                conn, r = dav("MKCOL", safe(q.get("path")))
                conn.close(), check(r)
                return self.reply(200, {"ok": True})
            if name == ("POST", "/api/delete"):
                p = safe(q.get("path"))
                if p == "/":
                    raise Fail("Root tidak boleh dihapus", 403)
                conn, r = dav("DELETE", p)
                conn.close(), check(r)
                return self.reply(200, {"ok": True})
            if name == ("POST", "/api/move"):
                src, dst = safe(q.get("from")), safe(q.get("to"))
                if "/" in (src, dst) or dst == src or dst.startswith(src + "/"):
                    raise Fail("Pemindahan tidak valid")
                conn, r = dav("MOVE", src, {"Destination": f"http://127.0.0.1:{DAV_PORT}{quote(dst)}",
                                            "Overwrite": "F"})
                conn.close(), check(r)
                return self.reply(200, {"ok": True})
            raise Fail("Tidak ditemukan", 404)
        except ConnectionError:  # browser membatalkan (termasuk WinError 10053)
            self.close_connection = True
        except Exception as e:  # jangan sampai server mati karena satu permintaan
            if self.started:
                self.close_connection = True
            elif isinstance(e, Fail):
                self.reply(e.code, {"error": str(e)})
            else:
                self.reply(500, {"error": f"Kesalahan internal: {e}"})

    do_GET = lambda self: self.route("GET")
    do_POST = lambda self: self.route("POST")

    def page(self):
        raw = (HERE / "index.html").read_bytes()
        self.send_response(200)
        self.send_header("Content-Type", "text/html; charset=utf-8")
        self.send_header("Content-Length", str(len(raw)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(raw)

    def gal(self, method, op, query):
        if not op.isalpha():
            raise Fail("Tidak ditemukan", 404)
        conn = http.client.HTTPConnection("127.0.0.1", DAV_PORT, timeout=600)
        try:
            conn.request(method, f"/.gal/{op}?{query}", headers={"Authorization": auth(), "Content-Length": "0"})
            r = conn.getresponse()
            raw, status = r.read(), r.status
        except (OSError, http.client.HTTPException):
            raise Fail("TGDrive belum berjalan. Jalankan MULAI.bat lalu muat ulang.", 503)
        finally:
            conn.close()
        if status != 200:
            raise Fail("TGDrive masih versi lama atau bermasalah. Jalankan stop.bat lalu MULAI.bat.", 502)
        self.reply(200, json.loads(raw))

    def picture(self, name):
        for folder in (UI, HERE):
            try:
                data = (folder / name).read_bytes()
                break
            except OSError:
                pass
        else:
            raise Fail("Tidak ditemukan", 404)
        self.send_response(200)
        self.send_header("Content-Type", {"png": "image/png", "webp": "image/webp"}.get(name.rsplit(".", 1)[1], "image/jpeg"))
        self.send_header("Content-Length", str(len(data)))
        self.send_header("Cache-Control", "no-cache")
        self.end_headers()
        self.wfile.write(data)

    def settings(self, method, path, q):
        UI.mkdir(parents=True, exist_ok=True)
        conf = UI / "settings.json"
        try:
            names = json.loads(conf.read_text(encoding="utf-8"))
        except (OSError, ValueError):
            names = {}
        if method == "POST" and path == "/api/ui":
            names.update({k: q[k].strip()[:40] for k in ("user", "drive") if q.get(k, "").strip()})
            conf.write_text(json.dumps(names), encoding="utf-8")
        elif method == "POST":
            if q.get("kind") not in ("banner", "avatar"):
                raise Fail("Jenis gambar tidak dikenal")
            target = UI / f"{q['kind']}.jpg"
            n = int(self.headers.get("Content-Length") or 0)
            if n > 8 * 1024 * 1024:
                raise Fail("Gambar terlalu besar")
            data = self.rfile.read(n)
            if not data:
                target.unlink(missing_ok=True)
            elif len(data) == n and data.startswith(b"\xff\xd8"):
                target.write_bytes(data)
            else:
                raise Fail("Gambar tidak valid")
        for kind in ("banner", "avatar"):
            found = next((f for f in (UI / f"{kind}.jpg", HERE / f"{kind}.jpg") if f.exists()), None)
            names[kind] = found.stat().st_mtime_ns if found else 0
        self.reply(200, names)

    def file(self, path, inline):
        h = {"Range": self.headers["Range"]} if "Range" in self.headers else {}
        conn, r = dav("GET", path, h)
        try:
            check(r, (200, 206))
            total = r.getheader("Content-Length")
            total = None if total is None else int(total)
            crange, etag = r.getheader("Content-Range"), r.getheader("ETag")
            start = int(crange.split()[1].split("-")[0]) if r.status == 206 and crange else 0
            self.started = True
            self.send_response(r.status)
            ext = os.path.splitext(path)[1].lower()
            self.send_header("Content-Type", TYPES.get(ext) or mimetypes.guess_type(path)[0]
                             or "application/octet-stream")
            if total is not None:
                self.send_header("Content-Length", str(total))
            if crange:
                self.send_header("Content-Range", crange)
            self.send_header("Accept-Ranges", "bytes")
            self.send_header("Cache-Control", "no-store")
            self.send_header("Content-Disposition",
                             f"{'inline' if inline else 'attachment'}; filename*=UTF-8''{quote(path.rsplit('/', 1)[1])}")
            self.end_headers()
            sent, tries = 0, 0
            while total is None or sent < total:
                try:
                    chunk = r.read(262144) if r else b""
                except (OSError, http.client.HTTPException):
                    chunk = b""
                if chunk:
                    self.wfile.write(chunk)
                    sent, tries = sent + len(chunk), 0
                    continue
                if total is None:
                    break
                tries += 1  # aliran putus di tengah: lanjutkan dari byte terakhir
                if tries > 3:
                    self.close_connection = True
                    break
                conn.close()
                time.sleep(tries)
                r = None
                try:
                    conn, again = dav("GET", path, {"Range": f"bytes={start + sent}-{start + total - 1}"})
                    if again.status == 206 and again.getheader("ETag") == etag:
                        r = again
                except Fail:
                    pass
        finally:
            conn.close()

    def thumb(self, path):
        """Thumbnail bawaan Telegram lewat TGDrive. 204 = file ini tidak punya thumbnail."""
        conn, r = dav("GET", "/.thumb" + path)
        try:
            data = r.read()
            if r.status == 200 and data:
                self.send_response(200)
                self.send_header("Content-Type", r.getheader("Content-Type") or "image/jpeg")
                self.send_header("Content-Length", str(len(data)))
                self.send_header("Cache-Control", "private, max-age=86400")
                self.end_headers()
                self.wfile.write(data)
            elif r.status in (204, 404):  # 404 = TGDrive lama yang belum punya fitur ini
                self.send_response(204)
                self.send_header("Content-Length", "0")
                self.send_header("Cache-Control", "no-store")
                self.end_headers()
            else:
                raise Fail(f"Thumbnail gagal ({r.status})", 502)
        finally:
            conn.close()

    def upload(self, path):
        if path == "/":
            raise Fail("Nama file tidak valid")
        n = int(self.headers.get("Content-Length") or 0)
        conn, r = dav("PUT", path, {"Content-Length": str(n)}, Limited(self.rfile, n) if n else None)
        try:
            check(r)
            r.read()
        finally:
            conn.close()
        self.reply(200, {"ok": True})


def open_when_ready(url):
    """Buka browser setelah TGDrive siap (login Telegram pertama kali bisa lama)."""
    for _ in range(900):
        try:
            socket.create_connection(("127.0.0.1", DAV_PORT), 1).close()
            break
        except OSError:
            time.sleep(1)
    webbrowser.open(url)


def main():
    url = f"http://127.0.0.1:{WEB_PORT}"
    try:
        srv = ThreadingHTTPServer(("127.0.0.1", WEB_PORT), Handler)
    except OSError:
        print(f"GALDRIVE Web sudah berjalan di {url}")
        webbrowser.open(url)
        return
    srv.daemon_threads = True
    print(f"GALDRIVE Web aktif di {url}\nTutup jendela ini untuk menghentikan. Ctrl+C untuk berhenti.")
    if "--no-browser" not in sys.argv:
        threading.Thread(target=open_when_ready, args=(url,), daemon=True).start()
    try:
        srv.serve_forever()
    except KeyboardInterrupt:
        pass


if __name__ == "__main__":
    main()
