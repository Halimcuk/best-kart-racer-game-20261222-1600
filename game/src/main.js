// KAPUAS DAWN MARKET GP 1979 — original kart racer on the floating-market docks
// of the Kapuas river at 04:47. 8 racers, 3 laps, 12 turns, 6 items.
// Twist: lap 2 the tide lifts a bamboo bridge shortcut; lap 3 the market opens
// and trader carts roll across the dock as moving obstacles.
import { ITEMS, TOTAL_LAPS, lapFromProgress, isFinished, rankRacers, positionOf,
  driftTier, driftBoostSpeed, bridgeOpen, marketOpen, applyItem, hitTrap, formatTime, ordinal } from './logic.js';

const cv = document.getElementById('game'), ctx = cv.getContext('2d');
const statusEl = document.getElementById('status');
let W = 1280, H = 720;
function resize() { W = cv.width = innerWidth; H = cv.height = innerHeight; }
addEventListener('resize', resize); resize();

// ---------- deterministic scenery rng ----------
let seed = 1979;
const rnd = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
const rr = (a, b) => a + rnd() * (b - a);

// ---------- track: closed spline through 12 named turns ----------
const TURNS = [
  ['Dermaga Start', 300, 1150], ['Pasar Pisang', 850, 1250], ['Jembatan Bambu', 1450, 1180],
  ['Soto Corner', 1950, 950], ['Lantern Bend', 2150, 560], ['Kelotok Hairpin', 1850, 300],
  ['Durian Row', 1350, 420], ['Tide Gate', 1050, 180], ['Es Teh Straight', 620, 260],
  ['Jaring Curve', 300, 520], ['Klakson Kink', 520, 800], ['Sunrise Chicane', 180, 880],
];
const PTS = TURNS.map(t => ({ x: t[1], y: t[2] }));
function spline(p0, p1, p2, p3, t) {
  const t2 = t * t, t3 = t2 * t;
  return {
    x: 0.5 * ((2 * p1.x) + (-p0.x + p2.x) * t + (2 * p0.x - 5 * p1.x + 4 * p2.x - p3.x) * t2 + (-p0.x + 3 * p1.x - 3 * p2.x + p3.x) * t3),
    y: 0.5 * ((2 * p1.y) + (-p0.y + p2.y) * t + (2 * p0.y - 5 * p1.y + 4 * p2.y - p3.y) * t2 + (-p0.y + 3 * p1.y - 3 * p2.y + p3.y) * t3),
  };
}
const SAMPLES = [];
for (let i = 0; i < PTS.length; i++) {
  const p0 = PTS[(i + PTS.length - 1) % PTS.length], p1 = PTS[i], p2 = PTS[(i + 1) % PTS.length], p3 = PTS[(i + 2) % PTS.length];
  for (let j = 0; j < 40; j++) SAMPLES.push(spline(p0, p1, p2, p3, j / 40));
}
const CUM = [0];
for (let i = 1; i <= SAMPLES.length; i++) {
  const a = SAMPLES[i - 1], b = SAMPLES[i % SAMPLES.length];
  CUM.push(CUM[i - 1] + Math.hypot(b.x - a.x, b.y - a.y));
}
const TRACK_LEN = CUM[CUM.length - 1];
const ROAD = 150; // half-width of the dock road
function pointAt(s) {
  s = ((s % TRACK_LEN) + TRACK_LEN) % TRACK_LEN;
  let lo = 0, hi = SAMPLES.length;
  while (lo < hi) { const mid = (lo + hi) >> 1; if (CUM[mid + 1] < s) lo = mid + 1; else hi = mid; }
  const a = SAMPLES[lo], b = SAMPLES[(lo + 1) % SAMPLES.length];
  const seg = Math.max(1, CUM[lo + 1] - CUM[lo]), t = (s - CUM[lo]) / seg;
  const x = a.x + (b.x - a.x) * t, y = a.y + (b.y - a.y) * t;
  const ang = Math.atan2(b.y - a.y, b.x - a.x);
  return { x, y, ang, nx: -Math.sin(ang), ny: Math.cos(ang) };
}
function posOf(r) { const p = pointAt(r.progress); return { x: p.x + p.nx * r.lane, y: p.y + p.ny * r.lane, ang: p.ang }; }

// Bridge shortcut spans this stretch of track (near Jembatan Bambu).
const BRIDGE_S = TRACK_LEN * 0.16, BRIDGE_LEN = 520;
// Item box rows and coin lines.
const BOX_S = [0.06, 0.22, 0.38, 0.54, 0.70, 0.86].map(f => f * TRACK_LEN);
const NAMES = ['YOU · SARI', 'BAMBANG', 'DEWI', 'JOKO', 'RINA', 'AGUS', 'MAYA', 'BUDI'];
const COLORS = ['#ffcf3f', '#e53935', '#29b6f6', '#66bb6a', '#ab47bc', '#ff7043', '#26a69a', '#5c6bc0'];
const SKIN = ['#8d5524', '#a0662c', '#c68642', '#8d5524', '#e0ac69', '#a0662c', '#c68642', '#8d5524'];

// ---------- audio: procedural WebAudio ----------
let AC = null, muted = false;
function beep(freq, dur = 0.12, type = 'square', vol = 0.05, slide = 0) {
  if (muted) return;
  try {
    AC = AC || new (window.AudioContext || window.webkitAudioContext)();
    const o = AC.createOscillator(), g = AC.createGain(), t = AC.currentTime;
    o.type = type; o.frequency.setValueAtTime(freq, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t + dur);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(AC.destination); o.start(t); o.stop(t + dur);
  } catch (e) { /* audio optional */ }
}
const sfx = {
  count: () => beep(440, 0.15), go: () => beep(880, 0.4, 'square', 0.07),
  item: () => { beep(660, 0.09); setTimeout(() => beep(990, 0.12), 80); },
  boost: () => beep(300, 0.35, 'sawtooth', 0.04, 700),
  hit: () => beep(140, 0.25, 'sawtooth', 0.06, -80),
  horn: () => beep(220, 0.3, 'square', 0.07),
  lap: () => { beep(784, 0.12); setTimeout(() => beep(1046, 0.18), 110); },
  finish: () => [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => beep(f, 0.25), i * 140)),
  click: () => beep(520, 0.06),
};

