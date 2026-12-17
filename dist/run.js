'use strict';

// Brax Run: two minutes, six tech bosses, up to 1,000 Brax Coins.
// The world is 960 x 540 units drawn at 2x. Logic steps at 120 Hz. Sheets and poses are in sprites.js,
// the cast and each boss's course in roster.js, the start screen in menu.js, the cabinet layer in arcade.js.
const Run = (() => {
const $ = id => document.getElementById(id), C = $('game'), g = C.getContext('2d');
const W = 960, H = 540, GY = 430, TAU = Math.PI * 2, N = '#ff4d6a';
const still = matchMedia('(prefers-reduced-motion:reduce)').matches;
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const NZ = villains.length, ZL = 7000, END = NZ * ZL + 300, RUN = 120, GOAL = 500, ALL = 1000;
// Coins dropped per hit. A runner who never touches the controls picks up about 780 coins and takes 25 hits,
// so anything under 12 a hit would hand him the Mystery gift (and a spin of the prize wheel) for nothing.
const LOSS = {easy: 12, normal: 15, hard: 25};
const SCENE_RATE = 1.5;                         // knock-out scenes play faster than they were drawn
const Z = villains.map(v => ({...v, lip: v.tint, top: '#6a1a30'}));
const hooks = {};                               // set by arcade.js: modal(), gift(), end()

// ---- level -------------------------------------------------------------
// Course letters. Hazards: b drop, t toss, r tumble, d drone, W tower, c oncoming car, l low flyer, h high flyer, n nosedive.
// Terrain: H slate hill, S Posthuman and Wink steps, p gap, w wide gap, f shelf, s sky coins. Pickups: g or u, ghost mode.
const TY = {b: 'box', t: 'toss', r: 'roll', d: 'drone', W: 'wall', c: 'car', l: 'low', h: 'high', n: 'nose'};
let G, O, K, U, D;
const sy = (s, x) => s.y2 == null ? s.y : s.y + (s.y2 - s.y) * clamp((x - s.a) / (s.b - s.a));
const base = x => 330 + 45 * clamp(x / END);
const zi = x => clamp(Math.floor(x / ZL), 0, NZ - 1);
function build() {
  G = []; O = []; K = []; U = []; D = [];
  // The last stretch of every zone stays clear for the knock-out scene.
  const must = [], fill = [], pits = [], busy = Z.map((_, z) => [(z + 1) * ZL - 900, (z + 1) * ZL - 120]);
  const c = (x, y) => must.push({x, y});
  const arc = (x, y, w, r, n) => { for (let i = 0; i < n; i++) c(x - w / 2 + i * w / (n - 1), y - Math.sin(i / (n - 1) * Math.PI) * r); };
  const top = (n, a, b, y, y2) => {
    const s = {a, b, y, y2, d: n}; G.push(s); D.push(s);
    const k = Math.floor((b - a) / 38);
    for (let i = 0; i < k; i++) { const X = a + (b - a) * (i + .5) / k; c(X, sy(s, X) - (y2 > y ? 24 : 44)); }
  };
  for (let z = 0; z < NZ; z++) {
    const act = Z[z].course, lim = (z + 1) * ZL - 900;
    let x = z * ZL + (z ? 560 : 760), i = 0;
    for (;;) {
      const q = act[i++ % act.length], sp = base(x), gap = sp * (1.36 - .2 * (x / END));
      if (x + (/[HS]/.test(q) ? 1000 : q == 'w' ? 600 : 300) > lim) break;
      if (TY[q]) {
        const t = TY[q]; O.push({t, x, z, s: O.length}); busy.push([x - 125, x + 125]);
        if (t == 'wall') for (let j = 0; j < 5; j++) c(x + 46 + j * 30, GY - 50);
        else if (/drone|high/.test(t)) for (let j = 0; j < 6; j++) c(x - 75 + j * 30, GY - 22);
        else if (t == 'car') arc(x + 8, GY - 98, 250, 52, 8);
        else arc(x + 8, GY - 82, 200, 62, 7);
        x += gap;
      }
      else if (q == 'H') { x -= 60; top('slate', x, x + 413, GY, GY - 150); top('brax3', x + 413, x + 826, GY - 150, GY); busy.push([x - 10, x + 836]); x += 826 + sp * 1.25; }
      else if (q == 'S') { top('post', x, x + 132, GY - 96); top('wink', x + 132, x + 262, GY - 180); top('slate', x + 262, x + 690, GY - 180, GY); busy.push([x - 70, x + 700]); x += 690 + sp * 1.35; }
      else if (q == 'p') { pits.push([x, x + 185]); arc(x + 92, GY - 74, 220, 62, 7); busy.push([x - 40, x + 225]); x += 185 + sp * 1.15; }
      else if (q == 'w') { pits.push([x, x + 330]); busy.push([x - 20, x + 350]); for (let j = 0; j < 6; j++) c(x + 92 + j * 30, GY - 70); x += 330 + sp * 1.15; }
      else if (q == 'f') { G.push({a: x, b: x + 290, y: GY - 118, p: 1}); for (let r = 0; r < 2; r++) for (let j = 0; j < 8; j++) c(x + 34 + j * 32, GY - 150 - r * 32); x += 290 + sp * .75; }
      else if (q == 's') { for (let r = 0; r < 2; r++) arc(x + 190, GY - 250 - r * 32, 290, 26, 10); x += 380 + sp * .5; }
      else { U.push({x, y: GY - 60, k: q}); x += 170; }
    }
  }
  let x = -900;
  for (const [a, b] of pits) { G.push({a: x, b: a, y: GY}); x = b; if (b - a > 300) G.push({a: a + 84, b: a + 250, y: GY - 34, p: 1}); }
  G.push({a: x, b: 99999, y: GY});
  // open floor gets coin trails until the course holds exactly 1,000
  for (let X = 300; X < END - 40; X += 32) if (!busy.some(([a, b]) => X > a && X < b) && !U.some(u => Math.abs(u.x - X) < 40)) fill.push({x: X, y: GY - 36 - (Math.floor(X / 512) % 3 == 1 ? Math.abs(Math.sin(X / 512 * Math.PI * 2)) * 26 : 0)});
  const need = Math.max(0, ALL - must.length), m = fill.length;
  for (let i = 0; i < need && i < m; i++) K.push(fill[Math.floor(i * m / Math.min(need, m))]);
  for (let i = 0; K.length + must.length < ALL; i++) K.push({x: fill[i % m].x, y: fill[i % m].y - 32 * (1 + Math.floor(i / m))});
  K = K.concat(must.slice(0, ALL));
}

// ---- state -------------------------------------------------------------
// mode: demo (the bot runs), play, win (the end card). screen: select (start screen on top) or run.
let P, mode = 'demo', screen = 'select', attract = false, hero = lineup.player, loss = 10;
let T = 0, pause = false, cam = 0, cy = 0, FX = [], coins = 0, best = 0, shake = 0, seen = -1, card = 0, endT = 0, tm = RUN;
let gift = 0, gT = 0, opened = 0, prize = '', lost = 0, lossT = 0, flash = 0, lap = 1, SC = null, beaten = [], co = 0;
try { best = +localStorage.getItem('braxrun-best') || 0; } catch {}
function reset(m, x = 0) {
  build();
  P = {x, y: GY, vy: 0, on: 1, j: 0, sl: 0, da: 0, cd: 0, inv: 0, hurt: 0, gh: 0, hits: 0, ph: 0, jb: 0, sb: 0};
  mode = m; pause = false; FX = []; coins = 0; seen = -1; endT = 0; tm = RUN * (1 - Math.max(0, x) / END);
  gift = 0; gT = 0; opened = 0; prize = ''; lossT = 0; flash = 0; lap = 1; SC = null; beaten = []; co = 0; cam = x - 300;
  hero = m == 'demo' && attract ? heroIds[Math.floor(Math.random() * heroIds.length)] : lineup.player;
  loss = LOSS[$('difficulty').value] || 10;
}
// Sound only during a real run: the demo behind the start screen stays quiet.
const cue = n => { if (mode == 'play') ArcadeAudio.effect(n); };
const beep = (f, t = .08, y = 'square', v = .04, f2) => { if (mode == 'play') ArcadeAudio.tone(f, t, y, v * 1.6, f2); };
const A = {
  jump() {
    if (P.on || P.ct > 0 || P.cl) { P.vy = -760; P.on = 0; P.ct = 0; P.j = 1; P.sl = 0; cue('jump'); beep(260, .14, 'square', .025, 520); puff(6); }
    else if (P.j < 2) { P.vy = -650; P.j = 2; P.da = 0; cue('jump'); beep(380, .14, 'square', .03, 760); puff(8); }
    else P.jb = .12;
  },
  slide() { if (P.on) { P.sl = .62; P.da = 0; cue('dodge'); beep(170, .2, 'sawtooth', .02, 80); } else { P.vy = Math.max(P.vy, 620); P.sb = .3; } },
  dash() { if (P.cd <= 0) { P.da = .3; P.cd = .75; P.sl = 0; P.vy = 0; cue('swing'); beep(700, .2, 'sawtooth', .03, 140); } }
};
const puff = n => { for (let i = 0; i < n; i++) FX.push({x: P.x - 8 + Math.random() * 16, y: P.y - 2, vx: -90 * Math.random() - 20, vy: -70 * Math.random(), l: .45, m: .45, c: Z[zi(P.x)].lip, s: 4}); };
const burst = (x, y, c, n, v = 260, s = 5) => { for (let i = 0; i < n; i++) { const a = Math.random() * TAU, q = Math.random() * v; FX.push({x, y, vx: Math.cos(a) * q + 90, vy: Math.sin(a) * q - 90, l: .7, m: .7, c, s, g: 700}); } };
// moving hazards meet the runner exactly at their marked spot
const ox = o => { const d = o.x - P.x; return /drone|low|high|car|roll/.test(o.t) ? o.x + d * .6 : o.t == 'toss' && d > 0 ? o.x + 70 * Math.min(1, d / 430) : o.x; };
function box(o) {
  const x = ox(o);
  switch (o.t) {
    case 'box': return [x - 27, GY - 72, 54, 72];
    case 'nose': return [x - 22, GY - 70, 44, 70];
    case 'drone': return [x - 26, GY - 128, 52, 62];
    case 'wall': return [x - 24, -300, 48, GY + 300];
    case 'high': return [x - 32, GY - 104, 64, 34];
    case 'car': return [x - 76, GY - 56, 152, 56];
    case 'low': return [x - 32, GY - 36, 64, 34];
    default: return [x - 25, GY - 44, 50, 44];
  }
}
function hit(fall) {
  if (P.inv > 0 && !fall || P.gh > 0 && !fall || endT) return;
  P.hits++; P.inv = 1.7; P.hurt = .45; P.da = 0; shake = .35; cue(fall ? 'throw' : 'hit'); beep(160, .35, 'sawtooth', .04, 50);
  lost = Math.min(coins, loss); lossT = lost ? 1.1 : 0; coins -= lost; burst(P.x, P.y - 60, '#ffc93c', lost + 6);
}
const saveBest = () => { if (coins > best) { best = coins; try { localStorage.setItem('braxrun-best', best); } catch {} } };
// The demo player: reads the next hazard and answers with the right move.
// botMiss (automated checks only) is the share of hazards it fails to react to.
let botMiss = 0;
function bot() {
  if (!P.on) { if (P.vy > 330 && P.j < 2 && !P.cl && !G.some(s => P.x + 40 > s.a && P.x < s.b && sy(s, P.x) >= P.y - 4)) A.jump(); return; }
  for (const o of O) {
    const d = o.x - P.x; if (o.dead || d < -20 || d > 150) continue;
    if (botMiss && (o.miss ??= Math.random() < botMiss)) return;
    if (o.t == 'wall') { if (d < 105 && P.da <= 0) A.dash(); }
    else if (/drone|high/.test(o.t)) { if (d < 92 && P.sl <= 0) A.slide(); }
    else if (d < (o.t == 'car' ? .31 : /low|roll/.test(o.t) ? .27 : .29) * P.sp) A.jump();
    return;
  }
  const s = P.on, c = D.find(c => c.d == 'post' && c.a > P.x && c.a - P.x < 74);
  if (c) { A.jump(); return; }
  if (!s.d && s.b && P.x > s.b - 24 && s.y >= GY - 40 && !G.some(q => q != s && q.y >= s.y && q.a <= s.b + 4 && q.b > s.b + 4)) A.jump();
}
function step(dt) {
  T += dt; gT = Math.max(0, gT - dt); lossT = Math.max(0, lossT - dt); flash = Math.max(0, flash - dt);
  if (mode == 'win') { endT += dt; if (opened) opened += dt; sparks(dt); P.ph += dt; return; }
  if (SC) { sceneStep(dt * SCENE_RATE); return; }
  // Near the end of his stretch the boss's platform fails and the runner knocks him out. The clock waits.
  const zn = zi(P.x), ze = (zn + 1) * ZL;
  if (lap == 1 && !beaten[zn] && P.x > ze - 760 && P.x < ze - 200 && P.on && !P.on.d) {
    SC = {t: 0, x0: P.x, m: P.x + 90, par: [], f: 0, z: zn}; P.da = P.sl = P.inv = P.hurt = 0; P.vy = 0; P.y = GY; card = gT = 0; return;
  }
  co -= co * dt * 2.4; tm = Math.max(0, tm - dt); if (mode == 'demo') bot(); const bs = base(P.x);
  for (const k of ['sl', 'da', 'cd', 'inv', 'hurt', 'gh', 'ct', 'jb', 'sb']) P[k] = Math.max(0, (P[k] || 0) - dt);
  shake = Math.max(0, shake - dt); card = Math.max(0, card - dt);
  const ds = P.on && P.on.y2 > P.on.y; P.sp = ds ? Math.min(560, (P.sp || bs) + 520 * dt) : Math.max(bs, (P.sp || bs) - 420 * dt);
  const up = P.on && P.on.y2 < P.on.y, v = P.da > 0 ? 740 : P.hurt > 0 ? 170 : up ? 290 : P.sp, x0 = P.x, y0 = P.y, was = P.on; P.surf = ds && P.da <= 0;
  P.x += v * dt; P.ph += dt * v / 330; P.cl = 0;
  for (const c of D) if (c.d == 'post' || c.d == 'wink') { if (x0 + 14 <= c.a + 1 && P.x + 14 > c.a && P.y > c.y + 4) { P.x = c.a - 14; P.cl = c; } } // face of a device: climb it
  if (P.cl) { P.y -= 300 * dt; P.vy = 0; P.da = 0; P.sl = 0; P.j = 0; P.on = 0; if (P.y <= P.cl.y + 4) { P.y = P.cl.y; P.x = P.cl.a + 2; P.on = P.cl; P.cl = 0; } }
  else {
    if (P.da <= 0 || !was) { if (P.da <= 0) { P.vy += 2100 * dt; P.y += P.vy * dt; } } P.on = 0;
    for (const c of D) if (P.x > c.a + 4 && P.x < c.b - 4 && P.y > sy(c, P.x) + 9 && y0 > sy(c, P.x) + 9) { P.y = sy(c, P.x); P.vy = Math.max(0, P.vy); }
    if (P.vy >= 0) {
      let hs = null, hy = 1e9;
      for (const s of G) if (P.x > s.a - (s.d ? 0 : 8) && P.x < s.b + (s.d ? 0 : 8)) { const q = sy(s, P.x), q0 = sy(s, x0); if (y0 <= q0 + 9 && (P.y >= q || was && q - P.y < 14) && q < hy) { hs = s; hy = q; } }
      if (hs) { P.y = hy; P.vy = 0; P.on = hs; P.j = 0; }
    }
  }
  if (P.surf && Math.random() < .7) FX.push({x: P.x - 20, y: P.y - 4, vx: -120 - Math.random() * 160, vy: -40 - Math.random() * 150, l: .4, m: .4, c: Math.random() < .5 ? '#ffd08a' : N, s: 4, g: 500});
  if (!P.on && P.da > 0 && was) P.on = 0; if (was && !P.on && P.vy >= 0) P.ct = .09;
  if (!was && P.on && !P.cw) { puff(5); cue('land'); if (P.jb > 0) A.jump(); else if (P.sb > 0) A.slide(); }
  if (P.on && P.sl <= 0 && P.da <= 0 && Math.random() < dt * 9) puff(1); if (P.sl > 0 && Math.random() < .6) puff(1);
  if (P.y > H + 140) { const s = G.find(s => !s.p && !s.d && s.a > P.x - 30) || G.at(-1); hit(1); P.x = Math.max(P.x, s.a + 50); P.y = GY - 150; P.vy = 0; P.inv = 2; }
  P.cw = !!P.cl; const h = P.sl > 0 || P.surf ? 44 : 96, bx = P.x - 15, by = P.y - h;
  for (const o of O) {
    if (o.dead) continue; const b = box(o), dust = SKIN[Z[o.z].id].dust;
    if (o.t == 'car' && !o.hk && o.x - P.x < 900 && o.x > P.x) { o.hk = 1; beep(392, .16, 'square', .035); setTimeout(() => beep(392, .3, 'square', .035), 210); }
    if (/box|nose/.test(o.t)) { const d = o.x - P.x; o.f = clamp((620 - d) / 230); if (o.f >= 1 && !o.th) { o.th = 1; if (d > 0) shake = .14; } if (o.f < 1) continue; }
    if (bx < b[0] + b[2] && bx + 30 > b[0] && by < b[1] + b[3] && P.y > b[1] + 3) {
      if (P.da > 0 || P.gh > 0 && o.t != 'wall') { if (P.da > 0) { o.dead = 1; burst(ox(o), GY - 70, dust, 30, 420, 9); shake = .2; cue('heavy'); beep(900, .25, 'triangle', .04, 200); } }
      else { hit(); o.dead = 1; burst(ox(o), GY - 60, dust, 16); }
    }
  }
  for (const k of K) if (!k.got && Math.abs(k.x - P.x) < 30 && k.y > by - 16 && k.y < P.y + 14) {
    k.got = 1; coins++;
    if (coins >= GOAL && !gift) { gift = 1; gT = 3.2; burst(P.x, P.y - 90, '#39d6c4', 40, 420, 6); cue('shield'); beep(520, .7, 'triangle', .08, 1560); }
    burst(k.x, k.y, '#ffe99a', 4, 120, 3); beep(880 + coins % 6 * 70, .07);
  }
  for (const u of U) if (!u.got && Math.abs(u.x - P.x) < 34 && P.y > u.y - 40) { u.got = 1; P.gh = 5; cue('shield'); beep(300, .5, 'triangle', .07, 1200); }
  const z = zi(P.x); if (z != seen) { seen = z; card = 2.6; }
  if (tm <= 0) {
    if (mode == 'demo') reset('demo', attract ? 0 : 420);
    else { mode = 'win'; endT = .01; saveBest(); ArcadeAudio.sync(false); ArcadeAudio.effect(gift ? 'win' : 'draw'); syncUi(); hooks.end?.({coins, gift: !!gift, hero}); }
  }
  // through the Lab door and round again: only missed coins are left, and the bosses are back
  else if (P.x > END + 120 && P.on) { P.x -= END + 120; lap++; flash = .5; seen = -1; FX = []; beaten = []; for (const o of O) o.dead = o.th = o.f = o.hk = 0; for (const u of U) u.got = 0; P.y = GY; P.on = G[0]; P.inv = 1; cam = P.x - 300; cue('blast'); beep(300, .5, 'triangle', .07, 900); }
  sparks(dt);
}
function sparks(dt) { for (const f of FX) { f.l -= dt; f.x += f.vx * dt; f.y += f.vy * dt; f.vy += (f.g || 0) * dt; } FX = FX.filter(f => f.l > 0); }

// ---- knock-out scene: the boss drops into the corridor, the runner punches him out, the next boss takes over
const ez = u => { u = clamp(u); return u * u * (3 - 2 * u); }, SP = 4.9;
function sceneStep(dt) {
  const s = SC, a = s.t, t = s.t += dt, at = k => a < k && t >= k; P.ph += dt; P.y = GY; P.surf = 0; P.cl = 0; P.on = P.on || G[0];
  P.x = t < .45 ? s.x0 + (s.m - s.x0) * (t / .45) : s.m + 224 * ez((t - 2.3) / .3); co = t < .45 ? 0 : s.m - P.x;
  s.f = t < .45 ? Math.floor(P.ph * 13) & 7 : t < 2.3 ? 18 : t < 2.6 ? 11 : t < 2.95 ? 16 : t < 3.75 ? 17 : 13;
  const bx = s.m + 548, hx = s.m + 300, q = Z[s.z];
  if (t > .3 && t < .85 && Math.random() < .5) burst(bx - 50 + Math.random() * 100, 262, Math.random() < .5 ? '#ffd08a' : q.lip, 2, 200, 4);
  if (at(.35)) { cue('break'); beep(220, .4, 'sawtooth', .05, 90); }
  if (at(1.25)) { shake = .4; burst(hx, GY - 6, '#aab2ff', 26, 300, 6); cue('land'); beep(110, .3, 'square', .07, 40); }
  if (at(2.3)) { cue('swing'); beep(500, .25, 'sawtooth', .04, 900); }
  if (at(2.95)) {
    shake = .55; flash = .14; cue('ko'); beep(90, .45, 'square', .08, 35); burst(hx - 26, GY - 92, '#ffc93c', 26, 620, 7); burst(hx - 26, GY - 92, '#fff', 12, 420, 5);
    for (let i = 0; i < 14; i++) s.par.push({x: hx, y: GY - 90, vx: -260 + Math.random() * 760, vy: -260 - Math.random() * 520, r: Math.random() * 6, w: -9 + Math.random() * 18, s: .45 + Math.random() * .4});
  }
  if (at(3.13)) beep(700, .7, 'triangle', .05, 1800); if (at(4.05)) beep(1900, .15, 'triangle', .05);
  if (t > 3.13) for (const p of s.par) { p.vy += 1500 * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.r += p.w * dt; const g0 = GY - 20 * p.s; if (p.y > g0) { p.y = g0; p.vy *= -.35; p.vx *= .6; p.w *= .4; } }
  if (t >= SP) { beaten[s.z] = 1; SC = null; P.sp = base(P.x); P.inv = .6; }
  sparks(dt);
}
const star = (x, y, r, n, c, a = 0) => { const p = []; for (let i = 0; i < n * 2; i++) { const q = i / n * Math.PI + a, k = i & 1 ? r * .52 : r; p.push([x + Math.cos(q) * k, y + Math.sin(q) * k]); } pol(g, p, c); };
function sceneArt() {
  const s = SC, t = s.t, X = s.m + 548 - cam, hx = s.m + 300 - cam, q = Z[s.z];
  // platform: sputters, tips, falls away
  { const u = Math.max(0, t - .85), j = t > .3 && t < .85 ? Math.sin(T * 70) * 4 : 0, y = 240 + j + u * u * 1300; if (y < H + 80) { g.save(); g.translate(X, y + 7); g.rotate(t > .3 ? Math.min(.9, Math.max(0, t - .55) * 1.1) : 0); R(-66, -12, 132, 24, '#0a0409'); R(-63, -9, 126, 18, q.top); R(-63, -9, 126, 5, t < .3 || T * 18 & 1 ? q.lip : '#3a1526'); g.restore(); } }
  const V = (f, x, y, sc, r = 0) => { g.save(); g.translate(x, y - 80 * sc); g.rotate(r); g.translate(0, 80 * sc); Sprites.villain(g, q.id, f, 0, 0, sc); g.restore(); };
  if (t < .85) V(t < .3 ? 0 : 3, X + (t > .3 ? Math.sin(T * 60) * 3 : 0), 240, 1.5);
  else if (t < 1.25) { const u = (t - .85) / .4; V(4, X + (hx - X) * u, 240 + (GY - 240) * u * u, 1.5, -u * .5); }
  else if (t < 3.13) {
    const j = t >= 2.95 ? Math.sin(T * 120) * 5 : 0; g.globalAlpha = .45; g.fillStyle = '#000'; g.beginPath(); g.ellipse(hx, GY + 4, 52, 7, 0, 0, TAU); g.fill(); g.globalAlpha = 1;
    V(t < 1.85 ? 3 : t < 2.95 ? 0 : 3, hx + j, GY + 2, 1.5, t < 1.85 ? -.22 : t < 2.95 ? Math.sin(T * 5) * .05 : .16);
    if (t < 2.95) for (let i = 0; i < 4; i++) { const a = T * 5 + i * TAU / 4; star(hx + Math.cos(a) * 46, GY - 176 + Math.sin(a) * 11, 8, 5, '#ffc93c', T * 3); }
  }
  else { const u = t - 3.13; if (u < .95) V(3, hx + u * 470, GY - u * 560 + u * u * 120, 1.5 * Math.max(.12, 1 - u * .95), u * 11); else if (u < 1.5) { const k = Math.sin((u - .95) / .55 * Math.PI); star(hx + 446, GY - 425, 34 * k, 4, '#fff', T); star(hx + 446, GY - 425, 18 * k, 4, '#7de8ff', -T); } }
  for (const p of s.par) if (t > 3) junk(s.z, p.x - cam, p.y, p.s, p.r);
}
function sceneFront() { const s = SC, t = s.t, hx = s.m + 300 - cam; if (t > 2.95 && t < 3.5) { const k = Math.min(1, (t - 2.95) * 14); g.globalAlpha = Math.min(1, (3.5 - t) * 5); star(hx + 26, GY - 186, 88 * k, 11, '#12060d', .2); star(hx + 26, GY - 186, 79 * k, 11, '#ff4d6a', .2); star(hx + 26, GY - 186, 59 * k, 11, '#ffc93c', .35); Tx('POW!', hx + 26, GY - 186, 54 * k, '#fff', 'center'); g.globalAlpha = 1; } }
const zoomOf = () => SC ? 1 + .2 * ez((SC.t - .55) / .5) * (1 - ez((SC.t - 3.7) / .8)) + (SC.t > 2.95 ? .12 * Math.max(0, 1 - (SC.t - 2.95) * 2.2) : 0) : 1;
function sceneHud() {
  const t = SC.t, e = Math.min(ez(t / .4), ez((SP - t) / .4)), b = 46 * e, q = Z[SC.z], next = Z[SC.z + 1]; R(0, 0, W, b, '#050208'); R(0, H - b, W, b, '#050208');
  const cap = (a, z, u, v, c) => { if (t > a && t < z) { g.globalAlpha = Math.min(1, (t - a) * 6, (z - t) * 6); Tx(u, W / 2, 96, 66, c, 'center'); Tx(v, W / 2, 142, 30, '#f9ead0', 'center'); g.globalAlpha = 1; } };
  cap(1.35, 2.5, q.alias, q.down, '#fff'); cap(3.55, SP - .1, q.ko, next ? 'Next up: ' + next.alias : 'All six down. Run for the Brax Lab!', '#ffc93c');
}

// ---- drawing -----------------------------------------------------------
const R = (x, y, w, h, c) => { g.fillStyle = c; g.fillRect(x, y, w, h); }, rnd = n => { const s = Math.sin(n * 127.1) * 43758.5; return s - Math.floor(s); };
const FONT = '"Jersey 10",Impact,sans-serif';
const Tx = (s, x, y, z, c = '#f9ead0', al = 'left', o = '#12060d') => { g.font = z + 'px ' + FONT; g.textAlign = al; g.textBaseline = 'middle'; if (o) { g.strokeStyle = o; g.lineWidth = Math.max(3, z / 8); g.lineJoin = 'round'; g.strokeText(s, x, y); } g.fillStyle = c; g.fillText(s, x, y); };
const LOGO = new Path2D('M31.78 0H0V139H31.78V123.1L47.67 139H83.42L99.3 123.1V55.6L83.42 39.7H47.67L31.78 55.6V0ZM67.5 71.5V107.2H31.8V71.5H67.5Z');
const CO = [...Array(8)].map((_, i) => {
  const c = document.createElement('canvas'); c.width = c.height = 60; const q = c.getContext('2d'), s = Math.max(.14, Math.abs(Math.cos(i / 8 * Math.PI))); q.translate(30, 30); q.scale(s, 1);
  const d = (r, f) => { q.beginPath(); q.arc(0, 0, r, 0, TAU); q.fillStyle = f; q.fill(); }; d(28, '#3b1a05'); d(25, '#e08a12'); d(22, '#ffc93c');
  q.beginPath(); q.arc(0, 0, 18, Math.PI * .8, Math.PI * 1.75); q.strokeStyle = '#fff2b8'; q.lineWidth = 4; q.stroke(); q.scale(.185, .185); q.translate(-50, -74); q.fillStyle = '#6b3404'; q.fill(LOGO, 'evenodd'); return c;
});
const coinAt = (x, y, r = 15, k = 0) => g.drawImage(CO[Math.floor(T * 10 + k) & 7], x - r, y - r, r * 2, r * 2);
const sheet = (w, h, f) => { const c = document.createElement('canvas'); c.width = w * 2; c.height = h * 2; const q = c.getContext('2d'); q.scale(2, 2); f(q); return c; };
const line = (q, p, c, w, b = 0) => { q.save(); q.strokeStyle = c; q.lineWidth = w; q.lineJoin = 'round'; if (b) { q.shadowColor = '#ff1f48'; q.shadowBlur = b * 2; } q.beginPath(); p.forEach(([x, y], i) => i ? q.lineTo(x, y) : q.moveTo(x, y)); q.stroke(); q.restore(); };
const pol = (q, p, f) => { q.fillStyle = f; q.beginPath(); p.forEach(([x, y], i) => i ? q.lineTo(x, y) : q.moveTo(x, y)); q.fill(); };
const lg = (q, x, y, X, Y, ...s) => { const l = q.createLinearGradient(x, y, X, Y); s.forEach((c, i) => l.addColorStop(i / (s.length - 1), c)); return l; };
// one wall bay: slanted steel frame, three neon tubes with bent ends, light pooling on the plinth
const BAY = sheet(460, 420, q => {
  pol(q, [[60, 0], [400, 0], [400, 300], [440, 400], [20, 400], [60, 300]], lg(q, 0, 0, 0, 400, '#06040b', '#0b0712', '#16060e'));
  const r = q.createRadialGradient(230, 170, 20, 230, 170, 210); r.addColorStop(0, '#7a0f2c66'); r.addColorStop(1, '#7a0f2c00'); q.fillStyle = r; q.fillRect(20, 0, 420, 400);
  pol(q, [[104, 36], [356, 36], [370, 60], [370, 262], [340, 292], [120, 292], [90, 262], [90, 60]], '#050308');
  for (let i = 0; i < 3; i++) { const x = 138 + i * 76, p = [[x + 22, 62], [x, 84], [x, 238], [x + 30, 268]]; line(q, p, '#ff2f55', 7, 16); line(q, p, '#ff6f8a', 4, 6); line(q, p, '#ffd9e0', 1.5); line(q, [[x + 9, 90], [x + 9, 234]], '#7d86d6', 3); }
  for (const m of [1, -1]) { q.save(); if (m < 0) { q.translate(460, 0); q.scale(-1, 1); } pol(q, [[44, 0], [64, 0], [64, 296], [26, 400], [0, 400], [44, 292]], lg(q, 0, 0, 66, 0, '#1a1c38', '#8c95e0', '#23254a')); line(q, [[64, 0], [64, 296], [26, 400]], '#b9c0ff', 1.5); line(q, [[70, 300], [34, 398]], '#4a51a0', 3); q.restore(); }
  pol(q, [[66, 300], [394, 300], [430, 400], [30, 400]], lg(q, 0, 300, 0, 400, '#10101f', '#34386e', '#1b0a16')); line(q, [[34, 397], [426, 397]], '#ff3b5c', 5, 14); line(q, [[34, 397], [426, 397]], '#ffc4ce', 1.5);
});
function back() {
  const X = W / 2;
  g.fillStyle = lg(g, 0, 0, 0, H, '#0c0c24', '#05040a', '#07050d', '#0a0a1c'); g.fillRect(0, 0, W, H);
  const q = g.createRadialGradient(X, 330, 20, X, 330, 430); q.addColorStop(0, '#2a2f7a88'); q.addColorStop(1, '#2a2f7a00'); g.fillStyle = q; g.fillRect(0, 0, W, H);
  g.imageSmoothingEnabled = true;
  const row = (par, s, y, sp, a) => { g.globalAlpha = a; const o = cam * par; for (let k = Math.floor(o / sp) - 1; k * sp - o < W + 60; k++) g.drawImage(BAY, k * sp - o, y + cy * par, 460 * s, 420 * s); g.globalAlpha = 1; };
  row(.13, .44, 168, 250, .5); g.fillStyle = '#07061299'; g.fillRect(0, 0, W, 360);
  // ceiling beams running to the vanishing point
  const o1 = cam * .3, c0 = cy * .3; pol(g, [[0, -10], [W, -10], [W, 92 + c0], [X + 260, 150 + c0], [X - 260, 150 + c0], [0, 92 + c0]], lg(g, 0, 0, 0, 150, '#1d1f48', '#0b0a1a'));
  for (let k = Math.floor((o1 - 900) / 150); k * 150 - o1 < W + 900; k++) { const x = k * 150 - o1, xf = X + (x - X) * .5; line(g, [[x, -10], [xf, 150 + c0]], '#04030a', 9); line(g, [[x + 7, -10], [xf + 4, 150 + c0]], '#363b7c', 1.5); if (k % 2) continue; for (const [t, w] of [[.2, 54], [.55, 36], [.85, 24]]) { const bx = x + 75 + (X - x - 75) * .5 * t, by = -10 + (160 + c0) * t; line(g, [[bx - w / 2, by], [bx + w / 2, by]], '#ff6f8a', 3); g.globalAlpha = .25; line(g, [[bx - w / 2, by], [bx + w / 2, by]], '#ff2f55', 11); g.globalAlpha = 1; } }
  row(.36, .82, 42, 470, 1);
  // blue steel floor tiles, with red cracked bays at intervals
  const hz = 366 + cy * .4, fl = GY + 20; pol(g, [[0, hz], [W, hz], [W, H], [0, H]], lg(g, 0, hz, 0, fl, '#191b40', '#5f68b8'));
  const o2 = cam, F = x => X + (x - X) * .46; for (let k = Math.floor((o2 - 700) / 96); k * 96 - o2 < W + 700; k++) { const x = k * 96 - o2; if ((k % 10 + 10) % 10 < 4) pol(g, [[F(x), hz], [F(x + 96), hz], [x + 96, fl], [x, fl]], lg(g, 0, hz, 0, fl, '#1d0610', '#7a1228')); line(g, [[F(x), hz], [x, fl]], '#0a0a1e', 2.5); }
  for (const t of [.16, .42, .74]) R(0, hz + (fl - hz) * t, W, 2, '#0a0a1e');
  const sh = g.createRadialGradient(X, hz + 30, 30, X, hz + 30, 520); sh.addColorStop(0, '#05040a00'); sh.addColorStop(1, '#05040ad8'); g.fillStyle = sh; g.fillRect(0, hz - 4, W, H);
  R(0, hz - 2, W, 3, '#0a0a1e'); g.imageSmoothingEnabled = false;
}
// ---- devices -----------------------------------------------------------
const rr = (q, x, y, w, h, r, f, s, lw = 2) => { q.beginPath(); q.roundRect(x, y, w, h, r); if (f) { q.fillStyle = f; q.fill(); } if (s) { q.strokeStyle = s; q.lineWidth = lw; q.stroke(); } };
const WORD = new Path2D('M31.7788 0H0V139H31.7788V123.114L47.6682 139H83.4193L99.3088 123.114V55.6L83.4193 39.7143H47.6682L31.7788 55.6V0ZM67.53 71.4857V107.229H31.7788V71.4857H67.53ZM188.687 39.7143H168.825L152.935 55.6V39.7143H121.157V139H152.935V71.4857H188.687V39.7143ZM299.912 39.7143H268.134V55.6L252.244 39.7143H216.493L200.604 55.6V123.114L216.493 139H252.244L268.134 123.114V139H299.912V39.7143ZM232.382 107.229V71.4857H268.134V107.229H232.382ZM431 39.7143H395.116L377.241 73.4714H365.589L347.978 39.7143H311.829L338.179 89.3571L311.829 139H347.713L365.589 105.243H377.241L394.852 139H431L404.65 89.3571L431 39.7143Z');
const word = (q, x, y, w, c) => { q.save(); q.translate(x, y); q.scale(w / 431, w / 431); q.fillStyle = c; q.fill(WORD, 'evenodd'); q.restore(); };
const txt = (q, s, x, y, z, c) => { q.font = z + 'px ' + FONT; q.textAlign = 'left'; q.textBaseline = 'middle'; q.fillStyle = c; q.fillText(s, x, y); };
const screw = (q, x, y) => { rr(q, x - 4, y - 4, 8, 8, 4, '#9aa0b4', '#0a0910', 1.5); line(q, [[x - 2, y], [x + 2, y]], '#2a2c38', 1.5); };
const board = (q, x, y, w, h, s) => { for (let i = 0; i < w * h / 260; i++) { const a = x + rnd(i + s) * w, b = y + rnd(i + s + 50) * h, l = 4 + rnd(i + s + 9) * 16; q.fillStyle = ['#4a5068', '#6b7290', '#363b50', '#8a6a3a'][i % 4]; q.fillRect(Math.min(a, x + w - l), Math.min(b, y + h - 5), l, 2 + rnd(i + s + 3) * 5); } };
const DEV = {}, DEF = {slate: [449, 290, '#ff6a45'], brax3: [440, 206, '#7de8ff'], post: [132, 150, '#ffd65a'], wink: [130, 210, '#c6ff00']};
function devices() {
  for (const up of [0, 1]) {
    const A = up ? 187 : 26, B = up ? 26 : 300, S = up ? 158 : 272;
    DEV[up ? 'slateUp' : 'slate'] = sheet(449, 290, q => {
      rr(q, 1.5, 1.5, 446, 287, 15, lg(q, 0, 0, 0, 290, '#6a7086', '#2c2f3c'), '#07060c', 3); rr(q, 12, 12, 425, 266, 8, '#23252f', '#0d0c14', 2);
      rr(q, A, 24, 236, 200, 5, lg(q, 0, 26, 0, 222, '#474c5e', '#2a2d39'), '#0d0c14', 2.5); word(q, A + (up ? 112 : 22), 34, 104, '#dfe4f5'); txt(q, 'open_slate', A + (up ? 112 : 22), 88, 31, '#ff8a68');
      rr(q, S, 40, 18, 46, 8, '#12121a', '#6b7290', 1.5); rr(q, S + 3, 43, 12, 22, 5, '#b4bacb'); rr(q, B, 24, 124, 200, 5, '#14151e', '#4d5266', 2); board(q, B + 8, 32, 108, 184, 3); rr(q, B + 18, 50, 62, 62, 2, '#777e98', '#0d0c14', 2); line(q, [[B + 49, 50], [B + 49, 112]], '#4a5068', 1.5); line(q, [[B + 18, 81], [B + 80, 81]], '#4a5068', 1.5); rr(q, B + 12, 166, 100, 22, 2, '#0f1a2a', '#6b7290', 1.5); txt(q, 'M.2 SSD', B + 30, 177, 17, '#dfe4f5');
      for (const x of [18, 225, 431]) for (const y of [18, 236]) screw(q, x, y);
    });
  }
  DEV.brax3 = sheet(440, 206, q => {
    rr(q, 1.5, 1.5, 437, 203, 30, lg(q, 0, 0, 0, 206, '#62687c', '#262833'), '#07060c', 3); rr(q, 9, 9, 422, 188, 24, '#15161f', '#383c4c', 2);
    rr(q, 22, 22, 120, 164, 16, '#1f222d', '#4d5266', 1.5); board(q, 66, 32, 68, 144, 21); for (const y of [62, 136]) { rr(q, 22, y - 32, 64, 64, 32, '#08080d', '#7b829c', 3); rr(q, 38, y - 16, 32, 32, 16, '#1b2a44', '#3f6fb0', 2); rr(q, 46, y - 9, 8, 8, 4, '#cfe6ff'); }
    rr(q, 154, 24, 222, 158, 8, '#1b1d27', '#4d5266', 2); word(q, 166, 30, 100, '#f4f6ff'); txt(q, 'BraX3', 168, 84, 36, '#7de8ff'); rr(q, 386, 30, 34, 146, 10, '#2a2d39');
  });
  DEV.post = sheet(132, 150, q => {
    rr(q, 1.5, 1.5, 129, 147, 24, lg(q, 0, 0, 0, 150, '#d8d0c4', '#857d78'), '#07060c', 3); rr(q, 9, 9, 114, 132, 18, lg(q, 0, 0, 0, 150, '#b9b0a6', '#8b827c'));
    rr(q, 16, 16, 42, 42, 21, '#14141c', '#efe8dc', 3); rr(q, 27, 27, 20, 20, 10, '#2c5f9c', '#7db4ee', 1.5); rr(q, 66, 26, 8, 8, 4, '#fff3c0'); txt(q, 'Posthuman', 18, 76, 24, '#17141c'); txt(q, '00', 82, 42, 38, '#17141c'); rr(q, 0, 30, 6, 26, 2, '#ffd65a', '#07060c', 1.5);
  });
  DEV.wink = sheet(130, 210, q => {
    rr(q, 1.5, 1.5, 127, 207, 10, lg(q, 0, 0, 130, 0, '#70758a', '#343744'), '#07060c', 3); rr(q, 8, 9, 114, 118, 5, '#06070c', '#4d5266', 1.5); pol(q, [[70, 10], [108, 10], [52, 126], [14, 126]], '#12151f'); word(q, 34, 40, 62, '#d4d9ea'); txt(q, 'Wink', 42, 88, 32, '#c6ff00');
    line(q, [[3, 133], [127, 133]], '#07060c', 2.5); for (let r = 0; r < 4; r++) for (let c = 0; c < 8; c++) { rr(q, 9 + c * 14.2, 139 + r * 16, 12.2, 13, 2, '#1a1c26', '#565c74', 1); if (r < 3) rr(q, 13 + c * 14.2, 143 + r * 16, 4, 4, 0, '#aab0c8'); } rr(q, -2, 34, 7, 34, 1, '#c6ff00', '#07060c', 1.5);
  });
}
function device(s) {
  const x = s.a - cam, w = s.b - s.a; if (x > W + 20 || x + w < -20) return; const d = DEF[s.d], L = s.y2 == null ? w : Math.hypot(w, s.y2 - s.y), an = s.y2 == null ? 0 : Math.atan2(s.y2 - s.y, w);
  g.save(); g.imageSmoothingEnabled = true; g.translate(x, s.y); g.rotate(an); g.drawImage(DEV[s.d == 'slate' && s.y2 < s.y ? 'slateUp' : s.d], 0, 0, L, d[1] * L / d[0]); g.globalAlpha = .3; R(6, -5, L - 12, 9, d[2]); g.globalAlpha = 1; R(6, -1, L - 12, 3.5, d[2]); g.restore(); g.imageSmoothingEnabled = false;
}
function ground(s) {
  const a = s.a - cam, b = Math.min(s.b - cam, W + 60); if (a > W || b < 0) return; const x = Math.max(a, -60), w = b - x;
  if (s.p) { rr(g, a - 2, s.y - 1, w + 4, 26, 11, lg(g, 0, s.y, 0, s.y + 24, '#777e98', '#23252f'), '#07060c', 3); R(a + 8, s.y, w - 16, 3, '#7de8ff'); R(a + 22, s.y + 10, 26, 6, '#12121a'); R(a + 54, s.y + 10, 12, 6, '#12121a'); Tx('BraX3', a + w - 34, s.y + 14, 17, '#e8ecff', 'center'); for (let i = 0; i < 3; i++) { g.globalAlpha = .6 - i * .18; R(a + w / 2 - 22 + i * 5, s.y + 30 + i * 8, 44 - i * 10, 5, N); } g.globalAlpha = 1; return; }
  R(x, s.y, w, H, '#0a0810'); g.fillStyle = lg(g, 0, s.y, 0, s.y + 110, '#3a0c1a', '#0a0810'); g.fillRect(x, s.y + 22, w, 100);
  R(x, s.y, w, 15, '#3b4080'); R(x, s.y, w, 4, '#b4bcff'); R(x, s.y + 15, w, 7, '#12060d'); g.globalAlpha = .3; R(x, s.y + 13, w, 14, N); g.globalAlpha = 1; R(x, s.y + 18, w, 4, '#ff5d78');
  for (let m = Math.floor((x + cam) / 64); m * 64 - cam < b; m++) { const px = m * 64 - cam, r = rnd(m); if (px < x || px + 52 > b) continue; R(px, s.y + 4, 2, 11, '#14153a'); const X = px + 6, Y = s.y + 44 + r * 18; line(g, [[X, Y], [X + 14, Y - 9], [X + 34, Y - 9], [X + 46, Y + 2], [X + 46, Y + 16]], '#5a1526', 2); if (r > .5) line(g, [[X + 14, Y - 9], [X + 8, Y + 22], [X + 24, Y + 34]], '#3a0f1c', 2); }
  if (a > -60) { R(a - 2, s.y, 5, H, '#ff5d78'); R(a - 1, s.y, 12, 15, '#8b93e0'); } if (s.b - cam < W) R(b - 3, s.y, 5, H, '#ff5d78');
}
function voids() {
  const m = G.filter(s => !s.p && !s.d);
  for (let i = 1; i < m.length; i++) {
    const a = m[i - 1].b - cam, w = m[i].a - m[i - 1].b; if (a > W || a + w < 0) continue; g.fillStyle = lg(g, 0, GY - 8, 0, H, '#05030a00', '#05030a', '#4a0a1c'); g.fillRect(a, GY - 8, w, H);
    for (let k = 0; k < w / 22; k++) { const x = a + k * 22, y = H - 26 - rnd(k + i) * 20; pol(g, [[x, H + 80], [x + 11, y], [x + 22, H + 80]], '#12060d'); line(g, [[x, H + 80], [x + 11, y], [x + 22, H + 80]], N, 1.5); }
  }
}
// ---- hazards -----------------------------------------------------------
// Each boss throws his own things. Atlas items are [cell, width, height] in the signature-shots atlas;
// PrimeTimeBoss's parcels (an invented courier brand) and The Rocket Man's unbranded cars are drawn here.
const IT = {dialog: [6, 34, 23], bsod: [14, 38, 27], tokens: [7, 34, 25], cpu: [8, 32, 25], like: [9, 31, 25], dislike: [10, 31, 25], rocket: [12, 40, 25], brax3: [1, 19, 32]};
const SKIN = {
  bill: {a: IT.dialog, b: IT.bsod, dust: '#8fc0ff'},     // pop-up windows; blue screens for towers
  mark: {a: IT.like, b: IT.dislike, dust: '#aab2ff'},    // likes fly high, dislikes skim low
  sam: {a: IT.tokens, b: IT.tokens, dust: '#7de8d8'},
  jensen: {a: IT.cpu, b: IT.cpu, dust: '#b9ec7a'},
  jeff: {dust: '#d9985a'},
  elon: {dust: '#ff8a5c'}
};
// an atlas item, `h` world units tall, centred on (x, y)
const it = (item, x, y, h, turn = 0, flip = 0) => Sprites.shot(g, item, x, y, h / item[2], T, flip, turn);
const PAR = sheet(64, 52, q => {
  rr(q, 1.5, 1.5, 61, 49, 3, lg(q, 0, 0, 0, 52, '#dda164', '#a9652f'), '#1a0a05', 3); q.fillStyle = '#f0bd82'; q.fillRect(4, 4, 56, 4); q.fillStyle = '#12a596'; q.fillRect(3, 11, 58, 9); q.fillStyle = '#0c7a70'; q.fillRect(3, 18, 58, 2);
  q.strokeStyle = '#3a1a08'; q.lineWidth = 2.4; q.beginPath(); q.arc(46, 35, 8, 0, TAU); q.moveTo(46, 35); q.lineTo(46, 30); q.moveTo(46, 35); q.lineTo(50, 37); q.moveTo(43, 25); q.lineTo(49, 25); q.stroke(); for (const [x, y, w] of [[27, 30, 8], [23, 35, 12], [27, 40, 8]]) { q.fillStyle = '#3a1a08'; q.fillRect(x, y, w, 2.4); }
});
const parcel = (x, y, s = 1, a = 0) => { g.save(); g.translate(x, y); g.rotate(a); g.imageSmoothingEnabled = true; g.drawImage(PAR, -32 * s, -26 * s, 64 * s, 52 * s); g.font = 12 * s + 'px ' + FONT; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#fff'; g.fillText('BOXRUSH', 0, -10.3 * s); g.restore(); g.imageSmoothingEnabled = false; };
const CAR = ['#d8283c', '#e9ecf5', '#3f66d8', '#5b6072'].map(c => sheet(128, 50, q => {
  q.beginPath(); q.moveTo(4, 38); q.quadraticCurveTo(2, 26, 16, 23); q.lineTo(36, 19); q.quadraticCurveTo(54, 4, 76, 5); q.quadraticCurveTo(98, 6, 112, 20); q.quadraticCurveTo(126, 22, 124, 38); q.closePath(); q.fillStyle = lg(q, 0, 4, 0, 40, '#ffffff', c, c, '#16121c'); q.fill(); q.strokeStyle = '#07060c'; q.lineWidth = 3; q.stroke();
  pol(q, [[42, 20], [58, 10], [72, 9], [72, 20]], '#10182e'); pol(q, [[76, 9], [92, 12], [104, 20], [76, 20]], '#10182e'); line(q, [[48, 18], [60, 11]], '#8fb4ff', 2); line(q, [[10, 30], [118, 30]], '#00000044', 2); pol(q, [[5, 26], [20, 24], [14, 30], [5, 31]], '#fff8cf'); pol(q, [[116, 24], [124, 25], [124, 31], [114, 29]], '#ff3b4e');
  for (const x of [28, 98]) { rr(q, x - 11, 27, 22, 22, 11, '#0b0a10', '#07060c', 2); rr(q, x - 6, 32, 12, 12, 6, '#b4bacb'); line(q, [[x - 5, 38], [x + 5, 38]], '#3a3e4e', 2); line(q, [[x, 33], [x, 43]], '#3a3e4e', 2); }
}));
const car = (i, x, y, fl, s = 1) => { g.save(); g.translate(x, y); if (fl) g.scale(-1, 1); g.imageSmoothingEnabled = true; g.drawImage(CAR[i & 3], -64 * s, -48 * s, 128 * s, 50 * s); g.restore(); g.imageSmoothingEnabled = false; };
// what flies out of a boss when he is knocked out
const junk = (z, x, y, s, r) => { const k = SKIN[Z[z].id]; if (k.a) it(k.a, x, y, 46 * s, r); else if (Z[z].id == 'elon') it(IT.rocket, x, y, 40 * s, r); else parcel(x, y, s, r); };
function giftBox(x, y, s, o = 0, off = 0) {
  g.save(); g.translate(x, y); g.scale(s, s); const c = off ? ['#3a3444', '#5a5266', '#6f667c'] : ['#8e1d43', '#ffc93c', '#d23a66'];
  if (o) for (let i = 0; i < 10; i++) { g.save(); g.rotate(i / 10 * TAU + T * .5); g.globalAlpha = .35 * Math.min(1, o * 2); pol(g, [[0, 0], [-7, -68], [7, -68]], '#ffe99a'); g.restore(); }
  rr(g, -30, -18, 60, 44, 3, lg(g, 0, -18, 0, 26, c[2], c[0]), '#12060d', 3); R(-6, -18, 12, 44, c[1]); const l = Math.min(1, o * 2); g.translate(l * 34, -l * 34); g.rotate(l * .7); rr(g, -34, -32, 68, 16, 3, c[2], '#12060d', 3); R(-6, -31, 12, 14, c[1]); g.strokeStyle = c[1]; g.lineWidth = 5; g.beginPath(); g.ellipse(-11, -39, 10, 6, .5, 0, TAU); g.ellipse(11, -39, 10, 6, -.5, 0, TAU); g.stroke(); g.restore();
}
const alertAt = (x, y) => { if (T * 8 & 1) { R(x - 19, y - 19, 38, 38, '#12060d'); R(x - 16, y - 16, 32, 32, '#ff3b4e'); Tx('!', x, y, 34, '#fff', 'center', 0); } };
const flame = (x, y, s, b) => { for (let j = 0; j < 8; j++) { g.globalAlpha = .55 - j * .065; R(x + s * j * 13, y - 5 - j + b * .3, 13, 10 + j * 2, j < 2 ? '#ffe08a' : '#ff7a3c'); } g.globalAlpha = 1; };
const streak = (x, y, c) => { for (let j = 0; j < 5; j++) { g.globalAlpha = .5 - j * .09; R(x + j * 15, y - 8 + j * 1.5 + Math.sin(T * 30 + j) * 2, 12, 16 - j * 3, c); } g.globalAlpha = 1; };
// oncoming cars announce themselves: light spills in from the right, flashes twice, then grows until the car arrives
const CS = 1.5, glow = (x, y, r, a) => { const q = g.createRadialGradient(x, y, 0, x, y, r * 3); q.addColorStop(0, '#fffdf0'); q.addColorStop(.16, '#fff3b8'); q.addColorStop(.4, '#ffe99a66'); q.addColorStop(1, '#ffe99a00'); g.save(); g.globalAlpha = a; g.globalCompositeOperation = 'lighter'; g.fillStyle = q; g.fillRect(x - r * 3, y - r * 3, r * 6, r * 6); g.restore(); };
function beams(o, d) {
  const X = ox(o) - cam - 58 * CS, on = X < W + 4, x = Math.min(X, W + 4), y = GY - 21 * CS, u = Math.min(1, (920 - d) / 420), wink = on || d < 700 || (d > 860 ? 1 : d > 820 ? .15 : d > 770 ? 1 : .15), a = (on ? .75 : .25 + .6 * u) * wink, L = 180 + 300 * u;
  const q = g.createLinearGradient(x, 0, x - L, 0); q.addColorStop(0, '#fff6cc'); q.addColorStop(.35, '#ffeaa088'); q.addColorStop(1, '#ffeaa000'); g.save(); g.globalCompositeOperation = 'lighter'; g.globalAlpha = a * .6; pol(g, [[x, y - 7], [x - L, y - 62 - 30 * u], [x - L, GY + 12], [x, GY - 4]], q); g.globalAlpha = a * .5; pol(g, [[x, GY - 2], [x - L, GY - 2], [x - L * .9, GY + 16], [x, GY + 16]], q); g.restore(); if (!on) glow(W + 2, y, 40 + 46 * u, a);
}
function ob(o) {
  const d = o.x - P.x, id = Z[o.z].id, k = SKIN[id];
  if (o.t == 'car' && d > 0 && d < 920 && !o.dead) beams(o, d);
  if (/high|low/.test(o.t) && d > 400 && d < 640) alertAt(W - 33, o.t == 'high' ? GY - 87 : GY - 26);
  const x = ox(o) - cam; if (x < -150 || x > W + 150 || o.dead) return; const bob = Math.sin(T * 6 + o.s) * 4;
  switch (o.t) {
    case 'box': case 'nose': {
      const f = o.f || 0, dy = -(1 - f * f) * 480;
      if (f < 1) { g.globalAlpha = .25 + f * .4; g.fillStyle = o.t == 'nose' ? '#ff3b4e' : '#000'; g.beginPath(); g.ellipse(x, GY + 3, 46 * f + 8, 6, 0, 0, TAU); g.fill(); g.globalAlpha = 1; }
      if (o.t == 'box') { if (k.a) { it(k.a, x, GY - 21 + dy, 42); it(k.a, x + 3, GY - 59 + dy, 34, .05); } else { parcel(x, GY - 20 + dy, .84); parcel(x + 3, GY - 57 + dy, .66, .05); } }
      else {
        g.save(); g.translate(x, GY - 36 + dy); g.rotate(Math.PI / 2 + .12); Sprites.shot(g, k.b || IT.rocket, 0, 0, 2.1, T); g.restore();
        if (f < 1) for (let j = 0; j < 6; j++) { g.globalAlpha = .5 - j * .08; R(x - 8, GY - 84 + dy - j * 13, 16, 12, j < 2 ? '#ffe08a' : '#ff7a3c'); } else for (let j = 0; j < 4; j++) { g.globalAlpha = .3 - j * .06; R(x - 10 + Math.sin(T * 3 + j) * 6, GY - 92 - j * 16 - (T * 30 % 16), 20, 12, '#9aa0b4'); } g.globalAlpha = 1;
      }
      break;
    }
    case 'toss': {
      const u = 1 - clamp(d / 430), v = Math.min(1, u / .72), y = u < .72 ? 165 + (GY - 25 - 165) * v - Math.sin(v * Math.PI) * 95 * (1 - v * .4) : GY - 25 - Math.abs(Math.sin((u - .72) / .28 * Math.PI * 2)) * 16 * (1 - u);
      if (d > 450) break; g.globalAlpha = .4; g.fillStyle = '#000'; g.beginPath(); g.ellipse(x, GY + 3, 14 + 22 * v, 5, 0, 0, TAU); g.fill(); g.globalAlpha = 1;
      const turn = u >= 1 ? 0 : -u * 9.42; if (k.a) it(k.a, x, y + 3, 42, turn); else parcel(x, y, .86, turn); break;
    }
    case 'roll': { const y = GY - 25 - Math.abs(Math.sin(x * .045)) * 7, turn = (x + cam) * .035; if (k.b) it(k.b, x, y + 3, 42, turn); else parcel(x, y, .8, turn); break; }
    case 'drone': {
      const y = GY - 118 + bob * .6; for (const s of [-1, 1]) { R(x + s * 25 - 2, y - 12, 4, 10, '#8b93e0'); g.globalAlpha = .55; R(x + s * 25 - 17 + (T * 30 & 1) * 4, y - 15, 34, 3, '#dfe4f5'); g.globalAlpha = 1; }
      rr(g, x - 30, y - 6, 60, 10, 5, '#4d5266', '#07060c', 2); R(x - 4, y - 3, 8, 4, '#ff3b4e'); line(g, [[x - 14, y + 4], [x - 14, y + 16]], '#8b93e0', 2); line(g, [[x + 14, y + 4], [x + 14, y + 16]], '#8b93e0', 2);
      if (k.a) it(k.a, x, y + 32, 34); else parcel(x, y + 32, .72); break;
    }
    case 'wall':
      if (id == 'elon') for (let i = 0; i < 8; i++) car(i + o.s, x + (i % 2 ? 5 : -5), GY - i * 44, i & 1, .94);
      else if (k.a) for (let i = 0; i < 10; i++) it(id == 'mark' && i & 1 ? k.a : k.b, x + (i % 3 - 1) * 5, GY - 23 - i * 46, 46, (i % 3 - 1) * .03);
      else for (let i = 0; i < 10; i++) parcel(x + (i % 3 - 1) * 5, GY - 25 - i * 47, .95, (i % 3 - 1) * .03);
      Tx('Dash', x, GY - 205, 40, '#ffc93c', 'center'); break;
    case 'high': case 'low': {
      const y = o.t == 'high' ? GY - 87 : GY - 21;
      if (id == 'elon') { flame(x + 38, y, 1, bob); Sprites.shot(g, IT.rocket, x, y, 1.8, T, 1); }
      else { const item = o.t == 'high' ? k.a : k.b; streak(x + 34, y, k.dust); it(item, x, y + bob * .3, 40, 0, 1); }
      break;
    }
    case 'car': car(o.s, x, GY + bob * .2, 0, CS); glow(x - 58 * CS, GY - 21 * CS, 30, 1);
  }
}
// The boss hovers ahead on his platform, winds up and throws as each hazard nears.
function boss(z) {
  if (SC || beaten[z]) return;
  const n = O.find(o => o.x > P.x - 40 && !o.dead && o.z == z), d = n ? n.x - P.x : 9999, f = d < 620 && d > 400 ? 1 : d <= 400 && d > 120 ? 2 : 0, lx = P.x - z * ZL, e = Math.min(clamp((lx - 150) / 260), clamp((ZL - 100 - lx) / 260)); if (e <= 0) return;
  const x = W - 112 + (1 - e * (2 - e)) * 260, y = 240 + Math.sin(T * 1.7) * 8, q = Z[z];
  g.save(); g.globalAlpha = .5; const r = g.createRadialGradient(x, y - 60, 10, x, y - 60, 150); r.addColorStop(0, q.lip + '99'); r.addColorStop(1, q.lip + '00'); g.fillStyle = r; g.fillRect(x - 160, y - 220, 320, 320); g.restore();
  Sprites.villain(g, q.id, f, x, y, 1.5);
  R(x - 66, y - 5, 132, 24, '#0a0409'); R(x - 63, y - 2, 126, 18, q.top); R(x - 63, y - 2, 126, 5, q.lip); R(x - 34, y + 19, 68, 9, '#0a0409'); for (let i = 0; i < 3; i++) { g.globalAlpha = .7 - i * .2; R(x - 26 + i * 3, y + 28 + i * 8 + Math.sin(T * 20 + i) * 2, 52 - i * 6, 7, q.lip); } g.globalAlpha = 1;
}
const pose = (f, x, y) => Sprites.hero(g, hero, f, x, y);
function player() {
  const x = P.x - cam, y = P.y; let f;
  if (SC) f = SC.f; else if (mode == 'win') f = 13; else if (P.hurt > 0) f = 12; else if (P.da > 0) f = 11; else if (P.sl > 0) f = 10; else if (P.cl) f = 14 + (Math.floor(T * 8) & 1); else if (P.surf) f = 10; else if (!P.on) f = P.vy < 60 ? 8 : 9; else f = Math.floor(P.ph * 13) & 7;
  const gl = g.createRadialGradient(x, y - 55, 10, x, y - 55, 150); gl.addColorStop(0, P.gh > 0 ? '#7dfff055' : '#c9cfff55'); gl.addColorStop(1, '#fff0'); g.fillStyle = gl; g.fillRect(x - 160, y - 210, 320, 320);
  const s = G.filter(s => P.x > s.a && P.x < s.b && sy(s, P.x) >= P.y - 3).sort((a, b) => sy(a, P.x) - sy(b, P.x))[0]; if (s && !P.surf && !P.cl) { const Y = sy(s, P.x); g.globalAlpha = .45; g.fillStyle = '#000'; g.beginPath(); g.ellipse(x, Y + 4, Math.max(12, 32 - (Y - y) * .12), 5, 0, 0, TAU); g.fill(); g.globalAlpha = 1; }
  if (P.da > 0 || SC && f == 11) for (let i = 3; i; i--) { g.globalAlpha = .13 * (4 - i); pose(11, x - i * 34, y + 1); }
  g.globalAlpha = P.inv > 0 && P.hurt <= 0 && (T * 14 & 1) ? .35 : P.gh > 0 ? .62 : 1;
  if (P.surf) { g.save(); g.imageSmoothingEnabled = true; g.translate(x, y); g.rotate(Math.atan2(P.on.y2 - P.on.y, P.on.b - P.on.a)); pose(f, 0, -1); g.restore(); g.imageSmoothingEnabled = false; } else pose(f, x, y); g.globalAlpha = 1;
  if (P.gh > 0) { g.strokeStyle = '#7dfff0'; g.lineWidth = 3; g.setLineDash([9, 7]); g.lineDashOffset = -T * 40; g.beginPath(); g.ellipse(x, y - 56, 46, 66, 0, 0, TAU); g.stroke(); g.setLineDash([]); }
}
function hud() {
  const z = zi(P.x);
  R(14, 12, 176, 62, '#12060de0'); coinAt(38, 34, 16); Tx(coins, 62, 35, 40, '#ffe08a'); R(22, 57, 134, 9, '#3a1526'); R(22, 57, 134 * Math.min(1, coins / GOAL), 9, gift ? '#39d6c4' : '#ffc93c'); giftBox(170, 56, .36, 0, !gift); if (!gift) Tx('/ ' + GOAL, 180, 36, 20, '#c9a98f', 'right');
  // the course: one segment per boss, lit in his colour as the runner gets through it
  const x0 = 226, w = 560, sw = w / NZ, mx = x0 + w * clamp(P.x / (NZ * ZL)); R(x0 - 4, 26, w + 8, 20, '#12060dcc');
  for (let i = 0; i < NZ; i++) { R(x0 + i * sw + 1, 30, sw - 2, 12, Z[i].top); R(x0 + i * sw + 1, 30, (sw - 2) * clamp(P.x / ZL - i), 12, Z[i].lip); }
  g.save(); g.beginPath(); g.arc(mx, 36, 17, 0, TAU); g.fillStyle = '#12060d'; g.fill(); g.beginPath(); g.arc(mx, 36, 14.5, 0, TAU); g.fillStyle = '#f9ead0'; g.fill(); g.clip(); g.imageSmoothingEnabled = true; const face = Sprites.portraits[hero]; if (face?.naturalWidth) g.drawImage(face, 18, 0, 116, 116, mx - 16, 20, 32, 32); g.restore(); g.imageSmoothingEnabled = false;
  if (lossT > 0 && endT == 0) { g.globalAlpha = Math.min(1, lossT * 2); Tx('-' + lost, P.x - cam, P.y - cy - 150 - (1.1 - lossT) * 34, 40, '#ff6f8a', 'center'); g.globalAlpha = 1; }
  if (flash > 0) { g.globalAlpha = Math.min(1, flash * 1.6); R(0, 0, W, H, '#e9fffb'); g.globalAlpha = 1; }
  const t = Math.ceil(tm), lo = tm <= 10 && mode == 'play'; R(W - 124, 12, 110, 46, lo && (T * 4 & 1) ? '#b3122e' : '#12060de0'); Tx(Math.floor(t / 60) + ':' + String(t % 60).padStart(2, '0'), W - 69, 36, 44, '#fff', 'center');
  if (P.gh > 0) { R(14, 80, 176, 24, '#12060dcc'); R(18, 84, 168 * P.gh / 5, 16, '#39d6c4'); Tx('Ghost mode', 102, 92, 19, '#fff', 'center'); }
  if (gT > 0 && endT == 0) { const a = Math.min(1, gT * 2, (3.2 - gT) * 5); g.globalAlpha = a; giftBox(W / 2 - 205, 168 + Math.sin(T * 9) * 4, .95); Tx('Mystery gift unlocked', W / 2 + 10, 160, 50, '#ffc93c', 'center'); g.globalAlpha = 1; }
  else if (card > 0 && endT == 0) { const a = Math.min(1, card * 2, (2.6 - card) * 4); g.globalAlpha = a; Tx(Z[z].alias, W / 2 - 50, 140, 62, '#fff', 'center'); Tx(lap > 1 ? 'Lap ' + lap + ': grab the coins you missed' : Z[z].say, W / 2 - 50, 184, 30, Z[z].lip, 'center'); g.globalAlpha = 1; }
}
function endCard() {
  R(0, 0, W, H, '#0a0409a8'); const x = W / 2; R(x - 290, 84, 580, 372, '#16070fee'); R(x - 290, 84, 580, 6, gift ? '#39d6c4' : N); Tx('Time is up', x, 134, 66, '#fff', 'center'); Tx(coins + ' of ' + ALL + ' Brax Coins', x, 186, 38, '#ffc93c', 'center');
  if (gift) {
    const s = opened ? 0 : Math.sin(T * 22) * (T * 1.2 % 1 < .35 ? 3 : 0); giftBox(x + s, opened ? 318 : 302, opened ? 1.5 : 1.6, opened);
    if (opened > .3) star(x, 262, 34 + Math.sin(T * 6) * 3, 5, '#ffc93c', T);
    Tx(!opened ? 'Mystery gift unlocked' : prize == 'none' ? 'Champion run!' : '', x, 374, 38, '#39d6c4', 'center');
    Tx(!opened ? 'Press Jump to open it' : prize == 'none' ? 'Press Start to run again' : '', x, 418, 28, '#f9ead0', 'center');
  }
  else { giftBox(x, 296, 1.4, 0, 1); Tx(GOAL - coins + ' more to unlock the Mystery gift', x, 370, 34, '#f9ead0', 'center'); Tx('Best ' + best + '. Press Start to run again', x, 418, 28, '#c9a98f', 'center'); }
}
function scene() {
  const z = zi(P.x); cam = P.x - 300 + co; const ty = Math.min(0, (P.y - 300) * .35); cy += (ty - cy) * .08;
  g.setTransform(2, 0, 0, 2, 0, 0); g.imageSmoothingEnabled = false; R(0, 0, W, H, '#0d0710');
  const zo = zoomOf(); if (zo > 1) { g.translate(480, 350); g.scale(zo, zo); g.translate(-480, -350); }
  back();
  g.save(); g.translate(shake ? Math.sin(T * 90) * shake * 18 : 0, -cy + (shake ? Math.cos(T * 70) * shake * 12 : 0));
  boss(z); for (const s of D) device(s); voids(); for (const s of G) if (!s.p && !s.d) ground(s);
  // a pillar marks where one boss's stretch ends and the next begins
  for (let i = 1; i < NZ; i++) { const X = i * ZL - cam; if (X > -80 && X < W + 80) { R(X - 22, -100, 44, GY + 100, '#0a0409'); g.globalAlpha = .3; R(X - 19, -100, 13, GY + 100, Z[i].lip); g.globalAlpha = 1; R(X - 15, -100, 5, GY + 100, Z[i].lip); R(X + 12, -100, 4, GY + 100, '#8b93e0'); } }
  for (const s of G) if (s.p) ground(s);
  const E = END + 120 - cam; if (E < W + 200) { R(E - 74, GY - 210, 148, 210, '#0a0409'); const d = g.createLinearGradient(0, GY - 200, 0, GY); d.addColorStop(0, '#39d6c4'); d.addColorStop(1, '#e9fffb'); g.fillStyle = d; g.fillRect(E - 62, GY - 198, 124, 198); R(E - 84, GY - 252, 168, 46, '#0a0409'); R(E - 80, GY - 248, 160, 38, '#8e1d43'); Tx('Brax Lab', E, GY - 228, 34, '#fff', 'center'); }
  for (const k of K) { const x = k.x - cam; if (!k.got && x > -20 && x < W + 20) coinAt(x, k.y + Math.sin(T * 3 + k.x) * 3, 15, k.x / 36); }
  for (const u of U) { const x = u.x - cam; if (!u.got && x > -40 && x < W + 40) { g.save(); g.shadowColor = '#7dfff0'; g.shadowBlur = 30; Sprites.shot(g, IT.brax3, x, u.y + Math.sin(T * 3) * 6, 1.7, T); g.restore(); Tx('BraX3', x, u.y - 44, 20, '#7dfff0', 'center'); } }
  for (const o of O) ob(o); if (SC) sceneArt(); player(); if (SC) sceneFront();
  for (const f of FX) { g.globalAlpha = f.l / f.m; R(f.x - cam - f.s / 2, f.y - f.s / 2, f.s, f.s, f.c); } g.globalAlpha = 1; g.restore();
  for (let i = 0; i < 34; i++) { const s = .3 + rnd(i) * .9, x = ((rnd(i + 50) * 1100 - cam * s * .6 - T * 12) % 1100 + 1100) % 1100 - 60, y = (rnd(i + 90) * H + Math.sin(T * .8 + i) * 18 - T * 8 * s % H + H) % H; g.globalAlpha = .2 + .4 * Math.abs(Math.sin(T + i)); R(x, y, s * 3, s * 3, i % 3 ? N : '#aab2ff'); } g.globalAlpha = 1;
  g.setTransform(2, 0, 0, 2, 0, 0);
  const v = g.createRadialGradient(W / 2, H / 2 - 20, 270, W / 2, H / 2, 620); v.addColorStop(0, '#05020800'); v.addColorStop(1, '#050208e8'); g.fillStyle = v; g.fillRect(0, 0, W, H);
  if (SC) { sceneHud(); if (flash > 0) { g.globalAlpha = Math.min(1, flash * 3); R(0, 0, W, H, '#fff'); g.globalAlpha = 1; } } else hud();
  if (pause && mode == 'play') R(0, 0, W, H, '#12060d99');
  if (endT > .7) endCard();
}

// ---- screens -----------------------------------------------------------
const pausePanel = $('pause-panel'), pauseButton = $('pz');
function syncUi() {
  document.body.dataset.screen = attract ? 'attract' : screen == 'select' ? 'select' : mode == 'play' ? 'play' : 'over';
  pausePanel.hidden = !(pause && mode == 'play');
  pauseButton.textContent = pause ? 'Resume' : 'Pause'; pauseButton.disabled = mode != 'play';
}
// Back to the start screen: the bot runs behind it as the runner being picked.
function toSelect() { attract = false; screen = 'select'; reset('demo', 420); ArcadeAudio.sync(false); syncUi(); Menu.open(); }
function start() {
  if (hooks.modal?.()) return;
  ArcadeAudio.start(); attract = false; screen = 'run'; Menu.close(); reset('play'); ArcadeAudio.sync(true); syncUi(); C.focus({preventScroll: true});
}
// Attract mode: the start screen steps aside and the bot plays a whole run with a random runner.
function setAttract(on) { if (on == attract) return; if (!on) return toSelect(); attract = true; screen = 'run'; Menu.close(); reset('demo'); syncUi(); }
function toggle() {
  if (mode != 'play') return; pause = !pause; ArcadeAudio.sync(!pause); syncUi();
  if (pause) $('resume').focus({preventScroll: true}); else C.focus({preventScroll: true});
}
// Opening the gift asks the cabinet for a spin of the prize wheel; away from a cabinet it is a champion's star.
function openGift() {
  if (!gift || opened) return; opened = .01; prize = 'pending'; ArcadeAudio.effect('shield'); ArcadeAudio.tone(400, .6, 'triangle', .1, 1600);
  const run = P;
  Promise.resolve(hooks.gift?.()).catch(() => false).then(won => { if (P === run && mode == 'win') prize = won ? 'wheel' : 'none'; });
}
// Any button on the end card: open the gift first, then back to the start screen.
function endAction() { if (endT < 1) return; if (gift && !opened) openGift(); else if (prize != 'pending' && prize != 'wheel') toSelect(); }
function press(n) {
  if (hooks.modal?.() || screen == 'select' || attract) return;
  if (mode == 'play') { if (!pause && !SC) A[n](); }
  else if (mode == 'win') endAction();
}

// ---- input -------------------------------------------------------------
// Old cabinets are wired for the fighter's keys, so those still work: J jumps, K and I dash, L and U slide.
const KEY = {Space: 'jump', ArrowUp: 'jump', KeyW: 'jump', KeyJ: 'jump', ArrowDown: 'slide', KeyS: 'slide', KeyL: 'slide', KeyU: 'slide', ArrowRight: 'dash', KeyD: 'dash', ShiftLeft: 'dash', KeyK: 'dash', KeyI: 'dash'};
const bindings = {pause: 'KeyP'};
addEventListener('keydown', e => {
  if (e.ctrlKey || e.metaKey || e.altKey || hooks.modal?.() || attract) return;
  ArcadeAudio.start();
  if (screen == 'select') { Menu.key(e, $('select')); return; }
  if (mode == 'play' && (e.code == bindings.pause || e.code == 'Escape')) { e.preventDefault(); if (!e.repeat) toggle(); return; }
  if (pause) { Menu.key(e, pausePanel); return; }
  const k = KEY[e.code] || (e.code == 'Enter' && mode == 'win' ? 'jump' : '');
  if (k) { e.preventDefault(); if (!e.repeat) press(k); }
});
addEventListener('keyup', e => { if (e.code == 'Space' && mode == 'play') e.preventDefault(); });
for (const [id, n] of [['bj', 'jump'], ['bs', 'slide'], ['bd', 'dash']]) { $(id).onpointerdown = e => { e.preventDefault(); ArcadeAudio.start(); press(n); }; $(id).onclick = e => { if (!e.detail) press(n); }; }
C.onpointerdown = () => { ArcadeAudio.start(); press('jump'); };
pauseButton.onclick = toggle; $('resume').onclick = toggle; $('quit').onclick = toSelect;
document.addEventListener('visibilitychange', () => { if (document.hidden && mode == 'play' && !pause) toggle(); });
for (const [id, i] of [['music-level', 0], ['effects-level', 1]]) $(id).addEventListener('input', () => ArcadeAudio.levels(...[0, 1].map(k => k == i ? $(id).value / 100 : NaN)));
ArcadeAudio.levels($('music-level').value / 100, $('effects-level').value / 100);
const fullScreen = $('cabinet-fullscreen');
if (!document.fullscreenEnabled) fullScreen.hidden = true;
fullScreen.onclick = () => (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen()).catch(() => {});
document.addEventListener('fullscreenchange', () => { fullScreen.textContent = document.fullscreenElement ? 'Exit full screen' : 'Full screen'; });

// Game controller: A jump, B slide, X or Y dash, stick and D-pad too, Start to begin or pause.
// On the start screen Start begins the run when it is released, so holding it can still open the staff menu.
let padWas = {}, startDown = 0;
function pollPad() {
  const pad = [...(navigator.getGamepads?.() || [])].find(Boolean);
  if (!pad || hooks.modal?.() || attract) { padWas = {}; startDown = 0; return; }
  const b = n => !!pad.buttons[n]?.pressed, ax = pad.axes;
  const now = {a: b(0), b: b(1), x: b(2) || b(3) || b(5) || b(7), lb: b(4) || b(6), up: b(12) || ax[1] < -.55, down: b(13) || ax[1] > .55, left: b(14) || ax[0] < -.55, right: b(15) || ax[0] > .55, start: b(9)};
  const tap = k => now[k] && !padWas[k], menu = screen == 'select' ? $('select') : pause ? pausePanel : null;
  if (Object.keys(now).some(tap)) ArcadeAudio.start();
  if (menu) {
    for (const [k, d] of [['up', [0, -1]], ['down', [0, 1]], ['left', [-1, 0]], ['right', [1, 0]]]) if (tap(k)) Menu.move(menu, ...d);
    if (tap('a')) Menu.confirm(menu);
    if (pause && (tap('start') || tap('b'))) toggle();
    if (screen == 'select') { if (tap('start')) startDown = performance.now(); if (!now.start && padWas.start && startDown && performance.now() - startDown < 700) Menu.go(); }
  }
  else if (mode == 'play') { if (tap('start')) toggle(); if (tap('a') || tap('up')) press('jump'); if (tap('b') || tap('down') || tap('lb')) press('slide'); if (tap('x') || tap('right')) press('dash'); }
  else if (mode == 'win' && ['a', 'b', 'x', 'start'].some(tap)) endAction();
  padWas = now;
}

// ---- go ----------------------------------------------------------------
Menu.onStart = start;
Menu.onHero = id => { if (mode == 'demo' && !attract) hero = id; };
Promise.all([Sprites.ready, document.fonts.load('30px "Jersey 10"').catch(() => 0)]).then(() => {
  devices(); reset('demo', 420); syncUi(); Menu.open();
  let last = 0, acc = 0;
  const loop = t => {
    if (window.__stop) return;
    const d = Math.min(.05, (t - last) / 1000 || 0); last = t; pollPad();
    if (!pause && !(still && mode == 'demo')) { acc += d; while (acc >= 1 / 120) { step(1 / 120); acc -= 1 / 120; } }
    scene(); requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
});

return {
  start, toSelect, attract: setAttract, hooks, bindings,
  playing: () => mode == 'play',
  state: () => attract ? 'attract' : screen == 'select' ? 'select' : mode == 'play' ? 'play' : 'over',
  // Automated checks only: drives the game without a display. Present only when the page is opened with ?test.
  test: !new URLSearchParams(location.search).has('test') ? undefined : {step, scene, reset, bot, A, press, pad: pollPad, get s() { return {x: P.x, y: P.y, hits: P.hits, lap, coins, n: K.length, mode, tm, gift, opened, prize, hero, zone: zi(P.x), beaten: beaten.filter(Boolean).length, scene: !!SC, END, ZL}; }, O: () => O, put(c, t) { coins = c; if (c >= GOAL) gift = 1; if (t != null) tm = t; }, set miss(v) { botMiss = v; }, set loss(v) { loss = v; }}
};
})();
