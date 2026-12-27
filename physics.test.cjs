'use strict';
// Dependency-free simulation tests against the actual embedded game script.
// The extra hooks exist only inside this test harness, never in the live page.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const source = fs.readFileSync(path.join(__dirname, 'index.html'), 'utf8').match(/<script>([\s\S]*?)<\/script>/)[1];
const instrumented = source.replace(/\}\)\(\);\s*$/, `
window.__test = { update, frame, press, startMode, continueNormal, pause, resume, toTitle, spawn,
  sweptHit, get saved(){return saved}, get levelTime(){return levelTime},
  set levelTime(v){levelTime=v}, set obstacles(v){obstacles=v}, set spawnIn(v){spawnIn=v},
  get spawnIn(){return spawnIn}, get scroll(){return scroll}, get particles(){return particles},
  get bankedScore(){return bankedScore}, get levelHazards(){return levelHazards},
  get deathReason(){return deathReason}, get saveFailed(){return saveFailed}, get p(){return p},
  get speed(){return speed}, get duration(){return duration}, get menuReady(){return menuReady()},
  STEP, COSMETICS, ACHIEVEMENTS };
})();`);
function create({ seed = 12345, storage = {}, blocked = false, random } = {}) {
  let now = 0;
  const listeners = new Map();
  class Element {
    constructor(tag = 'div') {
      this.tagName = tag.toUpperCase(); this.children = []; this.style = {}; this.hidden = false;
      this.clientWidth = 960; this.clientHeight = 540; this.textContent = ''; this.classList = { toggle() {}, add() {}, remove() {} };
    }
    append(...children) { this.children.push(...children); }
    replaceChildren() { this.children = []; }
    addEventListener(type, fn) { this[type] = fn; }
    setAttribute(key, value) { this[key] = value; }
    querySelectorAll() { return []; }
    getContext() { return new Proxy({}, { get: (_, key) => key === 'createLinearGradient' ? () => ({addColorStop(){}}) : () => {}, set: () => true }); }
  }
  const nodes = new Map();
  const document = {
    getElementById(id) { if (!nodes.has(id)) nodes.set(id, new Element()); return nodes.get(id); },
    addEventListener(type, fn) { listeners.set(type, fn); },
    createElement: tag => new Element(tag), createElementNS: (_, tag) => new Element(tag),
    querySelector() { return new Element(); }, hidden: false, fullscreenEnabled: false,
  };
  const localStorage = {
    getItem(k) { if (blocked) throw Error('SecurityError'); return storage[k] ?? null; },
    setItem(k, v) { if (blocked) throw Error('QuotaExceededError'); storage[k] = String(v); },
  };
  const math = Object.create(Math);
  math.random = random || (() => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; });
  const env = { window: { localStorage, devicePixelRatio: 1 }, document, Math: math,
    performance: { now: () => now }, requestAnimationFrame() {},
    addEventListener(type, fn) { listeners.set(type, fn); }, console };
  vm.createContext(env); vm.runInContext(instrumented, env);
  const game = env.window.__game, hook = env.window.__test;
  assert.ok(game && hook, 'test hook was installed');
  return { g: game, t: hook, storage, document, listeners, frame(ms) { now = ms; hook.frame(ms); } };
}
const snapshot = x => JSON.parse(JSON.stringify(x));
const near = (a, b, eps = 1e-7) => assert.ok(Math.abs(a - b) <= eps, `${a} != ${b}`);
function emptyRun(h, level = 1) { h.g.startLevel(level); h.t.spawnIn = 1e15; }
function step(h, ticks) { for (let i = 0; i < ticks; i++) h.t.update(h.t.STEP); }
function complete(h) { h.t.levelTime = h.t.duration - h.t.STEP; step(h, 1); assert.equal(h.g.state, 'complete'); }

