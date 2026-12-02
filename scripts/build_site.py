#!/usr/bin/env python3
"""Build a clean, self-contained static export of the current website."""

from html import escape
from pathlib import Path
import argparse
import hashlib
import json
import re
import shutil
import subprocess

ROOT = Path(__file__).resolve().parents[1]
DIST = ROOT / "dist"


def reading_page(data, chapters, titles, areas):
    """The same records and chapter names as the visual page, without JavaScript."""
    claims = {record["claimId"]: record for record in data["claims"]}
    copies = {record["copyId"]: record for record in data["copyBlocks"]}
    sources = {record["sourceId"]: record for record in data["sources"]}

    def cite(source_id):
        source = sources[source_id]
        title = escape(titles[source_id])
        url = source["canonicalLocator"]
        link = f'<a href="{escape(url, quote=True)}" rel="noreferrer">{title}</a>' if url.startswith(("https://", "http://")) else title
        return f"<li>{link}, {escape(source['publisherOrOwner'])}</li>"

    sections = []
    for beat in data["mainlineBeats"]:
        matches = [
            (index + 1, chapter)
            for index, chapter in enumerate(chapters)
            if chapter["beat"] == beat["ordinal"] - 1
        ]
        first, last = matches[0][0], matches[-1][0]
        number = f"{first:02d}" if first == last else f"{first:02d}–{last:02d}"
        title = ", ".join(chapter["label"] for _, chapter in matches)
        claim = claims[beat["claimRecordIds"][0]]
        limit = copies[beat["explicitNonClaimCopyIds"][0]]["text"]
        cited = "".join(cite(source_id) for source_id in claim["sourceRecordIds"] if source_id != "source:scenario-v2")
        kernel = '<p><a href="examples/tiled_matmul.cu">tiled_matmul.cu</a>, the kernel shown</p>' if beat["beatKey"] == "machine" else ""
        sections.append(
            f'<section id="{escape(beat["beatKey"], quote=True)}" lang="en">'
            f"<h2>{number} {escape(title)}</h2>"
            f"<p>{escape(beat['narrativeFunction'])}</p>{kernel}"
            f"<h3>Sources</h3><p>{escape(claim['claimText'])}</p><ul>{cited}</ul>"
            f"<h3>Limits</h3><p>{escape(limit)}</p></section>"
        )
    return f"""<!doctype html>
<html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'">
<title>텍스트로 읽기 · 초정밀모델제어학회</title>
<style>body{{max-width:72ch;margin:2rem auto;padding:0 1.2rem;background:#f2f0eb;color:#121311;font:17px/1.6 system-ui,sans-serif}}a{{color:inherit}}section{{margin:3rem 0}}h1,h2,h3{{line-height:1.25}}h3{{font-size:1rem}}li{{margin:.5rem 0;overflow-wrap:anywhere}}</style></head>
<body><main><a href="./">그림으로 보기 / Back to the drawings</a><h1 lang="ko">초정밀모델제어학회</h1>
<p>질문 하나가 네트워크와 데이터센터, GPU와 커널, 모델 내부를 지나 답이 되기까지를 텍스트로 읽습니다. 각 단계의 근거 문서를 함께 적었습니다.</p>
<section lang="en"><h2>Research areas</h2><ul>{"".join(f"<li>{escape(area)}</li>" for area in areas)}</ul></section>
{"".join(sections)}
<p><a href="content/prototype-content.json">Source and claim dataset (JSON)</a> · <a href="research/vendor-notices/NVIDIA-cuda-samples-BSD-3-Clause.txt">NVIDIA CUDA notice</a></p></main></body></html>
"""


# Relative module specifiers: `import ... from "./x.js"`, `import "./x.js"`, `export ... from "../x.js"`.
RELATIVE_IMPORT = re.compile(r"""(\b(?:from|import)\s*)(["'])(\.\.?/[^"'?]+\.js)\2""")
ENTRY_POINTS = ("./src/theme.js", "./src/styles.css", "./src/main.js")