// ---------- game state ----------
let state = 'title'; // title | countdown | race | paused | finish
let racers = [], traps = [], boxes = [], carts = [], particles = [], floaters = [];
let raceTime = 0, countdown = 3.999, lastCount = 4, shake = 0, banner = '', bannerT = 0;
let bestLap = null, lapStart = 0, coins = 0, cam = { x: 300, y: 1150, zoom: 0.62 };
const keys = {};
function makeRacers() {
  racers = NAMES.map((name, i) => ({
    id: i, name, color: COLORS[i], progress: -Math.floor(i / 2) * 95 - 40,
    lane: (i % 2 ? 62 : -62), speed: 0, item: null, boost: 0, shield: 0, stun: 0, spin: 0,
    driftCharge: 0, drifting: false, skill: i === 0 ? 1 : rr(0.90, 1.0), wobble: rr(0, 9),
    finishTime: null, aiItemT: rr(2, 6), lapSeen: 1,
  }));
  traps = []; particles = []; floaters = []; coins = 0;
  boxes = [];
  for (const s of BOX_S) for (const lane of [-80, 0, 80]) boxes.push({ s, lane, taken: 0 });
  carts = [0.30, 0.47, 0.63, 0.80].map((f, i) => ({ s: f * TRACK_LEN, phase: i * 1.7, lane: 0, hue: ['#ef5350','#42a5f5','#ffee58','#66bb6a'][i] }));
}
makeRacers();
const player = () => racers[0];
function startRace() {
  seed = 1979; makeRacers(); raceTime = 0; lapStart = 0; bestLap = null;
  countdown = 3.999; lastCount = 4; state = 'countdown'; banner = ''; bannerT = 0;
  statusEl.textContent = 'Race starting. Countdown.';
}
function sayBanner(text, t = 2.2) { banner = text; bannerT = t; }
function floater(x, y, text, color = '#fff') { floaters.push({ x, y, text, color, t: 1.4 }); }

// ---------- input ----------
addEventListener('keydown', e => {
  const k = e.key.toLowerCase();
  if (['arrowup','arrowdown','arrowleft','arrowright',' '].includes(k)) e.preventDefault();
  if (e.repeat) return; keys[k] = true;
  if (k === ' ' && state === 'race') useItem(player());
  if (k === 'p' || k === 'escape') togglePause();
  if (k === 'm') { muted = !muted; sayBanner(muted ? 'SOUND OFF' : 'SOUND ON', 1); }
  if (k === 'r' && state !== 'title') startRace();
  if (k === 'enter' && (state === 'title' || state === 'finish')) startRace();
});
addEventListener('keyup', e => { keys[e.key.toLowerCase()] = false; });
const down = (...ks) => ks.some(k => keys[k]);
let buttons = [];
cv.addEventListener('pointerdown', e => {
  const r = cv.getBoundingClientRect();
  const x = (e.clientX - r.left) * W / r.width, y = (e.clientY - r.top) * H / r.height;
  for (const b of buttons) if (x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h) { sfx.click(); b.fn(); return; }
});
function togglePause() {
  if (state === 'race') { state = 'paused'; statusEl.textContent = 'Paused.'; }
  else if (state === 'paused') state = 'race';
}
function useItem(r) {
  if (!r.item || r.stun > 0) return;
  const ev = applyItem(r, r.item, racers);
  if (r.id === 0) floater(posOf(r).x, posOf(r).y - 60, ITEMS.find(i => i.id === r.item).name + '!', '#ffe082');
  if (ev.type === 'trap') traps.push({ kind: ev.kind, s: ((ev.at % TRACK_LEN) + TRACK_LEN) % TRACK_LEN, lane: ev.lane, owner: r.id, age: 0 });
  if (r.id === 0) { if (ev.type === 'boost' || ev.type === 'drift') sfx.boost(); if (ev.type === 'horn') sfx.horn(); }
  r.item = null;
}

