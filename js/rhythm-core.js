// rhythm-core.js: the FPGA rhythm game, clock cycle for clock cycle. It behaves like DE1_SoC.sv on the board:
// same registers, same delays, same score. Cycles where nothing can change are skipped, so 50 million a second is easy.
export const CLOCK = 50e6, MOVE = [12e6, 8e6, 5e6, 3e6], SPAWN = [30e6, 20e6, 12e6, 7e6], LEVELS = ['Easy', 'Normal', 'Hard', 'Insane'];
export const IDLE = 0, PLAY = 1, WIN = 2, LOSE = 3;
const HEX = [0x40, 0x79, 0x24, 0x30, 0x19, 0x12, 0x02, 0x78, 0x00, 0x10], s4 = v => (v & 15) << 28 >> 28, s8 = v => (v & 255) << 24 >> 24;

export class Rhythm {
  constructor() { this.key = 15; this.start = 0; this.level = 0; this.reset(); }
  // SW[0]. The seed goes into the random number generator, which cannot start from zero
  reset(seed = 1) { this.n = 0; this.state = IDLE; this.rows = [0, 0, 0, 0]; this.missed = 0; this.score = 10; this.lfsr = seed & 255 || 0xAD; this.ff1 = this.ff2 = this.prev = this.press = 0; }
  get lane() { return (this.lfsr ^ this.lfsr >> 4) & 3; }
  get moveTick() { return this.n > 0 && this.n % MOVE[this.level] === 0; }
  get spawnTick() { return this.n > 0 && this.n % SPAWN[this.level] === 0; }
  // hit_detector: +2 on the line, +1 one row early or late, -2 for a wrong press or an arrow that got away
  get judge() {
    let d = 0, clear = 0;
    for (let i = 0; i < 4; i++) { if (this.press >> i & 1) { const r = this.rows[i]; if (r >> 14 & 1) { d += 2; clear |= 1 << i; } else if (r >> 13 & 1 || r >> 15 & 1) { d += 1; clear |= 1 << i; } else d -= 2; } if (this.missed >> i & 1) d -= 2; }
    return { delta: s4(d), clear };
  }
  // one rising edge of CLOCK_50: work out every next value from the old ones, then change them all at once
  clock() {
    const on = this.state === PLAY, move = this.moveTick, spawn = this.spawnTick, { delta, clear } = this.judge, win = this.score >= 50, lose = this.score <= 0, rows = this.rows.slice(); let missed = 0, state = this.state;
    if (on) for (let i = 0; i < 4; i++) { if (move) { if (rows[i] >> 15 & 1) missed |= 1 << i; rows[i] = rows[i] << 1 & 0xFFFF; } else if (clear >> i & 1) rows[i] &= 0x1FFF; }
    if (on && spawn) rows[this.lane] |= 1;
    if (state === IDLE) { if (this.start) state = PLAY; } else if (state === PLAY) state = win ? WIN : lose ? LOSE : PLAY; else if (!this.start) state = IDLE;
    if (on) this.score = s8(this.score + delta);
    if (on && spawn) this.lfsr = (this.lfsr << 1 | (this.lfsr >> 7 ^ this.lfsr >> 5 ^ this.lfsr >> 4 ^ this.lfsr >> 3) & 1) & 255;
    this.press = this.ff2 & ~this.prev & 15; this.prev = this.ff2; this.ff2 = this.ff1; this.ff1 = ~this.key & 15;
    this.rows = rows; this.missed = missed; this.state = state; this.n++;
  }
  get quiet() { const k = ~this.key & 15, s = this.state; return !this.press && !this.missed && this.ff1 === k && this.ff2 === k && this.prev === k && (s === IDLE ? !this.start : s === PLAY ? this.score > 0 && this.score < 50 : !!this.start); }
  // run for n cycles, jumping over the ones where only the counters move
  run(n, each) {
    const end = this.n + n;
    while (this.n < end) {
      if (this.quiet) { if (this.state !== PLAY) { this.n = end; break; } const next = Math.min(end, ...[MOVE, SPAWN].map(t => Math.max(1, Math.ceil(this.n / t[this.level])) * t[this.level])); if (next > this.n) { this.n = next; continue; } }
      this.clock(); each?.(this);
    }
  }
  // display_renderer: which of the 16 by 16 dots are red and green
  pixels() {
    const red = new Uint16Array(16), green = new Uint16Array(16); red[14] = 0xFFFF;
    for (let i = 0; i < 4; i++) for (let r = 0; r < 16; r++) if (this.rows[i] >> r & 1) green[r] |= 15 << i * 4;
    if (this.state === IDLE) red[0] = 0xFFFF; if (this.state === WIN) green[15] = 0xFFFF; if (this.state === LOSE) red[15] = 0xFFFF; return { red, green };
  }
  get shown() { return Math.max(0, this.score); }
  get hex() { return [HEX[this.shown % 10], HEX[Math.floor(this.shown / 10)]]; }
}
