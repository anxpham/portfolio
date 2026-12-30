// viewer.js: the controls around a chip. Drag to turn, scroll to zoom, spread the layers, hide them, fly to a spot.
import { Pointer } from './point.js?v=192';
import { ChipView, loadChip, smooth } from './chip.js?v=192';

export const PALETTE = {
  nwell: ['#262626', 0], pwell: ['#5c5c5c', 0], diff: ['#4fa884', 0], tap: ['#3f7f8f', 0], poly: ['#a01222', 0], licon: ['#b7c1c3', 1], li1: ['#90a5ad', 1], mcon: ['#b7c1c3', 1],
  met1: ['#2a8fb5', 1], via: ['#c4cccd', 1], met2: ['#bf150c', 1], via2: ['#c4cccd', 1], met3: ['#d6a02c', 1], via3: ['#c4cccd', 1], met4: ['#984109', 1], via4: ['#c4cccd', 1], met5: ['#8c989b', 1], ram: ['#5c4a52', 0],
  ndiff: ['#4fa884', 0], pdiff: ['#c9963a', 0], cont: ['#b7c1c3', 1], m1: ['#2a8fb5', 1], via1: ['#c4cccd', 1], m2: ['#bf150c', 1], m3: ['#d6a02c', 1], m4: ['#984109', 1], m5: ['#a3afb1', 1],
};
export const BG = '#f2f2f1';
// the same layers on a charcoal die, for the top view: a dark ground like a layout tool, neutral, with light vias
const via = '#f2f2f0', INK = { die: '#1f1f1f', nwell: '#302e28', pwell: '#1f1f1f', licon: via, mcon: via, cont: via, via, via1: via, via2: via, via3: via, via4: via, poly: '#b01a2a', met1: '#3aa7d0', m1: '#3aa7d0', met2: '#d8281b', m2: '#d8281b', met4: '#dc6a30', m4: '#dc6a30', met5: '#a7b1b4', m5: '#a7b1b4', ram: '#b59aa3' };
const SKY = { palette: PALETTE, slices: ['poly', 'li1', 'met1', 'met2', 'met3', 'met4', 'met5'], top: ['met4', 'via4', 'met5'], power: { met4: [3.1, 25.8, 7.01, 11.21], met5: [4.8, 32, 7.3, 16.9] }, bg: BG, outlined: ['diff'], mapFrom: 260, mapAt: 'met3', gatesFrom: 240, plainFrom: 125, slab: 26,
  liftGroup: { nwell: 0, diff: 0, tap: 0, poly: .5, licon: .5, li1: 1, mcon: 1, met1: 2, via: 2, met2: 3, via2: 3, met3: 4, ram: 4, via3: 4, met4: 5, via4: 5, met5: 6 } };
const FREE = { palette: PALETTE, slices: ['poly', 'm1', 'm2', 'm3', 'm4', 'm5'], outlined: ['ndiff', 'pdiff'], bg: BG, slab: 4, covSize: 2048,
  liftGroup: { nwell: 0, pwell: 0, ndiff: 0, pdiff: 0, poly: .5, cont: .5, m1: 1, via1: 1, m2: 2, via2: 2, m3: 3, via3: 3, m4: 4, via4: 4, m5: 5 } };
// how each metal layer sends light back in the realistic look: straight back, then split by lines along x (wide and fine spacing) and by lines along y
export const PHOTO = { met5: [1, 0, 0, 0], via4: [.9, 0, 0, 0], met4: [.92, 0, 0, .12], via3: [.7, 0, 0, 0], met3: [.70, 1, 0, 0], via2: [.5, 0, 0, 0], met2: [.52, 0, .3, 1], via: [.4, 0, 0, 0], met1: [.42, 0, .6, .5], li1: [.26, 0, .6, 1] };
// an analog chip: how high each layer lies, and its colour
export const ANALOG = { nwell: [.07, .24, .20, .25], pwell: [.06, .22, .19, .21], ndiff: [.12, .40, .25, .25], pdiff: [.12, .40, .31, .18], poly: [.2, .17, .33, .29], cont: [.3, .16, .15, .13], m1: [.48, .47, .43, .38], via1: [.52, .30, .28, .24], m2: [.60, .56, .51, .44], via2: [.62, .32, .30, .26], m3: [.72, .65, .59, .50], via3: [.76, .36, .33, .28], m4: [.85, .73, .67, .57], via4: [.88, .4, .37, .32], m5: [.98, .82, .77, .68] };
export const PHOTO45 = { m5: [1, 0, 0, 1], via4: [.9, 0, 0, 0], m4: [.92, 1, 0, 0], via3: [.7, 0, 0, 0], m3: [.70, 0, .5, .5], via2: [.5, 0, 0, 0], m2: [.52, 0, .5, .5], via1: [.4, 0, 0, 0], m1: [.42, 0, .5, .5], cont: [.3, 0, 0, 0], poly: [.2, 0, 0, 0] };
export const small = () => matchMedia('(max-width: 760px)').matches;
export const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
export function makeView(canvas, layout, over = {}) {
  const base = { ...(layout.index.met1 !== undefined ? SKY : FREE), ink: INK }, phone = small();
  return new ChipView(canvas, layout, { ...base, room: .92, maxDpr: phone ? 1.6 : 2, covSize: phone ? 1024 : base.covSize || 1024, ...over });
}
// Fast screens show 144 to 240 pictures a second. 70 to 90 look just as smooth, for half the work or less, so there every second or third one is drawn. Up to
// 120 a screen gets every picture. Call it with the time of each frame; it gives back how long to wait since the last drawing, in ms
export const pace = () => { let beat = 16.7, was = 0; return now => { const d = now - was; was = now; if (d > 2 && d < 40) beat += (Math.min(d, 17) - beat) * .06; return (Math.max(1, Math.round(11.5 / beat)) - .5) * beat; }; };
// Is this wheel event from a touchpad? A mouse wheel turns in notches of 120, or of 4.000244 pixels on a Mac. Fingers move in small steps and in any direction.
// Decided at the start of every swipe, and remembered for the next visit, so the text under the chip fits from the beginning
let pad = (() => { try { const p = localStorage.getItem('touchpad'); if (p) return p === '1'; } catch { /* no storage: guess */ } return /Mac/.test(navigator.platform) && !navigator.maxTouchPoints; })(), padAt = 0;
function fingers(e) {
  const now = performance.now(), fresh = now - padAt > 180, x = Math.abs(e.deltaX), y = Math.abs(e.deltaY), was = pad; padAt = now;
  if (e.deltaMode) pad = false; else if (x && y) pad = true; else if (e.ctrlKey) { if (y && y < 45) pad = true; else if (y) pad = false; } // a pinch arrives as small turns of the wheel with ctrl held down
  else if (fresh) { const n = Math.abs(e.wheelDeltaY || e.wheelDeltaX || 0), d = x + y, m = d / 4.000244140625; pad = !(n >= 120 && n % 120 === 0 || d % 1 && Math.abs(m - Math.round(m)) < 1e-3); }
  if (pad !== was) try { localStorage.setItem('touchpad', pad ? '1' : '0'); } catch { /* fine without */ }
  return { fresh, changed: pad !== was };
}
// Run a long job a few milliseconds at a time so the page stays smooth.
export const spread = (gen, onStep) => new Promise(res => { const go = () => { const t = performance.now(); let s; do { s = gen.next(); if (s.done) return res(s.value); } while (performance.now() - t < 9); onStep?.(s.value); requestAnimationFrame(go); }; go(); });

