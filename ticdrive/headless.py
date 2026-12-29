"""TicDrive tanpa jendela dan tanpa drive T:. Dikendalikan Tic lewat stdin/stdout (JSON per baris)."""
import asyncio, json, logging, os, subprocess, sys, threading, time
from http.server import ThreadingHTTPServer

OUT, sys.stdout = sys.stdout, sys.stderr
def emit(**m): OUT.write(json.dumps(m) + "\n"); OUT.flush()
def recv():
    line = sys.stdin.readline()
    if not line: os._exit(0)          # Tic ditutup
    return json.loads(line)

cfg = recv()
try:
    import telethon, wsgidav, cheroot, PIL
except ImportError:
    emit(ev="info", msg="Memasang komponen Python (sekali saja)...")
    subprocess.run([sys.executable, "-m", "pip", "install", "-q", "telethon", "wsgidav", "cheroot", "pillow"],
                   stdout=sys.stderr, check=True, creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0))
import tgdrive, web
from telethon import TelegramClient, errors, utils
from telethon.tl.functions.channels import CreateChannelRequest
from telethon.sessions import StringSession

class Telegram(tgdrive.Telegram):
    def __init__(self):
        self.loop = asyncio.new_event_loop(); asyncio.set_event_loop(self.loop)
        run = self.loop.run_until_complete
        self.client = TelegramClient(StringSession(cfg.get("session") or ""), int(cfg["api_id"]), cfg["api_hash"], loop=self.loop)
        self.client.flood_sleep_threshold = 24 * 3600
        run(self.client.connect())
        if not run(self.client.is_user_authorized()): self.login(run)
        emit(ev="session", s=self.client.session.save())
        store = tgdrive.DATA / "config.json"
        chat = json.loads(store.read_text()) if store.exists() else {}
        self.chat = self.storage(run, chat)
        store.write_text(json.dumps(chat))
        self.media, self.slots = {}, asyncio.Semaphore(6)
        threading.Thread(target=self.loop.run_forever, daemon=True).start()

    def storage(self, run, chat):
        """Tentukan tempat simpan: pilihan lama, channel yang sudah ada, atau buat sesuai pilihan."""
        me = lambda: run(self.client.get_input_entity("me"))
        if chat.get("saved"): return me()
        if "chat_id" in chat: return run(self._channel(chat))
        choice, error = cfg.get("storage"), ""
        if choice != "saved":
            for d in run(self.client.get_dialogs()):
                if (d.is_channel or d.is_group) and d.name == "TGDrive Storage":
                    chat["chat_id"] = d.id
                    return d.input_entity
        while True:
            choice = choice or self.ask("storage", error)
            try:
                if choice == "saved":
                    chat["saved"] = True
                    return me()
                if choice == "channel": return run(self._channel(chat))
                if choice == "group":
                    res = run(self.client(CreateChannelRequest("TGDrive Storage", "Penyimpanan TGDrive", megagroup=True)))
                    chat["chat_id"] = utils.get_peer_id(res.chats[0])
                    return run(self.client.get_input_entity(res.chats[0]))
            except errors.RPCError as e:
                error = "Telegram menolak membuat channel/grup: akun dibatasi. Pilih Pesan Tersimpan." if "spam" in str(e).lower() else str(e)
            choice = None

    def ask(self, what, error=""):
        emit(ev="need", what=what, error=error)
        return recv()["value"].strip()

    def login(self, run):
        error, phone = "", cfg.get("phone")
        while True:
            phone = phone or self.ask("phone", error)
            try:
                run(self.client.send_code_request(phone)); break
            except Exception as e:
                error, phone = str(e), None
        error = ""
        while True:
            try:
                run(self.client.sign_in(phone, self.ask("code", error))); return
            except errors.SessionPasswordNeededError: break
            except Exception as e: error = str(e)
        error = ""
        while True:
            try:
                run(self.client.sign_in(password=self.ask("password", error))); return
            except Exception as e: error = str(e)

def main():
    tgdrive.DATA.mkdir(parents=True, exist_ok=True)
    logging.basicConfig(level=logging.WARNING)
    tg = Telegram()
    index = tgdrive.Index(tg)
    index.purge_expired()
    dav = tgdrive.make_server(index, cfg["key"]); dav.prepare()
    threading.Thread(target=dav.serve, daemon=True).start()

    import base64, library
    web.auth = lambda: "Basic " + base64.b64encode(f"tgdrive:{cfg['key']}".encode()).decode()
    state, lock = {"busy": 0, "last": time.time()}, threading.Lock()
    route, guard = web.Handler.route, web.Handler.guard
    def tracked(self, method):
        with lock: state["busy"] += 1
        try:
            if not library.handle(self, method, tg): route(self, method)
        finally:
            with lock: state["busy"] -= 1; state["last"] = time.time()
    def guarded(self):     # hanya tampilan milik Tic yang boleh mengakses
        guard(self)
        if f"tic={cfg['key']}" not in self.headers.get("Cookie", ""): raise web.Fail("Ditolak", 403)
    web.Handler.route, web.Handler.guard = tracked, guarded
    srv = ThreadingHTTPServer(("127.0.0.1", web.WEB_PORT), web.Handler); srv.daemon_threads = True
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    emit(ev="ready")

    while True:
        line = sys.stdin.readline()
        if not line: break
        timer = index.timer
        emit(ev="status", busy=state["busy"] + bool(timer and timer.is_alive()), idle=time.time() - state["last"])
    watchdog = threading.Timer(20, os._exit, (0,)); watchdog.daemon = True; watchdog.start()
    index.close()      # simpan cadangan daftar file sebelum berhenti
    os._exit(0)

try:
    main()
except BaseException as e:
    logging.exception("TicDrive gagal")
    emit(ev="error", msg=str(e)); os._exit(1)
