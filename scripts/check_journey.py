"""Public chapter navigation, Encoding geometry, and full native autoplay."""

import asyncio
import time

from browser_checks import Checks, browser_session, launch, open_page, parse_args, pose, watch_errors

CHAPTERS = ["intent", "transport", "infrastructure", "architecture", "kernels", "encoding", "attention", "action", "collective"]
SEMANTICS = ["intent", "transport", "machine", "machine", "machine", "representation", "attention", "action", "collective"]
VIEWPORTS = [(1440, 900), (390, 844), (320, 480), (844, 390)]

CHAPTER_STATE = """()=>({chapter:document.body.dataset.currentChapter,beat:document.body.dataset.currentBeat,counter:document.querySelector('#beat-counter').textContent,active:[...document.querySelectorAll('.beat-nav [aria-current="step"]')].map(e=>e.dataset.chapter)})"""
NAV_REACHABLE = """()=>[...document.querySelectorAll('.beat-nav button')].map(e=>{const r=e.getBoundingClientRect(),hit=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);return {id:e.dataset.chapter,ok:r.x>=0&&r.right<=innerWidth+1&&r.y>=0&&r.bottom<=innerHeight+1&&e.contains(hit)}})"""
ENCODING_GEOMETRY = """()=>{
    const rect=e=>e.getBoundingClientRect();
    const near=(a,b)=>Math.abs(a-b)<1.5;
    const plate=document.querySelector('.scene-representation .embedding');
    const pieces=[...plate.querySelectorAll('.piece-frame')];
    const lanes=[...plate.querySelectorAll('.lane-base')];
    const cells=[...plate.querySelectorAll('.cell')];
    const ticks=[...plate.querySelectorAll('.position-tick')];
    const weights=[...plate.querySelectorAll('.weight-frame')];
    const failures=[];
    pieces.forEach((piece,i)=>{
        const p=rect(piece),l=rect(lanes[i]),top=rect(cells[i*5]),tick=rect(ticks[i]),x=p.x+p.width/2;
        if(!near(l.x+l.width/2,x)||!near(l.y,p.bottom))failures.push('detached input '+i);
        if(!near(top.x+top.width/2,x)||!near(l.bottom,top.y))failures.push('detached vector '+i);
        if(!near(tick.x+tick.width/2,x))failures.push('off-axis position '+i);
        const w=rect(weights[Math.floor(i/2)]);
        if(!(x>w.x&&x<w.right&&l.y<w.y&&l.bottom>w.bottom))failures.push('lane misses its W '+i);
    });
    const nav=rect(document.querySelector('.beat-nav'));
    for(const e of [...pieces,...cells,...ticks]){const r=rect(e);if(r.x<0||r.right>document.documentElement.clientWidth+1||r.y<0||r.bottom>innerHeight+1)failures.push('clipped '+e.getAttribute('class'));if(innerWidth<=900&&r.bottom>nav.y)failures.push('navigation overlap');}
    if(/NaN|Infinity/.test(plate.innerHTML))failures.push('invalid geometry');
    return {failures,vectorCount:pieces.length,attentionCount:document.querySelectorAll('.attention-token').length,features:cells.map(e=>Number(e.style.opacity))};
}"""
ON_AXIS = """()=>{const a=document.querySelector('.scene-representation .position-axis').getBoundingClientRect(),c=document.querySelector('#carrier').getBoundingClientRect();return {ok:Math.abs(c.y+c.height/2-a.y)<2&&Math.abs(c.x-a.x)<2&&Math.abs(c.right-a.right)<2,axis:[a.x,a.y,a.right],carrier:[c.x,c.y+c.height/2,c.right]}}"""
REDUCED_SETTLED = """()=>[...document.querySelectorAll('.embedding .lane-pulse')].every(e=>Number(e.style.opacity)===0)&&[...document.querySelectorAll('.embedding .cell')].every(e=>Number(e.style.opacity)>.89)"""
TRACE_CHAPTERS = """()=>{window.chapterTrace=[document.body.dataset.currentChapter];new MutationObserver(()=>{const c=document.body.dataset.currentChapter;if(c!==window.chapterTrace.at(-1))window.chapterTrace.push(c)}).observe(document.body,{attributes:true,attributeFilter:['data-current-chapter']})}"""


async def encoding_pose(page, local):
    await pose(page, 3, local)
    await page.locator('body[data-current-chapter="encoding"]').wait_for(state="attached", timeout=5000)
    await page.wait_for_timeout(100)


