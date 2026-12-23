// The main screen: the painted building of Mumbai CSMT, in layers. It rises out of the mist when the page opens. With the scroll the building, its garden
// and the sky go up, and the station comes from below through the mist. station.js and ride.js take over from there.

// ---------- Settings ----------
export const LEAD = 1.35;                    // screens of scroll until the station stands there alone
const WAY = 1.42;                            // how far the building goes up on that way, in screens
const LAG = 0.40, LANDED = 0.82;             // the station starts this far below its place (in screens) and has arrived after this part of the way
const COVER = 0.12;                          // before this part of the way the station cannot be seen yet
export const GLIDE = 0.16;                   // seconds the main screen takes to catch up with the scroll (the station: FOLLOW in ride.js)
// depth: how much faster (+) or slower (-) than the building a layer goes up, and how far it follows the mouse, in pixels
const DEPTH = { heaven: [-0.10, -3], cloud1: [-0.20, -5], cloud2: [-0.17, -6], cloud3: [-0.10, -8], cloud4: [-0.08, -9], build: [0, 0], trees: [0.022, 4], palm3: [0.012, 3], palm1: [0.03, 6], palm2: [0.03, 6], wall: [0.045, 8] };
const MIST = [[1, 0.13, 0.20, 12], [1.26, 0.05, 0.30, 20]];      // the two banks: speed, extra rise at the start and by when, mouse

const soft = x => { const t = Math.min(1, Math.max(0, x)); return t * t * (3 - 2 * t); }, wait = ms => new Promise(go => setTimeout(go, ms));

export function mainScreen(stage, calm) {
  const front = stage.querySelector('.front'), station = stage.querySelector('.station'), banks = [...stage.querySelectorAll('.mist')], layers = Object.entries(DEPTH).map(([n, d]) => [front.querySelector('.' + n), ...d]);
  const mouse = { x: 0, y: 0, tx: 0, ty: 0 }, state = { q: -1, h: 0, x: 9, y: 9, gone: false };
  const set = (e, x, y) => { e.style.transform = `translate3d(${x.toFixed(2)}px,${y.toFixed(2)}px,0)`; };
  let wake = () => {}, pass; const passed = new Promise(go => { pass = go; });
  if (matchMedia('(hover: hover) and (pointer: fine)').matches) {
    addEventListener('pointermove', e => { if (calm.matches || state.gone || e.pointerType === 'touch') return; mouse.tx = e.clientX / innerWidth * 2 - 1; mouse.ty = e.clientY / innerHeight * 2 - 1; wake(); }, { passive: true });
    document.documentElement.addEventListener('pointerleave', () => { mouse.tx = mouse.ty = 0; if (!state.gone) wake(); });
  }

  // q: 0 the main screen, 1 the station alone.  true: something still moves by itself
  function move(q, dt = 0.016) {
    const h = stage.clientHeight, k = 1 - Math.exp(-Math.min(dt, 0.034) * 4); mouse.x += (mouse.tx - mouse.x) * k; mouse.y += (mouse.ty - mouse.y) * k;
    const busy = q < 1 && Math.abs(mouse.tx - mouse.x) + Math.abs(mouse.ty - mouse.y) > 0.002; if (!busy) { mouse.x = mouse.tx; mouse.y = mouse.ty; }
    if (q === state.q && h === state.h && mouse.x === state.x && mouse.y === state.y) return busy;
    Object.assign(state, { q, h, x: mouse.x, y: mouse.y });
    if (q > 0.35) pass();
    const gone = q >= 1; if (gone !== state.gone) { state.gone = gone; stage.classList.toggle('gone', gone); }
    set(station, 0, calm.matches ? 0 : h * LAG * Math.pow(Math.max(0, 1 - q / LANDED), 1.6)); if (gone) return false;
    const way = WAY * q * h, flat = calm.matches ? 0 : 1; set(front, 0, -way);
    for (const [e, d, m] of layers) if (e) set(e, -m * mouse.x, (-d * way - m * 0.4 * mouse.y) * flat);
    banks.forEach((e, i) => { const [v, more, by, m] = MIST[i]; set(e, -m * mouse.x, -v * way - more * h * soft(q / by) - m * 0.4 * mouse.y); });
    return busy;
  }

  // The pictures are unpacked before they show, so nothing pops in: first sky and mist, then the building, the rest whenever it has come.
  // Whoever scrolls on (or opens the page further down) does not have to wait for it
  const sky = new Image(), all = [...stage.querySelectorAll('.front img, .mist img')], got = s => Promise.race([Promise.all([...stage.querySelectorAll(s)].map(i => i.decode().catch(() => {}))), wait(9000)]);
  sky.src = 'front/sky.webp'; for (const i of all) i.decode().catch(() => {}).then(() => i.classList.add('got'));
  const pictures = got('.front img, .mist img');
  async function enter() {
    if (!calm.matches) {
      await Promise.race([Promise.all([sky.decode().catch(() => {}), got('.mist.a img')]), passed]); if (state.q < 0.35) { stage.classList.add('air'); await Promise.race([Promise.all([got('.house img'), wait(450)]), passed]); }
      if (state.q < 0.35) { stage.classList.add('near'); await wait(90); stage.classList.add('here', 'rise'); return Promise.race([wait(2600), passed]); }
    }
    stage.classList.add('here');
  }
  return { move, enter, pictures, covered: q => q < COVER, onmove: f => { wake = f; } };
}
