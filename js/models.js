// models.js: the amplifier, drawn the way an analog layout is drawn.
// The transistor sizes, the number of copies and the resistor values come from the simulated circuit.
// Where the parts sit and how the wires run is only a sketch, because this circuit was never laid out.

export class Boxes {                             // looks like a chip layout to the 3D view
  constructor(size, layers, list, parts) {
    this.size = size; this.layers = layers; this.unit = 1; this.tile = size[0]; this.nt = 1; this.cells = []; this.parts = parts; this.reach = Array(4).fill(Math.max(...size)); // one tile holds it all, so nothing is left out at the edge of the picture
    this.index = Object.fromEntries(layers.map((l, i) => [l[0], i])); this.list = list.map(b => [this.index[b[0]], ...b.slice(1)]);
  }
  expand(t, kind, keep) {
    const nl = this.layers.length, use = kind === 'wires' ? this.list.filter(b => keep(b[0])).sort((a, b) => b[0] - a[0]) : [], data = new Float32Array(use.length * 5), range = Array.from({ length: nl }, () => [0, 0]);
    use.forEach((b, i) => { data.set([b[1], b[2], b[3], b[4], b[0]], i * 5); if (!range[b[0]][1]++) range[b[0]][0] = i; });
    let at = use.length; for (let l = 0; l < nl; l++) if (!range[l][1]) range[l][0] = at; else at = range[l][0];
    return { data, n: use.length, range };
  }
  cellAt(x, y) { return this.parts.find(p => x >= p.x0 && x <= p.x1 && y >= p.y0 && y <= p.y1) || null; }
}

const LAYERS = [['pwell', -.02, 0], ['nwell', -.02, 0], ['ndiff', 0, .04], ['pdiff', 0, .04], ['poly', .05, .135], ['cont', .04, .37], ['m1', .37, .5], ['via1', .5, .62], ['m2', .62, .76], ['via2', .76, .88], ['m3', .88, 1.02], ['via3', 1.02, 1.14], ['m4', 1.14, 1.42], ['via4', 1.42, 1.71], ['m5', 1.71, 1.99]];
const ABOUT = {
  M1: ['M1, input transistor', '12 × 9.25 µm wide, 80 nm long, 849 µA, gm 9.09 mS'], M2: ['M2, input transistor', '12 × 9.25 µm wide, 80 nm long, 789 µA, gm 8.75 mS'],
  M3: ['M3, current mirror', '6.2 µm wide, 75 nm long, 849 µA, gm 3.40 mS'], M4: ['M4, current mirror, output side', '5.85 µm wide, 75 nm long, 790 µA, gm 3.17 mS'],
  M5: ['M5, current source for the pair', '13 × 10 µm wide, 130 nm long, 1,640 µA, gm 25.3 mS'], M6: ['M6, sets the current in M5', '1 µm wide, 130 nm long, 10 µA, gm 0.142 mS'],
  R1: ['R1, 5 kΩ', 'one strip, in the middle'], R2: ['R2, 110 kΩ', '22 strips in a row, each the same as R1'] };

