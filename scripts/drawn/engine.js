/**
 * The effects themselves: shaders and sparks, drawn with PIXI 7. Nothing from Foundry is used here, so
 * the file also runs in a plain page. The caller hands in the layer, the size of a square (g) and
 * run(ms, step), which calls step with 0 to 1 and resolves at the end.
 *
 * Every effect takes one attunement's colors, { core, main, edge }: the hottest color, the color it
 * reads as, and the color it fades to.
 */

/** Preset pairs. The first one is the default. */
export const PALETTES = {
  "main-sequence": { label: "Main Sequence", note: "Gold fire, violet gravity", photon: { core: "#fff3c4", main: "#ffab1f", edge: "#c2410c" }, graviton: { core: "#f1e2ff", main: "#9a4dff", edge: "#3a0f8a" } },
  "dark-star": { label: "Dark Star", note: "Ember red, toxic green", photon: { core: "#ffd0a8", main: "#ff2a1f", edge: "#6b0510" }, graviton: { core: "#efffc9", main: "#76e02a", edge: "#14591a" } },
  doppler: { label: "Doppler", note: "Blueshift coming, redshift going", photon: { core: "#f0fbff", main: "#35b8ff", edge: "#1546c9" }, graviton: { core: "#ffd9cf", main: "#e0314a", edge: "#5a0a2c" } },
  aurora: { label: "Aurora", note: "Polar green, deep magenta", photon: { core: "#eafff2", main: "#2ee6a0", edge: "#0a7a83" }, graviton: { core: "#ffe0f7", main: "#e03bc0", edge: "#5b1173" } },
  eclipse: { label: "Eclipse", note: "White gold corona, steel and black", photon: { core: "#ffffff", main: "#ffe3a3", edge: "#b98a3c" }, graviton: { core: "#f4f6ff", main: "#8d97b5", edge: "#1a1f3d" } },
  nebula: { label: "Nebula", note: "Rose dust, teal deep", photon: { core: "#fff0ea", main: "#ff6f91", edge: "#a82a6e" }, graviton: { core: "#d6fff9", main: "#16b8b0", edge: "#06434f" } },
  pulsar: { label: "Pulsar", note: "Electric lime, royal blue", photon: { core: "#fdffdc", main: "#cbee1e", edge: "#5b8a06" }, graviton: { core: "#dfe2ff", main: "#4a55ff", edge: "#1b1191" } },
};

/** Aura styles for each attunement. The first one is the default. */
export const AURAS = {
  photon: { radiance: "Radiance", corona: "Corona", prominence: "Prominence" },
  graviton: { horizon: "Event Horizon", well: "Gravity Well", rift: "Void Rift" },
};
/** What a Solar Weapon attack can look like, each in three variants. */
export const WEAPONS = { slash: "Solar Slash", impact: "Solar Impact", lance: "Solar Lance" };
export const VARIANTS = 3;
/** An aura's square reaches this many token radii from the middle. */
export const AURA_REACH = 2.4;

const VERT = `precision highp float; attribute vec2 aVertexPosition; uniform mat3 projectionMatrix, translationMatrix; varying vec2 v;
void main() { v = aVertexPosition; gl_Position = vec4((projectionMatrix * translationMatrix * vec3(aVertexPosition, 1.0)).xy, 0.0, 1.0); }`;

// light is added to the map, dark covers it. The result is premultiplied, so one pass does both.
const HEAD = `precision highp float; varying vec2 v;
uniform float uTime, uT, uSeed, uLong, uPower, uCalm, uBow, uWave, uDark, uHole; uniform vec3 uCore, uMain, uEdge;
const float PI = 3.14159265;
float hash(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float hash1(float n) { n = fract(n * 0.1031 + 0.137); n *= n + 33.33; n *= n + n; return fract(n); } // without sin(): drivers do not agree on it
float noise(vec3 x) { vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(hash(i), hash(i + vec3(1,0,0)), f.x), mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x), mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y), f.z); }
float fbm(vec3 p) { float s = 0.0, a = 0.5; for (int i = 0; i < 4; i++) { s += a * noise(p); p = p * 2.03 + 11.7; a *= 0.5; } return s / 0.94; }
float fbm2(vec3 p) { return (noise(p) + 0.5 * noise(p * 2.03 + 11.7)) / 1.5; }
float ridge(vec3 p) { return 1.0 - abs(2.0 * fbm(p) - 1.0); }
vec3 heat(float x) { x = clamp(x, 0.0, 1.0); return mix(mix(uEdge, uMain, smoothstep(0.0, 0.5, x)), uCore, smoothstep(0.55, 1.0, x)) * x; }
mat2 rot(float a) { float c = cos(a), s = sin(a); return mat2(c, -s, s, c); }
void put(vec3 light, float dark, float tint) { light *= uPower; float top = max(light.r, max(light.g, light.b)); if (top > 1.0) light = light / top + min(0.6, (top - 1.0) * 0.4); // too bright goes to white, not to another color
  dark = clamp(dark * min(1.0, uPower), 0.0, 1.0);
  float a = max(dark, min(0.75, max(light.r, max(light.g, light.b)) * 0.75)); gl_FragColor = vec4(min(light, 1.0) + uEdge * tint * dark, a); }
void give(vec3 light, float dark) { put(light, dark, 0.10); }
// specks along the radius: way 1 flies out, -1 falls in, turning by spin
float specks(vec2 p, float way, float spin, float from, float to, int count) { float s = 0.0;
  for (int i = 0; i < 20; i++) { if (i >= count) break; float n = float(i) + uSeed, life = fract(uTime * (0.12 + 0.16 * hash1(n)) + hash1(n + 3.1)), k = way > 0.0 ? life : 1.0 - life * life;
    float a = hash1(n + 7.7) * 2.0 * PI + spin * life, r = mix(from, to, k); vec2 q = p - vec2(cos(a), sin(a)) * r;
    s += exp(-dot(q, q) * (900.0 + 1800.0 * hash1(n + 9.0))) * sin(PI * life); }
  return s; }
float motes(vec2 p, float way, float spin, float from, float to) { return specks(p, way, spin, from, to, 20); }
`;
// Nothing is worked out past the edge, or under the token (uHole; 0 for see-through token art, where that would show).
const AURA = `vec2 p = v * 2.4; float r = max(length(p), 0.001); if (r < uHole || r > 2.35) { gl_FragColor = vec4(0.0); return; } float h = r - 1.0, t = uTime; vec2 d = p / r; float fade = 1.0 - smoothstep(1.9, 2.35, r); vec3 L = vec3(0.0); float D = 0.0;`;

