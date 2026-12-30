// plant.js: the hands-on part of the plant monitor. A bottle you can empty, the monitor's screen, light and buzzer, and the program behind them.
import { Plant, schedule, CORE, LOW } from './plant-core.js?v=188';

const $ = (s, r) => r.querySelector(s), $$ = (s, r) => [...r.querySelectorAll(s)], now = () => performance.now(), clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const WATER = '#1f6fb5', AIR = '#0b7a5c', PRESS = '#9a3d06', SEND = '#6f3fae';

export function plant(demo, bye, calm) {
  demo.innerHTML = `<div class="wrap gamebar"><button type="button" class="main" data-a="dry">Empty it</button><button type="button" data-a="fill">Fill it up</button><div class="speeds" role="group" aria-label="Water scale"><button type="button" data-s="1">First scale</button><button type="button" data-s="0">My scale</button></div><button type="button" data-a="sound" aria-pressed="false">Sound</button><p data-say aria-live="polite"></p></div>
    <div class="wrap gamegrid fern"><div class="side">
      <div class="board unit"><canvas class="lcd" role="img" aria-label="The screen"></canvas><div class="parts"><span class="lamp"><i></i><small>LED</small></span><span class="beep"><svg viewBox="0 0 44 30" aria-hidden="true"><circle cx="11" cy="15" r="10"/><circle class="hole" cx="11" cy="15" r="2.500"/><path d="M26 8q5 7 0 14M32 4q8 11 0 22"/></svg><small>Buzzer</small></span><button type="button" data-a="page">Page</button></div></div>
      <div class="scene"><div class="world"></div><div class="knobs"><label>Water in the bottle <b data-n="level"></b><input type="range" data-i="level" min="0" max="100"></label><label>Air temperature <b data-n="temp"></b><input type="range" data-i="temp" min="10" max="38" step=".1"></label><label>Air humidity <b data-n="rh"></b><input type="range" data-i="rh" min="15" max="90"></label></div></div>
      </div><div class="side"><div class="map"><div class="rtl live" tabindex="0" aria-label="The program while it runs, scroll sideways to see all of it"></div><p class="key two"><span>Built or fixed by me</span><span class="c">Designed by my partner</span></p></div>
      <div class="wave"><h2>Your last press of the Page button, task by task</h2><p data-press></p><div class="plot"></div></div></div>
    </div>`;
  const p = new Plant(), say = $('[data-say]', demo), lamp = $('.lamp', demo), beep = $('.beep', demo), told = $('[data-press]', demo), plot = $('.plot', demo), lcd = new Lcd($('.lcd', demo)), map = program($('.rtl', demo)), pot = world($('.world', demo)), inputs = $$('[data-i]', demo), out = Object.fromEntries($$('[data-n]', demo).map(e => [e.dataset.n, e]));
  let mine = false, last = 0, raf = 0, seen = true, cap = null, trace = null, thin = false, sound = null, target = null, phase = 0, msg = '';

  p.told = (task, why) => {
    if (task === 'climate') map.flash(AIR, 'am', 'ct', 'rq2', 'q'); else if (task === 'button' && why) map.flash(PRESS, 'bt', 'bk', 'q', 'sq', 'lt'); else if (task === 'lcd' && why) map.flash(PRESS, 'lt', 'sq'); else if (task === 'tele') map.flash(SEND, 'sh', 'ph'); else if (task === 'model') map.flash(SEND, 'mo', 'mt');
  };
  const press = () => { p.press(); clearTimeout(press.t); press.up = now() + 120; if (!cap) cap = { t: p.t }; }, lift = () => { clearTimeout(press.t); press.t = setTimeout(() => p.release(), Math.max(0, press.up - now())); };
  function tell() {
    const t0 = trace.t, ok = trace.log.find(e => e.why === 'press' && e.task === 'button' && e.t > t0), draw = trace.log.find(e => e.why === 'page' && e.task === 'lcd' && ok && e.t > ok.t); thin = plot.clientWidth < 560; plot.innerHTML = tasks(trace, thin);
    told.innerHTML = `The pin chatters for 4 ms when the contacts touch. The program looks at it every 31 ms, at the dots. To debounce it, the press only counts after three equal samples in a row, <b>${Math.round(ok.t - t0)}&nbsp;ms</b> after your finger.${draw ? ` The new page is on the screen after <b>${Math.round(draw.t + 8 - t0)}&nbsp;ms</b>.` : ''}`;
  }
  function frame() {
    raf = 0; if (!seen || document.hidden) return; const t = now(); if (t - last < (mine ? 12 : 30)) { raf = requestAnimationFrame(frame); return; } const d = Math.min(100, t - last); last = t; // about 70 pictures a second while you use it, 30 while it runs by itself
    if (!mine && !calm()) { phase += d; const s = phase % 26000; p.level = s < 13000 ? .74 - .62 * s / 13000 : s < 19500 ? .12 : s < 21000 ? .12 + .62 * (s - 19500) / 1500 : .74; if (Math.floor((phase - d) / 6500) !== Math.floor(phase / 6500)) { press(); lift(); } }
    else if (target !== null) { p.level += Math.sign(target - p.level) * Math.min(Math.abs(target - p.level), d * (target ? .0011 : .00016)); if (p.level === target) target = null; }
    p.run(d); if (cap && p.t > cap.t + 335) { trace = { t: cap.t, log: p.log.slice(), pin: Object.assign(Object.create(Object.getPrototypeOf(p)), { edge: cap.t, held: true }), up: p.edge > cap.t ? p.edge : 1e9 }; cap = null; tell(); }
    paint(); if (sound) sound.gain.gain.setTargetAtTime(p.buzz ? .035 : 0, sound.ctx.currentTime, .002); raf = requestAnimationFrame(frame);
  }
  function paint() {
    lcd.draw(p.lines); lamp.classList.toggle('on', p.low); beep.classList.toggle('on', p.buzz); pot.set(p.level); map.draw(p);
    for (const i of inputs) { const k = i.dataset.i, v = k === 'level' ? Math.round(p.level * 100) : p[k]; if (document.activeElement !== i || !mine) i.value = v; const s = k === 'temp' ? p.temp.toFixed(1) + ' °C' : Math.round(v) + '%'; if (out[k].textContent !== s) out[k].textContent = s; }
    for (const b of $$('[data-s]', demo)) { const on = !!+b.dataset.s === p.first; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); }
    const m = p.first && p.level > .6 ? `The bottle is ${Math.round(p.level * 100)}% full, but the first scale says ${Math.round(p.percent)}%, so the alarm goes off.` : p.low ? `Below ${LOW}%, so the light and the buzzer are on.` : mine ? '' : 'It is running by itself. Drag the water to take over.'; if (m !== msg) say.textContent = msg = m;
  }
  const wake = () => { last = now(); if (!raf && seen && !document.hidden) raf = requestAnimationFrame(frame); }, take = () => { mine = true; target = null; };
  demo.onclick = e => {
    const b = e.target.closest('button'); if (!b) return; const { a, s } = b.dataset; if (a === 'sound') { mute(!sound); return; } if (a === 'page') { if (!e.detail) { press(); lift(); } return; } take();
    if (a === 'dry') target = .04; else if (a === 'fill') target = 1; else if (s) { p.first = s === '1'; if (p.first) target = 1; } wake();
  };
  const btn = $('[data-a=page]', demo); btn.addEventListener('pointerdown', e => { if (e.button) return; try { btn.setPointerCapture(e.pointerId); } catch { /* a tap that already ended */ } btn.classList.add('in'); press(); wake(); }); for (const k of ['pointerup', 'pointercancel']) btn.addEventListener(k, () => { btn.classList.remove('in'); lift(); });
  for (const i of inputs) i.oninput = () => { take(); if (i.dataset.i === 'level') p.level = i.value / 100; else p[i.dataset.i] = +i.value; wake(); };
  pot.drag(v => { take(); p.level = v; wake(); });
  function mute(on) { if (on) { const ctx = new (window.AudioContext || window.webkitAudioContext)(), o = ctx.createOscillator(), gain = ctx.createGain(); o.type = 'square'; o.frequency.value = 2000; gain.gain.value = 0; o.connect(gain).connect(ctx.destination); o.start(); sound = { ctx, gain }; } else if (sound) { sound.ctx.close(); sound = null; } const b = $('[data-a=sound]', demo); b?.classList.toggle('on', !!sound); b?.setAttribute('aria-pressed', !!sound); }
  const vis = () => { if (document.hidden && sound) sound.gain.gain.value = 0; wake(); }; document.addEventListener('visibilitychange', vis);
  const io = new IntersectionObserver(q => { const x = q.at(-1); seen = x.isIntersecting; if (!seen && sound) sound.gain.gain.value = 0; wake(); }, { rootMargin: '80px' }); io.observe(demo); const ro = new ResizeObserver(() => { lcd.size(); lcd.draw(p.lines); if (trace && thin !== plot.clientWidth < 560) tell(); }); ro.observe(demo);
  bye(() => { document.removeEventListener('visibilitychange', vis); io.disconnect(); ro.disconnect(); cancelAnimationFrame(raf); raf = 0; seen = false; mute(false); });
  // start with one press already on show
  p.run(2600); p.press(); cap = { t: p.t }; p.run(120); p.release(); p.run(220); trace = { t: cap.t, log: p.log.slice(), pin: Object.assign(Object.create(Object.getPrototypeOf(p)), { edge: cap.t, held: true }), up: p.edge }; cap = null; p.page = 0; p.run(300);
  lcd.size(); tell(); paint(); demo.closest('.page').sides?.(); wake();
}

