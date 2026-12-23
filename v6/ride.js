// Vande Bharat at Mumbai CSMT: the scroll scene.
// Scroll part 1: the camera turns around the train (the 97 approved pictures, untouched).  Part 2: the train leaves, the station rushes past.
import { Station, windowAt } from './station.js';

// ---------- Settings ----------
const SCREENS = { start: 0.05, turn: 3.1, rest: 0.16, ride: 6.4, end: 0.4 };   // length of each part, in screen heights of scroll. start, rest and end: the camera stands still
const FOLLOW  = 0.1;                                             // seconds the scene takes to catch up with the scroll
const COUNT   = 97;                                              // train pictures 000.webp to 096.webp
const COACHES = 3;                                               // coaches between the first and the last car
const WAY     = 54;                                              // metres the camera travels: along the platform, past its end, out to the open track
// Blur by depth, in pixels of a 1920 wide page. The focus is always on the train.
//   zone: how far around the train everything stays sharp (in 1/metre)   front: softness of near things   back: softness of the far side
//   steps: the first one is the most the main picture gets; every other one is a layer of near things, blurred as a whole, so its borders are soft and clean
const LENS    = { zone: 0.018, front: 72, back: 46, steps: [3, 6, 13, 27] };
const RUSH    = 150;                                             // smear along the way while the train runs: near things most, far ones hardly
const TURN    = 95;                                              // smear while the camera turns quickly; the train itself is never blurred

// ---------- Small helpers ----------
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const mix = (a, b, t) => a + (b - a) * t;
const ease = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const chance = Float32Array.from({ length: 2048 }, (_, i) => { const s = Math.sin(i * 127.1 + 11.7) * 43758.5453; return s - Math.floor(s); }), rnd = i => chance[i];   // always the same "random" numbers
const byId = id => document.getElementById(id);

// ---------- What happens when ----------
// speed of the camera along the platform, and from it the way
const pace = u => ease(0.02, 0.20, u) * (1 - ease(0.66, 0.95, u));
const path = [0];
for (let i = 1; i <= 600; i++) path.push(path[i - 1] + pace((i - 0.5) / 600));
const way = u => { const f = clamp(u) * 600, i = Math.min(599, Math.floor(f)); return WAY * mix(path[i], path[i + 1], f - i) / path[600]; };

const TOTAL = SCREENS.start + SCREENS.turn + SCREENS.rest + SCREENS.ride + SCREENS.end;

// s: screens scrolled  ->  everything the picture needs to know
export function moment(s) {
  const r = s - SCREENS.start - SCREENS.turn, p = clamp((s - SCREENS.start) / SCREENS.turn), t = p + (p * p * (3 - 2 * p) - p) * 0.35;           // a soft start and stop, as in the approved turn
  const u = clamp((r - SCREENS.rest) / SCREENS.ride);
  const own = s < SCREENS.start ? ease(SCREENS.start, 0, s) : ease(0, 0.06, r) * ease(SCREENS.rest, SCREENS.rest - 0.06, r) + ease(0.955, 0.97, u);      // while the camera stands still, the painting of that place comes out exactly as it was painted
  const x = way(u);
  const lead = 4.4 * ease(-0.1, 0.62, u) * ease(0, 0.12, u) + 72 * Math.pow(clamp((u - 0.55) / 0.40), 2.1);   // the train is always faster than the camera, and leaves it behind at the end
  return { t, u, x, own, lead, run: x + lead, speed: u > 0 && u < 1 ? pace(u) : 0, turn: p > 0 && p < 1 ? 1 + (6 * p * (1 - p) - 1) * 0.35 : 0 };
}

// the part of the picture a narrow screen shows: it stays with the front of the train, and ends at the station board
function crop(m, aspect) {
  const full = 4300 / 2400;
  if (aspect >= full) { const h = full / aspect; return [0, (1 - h) * mix(0.62, 0.56, m.t), 1, h]; }
  const w = aspect / full;
  let f = m.t < 0.5 ? mix(0.845, 0.675, ease(0, 0.5, m.t)) : mix(0.675, 0.628, ease(0.5, 1, m.t));
  f = mix(f + Math.min(m.lead, 4.6) * 217 / 4300 * 0.92, 0.77, ease(0.58, 0.95, m.u));
  return [clamp(f - w / 2, 0, 1 - w), 0, w, 1];
}

