// plant-core.js: what the plant monitor's firmware does, step by step: the same periods, filter, scale, alarm and screen text.
// Times are in milliseconds. The sensors are pretend, everything after them follows ferb_esp32.ino.
export const EVERY = { water: 20, button: 31.25, climate: 2200, lcd: 250, model: 5000, tele: 1000 };
// how long each task runs. Water and the health score were measured on the board, the others are the estimates in our report
export const RUNS = { water: .09, button: .1, climate: 5, status: .2, lcd: 8, model: .15, tele: 3 };
export const CORE = { water: 0, button: 0, climate: 0, status: 1, lcd: 1, model: 1, tele: 1 }, PRIORITY = { water: 3, button: 2, climate: 1, status: 2, lcd: 1, model: 1, tele: 1 };
export const EMPTY = 25, FULL = 920, LOW = 25, BOUNCE = [0, .7, 1.6, 2.3, 3.9];

export class Plant {
  constructor() {
    this.level = .62; this.temp = 22.7; this.rh = 28; this.first = false; this.t = 0; this.next = { water: 0, button: 4, climate: 2000, lcd: 30, model: 60, tele: 90 };
    this.adc = this.smooth = EMPTY + this.level * (FULL - EMPTY); this.percent = 62; this.low = false; this.alarm = -1; this.buzz = false; this.page = 0; this.air = null; this.lines = ['Fern tracker', '']; this.seq = 0;
    this.edge = -1e9; this.held = false; this.stable = this.last = true; this.same = 3; this.log = []; this.told = null;
  }
  // the button's pin: high until pressed, and it chatters for a few milliseconds each way
  pin(t) { const d = t - this.edge, n = BOUNCE.filter(b => d >= b).length; return (n % 2 ? this.held : !this.held) ? false : true; }
  press() { if (!this.held) { this.held = true; this.edge = this.t; } }
  release() { if (this.held) { this.held = false; this.edge = this.t; } }
  run(ms) {
    const end = this.t + ms;
    for (;;) { let who = null, at = end; for (const k in this.next) if (this.next[k] <= at) { at = this.next[k]; who = k; } if (!who) break; this.t = at; this[who](); }
    this.t = end; const old = end - 900; while (this.log.length && this.log[0].t < old) this.log.shift();
  }
  mark(task, why, extra) { this.log.push({ t: this.t, task, why, ...extra }); this.told?.(task, why); }
  // ---- core 0: read
  water() { this.next.water += EVERY.water; this.adc = Math.round(EMPTY + this.level * (FULL - EMPTY) + (Math.random() + Math.random() - 1) * 9); this.mark('water'); this.status('water'); }
  button() {
    this.next.button += EVERY.button; const high = this.pin(this.t); this.same = high === this.last ? Math.min(3, this.same + 1) : 1; this.last = high; let hit = false;
    if (this.same === 3 && high !== this.stable) { this.stable = high; hit = !high; } this.mark('button', hit ? 'press' : '', { high }); if (hit) this.status('press');
  }
  climate() { this.next.climate = this.t + RUNS.climate + EVERY.climate; this.mark('climate'); this.status('climate'); }   // slow: ask the sensor, then wait 2.2 seconds
  // ---- core 1: decide and show
  status(what) {
    if (what === 'water') {
      this.smooth = .2 * this.adc + .8 * this.smooth; this.percent = this.first ? 100 * this.smooth / 4095 : Math.min(100, Math.max(0, 100 * (this.smooth - EMPTY) / (FULL - EMPTY))); const low = this.percent < LOW;
      if (low && !this.low) this.alarm = this.t; this.low = low; const p = (this.t - this.alarm) % 2200; this.buzz = low && (p < 500 || (p >= 650 && p < 800) || (p >= 950 && p < 1100) || (p >= 1250 && p < 1400)); // one long beep, three short ones
    } else if (what === 'climate') this.air = { t: Math.round(this.temp * 10) / 10, rh: Math.round(this.rh * 10) / 10 }; else if (what === 'press') this.page ^= 1;
    this.mark('status', what);
  }
  lcd() {
    this.next.lcd = this.t + RUNS.lcd + EVERY.lcd; const a = this.air, was = this.drawn; this.lines = this.page === 0 ? [`Fern water ${Math.floor(this.percent + .5)}%`, this.low ? 'Reservoir LOW' : 'Reservoir OK'] : a ? [`Temp ${a.t.toFixed(1)} C`, `Air RH ${Math.round(a.rh)}%`] : ['Climate loading', ''];
    this.drawn = this.page; this.mark('lcd', was !== undefined && was !== this.page ? 'page' : '');
  }
  model() { this.next.model += EVERY.model; this.mark('model'); }
  tele() { this.next.tele = this.t + RUNS.tele + EVERY.tele; this.seq = this.seq + 1 & 255; this.sent = { water: Math.floor(this.percent + .5), air: this.air }; this.mark('tele'); }
}
// Two cores, and on each the ready task with the highest priority runs. Returns blocks of [task, start, end, why]
export function schedule(log, from, to) {
  const out = [];
  for (const core of [0, 1]) {
    const jobs = log.filter(e => CORE[e.task] === core && e.t < to && e.t >= from - 15).map(e => ({ ...e, left: RUNS[e.task] * (e.task === 'water' && Math.round(e.t / 20) % 3 === 0 ? 1.3 : 1) })), S = .02; let t = from - 15, cur = null;
    while (t < to) {
      let best = null; for (const j of jobs) if (j.left > 0 && j.t <= t + 1e-6 && (!best || PRIORITY[j.task] > PRIORITY[best.task] || (PRIORITY[j.task] === PRIORITY[best.task] && j === cur?.job))) best = j;
      if (cur && cur.job !== best) { out.push([cur.job.task, cur.t, t, cur.job.why]); cur = null; } if (!best) { const n = Math.min(...jobs.filter(j => j.left > 0).map(j => j.t), to); t = Math.max(t + S, n); continue; } cur ??= { job: best, t }; best.left -= S; t += S;
    }
    if (cur) out.push([cur.job.task, cur.t, to, cur.job.why]);
  }
  return out.filter(b => b[2] > from);
}
