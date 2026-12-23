// The page: loads the pictures, follows the scroll and draws only what has changed.
// front.js is the main screen, station.js draws the painted station, ride.js says what happens there and when (settings at the top of each file).
import { mainScreen, LEAD, GLIDE } from './front.js';
import { Station } from './station.js';
import { moment, paint, crop, SCREENS, TOTAL, FOLLOW, COUNT } from './ride.js';

const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), byId = id => document.getElementById(id);
const ride = byId('ride'), stage = byId('stage'), canvas = byId('view'), bar = byId('load'), hint = byId('hint');
const calm = matchMedia('(prefers-reduced-motion: reduce)'), phone = Math.min(screen.width, screen.height) < 500, net = navigator.connection;
const weak = !net ? 0 : net.saveData || /2g/.test(net.effectiveType) ? 2 : /3g/.test(net.effectiveType) ? 1 : 0;      // a weak connection gets smaller pictures: 1 of the train, 2 of the station too
ride.style.height = (LEAD + TOTAL + 1) * 100 + 'svh';
const front = mainScreen(stage, calm);

let S = null, gl = null, ready = false;                       // station
let at = -1, speed = 0, last = 0, run = 0, seen = true;       // scroll: where the page is (in screens), how fast it moves. The station's own way begins after LEAD screens
let drawn = { s: -1, blur: -1, w: 0 }, clock = 0, rest = 0, fine = false, again = false;      // rest: since when nothing moves.  fine: the fine picture for this place is there.  again: a new picture of the train has come
let quality = 1, beat = 0, slow = 0, count = 0, turns = 0;     // speed: how fine the station is drawn, shortest time between two pictures, what they cost

// a still picture is cut like the moving one: same part of the picture on every screen
function cut(img, s) { const [x, y, w, h] = crop(moment(s), stage.clientWidth / (stage.clientHeight || 1)); img.style.objectPosition = `${w < 1 ? x / (1 - w) * 100 : 50}% ${h < 1 ? y / (1 - h) * 100 : 50}%`; }
const poster = stage.querySelector('.poster'); cut(poster, 0);

const goal = () => clamp(-ride.getBoundingClientRect().top / (stage.clientHeight || 1), 0, LEAD + TOTAL), past = v => Math.max(0, v - LEAD);

// ---------- Size ----------
// the canvas: as fine as the screen, up to a sensible number of pixels
function extent() { const w = stage.clientWidth, h = stage.clientHeight, k = Math.min(devicePixelRatio || 1, 2, Math.sqrt((phone ? 1.25e6 : 2.35e6) / (w * h || 1))); return [Math.round(w * k), Math.round(h * k)]; }
function place() {
  const [W, H] = extent(); if (!W || !H || !S) return;
  const fine = Math.min(1, Math.sqrt((phone ? 0.8e6 : 1.7e6) / (W * H))) * quality;
  if (canvas.width !== W || canvas.height !== H) { canvas.width = W; canvas.height = H; }
  if (S.size(W, H, fine, phone ? 2 : 4, phone ? 0 : Math.min(fine / quality, fine * 2.5))) drawn.s = -1;
}

// ---------- Train pictures ----------
// All approved pictures wait on the graphics card, cut to the train, so nothing has to be unpacked while you scroll. They arrive coarse to fine (every 32nd, 16th,
// 8th ...). Between two of them the train slides along its real way (FS_PIC in station.js): that makes every step in between, and a few pictures are enough to start.
const SETS = [{ dir: '../frames/1280/', w: 1280, h: 714 }, { dir: '../frames/1920/', w: 1920, h: 1072 }];
const EVERY = phone || navigator.deviceMemory <= 4 ? 2 : 1, file = new Array(COUNT), cards = new Array(COUNT), order = [];
for (const step of [32, 16, 8, 4, 2, 1]) if (step >= EVERY) for (let i = 0; i < COUNT; i += step) if (!order.includes(i)) order.push(i);
let size = 0, queue = Promise.resolve(), quit = false;
// how many pixels wide one whole picture gets on this screen, at most
const needed = () => { const [W, H] = extent(); return W && H ? W / crop(moment(SCREENS.start + SCREENS.turn), W / H)[2] * 2752 / 4300 : 1280; };
const slot = () => queue = queue.then(() => new Promise(go => { const t = setTimeout(go, 40); requestAnimationFrame(() => { clearTimeout(t); go(); }); }));      // one after the other, one per frame