const NAMES = [[/^edfxtp/, 'Flip-flop with an enable'], [/^s?edf|^df/, 'Flip-flop'], [/^dl[xr]/, 'Latch'], [/^dly|^clkdly/, 'Delay buffer'], [/^clkinv/, 'Clock inverter'], [/^clkbuf/, 'Clock buffer'], [/^inv/, 'Inverter'], [/^buf/, 'Buffer'], [/^ha/, 'Half adder'], [/^fa/, 'Full adder'], [/^mux/, 'Multiplexer'], [/^xnor/, 'XNOR gate'], [/^xor/, 'XOR gate'], [/^nand/, 'NAND gate'], [/^nor/, 'NOR gate'], [/^and/, 'AND gate'], [/^or/, 'OR gate'], [/^conb/, 'Constant 0 or 1'], [/^fill/, 'Filler (empty)'], [/^tap/, 'Well contact'], [/^[ao]\d/, 'Combined AND/OR gate']];
export const plainName = n => (NAMES.find(([r]) => r.test(n)) || [0, 'Logic gate'])[1];
const nice = um => um >= 1000 ? +(um / 1000).toPrecision(3) + ' mm' : um >= 1 ? +um.toPrecision(3) + ' µm' : Math.round(um * 1000) + ' nm';
export function scaleBar(el, view) {              // a ruler that always shows a round number
  const per = view.cam.width / view.cv.clientWidth, want = per * 110, p = 10 ** Math.floor(Math.log10(want)), v = [1, 2, 5, 10].map(k => k * p).filter(k => k <= want).pop(); const t = nice(v), w = v / per + 'px'; if (el.firstChild.textContent !== t) el.firstChild.textContent = t; if (el.lastChild.style.width !== w) el.lastChild.style.width = w; // only what changed
}
export function flight(from, to, t, ease) {       // zoom smoothly towards a point
  const e = ease ? ease(t) : t < .5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2, w = from.width * (to.width / from.width) ** e, k = Math.abs(from.width - to.width) < 1e-6 ? 1 - e : (w - to.width) / (from.width - to.width), m = (a, b) => b + (a - b) * k, l = (a, b) => a + (b - a) * e;
  return { width: w, x: m(from.x, to.x), y: m(from.y, to.y), z: l(from.z || 0, to.z || 0), az: l(from.az, to.az), el: l(from.el, to.el), flat: l(from.flat || 0, to.flat || 0), sx: l(from.sx || 0, to.sx || 0), sy: l(from.sy || 0, to.sy || 0) };
}