def version_runtime(out, runtime):
    """Give this build's styles and modules their own URLs.

    A browser may keep an earlier copy of a file it was never told to
    revalidate. Adding the runtime's content hash to every stylesheet, script
    and module import means a new build never runs against those copies.
    """
    digest = hashlib.sha256()
    for name in runtime:
        digest.update(name.encode() + b"\0" + (ROOT / name).read_bytes())
    version = digest.hexdigest()[:12]
    for name in runtime:
        if not name.endswith(".js"):
            continue
        path = out / name
        text = RELATIVE_IMPORT.sub(lambda m: f"{m[1]}{m[2]}{m[3]}?v={version}{m[2]}", path.read_text())
        path.write_text(text)
    page = out / "index.html"
    html = page.read_text()
    for entry in ENTRY_POINTS:
        if html.count(f'"{entry}"') != 1:
            raise SystemExit(f"Expected exactly one reference to {entry} in index.html")
        html = html.replace(f'"{entry}"', f'"{entry}?v={version}"')
    page.write_text(html)
    return version


def prepare_output(out):
    """Replace only an empty directory or a previous export, never arbitrary data."""
    if out.is_symlink():
        raise SystemExit(f"Refusing to replace a symlinked output directory: {out}")
    if out.exists():
        if any(out.iterdir()) and not (out / "build-manifest.json").is_file():
            raise SystemExit(f"Refusing to replace a directory that is not a previous build: {out}")
        shutil.rmtree(out)
    out.mkdir(parents=True)


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument(
        "--out",
        type=Path,
        default=DIST,
        help="Export directory; defaults to dist/, which the public service serves",
    )
    out = parser.parse_args().out.resolve()
    runtime = [
        str(path.relative_to(ROOT))
        for path in sorted((ROOT / "src").rglob("*"))
        if path.suffix in {".js", ".css"}
    ]
    fonts = [str(path.relative_to(ROOT)) for path in sorted((ROOT / "assets/fonts").iterdir())]
    inputs = [
        "index.html",
        "examples/tiled_matmul.cu",
        "SCENARIO.md",
        "content/prototype-content.json",
        "research/technical-evidence.md",
        "research/vendor-notices/NVIDIA-cuda-samples-BSD-3-Clause.txt",
        *runtime,
        *fonts,
    ]
    for name in inputs:
        path = ROOT / name
        if not path.is_file() or not path.resolve().is_relative_to(ROOT):
            raise SystemExit(f"Missing or out-of-root export input: {name}")
    shared = json.loads(
        subprocess.check_output(
            [
                "node",
                "--input-type=module",
                "-e",
                "import {readFileSync} from 'node:fs'; import {CHAPTERS} from './src/chapters.js'; import {sourceTitle} from './src/sources.js'; import {RESEARCH_AREAS} from './src/research-areas.js'; "
                "const {sources} = JSON.parse(readFileSync('content/prototype-content.json', 'utf8')); "
                "console.log(JSON.stringify({chapters: CHAPTERS, areas: RESEARCH_AREAS, titles: Object.fromEntries(sources.map((s) => [s.sourceId, sourceTitle(s)]))}));",
            ],
            cwd=ROOT,
            text=True,
        )
    )
    data = json.loads((ROOT / "content/prototype-content.json").read_text())
    readable = reading_page(data, shared["chapters"], shared["titles"], shared["areas"])
    prepare_output(out)
    for name in inputs:
        destination = out / name
        destination.parent.mkdir(parents=True, exist_ok=True)
        shutil.copy2(ROOT / name, destination)
    (out / "reading.html").write_text(readable)
    version = version_runtime(out, runtime)
    files = sorted(path for path in out.rglob("*") if path.is_file())
    manifest = {
        "treatment": "grayscale-native-scroll",
        "runtimeVersion": version,
        "files": {str(path.relative_to(out)): path.stat().st_size for path in files},
        "sha256": {
            str(path.relative_to(out)): hashlib.sha256(path.read_bytes()).hexdigest()
            for path in files
        },
    }
    (out / "build-manifest.json").write_text(json.dumps(manifest, indent=2) + "\n")
    print(
        json.dumps(
            {
                "output": str(out),
                "files": len(files),
                "bytes": sum(manifest["files"].values()),
                "external_runtime_dependencies": False,
            }
        )
    )


if __name__ == "__main__":
    main()