// ---------------------------------------------------------------- the screen: two lines of 16 letters, 5 by 7 dots each
const GLYPH = Object.fromEntries('0:0E11131519110E 1:040C040404040E 2:0E11010204081F 3:1F02040201110E 4:02060A121F0202 5:1F101E0101110E 6:0608101E11110E 7:1F010204080808 8:0E11110E11110E 9:0E11110F01020C %:18190204081303 .:00000000000C0C A:0E1111111F1111 C:0E11101010110E F:1F10101E101010 H:1111111F111111 K:11121418141211 L:1010101010101F O:0E11111111110E R:1E11111E141211 T:1F040404040404 W:1111111515150A a:00000E010F110F c:00000E1010110E d:01010D1311110F e:00000E111F100E g:000F11110F010E i:04000C0404040E k:10101214181412 l:0C04040404040E m:00001A15151111 n:00001619111111 o:00000E1111110E p:00001E111E1010 r:00001619101010 s:00000E100E011E t:08081C08080906 v:00001111110A04 w:0000111115150A'.split(' ').map(x => [x[0], x.slice(2).match(/../g).map(h => parseInt(h, 16))]));
class Lcd {
  constructor(cv) { this.cv = cv; this.c = cv.getContext('2d'); }
  size() { const w = Math.round((this.cv.clientWidth || 396) * Math.min(3, devicePixelRatio || 1)); if (w !== this.cv.width) { this.cv.width = w; this.cv.height = Math.round(w * .4); this.was = null; } }
  draw(lines) {
    const key = lines.join('|') + this.cv.width; if (key === this.was) return; this.was = key; const { c, cv } = this, W = cv.width, H = cv.height, box = (x, y, w, h, k, f) => { c.fillStyle = f; c.beginPath(); c.roundRect(x, y, w, h, k); c.fill(); }, dot = (x, y, k, f) => { c.fillStyle = f; c.beginPath(); c.arc(x, y, k, 0, 7); c.fill(); };
    c.clearRect(0, 0, W, H); box(0, 0, W, H, W * .012, '#1c6b47'); for (const x of [.027, .973]) for (const y of [.075, .925]) { dot(W * x, H * y, W * .0165, '#d8c07a'); dot(W * x, H * y, W * .0095, '#141414'); } for (let i = 0; i < 16; i++) dot(W * (.1 + i * .0245), H * .055, W * .0052, '#d9d9d2');
    box(W * .052, H * .125, W * .896, H * .75, W * .008, '#0e0f14'); const x1 = W * .088, y1 = H * .23, w1 = W * .824, h1 = H * .54, g = c.createRadialGradient(W * .5, H * .5, H * .1, W * .5, H * .5, W * .5); g.addColorStop(0, '#22b7f2'); g.addColorStop(.7, '#1b9fe6'); g.addColorStop(1, '#1a6fdc'); box(x1, y1, w1, h1, W * .006, g);
    const u = w1 * .93 / 95, x0 = x1 + w1 * .035, y0 = y1 + h1 * .13; for (let r = 0; r < 2; r++) for (let i = 0; i < 16; i++) { const g = GLYPH[(lines[r] || '')[i]]; for (let y = 0; y < 8; y++) for (let x = 0; x < 5; x++) { c.fillStyle = g && y < 7 && g[y] >> 4 - x & 1 ? '#f6fdff' : '#0a5fc01f'; c.fillRect(x0 + (i * 6 + x) * u, y0 + (r * 9.4 + y) * u * 1.12, u * .92, u * 1.03); } }
    cv.setAttribute('aria-label', `The screen says ${lines.filter(Boolean).join(', ')}`);
  }
}