// ---------------------------------------------------------------- a chip with its toolbar
const sets = o => { let at = 0; return (o.sets || [o.spots.length]).map(n => Array.from({ length: n }, () => at++)); };
export class Explorer {
  // o: { id, label, size: [name, size of a real layout], poster, url or layout, extra, map, view, min, spots: [{name, cam, lift, hide}], sets: how many spots stand together in one row of buttons, layers: [[name, [ids], colour]], ready, tap, name, tags }
  constructor(root, o) {
    this.root = root; this.o = o; this.live = null; this.lift = 0; this.at = 0; this.top = this.photo = this.real = false; root.className = o.size ? 'viewer real' : 'viewer';
    root.innerHTML = `<div class="stage"><img class="poster" src="${o.poster}" alt="${o.label}" loading="lazy"><canvas tabindex="0" role="img" aria-label="${o.label} Drag to turn it."></canvas><canvas class="veil" aria-hidden="true" hidden></canvas><div class="tags"></div><p class="where" hidden></p>
      <p class="tip" hidden></p><p class="load"><span>Loading the 3D view</span><i></i></p><div class="ruler" hidden><span></span><i></i></div>${o.size ? `<p class="whole"><b>${o.size[0]}</b> ${o.size[1]}${o.layers.some(q => q[2] === 'grid') ? '<button type="button" class="strap" data-grid="1" aria-pressed="false">Power grid layer is <span>off</span></button>' : ''}</p>` : ''}<p class="hint"></p>${o.tour ? `<div class="tour"><button type="button" data-t="play"><svg width="12" height="14" viewBox="0 0 12 14" aria-hidden="true"><path d="M0 0 12 7 0 14z"/></svg>Play tour</button><div class="told" hidden><p aria-live="polite"></p><div class="go"><button type="button" class="soft" data-t="back">Back</button><button type="button" data-t="next">Next</button><button type="button" class="soft" data-t="stop">Stop</button></div><div class="bar" aria-hidden="true">${o.tour.map(() => '<i><b></b></i>').join('')}</div></div></div>` : ''}
      <div class="views"><div class="look" role="group" aria-label="How to look"><button type="button" data-v="3d">3D</button><button type="button" data-v="top">Top view</button>${o.photo ? '<button type="button" data-v="photo">Realistic look</button>' : ''}</div><div class="spots" role="group" aria-label="Where to look">${sets(o).map(q => `<div class="set">${q.filter(i => !o.spots[i].quiet).map(i => `<button type="button" data-s="${i}"${i ? '' : ' class="on"'}>${o.spots[i].name}</button>`).join('')}</div>`).join('')}</div></div>
      <div class="zoom"><button type="button" data-z="in" aria-label="Zoom in">+</button><button type="button" data-z="out" aria-label="Zoom out">−</button><button type="button" data-z="full" aria-label="Full screen"><svg width="17" height="17" viewBox="0 0 17 17" fill="none" stroke="currentColor" stroke-width="1.7"><path d="M1 6V1h5M11 1h5v5M16 11v5h-5M6 16H1v-5"/></svg></button></div></div>
      <div class="tools"><div class="layers" role="group" aria-label="Show or hide layers">${o.layers.map(([n, , c], i) => /well/.test(c) ? '' : `<button type="button" aria-pressed="${c !== 'grid'}" data-l="${i}"><i${c === 'via' || c === 'grid' ? ` class="${c}"` : ` style="background:${c[0] === '#' ? c : PALETTE[c][0]}"`}></i><span>${n.replace(' interconnect', '<span class="more">$&</span>')}</span></button>`).join('')}</div>
      <label class="lift">Space between layers <input type="range" min="0" max="1" step=".01" value="0"></label></div>`;
    const $ = q => root.querySelector(q); this.cv = $('canvas'); this.tip = $('.tip'); this.ruler = $('.ruler'); this.bar = $('.load'); this.slide = $('.lift input'); if (o.lift === 0) $('.lift').hidden = true;
    this.click = e => { let b = e.target.closest('button'), d = b?.dataset; if (!b) return; if (d.grid) { b = this.root.querySelector(`[data-l="${this.o.layers.findIndex(q => q[2] === 'grid')}"]`); d = b.dataset; } // the note about the power grid is the same switch as its layer
      if (d.t) { d.t === 'play' ? this.show(0) : d.t === 'stop' ? this.halt(true) : this.turnTo(d.t === 'next' ? 1 : -1); return; } this.halt(); if (this.opening && (d.l || d.z && d.z !== 'full')) { this.root.classList.add('used'); this.opened(); } if (d.s) this.goto(+d.s); else if (d.v) { this.see(d.v); const c = this.view?.cam, w = c && d.v === '3d' && this.home(); if (w && !this.path && c.width > w * 1.005) this.fly({ ...c, width: w }); /* that far out it would look real */ } else if (d.l) { this.toggle(+d.l, b); if (this.o.layers[d.l][2] === 'grid') { this.power = b.getAttribute('aria-pressed') === 'true'; } } else if (d.z === 'full') this.full(); else if (d.z) this.nudge(d.z === 'in' ? .55 : 1 / .55); };
    root.addEventListener('click', this.click); root.classList.toggle('guided', !!o.tour); if (o.tour) this.pointer = new Pointer($('.stage')); this.mode(false); this.slide.addEventListener('input', () => { const l = +this.slide.value; if (this.photo) this.see('3d'); if (this.top) this.look(false); if (this.then) { this.skip(); this.end(); } const c = this.view?.cam, d = l - this.lift; if (c && !this.view.cut && !this.path) { c.el = Math.max(14, Math.min(85, c.el - 15 * d)); c.width *= 1.3 ** d; } /* the whole chip needs more room when it comes apart */ this.lift = this.slide.value = l; if (this.path) this.path.l1 = this.path.l0 = this.lift; this.draw(); });
    const views = $('.views'), tools = $('.tools'), room = () => { this.head = views.offsetHeight + 30; root.style.setProperty('--views', views.offsetHeight + 'px'); root.style.setProperty('--tools', tools.offsetHeight + 'px'); };
    this.fits = new ResizeObserver(room); this.fits.observe(tools); this.fits.observe(views); room(); // the picture takes the room the layers leave, and the chip the room under the buttons
    this.controls(); this.wake = () => this.draw(); document.addEventListener('fullscreenchange', this.wake);
    this.io = new IntersectionObserver(q => { const e = q.at(-1); /* the newest message, there can be more than one */ this.seen = e.isIntersecting; if (this.seen) this.draw(); }, { rootMargin: '320px 0px' }); this.io.observe(root);
  }
  async start() {
    const bar = this.bar.lastChild;
    try {
      const [layout, extra] = await Promise.all([this.o.layout || loadChip(this.o.url, n => { bar.style.width = Math.min(1, n / (this.o.bytes || 3e5)) * 55 + '%'; }), this.o.extra ? fetch(this.o.extra).then(r => r.json()) : null]);
      if (this.gone) return; const v = this.view = makeView(this.cv, layout, this.o.view); Object.assign(v.cam, this.pose(0)); this.hideAll(this.o.spots[0]); this.sync(); v.gridA = v.gridOn; v.alpha = this.goal.slice();
      const real = !!this.o.photo && !calm(), show = p => { bar.style.width = 55 + p * 45 + '%'; }; if (this.o.map && !real) await this.paint(false, show); if (this.gone) return;
      this.o.ready?.(this, extra); if (!(this.o.map && real)) for (let n = 0; n < 240 && v.render(); n++) { await new Promise(requestAnimationFrame); if (this.gone) return; } // finish the first picture before showing it
      if (real) { await this.paint(true, show); if (this.gone) return; if (v.shot) this.unveil(); }
      this.loop(); this.root.classList.add('ready'); this.ruler.hidden = this.o.ruler === false; setTimeout(() => this.bar.remove(), 400);
    } catch (e) { if (this.gone) return; console.warn('3D view unavailable:', e.message); this.fail(); }
  }
  // A chip first shows itself the way it would really look, whole and under a lamp. After two seconds on the screen it turns into its metal colours, and
  // that also shows what the button does. The real wires are made ready in the meantime
  unveil() {
    const w = Math.max(0, this.whole()); this.opening = { from: 0 }; this.at = w; this.root.querySelectorAll('[data-s]').forEach(b => b.classList.toggle('on', +b.dataset.s === w)); this.hideAll(this.o.spots[w]); this.view.alpha = this.goal.slice();
    this.photo = true; Object.assign(this.view.cam, this.pose(w)); this.mode(false); this.view.gridA = this.view.gridOn; this.view.mix = 1; this.lamp(.016, performance.now()); this.view.render();
  }
  // true while the light may rest: the chip is not on the screen yet
  opens(now) {
    const o = this.opening; if (!o.from) { const r = this.cv.getBoundingClientRect(), on = Math.min(r.bottom, innerHeight) - Math.max(r.top, 0); if (on < Math.min(r.height, innerHeight) * .6) return true; o.from = now; }
    if (now - o.from > 2000 && (!this.o.map || this.view.map) && !this.busy) this.opened(); return false;
  }
  opened() {
    const used = this.root.classList.contains('used'), w = this.at; this.opening = null; this.photo = false; this.soft = .001; this.hold = true; this.mode(false); this.root.classList.toggle('used', used);
    if (w !== 0 && !used) this.goto(0); this.draw();
  }
  fail() { this.root.classList.add('flat'); this.bar.innerHTML = '<span>This browser can’t show the 3D view, so here is a still picture.</span>'; this.o.flat?.(); }
  close() { if (this.gone) return; this.gone = true; cancelAnimationFrame(this.raf); this.root.removeEventListener('click', this.click); this.io.disconnect(); this.fits.disconnect(); this.ro?.disconnect(); document.removeEventListener('fullscreenchange', this.wake); document.removeEventListener('pointerdown', this.away); removeEventListener('scroll', this.rolled); this.view?.free(); }
  // where the camera stands for a part: its own angle in 3D, or straight above it, north up, the way layout tools show a chip
  pose(i, cam) {
    const s = this.o.spots[i], c = cam || (this.tour?.cam && i === this.at ? { ...s.cam, ...this.tour.cam } : s.cam), H = Math.max(1, this.cv.clientHeight), bar = Math.min(.3, this.head / H), told = this.tour && this.root.querySelector('.told'), low = told ? Math.min(.36, (told.offsetHeight + parseFloat(getComputedStyle(told.parentNode).bottom) + 8) / H) : 0, asp = this.cv.clientWidth / H / (1 - bar - low), fit = (w, h) => Math.max(w, h * asp); // both the width and the height must fit, under the row of buttons and above what the tour says
    if (!this.top) return { sx: 0, flat: 0, ...c, sy: (c.sy || 0) * (1 - bar) - bar / 2 + low / 2, width: fit(c.width, c.h) };
    const v = this.view, q = s.cut, part = q && (q[2] - q[0]) / c.width, die = v.o.die || [0, 0, v.W, v.H], b = part > .3 && part < 1.4 ? q : !q && c.width > v.W * .9 ? die : null, over = { sx: 0, sy: -bar / 2, az: 0, el: 90, flat: 1 };
    if (b) return { ...over, x: (b[0] + b[2]) / 2, y: (b[1] + b[3]) / 2, width: fit((b[2] - b[0]) * 1.06, (b[3] - b[1]) * (s.tags?.length ? 1.2 : 1.055)) };
    const w = fit(c.width, c.h), inside = (x, lo, hi, w) => q || w > hi - lo ? x : Math.min(hi - w * .46, Math.max(lo + w * .46, x)); // a close view near the edge does not show empty table
    return { ...over, x: inside(c.x, die[0], die[2], w), y: inside(c.y, die[1], die[3], w / asp), width: w };
  }
  // 3d, top or photo. The photo is the realistic look: the whole chip in 3D under a lamp. See auto() for the change between it and 3D
  see(way) {
    const v = this.view, c = this.path?.to || v?.cam, top = way === 'top'; this.opening = null; this.soft = 0; this.photo = this.real = way === 'photo';
    if (this.photo && v && (this.part || this.lift > .02 || c.width < Math.max(v.W, v.H) * 1.2 || Math.abs(c.x - v.W / 2) > v.W * .3)) { if (this.then) { this.skip(); this.end(); } this.mode(false); this.goto(this.whole()); }
    else if (this.top === top) this.mode(top); else this.look(top);
    this.draw();
  }
  // From far away the chip looks real, from nearby it is the 3D drawing, and the zoom itself mixes the two: a hint of the rainbow first, then more and more of
  // it. blend: how real it looks at this zoom, 0 to 1. If you chose the realistic look, it stays that way until the wires would look flat, and comes back when
  // you zoom out again. this.real: what you chose. this.photo: which of the two you mostly see, for the buttons
  home() { return Math.max(this.pose(Math.max(0, this.whole())).width, this.part ? 0 : this.pose(this.at).width); } // the zoom of the whole chip, or of a view that needs even more room
  blend() { if (this.top || this.part) return 0; return smooth(1, 1.19, this.view.cam.width / this.home()) * (1 - smooth(0, .1, this.lift)); }
  auto() {
    if (this.path || this.then || this.opening) return; const v = this.view, w = v.cam.width; if (this.tour) { this.was = w; this.hold = false; return; } const was = this.was ?? w; this.was = w; if (this.hold) { this.hold = false; return; }
    if (this.top || this.part || this.lift > .02) { this.soon = false; return; } const S = Math.max(v.W, v.H), b = this.real ? 0 : this.blend(); this.soon = !this.photo && w > this.home() * .96;
    if (this.photo ? this.real ? w < S : b < .4 : this.real ? was <= S * 1.2 && w > S * 1.2 : b > .5) { const used = this.root.classList.contains('used'); this.photo = !this.photo; this.mode(false); this.root.classList.toggle('used', used); this.draw(); }
  }
  whole() { const S = this.o.spots; let w = -1; S.forEach((q, i) => { if (!q.lift && !q.board && !q.cut && !q.only && !q.part && (w < 0 || q.cam.width > S[w].cam.width)) w = i; }); return w; }
  mode(top) {
    if (top) this.photo = false; this.top = top; this.root.querySelectorAll('[data-v]').forEach(b => { const on = b.dataset.v === (top ? 'top' : this.photo ? 'photo' : '3d'); b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); });
    this.say(this.photo); this.root.classList.remove('used'); if (this.view && this.o.photo) this.grid(this.strapped(this.o.spots[this.at].lift));
  }
  say(lit) {
    const touch = matchMedia('(hover: none)').matches; this.lit = lit; this.root.classList.toggle('lit', lit);
    this.root.querySelector('.hint').textContent = lit ? (this.o.from || 'Drawn from the layout, not a real photo') + (touch ? '' : '. Drag to turn, move the mouse to move the light') : touch ? `Swipe sideways to ${this.top ? 'move' : 'turn'}, pinch to zoom` : this.top ? `Drag to move, ${pad ? 'pinch' : 'scroll'} to zoom` : pad ? 'Drag to turn, pinch to zoom, then two fingers to move' : 'Drag to turn, right or wheel button to move, scroll to zoom';
  }
  // between 3D and the top view the place and the zoom stay, unless the part still sits in its own pose: then it is centred again
  look(top) {
    if (this.top === top) return; const v = this.view, S = this.o.spots, s = S[this.at]; if (!v) { this.mode(top); return; }
    if (this.then) { this.skip(); this.end(); } const p = this.pose(this.at), c = this.path ? this.path.to : v.cam, own = Math.abs(p.x - c.x) + Math.abs(p.y - c.y) < c.width * .04 && Math.abs(Math.log2(p.width / c.width)) < .08; this.mode(top);
    if (top && (s.lift || s.board)) { this.goto(this.whole()); return; } // lifted layers say nothing from above, so show the whole chip
    const to = this.pose(this.at); this.fly(own ? to : { ...to, x: c.x, y: c.y, width: c.width }, top ? 0 : s.lift || 0); this.path.ms = 1200;
  }
  goto(i) {
    const s = this.o.spots[i], all = i === this.whole(); this.at = i; this.hold = true; this.opening = null; if (this.top && (s.lift || s.board)) this.mode(false); else if (!this.top && this.photo !== !!(this.real && all)) { this.photo = !!(this.real && all); this.mode(false); } const box = this.root.querySelector('.spots'); box.querySelectorAll('button').forEach((b, k) => { b.classList.toggle('on', k === i); if (k === i && box.scrollWidth > box.clientWidth) box.scrollTo({ left: b.offsetLeft - box.offsetLeft - (box.clientWidth - b.offsetWidth) / 2, behavior: calm() ? 'auto' : 'smooth' }); }); if (!this.view) return;
    this.then = null; this.aim(null); const next = s.cut || s.only ? s : null, now = this.part || null;
    if (!calm() && this.o.lift !== 0 && next !== now && (next?.lift || now?.lift)) { this.unfold(i, s, next, now); return; }
    // from the whole chip to one part: fly there first, so it is clear where the part sits, then let the rest fade away
    if (next && !now && !calm()) { this.fly(this.pose(i), 0); this.aim(s.cut); this.then = () => { this.aim(null); this.settle(i, s, next, 'in'); }; return; }
    this.settle(i, s, next, next === now ? '' : next ? 'swap' : 'out');
  }
  // to and from the exploded view, one thing at a time: fly there flat, swap what is shown while the camera holds still, then lift the layers
  unfold(i, s, next, now) {
    const to = this.pose(i), flat = c => ({ ...c, el: Math.max(c.el, 46) }), q = [], swap = () => this.swap(s, next);
    if (now?.lift && this.lift > .02) q.push(() => { this.tags([]); this.fly(flat(this.view.cam), 0); this.path.ms = 800; });
    if (next?.lift) q.push(() => { this.fly(flat(to), 0); if (!now) this.aim(s.cut); }, swap, () => { this.namesOf(s.cut); this.cutTags = true; this.fly(to, s.lift); this.path.ms = 1300; });
    else if (next) q.push(() => { this.fly(to, 0); this.aim(s.cut); }, swap); else q.push(swap, () => this.fly(to, 0));
    const run = k => { q[k](); if (q[k + 1]) this.then = () => run(k + 1); }; run(0);
  }
  swap(s, next) {
    this.aim(null); this.still(); this.slow = 'mid'; this.part = next; this.o.leave?.(this, s); this.hideAll(s); this.view.alpha = this.goal.slice(); this.view.cut = s.cut || null; this.view.show?.(s.only || null);
    this.tags(s.tags || []); this.cutTags = !!(s.cut || s.tags); this.place(s); this.fly({ ...this.view.cam }, this.lift); this.path.ms = 520; this.path.wait = true;
  }
  settle(i, s, next, how) {
    if (how) this.still(); this.slow = how === 'in' || how === 'out'; this.part = next; this.o.leave?.(this, s); this.hideAll(s); this.fly(this.pose(i), s.lift || 0);
    if (how && !calm()) {
      const to = this.path.to; this.view.alpha = this.goal.slice();
      if (how === 'in') { this.path.from = { ...to }; this.path.l0 = 0; this.path.ms = 1000; }       // already there: only the layers may still lift
      if (how === 'swap') { this.path.from = { ...to, width: to.width * 1.22, az: to.az + (this.top ? 0 : 9) }; this.path.ms = 1100; this.path.l0 = 0; }
    }
    // the exploded view cuts a block out of the chip and names each layer
    this.view.cut = s.cut || null; this.view.show?.(s.only || null); if (s.cut && !s.tags) this.namesOf(s.cut); else if (s.tags || this.cutTags) this.tags(s.tags || []); this.cutTags = !!(s.cut || s.tags); this.place(s);
  }
  // a thin frame round the part the camera is heading for
  aim(c) {
    const v = this.view, show = c && (c[2] - c[0]) * (c[3] - c[1]) < v.W * v.H * .5; if (!show) { if (v.quads.aim) v.quads.aim.hidden = true; return; }
    const top = Math.max(...v.L.layers.map((_, l) => v.z(l)[1])), q = v.setQuads('aim', [{ x: (c[0] + c[2]) / 2, y: (c[1] + c[3]) / 2, w: c[2] - c[0], h: c[3] - c[1], z: top, color: [1, 1, 1], a: 1 }], 1); q.through = true; q.hidden = false;
  }
  // say how small a cut-out block is, and mark on a tiny plan of the chip where it came from
  place(s) {
    this.root.classList.toggle('inpart', !!(s.cut || s.only));
    const el = this.root.querySelector('.where'); el.hidden = !s.where && !s.note; if (el.hidden) return; el.classList.toggle('note', !!s.note); if (s.note) { el.innerHTML = `<span>${s.note}</span>`; return; }
    const [what, W, H] = s.where, c = s.cut, w = c[2] - c[0], h = c[3] - c[1], k = 76 / Math.max(W, H), n = W * H / (w * h), r = n > 100 ? Math.round(n / 50) * 50 : Math.round(n), mx = c[0] * k + 1, my = (H - c[3]) * k + 1;
    el.innerHTML = `<svg width="${W * k + 2}" height="${H * k + 2}" aria-hidden="true"><rect class="die" x="1" y="1" width="${W * k}" height="${H * k}"/><rect class="spot" x="${mx}" y="${my}" width="${w * k}" height="${h * k}"/>${w * k < 12 ? `<circle cx="${mx + w * k / 2}" cy="${my + h * k / 2}" r="8"/>` : ''}</svg><span>${w === h ? `A ${w} µm square` : `A ${w} by ${h} µm block`} cut from the ${what}, about 1/${r} of its area</span>`;
  }
  still() { // hold the last picture until the next one is ready
    const v = this.view, h = this.veil ??= this.root.querySelector('.veil'); clearTimeout(this.veilEnd); v.render(); h.width = this.cv.width; h.height = this.cv.height; h.getContext('2d').drawImage(this.cv, 0, 0); h.className = 'veil'; h.hidden = false; this.held = performance.now();
  }
  reveal() { this.held = 0; this.veil.classList.toggle('slow', this.slow === true); this.veil.classList.toggle('mid', this.slow === 'mid'); this.veil.classList.add('gone'); this.veilEnd = setTimeout(() => { this.veil.hidden = true; }, this.slow ? 750 : 400); }
  namesOf(cut, all) { const v = this.view, T = () => v.thick(), low = { nwell: () => T() * -.2, pwell: () => T() * -.21, base: () => T() * -.72 }; this.tags([...this.o.layers.filter(q => q[2] !== 'via' && (q[1][0] !== 'ram' || all) && !(all && this.o.map && q[2] === 'nwell') && v.L.index[q[1][0]] !== undefined), [v.L.index.pwell === undefined ? 'P-substrate' : 'Substrate', ['base'], v.o.silicon || '#4a4a4a']].map(([n, ids, c]) => ({ at: () => { const d = low[ids[0]]; if (d) return [cut[2], cut[1], d()]; const z = v.z(v.L.index[ids[0]]); return [cut[2], cut[1], (z[0] + z[1]) / 2]; }, html: `<i style="background:${c[0] === '#' ? c : PALETTE[c][0]}"></i>${n}`, cls: 'side' }))); }
  grid(on) { const i = this.o.layers.findIndex(q => q[2] === 'grid'), b = this.root.querySelector(`[data-l="${i}"]`); if (b && (b.getAttribute('aria-pressed') === 'true') !== !!on) this.toggle(i, b); }
  // the power grid covers most of a chip, so it is off until someone turns it on, and then it stays on, in the realistic look too. With the layers pulled apart it is always there: it is what the top layers are made of
  strapped(lift) { return !!(this.power || lift); }
  hideAll({ hide = [], lift }, power = this.strapped(lift)) { this.o.layers.forEach((q, i) => { const b = this.root.querySelector(`[data-l="${i}"]`), on = q[2] === 'grid' ? power : !hide.includes(i); if (b && (b.getAttribute('aria-pressed') === 'true') !== on) this.toggle(i, b); }); }
  toggle(i, b) { const on = b.getAttribute('aria-pressed') !== 'true'; b.setAttribute('aria-pressed', on); if (this.o.layers[i][2] === 'grid') { const n = this.root.querySelector('.strap'); if (n) { n.setAttribute('aria-pressed', on); n.lastElementChild.textContent = on ? 'on' : 'off'; } } this.sync(); }
  sync() { if (!this.view) return; const off = [...this.root.querySelectorAll('[data-l][aria-pressed=false]')].flatMap(q => this.o.layers[q.dataset.l][1]); this.view.L.layers.forEach(([n], l) => { this.goal[l] = off.includes(n) ? 0 : 1; }); this.view.gridOn = off.includes('power') ? 0 : 1; this.draw(); } // the chip shows what the buttons say. A via needs both the metal above it and the vias button
  // Two flat pictures of the whole chip: the wires for the far view, and what each spot does to light for the photo.
  // They are painted again when a layer is hidden or the colors change, one at a time, only when they can be seen, and
  // never while just a part of the chip is loaded.
  // how many pixels across a picture of the whole chip needs to be as sharp as the screen, when this many um fill the window. A bigger one only costs memory
  fine(w) { const v = this.view, px = v.cv.clientWidth * Math.min(2, devicePixelRatio || 1) * 1.08 / w * Math.max(v.W, v.H); return small() ? 2048 : Math.max(2048, Math.min(4096, Math.ceil(px / 1024) * 1024)); }
  async paint(photo, onStep) {
    const v = this.view, N = photo ? this.fine(Math.max(v.W, v.H)) : Math.max(this.mapN || 0, this.fine(Math.max(v.cam.width, v.o.mapFrom))), all = !photo && (this.mapAll || this.nearby()), key = this.goal.join('') + (photo ? +!!this.power : +this.top); this.busy = true; if (photo) v.shotGrid = +!!this.power; v.mapVis = this.goal.slice(); v.paintPlan = this.top;
    v.swap = () => { if (v.mix > .5 || !photo && this.rests(performance.now())) { this.still(); this.slow = 'mid'; } }; // a new picture fades in over the old one
    if (await spread(v.bakeMap(N, photo && this.o.photo, null, all), onStep)) { this[photo ? 'shotKey' : 'mapKey'] = key; this[photo ? 'shotN' : 'mapN'] = N; if (!photo) this.mapAll = all; }
    this.busy = false; this.draw();
  }
  rests(now) { return !this.path && !this.tour && !this.glide && !this.zoom && now - (this.movedAt || 0) > 350; }
  // near enough to miss the poly and the diffusion when they are not in the far picture. A phone or a slow computer does without them there
  nearby() { return !small() && !this.weak && this.view.cam.width < 570; }
  // paint every layer by itself. From then on the layers of the whole chip can come apart, and the real wires start much further out
  async strip() { const v = this.view; this.busy = true; if (await spread(v.bakeSheets(small() || this.weak ? 1024 : 2048))) this.reach(!small() && !this.weak); this.busy = false; this.draw(); }
  reach(on) { Object.assign(this.view.o, on ? { mapFrom: 1400, mapSoft: .45, fullFrom: 330 } : { mapFrom: 260, mapSoft: .55, fullFrom: 0 }); }
  // the names beside the layers, when someone pulls the whole chip apart
  naming() { const v = this.view, on = this.lift > .3 && !v.cut && !this.top && this.o.ruler !== false && !!this.o.size; if (on === !!this.named) return; this.named = on; if (on) { this.namesOf([0, 0, v.W, v.H], true); this.cutTags = true; } else if (!v.cut) this.tags(this.o.spots[this.at].tags || []); }
  upkeep(now) {
    const v = this.view, vis = this.goal.join(''), key = vis + +this.top; if (this.wish !== key) { this.wish = key; this.wishAt = now; }
    if (this.o.map && v.map && !v.sheets && !this.busy && !v.alone && !this.photo && (this.lift > .02 || !small() && !this.weak && this.rests(now))) { this.strip(); return; }
    if (this.o.map && v.map && !this.mapAll && !this.busy && !v.alone && !this.photo && this.nearby() && this.rests(now)) { this.paint(false); return; } // so they are there when you zoom out again
    if (this.busy || v.alone || this.o.map && Math.max(v.cam.width, this.path?.to.width || 0) < v.o.mapFrom * .5) return;
    const late = now - this.wishAt > 200 || this.mapKey === vis + +!this.top; // several layers in a row are one change
    if ((this.photo || this.soon) && vis + +!!this.power !== this.shotKey && (late || !v.shot)) this.paint(true); else if (this.o.map && key !== this.mapKey && (late || !v.map)) this.paint(false);
    // zoomed in or in full screen, and at rest: a finer picture, if this one is coarser than the screen
    else if (this.rests(now)) { if (this.photo) { if (v.shot && this.fine(Math.max(v.W, v.H)) > this.shotN) this.paint(true); } else if (this.o.map && v.map && v.cam.width > v.o.mapFrom * .6 && this.fine(Math.max(v.cam.width, v.o.mapFrom)) > this.mapN) this.paint(false); }
  }
  get goal() { return this._goal ??= this.view.L.layers.map(() => 1); }
  fly(to, lift) { this.skip(); this.zoom = null; const from = { ...this.view.cam }; from.az = to.az + ((from.az - to.az + 540) % 360 + 360) % 360 - 180; this.path = { from, to: { z: 0, ...to }, t: calm() ? 1 : 0, ms: 1100 + 240 * Math.abs(Math.log2(from.width / to.width)), l0: this.lift, l1: lift ?? this.lift }; this.draw(); }
  skip() { while (this.then) { this.end(); this.finish(); } } // touched or sent elsewhere halfway: do the remaining steps at once
  end() { const p = this.path; if (p) { Object.assign(this.view.cam, p.to); this.lift = p.l1; this.path = null; } }
  finish() { const f = this.then; this.then = null; f?.(); } // touched halfway there: show the part right away
  nudge(k) { const c = this.view?.cam; if (!c) return; if (this.path || this.then) this.fly({ ...c, width: this.clampW(c.width * k) }); else this.zoomTo(null, k, .13); }
  // every zoom glides to its size and slows into place. More turns of the wheel move the goal, so they join into one movement. p: the point that stays put, tau: how quick, in seconds
  zoomTo(p, k, tau) { const w = this.view.cam.width, from = this.zoom?.to ?? w; this.zoom = { p, to: this.clampW(Math.max(w / 5, Math.min(w * 5, from * k))), tau }; this.draw(); }
  ease(dt) {
    const z = this.zoom, c = this.view.cam, left = z.to / c.width, near = Math.abs(Math.log(left)) < .0025, k = near || calm() ? left : left ** (1 - Math.exp(-dt / z.tau));
    if (z.p) this.zoomAt(z.p[0], z.p[1], k); else c.width = this.clampW(c.width * k); if (near || calm()) this.zoom = null;
  }
  clampW(w) { const v = this.view, asp = this.cv.clientWidth / Math.max(1, this.cv.clientHeight); return Math.min(Math.max(Math.max(v.W, v.H * asp) * 2.6, this.home() * 1.55), Math.max(this.o.min || 1, w)); } // on a wide screen the height is what must fit
  full() { if (document.fullscreenElement) document.exitFullscreen(); else if (this.root.classList.contains('wide')) this.root.classList.remove('wide'); else { const wide = () => this.root.classList.add('wide'); try { (this.root.requestFullscreen?.() || Promise.reject()).catch(wide); } catch { wide(); } } setTimeout(this.wake, 250); }
  controls() {
    this.cv.addEventListener('mousedown', e => { if (e.button === 1) e.preventDefault(); }); // no auto-scroll when the wheel is pressed
    this.cv.addEventListener('auxclick', e => e.preventDefault());
    let trail = [];                                 // the last moments of a drag, to know how fast it was let go
    const cv = this.cv, P = new Map(), at = e => { const r = cv.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; }, stop = () => { this.halt(); this.glide = null; trail = []; if (this.then) { this.skip(); this.end(); this.slide.value = this.lift; } if (this.path) { this.lift = this.path.l1; this.slide.value = this.lift; this.path = null; } if (this.view.cam.flat !== +this.top) Object.assign(this.view.cam, this.top ? { az: 0, el: 90, flat: 1 } : { el: Math.min(72, this.view.cam.el), flat: 0 }); };
    cv.addEventListener('pointerdown', e => { if (!this.view) return; this.zoom = null; P.set(e.pointerId, at(e)); cv.setPointerCapture(e.pointerId); this.awake = true; stop(); this.down = at(e); this.root.classList.add('used'); });
    cv.addEventListener('pointermove', e => {
      const v = this.view, o = this.seenAt; this.seenAt = [e.clientX, e.clientY]; if (o && Math.hypot(e.clientX - o[0], e.clientY - o[1]) > 2) this.over = true; if (!v) return; const p = at(e), q = P.get(e.pointerId); if (this.photo && e.pointerType === 'mouse') { this.hand = v.ground(p[0], p[1], 0); this.handAt = performance.now(); this.draw(); } if (!q) return this.hover(p); const c = v.cam, per = c.width / cv.clientWidth; this.tip.hidden = true;
      if (P.size === 1) { const dx = p[0] - q[0], dy = p[1] - q[1], move = !!(this.top || e.shiftKey || e.ctrlKey || e.buttons & 6); trail.push([performance.now(), dx, dy, move]); if (trail.length > 24) trail.shift(); if (move) this.pan(dx * per, dy * per); else { c.az -= dx * .32; c.el = Math.min(89.9, Math.max(8, c.el + dy * .28)); } }
      else { trail = []; const o = [...P].find(([k]) => k !== e.pointerId)[1], d0 = Math.hypot(q[0] - o[0], q[1] - o[1]), d1 = Math.hypot(p[0] - o[0], p[1] - o[1]); this.pan((p[0] - q[0]) / 2 * per, (p[1] - q[1]) / 2 * per); this.zoomAt((p[0] + o[0]) / 2, (p[1] + o[1]) / 2, d0 / Math.max(20, d1)); }
      P.set(e.pointerId, p); this.draw();
    });
    cv.addEventListener('pointerup', e => { const d = this.down; if (P.size === 1 && d && Math.hypot(at(e)[0] - d[0], at(e)[1] - d[1]) >= 5) this.letGo(trail); trail = []; if (P.size === 1 && d && this.view) { const p = at(e); if (Math.hypot(p[0] - d[0], p[1] - d[1]) < 5 && !(this.view.mix > .5)) { this.hover(p); this.o.tap?.(this, p); } } P.delete(e.pointerId); });
    cv.addEventListener('pointercancel', e => P.delete(e.pointerId)); cv.addEventListener('contextmenu', e => e.preventDefault()); cv.addEventListener('pointerleave', e => { this.over = false; this.seenAt = null; if (e.pointerType === 'mouse') this.tip.hidden = true; });
    this.away = e => { this.mine = this.root.contains(e.target); if (!this.mine) this.awake = false; }; document.addEventListener('pointerdown', this.away);
    // the wheel zooms as soon as the mouse is over the chip. Two things keep the page easy to scroll: a scroll that began on the page
    // goes on when the chip slides under the mouse, and with the whole part in view, zooming out further scrolls the page until you click
    this.rolled = () => { this.pageAt = performance.now(); }; addEventListener('scroll', this.rolled, { passive: true });
    // On a touchpad, pinching zooms. Two fingers scroll the page while the whole chip is in view, or turn the chip when they go sideways. Zoomed in, they move
    // the chip, and once it reaches its edge the page scrolls on. What a swipe does is decided when it starts, so it never changes halfway
    const swipe = (e, fresh) => {
      const v = this.view, c = v.cam, now = performance.now(), full = !!document.fullscreenElement || this.root.classList.contains('wide'), dx = e.deltaX, dy = e.deltaY;
      if (fresh || !this.swiped) { this.swiped = { as: '', x: 0, y: 0, n: 0, far: 0, went: 0 }; } const s = this.swiped; s.x += dx; s.y += dy; s.n++;
      if (!s.as) {
        if (Math.abs(s.x) + Math.abs(s.y) < 4 && s.n < 4) { e.preventDefault(); return; }
        const near = c.width < this.pose(this.part ? this.at : Math.max(0, this.whole())).width * .9, page = !this.mine && !this.over && now - (this.pageAt || -1e9) < 400;
        s.as = full || this.mine && near ? 'move' : page ? 'page' : Math.abs(s.x) > Math.abs(s.y) * 1.4 ? 'turn' : 'page'; if (s.as !== 'page') { this.zoom = null; stop(); this.root.classList.add('used'); }
      }
      if (s.as === 'page') return; e.preventDefault();
      if (s.as === 'turn' && !this.top) c.az += dx * .22;
      else {
        const x = c.x, y = c.y, per = c.width / cv.clientWidth, w = Math.hypot(dx, dy) * per; this.pan(-dx * per, -dy * per); s.far += w; s.went += Math.hypot(c.x - x, c.y - y);
        if (!full && s.n < 12 && s.far > c.width * .02 && s.went < s.far * .15) s.as = 'page'; // already at the edge
      }
      this.draw();
    };
    // Safari on a Mac tells about a pinch in its own way. Without this it would zoom the whole page
    let grew = 1; const own = e => { e.preventDefault(); return !P.size && this.view; };
    cv.addEventListener('gesturestart', e => { grew = 1; if (own(e)) { this.mine = true; stop(); this.root.classList.add('used'); } });
    cv.addEventListener('gesturechange', e => { if (!own(e)) return; const k = grew / e.scale; grew = e.scale; this.zoomTo(at(e), k, .04); });
    cv.addEventListener('gestureend', e => e.preventDefault());
    cv.addEventListener('wheel', e => {
      if (!this.view) return; const f = fingers(e); if (f.changed) this.say(this.lit); if (pad && !e.ctrlKey && !e.metaKey) { swipe(e, f.fresh); return; } if (pad) { this.swiped = null; this.mine = true; }
      const now = performance.now(), sure = this.awake || e.ctrlKey || e.metaKey || document.fullscreenElement;
      if (!sure && !this.over && now - (this.pageAt || -1e9) < 400) return;
      if (!sure && e.deltaY > 0 && (this.path?.to.width ?? this.zoom?.to ?? this.view.cam.width) > this.pose(this.part ? this.at : Math.max(0, this.whole())).width * (this.over ? 1.3 : .97)) { if (now - (this.zoomedAt || -1e9) < 500) { this.zoomedAt = now; e.preventDefault(); } return; }
      this.zoomedAt = now; this.root.classList.add('used'); e.preventDefault(); stop(); const p = at(e), d = e.deltaY * (e.deltaMode ? 16 : 1), pinch = pad && e.ctrlKey; this.zoomTo(p, Math.exp(Math.max(-.5, Math.min(.5, d * (pinch ? .0105 : pad ? .004 : .0018)))), pinch ? .04 : pad || Math.abs(d) < 40 ? .05 : .10); }, { passive: false });
    cv.addEventListener('dblclick', e => { if (!this.view) return; const p = at(e), g = this.view.ground(p[0], p[1], 0); if (g) this.fly({ ...this.view.cam, x: g[0], y: g[1], width: this.clampW(this.view.cam.width * .35) }); });
    cv.addEventListener('keydown', e => { const v = this.view; if (!v) return; const s = v.cam.width * .08, t = this.top, k = { ArrowLeft: () => { if (t) this.pan(s, 0); else v.cam.az += 6; }, ArrowRight: () => { if (t) this.pan(-s, 0); else v.cam.az -= 6; }, ArrowUp: () => { if (t) this.pan(0, s); else v.cam.el = Math.min(89.9, v.cam.el + 5); }, ArrowDown: () => { if (t) this.pan(0, -s); else v.cam.el = Math.max(8, v.cam.el - 5); }, '+': () => this.nudge(.7), '=': () => this.nudge(.7), '-': () => this.nudge(1.4) }[e.key]; if (k) { e.preventDefault(); stop(); k(); this.draw(); } });
  }
  // after you let go, the chip slides on a little and settles, further the faster it was moving
  letGo(trail) {
    const now = performance.now(), T = trail.filter((m, i) => now - m[0] < 90 || i >= trail.length - 3); if (calm() || T.length < 2 || now - T[T.length - 1][0] > 120) return; // held still before letting go: stay put
    const move = T[T.length - 1][3], s = Math.max(24, now - T[0][0]) / 1000;
    let x = 0, y = 0; for (const m of T.slice(1)) if (m[3] === move) { x += m[1]; y += m[2]; } x /= s; y /= s;
    const v = Math.hypot(x, y), k = Math.min(1, (move ? 900 : 600) / (v || 1)); if (v > 40) { this.glide = { x: x * k, y: y * k, move }; this.draw(); }
  }
  coast(dt) {
    const g = this.glide, c = this.view.cam, f = Math.exp(-dt / .19), step = .19 * (1 - f), dx = g.x * step, dy = g.y * step, per = c.width / this.cv.clientWidth;
    if (g.move) this.pan(dx * per, dy * per); else { c.az -= dx * .32; c.el = Math.min(89.9, Math.max(8, c.el + dy * .28)); }
    g.x *= f; g.y *= f; if (Math.hypot(g.x, g.y) < 6) this.glide = null;
  }
  pan(dx, dy) { // dx and dy in um across the screen; the chip follows the pointer
    const c = this.view.cam, a = c.az * Math.PI / 180, up = dy / Math.max(.25, Math.sin(c.el * Math.PI / 180));
    c.x += -dx * Math.cos(a) - up * Math.sin(a); c.y += -dx * Math.sin(a) + up * Math.cos(a); this.keep();
  }
  keep() { const v = this.view, c = v.cam; c.x = Math.min(v.W * 1.05, Math.max(-v.W * .05, c.x)); c.y = Math.min(v.H * 1.05, Math.max(-v.H * .05, c.y)); }
  zoomAt(px, py, k) { const v = this.view, c = v.cam, a = v.ground(px, py, 0), w = this.clampW(c.width * k), r = w / c.width; if (a) { c.x = a[0] + (c.x - a[0]) * r; c.y = a[1] + (c.y - a[1]) * r; } c.width = w; this.keep(); }
  hover(p) {
    if (this.view.mix > .5) { this.tip.hidden = true; return; }
    const v = this.view, g = v.ground(p[0], p[1], this.o.nameAt || 0), q = v.cut, off = g && q && (g[0] < q[0] || g[0] > q[2] || g[1] < q[1] || g[1] > q[3]);
    let c = !g || off ? null : this.o.name ? this.o.name(this, g) : v.cam.width < 130 ? v.L.cellAt(g[0], g[1]) : null; const R = v.L.only?.rects;
    if (R && c?.w && !R.some(r => c.x + c.w / 2 > r[0] && c.x + c.w / 2 < r[0] + r[2] && c.y + c.h / 2 > r[1] && c.y + c.h / 2 < r[1] + r[3])) c = null; // never name a gate that is not shown
    const t = c && (c.text || plainName(c.name)); this.tip.hidden = !t;
    if (t) { this.tip.textContent = t; if (c.name) { const s = document.createElement('small'); s.textContent = c.name; this.tip.append(s); } const w = this.tip.offsetWidth; this.tip.style.transform = `translate(${Math.max(8, Math.min(p[0] + 14, this.cv.clientWidth - w - 8))}px, ${Math.max(6, p[1] - this.tip.offsetHeight - 10)}px)`; }
  }
  tags(list) { const box = this.root.querySelector('.tags'); box.innerHTML = ''; this.tagList = list.map(t => { const el = document.createElement('span'); el.innerHTML = t.html; if (t.cls) el.className = t.cls; box.append(el); return { ...t, el }; }); this.draw(); return this.tagList; }
  // the lamp hangs over the pointer. Left alone, it wanders
  lamp(dt, now) {
    const v = this.view, S = Math.max(v.W, v.H), far = Math.max(0, Math.min(1, (v.cam.width / S - .85) / .30)), aim = this.opening ? 1 : this.real ? this.photo ? far * far * (3 - 2 * far) : 0 : this.blend(), want = v.shot ? aim : 0, was = v.mix || 0;
    // the closer you get, the less rainbow the metal throws, down to 40% when the 3D drawing takes over
    const home = this.home(), bow = this.opening ? 1 : 1 - .6 * (1 - (this.real ? smooth(Math.min(S, home * .8), home, v.cam.width) : smooth(home * 1.02, home * 1.45, v.cam.width))); v.bow ??= bow; v.bow = was ? v.bow + (bow - v.bow) * (calm() ? 1 : 1 - Math.exp(-dt * (this.soft ? 0 : 7))) : bow;
    v.mix = was + (want - was) * (calm() ? 1 : 1 - Math.exp(-dt * 7)); if (this.soft) { const t = this.soft = Math.min(1, this.soft + dt / 1.3), left = 1 - t * t * (3 - 2 * t); v.mix = Math.max(want, left); if (want >= left) this.soft = 0; } if (Math.abs(want - v.mix) < .004) { v.mix = want; this.soft = 0; } this.fading = v.mix !== want; if (!v.mix && !was) return false;
    const a = (this.turn = (this.turn ?? 2.2) + (calm() ? 0 : dt * .32)), idle = !this.hand || now - this.handAt > 4000, e = v.eye || [v.W / 2, v.H / 2, S], m = .56 * S / Math.max(e[2], S * .3), X = v.W / 2 + (v.W / 2 - e[0]) * m, Y = v.H / 2 + (v.H / 2 - e[1]) * m, // from here the lamp shines off the middle of the chip straight into the camera, from any side
      to = idle ? [X + v.W * .78 * Math.cos(a), Y + v.H * .78 * Math.sin(a * 1.31)] : [X + (this.hand[0] - v.W / 2) * 1.7, Y + (this.hand[1] - v.H / 2) * 1.7]; v.lamp ??= [to[0], to[1], S * .56];
    const k = calm() ? 1 : 1 - Math.exp(-dt * (idle ? 1.6 : 9)); v.lamp = [v.lamp[0] + (to[0] - v.lamp[0]) * k, v.lamp[1] + (to[1] - v.lamp[1]) * k, S * .56]; return !calm() || v.mix !== was;
  }
  // the tour: fly from view to view, say what it shows, point at it, and go on. o.tour: [{ view: the name of a view, say, look: true for the
  // realistic look, cam: a closer place in the same view, power: with the power grid, marks: () => shapes for the pointer, label, side, run: what to do on arrival }]
  show(i) {
    const s = this.o.tour[i], last = this.tour && this.o.tour[this.tour.i], box = this.root.querySelector('.told'); if (!this.view) return; this.tour = { i, t: 0, ms: 1500 + s.say.length * 42 }; this.pointer.clear(); this.root.classList.remove('pointing');
    if (!last) { const r = this.root.getBoundingClientRect(); if (r.top < 60 || r.bottom > innerHeight) this.root.scrollIntoView({ block: r.height > innerHeight - 70 ? 'end' : 'center', behavior: calm() ? 'auto' : 'smooth' }); }
    this.root.classList.add('touring'); box.hidden = false; box.firstElementChild.textContent = s.say; box.querySelectorAll('.bar b').forEach((b, k) => { b.style.width = k < i ? '100%' : 0; }); box.querySelector('[data-t=back]').disabled = !i; box.querySelector('[data-t=next]').textContent = this.o.tour[i + 1] ? 'Next' : 'Done';
    const here = last && last.view === s.view && !last.look === !s.look, at = this.o.spots.findIndex(q => q.name === s.view); this.tour.cam = this.near(s, this.o.spots[at].cam);
    if (s.look && this.o.photo) { this.see('photo'); this.goto(this.whole()); } else if (here) { this.at = at; this.fly(this.pose(at)); } else { if (this.top || this.photo || this.real) this.see('3d'); this.goto(at); } this.grid(s.power || this.strapped(this.o.spots[at].lift)); this.draw();
  }
  // on a tour the camera stands closer than usual, and closer still to a part that is pointed at
  near(s, c) {
    const wide = { width: c.width * .9, h: c.h * .9 }, m = !s.cam && !s.wide && s.marks?.(); if (s.cam) return s.cam; if (!m) return wide;
    let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; for (const { box: b, ring: r } of m) { const q = b || [r[0] - r[2], r[1] - r[2], r[0] + r[2], r[1] + r[2]]; x0 = Math.min(x0, q[0]); y0 = Math.min(y0, q[1]); x1 = Math.max(x1, q[2]); y1 = Math.max(y1, q[3]); }
    const w = x1 - x0, h = y1 - y0, a = Math.abs(Math.cos(c.az * Math.PI / 180)), b = Math.abs(Math.sin(c.az * Math.PI / 180)), width = Math.max(c.width * .22, Math.min(wide.width, (w * a + h * b) / .60)), tall = Math.max(c.h * .22, Math.min(wide.h, (w * b + h * a) * Math.sin(c.el * Math.PI / 180) / .72)), k = Math.min(1, 2.2 * (1 - Math.min(width / c.width, tall / c.h)));
    return { width, h: tall, x: c.x + ((x0 + x1) / 2 - c.x) * k, y: c.y + ((y0 + y1) / 2 - c.y) * k, sy: (c.sy || 0) * (1 - k) };
  }
  turnTo(d) { const n = this.tour.i + d; if (n < 0) return; if (this.o.tour[n]) this.show(n); else this.halt(true); }
  guide(dt) {
    const T = this.tour, s = this.o.tour[T.i]; if (this.path || this.then || this.held || this.photo && this.view.mix < .95) return;
    if (!T.there) { T.there = true; s.run?.(); const m = s.marks?.(); if (m) { this.pointer.set(m, s.label, s.side); this.root.classList.add('pointing'); } }
    if (!calm()) this.view.cam.az += dt * (s.marks ? .8 : 2.2); T.t += dt * 1000;
    this.root.querySelectorAll('.told .bar b')[T.i].style.width = Math.min(100, T.t / T.ms * 100) + '%'; if (T.t > T.ms) this.turnTo(1); this.draw();
  }
  halt(home) { // home: go back to the first view, else stay where it is
    if (!this.tour) return; this.tour = null; this.pointer.clear(); this.root.classList.remove('touring', 'pointing'); this.root.querySelector('.told').hidden = true; this.grid(this.strapped(this.o.spots[this.at].lift)); if (home) { if (this.photo || this.real) this.see('3d'); this.goto(0); }
  }
  foot() { const b = this.root.querySelector('.told'); return b.hidden ? 0 : b.offsetHeight + parseFloat(getComputedStyle(b.parentNode).bottom) + 10; }
  draw() { this.dirty = true; }
  loop() {
    let last = performance.now(), slow = 0, moved = 0, low = 0; const base = this.view.dpr, fine = small() ? base : Math.max(base, Math.min(2, base * 2)); let full = base, seen = ''; const levels = this.o.lift === 0 ? 0 : 6, beat = pace();
    const tick = now => {
      this.raf = requestAnimationFrame(tick); const v = this.view, wait = beat(now); if (!this.seen || document.hidden) { last = now; return; }
      // 30 pictures a second are plenty while only lights or the lamp move by themselves. A hand on the chip, a flight or a tour gets all a normal screen can show, see pace
      const calmly = !(this.dirty || this.path || this.glide || this.zoom || this.tour || this.held || this.busy || this._goal?.some((g, i) => g !== v.alpha[i]) || v.grid && v.gridA !== v.gridOn || this.fading || now - (this.handAt || 0) < 1500); if (now - last < (calmly ? 30 : wait)) return;
      const dt = Math.min(.05, (now - last) / 1000); last = now;
      if (this.tour) this.guide(dt); let go = this.dirty;
      if (this.path) this.glide = this.zoom = null; else { if (this.glide) { this.coast(dt); go = true; } if (this.zoom) { this.ease(dt); go = true; } }
      if (this.path && !(this.path.wait && this.held)) { const p = this.path; p.t = Math.min(1, p.t + dt * 1000 / p.ms); Object.assign(v.cam, flight(p.from, p.to, p.t)); this.lift = p.l0 + (p.l1 - p.l0) * p.t * p.t * (3 - 2 * p.t); this.slide.value = this.lift; if (p.t >= 1) { this.path = null; this.finish(); } go = true; }
      if (this._goal) v.alpha = v.alpha.map((a, i) => { const g = this._goal[i]; if (a === g) return a; go = true; const n = a + Math.sign(g - a) * dt * (calm() ? 99 : 3.2); return g > a ? Math.min(g, n) : Math.max(g, n); });
      if (v.grid && v.gridA !== v.gridOn) { v.gridA = Math.max(0, Math.min(1, v.gridA + Math.sign(v.gridOn - v.gridA) * dt * (calm() ? 99 : 3.2))); go = true; }
      v.lift = this.lift * v.cam.width * Math.min(1, 1.8 * this.cv.clientHeight / Math.max(1, this.cv.clientWidth)) * (this.o.lift ?? .05); v.cam.z = v.lift * levels * .42 + (this.o.z || 0); this.naming(); if (this.live?.(dt, this)) go = true; if (this.o.photo) this.auto(); if (this.o.map || this.photo || this.soon) this.upkeep(now); if (this.photo || v.mix || this.soon) { if (!(this.opening && this.opens(now)) && this.lamp(dt, now)) go = true; }
      // while it moves the picture may get coarser to stay smooth; once it rests, draw it sharp again
      const c = v.cam, eye = [c.x, c.y, c.width, c.az, c.el, c.flat, v.lift].join(), moving = eye !== seen; seen = eye; full = c.flat > .995 || v.mix > .995 ? fine : base; if (v.dpr > full) v.dpr = full; // the top view is a drawing: at rest it is drawn twice as fine
      if (!go) { if (v.dpr < full && now - moved > 250) { low = v.dpr; v.dpr = full; v.render(); } v.tidy(); return; } if (moving) this.movedAt = moved = now;
      if (v.mix > .995) { if (!this.heavy) v.dpr = full; } else if (moving) { if (low) { v.dpr = low; low = 0; } else if (v.dpr > base) v.dpr = base; } // the realistic look is one picture on a block, cheap to draw fine
      this.dirty = false; const more = v.render(); if (more) this.dirty = true; if (this.held && (!more || now - this.held > 1500)) this.reveal(); if (!this.ruler.hidden) scaleBar(this.ruler, v); if (this.tour) this.pointer.draw(v, this.head, this.foot());
      if (this.tagList) { // labels shrink a little and then fade as the chip gets small, and one never lies on top of another
        const far = v.cam.width / this.pose(this.at).width, fade = Math.max(0, Math.min(1, (1.75 - far) / .35)), size = Math.max(.8, Math.min(1, 1.15 / far)), W = this.cv.clientWidth, laid = []; let last = -1e9;
        for (const t of this.tagList) {
          const p = v.project(...(typeof t.at === 'function' ? t.at() : t.at)), side = t.cls === 'side', w = (t.w ??= t.el.offsetWidth) * size, h = (t.h ??= t.el.offsetHeight) * size; let show = fade;
          if (side) { show *= Math.max(0, Math.min(1, (this.lift - .45) / .35)); if (p[0] > W - 10) show = 0; p[0] = Math.min(p[0], W - t.w - 24); last = p[1] = Math.max(p[1], last + h * 1.12); }
          else {
            if (p[0] > 0 && p[1] > 0 && p[0] < W) { p[0] = Math.max(w / 2 + 6, Math.min(W - w / 2 - 6, p[0])); p[1] = Math.max(h + this.head - 8, p[1]); } // a label never runs over the edge or the buttons
            const box = [p[0] - w / 2, p[1] - h, p[0] + w / 2, p[1]]; if (laid.some(b => box[0] < b[2] && b[0] < box[2] && box[1] < b[3] && b[1] < box[3])) show = 0; else laid.push(box);
          }
          t.el.style.opacity = show; t.el.style.transform = `translate(${p[0].toFixed(1)}px,${p[1].toFixed(1)}px) translate(${side ? '14px,-50%' : '-50%,-100%'}) scale(${size.toFixed(3)})`;
        }
      }
      if (!more && !calmly) slow = slow * .92 + (dt > .034 ? .08 : 0); if (slow > .6 && v.dpr > .9) { v.dpr *= .82; slow = 0; this.dirty = this.weak = true; if (this.o.map) this.reach(false); if (v.mix > .995 && !this.busy) this.heavy = true; }
    }; this.raf = requestAnimationFrame(tick); this.ro = new ResizeObserver(() => this.draw()); this.ro.observe(this.cv);
  }
}
