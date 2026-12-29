// projects.js: the 3D view, the hands-on part and the charts of each project page.
import { Explorer, calm, small, PHOTO, PHOTO45, ANALOG } from './viewer.js?v=132';
import { Life, LifeOnChip, PATTERNS, GcdOnChip, gcdSteps, RegisterFile, Ring } from './live.js?v=132';
import WORD_WIRES from './wires-rf.js?v=132';
import STORE_WIRES from './wires-store.js?v=132';
import { MUX_WIRES, DEC_WIRES } from './wires-ports.js?v=132';
import LIFE_WIRES from './wires-life.js?v=132';
import { otaModel } from './models.js?v=132';
import { schematic } from './rtl.js?v=132';

const $ = (s, r) => r.querySelector(s), $$ = (s, r) => [...r.querySelectorAll(s)], fmt = n => Math.round(n).toLocaleString('en-US'), json = u => fetch(u).then(r => r.json());
const SKY = [['Metal 5', ['met5', 'via4'], 'met5'], ['Metal 4', ['met4', 'via3'], 'met4'], ['Metal 3', ['met3', 'via2'], 'met3'], ['Metal 2', ['met2', 'via'], 'met2'], ['Metal 1', ['met1', 'mcon'], 'met1'], ['Local interconnect (li1)', ['li1', 'licon'], 'li1'], ['Vias', ['via4', 'via3', 'via2', 'via', 'mcon', 'licon'], 'via'], ['Poly', ['poly'], 'poly'], ['Diffusion', ['diff', 'tap'], 'diff'], ['N-well', ['nwell'], 'nwell'], ['Power grid', ['power'], 'grid']];
const FREE = [['Metal 5', ['m5', 'via4'], 'm5'], ['Metal 4', ['m4', 'via3'], 'm4'], ['Metal 3', ['m3', 'via2'], 'm3'], ['Metal 2', ['m2', 'via1'], 'm2'], ['Metal 1', ['m1', 'cont'], 'm1'], ['Vias', ['via4', 'via3', 'via2', 'via1', 'cont'], 'via'], ['Poly', ['poly'], 'poly'], ['Diffusion', ['ndiff', 'pdiff'], 'ndiff'], ['N-well', ['nwell'], 'nwell'], ['P-well', ['pwell'], 'pwell']];
const until = n => Array.from({ length: n }, (_, i) => i), GOLD = [1, .74, .30], MINT = [.45, 1, .80], BLUE = [.45, .78, 1];

export function open(page, gl) {
  const ends = [], bye = f => ends.push(f), view = $('[data-view]', page), demo = $('[data-demo]', page);
  const explore = o => { const x = new Explorer(view, o); bye(() => { x.close(); view.innerHTML = ''; }); if (gl) x.start(); else x.fail(); return x; };
  // a short silent clip plays while it is on screen
  for (const v of $$('video[muted]', page)) { const io = new IntersectionObserver(([e]) => { if (e.isIntersecting && !calm()) v.play().catch(() => {}); else v.pause(); }, { threshold: .4 }); v.muted = true; io.observe(v); bye(() => { io.disconnect(); v.pause(); }); }
  PAGES[page.id]({ page, demo, explore, bye }); return () => ends.forEach(f => f());
}
const every = (ms, f, bye) => { const t = setInterval(() => { if (!document.hidden) f(); }, ms); bye(() => clearInterval(t)); };
// is this part of the page in the picture, or nearly? What runs by itself waits while nobody can see it
const inView = (el, bye) => { let on = true; const io = new IntersectionObserver(([e]) => { on = e.isIntersecting; }, { rootMargin: '200px 0px' }); io.observe(el); bye(() => io.disconnect()); return () => on; };

// ---------------------------------------------------------------- small charts, drawn as SVG
const svg = (w, h, label, body, top = 0) => `<svg class="chart" viewBox="0 ${-top} ${w} ${h}" role="img" aria-label="${label}">${body}</svg>`;
const text = (x, y, t, anchor = 'start', more = '') => `<text x="${x}" y="${y}" text-anchor="${anchor}" ${more}>${t}</text>`;
function fit(box, draw, bye) { let w = 0; const go = () => { const n = Math.round(Math.min(760, box.clientWidth)); if (n && n !== w) { w = n; draw(n); } }, ro = new ResizeObserver(go); ro.observe(box); bye(() => ro.disconnect()); go(); return () => { if (w) draw(w); }; }
function scatter(box, W, pts, label, ends) { // pts: [column or row, um]
  const X = v => 62 + v / 31 * (W - 70), Y = v => 262 - v / 725 * 248;
  box.innerHTML = svg(W, 296, label, [0, 725].map(v => `<path d="M54 ${Y(v)}H${W}" stroke="var(--line)"/>` + text(0, Y(v) + 5, v ? '725 µm' : '0')).join('') + `<g fill="var(--accent)" fill-opacity=".5">${pts.map(p => `<circle cx="${X(p[0]).toFixed(1)}" cy="${Y(p[1]).toFixed(1)}" r="2.1"/>`).join('')}</g>` + text(X(0), 284, ends[0]) + text(X(31), 284, ends[1], 'end'));
}
function bars(box, rows, max, unit = '') { // rows: [label, [[value, class, text]...]]
  box.innerHTML = rows.map(([l, v]) => `<div><dt>${l}</dt><dd>${v.map(([n, c, t]) => `<span class="bar ${c}"><i style="width:${(n / max * 78).toFixed(2)}%"></i>${t ?? n + unit}</span>`).join('')}</dd></div>`).join('');
}