// ---------- Mist and dust (painted in the same style, one sheet) ----------
const LIGHT = [[1, .84, .82], [.98, .88, .94], [.88, .95, 1], [1, .92, .74]];   // light in the mist: rose, early, blue, gold
const EARTH = [[1, .78, .72], [.97, .82, .84], [.84, .90, 1], [1, .81, .63]];     // light on dust
const NOSE = 12.28, TRAIN = 2 * 16.23 + COACHES * 10.98;                         // front of the standing train and its length, in metres

function light(pal, set = LIGHT) { return [0, 1, 2].map(k => set.reduce((a, c, j) => a + c[k] * pal[j], 0)); }

// clouds that drift: each one has its place, moves slowly along and comes back on the other side of its range
const cloud = (S, i, time, home, span, y, z, w, tall = 1) => {
  const go = ((time * (0.10 + 0.10 * rnd(i)) + 40 * rnd(i + 50)) % (span * 2)) / (span * 2), k = i % 3;
  return { p: [home + (go - 0.5) * span * 2, y, z], w, h: w * [0.285, 0.244, 0.158][k] * tall, r: S.fx.bank[k], mirror: i % 2, a: Math.pow(Math.sin(Math.PI * go), 0.7) };
};
// behind the train: over the far tracks and the far platform
function mistBehind(S, m, time, pal) {
  const c = light(pal), list = [];
  for (let i = 0; i < 17; i++) { const q = cloud(S, i, time, -58 + i * 9.4, 9.4, 7.4 + 1.2 * rnd(i + 3), 1.0 + 0.7 * rnd(i + 9), 11 + 6 * rnd(i + 7), 1.25); q.c = c; q.a *= 0.42 * (1 - 0.7 * ease(38, 52, m.x)); list.push(q); }
  return list;
}
// the far end of the platform and of the train, while the camera still looks along them
function mistFar(S, m, time, pal) {
  const k = 1 - ease(0.20, 0.42, m.t); if (k <= 0) return [];
  const c = light(pal), list = [];
  for (let i = 0; i < 9; i++) { const far = i / 8, q = cloud(S, i + 30, time, -22 - 34 * far, 3, mix(-6.4, 0.6, rnd(i + 61)), 1.0 + 1.5 * far * rnd(i + 62), 6.5 + 6 * far + 2 * rnd(i + 63), 1.3); q.c = c; q.a *= k * mix(0.34, 0.62, far); list.push(q); }
  return list;
}
// where the station ends, and over the ground outside: it also swallows the wheels of the passing train
function mistOutside(S, m, time, pal, over) {
  if (m.x < 14) return [];
  const c = light(pal), list = [], gone = ease(0.90, 1, m.u);
  if (!over) {
    for (let i = 0; i < 57; i++) {
      const X = 41.2 + i * 1.15, low = i % 2, q = cloud(S, i + 80, time, X, 1.5, -1.2 - 0.4 * rnd(i + 81), low ? 0.12 + 0.15 * rnd(i + 82) : 0.62 + 0.16 * rnd(i + 82), 4.6 + 2.4 * rnd(i + 83), 1.3);
      if (!low) q.h = Math.min(q.h, 1.45); q.c = c; q.a = (low ? 0.92 : 0.80) * ease(41, 46, X) * (1 - 0.88 * gone) * Math.max(0.45, q.a); list.push(q);
    }
    for (let i = 0; i < 12; i++) { const X = 43 + i * 4.6, q = cloud(S, i + 130, time, X, 3, 0.4 + 2.2 * rnd(i + 131), 1.2 + 0.9 * rnd(i + 132), 9 + 4 * rnd(i + 133), 1.3); q.c = c; q.a *= 0.24 * (1 - 0.45 * gone); list.push(q); }
  } else for (let i = 0; i < 15; i++) { const X = 42 + i * 3.6, q = cloud(S, i + 160, time, X, 3, -2.6 - 4.6 * rnd(i + 161), 0.25 + 0.55 * rnd(i + 162), 5.5 + 3.5 * rnd(i + 163), 1.1); q.c = c; q.a *= 0.42 * ease(41, 50, X) * (1 - 0.62 * gone); list.push(q); }
  return list;
}

