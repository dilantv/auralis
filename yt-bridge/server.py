#!/usr/bin/env python3
"""Auralis local bridge — YouTube audio -> phone + offline library.

Small HTTP server bound to 127.0.0.1:8790, run on the phone (Termux).
The Auralis PWA (https://dilantv.github.io/auralis/) calls it to:
  - start a yt-dlp audio extraction (MP3),
  - follow progress,
  - fetch the resulting audio file and import it into the app library,
  - and a copy is saved in the phone's Download/Auralis folder.

Endpoints:
  GET    /health           -> {ok, ytdlp, saveDir, active}
  POST   /download         -> {url} => {id, videoId}
  GET    /progress?id=...  -> {status, percent, title, error, meta}
  GET    /file?id=...      -> audio bytes + X-Auralis-Meta header
  DELETE /job?id=...       -> cleanup temp files

Only the Origins allowed below can call it (GitHub Pages app + localhost).
"""
import json
import os
import re
import shutil
import subprocess
import tempfile
import threading
import time
import urllib.error
import urllib.request
import uuid
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import quote, urlparse, parse_qs

HOST = os.environ.get("AURALIS_BRIDGE_HOST", "127.0.0.1")
PORT = int(os.environ.get("AURALIS_BRIDGE_PORT", "8790"))
MAX_WORKERS = int(os.environ.get("AURALIS_BRIDGE_MAX_JOBS", "2"))
MAX_QUEUED = int(os.environ.get("AURALIS_BRIDGE_MAX_QUEUE", "30"))
JOB_SEM = threading.Semaphore(MAX_WORKERS)
JOB_TTL = 30 * 60  # seconds a finished job is kept if the app never fetched it

ALLOWED_ORIGINS = {"https://dilantv.github.io"}
LOCAL_ORIGIN_RE = re.compile(r"^https?://(localhost|127\.0\.0\.1)(:\d+)?$")
VIDEO_ID_RE = re.compile(r"^[A-Za-z0-9_-]{11}$")
AUDIO_EXTS = (".mp3", ".m4a", ".opus", ".ogg", ".webm", ".wav", ".flac")
MIME = {
    "mp3": "audio/mpeg", "m4a": "audio/mp4", "mp4": "audio/mp4",
    "opus": "audio/ogg", "ogg": "audio/ogg", "webm": "audio/webm",
    "wav": "audio/wav", "flac": "audio/flac",
}

JOBS = {}
JOBS_LOCK = threading.Lock()
SEARCH_CACHE = {}
SEARCH_CACHE_TTL = 300
SEARCH_LOCK = threading.Lock()
STREAM_CACHE = {}
STREAM_TTL = 3600
STREAM_LOCK = threading.Lock()


def find_binary(name, extra_paths=()):
    found = shutil.which(name)
    if found:
        return found
    for p in extra_paths:
        if os.path.isfile(p) and os.access(p, os.X_OK):
            return p
    return None


YTDLP = find_binary("yt-dlp", (
    "/data/data/com.termux/files/usr/bin/yt-dlp",
    os.path.expanduser("~/.local/bin/yt-dlp"),
))
FFMPEG = find_binary("ffmpeg", ("/data/data/com.termux/files/usr/bin/ffmpeg",))
NODE = find_binary("node", ("/data/data/com.termux/files/usr/bin/node",))
DENO = find_binary("deno", ("/data/data/com.termux/files/usr/bin/deno",))

# YouTube blocks many formats (HTTP 403) unless its JS signature challenges are
# solved. yt-dlp needs a JS runtime (node or deno) plus the EJS solver script.
# The solver is fetched once from GitHub and cached by yt-dlp.
EJS_ARGS = []
if NODE:
    EJS_ARGS = ["--js-runtimes", "node", "--remote-components", "ejs:github"]
elif DENO:
    EJS_ARGS = ["--js-runtimes", "deno", "--remote-components", "ejs:github"]