const PAGES = {
  // ============================================================ Game of Life
  'game-of-life'({ page, demo, explore, bye }) {
    demo.innerHTML = `<div class="wrap lifepanel"><canvas width="512" height="512" tabindex="0" role="img" aria-label="The board, 32 by 32 cells. Click to add or remove one."></canvas>
      <div class="stackx"><p class="big" aria-live="off"></p><div class="acts"><button type="button" class="main" data-a="play"></button><button type="button" data-a="step">Next generation</button><button type="button" data-a="Clear">Clear</button></div>
      <div class="acts" role="group" aria-label="Starting patterns">${[...Object.keys(PATTERNS), 'Random'].map(n => `<button type="button" data-a="${n}">${n}</button>`).join('')}</div>
      <p>Click the board to add or remove cells, and watch where each one lights up on the chip. The game runs in your browser, by the same rules as the circuit.</p></div></div>`;
    const cv = $('canvas', demo), g = cv.getContext('2d'), big = $('.big', demo), play = $('[data-a=play]', demo); let on = !calm(), lights = null, up = 0, ex, hot = -1, rest = 0;
    const life = new Life(null); for (let i = 0; i < 24; i++) life.step();
    const paint = () => { g.fillStyle = '#d4d4d2'; g.fillRect(0, 0, 512, 512); for (let i = 0; i < 1024; i++) { g.fillStyle = life.now[i] ? '#0b7a5c' : i === hot ? '#b9d8cd' : '#fafaf9'; g.fillRect((i & 31) * 16 + 1, (i >> 5) * 16 + 1, 14, 14); } let n = 0; life.now.forEach(v => { n += v; }); big.textContent = `Generation ${fmt(life.gen)}, ${fmt(n)} alive`; play.textContent = on ? 'Pause' : 'Play'; };
    life.watch.push(paint); paint(); const near = inView(demo, bye); every(125, () => { if (on && (near() || ex?.seen) && performance.now() > rest) life.step(); }, bye); // the board and the chip show the same game
    const put = i => { if (i < 0) return; rest = performance.now() + 500; life.flip(i >> 5, i & 31); }; // the game waits half a second after the last click, so there is time for the next one
    const at = e => { const r = cv.getBoundingClientRect(), c = Math.floor((e.clientX - r.left) / r.width * 32), q = Math.floor((e.clientY - r.top) / r.height * 32); return c >= 0 && c < 32 && q >= 0 && q < 32 ? q * 32 + c : -1; };
    const point = i => { if (i === hot) return; hot = i; paint(); if (lights) { const p = i < 0 ? null : lights.place(i); ex.view.setQuads('hot', p ? [{ x: p[0], y: p[1], w: p[3] + 9, h: p[4] + 9, z: p[2] + .3, color: GOLD, a: 1 }] : [], 1); ex.view.quads.hot.through = true; ex.draw(); } };
    cv.onclick = e => put(at(e)); cv.onpointermove = e => point(at(e)); cv.onpointerleave = () => point(-1);
    demo.onclick = e => { const a = e.target.closest('button')?.dataset.a; if (!a) return; rest = 0; if (a === 'play') { on = !on; paint(); } else if (a === 'step') { on = false; life.step(); } else { life.load(a); if (a === 'Clear') on = false; paint(); } };
    const cellPart = re => life.d.one.gates.filter(g => re.test(g[0])).map(([, x, y, w, h]) => ({ box: [x, y, x + w, y + h], z: 1.5 }));
    const nearest = (p, reach) => { let best = -1, d = reach; for (let i = 0; i < 1024; i++) { const q = lights.place(i), s = ex.view.project(q[0], q[1], q[2]), e = Math.hypot(s[0] - p[0], s[1] - p[1]); if (e < d) { d = e; best = i; } } return best; };
    const under = (p, reach) => lights.unfold > .5 ? lights.at(p[0], p[1]) : nearest(p, reach), press = matchMedia('(hover: none)').matches ? 'Tap' : 'Click'; // on the flat board, the exact square
    ex = explore({ id: 'life', sets: [2, 3, 1], size: ['Whole die', '725 × 725 µm'], label: 'The Game of Life chip in 3D.', poster: 'img/first-wide.webp?v=2', tour: [
        { view: 'Whole chip', look: true, say: 'This is the whole chip, the way it would look for real. Each side is 0.725 mm, about as wide as the lead of a mechanical pencil.' },
        { view: 'Whole chip', say: 'It is playing the Game of Life. Every light is a cell that is alive, at the real place of its flip-flop.', run: () => { life.load('Acorn'); on = true; paint(); } },
        { view: 'Whole chip', say: 'Most of the chip is the game itself. Each of the 1,024 cells has its own small circuit, and they all update on the same clock tick.', marks: () => [{ box: [4, 146, 721, 721], z: 6 }], label: '1,024 cells' },
        { view: 'Whole chip', say: 'The strip at the bottom talks to the outside. A board comes in here in 17 packets, and the finished board leaves in 16.', marks: () => [{ box: [4, 3, 721, 142], z: 6 }], label: 'Link and packets' },
        { view: 'Whole chip', cam: { x: 367, y: 392, width: 150, h: 104, az: -32, el: 46 }, say: 'The wide lines on top carry power and ground to every gate. The thin wires under them carry the signals.', marks: () => [{ box: [286, 391.3, 448, 397.8], z: 6 }, { box: [286, 400.4, 448, 405.7], z: 6 }], label: 'Power and ground' },
        { view: 'Board above the chip', say: 'Here is the same game laid out flat, 32 cells by 32. Each thread joins a cell to its place on the chip.' },
        { view: 'Board above the chip', say: 'The placement software never saw a grid, only gates and wires. Still, every row stayed together: this row of the board is one line on the chip, folded back on itself.', marks: () => { const a = lights.board(16 * 32), b = lights.board(16 * 32 + 31), q = a[3] * .62; return [{ box: [a[0] - q, a[1] - q, b[0] + q, b[1] + q], z: a[2] }, ...until(32).map(c => { const i = 16 * 32 + c; return { box: [life.d.x[i] - 6, life.d.y[i] - 5, life.d.x[i] + 6, life.d.y[i] + 5], z: 6 }; })]; }, label: 'One row', side: 'right', wide: true },
        { view: 'One cell', say: 'This is one cell up close: 17 small circuits, made of 248 transistors. The rest of the chip is hidden.' },
        { view: 'One cell', say: 'These 13 gates, most of them adders, count how many of the eight neighbors are alive.', marks: () => cellPart(/^(ha|fa|or2)/), label: 'Count the neighbors' },
        { view: 'One cell', say: 'Two more gates apply the rule. With three live neighbors the cell lives, with two it stays as it is, and otherwise it dies.', marks: () => cellPart(/^o\d/), label: 'Apply the rule' },
        { view: 'One cell', say: 'The multiplexer keeps the old value, or lets the new one in while a board is being loaded.', marks: () => cellPart(/^mux/), label: 'Multiplexer' },
        { view: 'One cell', say: 'The flip-flop remembers the answer until the next clock tick: 1 for alive, 0 for dead.', marks: () => { const f = life.d.one.flop; return [{ box: [f[0], f[1], f[0] + f[2], f[1] + f[3]], z: 1.5 }]; }, label: 'Flip-flop' },
        { view: 'One transistor', say: 'Inside that flip-flop is this transistor. Where the red poly crosses the green diffusion, it turns the current on and off. The chip has 461,199 of them.', marks: () => [{ box: [205.945, 574.155, 206.095, 574.805], z: .285 }], label: 'Poly, 0.15 µm wide' },
        { view: 'Layers apart', say: 'Pulled apart, a piece of the chip is a stack: silicon at the bottom, then six layers of wires, with the power lines on top.' }], url: 'data/life.txt', bytes: 2075068, extra: 'data/life.json', map: true, photo: PHOTO, min: .8, layers: SKY, view: { slab: 30, silicon: '#4a4a4a', die: [-7, -7, 732, 732] },
      spots: [{ name: 'Whole chip', cam: { x: 362, y: 322, width: 1000, h: 848, az: -32, el: 46, sy: .075 } }, { name: 'Board above the chip', cam: { x: 362, y: 362, width: 1080, h: 845, az: -24, el: 26, sy: .05 }, board: 1, note: `You can play on this board. ${press} any square to add a cell, or ${press.toLowerCase()} a cell to remove it.` },
        { name: 'One cell', cam: { x: 203.2, y: 579, width: 38.6, h: 28, az: -28, el: 50 }, part: 1, note: '17 gates and the 27 wires that join them. Wires to neighboring cells, the clock and power are left out.', cut: [185.4, 569.9, 220.8, 587.8], tags: [{ at: [203.1, 576.6, 1.4], html: '<b>Flip-flop</b>' }, { at: [218, 573.9, 1.4], html: 'Half adder' }, { at: [189.5, 579.3, 1.4], html: 'Full adder' }, { at: [204.7, 587.5, 1.4], html: 'Multiplexer' }] }, { name: 'One flip-flop', cam: { x: 203.1, y: 575.2, width: 10.5, h: 6.6, az: -26, el: 46 }, part: 1, cut: [199.1, 573.8, 207.08, 576.76], tags: [] }, { name: 'One transistor', cam: { x: 206.02, y: 574.48, width: 1.35, h: .98, az: -34, el: 34 }, hide: until(6), part: 1, cut: [199.1, 573.8, 207.08, 576.76], tags: [] }, { name: 'Layers apart', cam: { x: 203, y: 577, width: 58, h: 60, az: -32, el: 24 }, lift: 1, cut: [187, 561, 219, 593], where: ['chip', 725, 725] }],
      ready(x, d) { life.d = d; lights = new LifeOnChip(x.view, life); lights.up = 330; const f = d.one, q = (r, color) => ({ x: r[0] + r[2] / 2, y: r[1] + r[3] / 2, w: r[2], h: r[3], z: 1.8, color, a: 0 }); const cell = x.view.setQuads('cell', [...f.gates.map(r => q(r.slice(1), [.93, 1, .97])), q(f.flop, MINT)], 1); cell.through = true; x.o.spots[2].only = { cells: /./, rects: [...f.gates.map(r => r.slice(1)), f.flop], wires: LIFE_WIRES }; x.o.spots[3].only = x.o.spots[4].only = { cells: /./, rects: [f.flop] };
        const seen = [0, 0]; x.live = dt => { const L = lights, goal = up; let go = life.settle(dt); if (L.unfold !== goal) { L.unfold = goal > L.unfold ? Math.min(1, L.unfold + dt * .7) : Math.max(0, L.unfold - dt * .9); go = true; } L.threads = L.links = Math.max(0, L.unfold * 2 - 1); x.o.z = 165 * L.unfold; const w = x.view.cam.width, here = !x.view.cut && x.lift < .2, cellOn = here && w > 30 && w < 110 ? 1 : 0, flopOn = cellOn, s = x.view.cut ? 0 : w > 20 ? 1 - .6 * cellOn : w > 6 ? .25 : 0;
          if (Math.abs(cellOn - seen[0]) + Math.abs(flopOn - seen[1]) > .005) { const t = calm() ? 1 : Math.min(1, dt * 6); seen[0] += (cellOn - seen[0]) * t; seen[1] += (flopOn - seen[1]) * t; go = true; const D = cell.data; for (let i = 0; i < 17; i++) D[i * 9 + 7] = i === 16 ? seen[1] : seen[0] * .9; x.view.touchQuads('cell'); x.view.dim = 1 - .55 * seen[0]; } if (go || x.dirty) L.draw(s * (1 - x.lift * .6)); return go; }; },
      leave(x, s) { up = s.board ? 1 : 0; x.cv.style.cursor = ''; if (calm() && lights) lights.unfold = up; },
      name(x, p) { const c = x.view.cam.width; if (c < 130) return x.view.L.cellAt(p[0], p[1]); const s = x.view.project(p[0], p[1], 0), i = under(s, 16); point(i); x.cv.style.cursor = i >= 0 && lights.unfold > .5 ? 'pointer' : ''; return i < 0 ? null : { text: `Row ${i >> 5}, column ${i & 31}${life.now[i] ? ', alive' : ''}` }; },
      tap(x, p) { if (x.view.cam.width > 130) { put(under(p, 20)); } } });
    json('data/life.json').then(d => { life.d ??= d; fit($('[data-chart=rows]', page), W => scatter($('[data-chart=rows]', page), W, d.y.map((y, i) => [i >> 5, y]), 'Height of each cell on the chip against its row. The rows run in order from the bottom to the top.', ['Row 0', 'Row 31']), bye); fit($('[data-chart=cols]', page), W => scatter($('[data-chart=cols]', page), W, d.x.map((x, i) => [i & 31, x]), 'Distance from the left edge against column. The columns run to the right edge, fold near column 14, and return to the left.', ['Column 0', 'Column 31']), bye); });
    const box = $('[data-chart=time]', page); box.innerHTML = '<label for="gens">Generations per game</label><br><input id="gens" type="range" min="0" max="100" value="48"><p class="big" id="gensay"></p><div class="split"><div class="io">Moving data</div><div class="calc">Computing</div></div><p id="genwhy"></p>'; const r = $('input', box);
    r.oninput = () => { const n = Math.round(10 ** (r.value / 100 * 3.6)), io = 2.97, go = n * .01, share = io / (io + go); $('#gensay', box).textContent = fmt(n) + (n === 1 ? ' generation' : ' generations'); $('.io', box).style.flex = `0 0 ${share * 100}%`; $('.io', box).textContent = share > .14 ? 'Moving data' : ''; $('.calc', box).style.flex = '1'; $('.calc', box).textContent = share < .84 ? 'Computing' : '';
      $('#genwhy', box).innerHTML = `Moving data takes <b>${(share * 100).toFixed(share > .995 || share < .01 ? 1 : 0)}%</b> of the ${(io + go).toFixed(2)} µs. That works out to <b>${(n / (io + go)).toFixed(n / (io + go) < 10 ? 1 : 0)} million generations per second</b>.`; }; r.oninput();
  },
  // ============================================================ register file
  'register-file'({ page, demo, explore, bye }) {
    const words = until(13).map(i => `<option value="${i}">Word ${i}</option>`).join('');
    demo.innerHTML = `<div class="wrap rfpanel"><form><div class="line"><b>Write</b><select name="w" aria-label="Word to write">${words}</select><input name="v" type="number" min="0" max="65535" value="50427" inputmode="numeric" aria-label="Value, 0 to 65,535" title="0 to 65,535"><button class="main">Write</button></div>
      <div class="line"><b>Fill</b><button type="button" data-a="UW">UW</button><button type="button" data-a="AP">AP</button><button type="button" data-a="any">Random</button><button type="button" data-a="none">Clear</button></div></form>
      <div class="ports">${['A', 'B'].map((p, i) => `<div class="line"><b>Read ${p}</b><select data-p="${i}" aria-label="Word on read port ${p}">${words}</select><div class="bits16"></div><p class="big"></p></div>`).join('')}</div></div>`;
    const ports = $$('.ports>div', demo), pick = $$('[data-p]', demo), form = $('form', demo); pick[0].value = 4; pick[1].value = 9; let rf = null, flash = null, part = '', ex; const mem = Array(13).fill(0); // empty until something is written
    const paint = () => { ports.forEach((p, i) => { const v = mem[+pick[i].value]; $('.big', p).textContent = fmt(v); $('.bits16', p).innerHTML = until(16).map(b => `<i class="${v >> (15 - b) & 1 ? 'on' : ''}"></i>`).join(''); }); if (rf) { rf.mem = mem; const m = [[+pick[0].value, MINT], [+pick[1].value, BLUE]]; if (flash !== null) m.push([flash, GOLD]); rf.mark(part === 'dec' ? [[+form.w.value, GOLD]] : part && part !== 'mux' ? [] : m, part === 'mux' ? [5.2, 97.4] : part === 'dec' ? [0, 1.8] : null); ex.draw(); } };
    form.onsubmit = e => { e.preventDefault(); const w = +form.w.value, v = Math.max(0, Math.min(65535, Math.round(+form.v.value || 0))); form.v.value = v; mem[w] = v; flash = w; paint(); setTimeout(() => { flash = null; paint(); }, 900); };
    form.onclick = e => { const a = e.target.dataset.a; if (!a) return; until(13).forEach(i => { mem[i] = a === 'any' ? Math.floor(Math.random() * 65536) : a === 'none' ? 0 : DRAW[a][i]; }); paint(); }; [...pick, form.w].forEach(s => { s.onchange = paint; });
    ex = explore({ id: 'rf', sets: [2, 5, 2], size: ['Whole memory', '97.2 × 56.2 µm'], label: 'The register file in 3D.', poster: 'img/rf.webp?v=132', url: 'data/rf.txt?v=132', bytes: 15820, extra: 'data/rf.json', photo: PHOTO45, min: .5, tour: [
        { view: 'Whole memory', look: true, say: 'This is the whole memory, the way it would look as a real chip. It is only a little wider than a hair.' },
        { view: 'The parts', say: 'The blue strip is the write decoder. It reads the address and picks one of the 13 words.', marks: () => [{ box: [0, .1, 1.8, 55.7], z: 2 }], label: 'Write decoder', side: 'left' },
        { view: 'The parts', say: 'The green columns store the bits. There are 16 columns, one for each bit, and each is 13 words tall.', marks: () => until(16).map(i => { const c = rf.d.bits[0][15 - i][0]; return { box: [c, 1.4, c + 3.6, 56.2], z: 2 }; }), label: 'Storage' },
        { view: 'The parts', say: 'The gold columns between them read the bits. Each one picks the right word out of 13, for two read ports at once.', marks: () => until(16).map(i => { const c = rf.d.bits[0][15 - i][0]; return { box: [c + 3.95, 0, c + 5.7, 54.9], z: 2 }; }), label: 'Read muxes' },
        { view: 'One word', say: 'This is one word. Its 16 bits sit in a row and are written together, on the same clock edge.' },
        { view: 'One bit', say: 'This is one bit, drawn by hand. The three NAND gates on the left let a new value in, or keep the old one.', marks: () => [{ box: [43.42, 26.62, 44.64, 31.02], z: 1 }], label: 'Write switch', side: 'left' },
        { view: 'One bit', say: 'The flip-flop on the right holds the bit. The memory repeats this same cell 208 times.', marks: () => [{ box: [44.72, 26.62, 46.95, 31.02], z: 1 }], label: 'Flip-flop' },
        { view: 'One transistor', say: 'One of the 11,368 transistors. The red line is its gate, which turns the current on and off.' },
        { view: 'Layers apart', say: 'And all the layers pulled apart, from the silicon at the bottom to metal 5 on top.' }], layers: FREE, view: { pitch: [.28, .14, .28], slab: 3.6, silicon: '#4a4a4a', die: [-1, -1, 98.4, 57.3] },
      spots: [{ name: 'Whole memory', cam: { x: 48.7, y: 22, width: 113, h: 76.5, az: -26, el: 46, sy: .06 } },
        { name: 'The parts', cam: { x: 48.7, y: 24, width: 112, h: 74, az: -14, el: 58 }, part: 'map', tags: [{ at: [6, 57.5, 2], html: '<b>Write decoder</b>, blue' }, { at: [45, 57.5, 2], html: '<b>Storage bits</b>, green' }, { at: [84, 57.5, 2], html: '<b>Read muxes</b>, gold' }] },
        { name: 'One bit', cam: { x: 45.2, y: 28.5, width: 7.1, h: 5.4, az: -30, el: 46 }, part: 'bit', only: { cells: /^RF_BIT$/, rects: [[43.29, 26.6, 3.78, 4.44]] }, cut: [43.29, 26.58, 47.07, 31.06], tags: [{ at: [44, 31.2, 1], html: '<b>Write switch</b>, 3 NAND gates' }, { at: [46.3, 28.4, 1.1], html: '<b>Flip-flop</b>' }] },
        { name: 'One word', cam: { x: 49, y: 28.8, width: 106, h: 40, az: -8, el: 46 }, part: 'word', only: { cells: /^(RF_BIT|INVD1_L)$/, rects: [[1.6, 26.6, 95, 4.44]], wires: WORD_WIRES }, note: '16 bits and the wires that run across them: VDD and GND rails on metal 1, and the write select, its inverse and the clock on metal 4. Data and read wires are left out.', cut: [1.6, 26.5, 96.4, 31.13], tags: [[15, 3.9], [12, 21.6], [8, 45.2], [4, 68.8], [0, 92.3]].map(([n, x]) => ({ at: [x, 32.4, 1.4], html: `Bit ${n}` })) },
        { name: 'Storage 13 × 16', cam: { x: 48.7, y: 25, width: 124, h: 86, az: -18, el: 52 }, part: 'store', only: { cells: /^(RF_BIT|INVD1_L)$/, rects: [[0, 1, 96.4, 55.6]], wires: STORE_WIRES }, note: '13 words of 16 bits, with VDD and GND rails on metal 1, select and clock lines on metal 4, and data lines on metal 5. The read muxes stand in the gaps.', cut: [-.1, 1, 96.5, 56.5], tags: [{ at: [3.9, 56.6, 1], html: 'Bit 15' }, { at: [92.3, 56.6, 1], html: 'Bit 0' }, { at: [101, 53, 1], html: 'Word 0' }, { at: [101, 3.6, 1], html: 'Word 12' }] },
        { name: 'Read muxes', cam: { x: 50.2, y: 25, width: 124, h: 86, az: -18, el: 52 }, part: 'mux', only: { cells: /^MUX16/, rects: [[5, 0, 92.6, 55]], wires: MUX_WIRES }, note: '16 columns, one for each bit. A column holds two 13-to-1 muxes, one for each read port. The 8 lines on metal 4 pick the word.', cut: [1.3, -.2, 98, 56.5], tags: [{ at: [7, 56.8, 1], html: 'Bit 15' }, { at: [95.4, 56.8, 1], html: 'Bit 0' }] },
        { name: 'Write decoder', cam: { x: 1.1, y: 27.6, width: 60, h: 26, az: -72, el: 40 }, part: 'dec', only: { cells: /^RF_WRDEC/, wires: DEC_WIRES }, note: '13 five-input gates, one for each word. The address and write enable run along all of them, and one gate at a time answers.', cut: [-.1, -.1, 2.3, 55.9], tags: until(13).map(w => ({ at: [3.7, 52.6 - 4.2 * w, 2.3], html: `Word ${w}` })) },
        { name: 'One transistor', cam: { x: 52, y: 29.3, width: 1.7, h: 1.2, az: -30, el: 40 }, hide: until(5), only: { cells: /^RF_BIT$/, rects: [[49.19, 26.6, 3.78, 4.44]] }, cut: [49.19, 26.58, 52.97, 31.06], tags: [], part: 'apart' }, { name: 'Layers apart', cam: { x: 48.7, y: 28, width: 128, h: 116, az: -28, el: 28, sy: .05 }, lift: 1, cut: [-1, -1, 98.4, 57.3], part: 'apart' }],
      leave(x, s) { part = s.part || ''; rf.quiet = /map|mux|dec/.test(part); rf.apart = part === 'apart'; const q = (a, color, a1 = .9) => ({ x: (a[0] + a[2]) / 2, y: (a[1] + a[3]) / 2, w: a[2] - a[0], h: a[3] - a[1], z: part === 'map' ? 2.05 : .03, color, a: a1 });
        const map = part === 'map'; x.view.dim = map ? .5 : 1; const M = x.view.setQuads('map', map ? [q([0, .1, 1.8, 55.7], [.30, .62, 1], .8), ...until(16).flatMap(i => { const c = rf.d.bits[0][15 - i][0]; return [q([c, 1.4, c + 3.6, 56.2], MINT, .34), q([c + 3.95, 0, c + 5.7, 54.9], [1, .62, .16], .72)]; })] : [], 0); M.through = true; M.pad = .02; M.minPx = 1;
        x.view.setQuads('part', part === 'bit' ? [q([43.42, 26.62, 44.64, 31.02], GOLD), q([44.72, 26.62, 46.95, 31.02], MINT)] : [], 1).through = false; paint(); },
      ready(x, d) { rf = new RegisterFile(x.view, d); paint(); x.live = dt => rf.settle(dt); },
      name(x, p) { if (part === 'mux') { const c = Math.round((p[0] - 7.1) / 5.895); return c >= 0 && c < 16 && Math.abs(p[0] - 7.1 - c * 5.895) < 1.75 && p[1] > 0 && p[1] < 55 ? { text: `Read muxes for bit ${15 - c}, one for each port` } : null; } if (part === 'dec') return p[0] > 0 && p[0] < 1.8 && p[1] > 0 && p[1] < 56 ? { text: p[1] > 53.6 ? 'Inverters for the address' : 'NAND gate and inverter for one word' } : null;
        for (let w = 0; w < 13; w++) for (let b = 0; b < 16; b++) { const r = rf.d.bits[w][b]; if (p[0] >= r[0] && p[0] < r[0] + r[2] && p[1] >= r[1] && p[1] < r[1] + r[3]) return { text: `Word ${w}, bit ${b}: ${mem[w] >> b & 1}` }; } return x.view.L.only || p[0] < 0 || p[1] < 0 || p[0] > 97 || p[1] > 56 ? null : { text: p[0] < 1.8 ? 'Write decoder' : p[0] > 96.1 || p[1] < 1.4 || p[1] > 54.9 ? 'Edge wiring' : 'Read mux' }; },
      tap(x, p) { const g = x.view.ground(p[0], p[1], 0); if (g) for (let w = 0; w < 13; w++) for (let b = 0; b < 16; b++) { const r = rf.d.bits[w][b]; if (g[0] >= r[0] && g[0] < r[0] + r[2] && g[1] >= r[1] && g[1] < r[1] + r[3]) { mem[w] ^= 1 << b; paint(); } } } });
    paint(); bars($('[data-chart=clockfix]', page), [['One clock line', [[238, 'c']]], ['Split into two branches', [[222, 'c']]], ['Two drivers on each branch', [[0, 'g']]]], 238);
    bars($('[data-chart=rfenergy]', page), [['One read', [[15.89, 'm', '15.9 pJ'], [31.06, '', '31.1 pJ']]], ['One write', [[9.06, 'm', '9.1 pJ'], [16.69, '', '16.7 pJ']]]], 31.06);
  },
  // ============================================================ GCD
  'gcd-accelerator'({ page, demo, explore, bye }) {
    const RUNS = [[7979, 790, 106], [790, 7979, 93], [8274, 4702, 140], [8845, 6328, 169], [770, 2248, 137]];
    demo.innerHTML = `<div class="wrap stackx"><form class="acts"><label>First number <input name="a" type="number" min="0" max="4294967295" value="7979" inputmode="numeric"></label><label>Second number <input name="b" type="number" min="0" max="4294967295" value="790" inputmode="numeric"></label><button class="main">Find the divisor</button><button type="button" data-a="step">One step</button></form>
      <div class="acts" role="group" aria-label="Pairs from the test">${RUNS.map((r, i) => `<button type="button" data-r="${i}">${fmt(r[0])} and ${fmt(r[1])}</button>`).join('')}</div>
      <p class="big" aria-live="polite"></p><div class="regs"><div><span>A</span><div class="bits">${'<i></i>'.repeat(32)}</div><b></b></div><div><span>B</span><div class="bits">${'<i></i>'.repeat(32)}</div><b></b></div></div>
      <p data-note>The 64 lights on the chip are the flip-flops that hold these two numbers: A in green, B in orange.</p></div>`;
    const form = $('form', demo), big = $('.big', demo), rows = $$('.regs>div', demo), note = $('[data-note]', demo), first = note.textContent; let steps = [], n = 0, timer = null, chip = null, ex;
    const val = x => Math.max(0, Math.min(4294967295, Math.floor(+x || 0)));
    const paint = () => { const s = steps[n], last = steps.length - 1; [s.a, s.b].forEach((v, k) => { $$('i', rows[k]).forEach((el, i) => el.classList.toggle('on', Math.floor(v / 2 ** (31 - i)) % 2 === 1)); $('b', rows[k]).textContent = fmt(v); }); chip?.show(s.a, s.b); ex?.draw();
      big.textContent = n === last && s.op === 'Done' ? `The answer is ${fmt(s.a)}` : n === 0 ? 'Both numbers are loaded' : `Tick ${n} of ${last}: ${s.op === 'Swap' ? 'B was larger, so swap them' : s.op === 'Subtract' ? 'take B away from A' : 'B is zero, so stop'}`;
      const r = RUNS.find(q => q[0] === steps[0].a && q[1] === steps[0].b); note.textContent = s.op === 'Done' ? `${last} clock ticks from start to finish${r ? `. The RISC-V core needed ${r[2]} for the same pair` : ''}.` : first; };
    const load = (a, b) => { clearInterval(timer); steps = gcdSteps(a, b); n = 0; if (steps.at(-1).op !== 'Done') { steps = [steps[0]]; paint(); note.textContent = 'This pair would take more than 4,000 steps. Try two numbers closer in size.'; return false; } paint(); return true; };
    const run = () => { clearInterval(timer); const ms = Math.max(16, Math.min(230, 9000 / steps.length)); timer = setInterval(() => { if (n >= steps.length - 1) return clearInterval(timer); n = Math.min(steps.length - 1, n + Math.max(1, Math.round(steps.length / 560))); paint(); }, ms); }; bye(() => clearInterval(timer));
    form.onsubmit = e => { e.preventDefault(); form.a.value = val(form.a.value); form.b.value = val(form.b.value); if (load(+form.a.value, +form.b.value)) run(); };
    demo.onclick = e => { const b = e.target.closest('button'); if (b?.dataset.r) { const r = RUNS[b.dataset.r]; form.a.value = r[0]; form.b.value = r[1]; load(r[0], r[1]); run(); } else if (b?.dataset.a === 'step') { clearInterval(timer); if (steps[0].a !== val(form.a.value) || steps[0].b !== val(form.b.value) || n >= steps.length - 1) load(val(form.a.value), val(form.b.value)); else { n++; paint(); } } };
    load(7979, 790); let regs = null; const bitsOf = k => regs[k].map(([x, y, w, h]) => ({ box: [x, y, x + w, y + h], z: 1.5 }));
    ex = explore({ id: 'gcd', sets: [4, 1], size: ['Whole die', '500 × 500 µm'], label: 'The GCD chip in 3D.', poster: 'img/gcd.webp?v=132', tour: [
        { view: 'Whole chip', look: true, say: 'This is the whole GCD chip, the way it would look for real. Each side is half a millimeter.' },
        { view: 'Whole chip', say: 'It has one job: find the greatest common divisor of two numbers. All of that math happens here, in about 5% of the chip’s logic.', marks: () => [{ box: [213, 328, 340, 477], z: 6 }], label: 'GCD unit' },
        { view: 'Whole chip', say: 'The two numbers come in on this side, over a link that is 8 bits wide. I set this area aside for it, right next to the input pins.', marks: () => [{ box: [10, 20, 210, 480], z: 6 }], label: 'Link, incoming side', side: 'left' },
        { view: 'Whole chip', say: 'A small router reads each packet and passes the numbers on to the GCD unit.', marks: () => [{ box: [230, 12, 410, 322], z: 6 }], label: 'Router and control' },
        { view: 'The GCD logic', say: 'This is the GCD unit on its own: 762 gates, and 64 flip-flops that hold the two numbers.' },
        { view: 'The GCD logic', say: 'These 32 flip-flops are register A, one for each bit. A green light means that bit is 1.', marks: () => bitsOf('A'), label: 'Register A', run: () => load(7979, 790) },
        { view: 'The GCD logic', say: 'These 32 are register B. The placement software spread both registers among the gates that use them.', marks: () => bitsOf('B'), label: 'Register B' },
        { view: 'The GCD logic', say: 'Now it runs. On every clock tick it takes B away from A, or swaps the two when B is larger. Watch the lights change.', run: () => { load(7979, 790); run(); } },
        { view: 'The GCD logic', say: 'When B reaches zero, A holds the answer. For 7,979 and 790 that is 79, after 23 clock ticks. A RISC-V core needed 106 for the same pair.', marks: () => bitsOf('A'), label: 'A holds the answer', run: () => { if (steps.length < 2) load(7979, 790); clearInterval(timer); n = steps.length - 1; paint(); } },
        { view: 'Up close', say: 'Up close you can see that the gates stand in rows. Every gate is 2.72 µm tall, so the power lines run straight from one to the next.', marks: () => [{ box: [262, 399.84, 292, 402.56], z: 1.5 }], label: 'One row' },
        { view: 'Whole chip', say: 'The answer goes back out through the other side of the link.', marks: () => [{ box: [415, 128, 490, 363], z: 6 }], label: 'Link, outgoing side' },
        { view: 'Layers apart', say: 'Pulled apart, a piece of the chip is a stack: silicon at the bottom, then six layers of wires, with the power lines on top.' }], url: 'data/gcd.txt', bytes: 635056, extra: 'data/gcd.json', map: true, photo: PHOTO, min: .8, layers: SKY, view: { slab: 22, silicon: '#4a4a4a', die: [-5, -5, 505, 505] },
      spots: [{ name: 'Whole chip', cam: { x: 250, y: 222, width: 690, h: 585, az: -32, el: 46, sy: .075 } }, { name: 'Floorplan', cam: { x: 250, y: 226, width: 780, h: 650, az: -14, el: 58 }, part: 'plan', hide: [0, 1], note: 'The two areas I set aside for the link, next to its pins. The metal 4 and 5 power grid is hidden.', tags: [{ at: [110, 492, 4], html: '<b>Link, incoming side</b>' }, { at: [452, 378, 4], html: '<b>Link, outgoing side</b>' }, { at: [277, 488, 4], html: '<b>GCD unit</b>' }] }, { name: 'The GCD logic', cam: { x: 277, y: 402, width: 212, h: 145, az: -24, el: 50 }, note: '762 gates and the 737 wires that join them. Wires to the rest of the chip, the clock and power are left out.', cut: [209.5, 327, 341, 478], part: 1, tags: [] }, { name: 'Up close', cam: { x: 277, y: 400, width: 26, h: 17.5, az: -28, el: 44 }, hide: [0, 1, 2] }, { name: 'Layers apart', cam: { x: 277, y: 400, width: 58, h: 60, az: -32, el: 24 }, lift: 1, cut: [261, 384, 293, 416], where: ['chip', 500, 500] }],
      leave(x, s) { const on = s.part === 'plan', q = (a, a1, z = 3.9) => ({ x: (a[0] + a[2]) / 2, y: (a[1] + a[3]) / 2, w: a[2] - a[0], h: a[3] - a[1], z, color: [1, .55, .2], a: a1 }), edge = ([a, b, c, d], t = 2.2) => [[a, b, c, b + t], [a, d - t, c, d], [a, b, a + t, d], [c - t, b, c, d]].map(r => q(r, .95, 4)), A = [[10, 20, 210, 480], [415, 135, 490, 365]]; const Q = x.view.setQuads('plan', on ? A.flatMap(r => [q(r, .2), ...edge(r)]) : [], 1); Q.through = true; Q.minPx = 1; },
      ready(x, d) { regs = d; chip = new GcdOnChip(x.view, d); const logic = x.o.spots.find(s => s.name === 'The GCD logic'); logic.only = { cells: /./, rects: [...d.gates, ...d.A, ...d.B] }; import('./wires-gcd.js?v=132').then(m => { logic.only.wires = m.default; if (x.part === logic) { x.view.L.only = null; x.view.show(logic.only); x.draw(); } }); chip.show(steps[n].a, steps[n].b); x.live = dt => chip.settle(dt); run(); },
      name(x, p) { if (x.view.cam.width < 130) return x.view.L.cellAt(p[0], p[1]); const [a, b] = p; if (a < 0 || b < 0 || a > 500 || b > 500) return null; return a > 214 && a < 339 && b > 329 && b < 476 ? { text: 'The GCD logic' } : a > 10 && a < 210 && b > 20 && b < 480 ? { text: 'Link, incoming side' } : a > 415 && a < 490 && b > 135 && b < 365 ? { text: 'Link, outgoing side' } : { text: 'Router and control logic' }; } });
    bars($('[data-chart=gcdcycles]', page), RUNS.map(r => [`${fmt(r[0])} and ${fmt(r[1])}`, [[gcdSteps(r[0], r[1]).length - 1, '', undefined], [r[2], 'm']]]), 169);
  },
  // ============================================================ processor
  'pipelined-cpu'({ page, demo, bye }) {
    demo.innerHTML = `<div class="wrap rtlbar"><div class="acts"><button type="button" data-g="fibonacci" class="on">Fibonacci numbers</button><button type="button" data-g="sort">Sort five numbers</button></div><label class="scrub">Clock cycle <b></b><input type="range" min="0" value="0"></label><div class="acts"><button type="button" data-a="play" class="main"></button><button type="button" data-a="back">Back</button><button type="button" data-a="next">Next cycle</button></div></div>
      <div class="rtl" tabindex="0" aria-label="The live datapath, scroll sideways to see all of it"></div>
      <div class="wrap"><div class="replay"><div class="stackx"><div class="pipe"></div><p class="lead" data-say aria-live="off"></p><p data-out></p><p>Each instruction has its own color, and lights every wire it is using. Solid wires carry data, dashed ones carry control. The numbers are the real values on those wires, recorded from the processor’s own code running in a simulator. Both programs were written for this page.</p></div><ol class="list" tabindex="0" aria-label="The program"></ol></div></div>`;
    const NAME = ['Fetch', 'Decode', 'Execute', 'Memory', 'Write back'], COL = ['#1f6fb5', '#0b7a5c', '#8a6100', '#b8481a', '#7a45b8', '#54710f', '#b02f69']; let all = null, key = 'fibonacci', c = 21, on = !calm(), light = null;
    const box = $('.pipe', demo), list = $('.list', demo), slide = $('.scrub input', demo), num = $('.scrub b', demo), say = $('[data-say]', demo), out = $('[data-out]', demo), play = $('[data-a=play]', demo), rtl = $('.rtl', demo);
    const at = i => { const R = all[key].rows, r = R[i] || []; return [r[0] ?? -1, r[1] ?? -1, r[2] ?? -1, R[i - 1]?.[2] ?? -1, R[i - 2]?.[2] ?? -1]; };
    const paint = () => { if (!all) return; const d = all[key], r = d.rows[c], s = at(c), drop = r[5], last = d.rows.length - 1;
      box.innerHTML = NAME.map((n, k) => { const i = s[k], t = i < 0 ? 'empty' : d.asm[i], m = k === 2 ? [r[3] && r[4] ? 'both numbers passed forward' : r[3] || r[4] ? `passed forward from ${(r[3] || r[4]) === 1 ? 'the memory step' : 'the write back step'}` : '', drop ? 'branch taken' : ''].filter(Boolean).join(', ') : k < 2 && drop && i >= 0 ? 'thrown away' : k === 4 && r[6] >= 0 ? `X${r[6]} = ${fmt(r[7])}` : ''; return `<div class="${i < 0 ? 'void' : k < 2 && drop ? 'void' : ''}" style="--c:${i < 0 ? '#c6c6c4' : COL[i % 7]}"><h2>${n}</h2><code>${t}</code><small>${m}</small></div>`; }).join('');
      $$('li', list).forEach((li, i) => { const k = s.indexOf(i); li.className = k >= 0 ? 'at' : ''; li.style.borderLeftColor = k >= 0 ? COL[i % 7] : ''; }); const li = list.children[Math.max(0, s[2] >= 0 ? s[2] : s[0])]; if (li) list.scrollTop = li.offsetTop - list.clientHeight / 2;
      num.textContent = c + 1; slide.max = last; slide.value = c; play.textContent = on ? 'Pause' : 'Play'; say.innerHTML = drop ? 'The branch is taken, so the two instructions behind it are <b>thrown away</b>.' : r[3] || r[4] ? 'Execute needs a number that is not saved yet, so it comes <b>straight from a later step</b>.' : 'Each instruction moves one step to the right on every clock cycle.';
      out.innerHTML = c >= d.cycles - 1 ? `Done after <b>${d.cycles} cycles</b> for ${d.instructions} instructions. Memory now holds <b>${d.memory.join(', ')}</b>.` : `This program ${key === 'sort' ? 'sorts 9, 4, 7, 1, 6' : 'works out the first ten Fibonacci numbers'} and leaves the result in memory.`;
      light({ s, r, asm: d.asm, color: i => COL[i % 7], v: Object.fromEntries(all.names.map((n, i) => [n, d.sig[c][i]])) }); };
    const load = (k, from = 0) => { key = k; c = from; list.innerHTML = all[k].asm.map((t, i) => `<li><span>${i}</span>${t}</li>`).join(''); $$('[data-g]', demo).forEach(b => b.classList.toggle('on', b.dataset.g === k)); paint(); };
    demo.onclick = e => { const b = e.target.closest('button'); if (!b || !all) return; const { g, a } = b.dataset, n = all[key].rows.length; if (g) load(g); else if (a === 'play') { on = !on; if (on && c >= n - 1) c = 0; paint(); } else { on = false; c = Math.max(0, Math.min(n - 1, c + (a === 'next' ? 1 : -1))); paint(); } }; slide.oninput = () => { on = false; c = +slide.value; paint(); };
    light = schematic(rtl); const near = inView(demo, bye); json('data/cpu.json?v=37').then(d => { all = d; load(key, 21); }); every(1100, () => { if (on && all && near()) { if (c < all[key].rows.length - 1) c++; else on = false; paint(); } }, bye);
  },
  // ============================================================ FPGA rhythm game
  'rhythm-game'({ page, demo, explore, bye }) {
    let gone = false; bye(() => { gone = true; demo.innerHTML = ''; }); const view = $('[data-view]', page);
    import('./rhythm.js?v=132').then(m => {
      if (gone) return; const game = m.rhythm(demo, bye, calm);
      // the 3D window starts when it comes near
      const io = new IntersectionObserver(([e]) => { if (!e.isIntersecting) return; io.disconnect(); inside(game); }, { rootMargin: '700px 0px' }); io.observe(view); bye(() => io.disconnect());
    });
    async function inside(game) {
      const [F, D] = await Promise.all([import('./fpga.js?v=132'), json('data/fpga.json')]); if (gone) return;
      const model = F.build(D), all = small(); let lights, mini, last = 0;
      const label = (g, what, at) => ({ at, html: `<span class="who"><i style="background:${F.GROUPS[g].color}"></i><b>${F.GROUPS[g].name}</b></span>${all ? '' : `<small>${what}</small>`}` }), [W, H] = model.size, part = g => F.GROUPS[g].parts;
      explore({ id: 'fpga', sets: [1, 5], size: ['The whole game', 'under 1% of the FPGA'], ruler: false, label: 'The rhythm game inside the FPGA, in 3D.', poster: 'img/rhythm.webp?v=37', layout: model, min: 9, layers: F.LAYERS, nameAt: .9, name: (x, p) => x.view.cam.width < 300 ? model.cellAt(...p) : null, view: { ...F.VIEW, die: [-3, -3, W + 3, H + 3] },
        spots: [
          { name: 'Whole game', cam: all ? { x: W * .5, y: H * .5, width: 150, h: 440, az: -88, el: 62 } : { x: W / 2, y: H * .5, width: 452, h: 176, az: -4, el: 56 }, tags: all ? [label(0, '', [40, 130, 1]), label(1, '', [180, 130, 1]), label(2, '', [252, -34, 1]), label(3, '', [306, -34, 1]), label(4, '', [370, 130, 1])] : [label(0, 'Your key presses come in here', [48, 52, 1]), label(1, 'Count until it is time to move', [180, 52, 1]), label(2, 'Four lanes of 16 lights', [254, 52, 1]), label(3, 'Was the press on time?', [347, 14, 1]), label(4, 'Counts, then turns into digits', [374, 99, 1])] },
          { name: 'Buttons', part: part(0), cam: { x: 70, y: 28, width: 150, h: 60, az: -10, el: 50 }, note: 'Two flip-flops line each button up with the clock, and a third makes every press count once. With a keyboard, press D, F, J or K and watch.' },
          { name: 'Timers', part: part(1), cam: { x: 184, y: 30, width: 108, h: 48, az: -14, el: 46 }, note: 'Counters. Each one counts clock cycles until it is time to move the arrows, or to add a new one. Their low bits change too fast to see, so they look half lit.' },
          { name: 'Arrows', part: part(2), hide: [6], cam: { x: 272, y: 24, width: 104, h: 46, az: -12, el: 50 }, note: 'Four lanes of 16 flip-flops, joined here by thin lines. An arrow is one lit cell, and on every move it jumps to the next cell of its lane.' },
          { name: 'Hit check', part: part(3), cam: { x: 301, y: 28, width: 80, h: 44, az: -14, el: 50 }, note: 'It compares your press with the arrows on the red line, and tells the score to go up or down.' },
          { name: 'Score', part: part(4), cam: { x: 340, y: 62, width: 132, h: 78, az: -12, el: 50 }, note: 'The score is one 8-bit number, down on the left. The big block turns it into digits for the display.' },
        ],
        leave(x, s) { if (lights) lights.part = s.part || null; },
        ready(x) {
          lights = new F.Lights(x.view, model); game.watch(x.root); const cv = document.createElement('canvas'); cv.className = 'mini'; cv.setAttribute('aria-hidden', 'true'); x.root.querySelector('.stage').append(cv); mini = game.board(cv); mini.size(); x.tags(x.o.spots[0].tags); x.cutTags = true; game.see(g => lights.see(g));
          x.live = dt => { const n = game.g.n; lights.draw(game.g, dt, game.speed); mini.size(); mini.draw(); const go = n !== last; last = n; return go || !!lights.moving; };
        } });
    }
  },
  // ============================================================ plant monitor
  'plant-monitor'({ demo, bye }) { let gone = false; bye(() => { gone = true; demo.innerHTML = ''; }); import('./plant.js?v=132').then(m => { if (!gone) m.plant(demo, bye, calm); }); },
  // ============================================================ clock generator
  'clock-generator'({ page, demo, explore, bye }) {
    demo.innerHTML = `<div class="wrap clkpanel"><div class="stackx"><h2>Make the ring longer</h2><div class="acts" role="group" aria-label="Inverters to add">${[2, 4, 8, 16].map((n, i) => `<button type="button" aria-pressed="false" data-b="${i}">Add ${n}</button>`).join('')}</div><p>The light is the signal going round the ring, slowed down more than 500 million times.</p></div>
      <div class="stackx"><p class="big" aria-live="polite"></p><p data-ring></p></div></div>`;
    let code = 0, ring = null, T = null, ex, redraw = null; const chart = $('[data-chart=periods]', page), b = $$('[data-b]', demo);
    const paint = () => { b.forEach((e, i) => { const on = code >> i & 1; e.setAttribute('aria-pressed', !!on); e.classList.toggle('on', !!on); }); if (ring && ring.code !== code) { ring.set(code); ex.draw(); } $('[data-ring]', demo).textContent = `Setting ${code} of 15, with ${11 + 2 * code} gates in the ring, 2 of them added by the tool`; if (!T) return; const p = T[code] / 1000; $('.big', demo).textContent = `${p.toFixed(3)} ns per cycle, ${fmt(1000 / p)} MHz`; redraw?.(); };
    const draw = W => { const d = (W - 40) / 16, g = Math.min(12, d * .25), X = i => 36 + i * d, Y = v => 250 - v * 23, tiny = W < 480;
      chart.innerHTML = svg(W, 322, 'Clock period for each of the 16 settings, from 4.479 ns to 9.814 ns in even steps.', [0, 5, 10].map(v => `<path d="M30 ${Y(v)}H${W}" stroke="var(--line)"/>` + text(22, Y(v) + 5, v, 'end')).join('') + text(0, -8, 'ns per cycle') + until(16).map(i => { const v = T[i] / 1000, on = i === code; return `<g data-c="${i}" style="cursor:pointer"><rect x="${X(i)}" y="0" width="${d}" height="280" fill="transparent"/><rect x="${X(i) + g / 2}" y="${Y(v)}" width="${d - g}" height="${250 - Y(v)}" rx="1" fill="${on ? 'var(--second)' : 'var(--accent)'}"/>${on || i === 0 || i === 15 ? text(X(i) + d / 2, Y(v) - 8, tiny ? v.toFixed(1) : v.toFixed(2), 'middle', 'class="halo"') : ''}${tiny && i % 3 ? '' : text(X(i) + d / 2, 270, i, 'middle')}</g>`; }).join('') + text(36 + 8 * d, 294, 'Setting', 'middle'), 22); };
    demo.onclick = e => { const i = e.target.closest('[data-b]')?.dataset.b; if (i !== undefined) { code ^= 1 << i; paint(); } }; chart.onclick = e => { const i = e.target.closest('[data-c]')?.dataset.c; if (i !== undefined) { code = +i; paint(); } };
    json('data/clkperiods.json').then(p => { T = p; redraw = fit(chart, draw, bye); paint(); });
    ex = explore({ id: 'clk', sets: [3, 1], size: ['Whole block', '100 × 100 µm'], label: 'The clock generator in 3D.', poster: 'img/clk.webp?v=132', url: 'data/clkgen.txt', bytes: 13796, extra: 'data/clkgen.json', photo: PHOTO, min: .8, layers: SKY, view: { slab: 6, silicon: '#4a4a4a', die: [-1, -1, 101, 101] },
      spots: [{ name: 'The ring', cam: { x: 87, y: 19, width: 46, h: 43, az: -30, el: 50 }, hide: [0, 1, 2] }, { name: 'Whole block', cam: { x: 50, y: 42, width: 137, h: 116, az: -30, el: 46, sy: .065 } }, { name: 'One inverter', cam: { x: 94.07, y: 4.1, width: 5.8, h: 4.7, az: -28, el: 42, sy: -.03 }, only: { cells: /^clkinv/, rects: [[93.38, 2.72, 1.38, 2.72]] }, cut: [93.3, 2.6, 94.84, 5.56], tags: [{ at: [94.07, 5.5, 1.75], html: '<b>Power</b>' }, { at: [94.82, 2.55, .75], html: '<b>GND</b>' }, { at: [93.5, 3.5, .95], html: '<b>In</b>' }, { at: [94.06, 4.55, 1.1], html: '<b>Out</b>' }] }, { name: 'Layers apart', cam: { x: 85, y: 16, width: 58, h: 60, az: -32, el: 24 }, lift: 1, cut: [70, 0, 100, 32], where: ['circuit', 100, 100] }],
      ready(x, d) { ring = new Ring(x.view, d); ring.set(code); const mid = r => [r[0] + r[2] / 2, r[1] + r[3], 2.4]; x.o.spots[0].tags = [{ at: mid(d.ring[0][0]), html: 'Start' }, ...d.ring.slice(13).map(q => ({ at: mid(q[0]), html: 'Added by the tool' }))]; x.tags(x.o.spots[0].tags); x.cutTags = true; x.live = dt => { const w = x.view.cam.width, l = x.view.lines.ring; l.hidden = w < 12 || x.lift > .2; return ring.settle(calm() ? dt * .25 : dt); }; } });
    paint();
  },
  // ============================================================ amplifier
  amplifier({ page, explore, bye }) {
    const layout = otaModel(), { CX, W, H, P, F, unit, R1, R2, hi } = layout.spot, metal = until(4), sketch = 'This layout was not drawn by hand. It is a sketch, generated later with a Claude agent from the real transistor and resistor sizes.';
    explore({ id: 'ota', sets: [2, 4, 1], label: 'A sketch in 3D of the five-transistor amplifier laid out as a chip.', size: ['Whole sketch', '33 × 26 µm'], poster: 'img/ota.webp?v=132', layout, photo: ANALOG, from: 'Drawn from a sketch, not a finished layout', min: 1.2, layers: FREE, view: { analog: [.20, .23, .17, .03], slab: 1.3, silicon: '#4a4a4a', die: [-.4, -.4, W + .4, H + .4] },
      spots: [{ name: 'Whole circuit', cam: { x: W / 2, y: 11.6, width: 42.5, h: 31.9, az: -26, el: 48, sy: .06 }, note: sketch, tags: [{ at: [CX, 19.3, 1], html: '<b>Current mirror</b>' }, { at: [CX, 13.3, 1], html: '<b>Input pair</b>' }, { at: [CX, 5.8, 1], html: '<b>Current source</b>' }, { at: [R1, 11.6, .5], html: '<b>Feedback resistors</b>' }, { at: [13, 25, 2], html: '1.5 V' }, { at: [2.4, 2.6, 2], html: 'GND' }, { at: [W - .6, 22.9, 1.5], html: 'Output' }, { at: [R1, .6, 1.1], html: 'Input' }] },
        { name: 'Just the transistors', cam: { x: CX, y: 12, width: 27, h: 21, az: -20, el: 52 }, hide: [...metal, 4], tags: [{ at: [CX, 19.5, .2], html: '<b>Current mirror</b>' }, { at: [CX, 13.4, .2], html: '<b>Input pair</b>' }, { at: [CX, 6, .2], html: '<b>Current source</b>' }, { at: [R1, 11.6, .2], html: 'Resistors' }] },
        { name: 'Input pair', cam: { x: CX, y: 13.4, width: 17, h: 11.5, az: -22, el: 44 }, note: 'The two input transistors, M1 and M2 in the schematic, are split into 24 fingers each and mixed together, so uneven silicon hits both the same. They sit in a well of their own, tied to their sources as in the schematic.', tags: [] },
        { name: 'Finger by finger', cam: { x: unit(9.5), y: P + .55, width: 3, h: 1.9, az: -16, el: 46 }, hide: metal, note: 'The two input transistors take turns: M1, M2, M2, M1, over and over. Dark red is the poly, blue brings the current in and out.', tags: [8, 9, 10, 11].map(k => ({ at: [unit(k), P + .9, .5], html: `<b>${k % 4 % 3 ? 'M2' : 'M1'}</b>` })) },
        { name: 'Current mirror', cam: { x: CX, y: 19.9, width: 10.5, h: 6.4, az: -20, el: 46 }, note: 'The two mirror transistors, M3 and M4 in the schematic, sit in the middle of a row of dummies that never switch on. They only keep the surroundings the same.', tags: [] },
        { name: 'Resistors', cam: { x: 24.9, y: 12.2, width: 31, h: 23, az: -20, el: 50 }, note: 'R2 is 22 strips in a row, each the same as R1, so the ratio holds even if every strip comes out a little off.', tags: [{ at: [R1, hi + .5, .6], html: '<b>R1</b>, the middle strip' }, { at: [R2, 12, .5], html: '<b>R2</b>, half' }, { at: [2 * R1 - R2, 9, .5], html: 'other half' }] },
        { name: 'Layers apart', cam: { x: W / 2, y: H / 2, width: 46, h: 45.5, az: -28, el: 26, sy: .075 }, lift: 1, cut: [-.4, -.4, W + .4, H + .4] }],
      ready(x) { x.view.dim = .84; const s = x.o.spots[0]; x.tags(s.tags); x.cutTags = true; x.place(s); } });
    const chart = $('[data-chart=bode]', page); fit(chart, W => {
      const X = f => 34 + Math.log10(f) / 3 * (W - 44), Y = g => 24 + (Math.log10(20) - Math.log10(g)) / Math.log10(40) * 250, curve = (A, f0) => 'M' + until(121).map(i => { const f = 10 ** (i / 40), g = A / Math.hypot(1, f / f0); return g < .5 ? null : `${X(f).toFixed(1)} ${Y(g).toFixed(1)}`; }).filter(Boolean).join('L');
      const dot = (f, g, c, t, dx = 10, dy = -9, a = 'start') => `<circle cx="${X(f)}" cy="${Y(g)}" r="5" fill="var(--${c})" stroke="var(--bg)" stroke-width="2"/>` + (t ? text(X(f) + dx, Y(g) + dy, t, a, 'style="fill:var(--ink)"') : '');
      chart.innerHTML = svg(W, 322, 'Gain against frequency. Alone the amplifier has a gain of 10.2 up to 60 MHz. With feedback it has 7.19 up to 91.4 MHz and 4.85 at 100 MHz.', [1, 2, 5, 10, 20].map(g => `<path d="M30 ${Y(g)}H${W - 6}" stroke="var(--line)"/>` + text(22, Y(g) + 5, g, 'end')).join('') + [[1, '1 MHz'], [10, '10 MHz'], [100, '100 MHz'], [1000, '1 GHz']].map(([f, t], i) => `<path d="M${X(f)} 24V274" stroke="var(--line)"/>` + text(X(f), 298, t, i === 0 ? 'start' : i === 3 ? 'end' : 'middle')).join('') + text(0, 4, 'Gain, V/V') + `<path d="${curve(10.2, 60)}" fill="none" stroke="var(--second)" stroke-width="2.5"/><path d="${curve(7.19, 91.4)}" fill="none" stroke="var(--accent)" stroke-width="2.5"/>` + dot(1.6, 10.2, 'second', '10.2') + dot(60, 7.25, 'second') + dot(612, 1, 'second', '612 MHz', -10, 18, 'end') + dot(1.6, 7.19, 'accent', '7.19', 10, 20) + dot(91.4, 5.08, 'accent') + dot(100, 4.85, 'accent', '4.85 at 100 MHz', W < 480 ? -14 : 14, W < 480 ? 22 : -4, W < 480 ? 'end' : 'start'), 14); }, bye);
  },
};
// 13 rows of 16 lights, drawn as numbers
const art = s => s.trim().split('\n').map(r => parseInt(r.trim().replace(/#/g, 1).replace(/\./g, 0), 2));
const DRAW = { UW: art(`
................
................
##..##.##.....##
##..##.##.....##
##..##.##.....##
##..##.##..#..##
##..##.##.###.##
##..##.##.###.##
##..##.####.####
######.###...###
.####..##.....##
................
................`), AP: art(`
................
................
..###...######..
.#####..#######.
##...##.##...##.
##...##.##...##.
##...##.#######.
#######.######..
#######.##......
##...##.##......
##...##.##......
................
................`) };
