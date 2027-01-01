// home.js: the flight on the front page, from the whole chip down to one transistor. Scrolling moves the camera.
import { loadChip, hex, smooth } from './chip.js?v=193';
import { makeView, spread, pace, flight, scaleBar, small, calm, PHOTO } from './viewer.js?v=193';
import { Life, LifeOnChip } from './live.js?v=192';
import { spark } from './spark.js?v=192';
import { Edges, outline } from './edges.js?v=192';
const NIGHT = '#1f1f1f';                          // neutral charcoal behind the chip; it falls off to black at the edges (view.edge)

const mix = (a, b, t) => a + (b - a) * t;
// The metal in the way is cut open, from the middle outwards. Each layer has a smaller opening than the one above it, so
// the cut edges stand around the view like steps. layers, where on the scroll it opens, from which point, how far (um)
const CUTS = [
  [/met5|via4/, 2.50, 2.88, [203.2, 577], [166, 548, 240, 600]], [/met4|via3/, 2.55, 2.92, [203.2, 577], [173, 554, 233, 595.5]], [/met3|via2/, 2.60, 2.95, [203.2, 577], [178.5, 559, 227.5, 592]],
  [/met2|^via$/, 2.66, 2.98, [203.2, 577], [183, 564.5, 223, 589.3]], [/met1|mcon/, 3.20, 3.66, [203.1, 575], [197.6, 570.8, 208.4, 577.6]], [/li1|licon/, 4.20, 4.70, [206, 574.4], [204.4, 572.8, 206.95, 575.25]]];

// the still pictures of the first view: size in px, how many px make 1 um, and where the corner lies from the middle of the window
const STILL = { wide: { src: 'img/first-wide.webp?v=4', w: 1902, h: 960, scale: 1.56611, x: -876.0, y: -352.9 }, tall: { src: 'img/first-tall.webp?v=4', w: 1014, h: 834, scale: 1.00396, x: -507.0, y: -341.2 } };

