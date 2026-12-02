"""Browser-only 20-note fixture; it never changes the published content module."""

import asyncio
import json

from browser_checks import ROOT, browser_session, launch, parse_args, scroll_to, watch_errors

SOURCE = (ROOT / "src/sources.js").read_text()
# Serve the real module with Intent's pool replaced by twenty always-eligible notes.
FIXTURE = SOURCE.replace("export function sourceCards(data) {", "function originalSourceCards(data) {", 1) + """
export function sourceCards(data) {
  return originalSourceCards(data).map(scene => scene.scene !== 'intent' ? scene : {
    ...scene,
    cards: Array.from({length:20}, (_,i) => ({
      ...scene.cards[i % scene.cards.length],
      id: `browser-fixture-${i}`, title: `Layout fixture ${i+1}`,
      revealStart:0, revealEnd:0.1, retireStart:0.98, retireEnd:1,
    })),
  });
}
"""
assert FIXTURE.count("function originalSourceCards(data) {") == 1, "sources module shape changed"

VISIBLE = """()=>[...document.querySelectorAll('.scene-intent .spotlight-card[data-active="true"]')].map(e=>({
  id:e.dataset.cardId, slot:e.dataset.floatSlot, visit:e.dataset.floatVisit,
  left:e.style.getPropertyValue('--float-left'), top:e.style.getPropertyValue('--float-top'),
  angle:e.style.getPropertyValue('--float-angle'),
}))"""


async def main():
    args = parse_args("notes")
    errors, reports = [], []
    async with browser_session() as p:
        browser = await launch(p)
        for width, height, capacity in [(1440, 900, 3), (390, 844, 2)]:
            page = watch_errors(await browser.new_page(viewport={"width": width, "height": height}, color_scheme="light"), errors)
            await page.clock.install()
            await page.route(
                "**/src/sources.js*",
                lambda route: route.fulfill(status=200, content_type="application/javascript", body=FIXTURE),
            )
            await page.goto(args.url + "/#top", wait_until="networkidle")
            await page.locator(".scene-intent .spotlight-card").first.wait_for(state="attached")
            stops = await page.evaluate("async()=>(await import('/src/progress.js')).STOPS")
            await scroll_to(page, stops[1] * .65)
            await page.clock.run_for(100)
            # Native scroll events and the virtual timer clock are different queues.
            # Wait for the requested scene state before advancing the circulation clock.
            await page.locator(f'.scene-intent[data-visible-cards="{capacity}"]').wait_for(state="attached", timeout=5000)
            previous = await page.evaluate(VISIBLE)
            seen = {item["id"] for item in previous}
            retained_checks = 0
            for step in range(22):
                await page.clock.fast_forward(3610)
                current = await page.evaluate(VISIBLE)
                if not current:
                    print(
                        "Empty-note diagnostic:",
                        await page.evaluate("""()=>({scrollY,beat:document.body.dataset.currentBeat,playback:document.body.dataset.playback,error:document.body.dataset.loadError,cards:document.querySelectorAll('.scene-intent .spotlight-card').length})"""),
                        errors,
                    )
                assert len(current) == capacity, (width, step, current)
                assert len({item["id"] for item in current}) == capacity
                old = {item["id"]: item for item in previous}
                for item in current:
                    if item["id"] in old:
                        assert item == old[item["id"]], ("retained note jumped", old[item["id"]], item)
                        retained_checks += 1
                seen.update(item["id"] for item in current)
                previous = current
            assert len(seen) == 20, (width, len(seen))
            await page.locator("#motion-control").click()
            paused = await page.evaluate(VISIBLE)
            await page.clock.fast_forward(9000)
            assert await page.evaluate(VISIBLE) == paused, "Pause must stop circulation"
            assert await page.locator("body").get_attribute("data-card-motion") == "paused"
            await page.locator("#motion-control").click()
            await page.clock.fast_forward(3610)
            assert {x["id"] for x in await page.evaluate(VISIBLE)} != {x["id"] for x in paused}, "Resume must restart circulation"
            await page.emulate_media(reduced_motion="reduce")
            await page.locator('body[data-playback="reduced"]').wait_for(state="attached")
            await page.clock.run_for(100)
            reduced = await page.evaluate(VISIBLE)
            await page.clock.fast_forward(18000)
            assert await page.evaluate(VISIBLE) == reduced, "Reduced motion must remain static"
            assert all(x["angle"] == "0deg" for x in reduced)
            reports.append({
                "viewport": [width, height],
                "capacity": capacity,
                "notes_seen": len(seen),
                "retained_position_checks": retained_checks,
                "pause_resume": True,
                "reduced_motion": True,
            })
            await page.close()
        await browser.close()
    assert not errors, errors
    result = {"fixture_only": True, "reports": reports, "errors": errors}
    (args.out / "report.json").write_text(json.dumps(result, indent=2) + "\n")
    print(json.dumps(result))


if __name__ == "__main__":
    asyncio.run(main())