test('jump apex, trajectory and timer independent of 20/30/60/120/144 Hz rendering', () => {
  const results = [];
  for (const fps of [20, 30, 60, 120, 144]) {
    const h = create(); emptyRun(h); h.t.press();
    for (let i = 1; i <= fps / 2; i++) h.frame(i * 1000 / fps);
    results.push({ feet: h.g.p.feet, vy: h.g.p.vy, time: h.g.levelTime });
    for (let i = Math.floor(fps / 2) + 1; i <= fps * 20; i++) h.frame(i * 1000 / fps);
    assert.equal(h.g.state, 'complete', 'level clears after 20 real seconds at ' + fps + ' Hz');
    near(h.g.levelTime, 20);
  }
  for (const x of results) { near(x.feet, results[0].feet); near(x.vy, results[0].vy); near(x.time, 0.5); }
});
test('sweep catches narrow barrier, even if the whole object crossed and left screen', () => {
  for (const level of [1, 130, 5000]) {
    const h = create(); emptyRun(h, level);
    h.t.obstacles = [{ type: 'bar', x: 210.1, w: 22, h: 50 }];
    step(h, 1); assert.equal(h.g.state, 'dead', 'level ' + level);
  }
});
test('swept collision distinguishes clearance and simultaneous vertical overlap', () => {
  const {t} = create();
  const bar = { type:'bar', prevX:240, x:140, w:22, h:50 };
  assert.equal(t.sweptHit(bar, 430, 430), true);
  assert.equal(t.sweptHit(bar, 350, 350), false);
  assert.equal(t.sweptHit(bar, 380, 380), false); // touching top only
  const spike = { type:'spike', prevX:240, x:140, w:32 };
  assert.equal(t.sweptHit(spike, 430, 430), true);
  assert.equal(t.sweptHit(spike, 390, 390), false);
  const mover = { type:'mover', prevX:240, x:140, w:34, h:30, age:1, arrive:1, phase:Math.PI, prevBottom:340 };
  assert.equal(t.sweptHit(mover, 430, 430), false); // run under raised block
  assert.equal(t.sweptHit(mover, 340, 340), true);
  mover.phase = 0; mover.prevBottom = 430;
  assert.equal(t.sweptHit(mover, 430, 430), true);
  assert.equal(t.sweptHit(mover, 350, 350), false);
});
test('pit death and platform landing work, including collision at crossing time', () => {
  const h = create(); emptyRun(h);
  h.t.obstacles = [{type:'gap',x:190,w:200}];
  step(h,20); assert.equal(h.g.state,'dead'); assert.equal(h.t.deathReason,'Missed the floor');
  emptyRun(h,2);
  h.t.obstacles = [{type:'gap',x:100,w:300},{type:'plat',x:180,w:100,h:62}];
  Object.assign(h.g.p,{feet:363,vy:300,grounded:false});
  step(h,1); assert.equal(h.g.p.feet, 368); assert.equal(h.g.p.grounded,true);
});
test('completion freezes scene and saves reached/cleared records and next checkpoint', () => {
  const h = create(); emptyRun(h,5);
  h.t.obstacles = [{type:'gap',x:201,w:120}];
  complete(h);
  const before = { feet:h.g.p.feet, scroll:h.t.scroll, obstacles:snapshot(h.g.obstacles) };
  step(h,90);
  assert.equal(h.g.p.feet,before.feet); assert.equal(h.t.scroll,before.scroll);
  assert.deepEqual(snapshot(h.g.obstacles),before.obstacles);
  assert.equal(h.g.best.normal,5); assert.equal(h.g.progress.records.normal.completed,5);
  assert.equal(h.g.progress.checkpoint.level,6); assert.equal(h.g.progress.checkpoint.attempt,0);
  const loaded = create({storage:h.storage}); loaded.t.continueNormal();
  assert.equal(loaded.g.level,6); assert.equal(loaded.g.attempt,1); assert.equal(loaded.g.score,100);
});
test('pause, blur and long stalls freeze time; resume does not catch up hidden time', () => {
  const h = create(); emptyRun(h); h.frame(100);
  const before = h.g.levelTime;
  h.listeners.get('blur')(); assert.equal(h.g.state,'paused');
  h.frame(1000); assert.equal(h.g.levelTime,before);
  h.t.resume(); h.frame(1100); near(h.g.levelTime,before+0.1);
  h.frame(2200); assert.equal(h.g.state,'paused'); near(h.g.levelTime,before+0.1);
  h.document.hidden=true; h.t.resume(); assert.equal(h.g.state,'paused');
  h.document.hidden=false; h.t.resume(); h.frame(2216.6666667);
  assert.equal(h.g.state,'play'); near(h.g.levelTime,before+0.1+1/60);
});
test('No Rez keeps one-life semantics and never overwrites the Normal checkpoint', () => {
  const h = create(); emptyRun(h,4); complete(h);
  const cp = snapshot(h.g.progress.checkpoint);
  h.t.startMode('norez'); h.t.spawnIn=1e15;
  h.t.obstacles=[{type:'bar',x:210,w:22,h:50}]; step(h,1);
  assert.equal(h.g.state,'dead'); assert.equal(h.g.best.norez,1);
  assert.deepEqual(snapshot(h.g.progress.checkpoint),cp);
  step(h,40); h.g.buttons()[0].act(); assert.equal(h.g.mode,'norez'); assert.equal(h.g.level,1);
  assert.deepEqual(snapshot(h.g.progress.checkpoint),cp);
});
test('retry does not farm banked points, single hazard scored once, next level carries points', () => {
  const h = create(); emptyRun(h);
  h.t.obstacles = [{type:'bar',x:160,w:22,h:50}];
  step(h,5); assert.equal(h.g.score,10); assert.equal(h.t.levelHazards,1);
  h.t.obstacles = [{type:'bar',x:210,w:22,h:50}]; step(h,1);
  assert.equal(h.g.state,'dead'); assert.equal(h.g.score,10);
  step(h,40); h.t.press(); h.t.spawnIn=1e15;
  assert.equal(h.g.score,0); assert.equal(h.g.attempt,2);
  h.t.obstacles=[{type:'gap',x:10,w:20},{type:'plat',x:10,w:20,h:62}];
  step(h,2); assert.equal(h.g.score,10);
  complete(h); assert.equal(h.g.score,110); assert.equal(h.g.progress.records.normal.bestScore,110);
  assert.equal(h.g.progress.stats.hazards,1); assert.equal(h.g.progress.stats.firstTry,0);
  assert.equal(h.t.COSMETICS.find(c=>c.id==='violet').available(),true);
  assert.equal(h.t.COSMETICS.find(c=>c.id==='amber').available(),false);
  step(h,40); h.t.press(); assert.equal(h.g.level,2); assert.equal(h.g.score,110); assert.equal(h.g.attempt,1);
});
test('storage denial and malformed/legacy records recover without crashing', () => {
  const h = create({blocked:true}); emptyRun(h); complete(h);
  assert.equal(h.t.saveFailed,true); assert.equal(h.g.progress.checkpoint.level,2);
  const old=create({storage:{neonRunnerBest:'7',neonRunnerBestNoRez:'3',neonRunnerProgressV2:'invalid json'}});
  assert.equal(old.g.best.normal,7); assert.equal(old.g.best.norez,3);
  const corrupt=create({storage:{neonRunnerProgressV2:'{"checkpoint":{"level":-1},"stats":{"attempts":-2},"records":{"normal":{"reached":"wat"}}}'}});
  assert.equal(corrupt.g.progress.checkpoint,null); assert.equal(corrupt.g.best.normal,0);
  assert.equal(corrupt.g.progress.stats.attempts,0);
});
test('speed/duration formulas and spawn geometry hold across 500 levels / 6000 generated patterns', () => {
  const h = create({seed:20261227}); const seen=new Set();
  for (let n=1;n<=500;n++) {
    near(h.g.levelSpeed(n),340*(1+.05*(n-1))); assert.equal(h.g.levelDuration(n),20+n-1);
    emptyRun(h,n); const speed=h.g.levelSpeed(n);
    for(let i=0;i<12;i++) {
      h.t.obstacles=[]; h.t.spawn();
      const obs=h.g.obstacles; assert.ok(obs.length>=1 && obs.length<=2);
      let used=0;
      for (const o of obs) {
        seen.add(o.type);
        assert.ok(Number.isFinite(o.x) && Number.isFinite(o.w) && o.w>0);
        if(o.type==='spike') assert.ok(n>=10);
        if(o.type==='mover') assert.ok(n>=15);
        if(o.type==='plat') assert.ok(n>=5);  // new obstacle type every 5 levels
        if(o.type==='laser') { assert.ok(n>=20); assert.ok(o.w>=220, 'laser too long to jump over'); }
        if(o.type==='cycle') assert.ok(n>=25);
        if(o.type==='pad') assert.ok(n>=30);
        if(o.type==='trap') { assert.ok(n>=35); near(o.w,340*.34); }
        if(o.type==='chaser') { assert.ok(n>=40); assert.ok(o.x+o.w < 200, 'chaser starts behind the runner'); }
        if(o.type==='gap') near(o.w,340*(obs.length===2?.58:.34)); // jump lengths are fixed px now
        if(o.type==='bar' && obs.length===2 && o===obs[1] && obs[0].type==='bar') near(o.x-(obs[0].x+obs[0].w),35); // double-barrier gap
        if(o.tall) assert.ok(o.h>130, 'boost wall is taller than a normal jump');
        // light cycles spawn further out but count from where a normal obstacle would spawn
        used=Math.max(used,(o.type==='cycle'?1000:o.x)+o.w-1000);
      }
      const rest=(h.t.spawnIn-used)/speed, minimum=Math.max(.62,1.15-.04*n);
      assert.ok(rest>=minimum-1e-8 && rest<=minimum+.4+1e-8);
    }
  }
  assert.deepEqual([...seen].sort(),['bar','chaser','cycle','gap','laser','mover','pad','plat','spike','trap']);
});
test('clearing a level announces newly unlocked runner colours once', () => {
  const h = create(); emptyRun(h); complete(h);
  assert.equal(h.g.newColour, 'Violet');
  step(h, 40); h.t.press(); h.t.spawnIn = 1e15; complete(h);
  assert.equal(h.g.newColour, '', 'no repeat announcement for an already unlocked colour');
  const cyanOnly = create(); assert.equal(cyanOnly.t.COSMETICS.filter(c => c.available()).length, 1);
});
test('jump arc has the same height and length on screen at every level', () => {
  const shape = lv => {
    const h = create(); emptyRun(h, lv); h.t.press();
    let top = 1e9, ticks = 0;
    for (let i = 0; i < 300; i++) { step(h, 1); ticks++; top = Math.min(top, h.g.p.feet); if (h.g.p.grounded && i > 2) break; }
    return { height: 430 - top, length: ticks / 60 * h.g.levelSpeed(lv) };
  };
  const base = shape(1);
  near(base.height, 118.3, 0.1);                       // level 1 unchanged
  for (const lv of [2, 5, 10, 25, 40, 60]) {
    const s = shape(lv);
    assert.ok(Math.abs(s.height - base.height) < 1.5, 'height at level ' + lv + ': ' + s.height);
    assert.ok(Math.abs(s.length - base.length) / base.length < 0.1, 'length at level ' + lv + ': ' + s.length);
  }
});
test('a fixed-size barrier gets harder to time, not easier, as levels speed up', () => {
  const slack = lv => {
    let ok = 0;
    for (let lead = 0; lead < 1.2; lead += 1 / 120) {
      const h = create(); emptyRun(h, lv); const sp = h.g.levelSpeed(lv);
      h.t.obstacles = [{ type: 'bar', x: 213 + sp, w: 30, h: 58 }];
      let t = 0, tapped = false, dead = false;
      for (let i = 0; i < 240; i++) {
        if (!tapped && t >= lead) { h.t.press(); tapped = true; }
        step(h, 1); t += 1 / 60;
        if (h.g.state === 'dead') { dead = true; break; }
      }
      if (!dead) ok++;
    }
    return ok / 120;
  };
  const s1 = slack(1), s10 = slack(10), s25 = slack(25);
  assert.ok(s1 > s10 && s10 > s25 && s25 > 0, `slack ${s1} > ${s10} > ${s25} > 0`);
});
test('a new obstacle type every 5 levels: 5 platforms, 10 spikes, 15 moving blocks, 20 lasers, 25 cycles, 30 boost pads, 35 traps, 40 chasers', () => {
  const types = lv => { const h = create({ seed: 4242 + lv }); emptyRun(h, lv); const seen = new Set();
    for (let i = 0; i < 400; i++) { h.t.obstacles = []; h.t.spawn(); for (const o of h.g.obstacles) seen.add(o.type); } return seen; };
  for (const [type, first] of [['plat', 5], ['spike', 10], ['mover', 15], ['laser', 20], ['cycle', 25], ['pad', 30], ['trap', 35], ['chaser', 40]]) {
    assert.equal(types(first - 1).has(type), false, type + ' must not appear before level ' + first);
    assert.equal(types(first).has(type), true, type + ' appears on level ' + first);
  }
});

