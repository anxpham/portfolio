// way.js: the line under "Education" on the About page, from Vietnam to Seattle. It is the line of the front page. When it comes into the picture, the light
// slides along it once, at its own pace, and rests where today is between the first and the last day at UW. The dates stand in about.html, on the last stop: data-from and data-to, so the light moves on by itself.
import { Trace } from './trace.js?v=170';
const PACE = 3000, EDGE = 40, clamp = v => Math.max(0, Math.min(1, v)); // PACE: how long the light is on its way, in ms. EDGE: room around the line for the glow

export class Way {
  constructor(box, calm) {
    this.box = box; this.calm = calm; this.items = [...box.querySelectorAll('li')]; const cv = document.createElement('canvas'); cv.setAttribute('aria-hidden', 'true'); box.prepend(cv); this.line = new Trace(cv);
    const d = this.items[this.items.length - 1].dataset, a = Date.parse(d.from), b = Date.parse(d.to); this.part = Math.max(.08, clamp((Date.now() - a) / (b - a)) || 0); this.gone = calm ? 1 : 0; // gone: how much of the way is behind it, 0 to 1. It starts moving once the line is in view
    box.classList.add('on'); this.shape(); new ResizeObserver(() => this.shape()).observe(box); document.fonts?.ready.then(() => this.shape());
    addEventListener('scroll', () => this.wake(), { passive: true }); addEventListener('resize', () => this.shape());
  }
  // one straight line. It has no last stop: after the last day at UW ("done") it goes on to the edge of the window and fades out. On a phone it runs down
  shape() {
    const o = this.box.getBoundingClientRect(); if (!o.width) return; const low = innerWidth <= 760, L = this.line, E = EDGE, at = this.items.map(el => { const r = el.getBoundingClientRect(), x = E + r.left - o.left, y = E + r.top - o.top; return low ? [E + 6, y + 12] : [x + parseFloat(getComputedStyle(el).paddingLeft) + 4, y + 4]; });
    const out = document.documentElement.clientWidth - o.left, done = low ? [E + 6, E + o.height - 64] : [E + o.width - 4, at[0][1]], end = low ? [E + 6, E + o.height] : [E + out, at[0][1]], w = low ? E * 2 + 12 : Math.ceil(E + out), h = low ? Math.ceil(E + o.height) : E * 2 + 8;
    const share = this.today ? L.at / this.today : 0, fade = `linear-gradient(${low ? 180 : 90}deg,#000 ${Math.round(low ? done[1] : done[0] * .65 + end[0] * .35)}px,#0000)`; L.shape(w, h, [at[0], end], at); L.cv.style.left = L.cv.style.top = -E + 'px'; L.cv.style.maskImage = L.cv.style.webkitMaskImage = fade;
    const uw = L.vias[at.length - 1].s; this.today = uw + (L.find(done) - uw) * this.part; L.at = L.was = share * this.today; this.first = at[0][1] - E; this.wake();
  }
  // far enough down to see the first stop and the line above it, or at the end of the page
  seen() { const r = this.box.getBoundingClientRect(), H = innerHeight; return r.bottom > 0 && (r.top + this.first < H * .74 || document.documentElement.scrollHeight - H - scrollY < 4); }
  wake() { if (!this.raf) { this.last = performance.now(); this.raf = requestAnimationFrame(t => this.tick(t)); } }
  // runs only while something moves. While you read, the line is a still picture
  tick(t) {
    const L = this.line, dt = Math.min(.05, Math.max(.001, (t - this.last) / 1000)); this.last = t; if (this.gone || this.seen()) this.gone = Math.min(1, this.gone + dt * 1000 / PACE);
    const g = this.gone, to = this.today * g * g * (3 - 2 * g); L.draw(dt, to); let now = 0; L.vias.forEach((v, i) => { if (L.at >= v.s - 2) now = i; }); L.now = now; this.items.forEach((el, i) => el.classList.toggle('lit', i <= now));
    this.raf = g && g < 1 || L.moves(to) ? requestAnimationFrame(q => this.tick(q)) : 0;
  }
}