def read_ytdlp_version():
    if not YTDLP:
        return ""
    try:
        return subprocess.check_output(
            [YTDLP, "--version"], text=True, timeout=10, stderr=subprocess.DEVNULL
        ).strip()
    except (OSError, subprocess.SubprocessError):
        return ""


YTDLP_VERSION = read_ytdlp_version()


def get_save_dir():
    """Phone storage folder visible in other apps (Music/Auralis)."""
    home = Path.home()
    candidates = [
        home / "storage" / "downloads" / "Auralis",
        Path("/storage/emulated/0/Download/Auralis"),
        home / "Download" / "Auralis",
        home / "storage" / "music" / "Auralis",
        home / "auralis-downloads",
    ]
    for c in candidates:
        try:
            c.mkdir(parents=True, exist_ok=True)
            probe = c / ".write-test"
            probe.write_text("ok", encoding="utf-8")
            probe.unlink()
            return c
        except OSError:
            continue
    fallback = home / "auralis-downloads"
    fallback.mkdir(parents=True, exist_ok=True)
    return fallback


def save_dir_label(path):
    text = str(path)
    if "/Download/" in text or "/downloads/" in text:
        return "Download/Auralis"
    if "/Music/" in text or "/music/" in text:
        return "Music/Auralis"
    return f"Termux/{path.name}"


def extract_video_id(url):
    """Accept a YouTube URL (watch/shorts/live/embed/youtu.be) or a raw 11-char id."""
    raw = (url or "").strip()
    if VIDEO_ID_RE.match(raw):
        return raw
    try:
        u = urlparse(raw)
    except ValueError:
        return None
    host = (u.hostname or "").lower()
    if host not in ("youtube.com", "www.youtube.com", "m.youtube.com",
                    "music.youtube.com", "youtu.be", "www.youtu.be"):
        return None
    if host.endswith("youtu.be"):
        vid = u.path.strip("/").split("/")[0]
        return vid if VIDEO_ID_RE.match(vid) else None
    qs = parse_qs(u.query)
    if "v" in qs and VIDEO_ID_RE.match(qs["v"][0]):
        return qs["v"][0]
    m = re.match(r"^/(?:shorts|live|embed|v)/([A-Za-z0-9_-]{11})(?:/|$)", u.path)
    if m:
        return m.group(1)
    return None


def search_youtube(query, limit=12):
    """Search YouTube via yt-dlp flat playlist (no API key needed)."""
    if not YTDLP:
        raise RuntimeError("yt-dlp introuvable dans Termux")
    key = (query.lower(), limit)
    now = time.time()
    with SEARCH_LOCK:
        hit = SEARCH_CACHE.get(key)
        if hit and now - hit[0] < SEARCH_CACHE_TTL:
            return hit[1]
    cmd = [
        YTDLP, "--flat-playlist", "--dump-single-json", "--no-warnings", "--no-color",
        f"ytsearch{limit}:{query}",
    ]
    try:
        out = subprocess.check_output(cmd, text=True, timeout=30, stderr=subprocess.DEVNULL)
    except subprocess.TimeoutExpired:
        raise RuntimeError("recherche YouTube trop lente")
    except subprocess.CalledProcessError:
        raise RuntimeError("recherche YouTube impossible")
    try:
        data = json.loads(out)
    except ValueError:
        raise RuntimeError("réponse yt-dlp invalide")
    items = []
    for e in (data.get("entries") or []):
        vid = e.get("id")
        if not vid or not VIDEO_ID_RE.match(str(vid)):
            continue
        items.append({
            "videoId": vid,
            "title": e.get("title") or "Vidéo YouTube",
            "artist": e.get("uploader") or e.get("channel") or "YouTube",
            "duration": e.get("duration") or 0,
            "thumb": f"https://i.ytimg.com/vi/{vid}/mqdefault.jpg",
            "url": f"https://www.youtube.com/watch?v={vid}",
        })
    with SEARCH_LOCK:
        SEARCH_CACHE[key] = (now, items)
        if len(SEARCH_CACHE) > 40:
            for k in sorted(SEARCH_CACHE, key=lambda k: SEARCH_CACHE[k][0])[:15]:
                SEARCH_CACHE.pop(k, None)
    return items


