// models.js: two 3D drawings made from plain boxes, for the projects that have no chip layout (the processor and the amplifier).

export class Boxes {                             // looks like a chip layout to the 3D view
  constructor(size, layers, list, parts) {
    this.size = size; this.layers = layers; this.unit = 1; this.tile = size[0]; this.nt = 1; this.cells = []; this.parts = parts;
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

// ---------------------------------------------------------------- the processor: five stages in a row
export const CPU = { S: 3, P: 7.5, X0: 5.4, Y0: 6.9 };
export function cpuModel() {
  const { S, P, X0, Y0 } = CPU, b = [], box = (n, x0, y0, x1, y1) => b.push([n, X0 + x0 * S, Y0 + y0 * S, X0 + x1 * S, Y0 + y1 * S]), p = 2.5;
  const layers = [['line', .3, .52], ['stage', .15, 1.35], ['bus', .55, .78], ['reg', .06, 2.6], ['post1', 1.35, 3.9], ['post2', 1.35, 5.4], ['beam1', 3.9, 4.1], ['beam2', 5.4, 5.6], ['taps', 1.35, 1.6]];
  const parts = [], say = ['Fetch: read the next instruction', 'Decode: read the registers', 'Execute: add, subtract, decide branches', 'Memory: load or store', 'Write back: save the result'];
  for (let i = 0; i < 5; i++) { box('stage', i * p - .72, -1.05, i * p + .72, 1.05); parts.push({ text: say[i], x0: X0 + (i * p - .72) * S, x1: X0 + (i * p + .72) * S, y0: Y0 - 1.05 * S, y1: Y0 + 1.05 * S }); }
  for (let i = 0; i < 4; i++) {
    box('reg', i * p + p / 2 - .075, -1.25, i * p + p / 2 + .075, 1.25);
    for (let k = 0; k < 12; k++) { const y = -.88 + k * .16; box('bus', i * p + .72, y - .035, i * p + p / 2 - .075, y + .035); box('bus', i * p + p / 2 + .075, y - .035, (i + 1) * p - .72, y + .035); }
  }
  for (const [n, from, y0] of [['1', 2.5, .62], ['2', 3.5, .18]]) for (let k = 0; k < 3; k++) { const x1 = from * p, x0 = 2 * p - .3 + k * .13 + (n === '2' ? -.12 : 0), y = y0 + k * .11; box('post' + n, x0 - .026, y - .026, x0 + .026, y + .026); box('post' + n, x1 - .026, y - .026, x1 + .026, y + .026); box('beam' + n, x0 - .026, y - .026, x1 + .026, y + .026); }
  for (const d of [0, .13]) { box('line', 2 * p - .3 + d - .028, -1.62 - d, 2 * p - .3 + d + .028, -1.05); box('line', -.2 - d, -1.65 - d, 2 * p - .3 + d + .028, -1.59 - d); box('line', -.2 - d - .028, -1.65 - d, -.2 - d + .028, -1.05); }
  return new Boxes([p * 4 * S + 2 * X0, 2 * Y0], layers, b, parts);
}
export const cpuPalette = { line: ['#27b088', 1], stage: ['#2380a6', 1], bus: ['#d8652c', 1], reg: ['#a9b4b6', 1], post1: ['#d09a28', 1], post2: ['#d09a28', 1], beam1: ['#d09a28', 1], beam2: ['#d09a28', 1], taps: ['#d09a28', 1] };

// ---------------------------------------------------------------- the amplifier: five transistors and their bias
export const OTA = [ // name, x, y, width, length (nm), kind, job, current, gm
  ['M1', -2.2, 0, 9.25, 80, 'n', 'Input transistor', '849 µA', '9.09 mS'], ['M2', 2.2, 0, 9.25, 80, 'n', 'Input transistor', '789 µA', '8.75 mS'],
  ['M3', -2.2, 2.3, 6.2, 75, 'p', 'Current mirror', '849 µA', '3.40 mS'], ['M4', 2.2, 2.3, 5.85, 75, 'p', 'Current mirror, output side', '790 µA', '3.17 mS'],
  ['M5', 0, -2.3, 10, 130, 'n', 'Current source for the pair', '1,640 µA', '25.3 mS'], ['M6', -3.9, -2.3, 1, 130, 'n', 'Sets the current in M5', '10 µA', '0.142 mS']];
export const OTAC = { S: 3.4, X0: 18.2, Y0: 12.6 };
export function otaModel() {
  const { S, X0, Y0 } = OTAC, b = [], box = (n, x0, y0, x1, y1) => b.push([n, X0 + x0 * S, Y0 + y0 * S, X0 + x1 * S, Y0 + y1 * S]), k = .34, parts = [];
  const layers = [['nsi', 0, .22], ['psi', 0, .22], ['gate', .28, .72], ['pin', .2, 1.2], ['wire1', 1.2, 1.6], ['pin2', 1.6, 2.1], ['wire2', 2.1, 2.5], ['rail', 2.1, 2.5], ['pin3', .72, 2.9], ['wire3', 2.9, 3.25], ['out', 2.1, 2.5]];
  for (const [n, x, y, w, l, t, job, i, gm] of OTA) {
    const h = w * k / 2, L = l / 1000 * 6 * k; box(t === 'n' ? 'nsi' : 'psi', x - h, y - .42, x + h, y + .42); box('gate', x - h - .16, y - L / 2, x + h + .16, y + L / 2);
    const m = Math.max(1, Math.floor(w * k / .22)); for (let q = 0; q < m; q++) for (const s of [-1, 1]) { const a = x - h + (q + .5) * 2 * h / m; box('pin', a - .035, y + s * .27 - .035, a + .035, y + s * .27 + .035); }
    for (const s of [-1, 1]) box('wire1', x - h - .03, y + s * .27 - .075, x + h + .03, y + s * .27 + .075);
    parts.push({ text: `${n}: ${job}`, name: `${w} µm wide, ${l} nm long, ${i}, gm ${gm}`, x0: X0 + (x - h - .2) * S, x1: X0 + (x + h + .2) * S, y0: Y0 + (y - .5) * S, y1: Y0 + (y + .5) * S });
  }
  const run = (n, pts, r = .055) => { for (let i = 1; i < pts.length; i++) { const [a, c] = [pts[i - 1], pts[i]]; box(n, Math.min(a[0], c[0]) - r, Math.min(a[1], c[1]) - r, Math.max(a[0], c[0]) + r, Math.max(a[1], c[1]) + r); } }, pin = (n, x, y, r = .05) => box(n, x - r, y - r, x + r, y + r);
  run('rail', [[-3.0, 3.2], [3.0, 3.2]], .1); run('rail', [[-4.2, -3.05], [1.9, -3.05]], .1);
  for (const x of [-2.2, 2.2]) { run('rail', [[x, 2.57], [x, 3.2]]); run('wire2', [[x, 2.03], [x, .27]]); for (const y of [2.57, 2.03, .27, -.27]) pin('pin2', x, y); }
  run('wire2', [[-2.2, -.27], [-2.2, -1.15], [2.2, -1.15], [2.2, -.27]]); run('wire2', [[0, -1.15], [0, -2.03]]); pin('pin2', 0, -2.03);
  for (const x of [0, -3.9]) { run('rail', [[x, -2.57], [x, -3.05]]); pin('pin2', x, -2.57); }
  run('wire3', [[-2.2, 1.35], [0, 1.35], [0, 2.3]], .045); run('wire3', [[-1.0, 2.3], [1.06, 2.3]], .045); for (const x of [-1.03, 1.08]) pin('pin3', x, 2.3); pin('pin3', -2.2, 1.35);
  run('wire3', [[-3.65, -2.3], [-1.82, -2.3]], .045); for (const x of [-3.62, -1.8]) pin('pin3', x, -2.3); run('wire3', [[-3.9, -2.03], [-3.9, -1.7], [-3.4, -1.7], [-3.4, -2.3]], .045); pin('pin3', -3.9, -2.03);
  run('out', [[2.2, 1.15], [4.3, 1.15]], .065); return new Boxes([X0 * 2, Y0 * 2 + 1.2], layers, b, parts);
}
export const otaPalette = { nsi: ['#4fa884', 0], psi: ['#c9963a', 0], gate: ['#e04b78', 0], pin: ['#b7c1c3', 1], wire1: ['#2a8fb5', 1], pin2: ['#c4cccd', 1], wire2: ['#dc6a30', 1], rail: ['#a9b4b6', 1], pin3: ['#c4cccd', 1], wire3: ['#d6a02c', 1], out: ['#27b088', 1] };