export function otaModel() {                     // everything in um. CX is the line the transistors mirror around
  const W = 33.05, H = 26.1, CX = 8.6, SD = .16, b = [], parts = [], until = n => Array.from({ length: n }, (_, i) => i);
  const add = (layer, net, x0, y0, x1, y1) => b.push([layer, x0, y0, x1, y1, net]), up = (layer, net, x, w, y0, y1) => add(layer, net, x - w / 2, y0, x + w / 2, y1);
  const dots = (layer, net, x0, y0, x1, y1, s, p) => {                 // as many contacts as fit, centred
    const n = Math.max(1, Math.floor((x1 - x0 - s) / p + 1.001)), m = Math.max(1, Math.floor((y1 - y0 - s) / p + 1.001)), ox = (x0 + x1 - (n - 1) * p - s) / 2, oy = (y0 + y1 - (m - 1) * p - s) / 2;
    for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) add(layer, net, ox + i * p, oy + j * p, ox + i * p + s, oy + j * p + s);
  };
  const contacts = (net, x0, y0, x1, y1) => dots('cont', net, x0, y0, x1, y1, .065, .14);
  const bundle = (layer, net, x0, y0, x1, y1) => add(layer, net, x0, y0, x1, y1); // analog wires are wide and solid, so they carry the current without losing voltage
  const tall = (layer, net, x, w, y0, y1) => bundle(layer, net, x - w / 2, y0, x + w / 2, y1);

  // A row of transistors that share their silicon. nets: what each strip of silicon between the gates connects to.
  // gates: [net, width, side the gate comes out on (-1 below, 1 above), name]
  const row = (cx, y, L, kind, nets, gates) => {
    const n = gates.length, all = n * L + nets.length * SD, x = cx - all / 2, gate = i => x + (i + 1) * SD + i * L, strip = i => x + i * (SD + L) + SD / 2;
    for (let i = 0, j; i < n; i = j + 1) { for (j = i; j + 1 < n && gates[j + 1][1] === gates[i][1];) j++; add(kind, null, i ? gate(i) - SD / 2 : x, y, j + 1 < n ? gate(j) + L + SD / 2 : x + all, y + gates[i][1]); }
    nets.forEach((net, i) => { const h = Math.min(gates[Math.max(0, i - 1)][1], gates[Math.min(n - 1, i)][1]); up('m1', net, strip(i), .1, y, y + h); contacts(net, strip(i) - .04, y + .03, strip(i) + .04, y + h - .03); });
    for (let i = 0, j; i < n; i = j + 1) {                              // neighbours on the same net share a bar of poly
      const [net, w, side] = gates[i]; for (j = i; j + 1 < n && gates[j + 1][0] === net && gates[j + 1][2] === side;) j++;
      for (let k = i; k <= j; k++) add('poly', net, gate(k), y - (side < 0 ? .22 : .1), gate(k) + L, y + gates[k][1] + (side > 0 ? .22 : .1));
      const y0 = side < 0 ? y - .36 : y + w + .22; add('poly', net, gate(i), y0, gate(j) + L, y0 + .14); add('m1', net, gate(i), y0, gate(j) + L, y0 + .14); contacts(net, gate(i) + .01, y0 + .03, gate(j) + L - .01, y0 + .11);
    }
    gates.forEach(([, w, , name], i) => { if (name) parts.push({ text: ABOUT[name][0], name: ABOUT[name][1], x0: gate(i) - SD / 2, x1: gate(i) + L + SD / 2, y0: y - .4, y1: y + w + .4 }); });
    return { x0: x, x1: x + all, gate, strip, last: nets.length - 1 };
  };
  const tap = (kind, net, x0, y0, x1, y1) => { add(kind, null, x0, y0, x1, y1); add('m1', net, x0, y0, x1, y1); contacts(net, x0 + .05, y0 + .05, x1 - .05, y1 - .05); };
  const ring = (kind, net, x0, y0, x1, y1, w) => {                     // a guard ring: silicon, two rows of contacts and metal, all the way round
    for (const q of [[x0, y0, x1, y0 + w], [x0, y1 - w, x1, y1], [x0, y0 + w, x0 + w, y1 - w], [x1 - w, y0 + w, x1, y1 - w]]) tap(kind, net, ...q);
  };
  const L0 = CX - 7.21, R0 = CX + 7.21, G = .36, both = [-1, 1], off = (net, w, side) => [net, w, side]; // off: a dummy finger, always switched off

  // M5: 13 copies of 10 um, each folded into two fingers. M6 on its left, and a dummy twin of M6 on its right so both sides look alike
  const T = 4.22, m5 = row(CX, T, .13, 'ndiff', ['gnd', 'gnd', ...until(13).flatMap(() => ['gnd', 'tail']), 'gnd', 'gnd', 'gnd'], [off('gnd', 5, 1), off('gnd', 5, 1), ...until(26).map(() => ['bias', 5, -1, 'M5']), off('gnd', 5, 1), off('gnd', 5, 1)]), one = off('gnd', 1, 1);
  const m6 = row(CX - 5.72, T, .13, 'ndiff', ['gnd', 'gnd', 'gnd', 'bias', 'gnd', 'gnd'], [one, one, ['bias', 1, -1, 'M6'], one, one]), twin = row(CX + 5.72, T, .13, 'ndiff', until(6).map(() => 'gnd'), until(5).map(() => one));
  ring('pdiff', 'gnd', L0, 3.2, R0, 9.91, G); add('m1', 'bias', m6.gate(2), T - .36, m5.gate(27) + .13, T - .22); up('m1', 'bias', m6.strip(3), .1, T - .36, T);
  for (const i of [0, 1, 2, 4, 5]) up('m1', 'gnd', m6.strip(i), .1, T + 1, T + 1.36); for (const i of until(6)) up('m1', 'gnd', twin.strip(i), .1, T + 1, T + 1.36); add('m1', 'gnd', L0 + G, T + 1.22, m6.strip(5) + .05, T + 1.36); add('m1', 'gnd', twin.strip(0) - .05, T + 1.22, R0 - G, T + 1.36);
  for (const i of [0, 1, m5.last - 1, m5.last]) up('m1', 'gnd', m5.strip(i), .1, T + 5, 9.55);
  for (const s of both) for (const k of [0, 1, 2]) { const x = CX + s * (5.16 + k * .56); tap('pdiff', 'gnd', x - .15, 6.1, x + .15, 9.2); up('m1', 'gnd', x, .2, 9.2, 9.55); } // spare room goes to more ground contacts
  until(5).forEach(i => bundle('m2', i % 2 ? 'tail' : 'gnd', m5.x0, T + .41 + i * .92, m5.x1, T + .91 + i * .92));

  // M1 and M2: 12 copies each, folded in two and laid out M1 M2 M2 M1, so any slope across the chip hits both the same.
  // In the schematic their bodies are tied to their sources, not to ground, so they sit in a well of their own:
  // a ring on the tail net inside, and a ring of n-well on the supply around it, which joins the well of M3 and M4
  const P = 11.82, F = 4.625, order = until(24).map(i => [0, 1, 1, 0][i % 4]), idle = off('tail', F, -1);
  const pair = row(CX, P, .08, 'ndiff', ['tail', 'tail', ...order.flatMap(k => ['tail', k ? 'out' : 'x']), 'tail', 'tail', 'tail'], [idle, idle, ...order.flatMap(k => { const g = k ? ['fb', F, 1, 'M2'] : ['ref', F, -1, 'M1']; return [g, g]; }), idle, idle]);
  const p0 = pair.gate(2), p1 = pair.gate(49) + .08; ring('pdiff', 'tail', L0, 10.8, R0, 17.465, G); add('m1', 'ref', p0, P - .36, p1, P - .22); add('m1', 'fb', p0, P + F + .22, p1, P + F + .36);
  for (const i of [0, 1, pair.last - 1, pair.last]) up('m1', 'tail', pair.strip(i), .1, 11.16, 17.1);
  for (const q of [[L0 - .72, 10.08, R0 + .72, 10.66], [L0 - .72, 17.6, R0 + .72, 18.2], [L0 - .72, 10.66, L0 - .14, 17.6], [R0 + .14, 10.66, R0 + .72, 17.6]]) add('nwell', null, ...q);
  ring('ndiff', 'vdd', L0 - .58, 10.22, R0 + .58, 18.06, .3); for (const s of both) up('m1', 'vdd', CX + s * 5.5, .5, 18.06, 18.5);
  ['tail', 'x', 'tail', 'out', 'tail'].forEach((net, i) => { const e = net === 'tail' ? .61 : .13; bundle('m2', net, p0 - e, P + .37 + i * .86, p1 + e, P + .81 + i * .86); });

  // M3 and M4: M3 M4 M4 M3, in a well of their own, with dummies on both sides to keep them away from its edge
  const Q = 19.46, D = 10, quiet = until(D).map(() => off('vdd', 1.55, -1)), rail = until(D).map(() => 'vdd');
  const mirror = row(CX, Q, .075, 'pdiff', [...rail, ...[0, 1, 1, 0].flatMap(k => ['vdd', k ? 'out' : 'x']), 'vdd', ...rail], [...quiet, ...[0, 1, 1, 0].flatMap(k => { const g = k ? ['x', 1.4625, -1, 'M4'] : ['x', 1.55, -1, 'M3']; return [g, g]; }), ...quiet]), q0 = mirror.gate(D), q1 = mirror.gate(D + 7) + .075;
  add('pwell', null, L0 - .14, 10.66, R0 + .14, 17.6); add('pwell', null, L0 - .14, 3.06, R0 + .14, 10.05); // the current source, and the input pair in its own well
  add('nwell', null, L0 - .3, 18.2, R0 + .3, 21.95); ring('ndiff', 'vdd', L0, 18.5, R0, 21.65, .32);
  for (const i of [...until(D), ...until(D).map(k => mirror.last - k)]) up('m1', 'vdd', mirror.strip(i), .1, i % 2 ? 18.82 : Q, i % 2 ? Q : 21.33);
  for (const s of both) for (const k of [0, 1, 2, 3, 4]) { const x = CX + s * (4.02 + k * .56); tap('ndiff', 'vdd', x - .15, 19.1, x + .15, 21.05); up('m1', 'vdd', x, .2, 18.82, 21.33); }
  add('m2', 'x', CX - 3.03, Q + .14, q1 + .13, Q + .34); add('m2', 'out', q0 - .13, Q + .64, CX + 3.03, Q + .84); add('m2', 'vdd', mirror.x0, Q + 1.14, mirror.x1, Q + 1.34); add('m2', 'x', CX - 3.03, Q - .42, q1, Q - .16);

  // The resistors: 23 equal strips of 5 kilohm, and a dummy at each end. R1 is the middle one, R2 is the other 22 in a row
  const step = .54, wide = .32, at = i => 18.25 + i * step, lo = 4.35, hi = 20.5, end = .42, chain = until(25).filter(i => i && i < 24 && i !== 12), node = k => k === 0 ? 'out' : k === 22 ? 'fb' : 'r' + k, ends = { 0: ['gnd', 'gnd'], 12: ['in', 'fb'], 24: ['gnd', 'gnd'] };
  chain.forEach((s, k) => { ends[s] = k % 2 ? [node(k), node(k + 1)] : [node(k + 1), node(k)]; });          // [bottom, top]
  for (const i of until(25)) {
    const x = at(i); add('poly', null, x, lo, x + wide, hi); if (i && i < 24) { const a = ABOUT[i === 12 ? 'R1' : 'R2']; parts.push({ text: a[0], name: a[1], x0: x - .11, x1: x + wide + .11, y0: lo, y1: hi }); }
    ends[i].forEach((net, t) => { const y = t ? hi - end : lo; add('m1', net, x, y, ends[i + 1]?.[t] === net ? x + step : x + wide, y + end); contacts(net, x + .03, y + .03, x + wide - .03, y + end - .03); });
  }
  const r0 = 17.5, r1 = at(24) + wide + .75; ring('pdiff', 'gnd', r0, 3.2, r1, 21.65, G); add('pwell', null, r0 - .14, 3.06, r1 + .14, 21.79); for (const y of [lo, hi - end]) { add('m1', 'gnd', r0 + G, y, at(0), y + end); add('m1', 'gnd', at(24) + wide, y, r1 - G, y + end); }
  bundle('m2', 'r11', at(11), lo, at(13) + wide, lo + end); for (const i of [12, 23]) add('m1', 'fb', at(i), hi, at(i) + wide, 20.99); add('m1', 'in', at(12), 3.82, at(12) + wide, lo); add('m2', 'in', at(12) - .1, 3.82, at(12) + wide + .1, 4.1); add('m2', 'out', at(1), hi - end, at(1) + wide, hi);

  // Wires between the blocks, the same on both sides of the middle line
  for (const x of [-4, -1.6, 1.6, 4]) tall('m3', 'tail', CX + x, .74, T + 1.27, P + 4.3);
  for (const x of [-2.8, 0, 2.8]) { tall('m3', 'gnd', CX + x, .74, 1, T + 4.65); up('m2', 'gnd', CX + x, .74, 3.23, 3.53); up('m4', 'gnd', CX + x, .9, 1, 2.6); }
  for (const x of [-.6, .6, -5.14, 5.14]) { tall('m3', 'vdd', CX + x, .46, Math.abs(x) < 1 ? Q + 1.1 : 21.34, 25); up('m2', 'vdd', CX + x, .5, 21.36, 21.62); up('m4', 'vdd', CX + x, .7, 23.4, 25); }
  tall('m3', 'x', CX - 2.8, .46, P + 1.2, Q + .4); tall('m3', 'out', CX + 2.8, .46, P + 2.9, 22.97); bundle('m4', 'out', CX + 2.4, 21.95, W, 22.97); up('m3', 'out', at(1) + wide / 2, wide, hi - end, 22.97);
  add('m2', 'ref', 0, P - .42, p1, P - .16); add('m2', 'bias', 0, T - .42, m6.strip(3) + .3, T - .16); add('m2', 'fb', p0, P + F + .16, 16.88, P + F + .42); tall('m3', 'fb', 16.65, .46, P + F + .16, 20.99); add('m2', 'fb', 16.42, 20.73, at(23) + wide, 20.99); tall('m3', 'in', at(12) + wide / 2, .46, 0, 4.1);
  bundle('m5', 'gnd', 0, 1, W, 2.6); bundle('m5', 'vdd', 0, 23.4, W, 25);
  ring('pdiff', 'gnd', 0, 0, W, H, .42); for (const s of both) { up('m1', 'gnd', CX + s * 5.5, .5, .42, 3.2); } add('m1', 'gnd', R0, 6.3, r0, 6.8); for (const y of [7, 15]) add('m1', 'gnd', r1, y, W - .42, y + .5);

  // Join wires of the same net wherever they cross
  for (const [low, via, high, s, p] of [['m1', 'via1', 'm2', .07, .15], ['m2', 'via2', 'm3', .07, .15], ['m3', 'via3', 'm4', .14, .28], ['m4', 'via4', 'm5', .14, .28]]) {
    const A = b.filter(q => q[0] === low), found = [], done = [];
    for (const h of b.filter(q => q[0] === high)) for (const l of A) if (l[5] === h[5]) { const q = [Math.max(l[1], h[1]), Math.max(l[2], h[2]), Math.min(l[3], h[3]), Math.min(l[4], h[4]), l[5]]; if (Math.min(q[2] - q[0], q[3] - q[1]) > s + .02) found.push(q); }
    for (const q of found.sort((p, r) => (r[2] - r[0]) * (r[3] - r[1]) - (p[2] - p[0]) * (p[3] - p[1]))) if (!done.some(d => q[0] < d[2] - .01 && d[0] < q[2] - .01 && q[1] < d[3] - .01 && d[1] < q[3] - .01)) { done.push(q); dots(via, q[4], q[0] + .01, q[1] + .01, q[2] - .01, q[3] - .01, s, p); }
  }
  const model = new Boxes([W, H], LAYERS, b, parts);
  model.spot = { CX, W, H, pair: P + F / 2, tail: T + 2.5, mirror: Q + .8, P, F, unit: k => (pair.strip(2 + 2 * k) + pair.strip(4 + 2 * k)) / 2, R1: at(12) + wide / 2, R2: at(6) + wide / 2, m6: CX - 5.72, hi, lo }; return model;
}
