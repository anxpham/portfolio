// chip.js draws real chip layouts in 3D with WebGL2. No libraries.
// A layout is a list of boxes. Each box is one rectangle from the GDS file, given the height of its layer.

const VS_BOX = `#version 300 es
precision highp float;
layout(location=0) in vec4 aRect;
layout(location=1) in float aLayer;
uniform mat4 uVP;
uniform vec2 uTile;
uniform float uUnit;
uniform vec4 uZ[17];      // bottom, top, visible, slice
uniform vec4 uCut;        // draw only this window: x0, y0, x1, y1
uniform vec2 uLean;       // when only the lid is drawn, it reaches a little toward the eye, over the walls that would show there
out vec3 vP;
out float vL;
flat out vec4 vR;
void main(){
  int L = int(aLayer + .5);
  int i = gl_VertexID, w = max(i - 6, 0);       // a lid (0-3), a jump (4-5), then four walls (6-15)
  int k = w >> 1;
  vec3 c = i < 5 ? vec3(min(i, 3) & 1, min(i, 3) >> 1, 1.)
                 : vec3(k == 0 || k > 2, k < 2 || k == 4, (w & 1) == 0 ? .985 : 0.);
  vec4 z = uZ[L];
  vec2 a = clamp(uTile + aRect.xy * uUnit, uCut.xy, uCut.zw), b = clamp(uTile + aRect.zw * uUnit, uCut.xy, uCut.zw), lean = uLean * (z.y - z.x), xy = mix(a + min(lean, 0.), b + max(lean, 0.), c.xy);
  if (min(b.x - a.x, b.y - a.y) <= 0.) z.z = 0.;
  vP = vec3(xy, mix(z.x, z.y, c.z));
  vL = aLayer; vR = vec4(a, b);
  gl_Position = z.z > 0. ? uVP * vec4(vP, 1.) : vec4(2., 2., 2., 1.);
}`;

const LIGHT = `
uniform highp sampler2DArray uCov;  // how much of each metal layer covers a spot, with mipmaps
uniform vec4 uWin;                  // x, y, 1/width, 1/height of the covered window
uniform float uTexel;
uniform vec4 uSlice[8];             // bottom, top, visible
uniform vec4 uHole[8];              // the opening cut into each layer: middle, half its size
uniform vec3 uEye;
uniform vec3 uSun;
uniform sampler2D uGlow;            // light spilling from live cells
uniform vec4 uGlowWin;
uniform float uGlowAmt;
uniform vec4 uFog;                  // colour, density
float cov(vec2 p, int k, float lod){
  vec2 uv = (p - uWin.xy) * uWin.zw;
  vec2 e = min(uv, 1. - uv);
  if (min(e.x, e.y) < 0.) return 0.;
  vec2 h = abs(p - uHole[k].xy) - uHole[k].zw;
  return textureLod(uCov, vec3(uv, float(k)), lod).r * clamp(max(h.x, h.y) / (uTexel * exp2(lod)) + .5, 0., 1.);
}
uniform float uRoom;                // 0: dark studio, 1: a bright white room
vec3 studio(vec3 d){
  vec3 c = mix(vec3(.027), vec3(.20), smoothstep(-.3, 1., d.z));
  c = mix(c, mix(vec3(.32), vec3(.89), smoothstep(-.2, .9, d.z)), uRoom * .62);
  c += vec3(1.,.94,.85) * 2.1 * smoothstep(.72, .97, dot(d, normalize(vec3(-.30,.66,.62))));
  c += vec3(.60,.84,.98) * .85 * smoothstep(.80, .97, dot(d, normalize(vec3(.86,.22,.46))));
  c += vec3(1.,.74,.52) * .40 * smoothstep(.45, .95, dot(d, normalize(vec3(-.25,-.92,.28))));
  return c;
}
void occlusion(vec3 p, out float ao, out float sh){
  ao = 1.; sh = 1.;
  for (int k = 0; k < 8; k++){
    vec4 s = uSlice[k];
    if (s.z < .01) continue;
    float dz = s.x - p.z;
    if (dz < .001) continue;
    ao *= 1. - .62 * s.z * cov(p.xy, k, log2(max(dz * 1.3 / uTexel, 1.)));
    vec2 o = uSun.xy / uSun.z * (dz + (s.y - s.x) * .4);
    sh *= 1. - .92 * s.z * cov(p.xy + o, k, log2(max(dz * .30 / uTexel, 1.)));
  }
}
vec3 tone(vec3 c){ c *= 1.12; return pow(clamp((c*(2.51*c+.03))/(c*(2.43*c+.59)+.14), 0., 1.), vec3(1./2.2)); }
vec3 finish(vec3 c, vec3 p){ float d = distance(p, uEye) * uFog.w; return mix(tone(c), uFog.rgb, 1. - exp(-d*d)); }
`;

const FS_BOX = `#version 300 es
precision highp float;
precision highp sampler2DArray;
in vec3 vP; in float vL; flat in vec4 vR;
uniform vec4 uZ[17];
uniform vec4 uCol[17];    // colour, metalness
uniform float uNear;      // 1 when single wires are wide on screen
uniform float uFade;
uniform float uDim;
uniform float uPlan;      // 1: the top view, a flat drawing with outlines instead of light and shadow
uniform float uLine;      // screen pixels in one line width
uniform vec3 uDieCol;
${LIGHT}
out vec4 o;
float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7)))*43758.5453); }
vec3 plan(int L, vec2 p, float px){
  vec3 c = pow(uCol[L].rgb, vec3(1. / 2.2));
  vec2 lo = p - vR.xy, hi = vR.zw - p, size = (vR.zw - vR.xy) / px;
  float w = min(size.x, size.y), kind = floor(uZ[L].w + .5);
  if (kind < -1.5) { if (w < 4.) discard; return c; }                                 // a via: a small square, once it is big enough to see
  if (uZ[L].y < .001 && L < 16) return c;                                                // the wells are only a tint
  float d = min(min(lo.x, hi.x), min(lo.y, hi.y));
  vec2 n = d == lo.x ? vec2(-1, 0) : d == hi.x ? vec2(1, 0) : d == lo.y ? vec2(0, -1) : vec2(0, 1);
  float line = (1. - smoothstep(.6, 1.5, d / px)) * smoothstep(3.5, 8., w);
  if (line > 0. && kind >= 0.) line *= 1. - smoothstep(.35, .75, cov(p + n * (d + uTexel * .9), int(kind), 0.)); // no line where two pieces of one wire meet
  return mix(c, mix(c, vec3(1), .36), line);
}
void main(){
  int L = int(vL + .5);
  vec3 drawn = vec3(0);
  if (uPlan > 0.) { drawn = mix(uDieCol, plan(L, vP.xy, fwidth(vP.x) * uLine), clamp(uDim / .8, 0., 1.)); if (uPlan > .995) { o = vec4(drawn, uFade); return; } }
  vec3 n = cross(dFdx(vP), dFdy(vP));
  vec3 a = abs(n);
  vec3 V = normalize(uEye - vP);
  n = a.z > max(a.x, a.y) ? vec3(0,0,1) : a.x > a.y ? vec3(1,0,0) : vec3(0,1,0);
  n *= dot(n, V) < 0. ? -1. : 1.;
  vec4 mat = uCol[L];
  float ao, sh; occlusion(vP, ao, sh);
  vec3 N = n;
  int own = int(floor(uZ[L].w + .5));
  if (n.z < .5 && own >= 0 && cov(vP.xy + n.xy * uTexel * 1.5, own, 0.) > .85) n = N = vec3(0,0,1); // a seam inside one wire
  if (n.z < .5) {
    float h = (vP.z - uZ[L].x) / max(uZ[L].y - uZ[L].x, .001);
    if (own >= 0) ao *= 1. - .55 * cov(vP.xy + n.xy * .32, own, log2(max(.22 / uTexel, 1.)));
    ao *= mix(.55, 1., h);
    N = normalize(n + vec3(0,0,.18));
  } else if (uNear > 0. && own >= 0) {           // soften the edges of wires
    float t = max(uTexel, .012);
    vec2 g = vec2(cov(vP.xy + vec2(t,0), own, 0.) - cov(vP.xy - vec2(t,0), own, 0.),
                  cov(vP.xy + vec2(0,t), own, 0.) - cov(vP.xy - vec2(0,t), own, 0.));
    N = normalize(vec3(-g * .8 * uNear, 1.));
    N.xy += (hash(floor(vP.xy * 90.)) - .5) * .02 * uNear;
  }
  vec3 R = reflect(-V, N);
  float ndl = max(dot(N, uSun), 0.);
  float fres = pow(clamp(1. - dot(N, V), 0., 1.), 5.);
  vec3 H = normalize(uSun + V);
  float spec = pow(clamp(dot(N, H), 0., 1.), 42.) * 1.5;
  vec3 metal = mat.rgb * (studio(R) * 1.35 * ao + .05 * ao) + mat.rgb * (ndl * .40 + spec) * sh;
  metal += fres * .25 * ao;
  vec3 dull = mat.rgb * (.20 * ao + ndl * .80 * sh) + (mat.a < 0. ? .008 : .05) * studio(R) * ao;    // below 0: fully matte
  vec3 c = mix(dull, metal, max(mat.a, 0.));
  vec3 gl = texture(uGlow, (vP.xy - uGlowWin.xy) * uGlowWin.zw).rgb * uGlowAmt;
  c += (mat.rgb * .9 + .06) * gl * mix(.6, 1., ao);
  c *= uDim;
  o = vec4(mix(finish(c, vP), drawn, uPlan), uFade);
}`;

const VS_COV = `#version 300 es
precision highp float;
layout(location=0) in vec4 aRect;
uniform vec2 uTile; uniform float uUnit; uniform vec4 uWin; uniform float uTexel; uniform vec4 uCut;
out float vA;
void main(){
  vec2 c = vec2(gl_VertexID & 1, gl_VertexID >> 1);
  vec2 a = clamp(uTile + aRect.xy * uUnit, uCut.xy, uCut.zw), b = clamp(uTile + aRect.zw * uUnit, uCut.xy, uCut.zw);
  vec2 s = b - a, w = max(s, vec2(uTexel));        // very thin wires keep their true density
  vA = (s.x / w.x) * (s.y / w.y);
  vec2 p = (a + b) * .5 + (c - .5) * w;
  gl_Position = vec4((p - uWin.xy) * uWin.zw * 2. - 1., 0., 1.);
}`;
const FS_COV = `#version 300 es
precision highp float; in float vA; out vec4 o; void main(){ o = vec4(vA); }`;

// The silicon under the wires, and the flattened picture of the whole chip used from far away.
const VS_PLANE = `#version 300 es
precision highp float;
uniform mat4 uVP; uniform vec4 uRect; uniform float uPz; out vec3 vP; out vec2 vUV;
void main(){ vec2 c = vec2(gl_VertexID & 1, gl_VertexID >> 1); vUV = c; vP = vec3(mix(uRect.xy, uRect.zw, c), uPz); gl_Position = uVP * vec4(vP, 1.); }`;
const FS_PLANE = `#version 300 es
precision highp float;
precision highp sampler2DArray;
in vec3 vP; in vec2 vUV;
uniform sampler2D uMap; uniform float uMapOn; uniform float uFade; uniform vec3 uBase; uniform float uDim; uniform vec4 uDie; uniform float uSoft; uniform float uPlan; uniform float uLine; uniform vec3 uDieCol; uniform vec4 uRect; uniform vec4 uSkip; uniform vec4 uPick; uniform vec3 uInk; uniform float uWide; uniform sampler2D uOver; uniform vec4 uOverRect; uniform vec4 uAbove; uniform float uDeep, uLod;
${LIGHT}
out vec4 o;
void main(){
  { vec2 e = fwidth(vP.xy); if (vP.x > uSkip.x + e.x && vP.x < uSkip.z - e.x && vP.y > uSkip.y + e.y && vP.y < uSkip.w - e.y) discard; } // a sharper picture lies here
  if (uMapOn > 1.5) {                     // a soft shadow on the table under the chip
    vec2 h = (uDie.zw - uDie.xy) * .5, q = vP.xy - (uDie.xy + uDie.zw) * .5;
    vec2 a = abs(q - uSoft * vec2(.55, -.42)) - h, b = abs(q) - h;
    float d = length(max(a, 0.)) + min(max(a.x, a.y), 0.), e = length(max(b, 0.));
    o = vec4(0, 0, 0, uFade * (.42 * exp(-max(d, 0.) / uSoft) * (1. - smoothstep(2.2, 4.2, d / uSoft)) + .30 * exp(-e / (uSoft * .16)))); return;
  }
  vec3 drawn = vec3(0); vec4 m = uMapOn > .5 ? texture(uMap, vUV) : vec4(0); float A = 1.;
  if (dot(uPick, vec4(1)) > .5) { A = 1. - pow(1. - min(1., dot(m, uPick)), uWide); if (A < .004) discard; m = vec4(uInk, 1); } // a single layer: how much of it covers this spot, in its own colour
  if (uPlan > 0.) {
    vec2 q = min(vP.xy - uRect.xy, uRect.zw - vP.xy) / (fwidth(vP.x) * uLine);
    float k = min(1., m.a * 1.7) / max(m.a, .001);   // from far away wires thin out to a tint, so make it stronger
    drawn = mix(uDieCol, m.rgb * k + uDieCol * (1. - m.a * k), clamp(uDim / .8, 0., 1.)); if (uMapOn < .5) drawn = mix(drawn, vec3(.36), 1. - smoothstep(.8, 1.6, min(q.x, q.y)));
    if (uPlan > .995) { o = vec4(drawn, uFade * A); return; }
  }
  vec3 V = normalize(uEye - vP), N = vec3(0,0,1);
  float ao, sh; occlusion(vP, ao, sh);
  if (uDeep > 0.) { vec2 q = (vP.xy - uOverRect.xy) / (uOverRect.zw - uOverRect.xy); vec4 k = 1. - textureLod(uOver, q, uLod) * uAbove * step(max(abs(q.x - .5), abs(q.y - .5)), .5); float open = pow(max(k.x * k.y * k.z * k.w, .001), uDeep); ao *= open; sh *= open; } // the shadow of the wires that are only drawn as a picture
  vec3 R = reflect(-V, N), c;
  m.rgb += .14 * (1. - m.a);              // bare silicon between the wires
  if (uMapOn > .5) {
    vec3 t = m.rgb * m.rgb;
    c = t * (studio(R) * 1.6 * ao + .42 * ao + .95 * sh);
  } else c = uBase * (.5 * ao + .9 * sh) + studio(R) * .05 * ao;
  vec3 gl = texture(uGlow, (vP.xy - uGlowWin.xy) * uGlowWin.zw).rgb * uGlowAmt;
  c += (uMapOn > .5 ? m.rgb * .8 + .05 : uBase + .05) * gl;
  o = vec4(mix(finish(c * uDim, vP), drawn, uPlan), uFade * A);
}`;

