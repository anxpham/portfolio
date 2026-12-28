// rays.js: the living part of the light in the opening. The light on the edge of the circuits is made of fine, straight rays that slowly
// change their height and brightness, like light that comes through slits. A little dust floats up in it, and you only see the dust where the light hits it. Nothing flickers, and the rays belong to
// the edge, so they stay with the chip while you scroll. A small WebGL canvas of its own, so the chip does not have to be drawn again.
const VS = `#version 300 es
in vec2 aAt; in vec3 aWall; uniform vec2 uView; out vec3 vWall;
void main() { vWall = aWall; gl_Position = vec4(aAt / uView * vec2(2, -2) + vec2(-1, 1), 0, 1); }`;
const FS_WALL = `#version 300 es
precision highp float; in vec3 vWall; uniform float uTime; out vec4 o;
float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * f * (f * (f * 6. - 15.) + 10.); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
// a wall of light: x runs along the edge, y goes up from 0 to 1, z is 1 on the side nearest to you
void main() {
  float x = vWall.x, y = vWall.y, t = uTime, wide = noise(vec2(x * .8 - t * .10, t * .24)), mid = noise(vec2(x * 4.3 + 17. - t * .16, t * .36)), fine = noise(vec2(x * 15. + 5., t * .50));
  float ray = smoothstep(.20, .78, .46 * wide + .32 * mid + .22 * fine), reach = .40 + .60 * smoothstep(.18, .80, .60 * wide + .40 * mid), rise = noise(vec2(x * 5.5 + 3., y * 3.4 - t * .62));
  float a = exp(-2.7 * y / reach) * (.10 + .90 * ray) * (.74 + .52 * rise) * (1. - smoothstep(.60, 1., y)); a *= mix(1., mix(.95, .38, smoothstep(0., .34, y)), vWall.z);
  o = vec4(a * .8); }`;
const VS_FULL = `#version 300 es
void main() { vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2); gl_Position = vec4(p * 2. - 1., 0, 1); }`;
// softened a little, and coloured from one end to the other
const FS_LIGHT = `#version 300 es
precision highp float; uniform sampler2D uWalls; uniform vec2 uSize; uniform vec4 uSpan; uniform float uOn, uTime, uPx; uniform vec3 uA, uB, uC; out vec4 o;
float hash(vec3 p) { p = fract(p * vec3(.1031, .1030, .0973)); p += dot(p, p.yzx + 33.33); return fract((p.x + p.y) * p.z); }
// dust in still air: one speck in some of the squares of a grid. The grid drifts up, and every speck wanders a little by itself
float dust(vec2 p, float size, float up, float seed) {
  p.y -= uTime * up; p.x -= sin(uTime * .17 + seed) * 7. + uTime * up * .22; vec2 i = floor(p / size), f = p - i * size; float s = hash(vec3(i, seed)); if (s > .52) return 0.;
  vec2 r = vec2(hash(vec3(i, seed + 7.)), hash(vec3(i, seed + 19.))), at = size * (.24 + .52 * r + .12 * vec2(sin(uTime * (.30 + .45 * r.x) + 6.28 * r.y), cos(uTime * (.26 + .40 * r.y) + 6.28 * r.x)));
  float d = length(f - at) / (.62 + 1.05 * fract(s * 37.)); return exp(-d * d) * (.45 + .55 * fract(s * 91.)) * (.72 + .28 * sin(uTime * (.5 + r.x) + 6.28 * r.y)); }
void main() {
  vec2 q = gl_FragCoord.xy / uSize, e = 1.1 / vec2(textureSize(uWalls, 0)); float a = 0.;
  for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) a += texture(uWalls, q + vec2(i, j) * e).r * float((2 - abs(i)) * (2 - abs(j))) / 16.;
  vec2 d = uSpan.zw - uSpan.xy; float f = clamp(dot(q - uSpan.xy, d) / dot(d, d), 0., 1.); vec3 c = f < .5 ? mix(uA, uB, f * 2.) : mix(uB, uC, f * 2. - 1.); c = mix(c, vec3(.90, 1., .98), .22);
  float still = hash(vec3(floor(gl_FragCoord.xy / uPx), 3.)) - .5; // a trace of grain that never moves, so the soft light has no steps in it
  vec2 p = (gl_FragCoord.xy - uSpan.xy * uSize) / uPx; float lit = smoothstep(.015, .30, a), motes = lit * (dust(p, 15., 7., 1.) + .8 * dust(p, 23., 11., 5.));
  a = (1. - exp(-1.2 * a)) * .60 * (1. + .10 * still); o = (vec4(c * a, a * .6) + vec4(mix(c, vec3(1.), .55), .5) * motes * .74) * uOn; }`;