// ---------- simulation ----------
function update(dt) {
  if (state === 'countdown') {
    countdown -= dt;
    const c = Math.ceil(countdown);
    if (c !== lastCount && c > 0) { lastCount = c; sfx.count(); }
    if (countdown <= 0) { state = 'race'; raceTime = 0; lapStart = 0; sayBanner('GO! Pasar buka pukul 05:00!', 1.6); sfx.go(); }
    return;
  }
  if (state !== 'race') return;
  raceTime += dt; bannerT = Math.max(0, bannerT - dt); shake = Math.max(0, shake - dt * 2);
  const p = player(), pLap = lapFromProgress(p.progress, TRACK_LEN);

  for (const r of racers) {
    r.boost = Math.max(0, r.boost - dt); r.shield = Math.max(0, r.shield - dt);
    r.stun = Math.max(0, r.stun - dt); r.spin = Math.max(0, r.spin - dt);
    const lap = lapFromProgress(r.progress, TRACK_LEN);
    if (lap !== r.lapSeen) {
      r.lapSeen = lap;
      if (r.id === 0) {
        const lt = raceTime - lapStart; lapStart = raceTime;
        if (bestLap === null || lt < bestLap) bestLap = lt;
        sfx.lap();
        sayBanner(lap === 2 ? 'LAP 2 — Air pasang! Jembatan bambu terbuka!' : 'FINAL LAP — Pasar buka! Awas gerobak!', 2.6);
      }
    }
    let target = 0, steer = 0, wantDrift = false;
    if (r.id === 0) {
      const gas = down('w', 'arrowup'), brake = down('s', 'arrowdown');
      steer = (down('a', 'arrowleft') ? -1 : 0) + (down('d', 'arrowright') ? 1 : 0);
      wantDrift = down('shift') && steer !== 0 && r.speed > 260;
      target = gas ? 560 : brake ? 120 : 300;
      // Slipstream: tuck in behind a rival for a tow.
      const ahead = racers.some(o => o.id !== 0 && o.progress > r.progress && o.progress - r.progress < 240 && Math.abs(o.lane - r.lane) < 55);
      if (ahead && gas) { target += 90; if (Math.random() < dt * 8) floater(posOf(r).x, posOf(r).y - 55, 'SLIPSTREAM', '#b3e5fc'); }
    } else {
      // AI: rubber-band gently, wander lanes, dodge carts on lap 3, use items.
      const gap = r.progress - p.progress;
      target = 545 * r.skill - Math.max(-55, Math.min(55, gap * 0.02));
      const wantLane = Math.sin(raceTime * 0.35 + r.wobble) * 85;
      steer = Math.max(-1, Math.min(1, (wantLane - r.lane) / 60));
      if (marketOpen(lap)) for (const c of carts) {
        const ds = ((c.s - r.progress) % TRACK_LEN + TRACK_LEN) % TRACK_LEN;
        if (ds < 300 && Math.abs(c.lane - r.lane) < 80) steer = c.lane > r.lane ? -1 : 1;
      }
      if (r.item) { r.aiItemT -= dt; if (r.aiItemT <= 0) { useItem(r); r.aiItemT = rr(3, 7); } }
    }
    if (r.stun > 0) target = 40;
    if (Math.abs(r.lane) > ROAD) target = Math.min(target, 210); // muddy riverbank
    if (r.boost > 0) target += 260;
    const accel = target > r.speed ? 300 : 520;
    r.speed += Math.max(-accel * dt, Math.min(accel * dt, target - r.speed));
    // Drift: charge while held, release for tiered boost.
    if (wantDrift && r.stun === 0) {
      r.drifting = true; r.driftCharge += dt;
      const pp = posOf(r);
      particles.push({ x: pp.x, y: pp.y, vx: rr(-40, 40), vy: rr(-40, 40), t: 0.5, c: driftTier(r.driftCharge) >= 2 ? '#ff7043' : '#90caf9', s: rr(4, 9) });
    } else if (r.drifting) {
      r.drifting = false;
      const tier = driftTier(r.driftCharge);
      if (tier > 0) { r.speed += driftBoostSpeed(tier); if (r.id === 0) { sfx.boost(); sayBanner('DRIFT BOOST ×' + tier + '!', 0.9); } }
      r.driftCharge = 0;
    }
    r.lane += steer * (r.drifting ? 300 : 235) * dt * Math.min(1, r.speed / 300);
    r.lane = Math.max(-ROAD - 70, Math.min(ROAD + 70, r.lane));
    r.progress += r.speed * dt;
    // Bridge shortcut: ride the raised bamboo lane on lap 2+ for bonus progress.
    const sNow = ((r.progress % TRACK_LEN) + TRACK_LEN) % TRACK_LEN;
    if (bridgeOpen(lap) && sNow > BRIDGE_S && sNow < BRIDGE_S + BRIDGE_LEN && r.lane < -55) {
      r.progress += 130 * dt;
      if (r.id === 0 && Math.random() < dt * 3) floater(posOf(r).x, posOf(r).y - 55, 'JEMBATAN PASANG!', '#a5d6a7');
    }
    // Item boxes
    if (!r.item) for (const b of boxes) {
      if (b.taken > 0) continue;
      const ds = Math.abs(((sNow - b.s + TRACK_LEN * 1.5) % TRACK_LEN) - TRACK_LEN / 2);
      if (ds < 42 && Math.abs(r.lane - b.lane) < 48) {
        b.taken = 6; r.item = ITEMS[Math.floor(rnd() * ITEMS.length)].id;
        if (r.id === 0) { sfx.item(); const pp = posOf(r); floater(pp.x, pp.y - 60, ITEMS.find(i => i.id === r.item).name + ' — SPACE!', '#ffe082'); }
        break;
      }
    }
    // Traps
    for (const t of traps) {
      if (t.owner === r.id && t.age < 1) continue;
      const ds = Math.abs(((sNow - t.s + TRACK_LEN * 1.5) % TRACK_LEN) - TRACK_LEN / 2);
      if (ds < 38 && Math.abs(r.lane - t.lane) < 42 && !t.dead) {
        t.dead = true;
        const res = hitTrap(r, t.kind);
        if (r.id === 0) { shake = 0.6; sfx.hit(); sayBanner(res === 'blocked' ? 'Payung menahan durian!' : 'Kena ' + t.kind + '!', 1.4); }
      }
    }
    // Market carts (lap 3)
    if (marketOpen(lap)) for (const c of carts) {
      const ds = Math.abs(((sNow - c.s + TRACK_LEN * 1.5) % TRACK_LEN) - TRACK_LEN / 2);
      if (ds < 46 && Math.abs(r.lane - c.lane) < 58 && r.stun === 0) {
        if (r.shield > 0) { r.shield = 0; } else { r.stun = 0.9; r.spin = 1.2; r.speed *= 0.35; }
        if (r.id === 0) { shake = 0.7; sfx.hit(); sayBanner('Nabrak gerobak pasar!', 1.4); }
      }
    }
    if (r.finishTime === null && isFinished(r.progress, TRACK_LEN)) {
      r.finishTime = raceTime;
      if (r.id === 0) {
        state = 'finish'; sfx.finish();
        statusEl.textContent = 'Finished ' + ordinal(positionOf(racers, 0)) + ' of 8.';
      }
    }
  }
  for (const b of boxes) b.taken = Math.max(0, b.taken - dt);
  for (const t of traps) t.age += dt;
  traps = traps.filter(t => !t.dead && t.age < 25);
  for (const c of carts) c.lane = Math.sin(raceTime * 0.55 + c.phase) * 95;
  particles = particles.filter(pt => (pt.t -= dt) > 0);
  for (const pt of particles) { pt.x += pt.vx * dt; pt.y += pt.vy * dt; }
  floaters = floaters.filter(f => (f.t -= dt) > 0);
  for (const f of floaters) f.y -= 42 * dt;
  const pp = posOf(p);
  cam.x += (pp.x - cam.x) * Math.min(1, dt * 4);
  cam.y += (pp.y - cam.y) * Math.min(1, dt * 4);
  cam.zoom = Math.min(W / 1150, H / 760) * (W < 700 ? 1.25 : 1);
}

// ---------- scenery (precomputed, deterministic) ----------
seed = 4242;
const BOATS = [], STALLS = [], LANTERNS = [], TREES = [], LILIES = [];
for (let i = 0; i < 46; i++) BOATS.push({ x: rr(-250, 2650), y: rr(-250, 1650), a: rr(0, 6.28), c: ['#8d6e63','#a1887f','#6d4c41','#795548'][i % 4], goods: ['#ffcc80','#a5d6a7','#ef9a9a','#90caf9','#fff59d'][i % 5] });
for (let i = 0; i < 90; i++) { const p = pointAt(rr(0, TRACK_LEN)), side = rnd() < 0.5 ? -1 : 1, d = rr(215, 330);
  STALLS.push({ x: p.x + p.nx * side * d, y: p.y + p.ny * side * d, a: p.ang, c: ['#e53935','#fb8c00','#fdd835','#43a047','#1e88e5','#8e24aa'][i % 6] }); }