async function upload(i) {
  const { blob, set } = file[i], [x0, y0, x1, y1] = S.cuts[i], x = Math.floor(x0 * set.w), y = Math.floor(y0 * set.h), w = Math.ceil(x1 * set.w) - x, h = Math.ceil(y1 * set.h) - y, k = Math.min(1, size / set.w);
  const pic = await createImageBitmap(blob, x, y, w, h, { premultiplyAlpha: 'premultiply', colorSpaceConversion: 'none', ...(k < 0.97 && { resizeWidth: Math.round(w * k), resizeHeight: Math.round(h * k), resizeQuality: 'high' }) }).catch(() => createImageBitmap(blob, x, y, w, h));
  if (stage.classList.contains('on')) await slot(); if (gl.isContextLost()) return;
  const old = cards[i]; cards[i] = { i, tex: S.tex(pic), cut: [x / set.w, y / set.h, (x + w) / set.w, (y + h) / set.h] }; pic.close(); if (old) gl.deleteTexture(old.tex); again = true; wake();
}
async function fetchTrain(step) {
  const need = needed(), set = SETS[need > 1340 && !phone && !weak ? 1 : 0]; size = Math.max(1280, Math.ceil(need / 32) * 32);
  let n = 0; const lane = async () => { while (n < order.length && !quit) { const k = n++, i = order[k]; if (k > 3) await loaded; if (quit) break; try {      // four pictures first, then the station, then the others
    const r = await fetch(set.dir + String(i).padStart(3, '0') + '.webp'); if (!r.ok) throw 0; file[i] = { blob: await r.blob(), set }; await known; await upload(i); } catch { /* its neighbours fill the gap */ } step && step(); } };
  await Promise.all(Array.from({ length: 6 }, lane));
}
// the pictures just before and just after a moment
function around(m) {
  const f = m.t * (COUNT - 1); let a = Math.floor(f + 1e-4), b = Math.ceil(f - 1e-4); while (a >= 0 && !cards[a]) a--; while (b < COUNT && !cards[b]) b++;
  if (a < 0) a = b; if (b >= COUNT) b = a; if (!cards[a] || (Math.max(b - a, Math.abs(f - a)) > 8 && !stage.classList.contains('on'))) return null; return [cards[a], cards[b]];
}

