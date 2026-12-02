"""Check the approved scene staging against rendered geometry."""

import asyncio

from browser_checks import Checks, browser_session, launch, open_page, parse_args, pose

INTENT_CARRIER = """()=>{const f=document.querySelector('.intent-field').getBoundingClientRect(),c=document.querySelector('#carrier'),s=document.querySelector('#stage').getBoundingClientRect();return {left:parseFloat(c.style.left)+s.left,top:parseFloat(c.style.top)+s.top,length:parseFloat(c.style.width),want:[f.left,f.bottom,f.width]}}"""
CARRIER = r"""const carrier=()=>{const c=document.querySelector('#carrier'),s=document.querySelector('#stage').getBoundingClientRect(),a=Number(c.style.transform.match(/rotate\((.*?)deg\)/)[1])*Math.PI/180,x=parseFloat(c.style.left)+s.left,y=parseFloat(c.style.top)+s.top,l=parseFloat(c.style.width);return {x1:x,y1:y,x2:x+Math.cos(a)*l,y2:y+Math.sin(a)*l,length:l}};"""
MESSAGE = "(index)=>{" + CARRIER + """const line=document.querySelectorAll('.sequence .message line')[index],m=line.getScreenCTM(),p=new DOMPoint(+line.getAttribute('x1'),+line.getAttribute('y1')).matrixTransform(m),c=carrier();return {dx:c.x1-p.x,dy:c.y1-p.y,flat:Math.abs(c.y2-c.y1)<1,length:c.length}}"""
WAITING = "()=>{" + CARRIER + """const b=document.querySelector('.sequence .activation').getBoundingClientRect(),c=carrier(),offset=5*b.width/16;return {dx1:c.x1-(b.right+offset),dx2:c.x2-(b.right+offset),dy1:c.y1-b.top,dy2:c.y2-b.bottom,count:document.querySelector('.queue-count').textContent}}"""
BOARD = """()=>({gpus:document.querySelectorAll('#fabric-nodes .gpu-node').length,switches:document.querySelectorAll('#fabric-nodes .switch-node').length,links:document.querySelectorAll('#nvlink-lines line').length})"""
RING = """()=>({resolved:document.querySelectorAll('#nccl-panel .rank-node.is-resolved').length,result:+getComputedStyle(document.querySelector('#nccl-panel .nccl-result')).opacity})"""
PACKAGE_EDGE = r"""()=>{const a=[...document.querySelectorAll('.package-edge')].map(e=>e.getBoundingClientRect()),s=document.querySelector('#stage').getBoundingClientRect(),c=document.querySelector('#carrier'),angle=Number(c.style.transform.match(/rotate\((.*?)deg\)/)[1])*Math.PI/180,x=parseFloat(c.style.left)+s.left,y=parseFloat(c.style.top)+s.top,len=parseFloat(c.style.width);return {start:[x,y],end:[x+Math.cos(angle)*len,y+Math.sin(angle)*len],want:a.map(r=>[r.x,r.y])}}"""
CAUSAL_PREFIX = """()=>{const plate=document.querySelector('.attention-plate'),scores=[...plate.querySelectorAll('.score')],current=scores.map((e,i)=>e.classList.contains('is-current')?i:-1).filter(i=>i>=0);return {q:[...plate.querySelectorAll('.attention-token')].findIndex(e=>e.classList.contains('is-active'))+1,rows:[...new Set(current.map(i=>Math.floor(i/6)+1))],keys:current.map(i=>i%6+1),values:[...plate.querySelectorAll('.value-row')].map((e,i)=>e.classList.contains('is-active')?i+1:0).filter(Boolean),fills:new Set(current.map(i=>getComputedStyle(scores[i]).fill)).size}}"""
# The boundary is upright on wide screens and level on tall ones; the carrier lies along it either way.
ACTION_BOUNDARY = "()=>{" + CARRIER + """const b=document.querySelector('.review-boundary'),m=b.getScreenCTM(),at=(x,y)=>new DOMPoint(+b.getAttribute(x),+b.getAttribute(y)).matrixTransform(m),a=at('x1','y1'),z=at('x2','y2'),c=carrier();return {authorized:document.querySelector('.action-gate').dataset.authorized,start:Math.hypot(c.x1-a.x,c.y1-a.y),end:Math.hypot(c.x2-z.x,c.y2-z.y)}}"""
COLLECTIVE_END = """()=>{const r=document.querySelector('.member-rail').getBoundingClientRect(),h=document.querySelector('.empty-record b').getBoundingClientRect(),c=document.querySelector('#carrier').getBoundingClientRect();return {end:c.bottom,heading:h.bottom,rail:r.bottom,areas:document.querySelectorAll('#research-areas-visual li').length}}"""


