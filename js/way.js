// way.js: the line under "Education" on the About page, from Vietnam to Seattle. It is the line of the front page. When it comes into the picture, the light
// slides along it once, at its own pace, and rests where today is between the first and the last day at UW. The dates stand in about.html, on the last stop: data-from and data-to, so the light moves on by itself.
import { Trace } from './trace.js?v=165';
const PACE = 3000, EDGE = 40, clamp = v => Math.max(0, Math.min(1, v)); // PACE: how long the light is on its way, in ms. EDGE: room around the line for the glow

export class Way {
  constructor(box, calm) {
    this.box = box; this.calm = calm; this.items = [...box.querySelectorAll('li')]; const cv = document.createElement('canvas'); cv.setAttribute('aria-hidden', 'true'); box.prepend(cv); this.line = new Trace(cv);
    const d = this.items[this.items.length - 1].dataset, a = Date.parse(d.from), b = Date.parse(d.to); this.part = Math.max(.08, clamp((Date.now() - a) / (b - a)) || 0); this.gone = calm ? 1 : 0; // gone: how much of the way is behind it, 0 to 1. It starts moving once the line is in view
    box.classList.add('on'); this.shape(); new ResizeObserver(() => this.shape()).observe(box); document.fonts?.ready.then(() => this.shape());
    addEventListener('scroll', () => this.wake(), { passive: true }); addEventListener('resize', () => this.wake());
  }
  // on a wide screen it climbs a step at each school, with an open end at the last day. On a phone it runs straight down
  shape() {
    const o = this.box.getBoundingClientRect(); if (!o.width) return; const low = innerWidth <= 760, L = this.line, E = EDGE, R = this.items.map(el => { const r = el.getBoundingClientRect(); return { x: E + r.left - o.left, y: E + r.top - o.top, pad: parseFloat(getComputedStyle(el).paddingLeft) }; });
    const at = R.map(r => low ? [E + 6, r.y + 12] : [r.x + r.pad + 4, r.y + 4]), end = low ? [E + 6, E + o.height - 6] : [E + o.width - 4, at[at.length - 1][1]], pts = [at[0]];
    // each step: along, round the corner, up, round the corner
    if (!low) for (let i = 1; i < R.length; i++) { const x = R[i].x, y0 = at[i - 1][1], y1 = at[i][1], c = Math.min(14, (y0 - y1) / 2), bend = (...q) => { for (let k = 0; k <= 8; k++) { const t = k / 8, s = 1 - t; pts.push([0, 1].map(n => s * s * q[0][n] + 2 * s * t * q[1][n] + t * t * q[2][n])); } }; if (c < 1) continue; bend([x - c, y0], [x, y0], [x, y0 - c]); bend([x, y1 + c], [x, y1], [x + c, y1]); }
    pts.push(end); const share = L.all ? L.at / L.all : 0, w = low ? E * 2 + 12 : Math.ceil(o.width) + E * 2, h = Math.ceil(Math.max(at[0][1], end[1])) + E; L.shape(w, h, pts, [...at, end]); L.cv.style.left = L.cv.style.top = -E + 'px'; L.at = L.was = share * L.all; this.low = low; this.first = at[0][1] - E;
    const uw = L.vias[at.length - 1].s; this.today = uw + (L.all - uw) * this.part; this.wake();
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