const BODY = {
  // --- auras, photon: bright, everything moves out ---
  corona: `${AURA}
    float n = fbm(vec3(d * 2.1, r * 1.5 - t * 0.85 + uSeed)), m = fbm2(vec3(d * 5.0, r * 2.6 - t * 1.6));
    float tongues = clamp(n * 1.55 + m * 0.55 - 0.32 - max(h, 0.0) * 1.55, 0.0, 1.0);
    L = heat(pow(tongues, 1.35) * 1.15) + heat(0.95) * exp(-abs(h - 0.02) * 16.0) * 0.8 + uMain * exp(-max(h, 0.0) * 3.4) * 0.22;
    L += uCore * specks(p, 1.0, 0.5, 1.02, 2.1, 13); give(L * fade, 0.0);`,
  prominence: `${AURA}
    // cracks of fire over about half of the rim, in lites that wander, and three arcs
    float lit = smoothstep(0.44, 0.58, noise(vec3(d * 2.6, t * 0.07 + uSeed))), c = pow(ridge(vec3(d * 2.7, r * 2.1 - t * 0.12 + uSeed)), 7.0) * lit, band = smoothstep(0.42, 0.0, abs(h - 0.06));
    L = heat(c * band * 1.5) + heat(0.8) * exp(-abs(h - 0.03) * 20.0) * (0.55 + 0.45 * lit) + uEdge * exp(-max(h, 0.0) * 2.6) * 0.32;
    float w = noise(vec3(p * 5.0, t * 1.5));
    for (int i = 0; i < 3; i++) { float n = float(i) + uSeed, cyc = t * (0.10 + 0.05 * hash1(n)) + hash1(n + 2.0), life = fract(cyc), k = floor(cyc);
      float a = (float(i) + 0.8 * hash1(n + k * 5.3)) * 2.0 * PI / 3.0, size = (0.16 + 0.24 * hash1(n + k * 1.7)) * (0.45 + 0.75 * life); vec2 q = p - vec2(cos(a), sin(a)) * 1.02;
      q = rot(a) * q; q.x /= 1.55; float e = abs(length(q) - size + (w - 0.5) * 0.05);
      L += (heat(0.9) * exp(-e * 42.0) + uMain * exp(-e * 11.0) * 0.35) * sin(PI * life) * smoothstep(-0.05, 0.05, h); }
    L += uCore * specks(p, 1.0, -0.3, 1.0, 1.8, 13) * 0.7; give(L * fade, 0.0);`,
  radiance: `${AURA}
    vec2 e = rot(t * 0.05) * d, f = rot(-t * 0.08) * d;
    // two rings of spikes turning against each other, and a gate that keeps about three in four
    float ray = pow(noise(vec3(e * 7.0, t * 0.25 + uSeed)), 2.6) * smoothstep(0.37, 0.49, noise(vec3(e * 7.0 + 31.0, uSeed)))
      + 0.7 * pow(noise(vec3(f * 13.0, t * 0.3 + 9.0 + uSeed)), 3.0) * smoothstep(0.37, 0.49, noise(vec3(f * 13.0 + 57.0, uSeed))), reach = 0.35 + 1.15 * ray;
    float beam = ray * smoothstep(reach, 0.0, max(h, 0.0)) * 1.5, breathe = 0.9 + 0.1 * sin(t * 1.3);
    L = heat(beam) * 0.95 + uMain * exp(-max(h, 0.0) * 4.2) * 0.55 * breathe + uCore * exp(-abs(h - 0.03) * 34.0) * 0.9 + uMain * exp(-abs(h - 0.2) * 60.0) * 0.55;
    L += uCore * specks(p, 1.0, 0.0, 1.05, 2.0, 15) * 0.6; give(L * fade, 0.0);`,
  // --- auras, graviton: dark at heart, everything moves in ---
  horizon: `${AURA}
    D = 0.92 * (1.0 - smoothstep(1.08, 1.6, r + 0.12 * fbm(vec3(d * 2.0, t * 0.2))));
    vec2 q = rot(0.33) * p; float far = smoothstep(-0.1, 0.3, abs(q.x) - 0.75); q.y *= 3.3; float er = length(q); vec2 s = rot(t * 0.9 + 2.2 / er) * (q / er);
    float streak = 0.34 + 0.75 * noise(vec3(s * 1.6, er * 9.0 + uSeed)) * (0.5 + 0.5 * noise(vec3(s * 4.0, er * 17.0))), lane = smoothstep(1.0, 1.25, er) * (1.0 - smoothstep(1.35, 2.25, er));
    float doppler = 1.02 + 0.03 * (-q.x / er); // the near side a touch brighter, both reach white
    L = heat(streak * lane * 1.35 * doppler) * (0.55 + 0.45 * far);
    vec2 u = rot(-t * 0.7) * d; float ring = 0.75 + 0.5 * noise(vec3(u * 2.2, t * 0.4));
    L += heat(1.0) * exp(-abs(h - 0.11) * 30.0) * ring + uMain * exp(-abs(h - 0.13) * 7.5) * 0.65 + uMain * exp(-abs(h - 0.36) * 40.0) * 0.35 * ring;
    D = max(D, lane * streak * 0.6);
    L += uCore * specks(p, -1.0, 2.6, 1.1, 2.1, 10) * 0.8; give(L * fade, D * fade);`,
  // A tear into the void: a Julia set, bent by noise so that no two sides match. It is sized to fit whole, never cut off.
  // `away` is the distance to the black (the set, or the frayed fringe around the token), so the glow is as wide everywhere.
  // Its cost has a ceiling: at most 16 rounds a pixel.
  rift: `${AURA}
    vec2 bend = vec2(noise(vec3(p * 1.3, t * 0.07 + uSeed)), noise(vec3(p * 1.3 + 7.0, t * 0.07 + uSeed))) - 0.5;
    vec2 z = rot(uSeed * 2.4 + t * 0.03) * (p + bend * 0.6) * 0.82; float pick = floor(fract(uSeed * 0.731) * 4.0);
    vec2 c = pick < 1.0 ? vec2(-0.8, 0.156) : pick < 2.0 ? vec2(-0.727, 0.189) : pick < 3.0 ? vec2(-0.4, 0.59) : vec2(-0.162, 0.83); // spirals, curls, islands, branches
    c += 0.012 * vec2(sin(t * 0.19), cos(t * 0.23)); float grow = 0.82, set = 0.0;
    for (int i = 0; i < 16; i++) { grow *= 2.0 * length(z); z = vec2(z.x * z.x - z.y * z.y, 2.0 * z.x * z.y) + c; float m = dot(z, z); if (m > 64.0) { set = 0.5 * sqrt(m) * log(m) / max(grow, 0.0001); break; } }
    float fray = 0.02 + 0.17 * pow(noise(vec3(d * 7.0, t * 0.12 + uSeed)), 1.5) + 0.05 * noise(vec3(p * 17.0, uSeed)); // where no arm grows: a thin black fringe
    float away = min(set - 0.035, h - fray); D = 1.0 - smoothstep(-0.012, 0.012, away); // jet black: no light, no tint and nothing of the map inside
    float x = max(away, 0.0); L = (uMain * (exp(-x * 20.0) * 0.85 + exp(-x * 7.0) * 0.3) + uCore * exp(-x * 45.0) * 0.12) * (1.0 - D);
    L += mix(uMain, uCore, 0.35) * specks(p, -1.0, 1.1, 1.0, 2.2, 9) * (1.0 - D); fade = 1.0 - smoothstep(2.2, 2.35, r); /* later than the others: no arm may be see-through */ put(L * fade, D * fade, 0.0);`,
  well: `${AURA}
    float bend = r + 0.035 * sin(atan(p.y, p.x) * 3.0 + t * 0.6) * h, x = log(bend) * 11.0 + t * 1.7, w = pow(0.5 + 0.5 * cos(x), 9.0);
    float near = 1.0 - smoothstep(0.0, 1.05, h); D = 0.72 * near * near + 0.25 * near;
    float a = atan(p.y, p.x) + 1.6 / r, spokes = pow(0.5 + 0.5 * cos(a * 12.0), 26.0) * 0.45;
    L = heat(w * (0.35 + 0.75 * near)) * near * 1.25 + heat(0.6) * spokes * near + heat(1.0) * exp(-abs(h - 0.03) * 30.0) * 0.9;
    L += uCore * motes(p, -1.0, 3.6, 1.02, 2.1) * 1.3; give(L * fade, D * fade);`,

  // --- strikes and abilities. uT runs from 0 to 1 ---
  // the weapon's swing: a crescent, blade side to the right
  slash: `vec2 q = v - vec2(-0.86, 0.0); float R = 1.06, a = atan(q.y, q.x), s = (a + 1.0) / 2.0, head = 1.12 * (1.0 - pow(1.0 - min(1.0, uT * 2.6), 2.5)), gone = 1.0 - smoothstep(0.5, 1.0, uT);
    float taper = pow(max(0.0, sin(PI * clamp(s, 0.0, 1.0))), 0.7), tail = smoothstep(head - 1.05, head, s) * (1.0 - smoothstep(head - 0.02, head + 0.01, s)) * step(0.0, s) * step(s, 1.0);
    float n = fbm(vec3(a * 3.0 - uTime * 3.0, length(q) * 11.0, uSeed)), w = 0.36 * taper * (0.75 + 0.5 * n) + 0.001, x = (R - length(q)) / w;
    float body = smoothstep(-0.25, 0.02, x) * (1.0 - smoothstep(0.1, 1.6, x)) * tail, lip = exp(-abs(x - 0.03) * mix(5.0, 9.0, uDark)) * tail, glow = exp(-abs(length(q) - R + 0.06) * 6.5) * tail * taper;
    vec3 L = mix(heat(body * (0.55 + 0.7 * n)) * 1.2, heat(0.5 * body * n), uDark) + heat(1.0) * lip + uMain * glow * 0.45;
    give(L * gone, uDark * smoothstep(-0.1, 0.1, x) * (1.0 - smoothstep(0.7, 2.2, x)) * tail * 0.95 * gone);`,
  // the weapon's blow from above: a mass comes down (to a fifth of the time), the ground cracks, a ring runs out
  slam: `float r = max(length(v), 0.001), fall = clamp(uT / 0.2, 0.0, 1.0), hit = clamp((uT - 0.2) / 0.8, 0.0, 1.0), on = step(0.2, uT); vec2 d = v / r;
    float size = mix(0.7, 0.2, fall * fall), n = fbm(vec3(d * 2.4, r * 4.0 - uTime * 2.0 + uSeed)), front = 0.16 + 0.76 * (1.0 - pow(1.0 - hit, 3.0));
    float mass = (exp(-abs(r - size) * mix(9.0, 30.0, fall)) + 0.6 * (1.0 - smoothstep(size * 0.4, size, r)) * n) * fall * (1.0 - smoothstep(0.0, 0.25, hit));
    float reach = front * (0.35 + 0.95 * noise(vec3(d * 3.5, uSeed + 5.0))), crack = pow(ridge(vec3(d * 2.3 + 0.5 * vec2(noise(vec3(v * 5.0, uSeed)), noise(vec3(v * 5.0 + 9.0, uSeed))), r * 0.8 + uSeed)), 16.0) * (1.0 - smoothstep(reach * 0.55, reach, r)) * (1.0 - smoothstep(0.45, 1.0, hit)) * on;
    float shock = exp(-abs(r - front * (0.95 + 0.1 * n)) * mix(14.0, 44.0, hit)) * (1.0 - hit) * on, dust = (1.0 - smoothstep(front * 0.55, front, r)) * n * (1.0 - smoothstep(0.1, 0.8, hit)) * on;
    vec3 L = heat(mass * 1.3) + heat(crack * 1.5) + heat(shock * 1.2) + heat(dust * 0.75) * mix(1.0, 0.35, uDark) + uCore * exp(-r * r * 26.0) * (1.0 - smoothstep(0.0, 0.35, hit)) * on * mix(0.9, 0.35, uCalm) * (1.0 - uDark);
    float hollow = (1.0 - smoothstep(size * 0.55, size * 0.95, r)) * fall * (1.0 - on) + (1.0 - smoothstep(front * 0.3, front * 0.75, r)) * (1.0 - smoothstep(0.4, 1.0, hit)) * on;
    give(L * smoothstep(1.0, 0.92, r), uDark * hollow * 0.85);`,
  // a blow from the side: blunt fronts that fan out to the right
  blow: `vec2 q = v - vec2(-0.85, 0.0); float R = length(q), a = atan(q.y, q.x), cone = smoothstep(0.62, 0.2, abs(a)) * (1.0 - smoothstep(1.5, 1.78, R)), n = fbm(vec3(a * 3.0, R * 4.0 - uTime * 5.0, uSeed)), dark = 0.0; vec3 L = vec3(0.0);
    for (int i = 0; i < 3; i++) { float k = clamp(uT * 1.5 - float(i) * 0.13, 0.0, 1.0), front = 1.6 * (1.0 - pow(1.0 - k, 2.6)) * (0.95 + 0.1 * n), fresh = (1.0 - k) * step(0.001, k) * (1.0 - 0.25 * float(i));
      L += heat(exp(-abs(R - front) * mix(7.0, 22.0, k)) * 1.25) * fresh + heat((1.0 - smoothstep(front * 0.6, front, R)) * n) * fresh * 0.3; dark = max(dark, (1.0 - smoothstep(front * 0.7, front, R)) * smoothstep(front * 0.25, front * 0.7, R) * fresh); }
    float end = 1.0 - smoothstep(0.85, 1.0, max(abs(v.x), abs(v.y))); give(L * cone * end, dark * cone * end * uDark * 0.8);`,
  // the weapon's thrust: a blade of light along x that shoots out to its point, then its tail catches up
  thrust: `float x = v.x * 0.5 + 0.5, X = x * uLong, head = 1.0 - pow(1.0 - min(1.0, uT * 3.0), 3.0), tail = pow(clamp((uT - 0.28) / 0.62, 0.0, 1.0), 1.6) * 0.96, s = (x - tail) / max(head - tail, 0.001), in1 = step(0.0, s) * step(s, 1.0), y = abs(v.y);
    float tip = min(0.45, 0.9 / uLong), w = 0.015 + 0.26 * smoothstep(0.0, 0.7, s) * (1.0 - smoothstep(1.0 - tip, 1.0, s)), n = fbm(vec3(X * 1.8 - uTime * 16.0, v.y * 3.0, uSeed)), gone = 1.0 - smoothstep(0.7, 1.0, uT);
    float body = 1.0 - smoothstep(w * 0.6, w, y), hot = exp(-y * 22.0), glow = exp(-max(y - w, 0.0) * 9.0) * smoothstep(0.0, 0.5, s) * (1.0 - smoothstep(0.96, 1.0, s)), lip = exp(-abs(y - w) * 34.0);
    vec3 L = mix(heat(body * (0.65 + 0.5 * n)) + uCore * hot, heat(body * n * 0.4) + heat(1.0) * lip * smoothstep(0.0, 0.3, s), uDark) + uMain * glow * 0.45;
    L += uCore * exp(-abs(x - head) * uLong * 5.0 - y * 9.0) * (1.0 - smoothstep(0.3, 0.6, uT)) * 1.2; float end = smoothstep(1.0, 0.8, y);
    give(L * in1 * gone * end, uDark * body * in1 * gone * 0.95);`,
  // a beam along x, uLong widths long
  lance: `float x = v.x * 0.5 + 0.5, X = x * uLong, head = min(1.0, uT * 4.0), gone = 1.0 - smoothstep(0.45, 1.0, uT), front = 1.0 - smoothstep(head - 0.01, head + 0.01, x);
    float n = fbm(vec3(X * 1.5 - uTime * 15.0, v.y * 2.2, uSeed)), wave = (n - 0.5) * 0.22, y = abs(v.y + wave), thin = mix(0.35, 1.0, gone) * smoothstep(0.0, 0.06, x);
    float k = exp(-y * 15.0 / thin) + 0.55 * exp(-y * 5.5 / thin) * (0.45 + n), wisps = pow(ridge(vec3(X * 0.9 - uTime * 9.0, v.y * 3.0, uSeed + 4.0)), 9.0) * exp(-y * 3.6) * 0.7;
    float end = smoothstep(1.0, 0.8, abs(v.y)); vec3 L = heat(min(1.0, k * 1.25)) + uMain * exp(-y * 4.5) * 0.30 + heat(wisps); L += uCore * exp(-abs(x - head) * uLong * 2.0 - y * 6.0) * step(uT, 0.3);
    give(L * front * gone * end, 0.0);`,
  // the wake of the orb, along the same bent line
  wake: `float x = v.x * 0.5 + 0.5, X = x * uLong, head = min(1.0, uT * 1.6), y = v.y - uBow * 4.0 * x * (1.0 - x) - uWave * sin(2.0 * PI * x), n = fbm(vec3(X * 1.4 + uTime * 2.0, y * 3.0, uSeed));
    float tail = smoothstep(head - 0.55, head, x) * (1.0 - smoothstep(head - 0.01, head + 0.01, x)) * (1.0 - smoothstep(0.62, 1.0, uT)), w = 0.05 + 0.13 * tail, twist = 0.13 * sin(X * 3.4 - uTime * 7.0) * tail;
    float a = exp(-abs(y - twist) * 26.0), b = exp(-abs(y + twist) * 26.0), core = 1.0 - smoothstep(w * 0.5, w * 1.6, abs(y));
    give((heat(a) + heat(b) + uMain * exp(-abs(y) * 8.0) * 0.4 * (0.4 + n)) * tail, core * tail * 0.85);`,
  orb: `float r = max(length(v), 0.001); vec2 d = v / r; float gone = 1.0 - smoothstep(0.92, 1.0, uT), n = fbm(vec3(rot(uTime * 5.0 + 1.5 / r) * d * 1.8, r * 5.0)), ring = exp(-abs(r - 0.34) * 24.0);
    vec3 L = heat(1.0) * ring + heat(n * exp(-max(r - 0.34, 0.0) * 5.0) * smoothstep(0.28, 0.4, r)) + uMain * exp(-max(r - 0.34, 0.0) * 6.0) * 0.4 * smoothstep(0.25, 0.36, r);
    give(L * gone * smoothstep(1.0, 0.75, r), (1.0 - smoothstep(0.27, 0.36, r)) * gone);`,
  // photon impact, attunement flare and supernova: a front that runs out, fire behind it
  burst: `float r = max(length(v), 0.001), e = 1.0 - pow(1.0 - uT, 2.4), front = 0.06 + 0.84 * e, gone = 1.0 - smoothstep(0.35, 1.0, uT); vec2 d = v / r;
    float n = fbm(vec3(d * 2.6, r * 3.2 - uTime * 1.4 + uSeed)), m = fbm(vec3(d * 6.5, r * 6.0 - uTime * 2.2)), edge = front * (0.86 + 0.26 * n), back = (r - edge);
    float fire = (1.0 - smoothstep(0.0, 0.05, back)) * smoothstep(edge * mix(0.0, 0.95, uT), edge, r) * (0.35 + 1.05 * m), shock = exp(-abs(r - front) * mix(26.0, 60.0, uT));
    float rays = pow(noise(vec3(d * 11.0, uSeed)), 3.5) * (1.0 - smoothstep(front * 0.5, front * 1.12, r)) * (1.0 - e), flash = exp(-r * r * mix(9.0, 60.0, uT)) * (1.0 - smoothstep(0.0, 0.5, uT)) * mix(1.0, 0.35, uCalm);
    vec3 L = heat(fire * (1.1 - 0.4 * uT)) + heat(1.0) * shock * 0.8 + heat(rays) + uCore * flash * 0.7; give(L * gone * smoothstep(1.0, 0.9, r), 0.0);`,
  // graviton impact and attunement collapse: rings fall in, a dark heart, a last thin ring out
  implode: `float r = max(length(v), 0.001), gone = 1.0 - smoothstep(0.75, 1.0, uT), a = atan(v.y, v.x); vec2 d = v / r, s = rot(3.5 * (1.0 - r) + uTime * 2.2) * d; vec3 L = vec3(0.0);
    for (int i = 0; i < 3; i++) { float k = clamp(uT * 1.75 - float(i) * 0.2, 0.0, 1.0), R = 0.92 * (1.0 - k * k); L += heat(1.0) * exp(-abs(r - R) * 38.0) * sin(PI * min(1.0, k + 0.02)) * (0.9 - 0.2 * float(i)); }
    float n = fbm(vec3(s * 3.0, r * 2.5 + uTime * 2.0)), size = 0.34 * sin(PI * pow(uT, 0.8)); L += heat(pow(n, 1.6) * 1.5) * (1.0 - smoothstep(0.15, 0.95, r)) * sin(PI * uT);
    float D = (1.0 - smoothstep(size * 0.75, size + 0.02, r)) + 0.4 * (1.0 - smoothstep(0.2, 0.9, r)) * sin(PI * uT); L *= mix(1.0, smoothstep(size * 0.7, size, r), uDark); L += uDark * heat(1.0) * exp(-abs(r - size) * 40.0) * sin(PI * uT);
    float k = max(0.0, (uT - 0.7) / 0.3); L += uCore * exp(-abs(r - 0.7 * k) * 45.0) * (1.0 - k) * step(0.7, uT) * 0.8; give(L * gone * smoothstep(1.0, 0.92, r), D * gone * uDark);`,
  // Black Hole: the disk around the Solarian, arms winding in
  maelstrom: `float r = max(length(v), 0.001), on = smoothstep(0.0, 0.18, uT) * (1.0 - smoothstep(0.78, 1.0, uT)), R = mix(1.0, 0.8, uT); vec2 d = v / r; float a = atan(v.y, v.x);
    float arms = pow(0.5 + 0.5 * cos(a * 3.0 + log(r) * 7.5 + uTime * 5.0), 2.2), n = fbm(vec3(rot(uTime * 1.6 - log(r) * 2.2) * d * 3.2, log(r) * 2.4 + uTime * 0.8)), reach = 1.0 - smoothstep(R * 0.35, R * 0.98, r);
    float streak = pow(noise(vec3(rot(-log(r) * 2.5 + uTime * 1.3) * d * 15.0, log(r) * 2.0 + uTime * 2.4)), 4.0); vec3 L = heat(arms * n * 1.7) * reach + heat(streak * 1.8) * reach;
    L += heat(1.0) * exp(-abs(r - 0.17) * 55.0) + uMain * exp(-abs(r - 0.19) * 16.0) * 0.6;
    float D = 0.88 * (1.0 - smoothstep(0.14, 0.55, r)) + 0.5 * reach; give(L * on, D * on);`,
  // a stream from a target (x = 1) to the Solarian (x = 0)
  pull: `float x = v.x * 0.5 + 0.5, X = x * uLong, on = smoothstep(0.0, 0.2, uT) * (1.0 - smoothstep(0.75, 1.0, uT)), wide = mix(0.1, 0.75, x), y = v.y / wide;
    float n = noise(vec3(X * 0.9 + uTime * 9.0, y * 5.0, uSeed)), lines = pow(n, 3.0) * 2.0, body = 1.0 - smoothstep(0.5, 1.0, abs(y)), ends = smoothstep(0.0, 0.08, x) * (1.0 - smoothstep(0.88, 1.0, x));
    give((heat(lines) + uMain * 0.14) * body * on * ends, body * 0.4 * on * ends);`,
};