def resolve_audio_url(video_id):
    """Return a direct googlevideo audio URL (cached ~1 h) for a video id."""
    if not YTDLP:
        raise RuntimeError("yt-dlp introuvable dans Termux")
    now = time.time()
    with STREAM_LOCK:
        hit = STREAM_CACHE.get(video_id)
        if hit and hit[1] > now:
            return hit[0]
    url = f"https://www.youtube.com/watch?v={video_id}"
    cmd = [
        YTDLP, "-f", "bestaudio[ext=m4a]/bestaudio/best", "-g",
        "--no-playlist", "--no-warnings", "--no-color", *EJS_ARGS, url,
    ]
    try:
        out = subprocess.check_output(cmd, text=True, timeout=30, stderr=subprocess.DEVNULL)
    except subprocess.TimeoutExpired:
        raise RuntimeError("résolution du flux trop lente")
    except subprocess.CalledProcessError:
        raise RuntimeError("flux audio indisponible")
    urls = [line.strip() for line in out.splitlines() if line.strip().startswith("http")]
    if not urls:
        raise RuntimeError("flux audio introuvable")
    direct = urls[-1]
    with STREAM_LOCK:
        STREAM_CACHE[video_id] = (direct, now + STREAM_TTL)
        if len(STREAM_CACHE) > 60:
            for k in list(STREAM_CACHE)[:20]:
                STREAM_CACHE.pop(k, None)
    return direct


def safe_name(text, fallback="audio"):
    cleaned = re.sub(r'[\\/:*?"<>|\x00-\x1f]+', "_", str(text or "")).strip(" .")
    cleaned = re.sub(r"\s+", " ", cleaned)
    return (cleaned[:120] or fallback)


def unique_dest(folder, filename):
    stem, ext = os.path.splitext(filename)
    dest = folder / filename
    n = 2
    while dest.exists():
        dest = folder / f"{stem} ({n}){ext}"
        n += 1
    return dest


def cleanup_job(job):
    tmp = job.get("tmpdir")
    if tmp:
        shutil.rmtree(tmp, ignore_errors=True)
    job["tmpdir"] = None
    job["file"] = None


