// rtl.js: the processor's datapath as a schematic, traced from cpu.sv. Each instruction lights the wires it is using.
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;');
const READS_N = ['ADDI', 'ADDS', 'SUBS', 'CMP', 'LDUR', 'STUR'], WRITES = ['ADDI', 'ADDS', 'SUBS', 'LDUR', 'BL'], JUMPS = ['B', 'BL', 'B.LT', 'CBZ'], MATH = ['ADDI', 'ADDS', 'SUBS', 'CMP', 'LDUR', 'STUR'];

export function schematic(box) {
  const wires = [], over = [], under = [], W = (id, pts, o = {}) => {
    const d = 'M' + pts.map(p => p.join(' ')).join('L'), [a, b] = pts.slice(-2), x = Math.sign(b[0] - a[0]), y = Math.sign(b[1] - a[1]), [px, py] = b, n = o.ctl ? 7.5 : 9, k = o.ctl ? 3.8 : 4.6;
    wires.push(`<g class="w${o.ctl ? ' ctl' : ''}" data-w="${id}"><path d="${d}"/>${o.end === false ? '' : `<path class="h" d="M${px} ${py}L${px - n * x + k * y} ${py - n * y + k * x}L${px - n * x - k * y} ${py - n * y - k * x}Z"/>`}${(o.dots || []).map(([u, v]) => `<circle class="h" cx="${u}" cy="${v}" r="${o.ctl ? 3 : 3.8}"/>`).join('')}</g>`); };
  const text = (x, y, t, c = '', a = 'start') => over.push(`<text class="${c}" x="${x}" y="${y}" text-anchor="${a}">${esc(t)}</text>`);
  const sig = (id, x, y, t, a = 'start', two = 0) => over.push(`<text class="sig" data-v="${id}" data-n="${esc(t)}"${two ? ' data-two="1"' : ''} x="${x}" y="${y}" text-anchor="${a}">${esc(t)}</text>`);
  const block = (id, x, y, w, h, t, c = '') => { under.push(`<rect class="b ${c}" data-b="${id}" x="${x}" y="${y}" width="${w}" height="${h}" rx="3"/>`); if (t) text(x + w / 2, y + h / 2 + 6, t, 't', 'middle'); };
  const mux = (id, x, y, w, h, ins) => { under.push(`<path class="b" data-b="${id}" d="M${x} ${y}l${w} 11v${h - 22}l${-w} 11Z"/>`); ins.forEach(([v, t]) => text(x + 3, v + 4.5, t, 'pin')); };
  const adder = (id, x, y, w, h) => { under.push(`<path class="b" data-b="${id}" d="M${x} ${y}l${w} ${h * .24}v${h * .52}l${-w} ${h * .24}v${-h * .38}l${w * .26} ${-h * .12}l${-w * .26} ${-h * .12}Z"/>`); text(x + w * .62, y + h / 2 + 6, '+', 't', 'middle'); };
  const stub = (x, y0, y1, t, tx, ty, a = 'middle') => { W('', [[x, y0], [x, y1]], { ctl: 1 }); text(tx, ty, t, 'net', a); };

  // ---- fetch
  W('pc4', [[312, 297], [330, 297], [330, 244], [20, 244], [20, 366], [40, 366]]); W('sela', [[62, 392], [100, 392]]); W('next', [[122, 418], [160, 418]]);
  W('pc', [[216, 418], [262, 418]], { dots: [[238, 418]] }); W('pcadd', [[238, 418], [238, 278], [262, 278]]); W('pcif', [[238, 278], [238, 222], [436, 222]], { end: false, dots: [[238, 278]] });
  text(256, 321, '4', 'pin', 'end'); W('inst', [[376, 470], [396, 470]], { end: false }); W('instf', [[416, 470], [436, 470]], { end: false }); text(384, 502, '0', 'pin', 'end');
  mux('ma', 40, 350, 22, 84, [[366, '0'], [418, '1']]); mux('mb', 100, 376, 22, 84, [[392, '0'], [444, '1']]); stub(111, 346, 381, 'BRBranch', 111, 340);
  block('pcr', 160, 372, 56, 92, 'PC'); under.push('<path class="clk" d="M160 446l10 6l-10 6"/>'); block('im', 262, 392, 114, 120, '', 'lib'); text(319, 446, 'Instruction', 't', 'middle'); text(319, 467, 'memory', 't', 'middle'); text(268, 412, 'address', 'pin in');
  adder('ap', 262, 262, 50, 70); mux('mf', 396, 450, 20, 64, []);
  // ---- decode
  W('bus', [[456, 470], [484, 470]], { end: false }); W('op', [[484, 470], [484, 154], [590, 154]], { dots: [[484, 470]] }); W('rn', [[484, 314], [540, 314]], { dots: [[484, 314]] }); W('rdb', [[484, 342], [540, 342]], { dots: [[484, 342]] });
  W('rm', [[484, 398], [540, 398]], { dots: [[484, 398]] }); W('rds', [[484, 426], [540, 426]], { dots: [[484, 426]] }); W('imm', [[484, 470], [484, 586], [560, 586]]); W('rdw', [[484, 586], [484, 654], [540, 654]], { dots: [[484, 586]] });
  text(490, 307, 'Rn', 'pin'); text(490, 335, 'Rd', 'pin'); text(490, 391, 'Rm', 'pin'); text(490, 419, 'Rd', 'pin'); text(490, 647, 'Rd', 'pin'); text(534, 687, '30', 'pin', 'end'); text(496, 147, 'opcode', 'pin');
  mux('mn', 540, 300, 20, 56, []); mux('mm', 540, 384, 20, 56, []); mux('mw', 540, 640, 20, 56, []); stub(550, 278, 303, 'BRBranch', 550, 272); stub(550, 462, 438, 'Reg2Loc', 550, 477); stub(550, 718, 694, 'RegWrite30', 550, 733);
  W('ra', [[560, 328], [612, 328]]); W('rb', [[560, 412], [612, 412]]); W('ran', [[580, 328], [580, 704], [930, 704]], { end: false, dots: [[580, 328]] }); W('rbn', [[594, 412], [594, 726], [930, 726]], { end: false, dots: [[594, 412]] });
  block('rf', 612, 296, 194, 214, ''); text(709, 384, 'Register file', 't', 'middle'); text(709, 404, '31 × 64 bits', 's', 'middle'); text(618, 332, 'ReadRegister1', 'pin in'); text(618, 416, 'ReadRegister2', 'pin in'); text(686, 484, 'WriteRegister', 'pin in', 'middle'); text(766, 502, 'WriteData', 'pin in', 'middle'); stub(709, 270, 295, 'RegWrite', 709, 264);
  W('rd1', [[806, 328], [862, 328]]); W('rd2', [[806, 440], [862, 440]]); W('rd1o', [[882, 328], [930, 328]], { end: false }); W('rd2o', [[882, 440], [930, 440]], { end: false }); sig('rd1', 812, 304, 'ReadData1'); sig('rd2', 906, 416, 'ReadData2', 'end');
  mux('wa', 862, 312, 20, 56, []); mux('wb', 862, 424, 20, 56, []);
  block('se', 560, 562, 106, 48, 'Extend'); stub(613, 634, 612, 'ImmSrc', 613, 649); W('ext', [[666, 586], [930, 586]], { end: false }); sig('ext', 786, 578, 'ExtImm');
  W('wrd', [[560, 668], [930, 668]], { end: false }); W('pcid', [[456, 222], [930, 222]], { end: false });
  block('cu', 590, 118, 130, 72, 'Control'); mux('mc', 800, 112, 20, 84, []); for (const [i, y] of [[0, 130], [1, 154], [2, 178]]) { W('c' + i, [[720, y], [800, y]], { ctl: 1 }); W('cf' + i, [[820, y], [930, y]], { ctl: 1 }); } text(792, 211, '0', 'pin', 'end');
  // ---- execute
  const reg = (x, n, ctl) => { under.push(`<rect class="bar" x="${x}" y="204" width="20" height="540"/><text class="bn" transform="translate(${x + 15} 474) rotate(-90)" text-anchor="middle">${n}</text>`); ctl.forEach(([t, y]) => { under.push(`<rect class="cb" x="${x - 5}" y="${y - 12}" width="30" height="24"/>`); text(x + 10, y + 5, t, 'cbt', 'middle'); }); };
  W('pcex', [[950, 222], [1216, 222]], { dots: [[974, 222]] }); W('pcx', [[974, 222], [974, 208], [1420, 208]], { end: false });
  W('fa0', [[950, 328], [1040, 328]]); W('fb0', [[950, 440], [1040, 440]]); W('alua', [[1064, 357], [1240, 357]]); W('fbo', [[1064, 469], [1130, 469]]); W('alub', [[1152, 489], [1240, 489]]); W('exi', [[950, 586], [1106, 586], [1106, 510], [1130, 510]]); W('shi', [[950, 586], [1106, 586], [1106, 262], [1136, 262]], { dots: [[1106, 510]] }); W('sho', [[1190, 262], [1216, 262]]);
  W('store', [[1088, 469], [1088, 556], [1420, 556]], { end: false, dots: [[1088, 469]] }); W('alu', [[1326, 424], [1420, 424]], { end: false }); W('zero', [[1326, 366], [1338, 366], [1338, 290]]); W('flg', [[1326, 380], [1360, 380]]); W('nv', [[1384, 362], [1384, 290]]);
  text(1034, 324, '00', 'pin', 'end'); text(1034, 353, '01', 'pin', 'end'); text(1034, 382, '10', 'pin', 'end'); text(1034, 436, '00', 'pin', 'end'); text(1034, 465, '01', 'pin', 'end'); text(1034, 494, '10', 'pin', 'end');
  mux('fa', 1040, 312, 24, 90, []); mux('fb', 1040, 424, 24, 90, []); mux('ms', 1130, 452, 22, 74, []); stub(1141, 424, 455, 'ALUSrc', 1141, 418);
  block('sh', 1136, 246, 54, 32, '<< 2'); adder('ab', 1216, 206, 50, 72); under.push('<path class="b hot" data-b="alu" d="M1240 326l86 38v122l-86 38v-80l20 -19l-20 -19Z"/>'); text(1290, 431, 'ALU', 't', 'middle'); stub(1283, 546, 507, 'ALUOp', 1291, 541, 'start');
  block('fl', 1360, 362, 48, 36, ''); text(1384, 385, 'NZVC', 'pin in', 'middle'); stub(1384, 414, 400, '', 0, 0); block('br', 1318, 232, 92, 58, ''); text(1364, 257, 'Branch', 't', 'middle'); text(1364, 277, 'taken?', 's', 'middle');
  sig('a', 1080, 349, 'alu_A_actual'); sig('b', 1160, 507, 'alu_b'); sig('alu', 1333, 442, 'alu_result', 'start', 1);
  W('wrx', [[950, 668], [1420, 668]], { end: false }); W('nx', [[950, 704], [1150, 704]]); W('mx', [[950, 726], [1150, 726]]); text(956, 698, 'Rn', 'pin'); text(956, 741, 'Rm', 'pin'); text(700, 661, 'write_reg_addr', 'pin');
  W('xc0', [[950, 130], [1420, 130]], { ctl: 1, end: false }); W('xc1', [[950, 154], [1420, 154]], { ctl: 1, end: false }); W('xc2', [[955, 178], [986, 178]], { ctl: 1 }); text(992, 183, 'ALUSrc, ALUOp, SetFlags, branch type', 'net');
  block('fu', 1150, 688, 164, 84, ''); text(1232, 725, 'Forwarding', 't', 'middle'); text(1232, 746, 'unit', 't', 'middle');
  W('sfb', [[1180, 688], [1180, 622], [1052, 622], [1052, 509]], { ctl: 1 }); W('sfa', [[1200, 688], [1200, 642], [1076, 642], [1076, 412], [1052, 412], [1052, 397]], { ctl: 1 }); sig('fwa', 1208, 652, 'forwardA'); sig('fwb', 1208, 628, 'forwardB');
  W('swb', [[1170, 772], [1170, 796], [872, 796], [872, 476]], { ctl: 1 }); W('swa', [[894, 796], [894, 382], [872, 382], [872, 364]], { ctl: 1, dots: [[894, 796]] }); text(960, 790, 'wb_to_id_A, wb_to_id_B', 'net');
  // ---- memory
  W('madr', [[1440, 424], [1500, 424]], { dots: [[1462, 424]] }); W('byp', [[1462, 424], [1462, 380], [1700, 380]], { end: false }); W('mst', [[1440, 556], [1500, 556]]); W('rdat', [[1640, 490], [1700, 490]], { end: false }); W('pcm', [[1440, 208], [1700, 208]], { end: false }); W('wrm', [[1440, 668], [1700, 668]], { end: false, dots: [[1480, 668]] });
  W('few', [[1480, 668], [1480, 710], [1314, 710]]); W('mc0', [[1445, 130], [1700, 130]], { ctl: 1, end: false }); W('mc1', [[1445, 154], [1570, 154], [1570, 403]], { ctl: 1 }); text(1578, 340, 'MemRead', 'net'); text(1578, 358, 'MemWrite', 'net');
  block('dm', 1500, 404, 140, 176, '', 'lib'); text(1570, 476, 'Data', 't', 'middle'); text(1570, 497, 'memory', 't', 'middle'); text(1506, 428, 'address', 'pin in'); text(1506, 560, 'write_data', 'pin in'); sig('mr', 1570, 602, 'mem_read_data', 'middle');
  W('ffa', [[1462, 424], [1462, 822], [1008, 822], [1008, 357], [1040, 357]]); W('ffb', [[1462, 424], [1462, 822], [1008, 822], [1008, 469], [1040, 469]], { dots: [[1008, 469]] });
  // ---- write back
  W('wpc', [[1720, 208], [1760, 208]]); text(1754, 249, '4', 'pin', 'end'); W('wpo', [[1806, 226], [1822, 226], [1822, 352], [1840, 352]]); W('walu', [[1720, 380], [1840, 380]]); W('wmem', [[1720, 490], [1790, 490], [1790, 408], [1840, 408]]);
  adder('aw', 1760, 191, 46, 70); mux('mg', 1840, 336, 24, 88, []); text(1834, 346, '10', 'pin', 'end'); text(1834, 375, '00', 'pin', 'end'); text(1834, 424, '01', 'pin', 'end'); W('wc', [[1725, 130], [1852, 130], [1852, 340]], { ctl: 1 }); text(1732, 122, 'RegWrite, MemToReg', 'net');
  W('fwa1', [[1864, 380], [1886, 380], [1886, 844], [1024, 844], [1024, 386], [1040, 386]]); W('fwb1', [[1864, 380], [1886, 380], [1886, 844], [1024, 844], [1024, 498], [1040, 498]], { dots: [[1024, 498]] });
  W('wda', [[1864, 380], [1886, 380], [1886, 844], [846, 844], [846, 352], [862, 352]]); W('wdb', [[1864, 380], [1886, 380], [1886, 844], [846, 844], [846, 464], [862, 464]], { dots: [[846, 464]] }); W('wd', [[1864, 380], [1886, 380], [1886, 844], [846, 844], [846, 536], [766, 536], [766, 510]], { dots: [[846, 536], [1024, 844]] });
  W('wrw', [[1720, 668], [1744, 668], [1744, 868], [686, 868], [686, 510]], { dots: [[1744, 740]] }); W('wrf', [[1720, 668], [1744, 668], [1744, 740], [1314, 740]]); sig('wd', 1500, 838, 'WriteData');
  // ---- the way back to fetch
  W('btg', [[1266, 242], [1292, 242], [1292, 62], [8, 62], [8, 418], [40, 418]]); W('brr', [[1200, 357], [1200, 82], [76, 82], [76, 444], [100, 444]], { dots: [[1200, 357]] });
  W('tk', [[1364, 232], [1364, 102], [51, 102], [51, 355]], { ctl: 1, dots: [[406, 102], [810, 102]] }); W('tkf', [[406, 102], [406, 455]], { ctl: 1 }); W('tkc', [[810, 102], [810, 117]], { ctl: 1 }); sig('tg', 1000, 57, 'branch_target'); text(1090, 97, 'take_any_branch', 'net');
  reg(436, 'IF/ID', []); reg(930, 'ID/EX', [['WB', 130], ['M', 154], ['EX', 178]]); reg(1420, 'EX/MEM', [['WB', 130], ['M', 154]]); reg(1700, 'MEM/WB', [['WB', 130]]);
  sig('pc', 188, 484, 'PC', 'middle'); sig('inst', 319, 532, 'instruction', 'middle', 1);
  const X = [[0, 440], [446, 488], [940, 484], [1430, 274], [1710, 190]], N = ['Fetch', 'Decode', 'Execute', 'Memory', 'Write back'];
  const heads = X.map(([x, w], i) => `<g class="hd" data-h="${i}"><rect x="${x}" y="0" width="${w}" height="46"/><path d="M${x} 1.5H${x + w}"/><text class="t" x="${x + 12}" y="20">${N[i]}</text><text class="as" x="${x + 12}" y="38"></text></g>`).join('');
  box.innerHTML = `<svg viewBox="0 0 1900 884" role="img" aria-label="The processor’s datapath, stage by stage, with the wires each instruction is using lit in its color">${`<g class="ws">${wires.join('')}</g>`}${under.join('')}${over.join('')}${heads}</svg>`;

  const ws = box.querySelector('.ws'), all = [...ws.children], by = {}, vs = [...box.querySelectorAll('[data-v]')], hd = [...box.querySelectorAll('.hd')], bs = {}; all.forEach(g => { if (g.dataset.w) by[g.dataset.w] = g; }); box.querySelectorAll('[data-b]').forEach(b => { bs[b.dataset.b] = b; });
  // s: which instruction is in each stage. r: the recorded row. v: the recorded signal values, by name. color: one per instruction
  return ({ s, r, v, asm, color }) => {
    const op = s.map(i => (i < 0 ? '' : asm[i].split(' ')[0])), drop = r[5], on = {}, use = (k, ...ids) => { for (const i of ids) on[i] = color(s[k]); }, val = {}, B = {}, blk = (k, ...ids) => { for (const i of ids) B[i] = color(s[k]); };
    if (s[0] >= 0 && !drop) { use(0, 'pc', 'pcadd', 'pc4', 'sela', 'next', 'pcif', 'inst', 'instf'); blk(0, 'pcr', 'im', 'ap', 'ma', 'mb', 'mf'); } if (s[0] >= 0) { val.pc = v.PC; val.inst = v.instruction; }
    if (s[1] >= 0 && !drop) {
      const o = op[1]; use(1, 'bus', 'op', 'pcid', 'c0', 'c1', 'c2', 'cf0', 'cf1', 'cf2'); blk(1, 'cu', 'mc');
      if (READS_N.includes(o)) { use(1, 'rn', 'ra', 'ran', 'rd1', 'rd1o'); blk(1, 'mn', 'rf', 'wa'); val.rd1 = v.ReadData1_actual; }
      if (/ADDS|SUBS|CMP/.test(o)) use(1, 'rm'); if (/CBZ|STUR/.test(o)) use(1, 'rds'); if (/ADDS|SUBS|CMP|CBZ|STUR/.test(o)) { use(1, 'rb', 'rbn', 'rd2', 'rd2o'); blk(1, 'mm', 'rf', 'wb'); val.rd2 = v.ReadData2_actual; }
      if (/ADDI|LDUR|STUR/.test(o) || JUMPS.includes(o)) { use(1, 'imm', 'ext'); blk(1, 'se'); val.ext = v.ExtImm; } if (WRITES.includes(o)) { use(1, 'rdw', 'wrd'); blk(1, 'mw'); }
    }
    if (s[2] >= 0) {
      const o = op[2]; use(2, 'xc2', 'xc0', 'xc1');
      if (READS_N.includes(o)) { if (!r[3]) use(2, 'fa0'); use(2, 'alua', 'nx', 'sfa'); blk(2, 'fa', 'fu', 'alu'); val.a = v.alu_A_actual; val.fwa = ['00', '01', '10'][r[3]]; }
      if (/ADDS|SUBS|CMP|CBZ|STUR/.test(o)) { if (!r[4]) use(2, 'fb0'); use(2, 'mx', 'sfb'); blk(2, 'fb', 'fu'); val.fwb = ['00', '01', '10'][r[4]]; if (o === 'STUR') use(2, 'store'); else { use(2, 'fbo', 'alub'); blk(2, 'ms', 'alu'); val.b = v.alu_b; } }
      if (/ADDI|LDUR|STUR/.test(o)) { use(2, 'exi', 'alub'); blk(2, 'ms', 'alu'); val.b = v.alu_b; } if (MATH.includes(o)) { use(2, 'alu'); val.alu = v.alu_result; }
      if (/ADDS|SUBS|CMP/.test(o)) { use(2, 'flg'); blk(2, 'fl'); } if (o === 'CBZ') use(2, 'zero'); if (o === 'B.LT') { use(2, 'nv'); blk(2, 'fl'); }
      if (JUMPS.includes(o)) { use(2, 'pcex', 'shi', 'sho'); blk(2, 'sh', 'ab', 'br'); val.tg = v.branch_target; if (drop) { use(2, 'btg', 'tk', 'tkf', 'tkc', 'sela', 'next'); blk(2, 'ma', 'mb', 'mf', 'mc', 'pcr'); } } if (WRITES.includes(o)) use(2, 'wrx');
    }
    if (s[3] >= 0) {
      const o = op[3]; use(3, 'mc0'); if (/LDUR|STUR/.test(o)) { use(3, 'madr', 'mc1'); blk(3, 'dm'); } if (o === 'STUR') use(3, 'mst'); if (o === 'LDUR') { use(3, 'rdat'); val.mr = v.mem_read_data; } if (/ADDI|ADDS|SUBS|CMP/.test(o)) use(3, 'byp'); if (WRITES.includes(o)) use(3, 'wrm', 'few');
      if (r[3] === 1) use(3, 'ffa'); if (r[4] === 1) use(3, 'ffb');
    }
    if (s[4] >= 0) {
      const o = op[4]; if (r[6] >= 0) { use(4, 'wc', 'wd', 'wrw', 'wrf', o === 'LDUR' ? 'wmem' : 'walu'); blk(4, 'mg', 'rf'); val.wd = v.WriteData; if (s[1] >= 0 && !drop) { if (v.wb_to_id_A && READS_N.includes(op[1])) use(4, 'wda', 'swa', 'swb'); if (v.wb_to_id_B && /ADDS|SUBS|CMP|CBZ|STUR/.test(op[1])) use(4, 'wdb', 'swb'); } }
      if (r[3] === 2) use(4, 'fwa1'); if (r[4] === 2) use(4, 'fwb1');
    }
    all.forEach(g => { const c = on[g.dataset.w]; g.classList.toggle('on', !!c); g.style.setProperty('--c', c || ''); }); all.filter(g => on[g.dataset.w]).forEach(g => ws.append(g));
    for (const k in bs) { bs[k].classList.toggle('lit', !!B[k]); bs[k].style.setProperty('--c', B[k] || ''); }
    vs.forEach(t => { const x = val[t.dataset.v], n = t.dataset.n; t.innerHTML = x === undefined ? n : t.dataset.two ? `${n}<tspan class="val" x="${t.getAttribute('x')}" dy="18">${x}</tspan>` : `${n} <tspan class="val">${x}</tspan>`; t.classList.toggle('on', x !== undefined); });
    hd.forEach((h, i) => { const k = s[i], gone = k < 0 || (i < 2 && drop); h.classList.toggle('void', gone); h.style.setProperty('--c', k < 0 ? '#c6c6c4' : color(k)); h.querySelector('.as').textContent = k < 0 ? 'empty' : asm[k] + (i < 2 && drop ? ', thrown away' : ''); });
  };
}