const programs = {};
const rgb = (PIXI, hex) => [...new PIXI.Color(hex).toRgbArray()].slice(0, 3);
const lerp = (a, b, t) => a + (b - a) * t, between = (a, b) => lerp(a, b, Math.random()), TAU = Math.PI * 2;

/** One square of shader, 2 by 2 units around its middle: scale it to half the size wanted. */
export function plate(PIXI, body, palette, extra = {}) {
  const program = (programs[body] ??= PIXI.Program.from(VERT, `${HEAD}void main() { ${BODY[body]} }`));
  const shader = new PIXI.Shader(program, { uTime: 0, uT: 0, uSeed: Math.random() * 40, uLong: 1, uPower: 1, uCalm: 0, uBow: 0, uWave: 0, uDark: 1, uHole: 0.93, uCore: [1, 1, 1], uMain: [1, 1, 1], uEdge: [0, 0, 0], ...extra });
  const mesh = new PIXI.Mesh(new PIXI.Geometry().addAttribute("aVertexPosition", [-1, -1, 1, -1, 1, 1, -1, 1], 2).addIndex([0, 1, 2, 0, 2, 3]), shader);
  mesh.paint = (p) => { for (const [k, u] of [["core", "uCore"], ["main", "uMain"], ["edge", "uEdge"]]) shader.uniforms[u] = rgb(PIXI, p[k]); };
  mesh.paint(palette);
  mesh.eventMode = "none";
  return mesh;
}

