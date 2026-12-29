// app.js: decides which page is showing and starts the 3D views when they are needed.
import { Flight } from './home.js?v=147';

const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const top = $('.top'), home = $('#home'), pages = $$('.page'), title = document.title; let flight = null, open = null, back = 0;
const gl = (() => { try { const c = document.createElement('canvas').getContext('webgl2'); c?.getExtension('WEBGL_lose_context')?.loseContext(); return !!c && 'DecompressionStream' in window; } catch { return false; } })();

// ---- the top bar: a line under the section on screen, and a glide to the one you click
const links = $$('.top nav a'), line = $('.here'), stops = [$('#top'), ...links.map(a => document.getElementById(a.hash.slice(1)))], calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
let aimed = null, heading = null, trip = 0, marked;                // aimed: the section just clicked, kept until the visitor scrolls
function mark() {
  let on = heading || (open ? $('#projects') : aimed); if (!on) { for (const s of stops) if (s.getBoundingClientRect().top < innerHeight * .38) on = s; if (scrollY > 200 && scrollY + innerHeight > document.documentElement.scrollHeight - 4) on = stops[stops.length - 1]; }
  const a = links[stops.indexOf(on) - 1], key = a ? a.hash + a.offsetLeft + '/' + a.offsetWidth : ''; if (key === marked) return; const was = marked; marked = key;
  links.forEach(l => { if (l === a) l.setAttribute('aria-current', open ? 'true' : 'location'); else l.removeAttribute('aria-current'); });
  if (a?.offsetWidth) { line.style.transition = was ? '' : 'opacity .3s'; line.style.width = a.offsetWidth + 'px'; line.style.transform = `translateX(${a.offsetLeft}px)`; } line.style.opacity = a?.offsetWidth ? 1 : 0;
}
const spot = el => el.id === 'top' ? 0 : Math.max(0, Math.min(document.documentElement.scrollHeight - innerHeight, el.getBoundingClientRect().top + scrollY - parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop) - parseFloat(getComputedStyle(el).scrollMarginTop)));
// after a jump everything is at once as it should be there: the zoom of the chip, and the buttons that only belong to some places
const settle = () => { home.classList.add('cut'); setTimeout(() => home.classList.remove('cut'), 120); if (flight?.view) { flight.follow(); flight.k = flight.goal; flight.dirty = true; } };
// the page you leave fades out, then the next one fades in, in about a quarter of a second. put: what changes the page, and stops everything that ran on the old one
let turn = 0;
async function cross(old, put) {
  const me = ++turn; if (calm()) { put(); return; }
  if (document.startViewTransition) { const t = document.startViewTransition(put); for (const k of ['ready', 'finished', 'updateCallbackDone']) t[k].catch(() => {}); return; } // a second click cuts the first one short, which is fine
  const out = old.animate({ opacity: [1, 0] }, { duration: 130, easing: 'ease-in', fill: 'forwards' }); await out.finished.catch(() => {});
  if (me === turn) { put(); (open || home).animate({ opacity: [0, 1] }, { duration: 240, easing: 'ease-out' }); } out.cancel();
}
async function glide(el) {
  const me = ++trip, still = () => me === trip; aimed = el; mark(); let to = spot(el);
  if (calm()) { scrollTo(0, to); return; }
  // a long way, or any way through the chip: straight to the place, so the zoom never plays at high speed
  const f = $('#top'), far = Math.abs(to - scrollY) / innerHeight, chip = f.classList.contains('live') && far > .6 && Math.min(scrollY, to) < f.offsetTop + f.offsetHeight - innerHeight;
  if (chip || far > 3.2) { cross(home, () => { if (still()) { scrollTo(0, spot(el)); settle(); } }); return; }
  const from = scrollY, ms = Math.min(1000, 480 + Math.abs(to - from) * .22); let t0 = 0;
  const step = now => { if (!still()) return; t0 ||= now; const t = Math.min(1, (now - t0) / ms), e = 1 - (1 - t) ** 3; to = spot(el); scrollTo(0, from + (to - from) * (t < 1 ? e : 1)); if (t < 1) requestAnimationFrame(step); }; requestAnimationFrame(step);
}
for (const k of ['wheel', 'touchstart', 'keydown', 'pointerdown']) addEventListener(k, () => { trip++; aimed = null; }, { passive: true }); // the visitor takes over
document.addEventListener('click', e => {
  const a = e.target.closest('a[href^="#"]'); if (!a || open || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return; const el = document.getElementById(a.hash.slice(1)); if (!stops.includes(el)) return;
  e.preventDefault(); if (location.hash !== a.hash) history.pushState(null, '', a.hash); el.tabIndex = -1; el.focus({ preventScroll: true }); glide(el);
});
addEventListener('scroll', mark, { passive: true }); addEventListener('resize', mark); document.fonts?.ready.then(mark);

function bar() { const f = $('#top'), over = !home.hidden && !!flight && scrollY < f.offsetTop + f.offsetHeight - 80 && f.classList.contains('live'); top.classList.toggle('over', over); top.classList.toggle('solid', over && scrollY > 6); night(); }
function night() { document.documentElement.classList.toggle('night', top.matches('.over.dark')); } // the scrollbar goes dark with the room around the chip
if (innerWidth > document.documentElement.clientWidth) document.documentElement.classList.add('pcbar');
function show(first) {
  let id = ''; try { id = decodeURIComponent(location.hash.slice(1)); } catch { /* a broken link opens the front page */ }
  const page = pages.find(p => p.id === id);
  if (page !== open) {
    if (!open && page) back = scrollY;
    if (open) { open.hidden = true; open.close?.(); }
    home.hidden = !!page; document.documentElement.classList.remove('deep'); if (flight) flight.paused = !!page;
    if (page) { page.hidden = false; $$('[data-src]', page).forEach(e => { e.setAttribute('href', e.dataset.src); e.removeAttribute('data-src'); }); /* a picture inside a drawing would load on the front page already */ document.title = $('h1', page).textContent + ', An Pham'; page.built = import('./projects.js?v=147').then(m => { if (open === page) { page.sides = () => sides(page); page.close = m.open(page, gl); sides(page); } }); }
    else { document.title = title; if (!flight && gl) startFlight(); }
    // keyboard and screen reader users continue from the new page's title, or from the card they came from
    const at = first ? null : page ? $('h1', page) : open && $(`.job[href="#${open.id}"]`); if (page) $('h1', page).tabIndex = -1; at?.focus({ preventScroll: true });
    open = page || null;
  }
  if (page) scrollTo(0, 0);
  else {
    flight?.measure(); const el = id && id !== 'top' && document.getElementById(id);
    if (el) { if (first || !stops.includes(el)) el.scrollIntoView(); else { aimed = el; scrollTo(0, spot(el)); } } else if (!first) scrollTo(0, id === 'top' ? 0 : back);
    if (!first) settle(); // the chip is where it belongs before anyone sees it, so nothing flies by
  }
  bar(); spied = null; spy(); mark();
}
// wide things on a small screen: fade the edge while there is more to the side, and say so under a diagram
function sides(page) {
  for (const el of $$('.scroll, .rtl, .local .wrap', page)) {
    if (el.checked) continue; let tip = null;
    el.checked = () => { const extra = el.scrollWidth - el.clientWidth, wide = extra > 40 && el.matches('.dia .scroll, .rtl'); el.classList.toggle('fade-end', extra > 8 && el.scrollLeft < extra - 8);
      if (el.matches('.scroll')) { if (extra > 8) { el.tabIndex = 0; el.setAttribute('role', 'group'); el.setAttribute('aria-label', 'Scrolls sideways'); } else for (const a of ['tabindex', 'role', 'aria-label']) el.removeAttribute(a); }
      if (wide && !tip) { tip = document.createElement('p'); tip.className = 'swipe'; tip.textContent = `${matchMedia('(hover: none)').matches ? 'Swipe' : 'Scroll'} sideways to see the rest`; el.after(tip); } if (tip) tip.hidden = !wide; };
    el.addEventListener('scroll', el.checked, { passive: true }); new ResizeObserver(el.checked).observe(el);
  }
}
function startFlight() { flight = new Flight($('#top')); flight.onroom = d => { top.classList.toggle('dark', d); night(); }; flight.start(); }
if (!gl) { $('#top').classList.remove('live'); $('#top').classList.add('flat'); }
// the bar on a project page: jump to a section, and show which one is on screen
document.addEventListener('click', e => { const b = e.target.closest('[data-to]'); if (b) document.getElementById(b.dataset.to)?.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); });
let spied = null;
function spy() {
  if (!open) return; const B = $$('[data-to]', open); let on = null; for (const b of B) if (document.getElementById(b.dataset.to).getBoundingClientRect().top < innerHeight * .38) on = b;
  if (on === spied) return; spied = on; B.forEach(b => b.classList.toggle('on', b === on)); if (on) { const w = on.parentNode, x = on.offsetLeft - w.offsetLeft; if (x < w.scrollLeft + 40 || x + on.offsetWidth > w.scrollLeft + w.clientWidth - 40) w.scrollTo({ left: x - 60, behavior: 'smooth' }); } else B[0]?.parentNode.scrollTo({ left: 0 }); // back at the top, the bar starts at its first section again
}
addEventListener('scroll', spy, { passive: true });
// from one page to another. The new one is in its place, with its live part, before it is seen
const there = () => pages.find(p => '#' + p.id === location.hash) || null;
function change() {
  if (calm() || there() === open) { show(); return; }
  heading = there() ? null : stops.find(s => '#' + s.id === location.hash) || null; mark();
  cross(open || home, () => { heading = null; show(); return Promise.race([open?.built, new Promise(go => setTimeout(go, 150))]); });
}
addEventListener('hashchange', change); addEventListener('scroll', bar, { passive: true }); addEventListener('resize', bar);
if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
show(true); window.site = { get flight() { return flight; } };