def run_job(job, video_id):
    tmp = tempfile.mkdtemp(prefix="auralis-dl-")
    job["tmpdir"] = tmp
    url = f"https://www.youtube.com/watch?v={video_id}"
    cmd = [
        YTDLP, "--no-playlist", "--newline", "--no-warnings", "--no-color",
        "-x", "--audio-format", "mp3", "--audio-quality", "0",
        "--embed-metadata", "--write-info-json", *EJS_ARGS,
        "-o", os.path.join(tmp, "%(id)s.%(ext)s"), url,
    ]
    acquired = False
    try:
        JOB_SEM.acquire()
        acquired = True
        if job.get("cancelled"):
            raise RuntimeError("annulé")
        job["status"] = "running"
        job["updatedAt"] = time.time()
        proc = subprocess.Popen(
            cmd, stdout=subprocess.PIPE, stderr=subprocess.STDOUT,
            stdin=subprocess.DEVNULL, text=True, errors="replace", bufsize=1,
        )
        job["proc"] = proc
        tail = []
        for line in proc.stdout:
            stripped = line.strip()
            if stripped:
                tail.append(stripped)
                if len(tail) > 8:
                    tail.pop(0)
            m = re.search(r"\[download\]\s+(\d+(?:\.\d+)?)%", line)
            if m:
                job["percent"] = min(99.0, float(m.group(1)))
                job["updatedAt"] = time.time()
        rc = proc.wait()
        if rc != 0:
            err = next((l for l in reversed(tail) if "ERROR" in l), tail[-1] if tail else "")
            err = re.sub(r"^ERROR:\s*", "", err)[:300]
            if "403" in err:
                err += " — format bloqué par YouTube (réessayez ou mettez yt-dlp à jour)"
            raise RuntimeError(err or f"yt-dlp a échoué (code {rc})")

        files = [Path(tmp) / n for n in os.listdir(tmp)]
        audio = next((f for f in files if f.suffix.lower() == ".mp3" and f.is_file()), None)
        if audio is None:
            audio = next((f for f in files if f.suffix.lower() in AUDIO_EXTS and f.is_file()), None)
        if audio is None:
            raise RuntimeError("aucun fichier audio produit")

        info = {}
        info_file = next((f for f in files if f.name.endswith(".info.json")), None)
        if info_file:
            try:
                info = json.loads(info_file.read_text(encoding="utf-8"))
            except (OSError, ValueError):
                info = {}

        title = info.get("title") or audio.stem
        artist = info.get("artist") or info.get("creator") or info.get("uploader") or info.get("channel") or "YouTube"
        duration = info.get("duration") or 0
        ext = audio.suffix.lstrip(".").lower()
        file_name = f"{safe_name(artist, 'YouTube')} - {safe_name(title)}.{ext}"

        save_dir = get_save_dir()
        dest = unique_dest(save_dir, file_name)
        try:
            shutil.copy2(audio, dest)
            saved_to = str(dest)
        except OSError as exc:
            saved_to = ""
            job["saveError"] = str(exc)

        job["file"] = str(audio)
        job["title"] = title
        job["meta"] = {
            "title": title,
            "artist": artist,
            "duration": duration,
            "ext": ext,
            "size": audio.stat().st_size,
            "fileName": file_name,
            "savedTo": saved_to,
            "videoId": video_id,
            "url": url,
        }
        job["percent"] = 100.0
        job["status"] = "done"
    except Exception as exc:  # noqa: BLE001 — report to the app
        job["status"] = "error"
        job["error"] = str(exc)
    finally:
        if acquired:
            JOB_SEM.release()
        job["updatedAt"] = time.time()
        job["proc"] = None


def reap_old_jobs():
    now = time.time()
    with JOBS_LOCK:
        stale = [jid for jid, j in JOBS.items()
                 if j.get("status") in ("done", "error") and now - j.get("updatedAt", now) > JOB_TTL]
        for jid in stale:
            job = JOBS.pop(jid)
            cleanup_job(job)