// Lights, outlines and threads drawn over the layout.
// the dark studio: charcoal behind the chip, black toward the edges, with a grain too fine to see that keeps the fade free of bands
const VS_BACK = `#version 300 es
out vec2 vQ; void main(){ vQ = vec2(gl_VertexID & 1, gl_VertexID >> 1); gl_Position = vec4(vQ * 2. - 1., 0., 1.); }`;
const FS_BACK = `#version 300 es
precision highp float; in vec2 vQ; out vec4 o; uniform vec3 uBg; uniform float uEdge; uniform vec2 uAt;
void main(){ vec2 d = vQ - uAt, r = mix(uAt, 1. - uAt, step(0., d)); float t = smoothstep(.12, 1., length(d / r));
  float n = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))); o = vec4(uBg * (1. - uEdge * .97 * t) + (n - .5) / 255., 1.); }`;
const VS_QUAD = `#version 300 es
precision highp float;
layout(location=0) in vec4 aBox;     // centre x, y, half width, half height (um)
layout(location=1) in vec4 aCol;
layout(location=2) in float aZ;
uniform mat4 uVP; uniform float uPad; uniform float uMinPx; uniform vec2 uView; uniform float uPxPerUm;
out vec2 vQ; out vec2 vH; out vec4 vC; out float vPad;
void main(){
  vec2 c = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2. - 1.;
  vec2 h = max(aBox.zw, vec2(uMinPx / uPxPerUm));
  float pad = uPad * max(h.x, h.y) + 2. / uPxPerUm;
  vQ = c * (h + pad); vH = h; vC = aCol; vPad = pad;
  gl_Position = uVP * vec4(aBox.xy + vQ, aZ, 1.);
}`;
const FS_QUAD = `#version 300 es
precision highp float;
in vec2 vQ; in vec2 vH; in vec4 vC; in float vPad; uniform float uMode; uniform float uPxPerUm; uniform float uPlan; uniform float uLine; out vec4 o;
void main(){
  vec2 q = abs(vQ) - vH; float d = length(max(q, 0.)) + min(max(q.x, q.y), 0.);
  float px = 1. / uPxPerUm;
  vec3 ink = vC.rgb; vec4 mark = vec4(0);
  if (uPlan > 0.) {
    float t = px * uLine, small = 1. - smoothstep(3., 9., min(vH.x, vH.y) / t), line = 1. - smoothstep(t * .7, t * 1.5, abs(d + t * .9));
    float a = max(line, (1. - smoothstep(-px, px, d)) * (uMode < .5 ? mix(.5, 1., small) : .10)) * vC.a;
    mark = vec4(ink * a, a);
    if (uMode < .5) { float rim = small * vC.a * smoothstep(0., t * .6, d) * (1. - smoothstep(t * 1.6, t * 2.4, d)); mark = vec4(mix(ink * a, vec3(.06) * rim, rim * (1. - a)), max(a, rim)); } // small ones get a dark rim
  }
  if (uMode < .5) {                        // a glowing cell
    float core = 1. - smoothstep(-px, px, d);
    float halo = exp(-max(d, 0.) / (vPad * .26)) * .55 * (1. - smoothstep(vPad * .7, vPad, d)) * (1. - core);
    o = mix(vec4(vC.rgb * (core * 1.05 + halo), core * .85) * vC.a, mark, uPlan);
  } else {                                  // an outline with a light fill
    float edge = 1. - smoothstep(px * .9, px * 2.1, abs(d));
    float a = max(edge, step(d, 0.) * .14) * vC.a;
    o = mix(vec4(vC.rgb * a, a), mark, uPlan);
  }
}`;
const VS_LINE = `#version 300 es
precision highp float;
layout(location=0) in vec3 aA; layout(location=1) in vec3 aB; layout(location=2) in vec4 aCol;
uniform mat4 uVP; uniform vec2 uView; uniform float uPx; out vec4 vC; out float vS;
void main(){
  vec4 a = uVP * vec4(aA, 1.), b = uVP * vec4(aB, 1.);
  vec2 d = normalize((b.xy / b.w - a.xy / a.w) * uView + 1e-5), n = vec2(-d.y, d.x);
  float t = float(gl_VertexID >> 1), s = float(gl_VertexID & 1) * 2. - 1.;
  vec4 p = mix(a, b, t); p.xy += n * s * (uPx + 1.) / uView * p.w; vS = s * (uPx + 1.) * .5; vC = aCol; gl_Position = p;
}`;
const FS_LINE = `#version 300 es
precision highp float; in vec4 vC; in float vS; uniform float uPx; uniform float uPlan; out vec4 o;
void main(){ float a = vC.a * clamp(uPx * .5 + .5 - abs(vS), 0., 1.); o = vec4(mix(vC.rgb, min(vC.rgb * 1.8 + .1, 1.), uPlan) * a, a); }`;

// ---------------------------------------------------------------- the chip the way a camera sees it
// Metal lines this fine and this evenly spaced split light into its colors, like the back of a CD. The colors come from the
// real spacing and direction of the wires, and from where the lamp is.
const FS_ATTR = `#version 300 es
precision highp float; in vec3 vP; in float vL; flat in vec4 vR; uniform vec4 uKind[17]; uniform float uFlat; out vec4 o;
void main(){                              // red, green: lines along x, wide and fine spacing. blue: lines along y. alpha: how much light comes straight back
  vec4 k = uKind[int(vL + .5)]; if (uFlat > .5) { o = vec4(k.yzw, k.x); return; } /* an analog chip: its colour, and alpha for how high it lies */ vec2 s = vR.zw - vR.xy; float a = k.x * step(min(s.x, s.y), 1.); bool x = s.x >= s.y;
  o = vec4(x ? a * k.y : 0., x ? a * k.z : 0., x ? 0. : a * k.w, k.x);
}`;
const FS_PHOTO = `#version 300 es
precision highp float;
in vec3 vP; in vec2 vUV; uniform sampler2D uAttr, uSpec; uniform vec4 uCore; uniform vec3 uLamp, uLook, uSide[2], uPitch; /* um from one line to the next: wide and fine lines along x, lines along y */ uniform float uFade, uFlat, uBow; uniform float uSpan, uFinish; out vec4 o; // uBow: how much of the rainbow is left, 1 from afar and less the closer you are
vec3 split(float path){ return texture(uSpec, vec2(path / 3., .5)).rgb; }
vec3 bend(vec4 m, vec2 s){                // the colours that fine lines throw, for the light of one lamp
  vec2 w = exp(-s.yx * s.yx); vec3 c = 4.0 * ((m.r * split(uPitch.x * abs(s.y)) + m.g * split(uPitch.y * abs(s.y))) * w.y + m.b * split(uPitch.z * abs(s.x)) * w.x); return mix(vec3(dot(c, vec3(.30, .55, .15))), c, .80 * uBow) * mix(.62, 1., uBow);
}
void main(){
  vec2 q = (vP.xy - uCore.xy) / (uCore.zw - uCore.xy), e = min(vP.xy - uCore.xy, uCore.zw - vP.xy); float in_ = min(e.x, e.y);
  vec2 s = normalize(uLamp - vP).xy + normalize(uLook - vP).xy; float r2 = dot(s, s);
  float back = .045 + 1.05 * exp(-r2 / .10) + .16 * exp(-r2 / .7);
  vec3 film = .5 + .5 * cos(6.28318 * 3.12 * sqrt(1. - min(r2, 1.8) / 3.8) / vec3(.61, .545, .455)), c;
  if (in_ > 0. && uFlat > .5) {           // few and wide shapes: no rainbow. Flat colours from the glass on top, metal that shines, and edges that catch the light
    vec2 uv = (vP.xy - uCore.xy) / uSpan, d = max(vec2(1.1 / 4096.), fwidth(uv) * .7); vec4 m = texture(uAttr, uv, -.7);
    vec2 up = vec2(texture(uAttr, uv + vec2(d.x, 0.)).a - texture(uAttr, uv - vec2(d.x, 0.)).a, texture(uAttr, uv + vec2(0., d.y)).a - texture(uAttr, uv - vec2(0., d.y)).a);
    vec2 t = s - up * 1.5; float r = dot(t, t), glow = .55 * exp(-r / .22) + .30 * exp(-r / 1.1), metal = smoothstep(.36, .46, m.a), thick = mix(2.2, .15, m.a);
    vec3 glass = .5 + .5 * cos(6.28318 * 2.92 * thick * sqrt(1. - min(r2, 1.8) / 3.8) / vec3(.61, .545, .455));
    c = m.rgb * mix(vec3(1.), .55 + .9 * glass, mix(.42, .16, metal)) * (.30 + mix(.75, 1.25, metal) * glow) + metal * vec3(1., .97, .92) * .55 * exp(-r / .035);
    c *= 1. - .55 * smoothstep(.02, .30, length(up)); c *= smoothstep(0., uSpan * .004, in_) * .35 + .65;
  } else if (in_ > 0.) {
    vec4 m = texture(uAttr, (vP.xy - uCore.xy) / uSpan, -.7);
    vec2 look = normalize(uLook - vP).xy; vec3 rays = bend(m, s) + .85 * bend(m, normalize(uSide[0] - vP).xy + look) + .72 * bend(m, normalize(uSide[1] - vP).xy + look);
    c = m.a * vec3(.90, .90, .89) * back * (.90 + (.14 + .10 * uFinish) * mix(vec3(.5), film, uBow)) + rays;
    // A faint angle-dependent passivation tint over the opening die, with no extra geometry or texture.
    c += .012 * uFinish * (.4 + .6 * m.a) * film;
    c *= smoothstep(0., uSpan * .004, in_) * .35 + .65;
  } else {                                // the rim: bare silicon under glass, with two fine lines
    float d = -in_ / uSpan;
    float l = smoothstep(.0009, .0, abs(d - .0034)) + .7 * smoothstep(.0009, .0, abs(d - .0066));
    c = vec3(.010) + film * film * back * .16 + l * (.03 + back * .25);
  }
  c = c * (1. + c / 6.) / (1. + c * .75); c = mix(c * 12.92, 1.055 * pow(max(c, vec3(1e-5)), vec3(1. / 2.4)) - .055, step(.0031308, c));
  o = vec4(c, 1.) * uFade;
}`;
// The same chip the way a camera sees it under a big, soft lamp: silver metal, and pale colours that change from block to block, because the wires lie closer in one place than in another
const FS_REAL = `#version 300 es
precision highp float;
in vec3 vP; in vec2 vUV; uniform sampler2D uAttr, uSpec; uniform vec4 uCore; uniform vec3 uLamp, uLook, uSide[2], uPitch; uniform float uFade, uSpan, uBow; out vec4 o; // uBow: see above
vec3 split(float path){ return texture(uSpec, vec2(path / 3., .5)).rgb; }
// the colours one set of lines throws. The lamp is wide, so neighbouring colours run together a little and turn pale
vec3 rays(float amount, float pitch, float along, float across){ float p = pitch * abs(across); return amount * exp(-along * along) * (split(p) * .5 + (split(p * .93) + split(p * 1.07)) * .25); }
vec3 glass(float thick, float r2){ return .5 + .5 * cos(6.28318 * thick * sqrt(1. - min(r2, 1.8) / 3.8) / vec3(.61, .545, .455)); }
void main(){
  vec2 uv = (vP.xy - uCore.xy) / uSpan, e = min(vP.xy - uCore.xy, uCore.zw - vP.xy); float in_ = min(e.x, e.y);
  vec3 V = normalize(uLook - vP), A = normalize(uLamp - vP), B = normalize(uSide[0] - vP), C = normalize(uSide[1] - vP);
  vec2 s = A.xy + V.xy, b = B.xy + V.xy, d = C.xy + V.xy; float r2 = dot(s, s);
  float soft = .25 + .34 * exp(-r2 / 1.1) + .70 * exp(-r2 / .13) + .10 * exp(-dot(b, b) / .9) + .10 * exp(-dot(d, d) / .9); // a big soft lamp, and two smaller ones
  vec3 c;
  if (in_ > 0.) {
    vec4 m = texture(uAttr, uv, -.8), near = texture(uAttr, uv, 2.5), wide = texture(uAttr, uv, 4.5);
    vec3 tint = glass(2.7 + .9 * wide.g + .9 * wide.r + .7 * wide.b, r2);         // the glass on top is a little thicker where there are more wires
    vec3 metal = m.a * vec3(.90, .895, .88) * mix(vec3(1), .72 + .56 * tint, .42 * mix(.45, 1., uBow));
    // wires lie further apart where there are fewer of them, so the colours change from place to place
    vec3 full = clamp(near.rgb * vec3(1.5, 2.2, 1.6), 0., 1.), gap = uPitch * mix(vec3(1.75), vec3(.82), full);
    vec3 lit = vec3(0); vec2 L[3] = vec2[3](s, b, d); float W[3] = float[3](1., .8, .66);
    for (int i = 0; i < 3; i++) { vec2 q = L[i]; lit += W[i] * (rays(m.r, gap.x, q.x, q.y) + rays(m.g, gap.y, q.x, q.y) + rays(m.b, gap.z, q.y, q.x)); }
    float g = dot(lit, vec3(.30, .55, .15)); lit = mix(vec3(g), lit, .80 * uBow) * mix(.62, 1., uBow);        // pale, like through glass
    c = metal * soft * .74 + lit * 2.35;
    // the glass on top is smooth, so it mirrors the lamp: a wide, soft window of light that slides over the chip as it turns. Bright metal takes less of it
    vec2 k = abs(s) - vec2(.30, .17); float lamp = 1. - smoothstep(-.05, .09, length(max(k, 0.)) + min(max(k.x, k.y), 0.)), fres = .045 + .5 * pow(1. - V.z, 5.);
    c += (lamp * 1.15 + .08) * fres * vec3(.97, .985, 1.) + lamp * metal * .15 / (1. + 1.6 * near.a);
    c *= 1. + .35 * (m.a - near.a) * (1.3 - .5 * m.a);
    c *= smoothstep(0., uSpan * .004, in_) * .4 + .6;
  } else {
    float t = -in_ / uSpan, l = smoothstep(.0009, .0, abs(t - .0034)) + .7 * smoothstep(.0009, .0, abs(t - .0066));
    vec3 f = glass(3.12, r2); c = mix(vec3(dot(f, vec3(.33))), f, .5) * soft * .17 + .012 + l * soft * .30;
  }
  c = c * (1. + c / 6.) / (1. + c * .62); c = mix(c * 12.92, 1.055 * pow(max(c, vec3(1e-5)), vec3(1. / 2.4)) - .055, step(.0031308, c));
  o = vec4(c, 1.) * uFade;
}`;
function spectrum(n = 512) {                     // what the eye sees when light of one path difference (0 to 3 um) adds up, for a lamp that is not a point
  const g = (x, a, m, s, t) => a * Math.exp(-.5 * ((x - m) * (x < m ? s : t)) ** 2), F = new Float32Array(n * 3), out = new Uint8Array(n * 4); let top = 0;
  for (let i = 0; i < n; i++) for (const m of [1, 2, 3]) for (let k = -8; k <= 8; k++) {
    const d = k / 4, l = i / (n - 1) * 3000 / m * (1 + d * .05); if (l < 380 || l > 760) continue; const w = Math.exp(-.5 * d * d) / m ** 1.1;
    const X = g(l, 1.056, 599.8, .0264, .0323) + g(l, .362, 442, .0624, .0374) + g(l, -.065, 501.1, .049, .0382), Y = g(l, .821, 568.8, .0213, .0247) + g(l, .286, 530.9, .0613, .0322), Z = g(l, 1.217, 437, .0845, .0278) + g(l, .681, 459, .0385, .0725);
    F[i * 3] += w * (3.2406 * X - 1.5372 * Y - .4986 * Z); F[i * 3 + 1] += w * (-.9689 * X + 1.8758 * Y + .0415 * Z); F[i * 3 + 2] += w * (.0557 * X - .204 * Y + 1.057 * Z);
  }
  for (const v of F) top = Math.max(top, v); for (let i = 0; i < n; i++) { const c = [0, 1, 2].map(k => F[i * 3 + k] / top), lo = Math.min(0, ...c); c.forEach((v, k) => { out[i * 4 + k] = Math.min(255, (v - lo) * 255); }); out[i * 4 + 3] = 255; } return out;
}
const srgb = h => [1, 3, 5].map(i => { const v = parseInt(h.slice(i, i + 2), 16) / 255; return v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; });
export const hex = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255);
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, x) => { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };

