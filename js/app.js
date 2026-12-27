// app.js: decides which page is showing and starts the 3D views when they are needed.
import { Flight } from './home.js?v=17';

const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const top = $('.top'), home = $('#home'), pages = $$('.page'), title = document.title; let flight = null, open = null, back = 0;
const gl = (() => { try { const c = document.createElement('canvas').getContext('webgl2'); c?.getExtension('WEBGL_lose_context')?.loseContext(); return !!c && 'DecompressionStream' in window; } catch { return false; } })();

function bar() { const f = $('#top'), over = !home.hidden && !!flight && scrollY < f.offsetTop + f.offsetHeight - 80 && f.classList.contains('live'); top.classList.toggle('over', over); top.classList.toggle('solid', over && scrollY > 6); }
function show(first) {
  let id = ''; try { id = decodeURIComponent(location.hash.slice(1)); } catch { /* a broken link opens the front page */ }
  const page = pages.find(p => p.id === id);
  if (page !== open) {
    if (!open && page) back = scrollY;
    if (open) { open.hidden = true; open.close?.(); }
    home.hidden = !!page; if (flight) flight.paused = !!page;
    if (page) { page.hidden = false; document.title = $('h1', page).textContent + ', An Pham'; import('./projects.js?v=17').then(m => { if (open === page) page.close = m.open(page, gl); }); }
    else { document.title = title; if (!flight && gl) startFlight(); }
    open = page || null;
  }
  if (page) scrollTo(0, 0);
  else if (id && id !== 'top' && document.getElementById(id)) document.getElementById(id).scrollIntoView();
  else if (!first) scrollTo(0, id === 'top' ? 0 : back);
  if (!page) flight?.measure(); bar(); spied = null; spy();
}
function startFlight() { flight = new Flight($('#top')); flight.onroom = d => top.classList.toggle('dark', d); flight.start(); }
if (!gl) $('#top').classList.add('flat');
// the bar on a project page: jump to a section, and show which one is on screen
document.addEventListener('click', e => { const b = e.target.closest('[data-to]'); if (b) document.getElementById(b.dataset.to)?.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); });
let spied = null;
function spy() {
  if (!open) return; const B = $$('[data-to]', open); let on = null; for (const b of B) if (document.getElementById(b.dataset.to).getBoundingClientRect().top < innerHeight * .38) on = b;
  if (on === spied) return; spied = on; B.forEach(b => b.classList.toggle('on', b === on)); if (on) { const w = on.parentNode, x = on.offsetLeft - w.offsetLeft; if (x < w.scrollLeft + 40 || x + on.offsetWidth > w.scrollLeft + w.clientWidth - 40) w.scrollTo({ left: x - 60, behavior: 'smooth' }); }
}
addEventListener('scroll', spy, { passive: true });
addEventListener('hashchange', () => show()); addEventListener('scroll', bar, { passive: true }); addEventListener('resize', bar);
if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
show(true); window.site = { get flight() { return flight; } };
