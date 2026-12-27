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
const gameSnapshot=p=>p.evaluate(()=>({state:__game.state,level:__game.level,mode:__game.mode,feet:__game.p.feet,time:__game.levelTime,attempt:__game.attempt,cosmetic:__game.progress.cosmetic}));
// The UI is drawn on the canvas; __game.uiRect gives CSS-pixel rects of its controls.
async function tap(p, name, touch=true) {
  const r = await p.evaluate(n=>window.__game.uiRect(n), name);
  assert.ok(r, 'control visible: '+name);
  if (touch) await p.touchscreen.tap(r.x+r.w/2, r.y+r.h/2); else await p.mouse.click(r.x+r.w/2, r.y+r.h/2);
}
async function layout(page) {
  const m=await page.evaluate(()=>{
    const c=document.querySelector('#c').getBoundingClientRect();
    const rects=['mute','fullscreen'].map(n=>[n,window.__game.uiRect(n)]).filter(x=>x[1]);
    return {w:innerWidth,h:innerHeight,scrollWidth:document.documentElement.scrollWidth,canvas:c.toJSON(),rects,
      tapHL:getComputedStyle(document.querySelector('#c')).webkitTapHighlightColor};
  });
  assert.ok(m.scrollWidth<=m.w+1, 'no horizontal overflow');
  assert.ok(Math.abs(m.canvas.width-m.w)<=1 && m.canvas.left>=-0.5, 'canvas spans the full width: '+m.canvas.width+' of '+m.w);
  assert.ok(Math.abs(m.canvas.height-m.h)<=1, 'canvas spans the full height: '+m.canvas.height+' of '+m.h);
  assert.equal(m.tapHL,'rgba(0, 0, 0, 0)','no tap highlight flash on the canvas');
  for (const [n,r] of m.rects) assert.ok(r.w>=40 && r.h>=40, n+' icon too small: '+r.w+' x '+r.h);
  return m;
}
test('desktop keyboard: modes, jump, pause, sound, menu and restart', {skip:!chromium}, async()=>{
  await withBrowser({viewport:{width:1366,height:900}},async p=>{
    await layout(p); await p.keyboard.press('Digit1'); await waitState(p,'play');
    assert.equal((await gameSnapshot(p)).mode,'normal');
    await p.keyboard.press('Space'); await p.waitForFunction(()=>__game.p.feet<425);
    await p.keyboard.press('KeyP'); await waitState(p,'paused');
    const a=await gameSnapshot(p); await p.waitForTimeout(200); assert.equal((await gameSnapshot(p)).time,a.time);
    await p.keyboard.press('KeyP'); await waitState(p,'play');
    await p.keyboard.press('KeyM');
    await p.keyboard.press('Escape'); await waitState(p,'title');
    await p.reload(); await waitState(p,'title');
    assert.equal(await p.evaluate(()=>localStorage.getItem('neonRunnerMuted')),'1','mute persists');
    await p.keyboard.press('Digit2'); await waitState(p,'play');
    assert.equal((await gameSnapshot(p)).mode,'norez');
    await p.keyboard.press('KeyR'); await waitState(p,'play');
    assert.equal((await gameSnapshot(p)).level,1);
  });
});
test('390x844 touch portrait, rotate to landscape, tap to jump, fullscreen and colour picker', {skip:!chromium}, async()=>{
  await withBrowser({viewport:{width:390,height:844},isMobile:true,hasTouch:true,deviceScaleFactor:3},async p=>{
    await p.evaluate(()=>localStorage.setItem('neonRunnerProgressV2',JSON.stringify({records:{normal:{reached:6,completed:5,bestScore:0},norez:{reached:0,completed:0,bestScore:0}},stats:{attempts:1,clears:5,hazards:0,firstTry:0},cosmetic:'cyan'})));
    await p.reload(); await waitState(p,'title'); await layout(p);
    const L=await p.evaluate(()=>window.__game.layout);
    assert.ok(Math.abs(L.OY-(L.VH-540)/2)<=1, 'portrait game band is centred vertically');
    await tap(p,'colour'); assert.equal((await gameSnapshot(p)).cosmetic,'violet');
    await tap(p,'colour'); assert.equal((await gameSnapshot(p)).cosmetic,'amber');
    await tap(p,'colour'); assert.equal((await gameSnapshot(p)).cosmetic,'cyan','locked mint colour is skipped');
    await tap(p,0); await waitState(p,'play'); await layout(p);
    await p.waitForFunction(()=>__game.p.grounded);
    await p.touchscreen.tap(195,300); await p.waitForFunction(()=>__game.p.feet<425);
    await p.setViewportSize({width:844,height:390});
    await p.waitForFunction(()=>Math.abs(document.querySelector('#c').getBoundingClientRect().width-innerWidth)<=1); await layout(p);
    await p.waitForFunction(()=>__game.p.grounded);
    await p.touchscreen.tap(400,200); await p.waitForFunction(()=>__game.p.feet<425);
    if (await p.evaluate(()=>!!window.__game.uiRect('fullscreen'))) {
      await tap(p,'fullscreen');
      await p.waitForFunction(()=>!!document.fullscreenElement);
      await p.waitForTimeout(200); await layout(p);
      await p.keyboard.press('KeyF'); await p.waitForFunction(()=>!document.fullscreenElement);
    }
    assert.equal((await gameSnapshot(p)).state,'play','icon taps do not jump or change state');
  });
});
test('small 320px portrait: death, MENU button and storage-restricted startup', {skip:!chromium}, async()=>{
  await withBrowser({viewport:{width:320,height:568},isMobile:true,hasTouch:true},async p=>{
    await p.addInitScript(()=>Object.defineProperty(window,'localStorage',{get(){throw new DOMException('Blocked','SecurityError')}}));
    await p.reload(); await waitState(p,'title'); await layout(p);
    await tap(p,0); await waitState(p,'play');
    await waitState(p,'dead'); await p.waitForTimeout(600);
    const menu=await p.evaluate(()=>window.__game.uiRect('menu'));
    assert.ok(menu.w>=44 && menu.h>=30, 'MENU button size '+menu.w+' x '+menu.h);
    await tap(p,'menu'); await waitState(p,'title');
  });
});