// Play one pattern from far away with a single tap at `tapAt` seconds (or no tap).
function playPattern(level, obstacles, tapAt) {
  const h = create(); emptyRun(h, level);
  h.t.obstacles = obstacles;
  let t = 0, tapped = false;
  for (let i = 0; i < 300; i++) {
    if (tapAt !== null && !tapped && t >= tapAt) { h.t.press(); tapped = true; }
    step(h, 1); t += 1 / 60;
    if (h.g.state === 'dead') return h.t.deathReason;
  }
  return 'alive';
}
const taps = () => { const a = []; for (let t = 0; t < 2.5; t += 1 / 30) a.push(t); return a; };
test('laser: running under is safe, any jump into it is fatal', () => {
  for (const lv of [20, 30, 40]) {
    const sp = create().g.levelSpeed(lv), laser = () => [{ type: 'laser', x: 213 + sp * 1.0, w: 221 }];
    assert.equal(playPattern(lv, laser(), null), 'alive', 'stay low at level ' + lv);
    // any jump that is in the air while the beam passes hits it (airtime 0.62 s x 340 / speed)
    const air = 0.62 * 340 / sp, passing = taps().filter(t => t > 1.0 - air * 0.8 && t < 1.0 + 221 / sp - 0.1);
    assert.ok(passing.every(t => playPattern(lv, laser(), t) === 'Hit a laser'), 'no jump clears the laser at level ' + lv);
  }
});
test('light cycle: must be jumped, and a well-timed jump clears it', () => {
  for (const lv of [25, 30, 40]) {
    const sp = create().g.levelSpeed(lv), cyc = () => [{ type: 'cycle', x: 200 + 1.6 * 900, w: 60, h: 18 }];
    assert.equal(playPattern(lv, cyc(), null), 'Hit a light cycle');
    assert.ok(taps().some(t => playPattern(lv, cyc(), t) === 'alive'), 'some jump clears the cycle at level ' + lv);
  }
});
test('boost pad: running onto it clears the tall wall; jumping first does not', () => {
  for (const lv of [30, 35, 45]) {
    const h = create(); emptyRun(h, lv); const sp = h.g.levelSpeed(lv), ph = h.g.phys;
    const x = 213 + sp * 1.0, apex = sp * ph.boostV / ph.gravity;
    const pattern = () => [{ type: 'pad', x, w: 44 }, { type: 'bar', x: x + apex - 13, w: 26, h: 150, tall: true }];
    assert.equal(playPattern(lv, pattern(), null), 'alive', 'no tap clears the wall at level ' + lv);
    // in the air when reaching the pad (and too early for the input buffer to save it)
    const air = 0.62 * 340 / sp, arrive = (x - 200) / sp;
    const fine = []; for (let t = arrive - air + 0.05; t < arrive - 0.13; t += 1 / 240) fine.push(t);  // earlier taps land on the pad and boost
    const before = fine;
    assert.ok(before.length > 0);
    assert.ok(before.every(t => playPattern(lv, pattern(), t) !== 'alive'), 'jumping before the pad fails at level ' + lv);
  }
});
test('trap floor: looks solid until 0.55 s out, then must be jumped like a pit', () => {
  for (const lv of [35, 40]) {
    const h = create(); emptyRun(h, lv); const sp = h.g.levelSpeed(lv);
    const trap = { type: 'trap', x: 213 + sp * 1.0, w: 115.6, open: false, openT: 0 };
    h.t.obstacles = [trap];
    let openedAt = null, t = 0;
    for (let i = 0; i < 120 && openedAt === null; i++) { step(h, 1); t += 1 / 60; if (trap.open) openedAt = t; }
    near(openedAt, 1.0 - 0.55, 1 / 60 + 1e-6);
    const fresh = () => [{ type: 'trap', x: 213 + sp * 1.0, w: 115.6, open: false, openT: 0 }];
    assert.equal(playPattern(lv, fresh(), null), 'Missed the floor');
    assert.ok(taps().filter(t => t > 0.45).some(t => playPattern(lv, fresh(), t) === 'alive'), 'a jump after it opens clears it at level ' + lv);
  }
});
test('chaser: comes from behind, must be jumped, and a well-timed jump clears it', () => {
  for (const lv of [40, 45, 50]) {
    const sp = create().g.levelSpeed(lv), arrive = 1.0;
    const ch = () => [{ type: 'chaser', x: 187 - sp * arrive - 44, w: 44, h: 18, vr: sp }];
    assert.equal(playPattern(lv, ch(), null), 'Hit a chaser', 'standing still is fatal at level ' + lv);
    const ok = taps().filter(t => playPattern(lv, ch(), t) === 'alive');
    assert.ok(ok.length > 0, 'some jump clears the chaser at level ' + lv);
    assert.ok(ok.every(t => t > 0.6 && t < 1.05), 'only jumps close to its arrival work at level ' + lv);
  }
});