for (let i = 0; i < 130; i++) { const p = pointAt(i / 130 * TRACK_LEN), side = i % 2 ? -1 : 1;
  LANTERNS.push({ x: p.x + p.nx * side * (ROAD + 26), y: p.y + p.ny * side * (ROAD + 26), c: ['#ff7043','#ffee58','#ef5350','#ab47bc'][i % 4] }); }
for (let i = 0; i < 120; i++) TREES.push({ x: rr(-300, 2700), y: rr(-300, 1700), s: rr(16, 42) });
for (let i = 0; i < 160; i++) LILIES.push({ x: rr(-300, 2700), y: rr(-300, 1700), s: rr(5, 13) });

function rr2(x, y, w, h, r) { ctx.beginPath(); ctx.roundRect(x, y, w, h, r); }
function text(str, x, y, size, color = '#fff', align = 'center', weight = 800) {
  ctx.font = `${weight} ${size}px system-ui, sans-serif`; ctx.textAlign = align; ctx.textBaseline = 'middle';
  ctx.lineWidth = Math.max(2, size / 9); ctx.strokeStyle = 'rgba(20,10,40,.75)';
  ctx.strokeText(str, x, y); ctx.fillStyle = color; ctx.fillText(str, x, y);
}

// ---------- rendering ----------
function drawKart(r, t) {
  const p = posOf(r);
  ctx.save(); ctx.translate(p.x, p.y);
  ctx.rotate(p.ang + (r.spin > 0 ? Math.sin(t * 18) * 0.9 * r.spin : 0) + (r.drifting ? 0.35 : 0));
  ctx.fillStyle = 'rgba(0,0,0,.30)'; ctx.beginPath(); ctx.ellipse(3, 7, 34, 20, 0, 0, 7); ctx.fill();
  // becak-motor kart: wheels, body, canopy, driver
  ctx.fillStyle = '#212121';
  for (const [wx, wy] of [[20,-19],[20,19],[-20,-19],[-20,19]]) { ctx.beginPath(); ctx.arc(wx, wy, 9, 0, 7); ctx.fill(); ctx.fillStyle = '#bdbdbd'; ctx.beginPath(); ctx.arc(wx, wy, 3.5, 0, 7); ctx.fill(); ctx.fillStyle = '#212121'; }
  ctx.fillStyle = r.color; rr2(-30, -20, 62, 40, 12); ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,.45)'; ctx.lineWidth = 3; ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,.85)'; rr2(8, -14, 20, 28, 7); ctx.fill(); // nose stripe
  ctx.fillStyle = '#37474f'; rr2(-24, -15, 26, 30, 8); ctx.fill(); // seat
  ctx.fillStyle = SKIN[r.id]; ctx.beginPath(); ctx.arc(-11, 0, 10, 0, 7); ctx.fill(); // driver head
  ctx.fillStyle = r.color; ctx.beginPath(); ctx.arc(-11, 0, 10.5, Math.PI * 0.9, Math.PI * 1.9); ctx.fill(); // cap
  ctx.strokeStyle = '#263238'; ctx.lineWidth = 4; ctx.beginPath(); ctx.arc(4, 0, 8, -1.2, 1.2); ctx.stroke(); // wheel
  // cargo: bananas / durians in the back basket
  ctx.fillStyle = '#fdd835'; for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.arc(-27, -8 + i * 8, 4.5, 0, 7); ctx.fill(); }
  if (r.boost > 0 || (r.drifting && driftTier(r.driftCharge) > 0)) {
    const fl = 26 + Math.sin(t * 40 + r.id) * 10;
    const g = ctx.createLinearGradient(-32, 0, -32 - fl, 0);
    g.addColorStop(0, '#fff59d'); g.addColorStop(0.5, '#ff9800'); g.addColorStop(1, 'rgba(229,57,53,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(-32, -11); ctx.lineTo(-32 - fl, 0); ctx.lineTo(-32, 11); ctx.fill();
  }
  if (r.shield > 0) { ctx.strokeStyle = 'rgba(41,182,246,.9)'; ctx.lineWidth = 4; ctx.beginPath(); ctx.arc(0, 0, 44, 0, 7); ctx.stroke();
    ctx.fillStyle = 'rgba(41,182,246,.16)'; ctx.fill(); }
  if (r.stun > 0) text('✦ ✦', 0, -42, 20, '#ffee58');
  ctx.restore();
  text(r.name, p.x, p.y - 46, r.id === 0 ? 19 : 15, r.id === 0 ? '#ffe082' : '#ffffff');
  if (r.id === 0) { ctx.fillStyle = '#ffe082'; ctx.beginPath(); ctx.moveTo(p.x, p.y - 62); ctx.lineTo(p.x - 9, p.y - 76); ctx.lineTo(p.x + 9, p.y - 76); ctx.fill(); }
}
function drawWorld(t) {
  const p = player(), lap = lapFromProgress(p.progress, TRACK_LEN);
  // dawn sky glow + river
  const sky = ctx.createLinearGradient(0, 0, 0, H);
  sky.addColorStop(0, '#2b1055'); sky.addColorStop(0.45, '#7597de'); sky.addColorStop(0.75, '#ff9a76'); sky.addColorStop(1, '#ffd194');
  ctx.fillStyle = sky; ctx.fillRect(0, 0, W, H);
  ctx.save();
  const shx = shake > 0 ? rr(-8, 8) * shake : 0, shy = shake > 0 ? rr(-8, 8) * shake : 0;
  ctx.translate(W / 2 + shx, H / 2 + shy); ctx.scale(cam.zoom, cam.zoom); ctx.translate(-cam.x, -cam.y);
  // river base
  ctx.fillStyle = lap >= 2 ? '#1565c0' : '#1a6f8e'; ctx.fillRect(cam.x - 1400, cam.y - 1000, 2800, 2000);
  ctx.strokeStyle = 'rgba(255,213,128,.35)'; ctx.lineWidth = 3;
  for (let i = 0; i < 26; i++) { const y = cam.y - 800 + i * 64 + Math.sin(t * 1.3 + i) * 6;
    ctx.beginPath(); for (let x = -1300; x <= 1300; x += 90) ctx.lineTo(cam.x + x, y + Math.sin(x * 0.02 + t * 2 + i) * 5); ctx.stroke(); }
  for (const l of LILIES) { ctx.fillStyle = '#2e7d32'; ctx.beginPath(); ctx.arc(l.x, l.y, l.s, 0.4, 6); ctx.fill(); }
  for (const tr of TREES) { ctx.fillStyle = 'rgba(27,94,32,.85)'; ctx.beginPath(); ctx.arc(tr.x, tr.y, tr.s, 0, 7); ctx.fill();
    ctx.fillStyle = 'rgba(76,175,80,.8)'; ctx.beginPath(); ctx.arc(tr.x - tr.s * 0.3, tr.y - tr.s * 0.3, tr.s * 0.6, 0, 7); ctx.fill(); }
  // boats with goods
  for (const b of BOATS) { ctx.save(); ctx.translate(b.x, b.y); ctx.rotate(b.a);
    ctx.fillStyle = b.c; ctx.beginPath(); ctx.moveTo(-52, 0); ctx.lineTo(-30, -15); ctx.lineTo(38, -15); ctx.lineTo(56, 0); ctx.lineTo(38, 15); ctx.lineTo(-30, 15); ctx.fill();
    ctx.fillStyle = b.goods; for (let i = 0; i < 5; i++) { ctx.beginPath(); ctx.arc(-24 + i * 13, (i % 2 ? 5 : -5), 7, 0, 7); ctx.fill(); }
    ctx.fillStyle = '#5d4037'; ctx.fillRect(14, -4, 16, 8); ctx.restore(); }
  // market stalls ringing the dock
  for (const s of STALLS) { ctx.save(); ctx.translate(s.x, s.y); ctx.rotate(s.a);
    ctx.fillStyle = 'rgba(0,0,0,.25)'; ctx.fillRect(-38, -24, 80, 54);
    ctx.fillStyle = '#8d6e63'; ctx.fillRect(-40, -28, 80, 52);
    for (let i = 0; i < 5; i++) { ctx.fillStyle = i % 2 ? '#fff8e1' : s.c; ctx.fillRect(-40 + i * 16, -30, 16, 20); }
    ctx.fillStyle = '#ffcc80'; for (let i = 0; i < 6; i++) { ctx.beginPath(); ctx.arc(-30 + i * 12, 8, 5.5, 0, 7); ctx.fill(); }
    ctx.restore(); }
  // dock road: shadow bank, planks, edge paint
  const trace = (width, style, dash) => { ctx.beginPath();
    SAMPLES.forEach((pt, i) => i ? ctx.lineTo(pt.x, pt.y) : ctx.moveTo(pt.x, pt.y));
    ctx.closePath(); ctx.lineWidth = width; ctx.strokeStyle = style; ctx.setLineDash(dash || []); ctx.lineJoin = 'round'; ctx.stroke(); ctx.setLineDash([]); };
  trace(ROAD * 2 + 46, '#4e342e'); trace(ROAD * 2 + 18, '#6d4c41'); trace(ROAD * 2, '#a1887f');
  trace(ROAD * 2 - 14, '#bcaaa4');
  // plank seams
  ctx.strokeStyle = 'rgba(78,52,46,.35)'; ctx.lineWidth = 3;
  for (let s = 0; s < TRACK_LEN; s += 64) { const p0 = pointAt(s);
    ctx.beginPath(); ctx.moveTo(p0.x - p0.nx * ROAD, p0.y - p0.ny * ROAD); ctx.lineTo(p0.x + p0.nx * ROAD, p0.y + p0.ny * ROAD); ctx.stroke(); }
  trace(10, '#ffecb3', [46, 40]); // centre dashes (offset illusion via dash)
  // bridge shortcut lane
  if (bridgeOpen(lap)) {
    ctx.beginPath();
    for (let s = BRIDGE_S; s <= BRIDGE_S + BRIDGE_LEN; s += 26) { const p0 = pointAt(s);
      const x = p0.x - p0.nx * 105, y = p0.y - p0.ny * 105; s === BRIDGE_S ? ctx.moveTo(x, y) : ctx.lineTo(x, y); }
    ctx.lineWidth = 74; ctx.strokeStyle = '#8bc34a'; ctx.lineCap = 'round'; ctx.stroke();
    ctx.lineWidth = 60; ctx.strokeStyle = '#c5e1a5'; ctx.stroke();
    const bp = pointAt(BRIDGE_S + BRIDGE_LEN / 2);
    text('⬆ JEMBATAN PASANG — SHORTCUT', bp.x - bp.nx * 105, bp.y - bp.ny * 105, 24, '#1b5e20');
  } else {
    const bp = pointAt(BRIDGE_S + BRIDGE_LEN / 2);
    text('jembatan tenggelam… tunggu air pasang (lap 2)', bp.x - bp.nx * 105, bp.y - bp.ny * 105, 20, '#b3e5fc');
  }
  // start/finish gantry + chequer line
  const sp = pointAt(0);
  ctx.save(); ctx.translate(sp.x, sp.y); ctx.rotate(sp.ang);
  for (let i = 0; i < 10; i++) for (let j = 0; j < 2; j++) { ctx.fillStyle = (i + j) % 2 ? '#212121' : '#fafafa'; ctx.fillRect(j * 22 - 22, -ROAD + i * (ROAD * 2 / 10), 22, ROAD * 2 / 10); }
  ctx.fillStyle = '#4e342e'; ctx.fillRect(-8, -ROAD - 66, 16, 66); ctx.fillRect(-8, ROAD, 16, 66);
  ctx.restore();
  text('🏁 START · FINISH', sp.x, sp.y - ROAD - 86, 30, '#ffe082');
  // turn signs
  TURNS.forEach((tn, i) => text((i + 1) + ' · ' + tn[0], tn[1], tn[2] - ROAD - 34, 19, 'rgba(255,255,255,.92)'));
  // lanterns
  for (const l of LANTERNS) { const g = ctx.createRadialGradient(l.x, l.y, 1, l.x, l.y, 26);
    g.addColorStop(0, l.c); g.addColorStop(1, 'rgba(255,160,0,0)'); ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(l.x, l.y, 26, 0, 7); ctx.fill();
    ctx.fillStyle = l.c; ctx.beginPath(); ctx.ellipse(l.x, l.y, 7, 10, 0, 0, 7); ctx.fill(); }
  // item boxes
  for (const b of boxes) { if (b.taken > 0) continue; const p0 = pointAt(b.s);
    const x = p0.x + p0.nx * b.lane, y = p0.y + p0.ny * b.lane + Math.sin(t * 4 + b.s) * 4;
    ctx.save(); ctx.translate(x, y); ctx.rotate(Math.sin(t * 3 + b.s) * 0.25);
    const g = ctx.createLinearGradient(-20, -20, 20, 20); g.addColorStop(0, '#ffee58'); g.addColorStop(1, '#fb8c00');
    ctx.fillStyle = g; rr2(-21, -21, 42, 42, 9); ctx.fill(); ctx.strokeStyle = '#fff'; ctx.lineWidth = 3; ctx.stroke();
    text('?', 0, 1, 30, '#4e2600'); ctx.restore(); }
  // traps
  for (const tr of traps) { const p0 = pointAt(tr.s), x = p0.x + p0.nx * tr.lane, y = p0.y + p0.ny * tr.lane;
    if (tr.kind === 'durian') { ctx.fillStyle = '#689f38'; ctx.beginPath(); ctx.arc(x, y, 17, 0, 7); ctx.fill();
      ctx.strokeStyle = '#33691e'; ctx.lineWidth = 3; for (let i = 0; i < 10; i++) { const a = i / 10 * 6.28;
        ctx.beginPath(); ctx.moveTo(x + Math.cos(a) * 13, y + Math.sin(a) * 13); ctx.lineTo(x + Math.cos(a) * 23, y + Math.sin(a) * 23); ctx.stroke(); } }
    else { ctx.strokeStyle = '#fdd835'; ctx.lineWidth = 6; ctx.beginPath(); ctx.arc(x, y, 16, 0.3, 2.6); ctx.stroke();
      ctx.beginPath(); ctx.arc(x + 8, y + 6, 13, 3.4, 5.8); ctx.stroke(); } }
  // market carts lap 3
  if (marketOpen(lap)) for (const c of carts) { const p0 = pointAt(c.s);
    const x = p0.x + p0.nx * c.lane, y = p0.y + p0.ny * c.lane;
    ctx.save(); ctx.translate(x, y); ctx.rotate(p0.ang);
    ctx.fillStyle = 'rgba(0,0,0,.3)'; ctx.beginPath(); ctx.ellipse(3, 8, 44, 26, 0, 0, 7); ctx.fill();
    ctx.fillStyle = '#795548'; rr2(-42, -26, 84, 52, 8); ctx.fill();
    for (let i = 0; i < 6; i++) { ctx.fillStyle = i % 2 ? '#fff8e1' : c.hue; ctx.fillRect(-42 + i * 14, -34, 14, 22); }
    ctx.fillStyle = '#ff8a65'; for (let i = 0; i < 7; i++) { ctx.beginPath(); ctx.arc(-32 + i * 11, 8, 6.5, 0, 7); ctx.fill(); }
    ctx.fillStyle = '#212121'; for (const [wx, wy] of [[-26, 28], [26, 28]]) { ctx.beginPath(); ctx.arc(wx, wy, 10, 0, 7); ctx.fill(); }
    ctx.restore(); text('GEROBAK', x, y - 52, 16, '#ffe082'); }
  for (const pt of particles) { ctx.globalAlpha = Math.max(0, pt.t * 1.6); ctx.fillStyle = pt.c;
    ctx.beginPath(); ctx.arc(pt.x, pt.y, pt.s, 0, 7); ctx.fill(); ctx.globalAlpha = 1; }
  [...racers].sort((a, b) => a.progress - b.progress).forEach(r => drawKart(r, t));
  for (const f of floaters) text(f.text, f.x, f.y, 24, f.color);
  ctx.restore();
}