class Handler(BaseHTTPRequestHandler):
    server_version = "AuralisBridge/1.0"
    protocol_version = "HTTP/1.1"

    # ----------------------------------------------------------- helpers
    def origin_allowed(self):
        origin = self.headers.get("Origin", "")
        return bool(origin in ALLOWED_ORIGINS or LOCAL_ORIGIN_RE.match(origin))

    def send_cors(self):
        origin = self.headers.get("Origin")
        if origin and self.origin_allowed():
            self.send_header("Access-Control-Allow-Origin", origin)
            self.send_header("Vary", "Origin")
            self.send_header("Access-Control-Allow-Methods", "GET, POST, DELETE, OPTIONS")
            self.send_header("Access-Control-Allow-Headers", "Content-Type, Range")
            self.send_header("Access-Control-Expose-Headers", "Content-Length, Content-Range, Accept-Ranges")
            self.send_header("Access-Control-Allow-Private-Network", "true")
            self.send_header("Access-Control-Max-Age", "600")

    def send_json(self, code, payload):
        body = json.dumps(payload, ensure_ascii=False).encode("utf-8")
        self.send_response(code)
        self.send_cors()
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(body)

    def read_json(self):
        try:
            length = int(self.headers.get("Content-Length", "0"))
        except ValueError:
            length = 0
        if length <= 0 or length > 4096:
            return None
        try:
            return json.loads(self.rfile.read(length).decode("utf-8"))
        except (ValueError, UnicodeDecodeError):
            return None

    def proxy_stream(self, video_id):
        """Proxy the googlevideo audio stream with CORS + Range for <audio> playback."""
        last_error = ""
        for attempt in (1, 2):
            try:
                direct = resolve_audio_url(video_id)
            except RuntimeError as exc:
                last_error = str(exc)
                continue
            req = urllib.request.Request(direct)
            req.add_header("User-Agent", "Mozilla/5.0 (Android 15; Mobile) AuralisBridge")
            rng = self.headers.get("Range")
            if rng:
                req.add_header("Range", rng)
            try:
                upstream = urllib.request.urlopen(req, timeout=30)
            except urllib.error.HTTPError as exc:
                last_error = f"amont HTTP {exc.code}"
                with STREAM_LOCK:
                    STREAM_CACHE.pop(video_id, None)
                if exc.code in (403, 410, 416) and attempt == 1:
                    continue
                return self.send_json(502, {"error": last_error})
            except (urllib.error.URLError, TimeoutError, OSError) as exc:
                last_error = f"amont injoignable ({exc})"
                return self.send_json(502, {"error": last_error})

            status = getattr(upstream, "status", 200)
            headers = upstream.headers
            length = headers.get("Content-Length")
            self.send_response(status)
            self.send_cors()
            self.send_header("Content-Type", headers.get("Content-Type", "audio/mp4"))
            self.send_header("Accept-Ranges", "bytes")
            self.send_header("Cache-Control", "no-store")
            if length:
                self.send_header("Content-Length", length)
            else:
                self.send_header("Connection", "close")
            if headers.get("Content-Range"):
                self.send_header("Content-Range", headers.get("Content-Range"))
            self.end_headers()
            try:
                while True:
                    chunk = upstream.read(64 * 1024)
                    if not chunk:
                        break
                    self.wfile.write(chunk)
            except (BrokenPipeError, ConnectionResetError):
                pass
            finally:
                upstream.close()
            return None
        return self.send_json(502, {"error": last_error or "flux indisponible"})

    def job_for(self, jid):
        with JOBS_LOCK:
            return JOBS.get(jid)

    def log_message(self, fmt, *args):
        # Keep Termux output quiet; only log errors.
        pass

    # ------------------------------------------------------------ verbs
    def do_OPTIONS(self):
        self.send_response(204)
        self.send_cors()
        self.send_header("Content-Length", "0")
        self.end_headers()

    def do_GET(self):
        self.reap_if_needed()
        u = urlparse(self.path)
        qs = parse_qs(u.query)

        if u.path == "/health":
            with JOBS_LOCK:
                active = sum(1 for j in JOBS.values() if j.get("status") in ("queued", "running"))
            return self.send_json(200, {
                "ok": bool(YTDLP and FFMPEG),
                "ytdlp": YTDLP_VERSION,
                "saveDir": str(get_save_dir()),
                "saveDirLabel": save_dir_label(get_save_dir()),
                "active": active,
                "error": None if (YTDLP and FFMPEG) else "yt-dlp ou ffmpeg introuvable",
            })

        if u.path == "/search":
            query = (qs.get("q") or [""])[0].strip()[:120]
            if not query:
                return self.send_json(400, {"error": "requête vide"})
            try:
                limit = int((qs.get("n") or ["12"])[0])
            except ValueError:
                limit = 12
            limit = max(1, min(20, limit))
            try:
                items = search_youtube(query, limit)
            except RuntimeError as exc:
                return self.send_json(502, {"error": str(exc)})
            return self.send_json(200, {"query": query, "items": items})

        if u.path == "/progress":
            job = self.job_for((qs.get("id") or [""])[0])
            if not job:
                return self.send_json(404, {"status": "error", "error": "tâche inconnue"})
            out = {
                "status": job.get("status", "queued"),
                "percent": round(float(job.get("percent", 0)), 1),
                "title": job.get("title", ""),
                "error": job.get("error", ""),
            }
            if job.get("status") == "done":
                out["meta"] = job.get("meta")
            return self.send_json(200, out)

        if u.path == "/stream":
            vid = (qs.get("v") or [""])[0]
            if not VIDEO_ID_RE.match(vid):
                return self.send_json(400, {"error": "identifiant vidéo invalide"})
            return self.proxy_stream(vid)

        if u.path == "/file":
            job = self.job_for((qs.get("id") or [""])[0])
            if not job or job.get("status") != "done" or not job.get("file"):
                return self.send_json(404, {"error": "fichier indisponible"})
            path = Path(job["file"])
            if not path.is_file():
                return self.send_json(404, {"error": "fichier introuvable"})
            meta = job.get("meta") or {}
            ext = meta.get("ext", "mp3")
            size = path.stat().st_size
            self.send_response(200)
            self.send_cors()
            self.send_header("Content-Type", MIME.get(ext, "application/octet-stream"))
            self.send_header("Content-Length", str(size))
            self.send_header("Cache-Control", "no-store")
            self.send_header("X-Auralis-Meta", quote(json.dumps(meta, ensure_ascii=False), safe=""))
            self.send_header("Content-Disposition",
                             "attachment; filename*=UTF-8''" + quote(meta.get("fileName", path.name)))
            self.end_headers()
            try:
                with open(path, "rb") as fh:
                    shutil.copyfileobj(fh, self.wfile, length=64 * 1024)
            except (BrokenPipeError, ConnectionResetError):
                pass
            return None

        return self.send_json(404, {"error": "route inconnue"})

    def do_POST(self):
        self.reap_if_needed()
        u = urlparse(self.path)
        if u.path != "/download":
            return self.send_json(404, {"error": "route inconnue"})

        data = self.read_json()
        if not isinstance(data, dict):
            return self.send_json(400, {"error": "corps JSON invalide"})
        video_id = extract_video_id(data.get("url") or "")
        if not video_id:
            return self.send_json(400, {"error": "lien YouTube invalide"})
        if not YTDLP or not FFMPEG:
            return self.send_json(503, {"error": "yt-dlp ou ffmpeg introuvable dans Termux"})

        with JOBS_LOCK:
            pending = sum(1 for j in JOBS.values() if j.get("status") in ("queued", "running"))
            if pending >= MAX_QUEUED:
                return self.send_json(429, {"error": "file de téléchargement pleine"})
            jid = uuid.uuid4().hex[:12]
            job = {
                "id": jid, "videoId": video_id, "status": "queued", "percent": 0.0,
                "createdAt": time.time(), "updatedAt": time.time(),
            }
            JOBS[jid] = job

        threading.Thread(target=run_job, args=(job, video_id), daemon=True).start()
        return self.send_json(200, {"id": jid, "videoId": video_id})

    def do_DELETE(self):
        u = urlparse(self.path)
        qs = parse_qs(u.query)
        if u.path != "/job":
            return self.send_json(404, {"error": "route inconnue"})
        jid = (qs.get("id") or [""])[0]
        with JOBS_LOCK:
            job = JOBS.pop(jid, None)
        if job:
            job["cancelled"] = True
            proc = job.get("proc")
            if proc and proc.poll() is None:
                try:
                    proc.terminate()
                except OSError:
                    pass
            cleanup_job(job)
        return self.send_json(200, {"ok": True})

    def reap_if_needed(self):
        try:
            reap_old_jobs()
        except Exception:  # noqa: BLE001
            pass


def main():
    if not YTDLP:
        print("⚠ yt-dlp introuvable. Installez-le : pkg install yt-dlp", flush=True)
    if not FFMPEG:
        print("⚠ ffmpeg introuvable. Installez-le : pkg install ffmpeg", flush=True)
    save_dir = get_save_dir()
    server = ThreadingHTTPServer((HOST, PORT), Handler)
    print(f"Auralis bridge : http://{HOST}:{PORT}", flush=True)
    print(f"Enregistrement vers : {save_dir}", flush=True)
    print("Laissez ce terminal ouvert, puis ouvrez Auralis → En ligne.", flush=True)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nArrêt du pont Auralis.", flush=True)


if __name__ == "__main__":
    main()