const outOfFocus = (S, q) => {
  const D = S.cur.D, far = D[0] * q.p[0] + D[1] * q.p[1] + D[2] * q.p[2] + D[3], n = 1 / Math.max(far, 0.8) - S.focus;
  const soft = Math.max(0, Math.abs(n) - LENS.zone) * (n > 0 ? LENS.front : LENS.back) * far / 1100, w = q.w + soft * 1.6; q.a *= Math.pow(q.w / w, 1.15); q.w = q.h = w; return q;
};
// small bright grains that hang in the air. They have a real place in the station, so they move in depth when the camera does
const GRAINS = Array.from({ length: 620 }, (_, i) => {
  const y = -10.6 + 13 * rnd(i + 200), big = rnd(i + 20) ** 3;
  return { i, y, x: 34 * rnd(i + 900), wind: (0.2 + 0.4 * rnd(i + 5)) * Math.exp(-Math.abs(y + 1) / 5), z: rnd(i + 400), rise: 0.006 * (0.4 + rnd(i)), size: 2 * (0.010 + 0.034 * big), dim: 1 - 0.62 * big, blink: 0.4 + rnd(i + 8), sprite: { p: [0, y, 0], w: 0, h: 0, r: null, c: null, a: 0 } };
});
function motes(S, m, time, pal, front) {
  const c = light(pal).map(v => Math.min(1, v * 1.05)), list = [], ex = S.eyeNow[0], R = 34;
  for (const g of GRAINS) {
    if ((g.y < -1) !== front) continue;
    let x = g.x + m.run * g.wind + 0.22 * Math.sin(time * 0.23 + g.i) + time * 0.05; x = ex - R / 2 - 7 + (((x - ex) % R) + R) % R;
    const z = 0.7 + 4.0 * ((g.z + time * g.rise) % 1) + 0.06 * Math.sin(time * 0.4 + g.i * 1.7), sun = Math.sin((x + (z - 0.8) * 0.77 + g.y * 0.42) * 1.676);
    const a = (0.16 + 0.62 * clamp(sun * 1.4)) * g.dim * (0.7 + 0.3 * Math.sin(time * g.blink + g.i * 2.1)) * Math.min(1, (z - 0.6) / 0.5, (4.9 - z) / 0.6);
    if (a > 0.03) { const q = g.sprite; q.p[0] = x; q.p[2] = z; q.w = q.h = g.size; q.c = c; q.a = a; list.push(outOfFocus(S, q)); }
  }
  for (let i = 0; i < 12; i++) {                        // painted grains, in loose groups
    const y = -7.4 + 5.6 * rnd(i + 710); if ((y < -1) !== front) continue;
    let x = 34 * rnd(i + 730) + time * 0.07 + m.run * 0.3; x = ex - R / 2 - 7 + (((x - ex) % R) + R) % R; const w = 1.5 + 1.4 * rnd(i + 750), r = S.fx.speck[i % 2];
    list.push({ p: [x, y, 1.7 + 2.0 * rnd(i + 770) + 0.12 * Math.sin(time * 0.3 + i)], w, h: w * [0.78, 0.76][i % 2], r, c, a: 0.55 * (0.6 + 0.4 * Math.sin(time * 0.35 + i * 1.9)), turn: 0.15 * Math.sin(time * 0.1 + i), mirror: i % 2 });
  }
  return list;
}

// dust the train throws up: every cloud belongs to one place on the platform, rises when the train passes there and settles after it
function dust(S, m, time, pal, over) {
  if (m.run < 0.15) return [];
  const c = light(pal, EARTH), list = [], head = NOSE + m.run + 30 * ease(0.93, 1, m.u), tail = head - TRAIN, power = ease(0.3, 9, m.run), B = S.fx.bank, P = S.fx.puff;
  for (let i = 0; i < 62; i++) {
    const X = -16 + i * 1.7 + 1.2 * rnd(i + 31), a = head - X, b = tail - X; if (a < 0) continue;
    const settle = Math.exp(-Math.max(0, b - 1) / 15), wake = ease(-3, 3, b), drift = 0.14 * Math.min(a, 44) * (0.5 + rnd(i)), k = i % 3;
    // low rolling clouds along the edge
    let w = (4.2 + 3.4 * rnd(i + 60)) * (1 + 0.012 * Math.max(0, b)), h = w * [0.285, 0.244, 0.158][k] * mix(0.95, 1.35, wake), al = (over ? 0.20 : 0.62) * ease(0, 5, a) * settle * mix(0.55, 1, wake) * power * (0.6 + 0.4 * rnd(i + 90));
    if (al > 0.01) list.push({ p: [X + drift + 0.12 * Math.sin(time * 0.5 + i), over ? -2.0 - 1.8 * rnd(i + 12) : -1.35, (over ? 0.94 : 0.80) + h * 0.22], w, h, r: B[k], c, a: al, mirror: i % 2 });
    // round clouds that whirl up behind the last car
    if (!over && b > 1) { const q = P[i % 2 ? 0 : 4]; w = (1.9 + 1.5 * rnd(i + 45)) * (1 + 0.05 * Math.max(0, b)); al = 0.55 * ease(1, 6, b) * Math.exp(-Math.max(0, b - 2) / 9) * power; if (al > 0.01) list.push({ p: [X + 0.16 * Math.min(b, 22) * (0.5 + rnd(i)), -0.9 + 1.6 * rnd(i + 25), 0.85 + w * 0.28 + 0.02 * Math.max(0, b)], w: w * 1.2, h: w, r: q, c, a: al, turn: (rnd(i + 70) - 0.5) + 0.015 * b, mirror: i % 2 }); }
  }
  return list;
}