/** Plays one plate from uT 0 to 1, then takes it away. */
async function show(ctx, body, palette, { x, y, w, h = w, turn = 0, ms, ...extra }, each) {
  const mesh = ctx.layer.addChild(plate(ctx.PIXI, body, palette, { uCalm: ctx.calm ? 1 : 0, uPower: ctx.power ?? 1, ...extra }));
  mesh.position.set(x, y);
  mesh.scale.set(w / 2, h / 2);
  mesh.rotation = turn;
  await ctx.run(ms, (t) => { if (mesh.destroyed) return; mesh.shader.uniforms.uT = t; mesh.shader.uniforms.uTime = (t * ms) / 1000; each?.(mesh, t); });
  if (!mesh.destroyed) mesh.destroy();
}

/** Sparks. way: a direction and spread, or all around. inward: they fall to the middle instead. */
async function sparks(ctx, palette, { x, y, n = 26, fast = 5, r = 0, turn = 0, spread = TAU, inward = false, ms = 520 }) {
  const { PIXI, g } = ctx, gfx = ctx.layer.addChild(new PIXI.Graphics());
  gfx.blendMode = PIXI.BLEND_MODES.ADD;
  const all = Array.from({ length: ctx.calm ? Math.ceil(n / 2) : n }, () => ({ a: turn + between(-spread / 2, spread / 2), v: between(0.25, 1) * fast * g, life: between(0.45, 1), hot: Math.random() < 0.5, w: between(0.02, 0.045) * g }));
  await ctx.run(ms, (t) => {
    if (gfx.destroyed) return;
    gfx.clear();
    for (const s of all) {
      const k = t / s.life;
      if (k >= 1) continue;
      const gone = (s.v * ms) / 1000 / 3.2, at = (q) => (inward ? (r || gone) * (1 - q * q) : r + gone * (1 - (1 - q) ** 3)), far = at(k), back = at(Math.max(0, k - 0.1));
      gfx.lineStyle({ width: s.w * (1 - k * 0.6), color: s.hot ? palette.core : palette.main, alpha: 1 - k, cap: "round" });
      gfx.moveTo(x + Math.cos(s.a) * back, y + Math.sin(s.a) * back).lineTo(x + Math.cos(s.a) * far, y + Math.sin(s.a) * far);
    }
  });
  if (!gfx.destroyed) gfx.destroy();
}