export class Flight {
  constructor(root) {
    this.root = root; this.cv = root.querySelector('canvas'); this.parts = [...root.querySelectorAll('.story > *')]; this.marks = [...root.querySelectorAll('.mark')].map(el => ({ el, k: +el.dataset.k, at: el.dataset.at.split(',').map(Number) }));
    this.jump = root.querySelector('.jump'); this.cue = root.querySelector('.cue'); this.stick = root.querySelector('.stick'); this.k = this.goal = 0; this.sway = [0, 0]; this.swayTo = [0, 0]; this.playing = !calm(); this.clock = 0; this.waited = this.rested = 0;
    // Keep the desktop camera and the project viewers independent of the phone's scroll settings.
    this.touching = false;
    this.phoneScreen = matchMedia('(pointer: coarse) and (hover: none) and (max-width: 760px), (pointer: coarse) and (hover: none) and (max-height: 520px)');
    root.classList.add('live'); this.measure();
    // Keep one resolution through a drag, even when touch updates arrive far apart.
    if (this.phone) {
      const contact = e => { this.touching = e.touches.length > 0; };
      for (const type of ['touchstart', 'touchend', 'touchcancel']) addEventListener(type, contact, { passive: true });
      addEventListener('pagehide', () => { this.touching = false; });
    }
    addEventListener('resize', () => {
      // Mobile browser chrome changes innerHeight mid-swipe. The sticky scene uses 100svh.
      if (this.phone && this.phoneScreen.matches && this.sceneH === this.stick.clientHeight && this.sceneW === this.stick.clientWidth) return;
      this.measure();
    });
    addEventListener('scroll', () => this.follow(), { passive: true });
    if (matchMedia('(hover: hover)').matches && !calm()) addEventListener('pointermove', e => { this.swayTo = [e.clientX / innerWidth - .5, e.clientY / innerHeight - .5]; }, { passive: true });
    this.cv.addEventListener('pointermove', e => { if (e.pointerType === 'mouse') this.point(e); });
    this.panel = root.querySelector('.play'); this.panel.addEventListener('click', e => { const g = e.target.closest('button')?.dataset.g; if (!g || !this.life) return; this.chosen = this.playing = this.dirty = true; this.pick(g); this.clock = 0; });
    // a click on the flat board adds a cell or takes one away. The game waits half a second after the last click, so there is time for the next one
    this.cv.addEventListener('click', e => { const i = this.point(e); if (i < 0) return; this.life.flip(i >> 5, i & 31); this.chosen = this.playing = this.dirty = true; this.clock = -.5; }); this.cv.addEventListener('pointerleave', () => this.point(null));
    new IntersectionObserver(q => { const e = q.at(-1); /* the newest message, there can be more than one */ this.seen = e.isIntersecting; this.dirty = true; }, { rootMargin: '-54px 0px 0px' }).observe(root.querySelector('.stick')); // what is left of it behind the top bar does not count
    // further down the page the chip's screens are given back, and made again just before they come into the picture
    new IntersectionObserver(q => { const e = q.at(-1); /* the newest message, there can be more than one */ clearTimeout(this.far); if (e.isIntersecting) this.wake(); else this.far = setTimeout(() => this.shrink(), 3000); }, { rootMargin: '90% 0px' }).observe(root);
  }
  // the cell under the mouse, while the board is out
  point(e) { const L = this.lights; if (!L) return -1; const r = this.cv.getBoundingClientRect(), i = e && !this.low ? L.at(e.clientX - r.left, e.clientY - r.top) : -1; if (i !== L.hot) { L.hot = i; this.dirty = true; this.cv.style.cursor = i < 0 ? '' : 'pointer'; } return i; }
  async start() {
    const bar = this.root.querySelector('.load i');
    try {
      const [layout, places] = await Promise.all([loadChip('data/life.txt', n => { bar.style.width = Math.min(1, n / 2075068) * 60 + '%'; }), fetch('data/life.json').then(r => r.json())]);
      const v = this.view = makeView(this.cv, layout, { slab: 44, silicon: '#4a4a4a', die: [-7, -7, layout.size[0] + 7, layout.size[1] + 7], budget: 7, gatesFrom: 200, lightsOver: true, photoFinish: .30, shadowOpacity: .70, shadowSoftness: 1.12, onLost: () => this.still() });
      this.life = new Life(places); this.life.load('Clear'); this.lights = new LifeOnChip(v, this.life); this.lights.up = 330; this.lights.night = true;
      const f = places.one, box = r => [[r[0], r[1]], [r[0] + r[2], r[1]], [r[0] + r[2], r[1] + r[3]], [r[0], r[1] + r[3]]], gate = [205.945, 574.155, .15, .65];
      this.edges = new Edges(this.stick, this.cv); this.cell = { loops: outline([...f.gates.map(q => q.slice(1)), f.flop]), z: 1.5, tall: 2.7, dim: .68 }; this.gate = { loops: [box(gate)], z: .285, tall: .095, dim: .24 }; // the 17 circuits of one cell, and the gate of one transistor
      this.cuts = layout.layers.map(([n]) => CUTS.findIndex(c => c[0].test(n)));
      await this.paint(p => { bar.style.width = 60 + p * 40 + '%'; });
      this.loop(); spark(this);
    } catch (e) { console.warn('3D view unavailable:', e.message); this.still(); }
  }
  // the drawing of the whole chip, the same twice as sharp around the place the zoom goes to, and the real silicon look. False if someone left meanwhile
  async paint(step) {
    const v = this.view, turn = this.turnNo = (this.turnNo || 0) + 1, off = () => turn !== this.turnNo; this.asleep = true;
    await spread(v.bakeMap(2048), p => step?.(p * .35)); if (off()) return; if (!small()) await spread(v.bakeMap(2048, null, [22, 363, 362.5]), p => step?.(.35 + p * .2)); if (off()) return;
    // Lower the reflectivity of the upper power straps for the opening photo only; keep their real geometry.
    const openingPhoto = { ...PHOTO, met5: [.76, 0, 0, 0], via4: [.72, 0, 0, 0], met4: [.74, 0, 0, .12] };
    await spread(v.bakeMap(2048, openingPhoto), p => step?.(.55 + p * .45)); if (off()) return;
    v.drop(203, 579, 260); // the zoom only ever goes to the chosen cell
    this.follow(); this.k = this.goal; this.update(0); for (let n = 0; n < 240 && v.render(); n++) { await new Promise(requestAnimationFrame); if (off()) return; } // finish the first picture before showing it
    this.asleep = false; this.dirty = true; this.root.classList.add('ready', 'met');
    // Without idle callbacks warm() would build the entire queue in one timer on a phone.
    if (!this.phone || window.requestIdleCallback) v.warm(203, 579, 200, 115);
  }
  shrink() { const e = this.edges; for (const c of [this.cv, e?.cv, e?.soft?.canvas, e?.wall?.canvas, e?.rays?.cv]) if (c) c.width = c.height = 1; if (e) { e.live = false; e.key = ''; } this.dirty = true; }
  wake() { if (!this.view || this.view.lost || this.asleep || this.cv.width > 1 || !this.cv.clientWidth) return; this.follow(); this.k = this.goal; this.update(0); this.view.render(); this.light(0); this.dirty = true; }
  // a project page has no use for the chip of the opening, so everything big is given back at once when you open one. The browser may keep this page for the way back; then the chip is made again
  leave() { const v = this.view; if (!v || v.lost) return; this.shrink(); this.turnNo = (this.turnNo || 0) + 1; this.asleep = true; this.root.classList.remove('ready'); v.letGo(); }
  back() { if (this.asleep && this.view && !this.view.lost) this.paint(); }
  still() { this.root.classList.remove('live', 'ready'); this.root.classList.add('flat'); cancelAnimationFrame(this.raf); }
  measure() {
    this.phone = this.phoneScreen.matches;
    if (this.phone) this.sceneW = this.stick.clientWidth;
    const vh = this.sceneH = this.phone ? this.stick.clientHeight || innerHeight : innerHeight;
    this.low = matchMedia('(max-width: 760px), (orientation: portrait)').matches; this.top = this.root.offsetTop; this.story = this.root.querySelector('.story').offsetTop;
    // a chapter is "on" when its text sits in the middle of a wide screen, or near the bottom of a phone
    this.anchor = this.parts.map((el, i) => { if (!i) return 0; const b = el.firstElementChild, y = el.offsetTop + b.offsetTop - (b.offsetParent === el ? 0 : el.offsetTop); return this.low ? y + b.offsetHeight - vh + 82 : y + b.offsetHeight / 2 - vh / 2; });
    // where the camera is on the way down, as [scroll, k]. The first text covers two views, the chip and the board coming out of it.
    // From one cell (3) it goes straight through to one transistor (5).
    const [, one, two, three] = this.anchor, [up, down] = this.low ? [.24, .05] : [.28, Math.max(.04, Math.min(.12, (vh - 480) / 3300))]; // in a low window the text stays clear of the top bar
    this.path = [[0, 0], [one - up * vh, 1], [one + down * vh, 2], [two, 3], [three, 5]]; this.stops = [0, one + down * vh, two, three];
    const go = this.root.querySelector('.go').getBoundingClientRect(); this.heroEnd = go.bottom + scrollY - this.top; this.root.classList.toggle('scrolled', scrollY - this.top > vh * .45); /* someone who comes back to the projects never sees the first picture */ this.stand(); this.follow(); this.dirty = true; }
  follow() {
    const y = scrollY - this.top, a = this.anchor, p = this.path; let i = 0; while (i < p.length - 2 && y > p[i + 1][0]) i++;
    const vh = this.phone ? this.sceneH : innerHeight;
    const t = Math.max(0, Math.min(1, (y - p[i][0]) / (p[i + 1][0] - p[i][0]))), k = p[i][1], next = p[i + 1][1]; const [gap, soft] = this.low ? [2, 14] : [14, 46], edge = this.jump.getBoundingClientRect().top - gap;
    // Read the chapter bounds together before changing masks and opacity.
    const bounds = this.phone && this.parts.map((el, n) => n && el.firstElementChild.getBoundingClientRect());
    this.parts.forEach((el, n) => { if (n) { const b = el.firstElementChild, r = bounds ? bounds[n] : b.getBoundingClientRect(), cut = r.bottom > edge - soft + 2 && r.top < vh ? `linear-gradient(#000 ${edge - r.top - soft}px, #0000 ${edge - r.top}px)` : ''; b.style.maskImage = b.style.webkitMaskImage = cut; /* the text is gone before it reaches the button */ } if (n) el.style.opacity = (1 - smooth(this.low ? .10 : .26, this.low ? .34 : .46, Math.abs(y - a[n]) / vh)).toFixed(3); });
    // the hint comes in under the buttons as soon as you scroll, or after one second at the very top, rides up with them, then stays at its own height until the first text comes in. On a phone the chip passes there, so it leaves for a moment
    const at = y / vh, under = this.heroEnd - y + (this.low ? 12 : 34), here = vh * (this.low ? .60 : .44), first = this.low && at < .5, seen = (a, b, c, d) => smooth(a, b, at) * (1 - smooth(c, d, at));
    this.cue.style.top = (first ? under : this.low ? here : Math.max(here, under)).toFixed(1) + 'px'; this.cue.classList.toggle('first', first);
    this.root.classList.toggle('scrolled', at > .45); this.at = at; const clear = this.low ? 1 : smooth(16, 16 + vh * .1, this.parts[1].firstElementChild.getBoundingClientRect().top - this.cue.offsetTop - this.cue.offsetHeight); // gone before the text comes up to it
    this.scrolled = clear * (this.low && !first ? seen(.60, .70, .84, .96) : this.low ? seen(.02, .07, .30, .38) : seen(.02, .07, .74, .86)); this.hint(); if (this.view?.VP) this.clear();
    this.goal = calm() ? (t < .5 ? k : next) : k + (next - k) * [() => smooth(.02, .96, t), () => smooth(.04, 1, t), () => smooth(.2, .86, t), () => Math.max(0, Math.min(1, (t - .14) / .76))][i]();
  }
  hint() { const o = Math.max(this.scrolled, this.rested || 0); this.cue.style.opacity = o.toFixed(3); this.cue.classList.toggle('on', o > .01); } // the line under it falls for as long as you can see it
  // the thin line under the hint always ends well above the chip
  clear() {
    if (!+this.cue.style.opacity) return; const v = this.view, W = v.W, H = v.H, x = this.cue.offsetLeft, C = [[-7, -7], [W + 7, -7], [W + 7, H + 7], [-7, H + 7]].map(q => v.project(q[0], q[1], 0)); let y = 1e9;
    C.forEach((a, i) => { const b = C[(i + 1) % 4]; for (let t = 0; t < 1; t += .02) { const px = a[0] + (b[0] - a[0]) * t; if (Math.abs(px - x) < 60) y = Math.min(y, a[1] + (b[1] - a[1]) * t); } });
    const line = this.cue.lastElementChild; line.style.height = Math.round(Math.max(20, Math.min(84, y - 36 - this.cue.offsetTop - line.offsetTop))) + 'px';
  }
  rest(dt) { // seconds spent at the very top
    if (this.at >= .07) { if (this.rested) { this.rested = 0; this.hint(); } this.waited = 0; return; } if (this.at < .02) this.waited += dt;
    if (this.waited > 1.5 && this.rested < 1) { this.rested = Math.min(1, this.rested + dt / .5); this.hint(); this.clear(); }
  }
  // how the chip lies on the first screen: just below the buttons, however tall the window is
  first(w = this.stick.clientWidth, h = this.stick.clientHeight) {
    const asp = w / h, tall = asp < 1, width = tall ? 1010 : 1240 * Math.max(.92, asp / 1.6), el = tall ? 30 : 23;
    return { width, az: tall ? -30 : -27, el, sy: .5 - Math.max(.765, Math.min(1.1, (this.heroEnd + .409 * 957 * Math.sin(el * Math.PI / 180) * w / width + (tall ? 36 : 16)) / h)) };
  }
  // a still picture of that first view, in the very same place, until the real chip has loaded over it
  stand() {
    const w = this.stick.clientWidth, h = this.stick.clientHeight; if (!w || this.root.classList.contains('ready')) return; if (!this.pic) { this.pic = new Image(); this.pic.className = 'instant'; this.pic.alt = ''; this.stick.prepend(this.pic); }
    const img = this.pic, f = this.first(w, h), tall = w < h, P = tall ? STILL.tall : STILL.wide, k = w / f.width / P.scale; if (this.picOf !== P) { this.picOf = P; img.src = P.src; }
    img.style.width = P.w * k + 'px'; img.style.transform = `translate(${w / 2 + P.x * k}px, ${h / 2 + P.y * k - f.sy * h}px)`;
  }
  poses() {
    const W = this.view.W, H = this.view.H, w = this.cv.clientWidth, h = this.cv.clientHeight, asp = w / h, tall = asp < 1, one = { x: W / 2, y: H / 2, ...this.first(w, h) };
    if (tall) { const s = .19; return [
      one, { x: W / 2, y: H / 2, width: 1040, az: -38, el: 52, sy: s },
      { x: W / 2, y: H / 2, z: 120, width: 1130, az: -26, el: 27, sy: s - .03 }, { x: 203.2, y: 579.2, width: 40, az: -30, el: 50, sy: s },
      { x: 203.1, y: 575.3, width: 10.5, az: -31, el: 44, sy: s }, { x: 206.02, y: 574.48, z: .3, width: 1.25, az: -34, el: 36, sy: s }]; }
    const s = Math.min(.19, .10 + (asp - 1) * .12), m = Math.max(1, 1.6 / asp);
    return [
      one, { x: W / 2, y: H * .5, width: 1700 * Math.max(1, asp / 1.6), az: -36, el: 50, sx: s, sy: -.01 },
      { x: W / 2, y: H * .5, z: 130, width: 1720 * Math.max(1, asp / 1.6), az: -24, el: 25, sx: s, sy: -.02 }, { x: 203.2, y: 579.2, width: 72 * m, az: -28, el: 50, sx: s },
      { x: 203.1, y: 575.3, width: 17 * m, az: -30, el: 44, sx: s }, { x: 206.02, y: 574.48, z: .3, width: 2.3 * m, az: -34, el: 34, sx: s }];
  }
  update(dt) {
    const v = this.view, k = this.k, i = Math.min(4, Math.floor(k)), P = this.poses(), t = k - i, near = (c, w = .5) => Math.max(0, 1 - Math.abs(k - c) / w);
    Object.assign(v.cam, flight(P[i], P[i + 1], t, i === 3 ? x => x ** 2.5 : i === 4 ? x => 1 - (1 - x) ** 1.8 : null)); // no stop on the way from the cell to the transistor
    this.sway = this.sway.map((s, n) => s + (this.swayTo[n] - s) * Math.min(1, dt * 4));
    v.cam.az += this.sway[0] * -7; v.cam.el = Math.max(10, v.cam.el + this.sway[1] * 5);
    // the room goes dark as you go in, and the chip's own lights take over
    const paper = getComputedStyle(document.documentElement).getPropertyValue('--room').trim() || '#ffffff', a = hex(paper), b = hex(NIGHT), d = smooth(.12, .62, k), lum = a[0] * .3 + a[1] * .6 + a[2] * .1;
    v.bg = a.map((c, n) => mix(c, b[n], d)); v.room = lum; v.edge = d; this.dark = d > .5 || lum < .5;
    const open = CUTS.map(([, from, to, c, r]) => { const s = smooth(from, to, k); return s > 0 ? r.map((q, n) => mix(c[n & 1], q, s)) : null; }); v.holes = k > 2.4 ? this.cuts.map(g => open[g] || null) : null;
    v.dim = 1;
    // on the first screen the chip looks the way real silicon does. Its colours come out as you scroll in
    v.mix = 1 - smooth(.08, .50, k); if (v.mix > 0) {
      const S = Math.max(v.W, v.H), e = v.eye || [v.W / 2, -S, S], m = .56 * S / Math.max(e[2], S * .3), a = calm() ? 2.2 : performance.now() / 5200; // the lamp drifts, and leans with the mouse
      v.lamp = [v.W / 2 + (v.W / 2 - e[0]) * m + S * (.42 * Math.cos(a) + this.sway[0] * .9), v.H / 2 + (v.H / 2 - e[1]) * m + S * (.42 * Math.sin(a * 1.31) - this.sway[1] * .9), S * .56];
    }
    const L = this.lights; L.unfold = smooth(1.12, 1.92, k) * (1 - smooth(2.06, 2.40, k)); L.threads = smooth(1.35, 1.95, k) * (1 - smooth(2.04, 2.26, k)); L.links = L.threads * .9; if (L.hot >= 0 && L.unfold < .98) this.point(null);
    // the game belongs to the coloured chip and its board. The silicon above has no lights, and once the board has folded away the game stands still
    const plays = k > .58 && k < 2.44; if (plays !== !!this.plays) { this.plays = plays; if (plays) this.begin(); else if (k < 1) this.life.load('Clear'); }
    L.draw(mix(1, 0, smooth(3.05, 3.75, k)) * smooth(.40, .62, k)); if (v.quads.glow) v.quads.glow.hidden = k > 3.85;
    const live = this.life.now[22 * 32 + 23];
    { const s = d.toFixed(3); if (s !== this.darkWas) { this.darkWas = s; for (const el of this.shades ??= [this.stick, this.root.querySelector('.hero'), this.root.querySelector('.ruler')]) el.style.setProperty('--dark', s); } } /* only the three things that use it, so nothing else gets a new style */ this.root.classList.toggle('dark', this.dark); this.cue.classList.toggle('night', d > .3); const p = 1 - smooth(2.02, 2.46, k); this.panel.style.setProperty('--play', p.toFixed(3)); this.panel.classList.toggle('off', p < .02); if (this.panel.inert !== p < .5) this.panel.inert = p < .5; // the game buttons fade out while the board folds away
    this.onroom?.(this.dark);
    return live;
  }
  // Every time the coloured chip comes into view the game starts from the beginning, with the next of three patterns
  begin() { this.pick(['Acorn', 'Glider', 'Pulsar'][(this.turns = (this.turns ?? -1) + 1) % 3]); this.chosen = false; this.idle = 0; this.clock = -.3; }
  pick(g) { this.panel.querySelectorAll('[data-g]').forEach(x => x.classList.toggle('on', x.dataset.g === g && g !== 'Clear')); this.life.load(g); }
  // the circuits in question. Light stands on their edge, in fine rays that slowly change
  light(dt) {
    if (!this.edges || !this.view.VP) return; const k = this.k, v = this.view, px = z => p => p.map(q => v.project(q[0], q[1], z)), set = (s, on) => on > .004 ? [{ ...s, on, raw: s.loops, loops: s.loops.map(px(s.z)), tops: s.loops.map(px(s.z + s.tall * (.6 + .4 * on))), high: s.loops.map(px(s.z + s.tall * 1.35 * (.6 + .4 * on))) }] : [];
    const cell = smooth(2.70, 2.95, k) * (1 - smooth(3.05, 3.35, k)), gate = smooth(4.72, 4.96, k);
    this.edges.draw([...set(this.cell, cell), ...set(this.gate, gate)], calm() ? 8 : (this.time = ((this.time || 8) + dt) % 3600), this.sway);
  }
  label() {
    const v = this.view, w = this.cv.clientWidth, h = this.cv.clientHeight;
    for (const m of this.marks) { const show = Math.abs(this.k - m.k) < .16 && this.root.classList.contains('ready'); m.el.classList.toggle('show', show); if (show) { const p = v.project(...m.at); m.el.style.transform = `translate(${p[0].toFixed(1)}px, ${p[1].toFixed(1)}px) translateY(-50%)`; const text = this.low ? 0 : this.parts[m.k === 3 ? 2 : 3].querySelector('p').getBoundingClientRect().right, left = (m.el.dataset.side === 'left' && p[0] - 60 - m.el.offsetWidth > Math.max(130, text)) || p[0] > w - 170; m.el.classList.toggle('left', left); if (left) m.el.style.transform += ' translateX(-100%)'; if (p[1] < 0 || p[1] > h) m.el.classList.remove('show'); } }
  }
  // Use the existing overview texture farther into a swipe. Restore the original
  // pixel ratio and detail thresholds together, even if the Life board is running.
  swipeDetail(active) {
    if (!!active === !!this.savedDetail) return;
    const v = this.view, o = v.o;
    if (active) {
      this.savedDetail = { dpr: v.dpr, mapFrom: o.mapFrom, gatesFrom: o.gatesFrom, plainFrom: o.plainFrom };
      v.dpr = Math.min(1, v.dpr);
      o.mapFrom = 100; o.gatesFrom = 72; o.plainFrom = 54;
    } else {
      const { dpr, ...options } = this.savedDetail;
      v.dpr = dpr; Object.assign(o, options); this.savedDetail = null;
    }
    this.dirty = true;
  }
  loop() {
    let last = performance.now(), slow = 0, moved = 0, low = 0, swipeUntil = 0; const full = this.view.dpr, beat = pace();
    const tick = now => {
      this.raf = requestAnimationFrame(tick); const each = beat(now); if (!this.seen || document.hidden || this.paused || this.asleep) { last = now; return; }
      // 30 pictures a second are plenty while only the game plays, and about 70 while the view only leans with the mouse. A scroll gets all a normal screen can show, see pace
      const zooms = Math.abs(this.goal - this.k) > .0008, leans = Math.hypot(this.swayTo[0] - this.sway[0], this.swayTo[1] - this.sway[1]) > .002, calmly = !zooms && !leans && !this.dirty; if (now - last < (calmly ? 30 : zooms ? each : 12)) return;
      const gone = Math.min(.3, (now - last) / 1000), dt = Math.min(.05, gone); last = now;
      const gap = this.goal - this.k;
      if (this.phone) {
        const instant = calm();
        // Follow a finger with a short time-based ease, including after a missed frame.
        this.k += !zooms || instant ? gap : gap * (1 - Math.exp(-gone * 24));
        if (zooms && !instant) swipeUntil = now + 180;
        this.swipeDetail(!instant && (now < swipeUntil || (this.touching && !!this.savedDetail)));
      } else {
        if (this.savedDetail) this.swipeDetail(false);
        this.k += Math.abs(gap) < .0008 || calm() ? gap : gap * Math.min(1, dt * 7);
      }
      this.rest(gone);
      const shows = this.k < 2.92; if (this.playing && this.plays) { // closer in, no light of the game is in the picture any more, so nothing has to be drawn again
        this.clock += gone; if (this.clock > .12) { this.clock = 0; const was = this.life.now; this.life.step(); this.idle = this.life.now.some((v, i) => v !== was[i]) ? 0 : (this.idle || 0) + 1; if (!this.chosen && (this.life.gen > 520 || this.idle > 14)) this.begin(); } } // nothing moves any more: on to the next one
      const moving = shows && this.life.settle(dt), sway = Math.hypot(this.swayTo[0] - this.sway[0], this.swayTo[1] - this.sway[1]) > .002;
      if (!(gap || moving || sway || this.dirty)) { if (!this.phone && this.view.dpr < full && now - moved > 250) { low = this.view.dpr; this.view.dpr = full; this.view.render(); } this.light(dt); this.view.tidy(); return; }
      moved = now; if (low) { this.view.dpr = low; low = 0; } this.dirty = false;
      // the light comes after the chip, so both have the same camera
      this.update(dt); const wait = this.view.render(); this.light(dt); if (wait) this.dirty = true; this.label(); this.clear(); scaleBar(this.ruler ??= this.root.querySelector('.ruler'), this.view);
      if (this.phone) return; // swipeDetail manages resolution during touch scrolling
      if (!wait && !calmly) slow = slow * .92 + (dt > .034 ? .08 : 0); if (slow > .6 && this.view.dpr > .9) { this.view.dpr *= .82; slow = 0; }
    }; this.raf = requestAnimationFrame(tick);
  }
}
