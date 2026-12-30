// app.js: the top bar, and what a page starts: the flight through the chip on the front page, or the live parts of a project.
// Every project is a page of its own, so the browser gives its memory back when you leave it.

// Chrome likes to keep the page you came from in memory, for the back button. A message on this channel makes it let go, so only the page you are looking at takes up room
const left = 'BroadcastChannel' in window ? new BroadcastChannel('left') : null; if (left) { left.onmessage = () => {}; left.postMessage(0); }

const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const top = $('.top'), home = $('#home'), page = $('.page'), body = home || page || $('#main'); let flight = null;
const gl = (() => { try { const c = document.createElement('canvas').getContext('webgl2'); c?.getExtension('WEBGL_lose_context')?.loseContext(); return !!c && 'DecompressionStream' in window; } catch { return false; } })();

// ---- the top bar: a line under the section on screen, and a glide to the one you click
// near: the names that lead to a place on this page. fixed: on a project page the line stays under Projects. own: on the About page it starts under About, and goes to a section as you come to it
const links = $$('.top nav a'), line = $('.here'), near = links.filter(a => a.getAttribute('href')[0] === '#'), about = $('.about'), own = about && $('.top nav [aria-current]'), fixed = page && $('.top nav [aria-current]'), after = (a, b) => a.compareDocumentPosition(b) & 4 ? -1 : 1, stops = [...home ? [$('#top')] : about ? [about] : [], ...near.map(a => $(a.hash)).sort(after)], calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
let trip = 0, marked;
// aimed: the section just clicked, kept until the visitor scrolls. Also the one a link from another page leads to: in a tall window the page ends before Education reaches the top, and the bar would say Contact
let aimed = (home || about) && performance.getEntriesByType('navigation')[0]?.type !== 'back_forward' && stops.find(s => s && s.id && s.id !== 'top' && '#' + s.id === location.hash) || null;
function mark() {
  let on = aimed; if (!on && !page) { for (const s of stops) if (s.getBoundingClientRect().top < innerHeight * .38) on = s; if (scrollY > 200 && scrollY + innerHeight > document.documentElement.scrollHeight - 4) on = stops[stops.length - 1]; }
  const to = near.find(l => on && l.hash === '#' + on.id), a = fixed || (about && !to?.offsetWidth ? own : to), key = a ? a.hash + a.offsetLeft + '/' + a.offsetWidth : ''; if (key === marked) return; const was = marked; marked = key;
  if (!page) links.forEach(l => { if (l === a) l.setAttribute('aria-current', l === own ? 'page' : 'location'); else l.removeAttribute('aria-current'); });
  if (a?.offsetWidth) { line.style.transition = was ? '' : fixed ? 'none' : 'opacity .3s'; line.style.width = a.offsetWidth + 'px'; line.style.transform = `translateX(${a.offsetLeft}px)`; } line.style.opacity = a?.offsetWidth ? 1 : 0;
}
const spot = el => el.id === 'top' ? 0 : Math.max(0, Math.min(document.documentElement.scrollHeight - innerHeight, el.getBoundingClientRect().top + scrollY - parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop) - parseFloat(getComputedStyle(el).scrollMarginTop)));
// after a jump everything is at once as it should be there: the zoom of the chip, and the buttons that only belong to some places
const settle = () => { home?.classList.add('cut'); setTimeout(() => home?.classList.remove('cut'), 120); if (flight?.view) { flight.follow(); flight.k = flight.goal; flight.dirty = true; } };
// the page you leave fades out, then the next one fades in, in about a quarter of a second. put: what changes the page, and stops everything that ran on the old one
let turn = 0;
async function cross(old, put) {
  const me = ++turn; if (calm()) { put(); return; }
  if (document.startViewTransition) { const c = document.documentElement.classList; c.add('going'); const t = document.startViewTransition(() => { c.remove('going'); put(); }); for (const k of ['ready', 'finished', 'updateCallbackDone']) t[k].catch(() => {}); return; } // a second click cuts the first one short, which is fine
  const out = old.animate({ opacity: [1, 0] }, { duration: 130, easing: 'ease-in', fill: 'forwards' }); await out.finished.catch(() => {});
  if (me === turn) { put(); body.animate({ opacity: [0, 1] }, { duration: 240, easing: 'ease-out' }); } out.cancel();
}
async function glide(el) {
  const me = ++trip, still = () => me === trip; aimed = el; mark(); let to = spot(el);
  if (calm()) { scrollTo(0, to); return; }
  // a long way, or any way through the chip: straight to the place, so the zoom never plays at high speed
  const f = $('#top'), far = Math.abs(to - scrollY) / innerHeight, chip = !!f?.classList.contains('live') && far > .6 && Math.min(scrollY, to) < f.offsetTop + f.offsetHeight - innerHeight;
  if (chip || far > 3.2) { cross(body, () => { if (still()) { scrollTo(0, spot(el)); settle(); } }); return; }
  const from = scrollY, ms = Math.min(1000, 480 + Math.abs(to - from) * .22); let t0 = 0;
  const step = now => { if (!still()) return; t0 ||= now; const t = Math.min(1, (now - t0) / ms), e = 1 - (1 - t) ** 3; to = spot(el); scrollTo(0, from + (to - from) * (t < 1 ? e : 1)); if (t < 1) requestAnimationFrame(step); }; requestAnimationFrame(step);
}
for (const k of ['wheel', 'touchstart', 'keydown', 'pointerdown']) addEventListener(k, () => { trip++; aimed = null; }, { passive: true }); // the visitor takes over
document.addEventListener('click', e => {
  const a = e.target.closest('a[href^="#"]'); if (!a || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return; const el = document.getElementById(a.hash.slice(1)); if (!stops.includes(el)) return;
  e.preventDefault(); if (location.hash !== a.hash) history.pushState(null, '', a.hash); el.tabIndex = -1; el.focus({ preventScroll: true }); glide(el);
});
addEventListener('scroll', mark, { passive: true }); addEventListener('resize', mark); document.fonts?.ready.then(mark);

// past: only the last bit of the dark room is left behind the bar. It would show through as a gray stripe, with the button in it, so there the bar is solid
top.addEventListener('transitionend', e => { if (e.target === top && e.propertyName === 'background-color' && top.classList.contains('turn')) { top.classList.remove('turn'); bar(); } }); // the change from dark to light is done
// the dark glass closes slowly over the last 320 px of the dark room, so it is never black all of a sudden, and never see-through when it turns light. left: 1 is clear glass, 0 is solid
const GLASS = /^#(..)(..)(..)(..)$/.exec(getComputedStyle(top).getPropertyValue('--night').trim())?.slice(1).map(x => parseInt(x, 16)); let tone = ''
function dusk(left) { if (!GLASS) return; const t = Math.max(0, Math.min(1, left)), s = t * t * (3 - 2 * t), a = GLASS[3] / 255, v = left >= 1 ? '' : `rgb(${GLASS.slice(0, 3)},${(1 - (1 - a) * s).toFixed(3)})`; if (v !== tone) { tone = v; v ? top.style.setProperty('--night', v) : top.style.removeProperty('--night'); } }
function bar() { const f = $('#top'), end = f ? f.offsetTop + f.offsetHeight : 0, there = !!flight && f.classList.contains('live'), over = there && scrollY < end - top.offsetHeight;
  if (there && over !== top.classList.contains('over') && top.classList.contains('dark')) top.classList.add('turn');
  dusk(over && !top.classList.contains('turn') ? (end - top.offsetHeight - scrollY - 24) / 296 : 1);
  top.classList.toggle('over', over); top.classList.toggle('past', there && !over && scrollY < end); top.classList.toggle('solid', over && scrollY > 6); f?.classList.toggle('leaving', there && scrollY > end - innerHeight * .72); night(); }
function night() { document.documentElement.classList.toggle('night', top.matches('.over.dark')); } // the scrollbar goes dark with the room around the chip
if (innerWidth > document.documentElement.clientWidth) { document.documentElement.classList.add('pcbar'); try { sessionStorage.bar = 1; } catch { /* private window */ } }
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
// the bar on a project page: jump to a section, and show which one is on screen
document.addEventListener('click', e => { const b = e.target.closest('[data-to]'); if (b) document.getElementById(b.dataset.to)?.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); });
let spied = null;
function spy() {
  if (!page) return; const B = $$('[data-to]', page); let on = null; for (const b of B) if (document.getElementById(b.dataset.to).getBoundingClientRect().top < innerHeight * .38) on = b;
  if (on === spied) return; spied = on; B.forEach(b => b.classList.toggle('on', b === on)); if (on) { const w = on.parentNode, x = on.offsetLeft - w.offsetLeft; if (x < w.scrollLeft + 40 || x + on.offsetWidth > w.scrollLeft + w.clientWidth - 40) w.scrollTo({ left: x - 60, behavior: 'smooth' }); } else B[0]?.parentNode.scrollTo({ left: 0 }); // back at the top, the bar starts at its first section again
}
addEventListener('scroll', spy, { passive: true });
addEventListener('resize', bar); addEventListener('scroll', bar, { passive: true });

