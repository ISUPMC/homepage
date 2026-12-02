"""Responsive layout: notes, subjects and short-portrait clearances stay in view."""

import asyncio
import json

from browser_checks import browser_session, launch, open_page, parse_args, pose, write_report

POINTS = [
    (0, 0.45, "intent"),
    (1, 0.45, "transport"),
    (2, 0.10, "facility"),
    (2, 0.28, "fabric"),
    (2, 0.50, "package"),
    (2, 0.68, "logic"),
    (2, 0.90, "cuda"),
    (3, 0.45, "representation"),
    (4, 0.5, "attention"),
    (5, 0.5, "action"),
    (6, 0.55, "collective"),
]
VIEWPORTS = [(1440, 900), (390, 844), (320, 568), (320, 480), (844, 390)]

MEASURE = """(sceneName)=>{
  const rect=e=>{const r=e.getBoundingClientRect();return {x:r.x,y:r.y,w:r.width,h:r.height,right:r.right,bottom:r.bottom}};
  const visible=e=>e.checkVisibility({opacityProperty:true,visibilityProperty:true});
  const cards=[...document.querySelectorAll('.scene[data-active="true"] .spotlight-card[data-active="true"]')].filter(visible).map(e=>({id:e.dataset.cardId,...rect(e)}));
  const nav=document.querySelector('.beat-nav');const nr=rect(nav);
  const escaped=cards.filter(r=>r.x<0||r.right>document.documentElement.clientWidth+1||r.y<0||r.bottom>innerHeight);
  const navHits=cards.filter(r=>r.x<nr.right&&r.right>nr.x&&r.y<nr.bottom&&r.bottom>nr.y);
  const subjects=[...document.querySelectorAll('.scene[data-active="true"] .scene-view,.scene[data-active="true"] .intent-field,.scene[data-active="true"] .facility-section,.scene[data-active="true"] .fabric-section,.scene[data-active="true"] .machine-section,.scene[data-active="true"] .logic-section,.scene[data-active="true"] .execution-section,.scene[data-active="true"] .collective-title,.scene[data-active="true"] .member-rail')].filter(e=>visible(e)&&Number(getComputedStyle(e).opacity)>.5).map(e=>({id:e.className,...rect(e)}));
  const clipped=subjects.filter(r=>r.x< -1||r.right>document.documentElement.clientWidth+1||r.y<0||r.bottom>innerHeight);
  const safety=[];
  // Network and Machine drawings share one box: notes, the chapter list and the
  // research-area label stay outside it at every size.
  const overlap=(a,b)=>a.x<b.right-1&&a.right>b.x+1&&a.y<b.bottom-1&&a.bottom>b.y+1;
  // The original facility field and fabric sit in wider boxes than they draw in,
  // so they are measured by what they draw.
  const drawn=':is(.scene-view,.machine-section,.logic-section,.execution-section,.facility-tray,.rack-bank,.facility-aisle,#nvlink-lines,#fabric-nodes,#nccl-panel)';
  const boxes=[...document.querySelectorAll('.scene[data-active="true"] '+drawn)].filter(e=>Number(getComputedStyle(e.closest('.facility-section,.fabric-section')||e).opacity)>.5&&Number(getComputedStyle(e).opacity)>.1).map(rect);
  const areaLabel=document.querySelector('.scene[data-active="true"] .scene-areas');
  for(const b of boxes){
    if(cards.some(c=>overlap(c,b)))safety.push('Note overlaps a drawing');
    if(overlap(b,nr))safety.push('Drawing overlaps the chapter list');
    if(areaLabel&&overlap(rect(areaLabel.querySelector('ul')),b))safety.push('Drawing overlaps the research-area label');
  }
  if(innerWidth<=620&&innerHeight<=700&&innerHeight>=innerWidth){
    const cardBottom=Math.max(0,...cards.map(c=>c.bottom));
    if(sceneName==='cuda'){
      if(rect(document.querySelector('.execution-source')).y<cardBottom+8)safety.push('CUDA header overlaps card strip');
      if(rect(document.querySelector('.execution-flow')).bottom>nr.y-8)safety.push('CUDA phases overlap navigation');
    }
    if(sceneName==='package'&&rect(document.querySelector('#carrier')).y<cardBottom+8)safety.push('Package carrier overlaps card strip');
    if(sceneName==='collective'&&rect(document.querySelector('.member-rail')).y<cardBottom+8)safety.push('Member rail overlaps card strip');
    if(innerHeight<560&&rect(document.querySelector('.stage-grid')).bottom>nr.y-8)safety.push('Stage frame clipped by navigation');
  }
  return {cards,escaped,navHits,clipped,safety,stage:rect(document.querySelector('#stage')),clientWidth:document.documentElement.clientWidth};
}"""


async def main():
    args = parse_args("layout")
    rows, errors = [], []
    async with browser_session() as pw:
        browser = await launch(pw)
        for width, height in VIEWPORTS:
            page = await open_page(browser, args.url, width, height, errors, pause=True)
            for index, local, name in POINTS:
                await pose(page, index, local, settle_ms=180)
                result = await page.evaluate(MEASURE, name)
                rows.append({"width": width, "height": height, "scene": name, **result})
                if width in [320, 844] or name in ["intent", "attention"]:
                    await page.screenshot(path=str(args.out / f"{width}x{height}-{name}.png"))
            await page.close()
        await browser.close()
    write_report(args.out, {"errors": errors, "rows": rows})
    assert not errors, errors
    failed = [r for r in rows if r["escaped"] or r["navHits"] or r["clipped"] or r["safety"]]
    assert not failed, [(r["width"], r["height"], r["scene"], r["safety"]) for r in failed]
    print(json.dumps({"url": args.url, "errors": errors, "findings": []}))


if __name__ == "__main__":
    asyncio.run(main())