const aim = (a, b) => ({ turn: Math.atan2(b.y - a.y, b.x - a.x), far: Math.hypot(b.x - a.x, b.y - a.y) || 1 });
const past = (a, b, more, side) => { const { turn } = aim(a, b); return { ...b, x: b.x + Math.cos(turn) * more + Math.cos(turn + Math.PI / 2) * side, y: b.y + Math.sin(turn) * more + Math.sin(turn + Math.PI / 2) * side }; };
const big = (crit) => (crit ? 1.35 : 1);

/** Sparks and a tremble where a weapon lands: forward from a cut, all around from a blow, in a jet out of the back from a thrust. */
function landed(ctx, palette, { photon, to, crit, turn, spread, n = 26, fast = 7 }) {
  ctx.shake?.(to, crit ? 420 : 280);
  if (photon) return sparks(ctx, palette, { ...to, n: crit ? Math.round(n * 1.7) : n, turn, spread, fast });
  return Promise.all([sparks(ctx, palette, { ...to, n, r: ctx.g * 1.05, inward: true, ms: 460 }), crit && show(ctx, "implode", palette, { x: to.x, y: to.y, w: 2 * ctx.g, ms: 620 })]);
}

/** How a Solar Weapon looks for each damage type. Each takes what `weapon` was given, and `variant`: 0, 1 or 2. */
const STYLES = {
  async slash(ctx, palette, { photon, from, to, miss, crit, variant }) {
    const { g } = ctx, { turn } = aim(from, to), size = (miss ? 1.7 : 2.1) * big(crit) * Math.max(g, to.r * 2), at = miss ? past(from, to, -to.r * 1.35, 0) : to, flip = Math.random() < 0.5 ? -1 : 1;
    const cut = (delay, tilt, f, { scale = 1, tall = 1, pace = 1, power = 1 } = {}) => ctx.run(delay, () => {}).then(() => show(ctx, "slash", palette, { x: at.x, y: at.y, w: size * scale, h: size * scale * tall * f, turn: turn + tilt, ms: (photon ? 540 : 660) * pace, uDark: photon ? 0 : 1, uPower: power }));
    // One clean cut; a wide low sweep with a second edge after it; two short cuts that cross.
    const cuts = [
      () => [cut(1, 0.25 * flip, flip)],
      () => [cut(1, 0.1 * flip, flip, { scale: 1.12, tall: 1.3, pace: 1.2 }), cut(90, 0.22 * flip, flip, { scale: 0.86, tall: 1.2, pace: 1.1, power: 0.6 })],
      () => [cut(1, 0.6 * flip, flip, { scale: 0.92, pace: 0.8 }), cut(140, -0.6 * flip, -flip, { scale: 0.92, pace: 0.85 })],
    ][variant]();
    if (crit) cuts.push(cut(variant === 2 ? 280 : 170, -0.45 * flip, -flip));
    if (!miss) cuts.push(ctx.run(photon ? 110 : 150, () => {}).then(() => landed(ctx, palette, { photon, to, crit, turn, spread: 2.2 })));
    await Promise.all(cuts);
  },
  async impact(ctx, palette, { photon, from, to, miss, crit, variant }) {
    const { g } = ctx, { turn } = aim(from, to), side = Math.random() < 0.5 ? -1 : 1, size = 2.3 * big(crit) * Math.max(g, to.r * 2), at = miss ? past(from, to, 0.15 * g, (to.r + 0.55 * g) * side) : to, uDark = photon ? 0 : 1;
    const slam = (delay, spot, scale = 1, ms = 720) => ctx.run(delay, () => {}).then(() => show(ctx, "slam", palette, { x: spot.x, y: spot.y, w: size * scale * (miss ? 0.75 : 1), ms, uDark }));
    const hit = (delay, more) => !miss && ctx.run(delay, () => {}).then(() => landed(ctx, palette, { photon, to, crit, turn, spread: TAU, fast: 6, ...more }));
    // One heavy blow from above; a swing from the side that drives through; a quick one-two, the second heavier.
    if (variant === 0) return void (await Promise.all([slam(1, at), hit(150, { n: 32 }), crit && slam(260, at, 0.8)]));
    if (variant === 1) {
      const w = size * 1.1, back = past(from, at, -w * 0.3, 0);
      const wave = (delay, scale, tilt) => ctx.run(delay, () => {}).then(() => show(ctx, "blow", palette, { x: back.x + Math.cos(turn) * w * 0.42, y: back.y + Math.sin(turn) * w * 0.42, w: w * scale, turn: turn + tilt, ms: 640, uDark }));
      return void (await Promise.all([slam(1, back, 0.45, 420), wave(80, 1, 0), hit(170, { spread: 1.7, fast: 9 }), crit && wave(240, 1.15, 0.12 * side)]));
    }
    const first = past(from, at, -0.1 * g, 0.28 * g * side), second = past(from, at, 0.08 * g, -0.2 * g * side);
    await Promise.all([slam(1, first, 0.62, 480), hit(100, { n: 14 }), slam(230, second, 0.95, 680), hit(370, { n: 28 }), crit && slam(480, at, 1.05)]);
  },
  async lance(ctx, palette, { photon, from, to, miss, crit, variant }) {
    const { g } = ctx, side = Math.random() < 0.5 ? -1 : 1, uDark = photon ? 0 : 1, wide = 0.8 * g * big(crit);
    const thrust = async (delay, { beyond, off = 0, h = wide, ms = 520 }) => {
      await ctx.run(delay, () => {});
      const end = past(from, to, beyond, miss ? (to.r + 0.3 * g) * side + off : off), { turn, far } = aim(from, end), skip = from.r * 0.75, long = Math.max(g * 0.8, far - skip);
      const mid = { x: end.x - (Math.cos(turn) * long) / 2, y: end.y - (Math.sin(turn) * long) / 2 };
      await show(ctx, "thrust", palette, { ...mid, w: long, h, turn, ms, uLong: long / h, uDark });
    };
    const { turn } = aim(from, to), hit = (delay, more) => !miss && ctx.run(delay, () => {}).then(() => landed(ctx, palette, { photon, to, crit, turn, spread: 0.7, fast: 10, ...more }));
    // One long thrust; three quick jabs; light gathers first, then a run right through and out of the back.
    if (variant === 0) return void (await Promise.all([thrust(1, { beyond: to.r * 1.1 }), hit(110), crit && thrust(210, { beyond: to.r * 1.5 })]));
    if (variant === 1) {
      const jabs = [0, 1, 2, ...(crit ? [3] : [])].map((i) => thrust(1 + i * 120, { beyond: to.r * 0.5, off: [0.2, -0.22, 0.02, 0.1][i] * g * side, h: wide * 0.62, ms: 340 }));
      return void (await Promise.all([...jabs, hit(90, { n: 10 }), hit(330, { n: 20 })]));
    }
    await sparks(ctx, palette, { ...from, n: 18, r: from.r * 2, inward: true, ms: 230 });
    const out = past(from, to, to.r * 0.9, 0);
    await Promise.all([thrust(1, { beyond: to.r + 1.1 * g, h: wide * 1.25, ms: 640 }), hit(120, { n: 34, fast: 12 }), !miss && ctx.run(130, () => {}).then(() => show(ctx, "blow", palette, { x: out.x, y: out.y, w: 1.3 * g * big(crit), h: 0.9 * g, turn, ms: 520, uDark }))]);
  },
};

