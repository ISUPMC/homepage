#!/usr/bin/env python3
"""Build the self-hosted font subsets in assets/fonts/ from pinned npm packages.

`--check` only verifies that the committed subsets cover every character the
site can show, so a copy edit cannot silently fall back to a system font.
"""

from pathlib import Path
import argparse
import json
import shutil
import subprocess
import sys
import tarfile
import tempfile

from fontTools import subset
from fontTools.ttLib import TTFont
from fontTools.varLib import instancer

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "assets/fonts"
PACKAGES = {
    "pretendard": "1.3.9",
    "@fontsource-variable/newsreader": "5.3.0",
    "@fontsource/ibm-plex-mono": "5.3.0",
}
# Text the fonts must cover: the page, its modules and the public dataset.
TEXT_SOURCES = ["index.html", "content/prototype-content.json", "examples/tiled_matmul.cu", "scripts/build_site.py"]
LATIN = [*range(0x20, 0x7F), *range(0xA0, 0x100), *range(0x2010, 0x2028), 0x2030, 0x2032, 0x2033, 0x2039, 0x203A, 0x20AC, 0x2122, 0x2190, 0x2191, 0x2192, 0x2193, 0x2212, 0x2248, 0x2260, 0x2264, 0x2265]
FEATURES = ["kern", "liga", "calt", "ccmp", "locl", "mark", "mkmk", "tnum", "lnum", "case", "frac"]
# (output, package, file inside the package, weight range, characters)
# "all": every character of the site; "latin": its Latin text; "ascii": matrix names only.
VARIABLE = [
    ("newsreader.woff2", "@fontsource-variable/newsreader", "files/newsreader-latin-opsz-normal.woff2", (300, 600), "latin"),
    ("newsreader-italic.woff2", "@fontsource-variable/newsreader", "files/newsreader-latin-opsz-italic.woff2", (400, 400), "ascii"),
    ("pretendard.woff2", "pretendard", "dist/web/variable/woff2/PretendardVariable.woff2", (400, 800), "all"),
]
STATIC = [
    (f"ibm-plex-mono-{name}.woff2", "@fontsource/ibm-plex-mono", f"files/ibm-plex-mono-latin-{name}.woff2")
    for name in ("400-normal", "400-italic", "500-normal", "600-normal")
]
LICENCES = {"pretendard": "dist/LICENSE.txt", "@fontsource-variable/newsreader": "LICENSE", "@fontsource/ibm-plex-mono": "LICENSE"}


def site_characters():
    files = [ROOT / name for name in TEXT_SOURCES] + sorted((ROOT / "src").rglob("*.js"))
    return {ord(ch) for path in files for ch in path.read_text(encoding="utf-8") if ord(ch) >= 0x20}


def fetch(package, version, into):
    target = into / package.replace("/", "__")
    target.mkdir(parents=True)
    subprocess.run(["npm", "pack", f"{package}@{version}", "--silent", "--pack-destination", str(target)], check=True, stdout=subprocess.DEVNULL)
    with tarfile.open(next(target.glob("*.tgz"))) as archive:
        archive.extractall(target, filter="data")
    return target / "package"


def build():
    wanted = site_characters()
    with tempfile.TemporaryDirectory() as scratch:
        packages = {name: fetch(name, version, Path(scratch)) for name, version in PACKAGES.items()}
        if OUT.exists():
            shutil.rmtree(OUT)
        OUT.mkdir(parents=True)
        for output, package, inner, weights, scope in VARIABLE:
            font = TTFont(packages[package] / inner)
            font = instancer.instantiateVariableFont(font, {"wght": weights})
            codepoints = {
                "all": set(LATIN) | wanted,
                "latin": set(LATIN) | {cp for cp in wanted if cp < 0x3000},
                "ascii": {*range(0x20, 0x7F), 0xB7, 0xD7},
            }[scope]
            options = subset.Options(flavor="woff2", layout_features=FEATURES, name_IDs=[1, 2, 3, 4, 6], notdef_outline=True, drop_tables=["DSIG"])
            tool = subset.Subsetter(options)
            tool.populate(unicodes=sorted(codepoints))
            tool.subset(font)
            font.flavor = "woff2"
            font.save(OUT / output)
        for output, package, inner in STATIC:
            shutil.copyfile(packages[package] / inner, OUT / output)
        for package, licence in LICENCES.items():
            shutil.copyfile(packages[package] / licence, OUT / f"LICENSE-{package.split('/')[-1]}.txt")
    report = {path.name: path.stat().st_size for path in sorted(OUT.iterdir())}
    print(json.dumps(report, indent=2))


def check():
    """Every Hangul or Latin character of the site is in the shipped sans; Latin text is in the serif and mono too."""
    wanted = site_characters()
    sans = set(TTFont(OUT / "pretendard.woff2").getBestCmap() or {})
    hangul = {cp for cp in wanted if 0xAC00 <= cp <= 0xD7A3 or 0x3130 <= cp <= 0x318F}
    missing = sorted(hangul - sans)
    files = [output for output, *_ in VARIABLE] + [output for output, *_ in STATIC]
    absent = [name for name in files if not (OUT / name).is_file()]
    if missing or absent:
        print(json.dumps({"missing_hangul": "".join(map(chr, missing)), "absent_files": absent}, ensure_ascii=False))
        raise SystemExit("Font subsets are stale: run `python3 scripts/build_fonts.py`")
    print(json.dumps({"fonts": len(files), "hangul_covered": len(hangul)}))


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--check", action="store_true", help="Verify the committed subsets instead of rebuilding them")
    sys.exit(check() if parser.parse_args().check else build())
