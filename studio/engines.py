"""Optional, local-only PeakCut engines. Run with Python 3.11 to provision."""
from pathlib import Path
import os
import re
import subprocess
import sys
import time
import uuid
import threading
import json

BASE = Path(r"E:\PeakCut")
ENGINES = {
    "kitty": ("ColinGPT9/clips-studio", "c2043707cbd9e7e2dfb55ef698be833c374be6ed", "requirements.txt"),
    "mint": ("kleZ799/clipmint", "fb422d3e769812f42d62a22d7c7e0d99f29fe8d1", "requirements-local.txt"),
    "chop": ("mehbul/chopify", "9363aa42b447f098eb1be8fa46b80a3c9d8c7285", "requirements.txt"),
    "open": ("mutonby/openshorts", "8779f2e6dd15e7ded49e63a41e964977025a3cd8", "requirements.txt"),
    "purffle": ("Chamanrajragu/purffle-shorts", "a9a82460ab2f2612f94b15cc9e3badc44b2233e8", "."),
}
LOCK = threading.Lock()


def root(key):
    return BASE / "engines" / key


def python(key):
    return root(key) / "env" / "Scripts" / "python.exe"


def ready(key):
    marker = root(key) / "version"
    return python(key).is_file() and marker.is_file() and marker.read_text().strip() == ENGINES[key][1]


def environment(key):
    home = root(key) / "home"
    # Do not pass PeakCut's account credentials or AI keys to other programs.
    env = {k: v for k, v in os.environ.items() if k.upper() in {
        "SYSTEMROOT", "WINDIR", "COMSPEC", "PATHEXT", "PATH", "NUMBER_OF_PROCESSORS",
        "PROCESSOR_ARCHITECTURE", "PROGRAMFILES", "PROGRAMFILES(X86)", "SYSTEMDRIVE",
        "TEMP", "TMP", "TMPDIR", "PIP_CACHE_DIR", "HF_HOME", "TORCH_HOME", "XDG_CACHE_HOME"}}
    for var, folder in {"HOME": home, "USERPROFILE": home, "LOCALAPPDATA": home/"local",
                        "APPDATA": home/"roaming", "TEMP": home/"tmp", "TMP": home/"tmp",
                        "TMPDIR": home/"tmp", "HF_HOME": home/"hf", "TORCH_HOME": home/"torch",
                        "XDG_CACHE_HOME": home/"cache", "PIP_CACHE_DIR": home/"pip"}.items():
        folder.mkdir(parents=True, exist_ok=True)
        env[var] = str(folder)
    env.update(PYTHONUTF8="1", PYTHONNOUSERSITE="1", GIT_TERMINAL_PROMPT="0")
    env["PATH"] = str(python(key).parent) + os.pathsep + env["PATH"]
    return env


def install(key):
    repo, sha, deps = ENGINES[key]
    src = root(key) / "src"
    env = environment(key)
    def call(*args):
        subprocess.run(args, cwd=src, env=env, check=True)
    src.mkdir(exist_ok=True)
    if not (src / ".git").exists():
        if any(src.iterdir()):
            raise RuntimeError(f"Expected an empty directory at {src}")
        call("git", "init")
    current = subprocess.run(["git", "rev-parse", "--verify", "HEAD"], cwd=src,
                             env=env, capture_output=True, text=True).stdout.strip()
    if current and current != sha:
        raise RuntimeError(f"Unexpected version in {src}. Preserving your checkout.")
    if not current:
        call("git", "fetch", "--depth=1", "https://github.com/" + repo + ".git", sha)
        call("git", "checkout", "--detach", sha)
    if ready(key):
        return
    call(sys.executable, "-m", "venv", str(root(key)/"env"))
    call(str(python(key)), "-m", "pip", "install", *(["."] if deps == "." else ["-r", deps]))
    call(str(python(key)), "-m", "pip", "check")
    (root(key)/"version").write_text(sha)


def command(key, value, search, out):
    if key not in ENGINES or not isinstance(value, str) or not isinstance(search, str):
        raise ValueError("Choose a valid engine and input.")
    if len(search) > 200 or search.startswith("-") or "\0" in search:
        raise ValueError("Use a short search phrase.")
    if key == "purffle":
        if not 1 <= len(value.strip()) <= 300 or "\0" in value:
            raise ValueError("Enter a topic of up to 300 characters.")
        return ["-m", "purffle_shorts", "make", "--topic="+value.strip(), "--no-upload"]
    match = re.fullmatch(r"(?:https://(?:(?:(?:www|m)\.)?youtube\.com/(?:watch\?v=|shorts/|live/)|youtu\.be/))?([a-zA-Z0-9_-]{11})(?:[?&][^\s]*)?", value.strip())
    if not match:
        raise ValueError("Use a YouTube video URL or 11-character video ID.")
    url = "https://www.youtube.com/watch?v=" + match[1]
    return {
        "kitty": ["main.py", "process", url, "--force"],
        "mint": ["main.py", url, "--mode", "local", "--num-clips", "5",
                 "--output-json", str(out/"result.json")],
        "chop": ["chopify.py", url, "--workdir", str(out.parent/"work"), "--out", str(out), "--max-clips", "5",
                 "--action", "all"] + (["--semantic", search] if search else []),
        "open": ["main.py", "--url", url, "--format", "vertical", "--output", str(out)],
    }[key]


