"""Verify this checkout against its own temporary static server, not a live site."""

import argparse
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import hashlib
import json
import subprocess
import sys
import tempfile
import threading
import urllib.request

ROOT = Path(__file__).resolve().parents[1]


class QuietHandler(SimpleHTTPRequestHandler):
    def log_message(self, format, *args):
        pass


def run(*command):
    print("+", " ".join(command), flush=True)
    subprocess.run(command, cwd=ROOT, check=True)


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument(
        "--out",
        help="Verification output directory; defaults to a task-owned temporary folder",
    )
    args = parser.parse_args()
    if args.out:
        out = Path(args.out).resolve()
        out.mkdir(parents=True, exist_ok=True)
    else:
        parent = Path.home() / "tmp/tasks/web-validation"
        parent.mkdir(parents=True, exist_ok=True)
        out = Path(tempfile.mkdtemp(prefix="verify-", dir=parent))
    run("npm", "run", "test")
    # Build into the task folder: dist/ is served publicly and must not change.
    site = out / "site"
    run(sys.executable, "scripts/build_site.py", "--out", str(site))
    manifest = (site / "build-manifest.json").read_bytes()
    server = ThreadingHTTPServer(
        ("127.0.0.1", 0), partial(QuietHandler, directory=str(site))
    )
    thread = threading.Thread(target=server.serve_forever, daemon=True)
    thread.start()
    base = f"http://127.0.0.1:{server.server_port}"
    try:
        with urllib.request.urlopen(
            base + "/build-manifest.json", timeout=10
        ) as response:
            if response.read() != manifest:
                raise RuntimeError("Verification server does not serve this checkout")
        for script, name in [
            ("check_layout.py", "layout"),
            ("check_note_motion.py", "notes"),
            ("check_staging.py", "staging"),
            ("check_tiled_scenes.py", "tiled-scenes"),
            ("check_journey.py", "journey"),
        ]:
            run(
                sys.executable,
                f"scripts/{script}",
                "--url",
                base,
                "--out",
                str(out / name),
            )
    finally:
        server.shutdown()
        server.server_close()
        thread.join(timeout=5)
    result = {
        "passed": True,
        "build_manifest_sha256": hashlib.sha256(manifest).hexdigest(),
        "reports": str(out),
    }
    (out / "verification.json").write_text(json.dumps(result, indent=2) + "\n")
    print(json.dumps(result))


if __name__ == "__main__":
    main()