/**
 * ctx: { PIXI, layer, g, run, calm, power, shake(target, ms) }. from, to, at: { x, y, r }.
 * photon true or false picks the attunement.
 */
export const EFFECTS = {
  /** style: a key of WEAPONS. variant: which of the three, any when left out. */
  weapon(ctx, palette, { style, variant, ...what }) {
    const pick = Number.isInteger(variant) ? Math.abs(variant) % VARIANTS : Math.floor(Math.random() * VARIANTS);
    return (STYLES[style] ?? STYLES.slash)(ctx, palette, { ...what, variant: pick });
  },
  async flare(ctx, palette, { photon, from, to, miss, crit }) {
    const { g } = ctx, end = miss ? past(from, to, 1.6 * g, 0.65 * g * (Math.random() < 0.5 ? 1 : -1)) : to, { turn, far } = aim(from, end), start = { x: from.x + Math.cos(turn) * from.r * 0.7, y: from.y + Math.sin(turn) * from.r * 0.7 }, long = far - from.r * 0.7;
    const mid = { x: (start.x + end.x) / 2, y: (start.y + end.y) / 2 };
    if (photon) {
      const h = 0.95 * g * big(crit), jobs = [sparks(ctx, palette, { ...start, n: 12, turn, spread: 1.2, fast: 5 }), show(ctx, "lance", palette, { ...mid, w: long, h, turn, ms: 560, uLong: long / h })];
      if (!miss) jobs.push(ctx.run(130, () => {}).then(() => { ctx.shake?.(to, crit ? 420 : 280); return Promise.all([show(ctx, "burst", palette, { x: to.x, y: to.y, w: 2.3 * g * big(crit), ms: 620 }), sparks(ctx, palette, { ...to, n: crit ? 40 : 24, turn, spread: 3.4, fast: 7 })]); }));
      return void (await Promise.all(jobs));
    }
    const h = 1.6 * g, bow = between(-0.28, 0.28), wave = between(-0.16, 0.16), ms = Math.max(620, (long / g) * 150), size = 1.05 * g * big(crit);
    const wake = show(ctx, "wake", palette, { ...mid, w: long, h, turn, ms: ms * 1.6, uLong: long / h, uBow: bow, uWave: wave });
    await show(ctx, "orb", palette, { ...start, w: size, ms }, (mesh, t) => { const off = ((bow * 4 * t * (1 - t) + wave * Math.sin(TAU * t)) * h) / 2; mesh.position.set(lerp(start.x, end.x, t) - Math.sin(turn) * off, lerp(start.y, end.y, t) + Math.cos(turn) * off); });
    if (!miss) { ctx.shake?.(to, 380); await Promise.all([show(ctx, "implode", palette, { x: to.x, y: to.y, w: 2.3 * g * big(crit), ms: 760 }), sparks(ctx, palette, { ...to, n: 26, r: g * 1.15, inward: true, ms: 480 })]); }
    await wake;
  },
  /** Attuning: photon flares out, graviton falls in. */
  async change(ctx, palette, { photon, from }) {
    const w = from.r * (photon ? 6 : 5.4);
    await Promise.all([show(ctx, photon ? "burst" : "implode", palette, { x: from.x, y: from.y, w, ms: photon ? 800 : 950 }), sparks(ctx, palette, { ...from, n: 34, r: photon ? from.r : from.r * 2.6, fast: 6, inward: !photon, ms: 700 })]);
  },
  /** Supernova (photon) and Black Hole (graviton). reach: in pixels, from the middle of the Solarian. */
  async feat(ctx, palette, { photon, from, targets, reach }) {
    const { g } = ctx;
    if (photon) {
      await Promise.all([show(ctx, "implode", palette, { ...from, x: from.x, y: from.y, w: 3 * g, ms: 420, uDark: 0 }), sparks(ctx, palette, { ...from, n: 40, r: 2 * g, inward: true, ms: 420 })]);
      const hit = targets.map((t) => ctx.run(Math.max(1, (Math.hypot(t.x - from.x, t.y - from.y) / reach) ** 2 * 700), () => {}).then(() => { ctx.shake?.(t, 420); return sparks(ctx, palette, { ...t, n: 16, turn: aim(from, t).turn, spread: 1.6, fast: 7 }); }));
      return void (await Promise.all([show(ctx, "burst", palette, { x: from.x, y: from.y, w: (reach * 2) / 0.9, ms: 1500 }), sparks(ctx, palette, { ...from, n: 60, fast: 16, r: from.r, ms: 900 }), ...hit]));
    }
    await Promise.all([show(ctx, "maelstrom", palette, { x: from.x, y: from.y, w: 5.6 * g, ms: 2100 }),
      ...targets.map((t) => { const { turn, far } = aim(from, t); ctx.shake?.(t, 1700); return show(ctx, "pull", palette, { x: (from.x + t.x) / 2, y: (from.y + t.y) / 2, w: far, h: t.r * 2.2, turn, ms: 1900, uLong: far / g }); }),
      ctx.run(900, () => {}).then(() => sparks(ctx, palette, { ...from, n: 46, r: 2.6 * g, inward: true, ms: 900 }))]);
  },
};