// ---- the front page: the flight through the chip
// someone who comes back to the projects only gets those. The chip above is built as soon as they go up towards it
function soon(go) {
  const f = $('#top'); let low = 0; const look = () => { const y = scrollY, end = f.offsetTop + f.offsetHeight; low = Math.max(low, y); if (y < end - 90 || low - y > 60 && y < end + innerHeight * .8) { removeEventListener('scroll', look); go(); } };
  addEventListener('scroll', look, { passive: true }); look();
}
if (home) {
  if (gl) import('./home.js?v=185').then(({ Flight }) => {
    const f = $('#top'); flight = new Flight(f); flight.onroom = d => { top.classList.toggle('dark', d); night(); }; bar(); mark();
    const start = () => flight.start().then(() => { try { sessionStorage.met = 1; } catch { /* private window */ } });
    if (scrollY < 9 && (!location.hash || location.hash === '#top')) start(); else requestAnimationFrame(() => requestAnimationFrame(() => soon(start)));
  }); else { $('#top').classList.remove('live'); $('#top').classList.add('flat'); }
  addEventListener('popstate', () => { requestAnimationFrame(settle); setTimeout(settle, 80); }); // back to an earlier section: the zoom of the chip does not play on the way
  addEventListener('hashchange', () => { if (/^#[\w-]+$/.test(location.hash) && $(`.job[href="${location.hash.slice(1)}.html"]`)) location.replace(location.hash.slice(1) + '.html'); });
}
// ---- the page of a project: its 3D view, its demo and its charts
let shut = null, m = null; const begin = () => { page.sides = () => sides(page); shut = m.open(page, gl); sides(page); spied = null; spy(); };
if (page) import('./projects.js?v=185').then(p => { m = p; begin(); });
bar(); spy(); mark();
// ---- the About page: the line from Vietnam to Seattle, with a light that rests where today is
const way = $('.way'); if (way) import('./way.js?v=185').then(({ Way }) => new Way(way, calm()));
// always the newest resume: a browser may keep an old copy of a file for some minutes, but not under a new address
for (const el of $$('a[href^="files/An-Pham-Resume.pdf"]')) el.href = 'files/An-Pham-Resume.pdf?' + Math.floor(Date.now() / 6e4);

// the browser may keep a page for the way back. It keeps the words, but everything big is given back at once, and made again if someone returns
addEventListener('pagehide', e => { if (home) try { sessionStorage.y = Math.round(scrollY); } catch { /* private window */ } if (!e.persisted) return; if (page) { shut?.(); shut = null; m?.forget(); } else flight?.leave(); });
addEventListener('pageshow', e => { if (!e.persisted) return; if (page) { if (m && !shut) begin(); } else if (flight) soon(() => flight.back()); bar(); mark(); });
setTimeout(() => { history.scrollRestoration = 'auto'; }, 600); // see the first line of index.html
window.site = { left, get flight() { return flight; } };