async def main():
    args = parse_args("staging")
    check, errors = Checks(), []
    async with browser_session() as p:
        browser = await launch(p)
        for width, height in [(1440, 900), (390, 844), (320, 480)]:
            page = await open_page(browser, args.url, width, height, errors, pause=True)
            await pose(page, 0, 0.2, 120)
            initial = await page.locator(".intent-field").bounding_box()
            await pose(page, 0, 0.8, 120)
            final = await page.locator(".intent-field").bounding_box()
            check(f"{width} stable Intent layout", initial == final)
            result = await page.evaluate(INTENT_CARRIER)
            check(
                f"{width} commit follows field edge",
                abs(result["left"] - result["want"][0]) < 1
                and abs(result["top"] - result["want"][1]) < 1
                and abs(result["length"] - result["want"][2]) < 1,
                result,
            )
            await pose(page, 1, 0.14, 120)
            result = await page.evaluate(MESSAGE, 0)
            check(f"{width} carrier rides the POST message", abs(result["dx"]) < 1 and abs(result["dy"]) < 1 and result["flat"], result)
            await pose(page, 1, 0.45, 120)
            result = await page.evaluate(WAITING)
            check(
                f"{width} carrier runs beside the queue's bar while the request waits",
                all(abs(result[k]) < 1.5 for k in ["dx1", "dx2", "dy1", "dy2"]) and result["count"].endswith("ahead"),
                result,
            )
            await pose(page, 2, 0.177, 120)
            handoff = await page.evaluate("()=>({name:document.querySelector('#stage').dataset.handoff||null,label:document.querySelector('.handoff-label').textContent})")
            check(f"{width} the selected rack's outline carries into the first NVSwitch", handoff == {"name": "rack-fabric", "label": "NVSW0"}, handoff)
            await pose(page, 2, 0.39, 120)
            check(f"{width} eight GPUs reach four NVSwitch chips over 32 links", await page.evaluate(BOARD) == {"gpus": 8, "switches": 4, "links": 32})
            ring = await page.evaluate(RING)
            check(f"{width} the NCCL ring resolves every rank before the result", ring["resolved"] == 8 and ring["result"] > .99, ring)
            await pose(page, 2, 0.54, 120)
            result = await page.evaluate(PACKAGE_EDGE)
            check(
                f"{width} package edge stays on projected surface",
                all(abs(result[k][i] - result["want"][j][i]) < 1 for j, k in enumerate(["start", "end"]) for i in [0, 1]),
                result,
            )
            await pose(page, 2, 0.71, 120)
            check(
                f"{width} predicate precedes store",
                await page.locator(".logic-decision-wire").evaluate("(e)=>Number(e.style.strokeDashoffset)===0"),
            )
            for query in range(1, 7):
                await pose(page, 4, 0.08 + 0.74 * (query - 1) / 5, 120)
                result = await page.evaluate(CAUSAL_PREFIX)
                expected = list(range(1, query + 1))
                check(
                    f"{width} Q{query} uses exactly keys and values 1 to {query}, in one style",
                    result["q"] == query and result["rows"] == [query] and result["keys"] == expected and result["values"] == expected and result["fills"] == 1,
                    result,
                )
            await pose(page, 5, 0.68, 120)
            result = await page.evaluate(ACTION_BOUNDARY)
            check(
                f"{width} action stops at responsibility",
                result["authorized"] == "false" and result["start"] < 2 and result["end"] < 2,
                result,
            )
            await pose(page, 6, 0.86, 120)
            result = await page.evaluate(COLLECTIVE_END)
            check(
                f"{width} ending marks people, not fabricated records",
                result["areas"] == 6 and result["end"] <= result["heading"] + 14 and result["end"] < result["rail"],
                result,
            )
            await page.emulate_media(reduced_motion="reduce")
            await page.locator('body[data-playback="reduced"]').wait_for(state="attached")
            await pose(page, 2, 0.3, 120)
            check(
                f"{width} reduced motion: no link flashes or handoff outline",
                await page.locator("#nvlink-lines .is-flashing").count() == 0 and await page.evaluate("()=>!document.querySelector('#stage').dataset.handoff"),
            )
            await page.close()
        await browser.close()
    check.finish(args.out, errors)


if __name__ == "__main__":
    asyncio.run(main())
