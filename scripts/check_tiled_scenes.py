"""Rendered tiled-GEMM contracts: source identity, every line, phase order, ports."""

import asyncio
import json

from browser_checks import ROOT, browser_session, launch, parse_args, pose, watch_errors

TOTAL_STEPS = """async()=>{const m=await import('/src/scenes/machine/execution.js');let ls=[...document.querySelectorAll('[data-op]')],counts=[0,0,0,0,0];ls.forEach(e=>counts[+e.dataset.stages]++);return {steps:m.executionLineState(0,counts,m.COMPLETION_HOLDS,false,ls.map(e=>+e.dataset.durationWeight)).totalSteps,run:m.RUN};}"""
EXECUTION = """()=>{let line=document.querySelector('[data-op].is-active'),phase=document.querySelector('.execution-flow li.is-active'),box=document.querySelector('.execution-code').getBoundingClientRect(),r=line?.getBoundingClientRect();return {line:line?+line.dataset.op:null,phase:phase?+phase.dataset.stage:null,visible:!r||(r.top>=box.top-1&&r.bottom<=box.bottom+1)}}"""
NEXT_FRAMES = "()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))"
RTL = """()=>({blocks:document.querySelectorAll('[data-rtl-block]').length,cells:document.querySelectorAll('[data-mac-cell]').length,invalid:[...document.querySelectorAll('#logic-diagram path')].some(p=>/NaN|Infinity/.test(p.getAttribute('d'))),ready:document.querySelector('.logic-decision-wire').style.strokeDashoffset})"""


async def main():
    args = parse_args("tiled-scenes")
    meta = json.loads((ROOT / "examples/tiled_matmul.json").read_text())
    expected = [r["text"] for r in meta["lines"]]
    samples, errors = [], []
    async with browser_session() as p:
        browser = await launch(p)
        for width, height in [(1440, 900), (390, 844), (320, 480)]:
            page = watch_errors(await browser.new_page(viewport={"width": width, "height": height}), errors)
            await page.goto(args.url + "/#top", wait_until="networkidle")
            assert await page.locator("[data-op]").all_text_contents() == expected
            assert (await page.request.get(args.url + "/examples/tiled_matmul.cu")).status == 200
            # Sample the middle of every authored timeline step, not just five pretty poses.
            timeline = await page.evaluate(TOTAL_STEPS)
            count, (start, end) = timeline["steps"], timeline["run"]
            seen, phases = set(), set()
            for step in range(count):
                await pose(page, 2, start + (end - start) * (step + .5) / count)
                # Two frames after the scroll, the scene has rendered this position.
                await page.evaluate(NEXT_FRAMES)
                state = await page.evaluate(EXECUTION)
                if state["line"] is not None:
                    seen.add(state["line"])
                if state["phase"] is not None:
                    phases.add(state["phase"])
                assert state["visible"], (width, step, state)
            assert seen == set(range(len(expected))), (width, seen)
            assert phases == set(range(5)), (width, phases)
            # Native reverse into the RTL body must recover a generated diagram with valid nets.
            await pose(page, 2, .72, 160)
            rtl = await page.evaluate(RTL)
            assert rtl["blocks"] == 8 and rtl["cells"] == 16 and not rtl["invalid"] and float(rtl["ready"]) == 0, rtl
            await page.screenshot(path=str(args.out / f"{width}-rtl.png"))
            await page.emulate_media(reduced_motion="reduce")
            await page.wait_for_timeout(120)
            await pose(page, 2, .9)
            await page.evaluate("()=>{document.querySelector('.execution-code').scrollTop=120}")
            await page.wait_for_timeout(150)
            reduced = await page.locator(".execution-code").evaluate("(e)=>({scroll:e.scrollTop,overflow:getComputedStyle(e).overflowY})")
            assert reduced["overflow"] == "auto" and reduced["scroll"] > 0, reduced
            await page.screenshot(path=str(args.out / f"{width}-reduced-source.png"))
            samples.append({
                "width": width,
                "source_lines_reached": len(seen),
                "phase_completions": len(phases),
                "rtl": rtl,
                "reduced": reduced,
            })
            await page.close()
        await browser.close()
    assert not errors, errors
    result = {"page_errors": errors, "viewports": samples}
    (args.out / "report.json").write_text(json.dumps(result, indent=2))
    print(json.dumps(result))


if __name__ == "__main__":
    asyncio.run(main())