// the bright edge at the foot of the light: a thin line that is white and strong in some places and melts into plain colour in others, like neon. It changes as slowly as the rays above it, and slides along the edge when you move the view
const VS_EDGE = `#version 300 es
in vec2 aAt; in vec4 aSeg; in vec2 aLen; uniform vec2 uView; out vec2 vAt; flat out vec4 vSeg; flat out vec2 vLen;
void main() { vAt = aAt; vSeg = aSeg; vLen = aLen; gl_Position = vec4(aAt / uView * vec2(2, -2) + vec2(-1, 1), 0, 1); }`;
const FS_EDGE = `#version 300 es
precision highp float; in vec2 vAt; flat in vec4 vSeg; flat in vec2 vLen; uniform vec4 uSpan; uniform float uOn, uTime, uWide; uniform vec3 uA, uB, uC, uGlint; out vec4 o;
float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
void main() {
  vec2 e = vSeg.zw - vSeg.xy; float k = clamp(dot(vAt - vSeg.xy, e) / dot(e, e), 0., 1.), d = length(vAt - vSeg.xy - e * k) / uWide, x = mix(vLen.x, vLen.y, k), t = uTime;
  float power = smoothstep(.30, .70, .50 * noise(vec2(x * .8 - t * .10, t * .24)) + .50 * noise(vec2(x * .33 + 9. - t * .03, t * .11)) + .62 * exp(-dot(vAt - uGlint.xy, vAt - uGlint.xy) / (uGlint.z * uGlint.z)) - .24); // the white part leans to where you look from
  vec2 g = uSpan.zw - uSpan.xy; float f = clamp(dot(vAt - uSpan.xy, g) / dot(g, g), 0., 1.); vec3 c = f < .5 ? mix(uA, uB, f * 2.) : mix(uB, uC, f * 2. - 1.);
  float thin = d / (.72 + .42 * power), core = exp(-thin * thin * 1.7) * (.26 + .74 * power), halo = exp(-d * .62) * (.10 + .52 * power * power);
  vec3 light = mix(c, vec3(1.), .12 + .84 * power) * core + c * halo; float a = clamp(core * .85 + halo * .45, 0., 1.);
  o = vec4(min(light, 1.), a) * uOn; }`;