function panel(x, y, w, h, fill = 'rgba(18,12,44,.82)') {
  ctx.fillStyle = fill; rr2(x, y, w, h, 16); ctx.fill();
  ctx.strokeStyle = 'rgba(255,213,128,.8)'; ctx.lineWidth = 2.5; ctx.stroke();
}
function button(x, y, w, h, label, fn, color = '#fb8c00') {
  buttons.push({ x, y, w, h, fn });
  ctx.fillStyle = color; rr2(x, y, w, h, 14); ctx.fill();
  ctx.strokeStyle = '#fff3e0'; ctx.lineWidth = 3; ctx.stroke();
  text(label, x + w / 2, y + h / 2 + 1, Math.min(30, h * 0.46), '#fff');
}
function drawMinimap(x, y, w, h) {
  panel(x, y, w, h, 'rgba(10,20,50,.78)');
  const sx = v => x + 14 + (v + 60) / 2460 * (w - 28), sy = v => y + 12 + (v + 40) / 1420 * (h - 24);
  ctx.beginPath(); SAMPLES.forEach((pt, i) => i ? ctx.lineTo(sx(pt.x), sy(pt.y)) : ctx.moveTo(sx(pt.x), sy(pt.y)));
  ctx.closePath(); ctx.lineWidth = 7; ctx.strokeStyle = '#ffecb3'; ctx.stroke();
  ctx.lineWidth = 3; ctx.strokeStyle = '#8d6e63'; ctx.stroke();
  for (const r of racers) { const p = posOf(r); ctx.fillStyle = r.color;
    ctx.beginPath(); ctx.arc(sx(p.x), sy(p.y), r.id === 0 ? 7 : 5, 0, 7); ctx.fill();
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.6; ctx.stroke(); }
  text('KAPUAS', x + w / 2, y + h - 13, 13, '#b3e5fc');
}
function drawHUD(t) {
  const p = player(), lap = lapFromProgress(p.progress, TRACK_LEN), pos = positionOf(racers, 0);
  // position + lap, big for thumbnails
  panel(16, 14, 340, 118);
  text(ordinal(pos), 92, 58, 62, pos === 1 ? '#ffee58' : '#fff');
  text('of 8', 168, 66, 26, '#b3e5fc');
  text(`LAP ${lap}/${TOTAL_LAPS}`, 92, 108, 32, '#ffcc80');
  text(lap === 1 ? 'tide rising…' : lap === 2 ? 'BRIDGE OPEN ⬆' : 'MARKET OPEN!', 248, 108, 18, lap === 1 ? '#90caf9' : '#a5d6a7');
  // timer
  panel(W / 2 - 170, 14, 340, 76);
  text(formatTime(raceTime), W / 2, 42, 40, '#fff');
  text('best lap ' + formatTime(bestLap) + '   ·   04:47 dawn', W / 2, 72, 18, '#ffcc80');
  // speed + drift meter
  panel(16, H - 128, 320, 112);
  text(Math.round(p.speed * 0.36) + ' km/h', 100, H - 92, 34, '#fff');
  text(p.drifting ? 'DRIFTING…' : 'SHIFT+steer = drift', 116, H - 58, 17, '#b3e5fc');
  ctx.fillStyle = 'rgba(255,255,255,.2)'; rr2(196, H - 112, 124, 18, 8); ctx.fill();
  const tier = driftTier(p.driftCharge);
  ctx.fillStyle = ['#90caf9','#42a5f5','#ff9800','#e53935'][tier];
  rr2(196, H - 112, 124 * Math.min(1, p.driftCharge / 2.4), 18, 8); ctx.fill();
  text('boost ×' + tier, 258, H - 74, 19, '#ffe082');
  if (p.shield > 0) text('☂ SHIELD ' + p.shield.toFixed(0) + 's', 258, H - 44, 17, '#81d4fa');
  // item slot
  panel(W - 216, H - 150, 200, 134);
  text('ITEM [SPACE]', W - 116, H - 126, 17, '#b3e5fc');
  if (p.item) { const it = ITEMS.find(i => i.id === p.item);
    ctx.fillStyle = it.color; rr2(W - 166, H - 112, 100, 62, 14); ctx.fill();
    text(it.icon, W - 116, H - 80, 44, '#fff');
    text(it.name, W - 116, H - 34, 19, '#ffe082');
  } else text('drive over ? box', W - 116, H - 74, 19, 'rgba(255,255,255,.75)');
  drawMinimap(W - 286, 14, 270, 168);
  // live standings strip
  panel(W - 286, 192, 270, 168, 'rgba(18,12,44,.72)');
  rankRacers(racers).forEach((r, i) => {
    text(`${i + 1}. ${r.name}`, W - 268, 214 + i * 19, 16, r.id === 0 ? '#ffee58' : '#fff', 'left', r.id === 0 ? 900 : 600);
    ctx.fillStyle = r.color; ctx.beginPath(); ctx.arc(W - 44, 214 + i * 19, 7, 0, 7); ctx.fill();
  });
  // controls footer + buttons
  text('WASD/arrows drive · SPACE item · SHIFT drift · P pause · M mute · R restart', W / 2, H - 20, 17, 'rgba(255,255,255,.92)');
  button(W - 96, 372, 80, 44, '❚❚', togglePause, '#5e35b1');
  button(W - 96, 424, 80, 44, muted ? '🔇' : '🔊', () => { muted = !muted; }, '#5e35b1');
  if (bannerT > 0 && banner) { panel(W / 2 - 430, 104, 860, 64, 'rgba(183,28,28,.88)'); text(banner, W / 2, 137, 34, '#fff'); }
}
function drawTitle(t) {
  ctx.fillStyle = 'rgba(20,8,48,.42)'; ctx.fillRect(0, 0, W, H);
  panel(W / 2 - 520, 34, 1040, 252, 'rgba(24,10,58,.90)');
  text('KAPUAS DAWN MARKET GP 1979', W / 2, 92, Math.min(64, W / 15), '#ffee58');
  text('8 racers · 3 laps · 12 turns · 6 items · rising-tide bridge · market carts on lap 3', W / 2, 142, 25, '#ffcc80');
  text('Becak-motor karts on the floating-market docks at 04:47 — finish before the first trade boat leaves!', W / 2, 182, 21, '#e1f5fe');
  ITEMS.forEach((it, i) => { const x = W / 2 - 450 + i * 180;
    ctx.fillStyle = it.color; rr2(x - 34, 202, 68, 46, 11); ctx.fill();
    text(it.icon, x, 226, 32, '#fff'); text(it.name.split(' ')[0], x, 266, 16, '#fff'); });
  button(W / 2 - 190, H - 168, 380, 76, '▶  START RACE', startRace, '#e65100');
  text('WASD / arrows drive · SPACE use item · SHIFT + steer drift boost · mouse clicks buttons', W / 2, H - 62, 20, '#fff');
  text('Lap 2: tide lifts the bamboo bridge shortcut · Lap 3: market opens, dodge the trader carts', W / 2, H - 32, 19, '#a5d6a7');
}
function drawFinish(t) {
  ctx.fillStyle = 'rgba(20,8,48,.55)'; ctx.fillRect(0, 0, W, H);
  const ranked = rankRacers(racers), pos = positionOf(racers, 0);
  panel(W / 2 - 480, 26, 960, 150, 'rgba(24,10,58,.92)');
  text(pos === 1 ? '🏆 YOU WIN THE DAWN MARKET GP!' : `FINISHED ${ordinal(pos).toUpperCase()} OF 8`, W / 2, 82, 52, pos === 1 ? '#ffee58' : '#fff');
  text(`Your time ${formatTime(player().finishTime)} · best lap ${formatTime(bestLap)} · the trade boats applaud from the river`, W / 2, 134, 22, '#ffcc80');
  // podium top 3
  const order = [ranked[1], ranked[0], ranked[2]], heights = [120, 170, 88], labels = ['2nd', '1st', '3rd'];
  order.forEach((r, i) => { if (!r) return; const x = W / 2 - 255 + i * 180, base = H - 210;
    ctx.fillStyle = ['#b0bec5','#ffd54f','#a1887f'][i]; rr2(x, base - heights[i], 160, heights[i], 10); ctx.fill();
    text(labels[i], x + 80, base - heights[i] / 2, 40, '#3e2723');
    const save = { ...r }; r.progress = 0; r.lane = 0;
    ctx.save(); ctx.translate(x + 100 - posOf(r).x * 0 + 0, 0); ctx.restore();
    Object.assign(r, save);
    // kart badge on podium
    ctx.fillStyle = r.color; ctx.beginPath(); ctx.arc(x + 80, base - heights[i] - 46, 32, 0, 7); ctx.fill();
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 4; ctx.stroke();
    text(r.name.split('·').pop().trim().slice(0, 1), x + 80, base - heights[i] - 45, 34, '#fff');
    text(r.name, x + 80, base - heights[i] - 96, 19, r.id === 0 ? '#ffee58' : '#fff');
  });
  // full results
  panel(W - 366, 196, 350, 300, 'rgba(18,12,44,.88)');
  text('RESULTS', W - 191, 224, 26, '#ffcc80');
  ranked.forEach((r, i) => text(`${i + 1}. ${r.name}  ${r.finishTime ? formatTime(r.finishTime) : '+' + Math.round((ranked[0].progress - r.progress) / 12) + 'm'}`,
    W - 340, 262 + i * 28, 19, r.id === 0 ? '#ffee58' : '#fff', 'left', r.id === 0 ? 900 : 600));
  panel(16, 196, 350, 300, 'rgba(18,12,44,.88)');
  text('RACE NOTES', 191, 224, 26, '#ffcc80');
  ['12 turns named for the market', 'Bridge shortcut opened lap 2', 'Trader carts rolled lap 3', '6 items: durian · chili · umbrella', 'banana net · horn · iced tea', 'Drift boost tiers ×1 ×2 ×3'].forEach((s, i) =>
    text(s, 191, 264 + i * 34, 17, '#e1f5fe'));
  button(W / 2 - 190, H - 128, 380, 68, '↻  RACE AGAIN', startRace, '#e65100');
  text('or press ENTER', W / 2, H - 36, 18, '#fff');
}
function draw(t) {
  buttons = [];
  drawWorld(t);
  if (state === 'title') drawTitle(t);
  else if (state === 'finish') { drawFinish(t); }
  else {
    drawHUD(t);
    if (state === 'countdown') {
      const c = Math.ceil(countdown);
      ctx.fillStyle = 'rgba(20,8,48,.35)'; ctx.fillRect(0, 0, W, H);
      text('KAPUAS DAWN MARKET GP 1979', W / 2, 150, 46, '#ffee58');
      text('8 racers on the grid · 3 laps · 12 turns', W / 2, 196, 26, '#fff');
      ctx.fillStyle = c === 1 ? '#43a047' : '#e53935'; ctx.beginPath(); ctx.arc(W / 2, H / 2 - 40, 92, 0, 7); ctx.fill();
      ctx.strokeStyle = '#fff'; ctx.lineWidth = 7; ctx.stroke();
      text(String(Math.max(1, c)), W / 2, H / 2 - 38, 110, '#fff');
      text('Hold W to launch · SPACE item · SHIFT drift', W / 2, H / 2 + 92, 26, '#ffcc80');
    }
    if (state === 'paused') {
      ctx.fillStyle = 'rgba(10,6,36,.62)'; ctx.fillRect(0, 0, W, H);
      panel(W / 2 - 300, H / 2 - 190, 600, 380);
      text('❚❚ PAUSED', W / 2, H / 2 - 128, 54, '#ffee58');
      text('The market waits. The tide does not.', W / 2, H / 2 - 78, 21, '#e1f5fe');
      button(W / 2 - 170, H / 2 - 44, 340, 62, '▶ RESUME', togglePause, '#43a047');
      button(W / 2 - 170, H / 2 + 34, 340, 62, '↻ RESTART', startRace, '#e65100');
      button(W / 2 - 170, H / 2 + 112, 340, 62, muted ? '🔇 SOUND OFF' : '🔊 SOUND ON', () => { muted = !muted; }, '#5e35b1');
    }
  }
}