def save(folder, state):
    tmp = folder / "state.tmp"
    tmp.write_text(json.dumps(state), encoding="utf8")
    tmp.replace(folder / "state.json")


def process(folder, state, args):
    key = state["engine"]
    out = folder / "output"
    src = root(key) / "src"
    try:
        out.mkdir()
        env = environment(key)
        env.update(OUTPUT_DIR=str(out), LOCAL_OUTPUT_DIR=str(out), DATA_DIR=str(root(key)/"data"))
        started = time.time()
        with (folder/"run.log").open("wb") as log:
            result = subprocess.run([str(python(key)), *args], cwd=src, env=env,
                                    stdin=subprocess.DEVNULL, stdout=log, stderr=subprocess.STDOUT)
        files = []
        for base in [out, src/"data"/"clips"] if key == "kitty" else [out]:
            for f in base.rglob("*"):
                if (f.suffix.lower() in {".mp4", ".webm", ".mov"} and f.is_file()
                        and f.resolve().is_relative_to(base.resolve()) and f.stat().st_size
                        and f.stat().st_mtime >= started-2):
                    files.append(str(f.resolve()))
        state.update(files=sorted(files), code=result.returncode,
                     status="Failed" if result.returncode else "Finished" if files else "No video found")
    except Exception as exc:
        state.update(status="Failed", error=type(exc).__name__)
    finally:
        try:
            save(folder, state)
        finally:
            LOCK.release()


def mount(app, admin, local, config):
    from fastapi import HTTPException, Request
    from fastapi.responses import FileResponse

    jobs = BASE / "runs"
    def guard(request):
        if (config.ACCOUNTS or not local(request) or os.name != "nt"
                or config.ROOT.resolve() != (BASE/"app").resolve()
                or request.url.hostname not in ("localhost", "127.0.0.1", "::1")
                or request.headers.get("x-peakcut") != "studio"):
            raise HTTPException(403, "Use the E-drive app on localhost in single-user mode.")
        admin(request)

    @app.get("/api/engines")
    def listing(request: Request):
        guard(request)
        rows = []
        for path in sorted(jobs.glob("*/state.json"), key=lambda p:p.stat().st_mtime, reverse=True)[:25]:
            row = json.loads(path.read_text(encoding="utf8"))
            row["files"] = [Path(p).name for p in row["files"]]
            rows.append(row)
        return {"ready": {k:ready(k) for k in ENGINES}, "runs":rows, "busy":LOCK.locked()}

    @app.post("/api/engines")
    def launch(request: Request, body: dict):
        guard(request)
        key = body.get("engine")
        if not isinstance(key, str) or key not in ENGINES or not ready(key):
            raise HTTPException(400, "Install this engine first.")
        folder = jobs / uuid.uuid4().hex
        try:
            args = command(key, body.get("source"), body.get("search", ""), folder/"output")
        except ValueError as exc:
            raise HTTPException(400, str(exc))
        if not LOCK.acquire(False):
            raise HTTPException(409, "Another engine is running.")
        try:
            folder.mkdir(parents=True)
            state = dict(id=folder.name, engine=key, status="Running", files=[])
            save(folder, state)
            threading.Thread(target=process, args=(folder,state,args), daemon=True).start()
        except Exception:
            LOCK.release()
            raise
        return {"id": folder.name}

    @app.get("/api/engines/{job}/{index}")
    def artifact(request: Request, job: str, index: int):
        guard(request)
        if not re.fullmatch("[a-f0-9]{32}",job):
            raise HTTPException(404)
        folder = jobs/job
        try:
            state = json.loads((folder/"state.json").read_text(encoding="utf8"))
            path = Path(state["files"][index]).resolve()
        except (FileNotFoundError, IndexError):
            raise HTTPException(404)
        if (index < 0 or path.suffix.lower() not in {".mp4", ".webm", ".mov"}
            or not path.is_file() or not (path.is_relative_to((folder/"output").resolve())
            or path.is_relative_to((root("kitty")/"src"/"data"/"clips").resolve()))):
            raise HTTPException(404)
        return FileResponse(path, filename=path.name)


if __name__ == "__main__":
    if os.name != "nt" or sys.version_info[:2] != (3,11) or Path(__file__).resolve().parents[1] != BASE/"app":
        sys.exit("Use Python 3.11 in E:\\PeakCut\\app on Windows.")
    failures = []
    for key in sys.argv[1:] or ENGINES:
        try:
            install(key)
            print(key, "installed")
        except Exception as exc:
            failures.append(key)
            print(key, exc)
    if failures:
        sys.exit("Installation failed for " + ", ".join(failures))
