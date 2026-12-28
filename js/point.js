// point.js: the pointers of a tour. Everything but the part in question goes dim, a line draws itself around it, and a label names it.
// The shapes lie on the chip, so they turn with it.
const RING = Array.from({ length: 72 }, (_, i) => [Math.cos(i / 36 * Math.PI), Math.sin(i / 36 * Math.PI)]);
export class Pointer {
  constructor(stage) {
    const el = this.el = document.createElement('div'); el.className = 'point'; el.hidden = true; el.innerHTML = '<svg aria-hidden="true"><path class="shade" fill-rule="evenodd"/><path class="ink" pathLength="1"/></svg><span></span>'; stage.append(el);
    [this.shade, this.ink] = el.querySelectorAll('path'); this.name = el.querySelector('span');
  }
  // shapes, in um: { box: [x0, y0, x1, y1], z } or { ring: [x, y, radius], z }. side: where the label goes. Left out, it goes where there is room
  set(shapes, label, side) {
    if (!shapes?.length) return this.clear(); this.side = side; this.name.textContent = label || ''; this.name.hidden = !label; this.wide = 0;
    this.lines = shapes.map(({ box: b, ring: r, z = 0 }) => b ? [[b[0], b[1], z], [b[2], b[1], z], [b[2], b[3], z], [b[0], b[3], z]] : RING.map(([x, y]) => [r[0] + x * r[2], r[1] + y * r[2], z]));
    this.el.classList.toggle('many', shapes.length > 4); this.el.classList.remove('on'); this.el.hidden = false; void this.el.offsetWidth; this.el.classList.add('on');
  }
  clear() { this.lines = null; this.el.hidden = true; this.el.classList.remove('on'); }
  draw(v, head, foot) {
    if (!this.lines) return; const W = v.cv.clientWidth, H = v.cv.clientHeight; let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
    const d = this.lines.map(l => 'M' + l.map(p => { const q = v.project(...p); x0 = Math.min(x0, q[0]); x1 = Math.max(x1, q[0]); y0 = Math.min(y0, q[1]); y1 = Math.max(y1, q[1]); return q[0].toFixed(1) + ' ' + q[1].toFixed(1); }).join('L') + 'Z').join('');
    this.shade.setAttribute('d', `M-9 -9H${W + 9}V${H + 9}H-9Z` + d); this.ink.setAttribute('d', d); if (this.name.hidden) return;
    const w = this.wide ||= this.name.offsetWidth, h = 34, gap = 14, cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, at = { right: [x1 + gap, cy - h / 2], left: [x0 - gap - w, cy - h / 2], top: [cx - w / 2, y0 - gap - h], bottom: [cx - w / 2, y1 + gap] };
    const room = { right: x1 + gap + w < W - 76, left: x0 - gap - w > 12, top: y0 - gap - h > head, bottom: y1 + gap + h < H - foot }, side = this.side && room[this.side] ? this.side : ['right', 'left', 'top', 'bottom'].find(s => room[s]) || 'top', p = at[side];
    this.name.style.transform = `translate(${Math.max(12, Math.min(W - w - 12, p[0])).toFixed(1)}px, ${Math.max(head, Math.min(H - foot - h, p[1])).toFixed(1)}px)`;
  }
}