// ---------------------------------------------------------------- layout files
// Each file is a gzipped binary written out as text (base64), so any web host will serve it.
const cache = {};
const TUNE = { deep: 1.8, lod: 2.8, wide: 2.2, li1: .22 };
const SHADE = { met1: 0, li1: .2, poly: .46, diff: .50 };
export const forget = () => { for (const k in cache) delete cache[k]; }; // the layouts that were read, for a page that is left
export function loadChip(url, onProgress) {
  return cache[url] ??= (async () => {
    const res = await fetch(url); if (!res.ok) throw new Error('Could not load ' + url);
    let got = 0; const counted = res.body.pipeThrough(new TransformStream({ transform(c, ctl) { got += c.length; onProgress?.(got); ctl.enqueue(c); } }));
    const text = atob((await new Response(counted).text()).trim()), bytes = new Uint8Array(text.length); for (let i = 0; i < bytes.length; i++) bytes[i] = text.charCodeAt(i);
    return new Layout(await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
  })().catch(e => { delete cache[url]; throw e; });
}

class Layout {
  constructor(raw) {
    const n = new DataView(raw).getUint32(0, true);
    const h = JSON.parse(new TextDecoder().decode(new Uint8Array(raw, 4, n)));
    Object.assign(this, h);
    let p = 4 + n;
    const take = (T, k) => { const a = new T(raw.slice(p, p + k * T.BYTES_PER_ELEMENT)); p += k * T.BYTES_PER_ELEMENT; return a; };
    const I = Int16Array, W = Uint16Array, L = Int32Array;
    this.lx = take(I, h.nLib); this.ly = take(I, h.nLib); this.lw = take(I, h.nLib); this.lh = take(I, h.nLib);
    this.rt = take(W, h.nRuns); this.rc = take(W, h.nRuns); this.rn = take(W, h.nRuns);
    this.ix = take(I, h.nInst); this.iy = take(I, h.nInst);
    this.wt = take(W, h.nWR); this.wl = take(W, h.nWR); this.wn = take(W, h.nWR);
    this.wx = take(L, h.nWire); this.wy = take(L, h.nWire); this.ww = take(L, h.nWire); this.wh = take(L, h.nWire);
    // undo the delta coding
    let k = 0;
    for (let r = 0; r < h.nRuns; r++) { let x = 0, y = 0; for (let i = 0; i < this.rn[r]; i++, k++) { x += this.ix[k]; y += this.iy[k]; this.ix[k] = x; this.iy[k] = y; } }
    k = 0;
    for (let r = 0; r < h.nWR; r++) { let x = 0, y = 0; for (let i = 0; i < this.wn[r]; i++, k++) { x += this.wx[k]; y += this.wy[k]; this.wx[k] = x; this.wy[k] = y; } }
    // where each cell's boxes start, and which runs belong to each tile
    let at = 0;
    this.cells = h.cells.map(([name, runs, bb]) => { const c = { name, bb, runs: runs.map(([l, m]) => { const o = [l, at, m]; at += m; return o; }) }; return c; });
    // how far, in um, a cell can stand out over the left, lower, right and upper side of the tile it is stored in. Some are turned around, and the write decoder is one cell as tall as its memory
    const R = this.reach = [1, 1, 9.5, 9.5]; for (const c of new Set(this.rc)) { const b = this.cells[c >> 2].bb, x = c & 1 ? [-b[2], -b[0]] : [b[0], b[2]], y = c & 2 ? [-b[3], -b[1]] : [b[1], b[3]]; R[0] = Math.max(R[0], -x[0]); R[1] = Math.max(R[1], -y[0]); R[2] = Math.max(R[2], x[1]); R[3] = Math.max(R[3], y[1]); }
    const T = h.nt * h.nt;
    this.tileRuns = Array.from({ length: T }, () => []); this.tileWires = Array.from({ length: T }, () => []);
    for (let r = 0, s = 0; r < h.nRuns; s += this.rn[r++]) this.tileRuns[this.rt[r]].push([this.rc[r] >> 2, this.rc[r] & 3, s, this.rn[r]]);
    for (let r = 0, s = 0; r < h.nWR; s += this.wn[r++]) this.tileWires[this.wt[r]].push([this.wl[r], s, this.wn[r]]);
    this.index = Object.fromEntries(h.layers.map((l, i) => [l[0], i]));
    // a long wire is stored where it starts, so cut it into one piece per tile
    const S = h.tile, M = 9 / h.unit; this.tilePieces = Array.from({ length: T }, () => []);
    this.tileWires.forEach((runs, t) => { const tx = t % h.nt, ty = Math.floor(t / h.nt); for (const [l, s, n] of runs) for (let i = s; i < s + n; i++) {
      const x0 = this.wx[i], y0 = this.wy[i], x1 = x0 + this.ww[i], y1 = y0 + this.wh[i]; if (x1 <= S + M && y1 <= S + M) continue; this.ww[i] = 0;
      for (let b = 0; b * S < y1 && ty + b < h.nt; b++) for (let a = 0; a * S < x1 && tx + a < h.nt; a++) { const X0 = Math.max(x0, a * S), Y0 = Math.max(y0, b * S), X1 = tx + a === h.nt - 1 ? x1 : Math.min(x1, (a + 1) * S), Y1 = ty + b === h.nt - 1 ? y1 : Math.min(y1, (b + 1) * S); if (X1 > X0 && Y1 > Y0) this.tilePieces[t + a + b * h.nt].push(l, X0 - a * S, Y0 - b * S, X1 - a * S, Y1 - b * S); } } });
  }
  // Boxes of one tile, sorted from the top layer down. kind: 'wires' (routing and vias) or 'gates'.
  expand(t, kind, keep) {
    const nl = this.layers.length, count = new Uint32Array(nl), jobs = [];
    const bare = kind !== 'wires' || !!this.only, more = this.only?.wires && kind === 'wires' ? (this.only.tiles ??= this.share(this.only.wires))[t] || [] : bare ? [] : this.tilePieces[t];
    if (!bare) for (const [l, s, n] of this.tileWires[t]) if (keep(l)) { count[l] += n; jobs.push([0, l, s, n]); }
    for (let i = 0; i < more.length; i += 5) if (keep(more[i])) count[more[i]]++;
    for (const [c, f, s, n] of this.tileRuns[t]) {
      const cell = this.cells[c], gate = !/_PR|VIA/.test(cell.name); if (this.only && (!gate || !this.only.cells.test(cell.name))) continue;
      if (gate !== (kind === 'gates')) continue;
      if (this.only?.rects) { // keep just the copies whose middle lies in one of the chosen spots
        const [mx, my] = this.middle(cell), S = this.tile, tx = (t % this.nt) * S, ty = Math.floor(t / this.nt) * S, u = this.unit;
        for (let i = s; i < s + n; i++) { const x = (tx + this.ix[i] + (f & 1 ? -mx : mx)) * u, y = (ty + this.iy[i] + (f >> 1 ? -my : my)) * u; if (this.only.rects.some(r => x > r[0] && x < r[0] + r[2] && y > r[1] && y < r[1] + r[3])) for (const [l, o, m] of cell.runs) if (keep(l)) { count[l] += m; jobs.push([1, l, i, 1, o, m, f]); } }
        continue;
      }
      for (const [l, o, m] of cell.runs) if (keep(l)) { count[l] += n * m; jobs.push([1, l, s, n, o, m, f]); }
    }
    const start = new Uint32Array(nl + 1); let sum = 0;
    for (let l = nl - 1; l >= 0; l--) { start[l] = sum; sum += count[l]; }
    const buf = new ArrayBuffer(sum * 20), F = new Float32Array(buf), at = start.slice();
    for (const j of jobs) {
      const l = j[1]; let q = at[l] * 5;
      if (!j[0]) for (let i = j[2], e = i + j[3]; i < e; i++) { F[q] = this.wx[i]; F[q + 1] = this.wy[i]; F[q + 2] = this.wx[i] + this.ww[i]; F[q + 3] = this.wy[i] + this.wh[i]; F[q + 4] = l; q += 5; }
      else {
        const [, , s, n, o, m, f] = j, fx = f & 1, fy = f >> 1;
        for (let i = s; i < s + n; i++) { const X = this.ix[i], Y = this.iy[i];
          for (let b = o; b < o + m; b++) {
            const x0 = this.lx[b], y0 = this.ly[b], x1 = x0 + this.lw[b], y1 = y0 + this.lh[b];
            F[q] = fx ? X - x1 : X + x0; F[q + 1] = fy ? Y - y1 : Y + y0; F[q + 2] = fx ? X - x0 : X + x1; F[q + 3] = fy ? Y - y0 : Y + y1; F[q + 4] = l; q += 5; } }
      }
      at[l] = q / 5;
    }
    for (let i = 0; i < more.length; i += 5) { const l = more[i]; if (!keep(l)) continue; const q = at[l]++ * 5; F[q] = more[i + 1]; F[q + 1] = more[i + 2]; F[q + 2] = more[i + 3]; F[q + 3] = more[i + 4]; F[q + 4] = l; }
    const range = []; for (let l = 0; l < nl; l++) range.push([start[l], count[l]]);
    return { data: F, n: sum, range };
  }
  share(set) {                                   // sort a part's own wires into the tiles they cross
    const S = this.tile, k = .005 / this.unit, out = {};
    for (const [name, v] of Object.entries(set)) { const l = this.index[name]; for (let i = 0; i < v.length; i += 4) { const x0 = v[i] * k, y0 = v[i + 1] * k, x1 = x0 + v[i + 2] * k, y1 = y0 + v[i + 3] * k;
      for (let b = Math.floor(y0 / S); b * S < y1 && b < this.nt; b++) for (let a = Math.floor(x0 / S); a * S < x1 && a < this.nt; a++) (out[a + b * this.nt] ??= []).push(l, Math.max(x0, a * S) - a * S, Math.max(y0, b * S) - b * S, Math.min(x1, (a + 1) * S) - a * S, Math.min(y1, (b + 1) * S) - b * S); } }
    return out;
  }
  middle(cell) {                                 // the middle of a cell, from its own silicon and wires
    if (cell.mid) return cell.mid; let a = 1e9, b = 1e9, c = -1e9, d = -1e9;
    for (const [, o, m] of cell.runs) for (let i = o; i < o + m; i++) { a = Math.min(a, this.lx[i]); b = Math.min(b, this.ly[i]); c = Math.max(c, this.lx[i] + this.lw[i]); d = Math.max(d, this.ly[i] + this.lh[i]); }
    return cell.mid = [(a + c) / 2, (b + d) / 2];
  }
  // The gate under a point, in um.
  cellAt(x, y) {
    const u = this.unit, T = this.tile * u, tx = Math.floor(x / T), ty = Math.floor(y / T);
    for (let j = ty; j >= ty - 1; j--) for (let i = tx; i >= tx - 1; i--) for (const di of [0, 1]) for (const dj of [0, 1]) {
      const a = i + di, b = j + dj; if (a < 0 || b < 0 || a >= this.nt || b >= this.nt) continue;
      for (const [c, f, s, n] of this.tileRuns[b * this.nt + a]) {
        const cell = this.cells[c]; if (/VIA|_PR/.test(cell.name)) continue;
        const bb = cell.bb, w = bb[2] - .19, h = 2.72;
        for (let k = s; k < s + n; k++) { const X = this.ix[k] * u + a * T, Y = this.iy[k] * u + b * T, x0 = f & 1 ? X - w : X, y0 = f >> 1 ? Y - h : Y;
          if (x >= x0 && x < x0 + w && y >= y0 && y < y0 + h) return { name: cell.name, x: x0, y: y0, w, h }; }
      }
    }
    return null;
  }
}

// ---------------------------------------------------------------- the view
const m4 = {
  mul(a, b) { const o = new Float32Array(16); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) { let s = 0; for (let k = 0; k < 4; k++) s += a[k * 4 + r] * b[c * 4 + k]; o[c * 4 + r] = s; } return o; },
  persp(f, a, n, z) { const t = 1 / Math.tan(f / 2); return new Float32Array([t / a, 0, 0, 0, 0, t, 0, 0, 0, 0, (z + n) / (n - z), -1, 0, 0, 2 * z * n / (n - z), 0]); },
  look(e, c, u) { const z = norm(sub(e, c)), x = norm(cross(u, z)), y = cross(z, x); return new Float32Array([x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0, -dot(x, e), -dot(y, e), -dot(z, e), 1]); },
};
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = a => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };

