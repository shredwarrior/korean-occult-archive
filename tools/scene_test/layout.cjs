// Start the built site on port 4173. Run with Node and Playwright available
// (set VALLEY_URL for a different origin or a GitHub Pages preview).
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const root = process.env.VALLEY_URL || 'http://127.0.0.1:4173/';

function collisions() {
  const failures = [];
  const parts = document.querySelectorAll([
    '.map-title','.map-layers','.map-routes','.map-figure.is-open','.map-card.is-open',
    '.map-mini','.map-nav','.map-search','.watch-bar','.map-pin:not(.is-off)','.map-region'
  ].join(','));
  const visible = [];
  for (const el of parts) {
    const style = getComputedStyle(el), box = el.getBoundingClientRect();
    if (style.visibility==='hidden' || Number(style.opacity)<.01 || !box.width || !box.height) continue;
    if (box.left < -1 || box.right > innerWidth+1) failures.push(el.className+' clipped horizontally');
    for (const { name, rect } of visible) {
      const w = Math.min(rect.right,box.right)-Math.max(rect.left,box.left);
      const h = Math.min(rect.bottom,box.bottom)-Math.max(rect.top,box.top);
      if (w>1 && h>1) failures.push(name+' overlaps '+el.className);
    }
    visible.push({name:el.className,rect:box});
  }
  const card = document.querySelector('.map-card');
  if (card.scrollWidth > card.clientWidth+1) failures.push('card has horizontal overflow');
  if (document.body.scrollWidth > innerWidth+1) failures.push('document has horizontal overflow');
  return failures;
}

(async()=>{
  const browser = await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader']});
  try {
    const page = await browser.newPage({reducedMotion:'reduce'});
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    for (const [prefix,widths] of [
      ['map/',[[1440,900],[1024,680],[880,615],[390,844]]],
      ['ko/map/',[[1180,768],[861,600],[360,800],[320,700]]]
    ]) {
      await page.goto(new URL(prefix+'?lite&shot',root).href,{waitUntil:'domcontentloaded'});
      await page.waitForSelector('#map-loading.is-done',{state:'attached',timeout:90000});
      await page.evaluate(()=>document.fonts.ready.then(()=>true));
      for (const [width,height] of widths) {
        const check = async state=>{
          await page.waitForTimeout(550);
          await page.evaluate(async()=>{for(let i=0;i<4;i++) await new Promise(requestAnimationFrame);});
          const faults=await page.evaluate(collisions);
          assert.deepEqual(faults,[],prefix+width+' '+state+' '+faults.join(', '));
        };
        await page.setViewportSize({width,height});
        await page.evaluate(()=>{
          document.querySelector('[data-nav=home]').click();
          window.KOA_V.snap();
        });
        await check('overview');
        await page.evaluate(()=>{
          window.KOA_V.select('cheonyeo-gwisin');
          window.KOA_V.snap();
        });
        await check('card');
        const input = page.locator('.map-search input');
        const query = value=>input.evaluate((el,text)=>{
          el.value=text;
          el.dispatchEvent(new Event('input'));
        },value);
        await query(prefix.startsWith('ko')?'귀':'a');
        await check('results');
        await query('');
        await page.locator('.field-notes summary').evaluate(el=>el.click());
        await check('notes');
        console.log('PASS',prefix,width,height);
      }
    }
    assert.deepEqual(errors,[]);
  } finally {
    await browser.close();
  }
})().catch(e=>{console.error(e);process.exitCode=1;});