// ---------------------------------------------------------------- the bottle, the fern and the two sensors
function world(box) {
  // a frond: a curved stem with pairs of leaflets that get smaller toward the tip
  const frond = (x, y, a, len, bend) => { let s = '', l = ''; const N = 17; let px = x, py = y, th = a; for (let i = 0; i <= N; i++) { const k = i / N, d = len / N; th += bend / N; px += Math.cos(th) * d; py += Math.sin(th) * d; s += (i ? 'L' : `M${x} ${y}L`) + px.toFixed(1) + ' ' + py.toFixed(1); if (i > 1) for (const q of [-1, 1]) { const b = th + q * 1.05, z = len * .23 * Math.sin(Math.PI * (.16 + .84 * k) ** .8) + 2, ex = px + Math.cos(b) * z, ey = py + Math.sin(b) * z, n = z * .17, cx = px + Math.cos(b) * z * .5, cy = py + Math.sin(b) * z * .5; l += `M${px.toFixed(1)} ${py.toFixed(1)}Q${(cx - Math.sin(b) * n).toFixed(1)} ${(cy + Math.cos(b) * n).toFixed(1)} ${ex.toFixed(1)} ${ey.toFixed(1)}Q${(cx + Math.sin(b) * n).toFixed(1)} ${(cy - Math.cos(b) * n).toFixed(1)} ${px.toFixed(1)} ${py.toFixed(1)}`; } } return [s, l]; };
  const F = [[-2.75, 104, -.95, '#4f8f45'], [-.4, 104, .95, '#4f8f45'], [-2.35, 126, -.75, '#5a9d4e'], [-.8, 126, .75, '#5a9d4e'], [-2.05, 134, -.5, '#67ab57'], [-1.1, 134, .5, '#67ab57'], [-1.72, 138, -.2, '#76b963'], [-1.42, 138, .25, '#76b963']].map(([a, l, b, c]) => { const [s, f] = frond(284, 190, a, l, b); return `<path d="${s}" fill="none" stroke="#3d6d35" stroke-width="1.6"/><path d="${f}" fill="${c}"/>`; }).join('');
  const T = 74, B = 252; box.innerHTML = `<svg viewBox="0 0 430 276" role="img" aria-label="A bottle of water with a water sensor in it, feeding a fern in a pot. A climate sensor hangs beside the plant.">
    <path d="M0 264H430" stroke="#c9c9c6" stroke-width="2"/><path d="M118 236C176 262 196 214 262 206" fill="none" stroke="#b9c4c9" stroke-width="5" stroke-linecap="round"/>
    <g class="fern">${F}</g><path d="M236 192H332L322 262H246Z" fill="#c0623a"/><path d="M230 184H338V200H230Z" rx="2" fill="#cf7047"/><path d="M240 186H328" stroke="#5a3a28" stroke-width="5"/>
    <g class="bottle"><clipPath id="glass"><path d="M66 24H112V46Q138 58 138 86V244Q138 262 120 262H58Q40 262 40 244V86Q40 58 66 46Z"/></clipPath><path d="M66 24H112V46Q138 58 138 86V244Q138 262 120 262H58Q40 262 40 244V86Q40 58 66 46Z" fill="#ffffffb0"/><g clip-path="url(#glass)"><rect class="water" x="36" width="106" height="260" fill="#8ec5e8"/><rect class="top" x="36" width="106" height="3" fill="#5ba3d0"/></g>
    <g class="probe"><path d="M82 0V12" stroke="#9b9b98" stroke-width="2.800"/><path d="M89 0V12" stroke="#d8333a" stroke-width="2.800"/><path d="M96 0V12" stroke="#1d1d1d" stroke-width="2.800"/><path d="M78 8H100V30H78Z" fill="#17171a"/><path d="M85.500 9V29M92.500 9V29" stroke="#3a3a3e" stroke-width="1"/><path d="M69 28H105V44L108 50V246H70V50L73 44V38H69Z" fill="#cf2f22"/><circle cx="74" cy="33" r="2.600" fill="#2b0d0a"/><path d="M80 38H92" stroke="#2b0d0a" stroke-width="3"/><circle cx="98" cy="39" r="3" fill="#ff9d8d"/><path d="${[75, 79.6, 84.2, 88.8, 93.4, 98, 102.6].map(x => `M${x} ${T}V${B - 10}`).join('')}" stroke="#7a3a24" stroke-width="2.200" fill="none"/></g>
    <path d="M66 24H112V46Q138 58 138 86V244Q138 262 120 262H58Q40 262 40 244V86Q40 58 66 46Z" fill="none" stroke="#8fa0a8" stroke-width="2.400"/><path d="M50 92V236" stroke="#ffffff" stroke-width="4" stroke-linecap="round" opacity=".75"/><rect class="grab" x="34" y="20" width="110" height="246" fill="transparent"/></g>
    <g class="air"><path d="M389 0V96" stroke="#d23c2a" stroke-width="2"/><path d="M394 0V96" stroke="#0b7a5c" stroke-width="2"/><path d="M399 0V96" stroke="#222222" stroke-width="2"/><path d="M404 0V96" stroke="#b58a00" stroke-width="2"/><rect x="379" y="94" width="36" height="46" rx="3" fill="#1f2022" stroke="#4a4a4c" stroke-width="1.600"/>${[104, 112, 120, 128].map(y => `<path d="M386 ${y}H394M400 ${y}H408" stroke="#6a6a6d" stroke-width="3.200"/>`).join('')}</g>
  </svg>`;
  const w = $('.water', box), top = $('.top', box), grab = $('.grab', box), svg = $('svg', box), Y = v => B - v * (B - T);
  return {
    set(v) { const y = Y(v).toFixed(1); if (y === this.y) return; this.y = y; w.setAttribute('y', y); top.setAttribute('y', y); },
    drag(f) { const at = e => { const r = svg.getBoundingClientRect(); f(clamp((B - (e.clientY - r.top) / r.height * 276) / (B - T), 0, 1)); }; grab.addEventListener('pointerdown', e => { e.preventDefault(); grab.setPointerCapture(e.pointerId); at(e); }); grab.addEventListener('pointermove', e => { if (grab.hasPointerCapture(e.pointerId)) at(e); }); },
  };
}

