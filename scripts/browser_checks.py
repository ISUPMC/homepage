"""Shared harness for the rendered-site checks; each check keeps its own assertions."""

import argparse
import json
from pathlib import Path

from playwright.async_api import async_playwright

ROOT = Path(__file__).resolve().parents[1]
DEFAULT_URL = "http://127.0.0.1:4174"  # `npm run preview`; never the public service

# Scroll natively to a timeline progress through the site's own inverse map.
SCROLL_TO_PROGRESS = """async (progress) => {
  const m = await import('/src/progress.js');
  const j = document.querySelector('#journey');
  scrollTo(0, m.scrollTopForProgress(progress, j.offsetTop, j.offsetHeight, document.querySelector('#stage').offsetHeight));
}"""
TIMELINE = """async () => {
  const m = await import('/src/progress.js');
  return { stops: m.STOPS, transitionMs: m.SCENE_TRANSITION_MS, durationMs: m.PLAYBACK_DURATION_MS };
}"""


def parse_args(name, description=None):
    parser = argparse.ArgumentParser(description=description)
    parser.add_argument("--url", default=DEFAULT_URL, help="Site root to check")
    parser.add_argument(
        "--out",
        type=Path,
        default=Path.home() / "tmp/tasks/web-validation" / name,
        help="Report and screenshot directory",
    )
    args = parser.parse_args()
    args.url = args.url.rstrip("/")
    args.out.mkdir(parents=True, exist_ok=True)
    return args


def browser_session():
    return async_playwright()


async def launch(playwright):
    return await playwright.chromium.launch(headless=True, args=["--no-sandbox"])


def watch_errors(page, errors):
    page.on("pageerror", lambda error: errors.append(str(error)))
    return page


async def open_page(browser, url, width, height, errors, *, color_scheme="light", hash="#top", pause=False):
    page = watch_errors(
        await browser.new_page(viewport={"width": width, "height": height}, color_scheme=color_scheme),
        errors,
    )
    await page.goto(url + "/" + hash, wait_until="networkidle")
    if pause:
        await page.locator("#motion-control").click()
    return page


async def scroll_to(page, progress, settle_ms=0):
    await page.evaluate(SCROLL_TO_PROGRESS, progress)
    if settle_ms:
        await page.wait_for_timeout(settle_ms)


async def pose(page, beat, local, settle_ms=0):
    """Scroll to a local position inside one of the seven semantic beats."""
    stops = (await page.evaluate(TIMELINE))["stops"]
    await scroll_to(page, stops[beat] + (stops[beat + 1] - stops[beat]) * local, settle_ms)


def write_report(out, report):
    path = out / "report.json"
    path.write_text(json.dumps(report, indent=2) + "\n")
    return path


class Checks:
    """Named pass/fail results that fail the run together at the end."""

    def __init__(self):
        self.results = []

    def __call__(self, name, passed, detail=None):
        self.results.append({"name": name, "pass": bool(passed), "detail": detail})

    @property
    def failed(self):
        return [result for result in self.results if not result["pass"]]

    def finish(self, out, errors, **extra):
        path = write_report(out, {"checks": self.results, "errors": errors, **extra})
        print(json.dumps({"checks": len(self.results), "failed": self.failed, "errors": errors, "report": str(path)}))
        if self.failed or errors:
            raise SystemExit(1)
