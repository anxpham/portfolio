// spark.js: the wire beside the opening scroll. It is not there at the top of the page: it comes in with the first text, and its light is on the move from the start.
// A spark runs along it as you scroll, past one via for each stop, and it stops at the last one, the projects.
import { calm, pace } from './viewer.js?v=181';
import { Trace } from './trace.js?v=181';

const STOPS = ['The chip', 'One cell', 'One transistor', 'Projects'], N = STOPS.length - 1;
export function spark(flight) {
  const root = flight.root, stick = root.querySelector('.stick'), next = document.querySelector('#projects'), nav = document.createElement('nav'), made = c => { const cv = document.createElement('canvas'); cv.className = c; cv.setAttribute('aria-hidden', 'true'); return cv; };
  nav.className = 'wire dark'; nav.setAttribute('aria-label', 'Steps of the opening'); nav.innerHTML = STOPS.map((n, i) => i < N ? `<button type="button" data-i="${i + 1}"><span>${n}</span></button>` : `<a href="#projects"><span>${n}</span></a>`).join('');
  const one = new Trace(made('trace')); nav.prepend(one.cv); stick.append(nav); const items = [...nav.querySelectorAll('button,a')];
  nav.addEventListener('click', e => { const b = e.target.closest('button'); if (b) scrollTo({ top: flight.top + flight.stops[+b.dataset.i], behavior: calm() ? 'auto' : 'smooth' }); });
  const shape = () => {
    if (!stick.clientHeight || !next.clientWidth) return; // the front page is hidden behind a project
    const low = innerWidth <= 760, h2 = next.querySelector('h2'), o = next.getBoundingClientRect(), r = h2.getBoundingClientRect(), left = Math.round(r.left - o.left);
    const room = !low && left >= 158, tight = left < 214, at = low ? 9 : room ? left - (tight ? 38 : 56) : Math.round(left / 2), x = Math.min(at, 75), W = x + (low ? 24 : 75), H = stick.clientHeight, a = low ? 132 : 168, // in the empty margin left of the text; with enough room the names stand beside it
      b = H - (low ? 150 : 128), y = i => a + (b - a) * i / N, pts = [[x, a], [x, b]];
    one.shape(W, H, pts, STOPS.map((_, i) => [x, y(i)]));
    nav.style.left = at - x + 'px'; nav.style.width = W + 'px'; nav.style.setProperty('--x', x + 'px'); nav.classList.toggle('named', room); nav.classList.toggle('tight', tight); items.forEach((el, i) => { el.style.top = y(i) + 'px'; });
  };
  shape(); const watch = new ResizeObserver(shape); watch.observe(stick); watch.observe(next); document.fonts?.ready.then(shape);
  let last = performance.now(), now = -1; const beat = pace(), tick = t => {
    requestAnimationFrame(tick); if (t - last < beat(t)) return; const dt = Math.min(.05, (t - last) / 1000); last = t; if (document.hidden || root.classList.contains('flat')) return;
    const y = -root.getBoundingClientRect().top, end = root.offsetHeight - innerHeight, A = [0, flight.path[1][0], ...flight.stops.slice(2)], away = y > end + innerHeight; // the light reaches the last stop as the projects come up
    if (!away && root.offsetParent !== null) {
      let i = 0; while (i < N && y > A[i + 1]) i++; const lo = A[i], hi = i < N ? A[i + 1] : end + innerHeight * .4, f = Math.max(0, Math.min(1, (y - lo) / Math.max(1, hi - lo))), from = i ? one.vias[i - 1].s : 0, to = i < N ? one.vias[i].s : one.all;
      const seen = Math.max(0, Math.min(1, (y - A[1]) / innerHeight / .16)); one.dark = 1; if (seen) one.draw(dt, from + (to - from) * f); else { one.at = one.was = 0; one.fresh = true; } nav.style.opacity = seen.toFixed(3); nav.style.visibility = seen ? 'visible' : 'hidden';
      const near = Math.max(0, Math.min(N, Math.floor(i + f + .15) - 1)); if (near !== now) { now = one.now = near; // chosen from the moment the light arrives until it reaches the next one
        items.forEach((el, n) => el.classList.toggle('on', n === near)); }
    }
  }; requestAnimationFrame(tick);
}