// ---------------------------------------------------------------- the last press, on both cores
const ROWS = [['Page button', 'pin'], ['waterTask', 'water'], ['buttonTask', 'button'], ['climateTask', 'climate'], ['statusTask', 'status'], ['displayTask', 'lcd'], ['bleTask', 'tele'], ['modelTask', 'model']];
function tasks({ t, log, pin, up }, thin) {
  const A = -20, Z = 330, X0 = thin ? 0 : 168, W = thin ? 360 : 830, X = v => X0 + (v - A) / (Z - A) * W, base = r => (thin ? 36 : 32) + r * (thin ? 41 : 33) + (r > 0 ? 8 : 0) + (r > 3 ? 10 : 0), H = thin ? 15 : 17, out = [], end = base(7) + 20;
  for (let v = 0; v <= 300; v += thin ? 100 : 50) out.push(`<path class="tick" d="M${X(v)} 10V${end}"/><text class="ns" x="${X(v)}" y="${end + 20}" text-anchor="middle">${v}${v === 0 ? ' ms' : ''}</text>`);
  ROWS.forEach(([n], r) => { out.push(thin ? `<text class="sig" x="2" y="${base(r) - 13}">${n}</text>` : `<text class="sig" x="${X0 - 14}" y="${base(r) + 5}" text-anchor="end">${n}</text>`); if (r) out.push(`<path class="tick" d="M${X0} ${base(r) + H / 2 + 1}H${X0 + W}"/>`); }); if (!thin) for (const [r, s] of [[2, 'core 0'], [5.5, 'core 1']]) out.push(`<text class="ns" transform="translate(14 ${base(2) + (r - 2) * 33 + (r > 3 ? 14 : 5)}) rotate(-90)" text-anchor="middle">${s}</text>`);
  let d = '', was = null; for (let v = A; v <= Z; v += .25) { const hi = t + v < up ? pin.pin(t + v) : v > up - t + 4.500 ? true : Math.floor((v - up + t) * 1.7) % 2 > 0; const y = base(0) + (hi ? -H / 2 : H / 2); if (hi !== was) { d += was === null ? `M${X0} ${y}` : `H${X(v).toFixed(1)}V${y}`; was = hi; } } out.push(`<path class="wv" d="${d}H${X0 + W}"/>`);
  for (const e of log) if (e.task === 'button' && e.t > t + A && e.t < t + Z) out.push(`<circle class="look${e.high ? '' : ' lo'}" cx="${X(e.t - t).toFixed(1)}" cy="${base(0) + (e.high ? -H / 2 : H / 2)}" r="3.600"/>`);
  for (const [k, a, b, why] of schedule(log, t + A, t + Z)) { const r = ROWS.findIndex(q => q[1] === k), x = Math.max(X0, X(a - t)), w = Math.max(thin ? 2 : 3, X(Math.min(Z, b - t)) - x), hot = (why === 'press' || why === 'page') && a > t; out.push(`<rect class="run c${CORE[k]}${hot ? ' hot' : ''}" x="${x.toFixed(1)}" y="${base(r) - H / 2}" width="${w.toFixed(1)}" height="${H}"/>`); }
  return `<svg${thin ? ' class="thin"' : ''} viewBox="0 0 ${X0 + W + (thin ? 2 : 8)} ${end + 28}" role="img" aria-label="Timeline of the seven tasks on two cores after the Page button is pressed. Water is read every 20 milliseconds. The button is looked at every 31 milliseconds, and after three equal looks the status task changes the page and the display task draws it.">${out.join('')}</svg>`;
}