async def main():
    args = parse_args("journey")
    check, errors = Checks(), []
    async with browser_session() as pw:
        browser = await launch(pw)
        for width, height in VIEWPORTS:
            size = f"{width}x{height}"
            page = await open_page(browser, args.url, width, height, errors, pause=True)
            for i, chapter in enumerate(CHAPTERS):
                await page.locator(f'.beat-nav button[data-chapter="{chapter}"]').click()
                await page.locator(f'body[data-current-chapter="{chapter}"]').wait_for(state="attached", timeout=5000)
                actual = await page.evaluate(CHAPTER_STATE)
                check(
                    f"{size} chapter {chapter}",
                    actual["beat"] == SEMANTICS[i] and actual["counter"] == f"{i + 1:02d} / 09" and actual["active"] == [chapter],
                    actual,
                )
            nav = await page.evaluate(NAV_REACHABLE)
            check(f"{size} all nine controls reachable", all(item["ok"] for item in nav), nav)
            samples = {}
            for local in [0.05, 0.18, 0.3, 0.5, 0.7, 0.86, 0.98]:
                await encoding_pose(page, local)
                geometry = await page.evaluate(ENCODING_GEOMETRY)
                check(
                    f"{size} Encoding geometry {local}",
                    not geometry["failures"] and geometry["vectorCount"] == 6 and geometry["attentionCount"] == 6,
                    geometry["failures"],
                )
                samples[local] = geometry["features"]
            check(f"{size} features resolve", max(samples[0.05]) < 0.1 and min(samples[0.98]) > 0.89)
            await encoding_pose(page, 0.5)
            reverse = await page.locator(".embedding .cell").evaluate_all("(nodes)=>nodes.map(e=>Number(e.style.opacity))")
            check(f"{size} reverse feature reconstruction", reverse == samples[0.5])
            on_axis = await page.evaluate(ON_AXIS)
            check(f"{size} carrier runs along the position axis", on_axis["ok"], on_axis)
            await page.emulate_media(reduced_motion="reduce")
            await page.locator('body[data-playback="reduced"]').wait_for(state="attached")
            await page.wait_for_timeout(120)
            check(f"{size} reduced Encoding settled", await page.evaluate(REDUCED_SETTLED))
            await page.screenshot(path=str(args.out / f"encoding-{size}.png"))
            await page.close()

        # A real, untouched native autoplay traversal; no fake clock or manual seeking.
        page = await open_page(browser, args.url, 1440, 900, errors, hash="")
        await page.evaluate(TRACE_CHAPTERS)
        started = time.monotonic()
        await page.locator('body[data-playback="complete"]').wait_for(state="attached", timeout=65000)
        trace = await page.evaluate("window.chapterTrace")
        check("autoplay reaches all nine chapters without reordering", trace == CHAPTERS, {"trace": trace, "elapsed": time.monotonic() - started})
        await page.close()

        # Every stylesheet, script and module carries this build's version, so
        # a browser's earlier copies are never mixed into a new build.
        page = await open_page(browser, args.url, 1440, 900, errors, pause=True)
        await page.locator("#beat-transcript li").first.wait_for(state="attached")
        manifest = await (await page.request.get(args.url + "/build-manifest.json")).json()
        loaded = await page.evaluate("()=>performance.getEntriesByType('resource').map(e=>e.name).filter(n=>/\\/src\\/.+\\.(js|css)/.test(n))")
        expected = {name for name in manifest["files"] if name.startswith("src/")}
        suffix = f"?v={manifest['runtimeVersion']}"
        check(
            "runtime loads only this build's versioned files",
            loaded and all(url.endswith(suffix) for url in loaded) and {url.split("/", 3)[3].split("?")[0] for url in loaded} == expected,
            {"version": manifest["runtimeVersion"], "loaded": len(loaded), "expected": len(expected), "unversioned": [url for url in loaded if not url.endswith(suffix)]},
        )
        await page.close()

        nojs = watch_errors(await browser.new_page(java_script_enabled=False), errors)
        await nojs.goto(args.url + "/")
        await nojs.locator("noscript a").click()
        check(
            "no-JavaScript reading is served",
            await nojs.locator("main section[id]").count() == 7
            and await nojs.locator("#representation").is_visible()
            and await nojs.get_by_role("heading", name="Research areas").is_visible(),
        )
        source_data = await (await nojs.request.get(args.url + "/content/prototype-content.json")).json()
        for beat in source_data["mainlineBeats"]:
            check(
                f"no-JavaScript reading preserves {beat['beatKey']} narrative",
                beat["narrativeFunction"] in await nojs.locator(f"#{beat['beatKey']}").inner_text(),
            )
        await nojs.close()
        await browser.close()
    check.finish(args.out, errors, url=args.url)


if __name__ == "__main__":
    asyncio.run(main())