export class Rays {
  constructor(after, colors) {
    const cv = this.cv = document.createElement('canvas'); cv.className = 'edges'; cv.setAttribute('aria-hidden', 'true'); const gl = this.gl = cv.getContext('webgl2', { alpha: true, antialias: false, depth: false, powerPreference: 'low-power' }); if (!gl) return; after.after(cv);
    const make = (v, f) => { const p = gl.createProgram(); for (const [t, s] of [[gl.VERTEX_SHADER, v], [gl.FRAGMENT_SHADER, f]]) { const h = gl.createShader(t); gl.shaderSource(h, s); gl.compileShader(h); if (!gl.getShaderParameter(h, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(h)); gl.attachShader(p, h); } gl.bindAttribLocation(p, 0, 'aAt'); gl.bindAttribLocation(p, 1, 'aWall'); gl.linkProgram(p); const at = {}; return { p, u: n => at[n] ??= gl.getUniformLocation(p, n) }; };
    this.walls = make(VS, FS_WALL); this.light = make(VS_FULL, FS_LIGHT); this.edge = make(VS_EDGE, FS_EDGE); this.colors = colors.map(c => c.map(v => v / 255));
    this.vao = gl.createVertexArray(); this.b = gl.createBuffer(); gl.bindVertexArray(this.vao); gl.bindBuffer(gl.ARRAY_BUFFER, this.b); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 20, 0); gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 20, 8); gl.bindVertexArray(null); this.none = gl.createVertexArray();
    this.line = gl.createVertexArray(); this.lb = gl.createBuffer(); gl.bindVertexArray(this.line); gl.bindBuffer(gl.ARRAY_BUFFER, this.lb); [['aAt', 2, 0], ['aSeg', 4, 8], ['aLen', 2, 24]].forEach(([n, s, o]) => { const i = gl.getAttribLocation(this.edge.p, n); gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, s, gl.FLOAT, false, 32, o); }); gl.bindVertexArray(null);
    this.tex = gl.createTexture(); this.fb = gl.createFramebuffer(); cv.addEventListener('webglcontextlost', () => { this.gl = null; cv.remove(); });
  }
  // walls: [{ p, q, Q, P: corners in px, bottom then top, from, to: how far along the edge, near }], span: where the colours start and end, in px, rise: how tall the light is, in px
  draw(walls, span, W, H, time, on, rise, lean = [0, 0]) {
    const gl = this.gl; if (!gl) return; if (!on) { if (this.live) { gl.disable(gl.SCISSOR_TEST); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); this.live = false; } return; } this.live = true;
    const d = Math.min(1.5, devicePixelRatio || 1), w = Math.round(W * d), h = Math.round(H * d), hw = w >> 1, hh = h >> 1;
    if (this.cv.width !== w || this.cv.height !== h) { this.cv.width = w; this.cv.height = h; gl.bindTexture(gl.TEXTURE_2D, this.tex); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, hw, hh, 0, gl.RGBA, gl.UNSIGNED_BYTE, null); for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v); gl.bindFramebuffer(gl.FRAMEBUFFER, this.fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.tex, 0); }
    const F = new Float32Array(walls.length * 30); let n = 0; for (const { p, q, Q, P, from, to, near } of walls) for (const [c, x, y] of [[p, from, 0], [q, to, 0], [Q, to, 1], [p, from, 0], [Q, to, 1], [P, from, 1]]) { F.set([c[0], c[1], x, y, near], n); n += 5; }
    // only the part of the screen that has light in it is worked out
    const X = walls.flatMap(o => [o.p[0], o.P[0]]), Y = walls.flatMap(o => [o.p[1], o.P[1]]), m = rise * .5 + 8, x0 = Math.max(0, Math.min(...X) - m) / W, x1 = Math.min(W, Math.max(...X) + m) / W, y0 = 1 - Math.min(H, Math.max(...Y) + m) / H, y1 = 1 - Math.max(0, Math.min(...Y) - m) / H; if (x1 <= x0 || y1 <= y0) return;
    const box = (w, h) => gl.scissor(Math.floor(x0 * w), Math.floor(y0 * h), Math.ceil((x1 - x0) * w), Math.ceil((y1 - y0) * h));
    const a = this.walls, b = this.light; gl.disable(gl.SCISSOR_TEST); gl.bindBuffer(gl.ARRAY_BUFFER, this.b); gl.bufferData(gl.ARRAY_BUFFER, F, gl.DYNAMIC_DRAW);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fb); gl.viewport(0, 0, hw, hh); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); gl.enable(gl.SCISSOR_TEST); box(hw, hh); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); gl.useProgram(a.p); gl.uniform2f(a.u('uView'), W, H); gl.uniform1f(a.u('uTime'), time); gl.bindVertexArray(this.vao); gl.drawArrays(gl.TRIANGLES, 0, walls.length * 6);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, w, h); gl.disable(gl.SCISSOR_TEST); gl.clear(gl.COLOR_BUFFER_BIT); gl.enable(gl.SCISSOR_TEST); box(w, h); gl.disable(gl.BLEND); gl.useProgram(b.p); gl.bindTexture(gl.TEXTURE_2D, this.tex); gl.uniform2f(b.u('uSize'), w, h); gl.uniform4f(b.u('uSpan'), span[0] / W, 1 - span[1] / H, span[2] / W, 1 - span[3] / H); gl.uniform1f(b.u('uOn'), on); gl.uniform1f(b.u('uTime'), time); gl.uniform1f(b.u('uPx'), d); ['uA', 'uB', 'uC'].forEach((k, i) => gl.uniform3f(b.u(k), ...this.colors[i])); gl.bindVertexArray(this.none); gl.drawArrays(gl.TRIANGLES, 0, 3);
    const E = new Float32Array(walls.length * 48), wide = Math.max(.8, Math.min(1.25, W / 1400)), R = wide * 10, L = this.edge; let k = 0;
    for (const { p, q, from, to } of walls) { const l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1, a = (q[0] - p[0]) / l * R, b = (q[1] - p[1]) / l * R, c = [[p[0] - a + b, p[1] - b - a], [p[0] - a - b, p[1] - b + a], [q[0] + a + b, q[1] + b - a], [q[0] + a - b, q[1] + b + a]]; for (const m of [0, 1, 2, 2, 1, 3]) { E.set([...c[m], p[0], p[1], q[0], q[1], from, to], k); k += 8; } }
    gl.disable(gl.SCISSOR_TEST); gl.enable(gl.BLEND); gl.blendEquation(gl.MAX); gl.bindBuffer(gl.ARRAY_BUFFER, this.lb); gl.bufferData(gl.ARRAY_BUFFER, E, gl.DYNAMIC_DRAW); gl.useProgram(L.p); gl.uniform2f(L.u('uView'), W, H); gl.uniform4f(L.u('uSpan'), ...span); gl.uniform1f(L.u('uOn'), on); gl.uniform1f(L.u('uTime'), time); gl.uniform1f(L.u('uWide'), wide); { const w = Math.abs(span[2] - span[0]), h = Math.abs(span[3] - span[1]); gl.uniform3f(L.u('uGlint'), (span[0] + span[2]) / 2 + lean[0] * w * 1.1, (span[1] + span[3]) / 2 + lean[1] * h * .9 + lean[0] * h * (h > w * .55 ? .75 : 0), Math.max(w, h) * .33); } ['uA', 'uB', 'uC'].forEach((n, i) => gl.uniform3f(L.u(n), ...this.colors[i]));
    gl.bindVertexArray(this.line); gl.drawArrays(gl.TRIANGLES, 0, walls.length * 6); gl.blendEquation(gl.FUNC_ADD); gl.bindVertexArray(null);
  }
}