// ---------------------------------------------------------------- the program: from the sensors, through two cores, to what you see and hear
function program(box) {
  const wires = [], under = [], over = [];
  const W = (id, pts, o = {}) => { const d = 'M' + pts.map(q => q.join(' ')).join('L'), [a, b] = pts.slice(-2), x = Math.sign(b[0] - a[0]), y = Math.sign(b[1] - a[1]), [px, py] = b; wires.push(`<g class="w${o.ctl ? ' ctl' : ''}" data-w="${id}"><path d="${d}"/><path class="h" d="M${px} ${py}L${px - 9 * x + 4.6 * y} ${py - 9 * y + 4.6 * x}L${px - 9 * x - 4.6 * y} ${py - 9 * y - 4.6 * x}Z"/></g>`); };
  const text = (x, y, t, c = '', a = 'start', id = '') => over.push(`<text class="${c}" x="${x}" y="${y}" text-anchor="${a}"${id ? ` data-v="${id}"` : ''}>${t}</text>`);
  const block = (id, x, y, w, h, t, s, c = '') => { under.push(`<rect class="b ${c}" data-b="${id}" x="${x}" y="${y}" width="${w}" height="${h}" rx="3"/>`); text(x + w / 2, y + 27, t, 't', 'middle'); if (s) text(x + w / 2, y + 48, s, 's', 'middle'); };
  const core = (x, w, t) => { under.push(`<rect class="core" x="${x}" y="8" width="${w}" height="560" rx="5"/>`); text(x + 18, 36, t, 'gt'); };
  core(236, 284, 'Core 0 reads'); core(672, 536, 'Core 1 decides and shows');
  block('ws', 8, 66, 176, 66, 'Water sensor', 'GPIO 4', 'own'); block('bt', 8, 258, 176, 66, 'Page button', 'GPIO 15', 'own'); block('am', 8, 440, 176, 66, 'AM2320 sensor', 'GPIO 16 and 9', 'own');
  block('wt', 264, 56, 228, 88, 'waterTask', '50 times a second'); block('bk', 264, 248, 228, 88, 'buttonTask', '32 times a second'); block('ct', 264, 430, 228, 88, 'climateTask', 'every 2.2 seconds', 'own');
  text(378, 131, '', 'num', 'middle', 'adc'); text(378, 323, '', 'num', 'middle', 'stable'); text(378, 505, '', 'num', 'middle', 'air');
  W('ws', [[184, 99], [264, 99]]); W('bt', [[184, 291], [264, 291]]); W('am', [[184, 473], [264, 473]]);
  // the queue between the cores: 32 places
  text(596, 204, 'readingQueue', 'sig', 'middle'); for (let i = 0; i < 32; i++) under.push(`<rect class="slot" data-q="${i}" x="${562 + (i % 4) * 17.5}" y="${218 + Math.floor(i / 4) * 17.5}" width="14" height="14" rx="1.500"/>`); text(596, 380, '32 places', 's', 'middle');
  W('wt', [[492, 99], [540, 99], [540, 246], [558, 246]]); W('bk', [[492, 291], [558, 291]]); W('ct', [[492, 473], [540, 473], [540, 336], [558, 336]]); W('q', [[634, 291], [652, 291], [652, 128], [700, 128]]);
  // the status task, step by step
  under.push('<rect class="b" data-b="st" x="700" y="56" width="480" height="176" rx="3"/>'); text(940, 83, 'statusTask', 't', 'middle');
  under.push('<rect class="step" x="716" y="98" width="136" height="118" rx="3"/><rect class="step own" data-b="scale" x="872" y="98" width="136" height="118" rx="3"/><rect class="step" x="1028" y="98" width="136" height="118" rx="3"/>'); text(784, 122, 'Smooth it', 's2', 'middle'); text(784, 142, '20% new, 80% old', 's', 'middle'); text(940, 122, 'Scale it', 's2', 'middle'); text(940, 142, '', 's', 'middle', 'rule'); text(1096, 122, 'Too low?', 's2', 'middle'); text(1096, 142, 'below 25%', 's', 'middle');
  text(784, 192, '', 'num huge', 'middle', 'smooth'); text(940, 192, '', 'num huge', 'middle', 'percent'); text(1096, 192, '', 'num huge', 'middle', 'low'); under.push('<path class="link" d="M852 157H872M1008 157H1028"/>');
  block('mt', 700, 300, 212, 74, 'modelTask', 'health score, every 5 s'); block('lt', 968, 300, 212, 74, 'displayTask', 'every 250 ms'); block('tt', 700, 454, 480, 74, 'bleTask and web server', '20 bytes a second');
  W('mo', [[806, 232], [806, 300]], { ctl: 1 }); W('sq', [[1074, 232], [1074, 300]]); W('sh', [[940, 232], [940, 454]], { ctl: 1 }); W('mt', [[806, 374], [806, 454]], { ctl: 1 }); text(1082, 271, 'statusQueue', 'sig'); text(798, 271, 'latest status', 'net', 'end');
  // what you see and hear
  block('led', 1264, 56, 176, 60, 'LED', 'GPIO 37', 'own'); block('bz', 1264, 148, 176, 60, 'Buzzer', 'GPIO 21', 'own'); block('ld', 1264, 304, 176, 66, 'LCD', 'GPIO 6 and 7', 'own'); block('ph', 1264, 454, 176, 74, 'Phone', 'Bluetooth or Wi-Fi');
  W('led', [[1180, 86], [1264, 86]]); W('bz', [[1180, 178], [1264, 178]]); W('lt', [[1180, 337], [1264, 337]]); W('ph', [[1180, 491], [1264, 491]]);
  box.innerHTML = `<svg viewBox="0 0 1448 576" role="img" aria-label="The program. Three tasks on core 0 read the water sensor, the button and the climate sensor and put the readings in a queue. The status task on core 1 smooths and scales the water reading, and switches the LED and buzzer. Other tasks draw the screen, work out a health score and send readings to a phone."><g class="ws">${under.filter(u => u.includes('class="core"')).join('')}${wires.join('')}</g>${under.filter(u => !u.includes('class="core"')).join('')}${over.join('')}</svg>`;
  const by = {}, v = {}, bs = {}, lit = new Map(), slots = $$('.slot', box); $$('[data-w]', box).forEach(e => { (by[e.dataset.w] ??= []).push(e); }); $$('[data-v]', box).forEach(e => { v[e.dataset.v] = e; }); $$('[data-b]', box).forEach(e => { bs[e.dataset.b] = e; });
  const set = (e, c) => { e.classList.toggle(e.matches('.w') ? 'on' : 'lit', !!c); if (c) e.style.setProperty('--c', c); }, put = (k, s) => { if (v[k].textContent !== s) v[k].textContent = s; }, hold = (id, c) => { for (const e of by[id] || []) if (!lit.has(e)) set(e, c); };
  let at = 0;
  return {
    flash(c, ...ids) { const t = now() + 420; for (const id of ids) for (const e of [...(by[id] || []), bs[id]].filter(Boolean)) { lit.set(e, t); set(e, c); } slots[at].classList.add('on'); slots[at].style.setProperty('--c', c); const s = slots[at]; setTimeout(() => s.classList.remove('on'), 420); at = (at + 1) % 32; },
    draw(p) {
      const t = now(); for (const [e, end] of lit) if (t > end) { lit.delete(e); set(e, ''); } for (const id of ['ws', 'wt', 'q']) hold(id, WATER); hold('led', p.low ? '#d23c2a' : ''); hold('bz', p.buzz ? '#d23c2a' : '');
      put('adc', `${p.adc} of 4,095`); put('smooth', String(Math.round(p.smooth))); put('percent', Math.round(p.percent) + '%'); put('rule', p.first ? '4,095 is full' : '25 empty, 920 full'); put('low', p.low ? 'yes' : 'no'); v.low.classList.toggle('bad', p.low); put('stable', p.stable ? 'up' : 'pressed'); put('air', p.air ? `${p.air.t.toFixed(1)} °C, ${Math.round(p.air.rh)}%` : 'waiting');
    },
  };
}
