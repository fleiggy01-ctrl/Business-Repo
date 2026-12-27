'use strict';
// Optional real-browser smoke tests. Install Playwright and Chromium or set
// CHROMIUM_PATH to an installed Chromium executable (see DEVELOPMENT.md).
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
let chromium;
try { ({ chromium } = require('playwright')); } catch (_) {}
const html = fs.readFileSync(path.join(__dirname, 'index.html'));
const browserOptions = { headless: true, ...(process.env.CHROMIUM_PATH ? {executablePath: process.env.CHROMIUM_PATH} : {}) };
async function withBrowser(options, fn) {
  const server = http.createServer((_, res) => { res.writeHead(200, {'Content-Type':'text/html; charset=utf-8'}); res.end(html); });
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  let browser;
  try {
    browser = await chromium.launch(browserOptions);
    const context = await browser.newContext(options);
    const page = await context.newPage();
    const errors=[]; page.on('pageerror', e=>errors.push(e.message));
    await page.goto('http://127.0.0.1:'+server.address().port);
    await fn(page);
    assert.deepEqual(errors,[], 'no uncaught page errors');
    await context.close();
  } finally {
    if(browser) await browser.close();
    await new Promise(resolve=>server.close(resolve));
  }
}
const waitState=(p,s)=>p.waitForFunction(s=>window.__game.state===s,s);
const gameSnapshot=p=>p.evaluate(()=>({state:__game.state,level:__game.level,mode:__game.mode,feet:__game.p.feet,time:__game.levelTime,score:__game.score,attempt:__game.attempt,reduced:__game.reduced}));
async function layout(page) {
  const m=await page.evaluate(()=>{
    const area=document.querySelector('#play-area').getBoundingClientRect(), canvas=document.querySelector('#c').getBoundingClientRect();
    const buttons=[...document.querySelectorAll('button:not([hidden])')].filter(b=>b.getClientRects().length).map(b=>({label:b.innerText,w:b.getBoundingClientRect().width,h:b.getBoundingClientRect().height}));
    return {w:innerWidth,h:innerHeight,scrollWidth:document.documentElement.scrollWidth,area:area.toJSON(),canvas:canvas.toJSON(),buttons};
  });
  assert.ok(m.scrollWidth<=m.w+1, 'no horizontal overflow');
  assert.ok(m.canvas.width<=m.area.width+1&&m.canvas.height<=m.area.height+1 && m.canvas.width>0);
  assert.ok(Math.abs(m.canvas.width/m.canvas.height-960/540)<0.02, 'original playfield aspect ratio preserved');
  for (const b of m.buttons) assert.ok(b.w>=44 && b.h>=44, b.label+' target is too small: '+b.w+' x '+b.h);
  return m;
}
test('desktop keyboard, pause, sound, reduced motion, saved checkpoint and menu controls', {skip:!chromium}, async()=>{
  await withBrowser({viewport:{width:1366,height:900}},async p=>{
    await layout(p); await p.keyboard.press('Digit1'); await waitState(p,'play');
    await p.keyboard.press('Space'); await p.waitForFunction(()=>__game.p.feet<425);
    await p.getByRole('button',{name:'Pause',exact:true}).click(); await waitState(p,'paused');
    const a=await gameSnapshot(p); await p.waitForTimeout(200); assert.equal((await gameSnapshot(p)).time,a.time);
    await p.getByRole('button',{name:'Resume',exact:true}).first().click(); await waitState(p,'play');
    await p.getByRole('button',{name:'Sound on',exact:true}).click();
    await p.getByRole('button',{name:'Effects full',exact:true}).click();
    await p.getByRole('button',{name:'Menu',exact:true}).click(); await waitState(p,'title');
    await p.reload(); await waitState(p,'title');
    assert.equal(await p.getByRole('button',{name:'Sound off',exact:true}).count(),1);
    assert.equal((await gameSnapshot(p)).reduced,true);
    await p.getByRole('button',{name:/Continue Normal/}).click(); await waitState(p,'play');
    assert.equal((await gameSnapshot(p)).attempt,2);
    await p.getByRole('button',{name:'Menu',exact:true}).click();
    await p.getByRole('button',{name:/No Rez One life/}).click(); await waitState(p,'play');
    assert.equal((await gameSnapshot(p)).mode,'norez');
    await p.getByRole('button',{name:'Restart',exact:true}).click(); await waitState(p,'play');
    assert.equal((await gameSnapshot(p)).level,1);
  });
});
test('390x844 touch portrait, rotate to landscape, jump and readable controls', {skip:!chromium}, async()=>{
  await withBrowser({viewport:{width:390,height:844},isMobile:true,hasTouch:true,deviceScaleFactor:3},async p=>{
    await layout(p);
    const menuFont=await p.getByRole('heading',{name:'Neon Runner'}).evaluate(e=>parseFloat(getComputedStyle(e).fontSize));
    assert.ok(menuFont>=22);
    // Touch screens must not flash a tap highlight on the play area or jump button.
    assert.equal(await p.locator('#play-area').evaluate(e=>getComputedStyle(e).webkitTapHighlightColor),'rgba(0, 0, 0, 0)');
    await p.getByRole('button',{name:/Normal Retry each level/}).tap(); await waitState(p,'play');
    await layout(p);
    const jumpLook=()=>p.locator('#jump-btn').evaluate(e=>{const c=getComputedStyle(e);return c.backgroundColor+'|'+c.outlineStyle+'|'+c.webkitTapHighlightColor;});
    const before=await jumpLook();
    await p.getByRole('button',{name:/Jump/}).tap();
    assert.equal(await jumpLook(),before,'jump button does not change look when tapped'); await p.waitForFunction(()=>__game.p.feet<425);
    await p.getByRole('button',{name:'Pause',exact:true}).tap(); await waitState(p,'paused');
    await p.setViewportSize({width:844,height:390}); await layout(p);
    await p.getByRole('button',{name:'Resume',exact:true}).first().tap(); await waitState(p,'play');
    // Touching the play area (including space outside the canvas) also jumps.
    await p.waitForFunction(()=>__game.p.grounded);
    await p.locator('#play-area').tap(); await p.waitForFunction(()=>__game.p.feet<425);
    await p.getByRole('button',{name:'Menu',exact:true}).tap(); await waitState(p,'title'); await layout(p);
  });
});
test('small 320px portrait scrollable menu and storage-restricted startup', {skip:!chromium}, async()=>{
  await withBrowser({viewport:{width:320,height:568},isMobile:true,hasTouch:true},async p=>{
    await p.addInitScript(()=>Object.defineProperty(window,'localStorage',{get(){throw new DOMException('Blocked','SecurityError')}}));
    await p.reload(); await waitState(p,'title'); await layout(p);
    await p.getByRole('button',{name:/Normal Retry each level/}).tap(); await waitState(p,'play');
    assert.match(await p.locator('#status').innerText(),/session only/);
    await p.getByRole('button',{name:'Pause',exact:true}).tap(); await waitState(p,'paused');
  });
});