// ---------- screenshot staging (?shot=grid|bridge|final|podium) ----------
const shot = new URLSearchParams(location.search).get('shot');
function stageShot(name) {
  seed = 1979; makeRacers();
  if (name === 'grid') { state = 'countdown'; countdown = 2.4; cam.x = 430; cam.y = 1120; cam.zoom = Math.min(W / 1150, H / 760); }
  if (name === 'bridge') {
    state = 'race'; raceTime = 74.3; bestLap = 68.2;
    racers.forEach((r, i) => { r.progress = TRACK_LEN + BRIDGE_S + 240 - i * 130; r.lane = [-95, -40, 30, 85, -70, 10, 60, -15][i]; r.speed = 520; });
    player().item = 'chili'; player().shield = 5; sayBanner('LAP 2 — Air pasang! Jembatan bambu terbuka!', 9);
    traps.push({ kind: 'durian', s: BRIDGE_S + 420, lane: 40, owner: 3, age: 2 });
    const pp = posOf(player()); cam.x = pp.x; cam.y = pp.y; cam.zoom = Math.min(W / 1150, H / 760);
  }
  if (name === 'final') {
    state = 'race'; raceTime = 152.7; bestLap = 66.4;
    const s0 = TRACK_LEN * 0.47;
    racers.forEach((r, i) => { r.progress = TRACK_LEN * 2 + s0 + 260 - i * 150; r.lane = [-50, 45, -85, 80, 0, -30, 65, -65][i]; r.speed = 560; });
    const p = player(); p.item = 'umbrella'; p.drifting = true; p.driftCharge = 2.6; p.boost = 1.2;
    sayBanner('FINAL LAP — Pasar buka! Awas gerobak!', 9);
    for (const c of carts) c.lane = Math.sin(2 + c.phase) * 80;
    const pp = posOf(p); cam.x = pp.x; cam.y = pp.y; cam.zoom = Math.min(W / 1150, H / 760);
    for (let i = 0; i < 26; i++) particles.push({ x: pp.x + rr(-70, 10), y: pp.y + rr(-40, 40), vx: 0, vy: 0, t: 1, c: i % 2 ? '#ff7043' : '#ffee58', s: rr(5, 11) });
  }
  if (name === 'podium') {
    state = 'finish'; raceTime = 201.4; bestLap = 64.8;
    racers.forEach((r, i) => { r.progress = TRACK_LEN * 3 + 300 - i * 170; r.lane = (i % 2 ? 55 : -55); r.finishTime = 198.2 + i * 2.7; });
    // player wins the staged podium
    player().progress = TRACK_LEN * 3 + 420; player().finishTime = 196.9;
    const pp = pointAt(60); cam.x = pp.x; cam.y = pp.y; cam.zoom = Math.min(W / 1150, H / 760);
  }
}
if (shot) stageShot(shot);

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  if (!shot) update(dt);
  draw(now / 1000);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
