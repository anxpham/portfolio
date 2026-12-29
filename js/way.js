// way.js: the line under "Education" on the About page, from Vietnam to Seattle. It is the line of the front page: the light runs along it as you scroll, and
// rests where today is between the first and the last day at UW. The dates stand in about.html, on the last stop: data-from and data-to, so the light moves on by itself.
import { Trace } from './trace.js?v=155';
const EDGE = 40, clamp = v => Math.max(0, Math.min(1, v)); // EDGE: room around the line for the glow

export class Way {
  constructor(box, calm) {
    this.box = box; this.calm = calm; this.items = [...box.querySelectorAll('li')]; const cv = document.createElement('canvas'); cv.setAttribute('aria-hidden', 'true'); box.prepend(cv); this.line = new Trace(cv);
    const d = this.items[this.items.length - 1].dataset, a = Date.parse(d.from), b = Date.parse(d.to); this.part = Math.max(.08, clamp((Date.now() - a) / (b - a)) || 0); this.held = -1; // held: the stop under the mouse
    box.classList.add('on'); this.shape(); new ResizeObserver(() => this.shape()).observe(box); document.fonts?.ready.then(() => this.shape());
    addEventListener('scroll', () => this.wake(), { passive: true }); addEventListener('resize', () => this.wake());
    // point at a stop and the light runs back to it. Leave, and it returns
    if (matchMedia('(hover: hover)').matches) { this.items.forEach((el, i) => el.addEventListener('pointerenter', () => { this.held = i < this.items.length - 1 ? i : -1; this.wake(); })); box.addEventListener('pointerleave', () => { this.held = -1; this.wake(); }); }
  }
  // sideways on a wide screen, down on a phone, with an open end at the last day
  shape() {
    const o = this.box.getBoundingClientRect(); if (!o.width) return; const low = innerWidth <= 760, L = this.line, E = EDGE, at = this.items.map(el => { const r = el.getBoundingClientRect(); return low ? [E + 6, E + r.top - o.top + 12] : [E + r.left - o.left + 4, E + 4]; });
    const end = low ? [E + 6, E + o.height - 6] : [E + o.width - 4, E + 4], w = low ? E * 2 + 12 : Math.ceil(o.width) + E * 2, h = low ? Math.ceil(o.height) + E * 2 : E * 2 + 8, share = L.all ? L.at / L.all : 0; L.shape(w, h, [at[0], end], [...at, end]); L.cv.style.left = L.cv.style.top = -E + 'px'; L.at = L.was = share * L.all; this.low = low;
    const uw = L.vias[at.length - 1].s; this.today = uw + (L.all - uw) * this.part; this.wake();
  }
  // how far the light is: it starts as the line comes into the picture, and is at today when the line is in the middle, or at the end of the page
  goal() {
    if (this.held >= 0) return this.line.vias[this.held].s; if (this.calm) return this.today; const r = this.box.getBoundingClientRect(), H = innerHeight, end = document.documentElement.scrollHeight - H - scrollY < 4;
    return this.today * (end ? 1 : this.low ? clamp((H * .62 - r.top) / (r.height * .86)) : clamp((H * .9 - r.top) / (H * .42)));
  }
  wake() { if (!this.raf) { this.last = performance.now(); this.raf = requestAnimationFrame(t => this.tick(t)); } }
  // runs only while something moves. While you read, the line is a still picture
  tick(t) {
    const L = this.line, to = this.goal(), dt = Math.min(.05, Math.max(.001, (t - this.last) / 1000)); this.last = t; L.draw(dt, to); let now = 0; L.vias.forEach((v, i) => { if (L.at >= v.s - 2) now = i; }); L.now = now; this.items.forEach((el, i) => el.classList.toggle('lit', i <= now));
    this.raf = L.moves(to) ? requestAnimationFrame(q => this.tick(q)) : 0;
  }
}