// ---------- One step ----------
function tick(now) {
  run = 0;
  if (now - last < beat && at >= LEAD) return wake();        // an even rhythm looks smoother than as many pictures as possible
  const dt = clamp((now - last) / 1000, 0.001, 0.1), to = goal(); last = now;
  if (at < 0) at = to;
  if (calm.matches) { at = to; speed = 0; }
  else {                                                     // a soft spring: starts and stops gently, never swings over
    const w = 1.5 / (at < LEAD ? GLIDE : FOLLOW), n = Math.ceil(dt / 0.008), h = dt / n;
    for (let i = 0; i < n; i++) { speed += (w * w * (to - at) - 2 * w * speed) * h; at += speed * h; }
    if (Math.abs(to - at) < 0.0002 && Math.abs(speed) < 0.002) { at = to; speed = 0; }
  }
  if (hint) hint.classList.toggle('off', at > 0.06);
  const q = Math.min(1, at / LEAD), s = past(at), busy = front.move(q, dt), covered = front.covered(q); bar.classList.toggle('wait', covered);      // covered: the main screen still hides the station
  if (ready && seen) {
    read(); if (!speed) settle(); else if (!timer && s > 0 && dt < 0.09) { count++; slow = slow ? slow * 0.95 + dt * 50 : dt * 1000; }
    const moving = Math.abs(s - drawn.s) > 1e-5, rush = s > 0 ? clamp(Math.abs(speed) / 2.4) : 0, blur = Math.round(rush * 24) / 24, resized = drawn.w !== canvas.width;
    const better = S.finer && !fine && !speed && !moving && now - rest > 260;                      // once it has come to rest, the station is drawn again as fine as the screen
    if (moving || resized || better || (again && !covered) || blur !== drawn.blur || (!calm.matches && !covered && now - clock > 30)) {        // at rest only mist and dust drift on, at half speed
      const m = moment(s), pics = around(m), fresh = moving || resized || (blur !== drawn.blur && m.speed + m.turn > 0);
      if (pics) {
        const watch = fresh && speed && timer && asked.length < 3 && gl.createQuery(); if (watch) { gl.beginQuery(timer.TIME_ELAPSED_EXT, watch); asked.push(watch); }
        if (fresh) { S.mix = 0; fine = false; rest = now; } else if (better) { S.mix = calm.matches || covered ? 1 : 0.02; fine = true; } else if (fine) S.mix = Math.min(1, S.mix + (now - clock) / 320);
        paint(S, m, pics, calm.matches ? 3 : now / 1000, { fresh, fine: better && !fresh, rush: blur, calm: calm.matches });
        if (watch) gl.endQuery(timer.TIME_ELAPSED_EXT);
        if (fresh) drawn = { s, blur, w: canvas.width }; else drawn.blur = blur;
        clock = now; again = false; stage.classList.add('on');
      }
    }
    if (moving || busy || at !== to || (!calm.matches && !covered) || (S.finer && !fine) || (again && !covered)) wake();
  } else { if (!stage.classList.contains('on')) follow(s); if (busy || at !== to) wake(); }
}
function wake() { if (!run) run = requestAnimationFrame(tick); }

// ---------- Speed ----------
// While you scroll, the graphics card's own clock says how long a picture takes (without such a clock: the time between two pictures). If that is too long, or there is
// plenty of room, the station is drawn a little coarser or finer. This happens only at rest and at most four times, so it does not catch the eye.
const asked = []; let timer = null;
function read() {
  while (asked.length && gl.getQueryParameter(asked[0], gl.QUERY_RESULT_AVAILABLE)) { const q = asked.shift(), ms = gl.getQueryParameter(q, gl.QUERY_RESULT) / 1e6; if (!gl.getParameter(timer.GPU_DISJOINT_EXT)) { count++; slow = slow ? slow * 0.9 + ms * 0.1 : ms; } gl.deleteQuery(q); }
}
function settle() {
  if (count < 40 || turns > 3) return;
  const want = timer ? clamp(quality * Math.sqrt(Math.max(7 / Math.max(slow - 4.5, 1), 0.3)), 0.5, 1) : slow > 27 ? Math.max(0.5, quality * 0.85) : quality;
  if (timer) beat = slow < 5.5 ? 0 : 10.5;
  if (want < quality * 0.93 || want > quality * 1.07) { quality = want; turns++; place(); } slow = count = 0;
}

// Before the scene shows up, a few pictures are drawn and timed. A slower graphics card gets a slightly coarser station (the train always keeps its full sharpness),
// and half of the pictures on a very fast screen, in an even rhythm. false: far too slow, for example without a graphics card
function tune() {
  timer = gl.getExtension('EXT_disjoint_timer_query_webgl2'); const px = new Uint8Array(4), time = n => { const t = performance.now(); for (let i = 0; i < n; i++) paint(S, moment(0.02 + i * 0.01), cards[0] ? [cards[0], cards[0]] : null, i / 60, { fresh: true, rush: 0.4 }); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); return (performance.now() - t) / n; };
  time(1); let cost = time(1); if (cost < 250) { time(3); cost = Math.min(time(3), time(3)); }      // the very first picture also has to wait for the programs
  for (let i = 0; i < 2 && cost > 14 && quality > 0.5; i++) { quality = Math.max(0.5, quality * Math.sqrt(clamp(8 / (cost - 4.5), 0.2, 0.97))); place(); if (cost < 250) time(1); cost = time(cost < 250 ? 3 : 1); }
  beat = cost < 6 ? 0 : 10.5; drawn.s = -1; return cost < 160 || self.keepScene;
}

