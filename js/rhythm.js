// rhythm.js: the hands-on part of the rhythm game. Draws the LED board, reads the keys, and shows the circuit while it plays.
import { Rhythm, CLOCK, MOVE, LEVELS, IDLE, PLAY, WIN, LOSE } from './rhythm-core.js?v=190';

const $ = (s, r) => r.querySelector(s), $$ = (s, r) => [...r.querySelectorAll(s)], STATE = ['IDLE', 'PLAY', 'WIN', 'LOSE'], b4 = v => v.toString(2).padStart(4, '0'), sign = v => (v > 0 ? '+' : v < 0 ? '−' : '') + Math.abs(v);
const KEYS = { KeyD: 3, KeyF: 2, KeyJ: 1, KeyK: 0, ArrowLeft: 3, ArrowDown: 2, ArrowUp: 1, ArrowRight: 0 }, LETTER = ['K', 'J', 'F', 'D'], SLOW = 300, ROW = 2 ** 14; // clk_div[13] moves the LED driver to its next row
const TIME = '#1f6fb5', DATA = '#0b7a5c', PRESS = '#9a3d06', RULE = '#6f3fae';

export function rhythm(demo, bye, calm) {
  demo.innerHTML = `<div class="wrap gamebar"><button type="button" class="main" data-a="play">Play</button><div class="speeds" role="group" aria-label="Speed">${LEVELS.map((l, i) => `<button type="button" data-l="${i}" aria-pressed="false">${l}</button>`).join('')}</div><button type="button" data-a="slow" aria-pressed="false">Slow motion</button><p data-say aria-live="polite"></p></div>
    <div class="wrap gamegrid"><div class="side">
      <div class="board"><div class="read"><svg viewBox="0 0 74 54" class="hex" role="img" aria-label="Score"></svg><b class="delta" aria-hidden="true"></b><code class="st"></code></div>
        <div class="face"><canvas role="img" aria-label="The LED board, 16 by 16. Green arrows fall down four lanes toward a red line near the bottom."></canvas><i class="aim" aria-hidden="true"></i></div>
        <div class="pads">${[3, 2, 1, 0].map(i => `<button type="button" data-k="${i}" aria-label="${LETTER[i]} KEY[${i}], lane ${4 - i}"><b>${LETTER[i]}</b> <small>KEY[${i}]</small></button>`).join('')}</div></div>
      <div class="words"><h2>Press a key when its arrow reaches the red line</h2><p>On the line is <b>+2</b>. One row early or late is <b>+1</b>. A wrong press, or an arrow that gets away, is <b>−2</b>. You start with 10 points, win at 50 and lose at 0.</p><p class="slowly" hidden>Time now runs 300 times slower. The lights turn out to be on <b>one row at a time</b>. At full speed the whole board is drawn 191 times a second, too fast to see.</p></div>
      </div><div class="side"><div class="rtl live" tabindex="0" aria-label="The live circuit, scroll sideways to see all of it"></div>
      <div class="wave"><h2>Your last press, clock by clock</h2><p data-press></p><div class="plot"></div></div></div>
    </div>`;
  const cv = $('canvas', demo), pads = $$('[data-k]', demo), say = $('[data-say]', demo), hex = $('.hex', demo), delta = $('.delta', demo), st = $('.st', demo), play = $('[data-a=play]', demo), slowly = $('[data-a=slow]', demo), told = $('[data-press]', demo), wave = $('.wave .plot', demo);
  const g = new Rhythm(), leds = new Leds(cv), sch = circuit($('.rtl', demo)); let mine = false, slow = false, last = 0, began = 0, over = 0, shown = '', trace = null, down = new Set(), seen = true, near = true, raf = 0, thin = false; g.level = 1; const eyes = new Map([[demo, true]]);

  // ---- what the circuit just did, for the diagram and the big number
  let was = { rows: g.rows.join(), lfsr: g.lfsr, state: g.state, score: g.score };
  const seers = []; const each = c => { for (const f of seers) f(c);
    const rows = c.rows.join(), j = c.judge; if (c.press) sch.flash(PRESS, 'key', 'syn', 'prs', 'dl'); if (c.missed) sch.flash(PRESS, 'mis', 'dl'); if (j.clear) sch.flash(PRESS, 'clr');
    if (rows !== was.rows) { sch.flash(DATA, 'rr1', 'rr2', 'red', 'grn', 'out'); if (c.n % MOVE[c.level] === 1) sch.flash(TIME, 't8', 'mv'); } if (c.lfsr !== was.lfsr) sch.flash(TIME, 't8', 'sp', 'sp2', 'lane');
    if (c.score !== was.score) { sch.flash(PRESS, 'scr', 'hx'); const d = c.score - was.score; delta.textContent = sign(d); delta.className = 'delta ' + (d > 0 ? 'up' : 'dn'); void delta.offsetWidth; delta.classList.add('go'); }
    if (c.state !== was.state) { sch.flash(RULE, 'en', 'en2', 'en3', 'st'); if (c.state >= WIN) { sch.flash(RULE, 'wl'); ended(); } }
    sch.note(c, j); was = { rows, lfsr: c.lfsr, state: c.state, score: c.score };
  };
  const now = () => performance.now(), catchUp = t => { const s = Math.min(.1, Math.max(0, (t - last) / 1000)); last = t; g.run(Math.round(s * CLOCK / (slow ? SLOW : 1)), each); };
  // a key goes down: follow it for seven clock cycles, which is all it takes
  function press(i) {
    if (down.has(i)) return; down.add(i); pads.find(b => +b.dataset.k === i).classList.add('in'); const snap = () => ({ key: g.key >> i & 1, sync: g.ff2 >> i & 1, press: g.press >> i & 1, ...g.judge, score: g.score }), t = [snap()];
    g.key &= ~(1 << i); t[0].key = 1; for (let c = 0; c < 7; c++) { g.clock(); each(g); t.push(snap()); } if (g.state === PLAY || t[3].delta) { trace = { lane: i, t }; tell(); }
  }
  function lift(i) { if (!down.delete(i)) return; pads.find(b => +b.dataset.k === i).classList.remove('in'); g.key |= 1 << i; }
  function tell() { const { lane, t } = trace, d = t[3].delta; wave.innerHTML = waves(trace, thin = wave.clientWidth < 560); told.innerHTML = `${d === 2 ? 'Right on the line' : d === 1 ? 'One row off the line' : 'No arrow there'}, so <b>${sign(d)}</b>. KEY[${lane}] passes two flip-flops and becomes a pulse one clock cycle long. The score changes at the fourth clock edge, <b>within 80&nbsp;ns</b> of the press.`; }
  function ended() { over = now(); if (mine) { const s = ((over - began) / 1000).toFixed(1); say.textContent = g.state === WIN ? `You won: 50 points in ${s} seconds.` : 'The score fell to 0, so the game is over.'; paint(); } }

  // ---- the board plays itself until somebody takes over
  const bot = { next: [0, 0, 0, 0], up: [0, 0, 0, 0] };
  function auto(t) {
    if (g.state >= WIN) { if (t - over > 1700) begin(false); return; } const row = MOVE[g.level] / CLOCK * 1000;
    for (let i = 0; i < 4; i++) { if (bot.up[i] && t > bot.up[i]) { bot.up[i] = 0; lift(i); } const r = g.rows[i]; if (r >> 14 & 1 && !bot.next[i]) bot.next[i] = t + row * (Math.random() < .86 ? .1 + Math.random() * .6 : 1.2); if (bot.next[i] && t > bot.next[i]) { bot.next[i] = 0; if (g.rows[i] >> 13) { press(i); bot.up[i] = t + 110; } } }
  }
  function begin(you) { mine = you; for (const i of [...down]) lift(i); bot.next.fill(0); bot.up.fill(0); g.reset(1 + Math.floor(Math.random() * 255)); g.start = 1; g.key = 15; began = last = now(); delta.className = 'delta'; delta.textContent = ''; was = { rows: g.rows.join(), lfsr: g.lfsr, state: g.state, score: g.score }; say.textContent = you ? '' : 'It is playing itself. Press Play to take over.'; paint(); }
  const paint = () => {
    play.textContent = !mine ? 'Play' : g.state >= WIN ? 'Play again' : 'Stop'; $$('[data-l]', demo).forEach((b, i) => { b.classList.toggle('on', i === g.level); b.setAttribute('aria-pressed', i === g.level); });
    slowly.classList.toggle('on', slow); slowly.setAttribute('aria-pressed', slow); $('.slowly', demo).hidden = !slow; const k = g.state + '/' + g.shown; if (k !== shown) { shown = k; hex.innerHTML = digits(g.shown); hex.setAttribute('aria-label', `Score ${g.shown}`); st.textContent = STATE[g.state]; st.dataset.s = g.state; }
  };
  let drew = 0; // when the last picture was made: about 70 a second while you play, 30 while it plays itself
  function frame(t) {
    raf = 0; if (!seen || document.hidden) return; t = now(); if (t - drew < (mine ? 12 : 30)) { raf = requestAnimationFrame(frame); return; } drew = t; if (!mine && !calm()) auto(t); catchUp(t); if (near) { paint(); leds.draw(g, slow ? Math.floor((g.n + ROW / 2) / ROW) % 16 : -1); sch.draw(g, t); } raf = requestAnimationFrame(frame);
  }
  const wake = () => { last = now(); if (!raf && seen && !document.hidden) raf = requestAnimationFrame(frame); };

  // ---- hands on
  demo.onclick = e => {
    const b = e.target.closest('button'); if (!b) return; const { a, l } = b.dataset;
    if (a === 'play') { if (mine && g.state < WIN) begin(false); else { slow = false; begin(true); const r = $('.board', demo).getBoundingClientRect(); if (r.bottom > innerHeight || r.top < 60) demo.parentNode.scrollIntoView({ behavior: calm() ? 'auto' : 'smooth' }); } } else if (a === 'slow') { catchUp(now()); slow = !slow; paint(); } else if (l !== undefined) { g.level = +l; begin(mine); }
    wake();
  };
  const take = i => { if (!mine) { begin(true); say.textContent = 'You are playing now.'; } catchUp(now()); press(i); wake(); };
  for (const b of pads) { const i = +b.dataset.k; b.addEventListener('pointerdown', e => { if (e.button) return; e.preventDefault(); take(i); try { b.setPointerCapture(e.pointerId); } catch { /* a tap that already ended */ } }); for (const k of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(k, () => { catchUp(now()); lift(i); }); b.addEventListener('contextmenu', e => e.preventDefault()); b.addEventListener('click', e => { if (!e.detail) { take(i); setTimeout(() => lift(i), 90); } }); }
  const on = (k, f) => { addEventListener(k, f); bye(() => removeEventListener(k, f)); };
  on('keydown', e => { const i = KEYS[e.code]; if (i === undefined || e.ctrlKey || e.metaKey || e.altKey || !seen || (e.code.startsWith('Arrow') && e.target.closest?.('.viewer')) || (e.code.startsWith('Arrow') && !(mine && g.state === PLAY))) return; e.preventDefault(); if (!e.repeat) take(i); });
  on('keyup', e => { const i = KEYS[e.code]; if (i !== undefined) { catchUp(now()); lift(i); } }); on('blur', () => { for (const i of [...down]) lift(i); });
  const vis = () => wake(); document.addEventListener('visibilitychange', vis); bye(() => document.removeEventListener('visibilitychange', vis));
  const io = new IntersectionObserver(list => { for (const x of list) eyes.set(x.target, x.isIntersecting); near = eyes.get(demo); seen = [...eyes.values()].some(Boolean); wake(); }, { rootMargin: '80px' }); io.observe(demo); const ro = new ResizeObserver(() => { leds.size(); leds.draw(g, -1); if (trace && thin !== wave.clientWidth < 560) tell(); }); ro.observe(cv); bye(() => { io.disconnect(); ro.disconnect(); cancelAnimationFrame(raf); raf = 0; seen = false; });

  // open in the middle of a game, with one press already on show
  begin(false); g.run(2 * CLOCK, each); for (let n = 0; n < 60 && !trace; n++) { g.run(MOVE[1], each); const i = g.rows.findIndex(r => r >> 14 & 1); if (i >= 0) { press(i); lift(i); } }
  if (calm()) say.textContent = 'Press Play to start.'; leds.size(); paint(); leds.draw(g, -1); sch.draw(g, now()); demo.closest('.page').sides?.(); wake();
  // for the window into the chip: the same game, another place to watch it from
  return { g, see: f => seers.push(f), get speed() { return CLOCK / 60 / (slow ? SLOW : 1); }, watch(el) { eyes.set(el, false); io.observe(el); }, board(cv) { const l = new Leds(cv); return { size: () => l.size(), draw: () => l.draw(g, -1) }; } };
}

// ---------------------------------------------------------------- the 16 by 16 board: four blocks of 8 by 8 two-color LEDs
class Leds {
  constructor(cv) { this.cv = cv; this.c = cv.getContext('2d'); this.r = new Float32Array(256); this.g = new Float32Array(256); this.t = 0; }
  size() {
    const w = Math.round((this.cv.clientWidth || 400) * Math.min(3, devicePixelRatio || 1)); if (w === this.cv.width && this.back) return; this.cv.width = this.cv.height = w; const p = this.p = w / 16.5, o = this.o = p * .25, d = p * .37;
    const make = (n, f) => { const k = document.createElement('canvas'); k.width = k.height = Math.ceil(n); f(k.getContext('2d'), n); return k; };
    this.back = make(w, x => {
      x.fillStyle = '#0d0d0c'; x.fillRect(0, 0, w, w); for (let a = 0; a < 2; a++) for (let b = 0; b < 2; b++) { x.fillStyle = '#1f1e1c'; const s = w / 2 - p * .07; x.beginPath(); x.roundRect(a * w / 2 + p * .035, b * w / 2 + p * .035, s, s, p * .1); x.fill(); }
      for (let r = 0; r < 16; r++) for (let c = 0; c < 16; c++) { const [u, v] = this.at(r, c), f = x.createRadialGradient(u - d * .3, v - d * .35, d * .05, u, v, d); f.addColorStop(0, '#8b867b'); f.addColorStop(.45, '#6a665d'); f.addColorStop(1, '#4b4842'); x.fillStyle = f; x.beginPath(); x.arc(u, v, d, 0, 7); x.fill(); }
    });
    const lamp = (core, mid, edge) => make(p * 2.6, (x, n) => { const m = n / 2, h = x.createRadialGradient(m, m, d * .7, m, m, m); h.addColorStop(0, edge + '66'); h.addColorStop(.35, edge + '24'); h.addColorStop(1, edge + '00'); x.fillStyle = h; x.fillRect(0, 0, n, n); const f = x.createRadialGradient(m, m, 0, m, m, d); f.addColorStop(0, core); f.addColorStop(.55, mid); f.addColorStop(1, edge); x.fillStyle = f; x.beginPath(); x.arc(m, m, d, 0, 7); x.fill(); });
    this.red = lamp('#ffb9a6', '#ff4a32', '#e4210f'); this.green = lamp('#e6ffd9', '#6cf25a', '#25b83a'); this.both = lamp('#fff0c4', '#ffb52e', '#f08a00');
  }
  at(r, c) { return [this.o + (15 - c + .5) * this.p, this.o + (r + .5) * this.p]; }     // column 0 is on the right, like KEY[0]
  // only: the one row the driver has switched on, or -1 when the eye sees them all
  draw(game, only) {
    if (!this.back) return; const { red, green } = game.pixels(), t = performance.now(), k = 1 - Math.exp(-Math.min(80, t - this.t) / (only < 0 ? 16 : 55)), x = this.c; this.t = t; x.drawImage(this.back, 0, 0); const h = this.p * 1.3;
    for (let r = 0, i = 0; r < 16; r++) for (let c = 0; c < 16; c++, i++) {
      const lit = only < 0 || r === only, a = lit && red[r] >> c & 1, b = lit && green[r] >> c & 1; this.r[i] = a ? 1 : this.r[i] * (1 - k); this.g[i] = b ? 1 : this.g[i] * (1 - k); const m = this.r[i], n = this.g[i], v = Math.max(m, n); if (v < .02) continue;
      const [u, w] = this.at(r, c); x.globalAlpha = v; x.drawImage(m > .5 && n > .5 ? this.both : n > m ? this.green : this.red, u - h, w - h, h * 2, h * 2);
    }
    x.globalAlpha = 1;
  }
}
const SEG = ['M8 4H28L25 8H11Z', 'M29.500 5.500V25L25.500 22V9Z', 'M29.500 29V48.500L25.500 45V32Z', 'M8 50H28L25 46H11Z', 'M6.500 29V48.500L10.500 45V32Z', 'M6.500 5.500V25L10.500 22V9Z', 'M9 27L12 25H24L27 27L24 29H12Z'], ON = [63, 6, 91, 79, 102, 109, 125, 7, 127, 111];
const digits = n => [Math.floor(n / 10), n % 10].map((d, i) => `<g transform="translate(${i * 37} 0)">${SEG.map((p, s) => `<path d="${p}" class="${ON[d] >> s & 1 ? 'on' : ''}"/>`).join('')}</g>`).join('');

// ---------------------------------------------------------------- the last press as a simulator would show it
function waves({ lane, t }, thin) {
  const X0 = thin ? 0 : 156, W = thin ? 45 : 88, H = thin ? 20 : 27, X = c => X0 + c * W, out = [], rows = 7, base = r => thin ? 34 + r * 47 : 34 + r * 37, name = (r, s) => out.push(thin ? `<text class="sig" x="2" y="${base(r) - 17}">${s}</text>` : `<text class="sig" x="${X0 - 14}" y="${base(r) + 5}" text-anchor="end">${s}</text>`);
  out.push(`<rect class="now" x="${X(3)}" y="8" width="${W}" height="${base(rows - 1) + 14}"/>`); for (let c = 1; c < 8; c++) out.push(`<path class="tick" d="M${X(c)} 8V${base(rows - 1) + 22}"/><text class="ns" x="${X(c)}" y="${base(rows - 1) + 42}" text-anchor="middle">${(c - 1) * 20}${c === 1 && !thin ? ' ns' : ''}</text>`);
  const line = (r, v, hot, fall = 0) => { let d = '', y0; for (let c = 0; c < 8; c++) { const y = base(r) + (v[c] ? -H / 2 : H / 2), x = X(c) + (c === 1 ? fall : 0); d += c ? `H${x}V${y}` : `M${X0} ${y}`; y0 = y; } out.push(`<path class="wv${hot ? ' hot' : ''}" d="${d}H${X(8)}"/>`); };
  const bus = (r, v, f, hot) => { for (let c = 0, a = 0; c < 8; c++) if (c === 7 || v[c + 1] !== v[a]) { const x = X(a) + (a ? 0 : 0), y = X(c + 1), k = 5, m = base(r), h = H / 2, L = a ? `M${x} ${m}L${x + k} ${m - h}` : `M${x} ${m - h}`, R = c < 7 ? `H${y - k}L${y} ${m}L${y - k} ${m + h}` : `H${y}M${y} ${m + h}`; out.push(`<path class="wv${hot(v[a]) ? ' hot' : ''}" d="${L}${R}H${a ? x + k : x}${a ? `L${x} ${m}` : ''}"/><text class="v${hot(v[a]) ? ' hot' : ''}" x="${(x + y) / 2}" y="${m + 5}" text-anchor="middle">${f(v[a])}</text>`); a = c + 1; } };
  let ck = `M${X0} ${base(0) + H / 2}`; for (let c = 0; c < 8; c++) ck += `${c ? `V${base(0) - H / 2}` : ''}H${X(c) + W / 2}V${base(0) + H / 2}H${X(c + 1)}`; ck = ck.replace(`H${X(0) + W / 2}V${base(0) + H / 2}`, ''); out.push(`<path class="wv ck" d="${ck}"/>`);
  name(0, 'CLOCK_50'); name(1, `KEY[${lane}]`); name(2, `key${lane}_sync`); name(3, `lane_press[${lane}]`); name(4, 'score_delta'); name(5, 'hit_clear_mask'); name(6, 'score');
  line(1, [1, ...t.slice(1).map(s => s.key)], 0, thin ? -16 : -30); line(2, t.map(s => s.sync)); line(3, t.map(s => s.press), 1); bus(4, t.map(s => s.delta), sign, v => v); bus(5, t.map(s => s.clear), b4, v => v); bus(6, t.map(s => s.score), v => v, v => v !== t[0].score);
  return `<svg${thin ? ' class="thin"' : ''} viewBox="0 0 ${X(8) + (thin ? 2 : 6)} ${base(rows - 1) + 50}" role="img" aria-label="Waveform of the last key press over eight clock cycles. The key passes two flip-flops, becomes one pulse, and the score changes from ${t[0].score} to ${t[4].score}.">${out.join('')}</svg>`;
}

// ---------------------------------------------------------------- the circuit, traced from DE1_SoC.sv
function circuit(box) {
  const wires = [], under = [], over = [];
  const W = (id, pts, o = {}) => { const d = 'M' + pts.map(p => p.join(' ')).join('L'), [a, b] = pts.slice(-2), x = Math.sign(b[0] - a[0]), y = Math.sign(b[1] - a[1]), [px, py] = b; wires.push(`<g class="w${o.ctl ? ' ctl' : ''}" data-w="${id}"><path d="${d}"/><path class="h" d="M${px} ${py}L${px - 9 * x + 4.6 * y} ${py - 9 * y + 4.6 * x}L${px - 9 * x - 4.6 * y} ${py - 9 * y - 4.6 * x}Z"/>${(o.dots || []).map(([u, v]) => `<circle class="h" cx="${u}" cy="${v}" r="3.8"/>`).join('')}</g>`); };
  const text = (x, y, t, c = '', a = 'start', id = '') => over.push(`<text class="${c}" x="${x}" y="${y}" text-anchor="${a}"${id ? ` data-v="${id}"` : ''}>${t}</text>`);
  const block = (id, x, y, w, h, t, s, c = '') => { under.push(`<rect class="b ${c}" data-b="${id}" x="${x}" y="${y}" width="${w}" height="${h}" rx="3"/>`); text(x + w / 2, y + 27, t, 't', 'middle'); if (s) text(x + w / 2, y + 48, s, 's', 'middle'); };
  // timing
  block('tg', 126, 34, 168, 66, 'tick_gen × 8', 'a timer per speed'); under.push('<path class="b" data-b="mux" d="M376 30l24 12v52l-24 12Z"/>'); W('ck', [[92, 67], [126, 67]]); W('t8', [[294, 67], [376, 67]]); W('mv', [[400, 54], [616, 54]]); W('sp', [[400, 82], [616, 82]], { dots: [[442, 82]] }); W('sp2', [[442, 82], [442, 168]]); W('dif', [[388, 128], [388, 101]], { ctl: 1 });
  text(86, 72, 'CLOCK_50', 'pin', 'end'); text(388, 145, 'SW[2:1]', 'pin', 'middle'); text(506, 46, 'move_tick', 'sig'); text(506, 101, 'spawn_tick', 'sig');
  // random lane
  block('sd', 126, 168, 168, 66, 'seed counter', '8 bits'); block('lf', 376, 168, 132, 66, 'lfsr2', '&#160;'); text(442, 216, '', 'num', 'middle', 'lfsr'); W('seed', [[294, 201], [376, 201]]); W('lane', [[508, 201], [616, 201]]); text(561, 191, 'random_lane', 'sig', 'middle'); text(561, 219, '', 'num', 'middle', 'lane');
  // the arrows: four shift registers of 16 bits
  under.push('<rect class="b" data-b="am" x="616" y="22" width="286" height="224" rx="3"/>'); text(759, 49, 'arrow_manager', 't', 'middle'); under.push('<rect class="zone" x="844" y="62" width="46" height="126"/><rect class="aimz" x="859.500" y="62" width="15" height="126"/>');
  for (let r = 0; r < 4; r++) { const y = 68 + r * 30; text(632, y + 14.500, 3 - r, 'pin in', 'middle'); for (let c = 0; c < 16; c++) under.push(`<rect class="cell" data-c="${(3 - r) * 16 + c}" x="${646 + c * 15.250}" y="${y}" width="12.500" height="20" rx="1.500"/>`); } text(646, 210, 'row 0', 'pin in'); text(867, 210, '14', 'pin in', 'middle'); text(759, 234, 'four 16-bit shift registers', 's', 'middle');
  // from the button to the score
  block('sy', 126, 348, 138, 66, 'sync_2ff × 4', 'two flip-flops'); block('pd', 316, 348, 166, 66, 'pulse_detect × 4', 'one cycle long'); block('hd', 616, 330, 250, 102, 'hit_detector', 'is it in row 13, 14 or 15?'); block('sc', 976, 330, 158, 102, 'score_counter', ''); block('hx', 1244, 341, 136, 80, 'hex7seg × 2', 'after ÷ 10');
  W('key', [[92, 381], [126, 381]]); W('syn', [[264, 381], [316, 381]]); W('prs', [[482, 381], [616, 381]]); W('clr', [[660, 330], [660, 247]]); W('rr2', [[745, 246], [745, 329]]); W('mis', [[830, 246], [830, 329]]); W('dl', [[866, 381], [976, 381]]); W('scr', [[1134, 381], [1244, 381]]); W('hx', [[1380, 381], [1408, 381]]);
  text(86, 386, 'KEY[3:0]', 'pin', 'end'); text(520, 372, 'lane_press', 'sig'); text(560, 404, '', 'num', 'middle', 'press'); text(654, 316, 'hit_clear_mask', 'sig', 'end'); text(752, 316, 'lane_rows', 'sig', 'start'); text(837, 275, 'missed_lanes', 'sig'); text(921, 372, 'score_delta', 'sig', 'middle'); text(921, 407, '', 'num big', 'middle', 'delta'); text(741, 416, '', 'num', 'middle', 'clear'); text(1055, 408, '', 'num huge', 'middle', 'score'); text(1189, 372, 'score', 'sig', 'middle'); text(1414, 378, 'HEX1', 'pin'); text(1414, 396, 'HEX0', 'pin');
  // the state machine
  block('fs', 376, 500, 200, 92, 'game_fsm', ''); text(476, 568, '', 'num huge', 'middle', 'state'); W('sw9', [[92, 546], [376, 546]], { ctl: 1 }); text(86, 551, 'SW[9]', 'pin', 'end'); text(234, 537, 'start', 'net', 'middle');
  W('en', [[500, 500], [500, 288], [592, 288], [592, 231], [616, 231]], { ctl: 1, dots: [[500, 288], [592, 288]] }); W('en2', [[500, 288], [500, 235]], { ctl: 1 }); W('en3', [[592, 288], [1088, 288], [1088, 329]], { ctl: 1 }); text(508, 463, 'game_enable', 'net');
  W('wl', [[1055, 432], [1055, 568], [577, 568]], { ctl: 1 }); text(816, 588, 'win_flag, lose_flag', 'net', 'middle'); W('st', [[576, 524], [1160, 524], [1160, 190], [1061, 190], [1061, 137]], { ctl: 1 }); text(816, 515, 'state', 'net', 'middle');
  // to the lights
  block('dr', 976, 34, 170, 102, 'display_renderer', 'arrows to dots'); block('ld', 1244, 34, 136, 102, 'LEDDriver', 'one row at a time', 'lib'); W('rr1', [[902, 85], [976, 85]]); W('red', [[1146, 62], [1244, 62]]); W('grn', [[1146, 108], [1244, 108]]); W('out', [[1380, 85], [1408, 85]]); text(1195, 54, 'RedPixels', 'sig', 'middle'); text(1195, 126, 'GrnPixels', 'sig', 'middle'); text(1414, 90, 'GPIO_1', 'pin');
  text(24, 592, 'SW[0] resets every register', 'net');
  box.innerHTML = `<svg viewBox="16 14 1456 588" role="img" aria-label="The circuit while it plays. Timers move the arrows through four shift registers, a key press becomes a pulse, the hit detector compares it with the arrows and changes the score, and a state machine decides when to stop."><g class="ws">${wires.join('')}</g>${under.join('')}${over.join('')}</svg>`;
  const ws = $('.ws', box), by = {}, cells = $$('.cell', box), v = {}, bs = {}; $$('[data-w]', box).forEach(e => { (by[e.dataset.w] ??= []).push(e); }); $$('[data-v]', box).forEach(e => { v[e.dataset.v] = e; }); $$('[data-b]', box).forEach(e => { bs[e.dataset.b] = e; }); cells.sort((a, b) => a.dataset.c - b.dataset.c);
  const lit = new Map(), hold = {}, put = (k, s) => { if (v[k].textContent !== s) v[k].textContent = s; }, NEAR = { mv: 'am', sp2: 'lf', lane: 'am', key: 'sy', syn: 'pd', prs: 'hd', dl: 'sc', scr: 'hx', clr: 'am', rr1: 'dr', red: 'ld', t8: 'mux', en: 'fs', wl: 'fs' };
  const set = (e, c) => { e.classList.toggle(e.matches('.w') ? 'on' : 'lit', !!c); if (c) e.style.setProperty('--c', c); };
  return {
    flash(c, ...ids) { const t = performance.now() + 240; for (const id of ids) { for (const e of by[id]) { if (!lit.has(e)) ws.append(e); lit.set(e, t); set(e, c); } if (NEAR[id]) { const e = bs[NEAR[id]]; lit.set(e, t); set(e, c); } } },
    // the pulses last 20 ns, so their values stay on the diagram for a moment
    note(g, j) { const t = performance.now() + 900; if (g.press) hold.press = [t, b4(g.press)]; if (j.delta) hold.delta = [t, sign(j.delta)]; if (j.clear) hold.clear = [t, b4(j.clear)]; },
    draw(g, t) {
      for (const [e, end] of lit) if (t > end) { lit.delete(e); set(e, ''); } for (const k of ['press', 'delta', 'clear']) { const h = hold[k], on = h && t < h[0]; put(k, on ? h[1] : k === 'delta' ? '0' : k === 'clear' ? '' : '0000'); v[k].classList.toggle('on', !!on); }
      put('lfsr', b4(g.lfsr >> 4) + ' ' + b4(g.lfsr & 15)); put('lane', String(g.lane)); put('score', String(g.score)); put('state', STATE[g.state]); for (let i = 0; i < 64; i++) { const on = g.rows[i >> 4] >> (i & 15) & 1; if (cells[i].on !== on) { cells[i].on = on; cells[i].classList.toggle('on', !!on); } }
    },
  };
}