function streaks(S, m, pal) {
  if (m.speed < 0.02) return [];
  const c = light(pal), list = [];
  for (let i = 0; i < 16; i++) {
    const R = 30, x = m.x - 9 + ((((i * 5.7 - m.run * (0.5 + 0.35 * rnd(i))) % R) + R) % R), w = 3.5 + 4 * rnd(i + 4), r = S.fx.streak[i % 6];
    list.push({ p: [x, -1.6 - 1.2 * rnd(i + 15), 1.25 + 3.0 * rnd(i + 25)], w, h: 0.10 + 0.08 * rnd(i + 2), r, c, a: 0.34 * m.speed * (0.4 + 0.6 * rnd(i + 44)), mirror: i % 2 });
  }
  return list;
}

// ---------- What nobody can see ----------
// Flat pieces that lie safely inside the platform, its roof and the side of the train (corners in metres). Behind them nothing is painted, which saves half of the work.
function hidden(m) {
  const quad = (x0, x1, a, b) => [x0, ...a, x1, ...a, x0, ...b, x1, ...b], x = m.x + m.lead, far = m.x - 26, tail = m.u > 0 ? x + (-1716 - COACHES * 2382 - 2060) / 217 : far;
  return [quad(far, 46.3, [-15.9, 0.99], [-0.8, 0.99]), quad(far, 42.6, [-10.2, 6.01], [-0.7, 5.585]), quad(Math.max(far, tail), x + 9.5, [0, 1.3], [0, 3.25])];
}

// ---------- One picture ----------
// S: station, m: moment, pics: [a, b] the approved train pictures just before and just after this moment
export function paint(S, m, pics, time, o) {
  const win = windowAt(m.t), box = crop(m, S.W / S.H), rush = o.calm ? 0 : o.rush ?? 0;
  const lens = { ...LENS, run: o.calm ? 0 : RUSH * m.speed * (0.5 + 0.5 * rush), turn: TURN * m.turn * rush };
  if (o.fresh) { S.own = m.own; S.draw(m.t, m.x, win, box, o.open ? null : hidden(m), lens); S.finish(lens); }
  if (o.fine) { S.own = m.own; S.sharpen(m.t, m.x, win, box, hidden(m), lens); }
  const pal = S.slots(m.t, m.x).pal, tidy = o.plain, dx = m.lead * 217;
  S.put('b');
  const span = [NOSE + m.lead + m.x - (m.u > 0 ? TRAIN : 90), NOSE + m.lead + m.x - 3];              // where the train stands: clouds behind it stay behind it
  if (!tidy) { S.sprites(mistBehind(S, m, time, pal)); S.sprites(motes(S, m, time, pal, false)); }
  if (pics) {
    const [a, b] = pics, tail = m.u > 0;
    S.coaches(m.t, dx, tail ? COACHES : 6, tail);
    S.picture(a, b, m.t, dx);
    if (tail) S.picture(a, b, m.t, dx, -1716 - COACHES * 2382);
  }
  if (!tidy) { S.sprites(mistOutside(S, m, time, pal, false)); S.sprites(dust(S, m, time, pal, false)); S.sprites(streaks(S, m, pal)); }
  S.put('f');
  if (!tidy) S.sprites(mistFar(S, m, time, pal), 1, span);
  // the near layers, and between them the mist and dust that hangs at their distance
  const D = S.cur.D, over = tidy ? [] : [...mistOutside(S, m, time, pal, true), ...dust(S, m, time, pal, true), ...motes(S, m, time, pal, true)], part = [[], ...S.near.map(() => [])];
  for (const q of over) { const n = 1 / Math.max(0.3, D[0] * q.p[0] + D[1] * q.p[1] + D[2] * q.p[2] + D[3]); let i = 0; while (i < S.near.length && n > S.near[i].from) i++; part[i].push(q); }
  S.sprites(part[0], 1); S.near.forEach((_, i) => { S.put(i); S.sprites(part[i + 1]); });
}

export { SCREENS, TOTAL, FOLLOW, COUNT, crop };