const VIA = /^(licon|mcon|cont|via\d?)$/;
export class ChipView {
  // opts: palette {layer: [colour, metalness]}, slices [layers that cast shadows], bg, top [layers always drawn]
  constructor(canvas, layout, opts) {
    this.cv = canvas; this.L = layout; this.o = opts; layout.only = null;
    const gl = this.gl = canvas.getContext('webgl2', { antialias: true, alpha: false, powerPreference: 'high-performance' });
    if (!gl) throw new Error('This browser has no WebGL2');
    this.W = layout.size[0]; this.H = layout.size[1];
    this.cam = { x: this.W / 2, y: this.H / 2, z: 0, width: this.W * 1.5, az: -30, el: 50 };
    this.lift = 0; this.off = layout.layers.map(() => 0); this.alpha = layout.layers.map(() => 1); this.vis = layout.layers.map(() => 1); this.dim = 1; this.glowAmt = 0; this.mapFade = 1; this.room = opts.room ?? 0; this.bg = hex(opts.bg); this.cut = null;
    this.names = layout.layers.map(l => l[0]);
    this.slices = opts.slices.map(n => layout.index[n]); this.outlined = [...this.slices, ...(opts.outlined || []).map(n => layout.index[n])].slice(0, 8); // layers whose coverage is known, so their outlines can skip seams
    this.topSet = new Set((opts.top || []).map(n => layout.index[n]));
    this.prog = {}; for (const [k, v, f] of [['box', VS_BOX, FS_BOX], ['cov', VS_COV, FS_COV], ['plane', VS_PLANE, FS_PLANE], ['quad', VS_QUAD, FS_QUAD], ['line', VS_LINE, FS_LINE]]) this.prog[k] = this.build(v, f);
    this.empty = gl.createVertexArray();
    this.wires = new Map(); this.gates = new Map(); this.frame = 0;
    this.covN = opts.covSize || 1024; this.makeCov();
    this.glowTex = this.tex(256, 256, gl.RGBA8, gl.RGBA); this.glowFbo = this.fbo(this.glowTex);
    this.white = this.tex(1, 1, gl.RGBA8, gl.RGBA);
    if (opts.top) { const all = this.merge(t => layout.expand(t, 'wires', l => this.topSet.has(l))), [grid, rest] = opts.power ? this.split(all, this.isPower(all.data, opts.power)) : [null, all]; this.top = this.upload(this.squares(rest, layout.tile * layout.nt, 16)); this.grid = grid?.n ? this.upload(this.squares(grid, layout.tile * layout.nt, 16)) : null; }
    this.gridOn = 1; this.gridA = 1;         // the power lines: wanted, and how much of them is there now
    this.quads = {}; this.lines = {};
    this.dpr = Math.min(devicePixelRatio || 1, opts.maxDpr || 2);
    canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); this.lost = true; opts.onLost?.(); });
  }
  build(v, f) {
    const gl = this.gl, p = gl.createProgram();
    for (const [t, s] of [[gl.VERTEX_SHADER, v], [gl.FRAGMENT_SHADER, f]]) { const h = gl.createShader(t); gl.shaderSource(h, s); gl.compileShader(h); if (!gl.getShaderParameter(h, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(h)); gl.attachShader(p, h); }
    gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
    const u = {}; for (let i = 0, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i < n; i++) { const a = gl.getActiveUniform(p, i), k = a.name.replace('[0]', ''); u[k] = gl.getUniformLocation(p, a.name); }
    return { p, u };
  }
  tex(w, h, internal, format, mips) {
    const gl = this.gl, t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texStorage2D(gl.TEXTURE_2D, mips ? Math.floor(Math.log2(Math.max(w, h))) + 1 : 1, internal, w, h);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mips ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    if (mips) { const x = gl.getExtension('EXT_texture_filter_anisotropic'); if (x) gl.texParameterf(gl.TEXTURE_2D, x.TEXTURE_MAX_ANISOTROPY_EXT, 8); }
    return t;
  }
  fbo(t) { const gl = this.gl, f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0); gl.bindFramebuffer(gl.FRAMEBUFFER, null); return f; }
  makeCov() {
    const gl = this.gl, N = this.covN; this.cov = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D_ARRAY, this.cov);
    gl.texStorage3D(gl.TEXTURE_2D_ARRAY, Math.log2(N) + 1, gl.R8, N, N, 8);
    for (const [a, b] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D_ARRAY, a, b);
    this.covFbo = this.outlined.map((_, k) => { const f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, this.cov, 0, k); return f; });
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); this.win = null;
  }
  merge(get) {                                  // join tiles into one buffer with chip coordinates
    const L = this.L, parts = [], nl = L.layers.length; let n = 0;
    for (let t = 0; t < L.nt * L.nt; t++) { const e = get(t); if (!e.n) continue; const ox = (t % L.nt) * L.tile, oy = Math.floor(t / L.nt) * L.tile; for (let i = 0; i < e.n; i++) { e.data[i * 5] += ox; e.data[i * 5 + 2] += ox; e.data[i * 5 + 1] += oy; e.data[i * 5 + 3] += oy; } parts.push(e); n += e.n; }
    const data = new Float32Array(n * 5), range = Array.from({ length: nl }, () => [0, 0]); let at = 0;
    for (let l = nl - 1; l >= 0; l--) { range[l][0] = at; for (const e of parts) { const [s, c] = e.range[l]; if (c) { data.set(e.data.subarray(s * 5, (s + c) * 5), at * 5); at += c; } } range[l][1] = at - range[l][0]; }
    return { data, n, range };
  }
  // The power lines repeat across the chip: width, distance, then where they start. A box is part of one if it lies inside it.
  // Their square pins stand at the edges of the chip; no signal is that wide
  isPower(D, power) {
    const L = this.L, u = L.unit, inside = (a, b, [w, step, ...from]) => from.some(s => ((a * u - s + .05) % step + step) % step + (b - a) * u <= w + .1), [[up, tall], [flat, wide]] = Object.entries(power).map(([n, p]) => [L.index[n], p]);
    return i => { const l = D[i + 4], x = l !== flat && inside(D[i], D[i + 2], tall), y = l !== up && inside(D[i + 1], D[i + 3], wide), pin = Math.min(D[i + 2] - D[i], D[i + 3] - D[i + 1]) * u > 3; return pin || (l === up ? x : l === flat ? y : x && y); };
  }
  split(e, test) {
    const mine = Array.from({ length: e.n }, (_, i) => test(i * 5)); return [true, false].map(want => {
      const data = new Float32Array(mine.filter(m => m === want).length * 5), range = e.range.map(() => [0, 0]); let at = 0;
      for (let l = e.range.length - 1; l >= 0; l--) { const [s, c] = e.range[l]; range[l][0] = at; for (let i = s; i < s + c; i++) if (mine[i] === want) { data.set(e.data.subarray(i * 5, i * 5 + 5), at * 5); at++; } range[l][1] = at - range[l][0]; }
      return { data, n: at, range }; });
  }
  tops(on, lo, hi, verts, u) { const all = [-20, -20, this.W + 20, this.H + 20], M = this.gl.TRIANGLE_STRIP; for (const e of [this.top, on && this.grid]) if (e) u ? this.carve(u, e, lo, hi, verts, M, all) : this.drawLayers(e, lo, hi, verts, M); }
  // Sort the boxes of every layer into small squares, so that later only the squares in the picture are drawn. Long wires get a group of their own
  squares(e, size, n) {
    const u = this.L.unit, step = size / n, D = e.data, out = new Float32Array(D.length), parts = [], count = new Uint32Array(n * n + 1), at = new Uint32Array(n * n + 1), where = new Uint16Array(e.n);
    for (const [s, c] of e.range) {
      const list = []; count.fill(0);
      for (let i = s, q = s * 5; i < s + c; i++, q += 5) { const w = D[q + 2] - D[q], h = D[q + 3] - D[q + 1], a = clamp((D[q] + D[q + 2]) / 2 / step | 0, 0, n - 1), b = clamp((D[q + 1] + D[q + 3]) / 2 / step | 0, 0, n - 1); count[where[i] = Math.max(w, h) > step * 1.5 ? n * n : b * n + a]++; }
      for (let k = 0, sum = s; k <= n * n; k++) { at[k] = sum; if (count[k]) list.push([sum, count[k], 1e9, 1e9, -1e9, -1e9]); sum += count[k]; }
      for (let i = s, q = s * 5; i < s + c; i++, q += 5) { const o = at[where[i]]++ * 5; for (let k = 0; k < 5; k++) out[o + k] = D[q + k]; }
      for (const r of list) { for (let o = r[0] * 5, z = (r[0] + r[1]) * 5; o < z; o += 5) { if (out[o] < r[2]) r[2] = out[o]; if (out[o + 1] < r[3]) r[3] = out[o + 1]; if (out[o + 2] > r[4]) r[4] = out[o + 2]; if (out[o + 3] > r[5]) r[5] = out[o + 3]; } for (let k = 2; k < 6; k++) r[k] *= u; }
      parts.push(list);
    }
    e.data = out; e.parts = parts; return e;
  }
  upload(e) {
    const gl = this.gl, vao = gl.createVertexArray(), b = gl.createBuffer(); gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, e.data, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.enableVertexAttribArray(1); gl.vertexAttribDivisor(0, 1); gl.vertexAttribDivisor(1, 1); gl.bindVertexArray(null);
    return { vao, b, n: e.n, range: e.range, parts: e.parts, used: this.frame };
  }
  tileOf(kind, t) {
    const m = this[kind], all = this.budget > 1e8; let e = m.get(t); // all: every block at once, for the picture of the whole chip. Those are sorted into squares later, in a quiet moment
    if (!e) { if (!all && this.made && performance.now() - this.began > 7) this.budget = 0; if (this.budget <= 0) return null; this.budget--; this.made = true; e = this.make(kind, t, all); this.fresh = true; }
    e.used = this.frame; return e;
  }
  make(kind, t, plain) {
    const m = this[kind], old = m.get(t), box = this.L.expand(t, kind, l => !this.topSet.has(l)), e = this.upload(plain ? box : this.squares(box, this.L.tile, 5)); e.plain = plain; e.used = old ? old.used : this.frame;
    if (old) { this.gl.deleteBuffer(old.b); this.gl.deleteVertexArray(old.vao); } m.set(t, e); return e;
  }
  // while nothing moves: sort one of the blocks in the picture. It looks the same, but is quicker to draw from then on
  tidy() { if (this.lost || !this.shown) return; for (const [kind, list] of this.shown) for (const [t, e] of list) if (e.plain && this[kind].get(t) === e) { this.make(kind, t, false); return; } }
  // give back everything big: the pictures of the chip and all its blocks. bakeMap makes them again
  dropSheets() { for (const t of new Set((this.sheets?.list || []).map(s => s.tex))) this.gl.deleteTexture(t); this.sheets = null; }
  letGo() { const gl = this.gl; this.dropSheets(); this.loads = (this.loads || 0) + 1; for (const t of [this.map, this.shot, this.near?.map]) if (t) gl.deleteTexture(t); this.map = this.shot = this.near = null; this.drop(0, 0, -1); this.shown = null; this.win = null; }
  // the picture of the whole chip is painted: let go of the blocks that are far from this place. They are made again if they are ever needed
  drop(x, y, wide) {
    const T = this.L.tile * this.L.unit, n = this.L.nt; for (const kind of ['wires', 'gates']) for (const [t, e] of [...this[kind]]) { const X = (t % n) * T, Y = Math.floor(t / n) * T; if (Math.hypot(Math.max(X - x, 0, x - X - T), Math.max(Y - y, 0, y - Y - T)) < wide) continue; this.gl.deleteBuffer(e.b); this.gl.deleteVertexArray(e.vao); this[kind].delete(t); }
  }
  // get the blocks around a place ready, nearest first, whenever the browser has nothing to do. wide: how far for the wires, close: how far for the gates, in um
  warm(x, y, wide, close) {
    const T = this.L.tile * this.L.unit, n = this.L.nt, jobs = []; for (let t = 0; t < n * n; t++) { const X = (t % n) * T, Y = Math.floor(t / n) * T, d = Math.hypot(Math.max(X - x, 0, x - X - T), Math.max(Y - y, 0, y - Y - T)); if (d < close) jobs.push([d, 'gates', t]); if (d < wide) jobs.push([d + 1, 'wires', t]); }
    jobs.sort((a, b) => a[0] - b[0]); const idle = window.requestIdleCallback || (f => setTimeout(() => f({ timeRemaining: () => 5 }), 50)); const loads = this.loads;
    const go = d => { while (jobs.length && d.timeRemaining() > 4) { const [, kind, t] = jobs.shift(), e = this[kind].get(t); if (this.lost || this.loads !== loads) return; if (!e || e.plain) this.make(kind, t, false); } if (jobs.length) idle(go); }; idle(go);
  }
  trim(kind, max) { const m = this[kind]; if (m.size <= max) return; const a = [...m].sort((p, q) => p[1].used - q[1].used); for (const [t, e] of a.slice(0, m.size - max)) if (e.used !== this.frame) { this.gl.deleteBuffer(e.b); this.gl.deleteVertexArray(e.vao); m.delete(t); } }
  bindRange(e, start) { const gl = this.gl; gl.bindVertexArray(e.vao); gl.bindBuffer(gl.ARRAY_BUFFER, e.b); gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 20, start * 20); gl.vertexAttribPointer(1, 1, gl.FLOAT, false, 20, start * 20 + 16); }
  drawLayers(e, lo, hi, verts, mode) { // layers lo..hi sit next to each other in the buffer
    const s = e.range[hi][0], n = e.range[lo][0] + e.range[lo][1] - s; if (n <= 0) return; this.bindRange(e, s); this.gl.drawArraysInstanced(mode, 0, verts, n);
  }
  z(l) { const a = this.L.layers[l], g = this.o.liftGroup ? this.o.liftGroup[a[0]] : l; const d = this.lift * g + this.off[l]; return [a[1] + d, a[2] + d]; }

  // ---- shadows: redraw the coverage maps when the view has moved enough
  updateCov() {
    const gl = this.gl, c = this.cam, far = this.usesMap();
    let S = Math.min(Math.max(c.width * (c.flat > .995 ? 1.16 : 1.9), 3), Math.max(this.W, this.H) * 1.12); S = 2 ** (Math.ceil(Math.log2(S) * 2) / 2);
    const step = S / 8, cx = Math.round(c.x / step) * step, cy = Math.round(c.y / step) * step;
    const key = [S, cx, cy, far, !!this.L.only, this.vis.join(''), this.cut, this.gridA > .5].join(); if (this.win?.key === key && !this.fresh) return; this.fresh = false;
    const N = this.covN, x = cx - S / 2, y = cy - S / 2, texel = S / N; this.win = { key, x, y, S, texel };
    const { p, u } = this.prog.cov; gl.useProgram(p); gl.viewport(0, 0, N, N); gl.disable(gl.DEPTH_TEST); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); gl.disable(gl.CULL_FACE);
    gl.uniform1f(u.uUnit, this.L.unit); this.cutTo(u); gl.uniform4f(u.uWin, x, y, 1 / S, 1 / S); gl.uniform1f(u.uTexel, texel);
    const tiles = this.tilesIn(x, y, x + S, y + S);
    this.outlined.forEach((l, k) => {
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.covFbo[k]); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
      if (!this.vis[l]) return;
      if (this.topSet.has(l)) { if (this.L.only) return; gl.uniform2f(u.uTile, 0, 0); this.tops(this.gridA > .5, l, l, 4); return; }
      if (far) return;
      for (const t of tiles) { gl.uniform2f(u.uTile, (t % this.L.nt) * this.L.tile * this.L.unit, Math.floor(t / this.L.nt) * this.L.tile * this.L.unit);
        for (const kind of ['wires', 'gates']) { const e = this[kind].get(t); if (e) this.drawLayers(e, l, l, 4, gl.TRIANGLE_STRIP); } }
    });
    gl.bindTexture(gl.TEXTURE_2D_ARRAY, this.cov); gl.generateMipmap(gl.TEXTURE_2D_ARRAY); gl.disable(gl.BLEND); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }
  tilesIn(x0, y0, x1, y1) {
    const T = this.L.tile * this.L.unit, n = this.L.nt, o = [], R = this.L.reach;
    for (let j = Math.max(0, Math.floor((y0 - R[3]) / T)); j <= Math.min(n - 1, Math.floor((y1 + R[1]) / T)); j++) for (let i = Math.max(0, Math.floor((x0 - R[2]) / T)); i <= Math.min(n - 1, Math.floor((x1 + R[0]) / T)); i++) o.push(j * n + i);
    return o;
  }
  get alone() { return !!(this.L.only || this.cut); } // a part or a cut-out block, never drawn over the far picture of the whole chip
  usesMap() { return !!this.map && !this.alone && this.cam.width > this.o.mapFrom * 1.02; }

  // ---- a flat picture of the full chip for the far view, painted once from the same boxes. Gives up, and says so, when a part is shown by itself meanwhile
  // every lower layer by itself, seen from above: where it lies and where not. Four of them share one picture, one in each colour channel. With these the layers
  // of a whole chip can come apart, and the circuits lie under the real wires long before they are close enough to be built
  *bakeSheets(N) {
    const gl = this.gl, L = this.L, B = 1024, S = Math.max(this.W, this.H), n = N / B, w = S / n, high = this.H > S * .9 ? N : Math.min(N, Math.ceil(N * this.H / S - .5)), rows = Math.ceil(high / B), loads = this.loads, I = L.index;
    const sets = [['met3', 'met2', 'met1', 'li1'], ['poly', 'diff', ...(I.ram === undefined ? [] : ['ram'])]].map(names => ({ names, tex: names.length > 2 ? this.tex(N, high, gl.RGBA8, gl.RGBA, true) : this.tex(N, high, gl.RG8, gl.RG, true) })), of = m => m === 'diff' ? [I.diff, I.tap] : [I[m]], keep = new Set(['met1', 'li1', 'poly', 'diff'].flatMap(of));
    const part = this.tex(B, B, gl.RGBA8, gl.RGBA), partF = this.fbo(part), ms = gl.createFramebuffer(), rb = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, rb); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, Math.min(4, gl.getParameter(gl.MAX_SAMPLES)), gl.RGBA8, B, B); gl.bindFramebuffer(gl.FRAMEBUFFER, ms); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, rb); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    const clean = () => { gl.deleteFramebuffer(ms); gl.deleteRenderbuffer(rb); gl.deleteFramebuffer(partF); gl.deleteTexture(part); }, gone = () => { if (this.loads === loads && !this.lost) return false; clean(); for (const s of sets) gl.deleteTexture(s.tex); return true; };
    for (let j = 0; j < rows; j++) for (let i = 0; i < n; i++) {
      const x = i * w, y = j * w, tiles = this.tilesIn(x, y, x + w, y + w), cells = [], free = () => { for (const [, e] of cells) { gl.deleteBuffer(e.b); gl.deleteVertexArray(e.vao); } };
      for (const t of tiles) { cells.push([t, this.upload(L.expand(t, 'gates', l => keep.has(l)))]); yield; if (gone()) { free(); return false; } }
      const { p, u } = this.ones ??= this.build(VS_BOX, `#version 300 es\nprecision highp float; out vec4 o; void main(){ o = vec4(1.); }`), was = this.mapVis; this.budget = 1e9;
      for (const s of sets) {
        gl.bindFramebuffer(gl.FRAMEBUFFER, ms); gl.viewport(0, 0, B, B); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND); gl.useProgram(p); gl.uniform1f(u.uUnit, L.unit); this.mapVis = L.layers.map(() => 1); this.setLayers(u, true); this.mapVis = was;
        gl.uniformMatrix4fv(u.uVP, false, new Float32Array([2 / w, 0, 0, 0, 0, 2 / w, 0, 0, 0, 0, -.05, 0, -(2 * x / w + 1), -(2 * y / w + 1), 0, 1]));
        for (const [t, e] of [...tiles.map(t => [t, this.tileOf('wires', t)]), ...cells]) { gl.uniform2f(u.uTile, (t % L.nt) * L.tile * L.unit, Math.floor(t / L.nt) * L.tile * L.unit); s.names.forEach((m, c) => { gl.colorMask(c === 0, c === 1, c === 2, c === 3); for (const l of of(m)) this.drawLayers(e, l, l, 4, gl.TRIANGLE_STRIP); }); }
        gl.colorMask(true, true, true, true); gl.enable(gl.DEPTH_TEST);
        gl.bindFramebuffer(gl.READ_FRAMEBUFFER, ms); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, partF); gl.blitFramebuffer(0, 0, B, B, 0, 0, B, B, gl.COLOR_BUFFER_BIT, gl.NEAREST);
        gl.bindFramebuffer(gl.READ_FRAMEBUFFER, partF); gl.bindTexture(gl.TEXTURE_2D, s.tex); gl.copyTexSubImage2D(gl.TEXTURE_2D, 0, i * B, j * B, 0, 0, B, Math.min(B, high - j * B)); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      }
      free(); yield; if (gone()) return false;
    }
    for (const s of sets) { gl.bindTexture(gl.TEXTURE_2D, s.tex); gl.generateMipmap(gl.TEXTURE_2D); } clean(); this.dropSheets();
    const list = ['diff', 'poly', 'li1', 'met1', 'met2', 'met3', 'ram'].flatMap(m => { const s = sets.find(q => q.names.includes(m)); return s ? [{ l: I[m], name: m, tex: s.tex, pick: [0, 1, 2, 3].map(c => +(c === s.names.indexOf(m))), low: keep.has(I[m]) }] : []; });
    this.sheets = { list, rect: [0, 0, S, S * high / N], fine: Math.max(0, Math.min(1, (.6 - S / N) / .3)) }; // fine: 1 when a dot of the picture is smaller than a wire, 0 when it covers several
    return true;
  }
  // far: how much of the wires is a picture, near: how much of the circuits. Under real wires they lie in the shadow, the deeper the darker
  // how much of the light the first two metals keep from what lies under them, read from their picture. For the wires that are not built yet
  shade(u, on, met1 = 1, li1 = 1) {
    const gl = this.gl; gl.uniform1i(u.uOver, 4); if (!on || !this.sheets) { gl.uniform1f(u.uDeep, 0); return; }
    gl.activeTexture(gl.TEXTURE4); gl.bindTexture(gl.TEXTURE_2D, this.sheets.list.find(s => s.name === 'met1').tex); gl.activeTexture(gl.TEXTURE2);
    gl.uniform4f(u.uOverRect, ...this.sheets.rect); gl.uniform4f(u.uAbove, 0, 0, met1, li1); gl.uniform1f(u.uLod, TUNE.lod); gl.uniform1f(u.uDeep, TUNE.deep * on);
  }
  drawSheets(u, far, near) {
    const away = this.o.fullFrom ? smooth(this.o.fullFrom, this.o.fullFrom * 1.8, this.cam.width) : 0, // 1: the first metal is only a picture. It gets ready for the real wires over two or three turns of the wheel
      gl = this.gl, plan = this.cam.flat || 0, ink = this.o.ink || {}; gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false); gl.uniform1f(u.uMapOn, 1); gl.uniform4f(u.uRect, ...this.sheets.rect);
    for (const s of this.sheets.list) {
      const a = (s.low ? Math.max(far, near) : far) * (this.vis[s.l] ? this.alpha[s.l] : 0); if (a < .004) continue; const c = srgb(this.o.palette[s.name][0]), d = plan && ink[s.name] ? srgb(ink[s.name]) : c;
      gl.bindTexture(gl.TEXTURE_2D, s.tex); gl.uniform4f(u.uPick, ...s.pick); gl.uniform3f(u.uInk, ...c.map((v, i) => Math.sqrt(v + (d[i] - v) * plan) * (1 - (far > 0 ? .26 * far : (SHADE[s.name] || 0) + (s.name === 'met1' ? .42 * (1 - this.sheets.fine) : s.name === 'li1' && away > 0 ? TUNE.li1 * (1 - away) : 0)) * (1 - plan)))); gl.uniform1f(u.uWide, far > 0 ? 2.6 : s.name === 'met1' ? lerp(1, TUNE.wide, away > 0 ? this.sheets.fine : 0) : 1); gl.uniform1f(u.uFade, a); gl.uniform1f(u.uPz, this.z(s.l)[1] - .012); this.shade(u, far > 0 ? 0 : 1, s.name === 'met1' ? 0 : 1, s.name === 'met1' || s.name === 'li1' ? 0 : 1); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    }
    this.shade(u, 0); gl.uniform4f(u.uPick, 0, 0, 0, 0); gl.depthMask(true); gl.bindTexture(gl.TEXTURE_2D, this.map || this.white);
  }
  *bakeMap(N = 4096, photo, spot, all) { // spot: x, y and size of one square of the chip, for a sharper picture that lies on top of the big one. all: with the poly, the diffusion and the first wires too
    const gl = this.gl, L = this.L, B = 1024, S = spot ? spot[2] : Math.max(this.W, this.H), X0 = spot ? spot[0] : 0, Y0 = spot ? spot[1] : 0; N = Math.min(N, gl.getParameter(gl.MAX_TEXTURE_SIZE));
    const n = N / B, high = photo || spot || this.H > S * .9 ? N : Math.min(N, Math.ceil(N * this.H / S - .5)), rows = Math.ceil(high / B); // a long, flat chip gets a flat picture
    const map = this.tex(N, high, gl.RGBA8, gl.RGBA, true), out = this.fbo(map), part = this.tex(B, B, gl.RGBA8, gl.RGBA), partF = this.fbo(part);
    const ms = gl.createFramebuffer(), rb = gl.createRenderbuffer(), db = gl.createRenderbuffer(), smp = Math.min(4, gl.getParameter(gl.MAX_SAMPLES));
    gl.bindRenderbuffer(gl.RENDERBUFFER, rb); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, smp, gl.RGBA8, B, B); gl.bindRenderbuffer(gl.RENDERBUFFER, db); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, smp, gl.DEPTH_COMPONENT24, B, B);
    gl.bindFramebuffer(gl.FRAMEBUFFER, ms); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, rb); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, db); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    const w = S / n, loads = this.loads, clean = () => { gl.deleteFramebuffer(ms); gl.deleteRenderbuffer(rb); gl.deleteRenderbuffer(db); gl.deleteFramebuffer(partF); gl.deleteTexture(part); gl.deleteFramebuffer(out); };
    const gone = () => { if (this.loads === loads && !this.lost) return false; clean(); gl.deleteTexture(map); return true; };
    for (let j = 0; j < rows; j++) for (let i = 0; i < n; i++) {
      const x = X0 + i * w, y = Y0 + j * w, tiles = this.tilesIn(x, y, x + w, y + w);
      const es = [], once = [], free = () => { for (const e of once) { gl.deleteBuffer(e.b); gl.deleteVertexArray(e.vao); } }; // the circuits are only needed for this picture, so their blocks go away right after it
      for (const t of tiles) { this.budget = 1e9; this.tileOf('wires', t); es.push([t, 'wires']); if (photo && !this.map) { this.tileOf('gates', t); es.push([t, 'gates']); } if (!photo && all) { const e = this.upload(this.L.expand(t, 'gates', l => !this.topSet.has(l) && !/well$/.test(L.layers[l][0]))); once.push(e); es.push([t, e]); } if (es.length % 4 === 0) { yield (j * n + i) / (rows * n); if (gone()) { free(); return false; } } }
      gl.bindFramebuffer(gl.FRAMEBUFFER, ms); gl.viewport(0, 0, B, B); gl.clearColor(...(photo ? this.o.analog || [0, .025, .045, .17] : [0, 0, 0, 0])); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); gl.enable(gl.DEPTH_TEST);
      const { p, u } = photo ? this.attr ??= this.build(VS_BOX, FS_ATTR) : this.flat ??= this.build(VS_BOX, `#version 300 es
precision highp float; in vec3 vP; in float vL; uniform vec4 uCol[17]; uniform vec4 uZ[17]; uniform float uPlan; out vec4 o;
void main(){ int L = int(vL + .5); float low = step(uZ[L].y, 1.2); // poly, diffusion and the first wires lie in the shadow of the metal, so from far away they are there, but quiet
  o = vec4(uPlan > .5 ? pow(uCol[L].rgb, vec3(1. / 2.2)) * mix(1., .45, low) : sqrt(uCol[L].rgb) * mix(mix(.62, 1., smoothstep(1.2, 3.7, uZ[L].y)), .33, low), 1.); }`);
      gl.useProgram(p); gl.uniform1f(u.uUnit, L.unit); if (u.uPlan) gl.uniform1f(u.uPlan, this.paintPlan ? 1 : 0); this.setLayers(u, true);
      if (photo) { const K = new Float32Array(68); L.layers.forEach(([n], l) => K.set(photo[n] || [.2, 0, 0, 0], l * 4)); gl.uniform4fv(u.uKind, K); gl.uniform1f(u.uFlat, this.o.analog ? 1 : 0); }
      gl.uniformMatrix4fv(u.uVP, false, new Float32Array([2 / w, 0, 0, 0, 0, 2 / w, 0, 0, 0, 0, -.05, 0, -(2 * x / w + 1), -(2 * y / w + 1), 0, 1]));
      this.budget = 1e9; for (const [t, k] of es) { const e = typeof k === 'string' ? this.tileOf(k, t) : k; if (!e) continue; /* by name, because a block can be sorted anew between two steps */ gl.uniform2f(u.uTile, (t % L.nt) * L.tile * L.unit, Math.floor(t / L.nt) * L.tile * L.unit); this.drawLayers(e, 0, L.layers.length - 1, 4, gl.TRIANGLE_STRIP); } // straight from above only the lids show
      if (photo && this.top) { gl.uniform2f(u.uTile, 0, 0); this.tops(this.shotGrid ?? this.gridOn, 0, L.layers.length - 1, 4); }
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, ms); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, partF); gl.blitFramebuffer(0, 0, B, B, 0, 0, B, B, gl.COLOR_BUFFER_BIT, gl.NEAREST);
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, partF); gl.bindTexture(gl.TEXTURE_2D, map); gl.copyTexSubImage2D(gl.TEXTURE_2D, 0, i * B, j * B, 0, 0, B, Math.min(B, high - j * B)); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      free(); yield (j * n + i + 1) / (rows * n); if (gone()) return false;
    }
    gl.bindTexture(gl.TEXTURE_2D, map); gl.generateMipmap(gl.TEXTURE_2D); clean();
    if (photo) { this.swap?.(); if (this.shot) gl.deleteTexture(this.shot); this.shot = map; return true; } if (spot) { if (this.near) gl.deleteTexture(this.near.map); this.near = { map, rect: [X0, Y0, X0 + S, Y0 + S] }; return true; } if (this.map) { this.swap?.(); gl.deleteTexture(this.map); } this.map = map; this.mapRect = [0, 0, S, S * high / N]; this.win = null; return true;
  }
  drawShot(vp) {                                 // lamp: where the light hangs, in um. mix: how much of the photo covers the drawing
    const gl = this.gl, { p, u } = this.prog.photo ??= this.build(VS_PLANE, this.o.lightsOver || this.o.analog ? FS_PHOTO : FS_REAL), S = Math.max(this.W, this.H), d = this.o.die || [0, 0, this.W, this.H];
    if (!this.spec) { this.spec = this.tex(512, 1, gl.RGBA8, gl.RGBA); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, 512, 1, gl.RGBA, gl.UNSIGNED_BYTE, spectrum()); }
    gl.useProgram(p); gl.uniformMatrix4fv(u.uVP, false, vp); gl.uniform4f(u.uRect, ...d); gl.uniform1f(u.uPz, 0); gl.uniform4f(u.uCore, 0, 0, this.W, this.H); gl.uniform1f(u.uSpan, S);
    gl.uniform1f(u.uFlat, this.o.analog ? 1 : 0); gl.uniform3f(u.uPitch, ...(this.o.pitch || [.68, .42, .46])); gl.uniform3f(u.uLamp, ...this.lamp); gl.uniform3f(u.uLook, ...this.eye); { const e = this.eye, t = .6 * S / Math.max(e[2], S * .3), X = this.W / 2 + (this.W / 2 - e[0]) * t, Y = this.H / 2 + (this.H / 2 - e[1]) * t; gl.uniform3fv(u.uSide, [X + S * .1, Y + S * 1.02, S * .6, X - S * 1.15, Y - S * .1, S * .6]); } gl.uniform1f(u.uFade, this.mix); gl.uniform1f(u.uBow, this.bow ?? 1); if (u.uFinish) gl.uniform1f(u.uFinish, this.o.photoFinish ?? 0);
    gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, this.shot); gl.uniform1i(u.uAttr, 2); gl.activeTexture(gl.TEXTURE3); gl.bindTexture(gl.TEXTURE_2D, this.spec); gl.uniform1i(u.uSpec, 3); gl.activeTexture(gl.TEXTURE0);
    gl.bindVertexArray(this.empty); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.disable(gl.DEPTH_TEST); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); gl.enable(gl.DEPTH_TEST); gl.disable(gl.BLEND); gl.bindVertexArray(null);
  }
  // Draws boxes with an opening cut into some of the layers. The plane around a rectangle is four strips, so a box that
  // reaches across the opening is drawn once for each strip it is in, and every cut end gets its own wall.
  carve(u, e, lo, hi, verts, mode, area, x = 0, y = 0) {
    const H = this.holes, C = this.cut; if (!e.parts) { this.carveAll(u, e, lo, hi, verts, mode, area); return; }
    const runs = [], cross = new Map(); let end = -1, over = false; // over: what was passed since the last run lies outside the picture, so it may be drawn along to save a call
    for (let l = hi; l >= lo; l--) {
      if (!(this.vis[l] && this.alpha[l] >= .999)) { over = false; end = -1; continue; } const h = H?.[l], [z0, z1] = this.z(l);
      for (const r of e.parts[l]) {
        const a = r[2] + x, b = r[3] + y, c = r[4] + x, d = r[5] + y;
        if (h && a > h[0] && c < h[2] && b > h[1] && d < h[3]) { end = -1; continue; }
        if (C && !this.L.only && (a > C[2] || c < C[0] || b > C[3] || d < C[1]) || !this.sees(a, b, z0, c, d, z1)) continue;
        if (h && !(a > h[2] || c < h[0] || b > h[3] || d < h[1])) { if (!cross.has(h)) cross.set(h, []); cross.get(h).push([r[0], r[1], a, b, c, d]); end = -1; continue; }
        if (end >= 0 && r[0] - end < 160) runs[runs.length - 1][1] = r[0] + r[1] - runs[runs.length - 1][0]; else runs.push([r[0], r[1]]); end = r[0] + r[1];
      }
    }
    const gl = this.gl, draw = (s, n) => { this.bindRange(e, s); gl.drawArraysInstanced(mode, 0, verts, n); }; for (const [s, n] of runs) draw(s, n);
    if (!cross.size) return; const far = 1e5;
    for (const [h, list] of cross) for (const s of [[-far, -far, h[0], far], [h[2], -far, far, far], [h[0], -far, h[2], h[1]], [h[0], h[3], h[2], far]]) {
      let from = -1, to = -1, set = false; const flush = () => { if (from < 0) return; if (!set) { gl.uniform4f(u.uCut, ...s); set = true; } draw(from, to - from); from = -1; };
      for (const [q, n, a, b, c, d] of list) { if (s[0] > c || s[2] < a || s[1] > d || s[3] < b) continue; if (q !== to) { flush(); from = q; } else if (from < 0) from = q; to = q + n; } flush();
    }
    this.cutTo(u);
  }
  // is any of this block inside the picture?
  sees(x0, y0, z0, x1, y1, z1) {
    const m = this.VP; let l = 0, r = 0, b = 0, t = 0, n = 0;
    for (let i = 0; i < 8; i++) { const x = i & 1 ? x1 : x0, y = i & 2 ? y1 : y0, z = i & 4 ? z1 : z0, w = m[3] * x + m[7] * y + m[11] * z + m[15], X = m[0] * x + m[4] * y + m[8] * z + m[12], Y = m[1] * x + m[5] * y + m[9] * z + m[13]; l += X < -w; r += X > w; b += Y < -w; t += Y > w; n += w <= 0; }
    return l < 8 && r < 8 && b < 8 && t < 8 && n < 8;
  }
  carveAll(u, e, lo, hi, verts, mode, area) {
    const H = this.holes; if (!H) { this.drawLayers(e, lo, hi, verts, mode); return; }
    for (let l = hi, end = hi; l >= lo; l--) {
      if (l > lo && H[l - 1] === H[end]) continue; const h = H[end], from = l, to = end; end = l - 1;
      if (!h || area[0] > h[2] || area[2] < h[0] || area[1] > h[3] || area[3] < h[1]) { this.drawLayers(e, from, to, verts, mode); continue; }
      if (area[0] > h[0] && area[2] < h[2] && area[1] > h[1] && area[3] < h[3]) continue;
      const far = 1e5; for (const s of [[-far, -far, h[0], far], [h[2], -far, far, far], [h[0], -far, h[2], h[1]], [h[0], h[3], h[2], far]]) { if (s[0] > area[2] || s[2] < area[0] || s[1] > area[3] || s[3] < area[1]) continue; this.gl.uniform4f(u.uCut, ...s); this.drawLayers(e, from, to, verts, mode); }
      this.cutTo(u);
    }
  }
  cutTo(u, off, base) { this.gl.uniform4f(u.uCut, ...(!off && (base || !this.L.only) && this.cut || [-1e5, -1e5, 1e5, 1e5])); }
  setLayers(u, flat, only) {                     // only: draw just the layers fading at this strength
    const n = 17, Z = new Float32Array(n * 4), C = new Float32Array(n * 4), plan = flat ? +!!this.paintPlan : this.cam.flat || 0, ink = this.o.ink || {}, tint = (name, c) => { const a = srgb(c), b = ink[name]; return b && plan ? srgb(b).map((v, i) => a[i] + (v - a[i]) * plan) : a; };
    this.L.layers.forEach((a, l) => { const [z0, z1] = flat ? [a[1], a[2]] : this.z(l), [c, m] = this.o.palette[a[0]] || ['#888888', 0], via = !flat && plan > .5 && VIA.test(a[0]), k = via ? -2 : plan > .5 ? this.outlined.indexOf(l) : this.slices.indexOf(l); const show = (flat && this.mapVis ? this.mapVis : this.vis)[l] && (flat || (only === undefined ? this.alpha[l] >= .999 : Math.abs(this.alpha[l] - only) < .001)); Z.set([z0, via ? this.z(l + 1)[1] + .015 : z1, show ? 1 : 0, k], l * 4); C.set([...tint(a[0], c), m], l * 4); }); // in the top view a via lies on the wire it joins, where layout tools draw it
    if (this.deep() && !flat) for (const w of ['nwell', 'pwell']) if (this.L.index[w] !== undefined) Z[this.L.index[w] * 4] = -this.deep(); Z.set([-this.thick(), -.05, this.o.slab && only === undefined ? 1 : 0, -1], 64); C.set([...tint('die', this.o.silicon || '#4a4a4a'), .35], 64);
    this.cutTo(u, flat); this.gl.uniform4fv(u.uZ, Z); if (u.uCol) this.gl.uniform4fv(u.uCol, C);
  }
  setLight(u) {
    const gl = this.gl, w = this.win, S = new Float32Array(32);
    this.slices.forEach((l, k) => { const [a, b] = this.z(l); S.set([a, b, this.usesMap() && !this.topSet.has(l) ? 0 : this.vis[l] * this.alpha[l]], k * 4); });
    const O = new Float32Array(32); this.slices.concat(this.outlined.slice(this.slices.length)).slice(0, 8).forEach((l, k) => { const h = this.holes?.[l]; O.set(h ? [(h[0] + h[2]) / 2, (h[1] + h[3]) / 2, (h[2] - h[0]) / 2, (h[3] - h[1]) / 2] : [1e5, 1e5, 0, 0], k * 4); }); gl.uniform4fv(u.uHole, O);
    gl.uniform4fv(u.uSlice, S); gl.uniform4f(u.uWin, w.x, w.y, 1 / w.S, 1 / w.S); gl.uniform1f(u.uTexel, w.texel); gl.uniform3fv(u.uEye, this.eye); gl.uniform3fv(u.uSun, norm([-.55, .42, 1.05]));
    const g = this.glowWin || [0, 0, 1, 1]; gl.uniform4f(u.uGlowWin, g[0], g[1], 1 / g[2], 1 / g[3]); gl.uniform1f(u.uGlowAmt, this.o.lightsOver ? this.glowAmt : this.glowAmt * (1 - smooth(.1, .9, this.mix || 0))); gl.uniform1f(u.uPlan, this.cam.flat || 0); gl.uniform1f(u.uLine, this.dpr); if (u.uDieCol) gl.uniform3f(u.uDieCol, ...hex(this.o.ink?.die || '#1f1f1f'));
    gl.uniform4f(u.uFog, ...this.bg, .22 / this.dist); gl.uniform1f(u.uRoom, this.room); gl.uniform1f(u.uDim, this.dim);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D_ARRAY, this.cov); gl.uniform1i(u.uCov, 0); gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, this.glowTex); gl.uniform1i(u.uGlow, 1); gl.activeTexture(gl.TEXTURE0);
  }
  // ---- overlays. items: [{x, y, w, h, z, color, a}] in um, centre and size
  setQuads(name, items, mode) {
    const gl = this.gl, F = new Float32Array(items.length * 9), q = this.quads[name] ??= { vao: gl.createVertexArray(), b: gl.createBuffer() };
    items.forEach((i, k) => F.set([i.x, i.y, i.w / 2, i.h / 2, ...i.color, i.a, i.z], k * 9)); q.n = items.length; q.mode = mode; q.data = F;
    gl.bindVertexArray(q.vao); gl.bindBuffer(gl.ARRAY_BUFFER, q.b); gl.bufferData(gl.ARRAY_BUFFER, F, gl.DYNAMIC_DRAW);
    [[0, 4, 0], [1, 4, 16], [2, 1, 32]].forEach(([a, n, o]) => { gl.enableVertexAttribArray(a); gl.vertexAttribPointer(a, n, gl.FLOAT, false, 36, o); gl.vertexAttribDivisor(a, 1); }); gl.bindVertexArray(null); return q;
  }
  touchQuads(name) { const q = this.quads[name], gl = this.gl; gl.bindBuffer(gl.ARRAY_BUFFER, q.b); gl.bufferSubData(gl.ARRAY_BUFFER, 0, q.data); }
  setLines(name, F, px) {                        // F: ax ay az bx by bz r g b a
    const gl = this.gl, q = this.lines[name] ??= { vao: gl.createVertexArray(), b: gl.createBuffer() }; q.n = F.length / 10; q.px = px; q.data = F;
    gl.bindVertexArray(q.vao); gl.bindBuffer(gl.ARRAY_BUFFER, q.b); gl.bufferData(gl.ARRAY_BUFFER, F, gl.DYNAMIC_DRAW);
    [[0, 3, 0], [1, 3, 12], [2, 4, 24]].forEach(([a, n, o]) => { gl.enableVertexAttribArray(a); gl.vertexAttribPointer(a, n, gl.FLOAT, false, 40, o); gl.vertexAttribDivisor(a, 1); }); gl.bindVertexArray(null);
  }
  touchLines(name) { const q = this.lines[name], gl = this.gl; gl.bindBuffer(gl.ARRAY_BUFFER, q.b); gl.bufferSubData(gl.ARRAY_BUFFER, 0, q.data); }
  drawQuads(q, vp, view, pxum, pad, minPx) {
    if (!q?.n) return; const gl = this.gl, { p, u } = this.prog.quad; gl.useProgram(p); gl.uniformMatrix4fv(u.uVP, false, vp); gl.uniform1f(u.uPad, pad); gl.uniform1f(u.uMinPx, minPx); gl.uniform1f(u.uPxPerUm, pxum); gl.uniform1f(u.uMode, q.mode ? 1 : 0); gl.uniform1f(u.uPlan, this.cam.flat || 0); gl.uniform1f(u.uLine, this.dpr); if (u.uView) gl.uniform2f(u.uView, ...view);
    gl.bindVertexArray(q.vao); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, q.n);
  }
  bakeGlow() {
    const q = this.quads.feet?.hidden === false ? this.quads.feet : this.quads.glow; if (!q?.n || !this.glowAmt) return; const gl = this.gl, w = this.glowWin ??= [0, 0, this.W, this.H];
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.glowFbo); gl.viewport(0, 0, 256, 256); gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT); gl.disable(gl.DEPTH_TEST); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE);
    this.drawQuads(q, new Float32Array([2 / w[2], 0, 0, 0, 0, 2 / w[3], 0, 0, 0, 0, 0, 0, -1 - 2 * w[0] / w[2], -1 - 2 * w[1] / w[3], 0, 1]), [256, 256], 256 / w[2], 3.2, .5);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }
  // ---- camera. width is how many um fit across the canvas at the point we look at
  // cam.flat: 0 is a normal lens; 1 looks from so far away that nothing gets smaller with distance, like a drawing
  get half() { const k = this.cam.flat || 0; return Math.tan(14 * Math.PI / 180) * (1 - k) + .008 * k; }
  matrices() {
    const c = this.cam, h = this.half, asp = this.cv.width / this.cv.height; const d = this.dist = c.width / (2 * h * asp), reach = c.width * 3 + 400;
    const a = c.az * Math.PI / 180, e = clamp(c.el, 3, 89.9) * Math.PI / 180, t = [c.x, c.y, c.z];
    this.eye = [t[0] + d * Math.cos(e) * Math.sin(a), t[1] - d * Math.cos(e) * Math.cos(a), t[2] + d * Math.sin(e)];
    const up = [-Math.sin(a) * Math.sin(e), Math.cos(a) * Math.sin(e), Math.cos(e)];
    const P = m4.persp(2 * Math.atan(h), asp, c.flat ? Math.max(d * .02, d - reach) : d * .02, c.flat ? d + reach : d * 6 + 400); P[8] = -(c.sx || 0) * 2; P[9] = -(c.sy || 0) * 2;
    this.VP = m4.mul(P, m4.look(this.eye, t, up)); this.pxum = this.cv.width / c.width; return this.VP;
  }
  project(x, y, z) { const m = this.VP, w = m[3] * x + m[7] * y + m[11] * z + m[15]; return [((m[0] * x + m[4] * y + m[8] * z + m[12]) / w * .5 + .5) * this.cv.clientWidth, (.5 - (m[1] * x + m[5] * y + m[9] * z + m[13]) / w * .5) * this.cv.clientHeight, w]; }
  ground(px, py, z = 0) {                        // the point of the layout under the pointer
    const h = this.half, asp = this.cv.clientWidth / this.cv.clientHeight, c = this.cam;
    const F = norm(sub([c.x, c.y, c.z], this.eye)), R = norm(cross(F, [0, 0, 1])), U = cross(R, F), sx = (px / this.cv.clientWidth * 2 - 1 - (c.sx || 0) * 2) * h * asp, sy = (1 - py / this.cv.clientHeight * 2 - (c.sy || 0) * 2) * h;
    const d = [0, 1, 2].map(i => F[i] + R[i] * sx + U[i] * sy); if (d[2] >= -1e-4) return null; const t = (z - this.eye[2]) / d[2]; return [this.eye[0] + d[0] * t, this.eye[1] + d[1] * t];
  }
  free() { this.lost = true; this.gl.getExtension('WEBGL_lose_context')?.loseContext(); }
  resize() { const w = Math.round(this.cv.clientWidth * this.dpr), h = Math.round(this.cv.clientHeight * this.dpr); if (w && h && (this.cv.width !== w || this.cv.height !== h)) { this.cv.width = w; this.cv.height = h; } }

  // draw one kind of part by itself: only = { cells: /name/, wires: true or false }, or null for everything
  show(only) {
    if (this.L.only === only) return; this.L.only = only; const gl = this.gl;
    for (const m of [this.wires, this.gates]) { for (const e of m.values()) { gl.deleteBuffer(e.b); gl.deleteVertexArray(e.vao); } m.clear(); } this.win = null; this.fresh = true; this.loads = (this.loads || 0) + 1;
  }
  deep() { return this.cut && this.L.index.nwell !== undefined ? this.thick() * .45 * Math.min(1, this.lift * 4) : 0; } // a well reaches down into the silicon: with the layers apart you see it on the cut side
  thick() { const c = this.cut, m = c && Math.min(c[2] - c[0], c[3] - c[1]); return c ? m * (m < 6 ? .13 : .065) : this.o.slab ?? 0; }
  drawShadow(vp) {
    const gl = this.gl, { p, u } = this.prog.plane, d = this.cut || this.o.die || [0, 0, this.W, this.H], h = this.thick(), m = Math.max(d[2] - d[0], d[3] - d[1]) * .9; gl.useProgram(p); gl.uniformMatrix4fv(u.uVP, false, vp); this.setLight(u); gl.bindVertexArray(this.empty);
    gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, this.map || this.white); gl.uniform1i(u.uMap, 2); gl.uniform1i(u.uOver, 4); gl.uniform1f(u.uMapOn, 2); gl.uniform1f(u.uPlan, 0); const finish = this.mix || 0, opacity = 1 - (1 - (this.o.shadowOpacity ?? 1)) * finish, softness = 1 + ((this.o.shadowSoftness ?? 1) - 1) * finish; gl.uniform1f(u.uFade, this.room * (1 - (this.cam.flat || 0)) * opacity); gl.uniform4f(u.uDie, ...d); gl.uniform1f(u.uSoft, h * 1.25 * softness);
    gl.uniform4f(u.uRect, d[0] - m, d[1] - m, d[2] + m, d[3] + m); gl.uniform1f(u.uPz, -h); gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); gl.depthMask(true); gl.disable(gl.BLEND);
  }
  render() {
    if (this.lost) return; const gl = this.gl, L = this.L, nl = L.layers.length; this.frame++; this.budget = this.o.budget || 5; this.began = performance.now(); this.made = false; this.resize(); // new blocks: a few in each picture, and no more once 7 ms are gone
    const vp = this.matrices(), c = this.cam, bg = this.bg, far = this.usesMap(), u0 = L.tile * L.unit;
    const real = this.shot && this.mix > .995; // the realistic look hides every single wire, so only the block of silicon is drawn under it
    // tiles in view, nearest first
    const corners = [[0, 0], [1, 0], [1, 1], [0, 1], [.5, 0]].map(([a, b]) => this.ground(a * this.cv.clientWidth, b * this.cv.clientHeight)), R = c.width * 1.6;
    const xs = corners.map(p => p ? clamp(p[0], c.x - R, c.x + R) : c.x + R * Math.sign(Math.sin(-c.az * Math.PI / 180) || 1)), ys = corners.map(p => p ? clamp(p[1], c.y - R, c.y + R) : c.y + R * Math.sign(Math.cos(c.az * Math.PI / 180) || 1));
    const box = [Math.min(...xs, c.x - c.width * .5), Math.min(...ys, c.y - c.width * .5), Math.max(...xs, c.x + c.width * .5), Math.max(...ys, c.y + c.width * .5)];
    const near = t => Math.hypot(((t % L.nt) + .5) * u0 - this.eye[0], (Math.floor(t / L.nt) + .5) * u0 - this.eye[1]);
    const geo = !real && (!this.map || this.alone || c.width < this.o.mapFrom * 1.02), showGates = this.alone || c.width < (this.o.gatesFrom || 1e9);
    const tops = L.layers.map((_, l) => this.z(l)), roof = Math.max(...tops.map(z => z[1])) + 1;
    const area = t => { const x = (t % L.nt) * u0, y = Math.floor(t / L.nt) * u0, R = L.reach; return [x - R[0], y - R[1], x + u0 + R[2], y + u0 + R[3]]; }, inView = t => { const a = area(t); return this.sees(a[0], a[1], -1, a[2], a[3], roof); };
    const tiles = geo ? this.tilesIn(...box).filter(inView).sort((a, b) => near(a) - near(b)) : [], wires = [], gates = [];
    // far away, where the side of a wire is thinner than half a pixel, only its top is drawn
    const thick = Math.max(...tops.map(z => z[1] - z[0])), lean = Math.cos(clamp(c.el, 3, 89.9) * Math.PI / 180), sides = t => { const x = (t % L.nt) * u0, y = Math.floor(t / L.nt) * u0, d = Math.hypot(this.eye[0] - clamp(this.eye[0], x, x + u0 + 9), this.eye[1] - clamp(this.eye[1], y, y + u0 + 9), this.eye[2]); return thick * lean * this.pxum * this.dist / Math.max(d, 1e-3) < .5 ? 4 : 16; };
    for (const t of tiles) { const e = this.tileOf('wires', t); if (e) wires.push([t, e]); }
    if (showGates) for (const t of tiles) { const e = this.tileOf('gates', t); if (e) gates.push([t, e]); }
    this.shown = [['wires', wires], ['gates', gates]]; this.pending = this.budget <= 0; this.trim('gates', this.o.keepGates || 90);
    this.bakeGlow(); this.updateCov();
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, this.cv.width, this.cv.height); gl.clearColor(...bg, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.disable(gl.BLEND);
    if (this.edge > .001) { const { p, u } = this.prog.back ??= this.build(VS_BACK, FS_BACK); gl.useProgram(p); gl.bindVertexArray(this.empty); gl.disable(gl.DEPTH_TEST); gl.uniform3f(u.uBg, ...bg); gl.uniform1f(u.uEdge, this.edge); gl.uniform2f(u.uAt, .5 + (c.sx || 0), .5); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); gl.enable(gl.DEPTH_TEST); }
    if (this.o.slab && this.room > .01 && !(this.cam.flat > .995)) this.drawShadow(vp);
    // wires and gates
    const { p, u } = this.prog.box; gl.useProgram(p); gl.uniformMatrix4fv(u.uVP, false, vp); gl.uniform1f(u.uUnit, L.unit); this.setLayers(u); this.setLight(u); gl.uniform1f(u.uFade, 1); gl.uniform1f(u.uNear, 1 - smooth(20, 90, c.width));
    if (this.o.slab) { gl.uniform2f(u.uTile, 0, 0); this.slab ??= this.upload({ data: new Float32Array([...(this.o.die || [0, 0, this.W, this.H]).map(v => v / L.unit), 16]), n: 1, range: [[0, 1]] }); this.cutTo(u, false, true); if (this.deep()) { const c = this.cut, e = (c[2] - c[0]) * .0012; gl.uniform4f(u.uCut, c[0] + e, c[1] + e, c[2] - e, c[3] - e); } this.bindRange(this.slab, 0); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 16, 1); this.cutTo(u); }
    if (this.top && !L.only && !real) { gl.uniform2f(u.uTile, 0, 0); this.tops(this.gridA > .999, 0, nl - 1, 16, u); }
    const lowest = c.width > (this.o.fineBelow || 1e9) ? L.index[this.o.fineFrom] : 0;
    const up = Math.max(this.eye[2], 1), tilt = [(this.eye[0] - c.x) / up * .8, (this.eye[1] - c.y) / up * .8]; gl.uniform2f(u.uLean, 0, 0);
    const by = (e, rows, from, most, t, x, y) => { for (let hi = nl - 1, lo; hi >= from; hi = lo - 1) { lo = hi; while (lo > from && rows[lo - 1] === rows[hi]) lo--; if (rows[hi]) gl.uniform2f(u.uLean, ...(Math.min(rows[hi], most) === 4 ? tilt : [0, 0])); if (rows[hi]) this.carve(u, e, lo, hi, Math.min(rows[hi], most), gl.TRIANGLE_STRIP, area(t), x, y); } };
    // from further away a thin wire is lower than a pixel, so only its top is drawn, and nobody sees the vias between two of them
    const low = !this.alone && this.sheets && c.width > 170 ? L.layers.map(([n], l) => { const h = (tops[l][1] - tops[l][0]) * lean * this.pxum; return /^(licon|mcon|cont|via)/.test(n) ? h < 2.2 ? 0 : 16 : c.width > (this.o.fullFrom || 1e9) && /^(li1|met1)$/.test(n) ? 0 : h < (n === 'met3' ? .42 : 1.1) ? 4 : 16; }) : null;
    for (const [t, e] of wires) { const x = (t % L.nt) * u0, y = Math.floor(t / L.nt) * u0; gl.uniform2f(u.uTile, x, y); if (low) by(e, low, 0, sides(t), t, x, y); else this.carve(u, e, 0, nl - 1, sides(t), gl.TRIANGLE_STRIP, area(t), x, y); }
    // further out, the sides of the thin layers are about one pixel, so only their tops are drawn, and the contacts under the metal are left out
    const plain = !this.alone && c.width > (this.o.plainFrom || 1e9), rows = plain ? L.layers.map(([n], l) => /^(licon|mcon|cont|via)/.test(n) ? 0 : tops[l][1] - tops[l][0] < .2 ? 4 : 16) : null;
    for (const [t, e] of gates) { const x = (t % L.nt) * u0, y = Math.floor(t / L.nt) * u0; gl.uniform2f(u.uTile, x, y); if (!plain) { this.carve(u, e, lowest, nl - 1, sides(t), gl.TRIANGLE_STRIP, area(t), x, y); continue; }
      by(e, rows, lowest, sides(t), t, x, y); }
    gl.uniform2f(u.uLean, 0, 0);
    this.fading = () => { const some = [...new Set(this.alpha.filter((a, l) => this.vis[l] && a > .01 && a < .999))], half = this.grid && !L.only && this.gridA > .01 && this.gridA < .999; if (!some.length && !half) return;
      const { p, u } = this.prog.box; gl.useProgram(p); gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA); this.setLight(u);
      for (const a of some) { this.setLayers(u, false, a); gl.uniform1f(u.uFade, a); if (this.top && !L.only) { gl.uniform2f(u.uTile, 0, 0); this.tops(this.gridA > .999, 0, nl - 1, 16); }
        for (const [t, e] of [...wires, ...gates]) { gl.uniform2f(u.uTile, (t % L.nt) * u0, Math.floor(t / L.nt) * u0); this.drawLayers(e, 0, nl - 1, 16, gl.TRIANGLE_STRIP); } }
      if (half) { this.setLayers(u); gl.uniform1f(u.uFade, this.gridA); gl.uniform2f(u.uTile, 0, 0); this.drawLayers(this.grid, 0, nl - 1, 16, gl.TRIANGLE_STRIP); }
      gl.disable(gl.BLEND); };
    // silicon, then the far picture on top of it
    const P = this.prog.plane; gl.useProgram(P.p); gl.uniformMatrix4fv(P.u.uVP, false, vp); this.setLight(P.u); gl.bindVertexArray(this.empty); gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, this.map || this.white); gl.uniform1i(P.u.uMap, 2);
    gl.uniform3fv(P.u.uBase, srgb(this.o.silicon || '#4a4a4a')); gl.uniform1f(P.u.uMapOn, 0); gl.uniform1f(P.u.uFade, 1); gl.uniform4f(P.u.uRect, ...(this.cut || this.o.die || [0, 0, this.W, this.H])); gl.uniform1f(P.u.uPz, -.03); this.shade(P.u, this.sheets && !this.alone && !real && !(c.flat > .5) && !(this.lift > 0) ? smooth(this.o.gatesFrom * .82, this.o.gatesFrom, c.width) * (1 - smooth(this.o.mapFrom * (this.o.mapSoft || .55), this.o.mapFrom, c.width)) : 0); if (!real || this.mix < 1 || !this.o.lightsOver) gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); /* the silicon look covers it completely */ this.shade(P.u, 0);
    if (this.map && !this.alone && !real) { const whole = smooth(this.o.mapFrom * (this.o.mapSoft || .55), this.o.mapFrom, c.width) * this.mapFade, apart = this.sheets && !(c.flat > .5) ? smooth(0, .004, this.lift / c.width) : 0, f = whole * (1 - apart), low = this.sheets ? smooth(this.o.gatesFrom * .82, this.o.gatesFrom, c.width) : 0;
      if (this.sheets && (apart > 0 || whole < 1 && low > 0)) this.drawSheets(P.u, apart > 0 ? whole : 0, low); if (f > 0) { gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA); gl.uniform1f(P.u.uMapOn, 1); gl.uniform1f(P.u.uFade, f); gl.uniform4f(P.u.uRect, ...this.mapRect); gl.uniform1f(P.u.uPz, this.z(L.index[this.o.mapAt])[1] + (this.cam.flat > .5 ? 0 : .03)); if (f < 1 && !(this.cam.flat > .5)) gl.depthMask(false); const n = this.near; if (n) gl.uniform4f(P.u.uSkip, ...n.rect); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); if (n) { gl.uniform4f(P.u.uSkip, 0, 0, 0, 0); gl.uniform4f(P.u.uRect, ...n.rect); gl.bindTexture(gl.TEXTURE_2D, n.map); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); gl.bindTexture(gl.TEXTURE_2D, this.map); } gl.depthMask(true); } }
    if (!real) this.fading();
    // lights and lines
    const shot = this.shot && this.mix > .003, over = this.o.lightsOver || this.over; if (shot && over) this.drawShot(vp); // over: the lights float above the chip, so its realistic look lies behind them
    gl.enable(gl.BLEND); gl.depthMask(false); const view = [this.cv.width, this.cv.height];
    if (!this.alone) for (const q of Object.values(this.lines)) if (q.n && !q.hidden) { const { p, u } = this.prog.line; gl.useProgram(p); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.uniformMatrix4fv(u.uVP, false, vp); gl.uniform2f(u.uView, ...view); gl.uniform1f(u.uPx, q.px * this.dpr); gl.uniform1f(u.uPlan, this.cam.flat || 0); gl.bindVertexArray(q.vao); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, q.n); }
    for (const [k, q] of Object.entries(this.quads)) if (!q.hidden) { gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); if (q.through) gl.disable(gl.DEPTH_TEST); this.drawQuads(q, vp, view, this.pxum, q.mode ? .1 : (q.pad ?? 1.5), q.mode ? 0 : (q.minPx ?? 1.6) * this.dpr); gl.enable(gl.DEPTH_TEST); }
    gl.depthMask(true); gl.disable(gl.BLEND); gl.bindVertexArray(null); if (shot && !over) this.drawShot(vp);
    return this.pending;
  }
}