// ---------- Start ----------
const early = new Map(), take = u => { const r = early.get(u); early.delete(u); return r || fetch(u); };
function ahead() { const s = phone || weak > 1 ? '_s' : ''; for (const n of ['scene.json', 'signs.json', 'train.json', 'coach.json', 'fx.json', 'model.webp', 'aux.webp', 'clean.webp', 'flow.webp', 'signs.webp', 'brush.webp', 'coach.webp', 'cloth.webp', 'fx.webp', 'left.webp', 'mist.png', 'wobble.png', ...['v1', 'v1b', 'v2', 'v3', 'v4', 'v5', 'v6'].map(v => v + s + '.webp')]) if (!S) { const r = fetch('data/' + n); r.catch(() => {}); early.set('data/' + n, r); } }
let tell, done; const known = new Promise(go => { tell = go; }), loaded = new Promise(go => { done = go; });      // known: how the train pictures are cut.  loaded: the station is there
async function start() {
  gl = canvas.getContext('webgl2', { alpha: false, antialias: false, depth: false, stencil: false, powerPreference: 'high-performance' });
  if (!gl) throw new Error('no webgl2');
  S = new Station(gl);
  let n = 0; const all = 24 + order.length, step = () => { bar.style.transform = `scaleX(${Math.min(1, ++n / all)})`; if (n >= all) bar.classList.add('off'); };
  const get = async u => { const r = await take(u); if (!r.ok) throw new Error(u); step(); return r; };
  const train = fetchTrain(step);
  await S.load('data/', { small: phone || weak > 1, shadow: phone ? 1536 : 2048, samples: phone ? 2 : 4, get, cuts: tell }); done();
  place(); if (!tune()) throw new Error('too slow for the moving scene'); ready = true; wake(); await train; bar.classList.add('off'); if (!cards.some(Boolean)) throw new Error('no pictures of the train');
}
// five still pictures follow the scroll while the scene is loading, and stay if there is no WebGL 2
const stills = [...stage.querySelectorAll('.stills img')];
function follow(s) {
  let k = 0; stills.forEach((p, i) => { if (s >= +p.dataset.from) k = i; });
  if (s > 0.02) stills.forEach((p, i) => { if (!p.src && i <= k + 1) { p.onload = () => { if (!stage.classList.contains('on')) follow(past(goal())); }; p.src = p.dataset.src; cut(p, +p.dataset.from); } });
  while (k && !(stills[k].src && stills[k].complete)) k--; stills.forEach((p, i) => p.classList.toggle('on', i === k && !!p.src));
}
function still() { quit = true; done(); stage.classList.add('plain'); bar.classList.add('off'); wake(); }
canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); ready = false; stage.classList.remove('on'); wake(); });
canvas.addEventListener('webglcontextrestored', () => { cards.fill(undefined); asked.length = 0; timer = null; S = new Station(gl); S.load('data/', { small: phone || weak > 1, shadow: phone ? 1536 : 2048, samples: phone ? 2 : 4 }).then(() => { drawn.s = -1; place(); ready = true; wake(); for (const i of order) if (file[i]) upload(i); }); });
addEventListener('scroll', wake, { passive: true });
new ResizeObserver(() => { cut(poster, 0); place(); wake(); }).observe(stage);
new IntersectionObserver(e => { seen = e[0].isIntersecting; wake(); }).observe(stage);
front.onmove(wake); wake();
// first the main screen gets its pictures and comes up, then the station is made ready behind it. Its files are already on the way meanwhile
front.pictures.then(ahead); front.enter().then(start).catch(e => { console.warn(e); still(); });

