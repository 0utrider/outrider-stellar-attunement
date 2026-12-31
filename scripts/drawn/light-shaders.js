import { MODULE_ID } from "../constants.js";
import { isCalm } from "./stage.js";

/**
 * Light effects of our own, for the Solarian light (light.js). They are added to Foundry's list of
 * light animations, so a GM can pick them for any light on the map too. A light that uses one still works
 * without this module: it just stands still.
 *
 * Foundry draws a light in two passes that matter here. Coloration adds the light's color to the map, and
 * illumination says how bright the map is. Both get the same pattern, so it shows on dark and grey floors.
 * In the space of the token itself both are low and even: a pattern there runs over its face.
 *
 * Two of them listen to the sound Foundry plays on this computer. They do not pulse: what was just heard travels
 * through the light, outward in Solar Wind and inward in Accretion, with bass, middle and treble in shapes of their own.
 */

/** The animation types, as a light stores them. */
export const LIGHTS = { wind: `${MODULE_ID}.wind`, starfire: `${MODULE_ID}.starfire`, accretion: `${MODULE_ID}.accretion`, windSound: `${MODULE_ID}.windSound`, accretionSound: `${MODULE_ID}.accretionSound` };

/** How many moments of sound a light remembers, and how far apart they are. Together: how long a note takes to cross it. */
const HEARD = 16;
const HEARD_MS = 80;

// p runs from -1 to 1 over the light. osaBody is the edge of the token that carries it, on the same scale.
const HELPERS = `
uniform float osaBody, osaScroll, osaTurn;
uniform vec3 osaHeard[${HEARD}]; // bass, middle, treble: the latest first
float osaHash(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float osaNoise(vec3 x) { vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(osaHash(i), osaHash(i + vec3(1,0,0)), f.x), mix(osaHash(i + vec3(0,1,0)), osaHash(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(osaHash(i + vec3(0,0,1)), osaHash(i + vec3(1,0,1)), f.x), mix(osaHash(i + vec3(0,1,1)), osaHash(i + vec3(1,1,1)), f.x), f.y), f.z); }
float osaFbm(vec3 p) { return (osaNoise(p) + 0.5 * osaNoise(p * 2.03 + 11.7) + 0.25 * osaNoise(p * 4.1 + 5.3)) / 1.75; }
// what was heard a while ago: 0 is now, 1 the longest it remembers
vec3 osaHear(float ago) { float at = clamp(ago, 0.0, 1.0) * ${HEARD - 2}.0 - osaScroll; vec3 sum = vec3(0.0); at = max(at, 0.0);
  for (int i = 0; i < ${HEARD}; i++) sum += osaHeard[i] * max(0.0, 1.0 - abs(at - float(i))); return sum; }
mat2 osaRot(float a) { float c = cos(a), s = sin(a); return mat2(c, -s, s, c); }
`;

/** float pattern(p, r): how strong the light is here, 0 to about 1.6. `s` is 0.2 to 2 by the light's intensity. */
const PATTERNS = {
  // Streams that blow outward in gusts, with fine bright threads in them.
  wind: `
    vec2 d = osaRot(time * 0.03) * p / max(r, 0.001);
    float gust = osaFbm(vec3(d * 4.2, r * 1.5 - time * 0.45)), thread = osaNoise(vec3(d * 13.0, r * 2.4 - time * 1.1));
    return 0.25 + 0.75 * smoothstep(0.34, 0.74, gust) + 0.7 * s * pow(thread, 2.5) * smoothstep(0.3, 0.6, gust);`,
  // The boiling surface of a star: bright seams between cells that swell and drift outward. Two copies, faded over each other.
  starfire: `
    float sum = 0.0;
    for (int i = 0; i < 2; i++) {
      float life = fract(time * 0.11 + float(i) * 0.5), round1 = floor(time * 0.11 + float(i) * 0.5);
      vec2 q = p * mix(5.2, 3.4, life) + round1 * 7.3 + float(i) * 3.1; q += 1.1 * vec2(osaNoise(vec3(q * 0.9, time * 0.3)), osaNoise(vec3(q * 0.9 + 9.0, time * 0.3)));
      vec2 cell = floor(q), f = q - cell; float a = 8.0, b = 8.0;
      for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 g = vec2(float(x), float(y)), o = vec2(osaHash(vec3(cell + g, 1.0)), osaHash(vec3(cell + g, 2.0)));
        o = 0.5 + 0.4 * sin(time * 0.6 + 6.283 * o); float m = length(g + o - f); if (m < a) { b = a; a = m; } else if (m < b) b = m; }
      sum += (exp(-(b - a) * 4.5) * 0.75 + a * 0.35) * smoothstep(0.2, 0.75, osaFbm(vec3(p * 2.6 + round1, time * 0.25))) * (1.0 - abs(2.0 * life - 1.0));
    }
    return 0.3 + 1.7 * (0.6 + 0.4 * s) * sum;`,
  // Lanes of light wound around the token and falling in, faster near it, with a bright ring at the rim and dark gaps between.
  accretion: `
    float a = atan(p.y, p.x), l = log(max(r, 0.02)), body = max(osaBody, 0.08);
    float lane = 0.5 + 0.5 * cos(a * 2.0 + l * 5.5 + time * 1.5), clump = osaFbm(vec3(osaRot(l * 2.4 + time * 0.75) * (p / max(r, 0.001)) * 2.2, l * 2.5 + time * 0.5));
    float ring = exp(-abs(r - body * 1.18) * 26.0);
    return 0.12 + 1.35 * pow(lane, 1.8) * smoothstep(0.25, 0.7, clump) * (0.7 + 0.3 * s) + 0.7 * ring;`,
  // The music blows outward: bass as broad gusts, the middle as beams, treble as thin threads, each from the token to the rim.
  windSound: `
    vec2 d = osaRot(time * 0.04) * p / max(r, 0.001); float ragged = 0.3 * (osaNoise(vec3(d * 7.0, time * 0.4)) - 0.5) + 0.12 * (osaNoise(vec3(p * 9.0, time * 0.5)) - 0.5);
    vec3 heard = osaHear((r - osaBody) / max(1.0 - osaBody, 0.1) + ragged);
    float gust = smoothstep(0.25, 0.8, osaNoise(vec3(d * 2.3, time * 0.12))), beam = smoothstep(0.4, 0.85, osaNoise(vec3(d * 6.0, 5.0 + time * 0.15))), thread = pow(osaNoise(vec3(d * 17.0, 9.0 + time * 0.2)), 3.0);
    return 0.2 + 0.2 * osaFbm(vec3(d * 4.2, r * 1.5 - time * 0.3)) + (0.7 + 0.3 * s) * (0.5 * gust * heard.x + 0.8 * beam * heard.y + 1.8 * thread * heard.z);`,
  // The disk is fed by the music: notes appear at the rim and wind inward along the lanes, bass turns it faster, and the ring lights when they arrive.
  accretionSound: `
    float a = atan(p.y, p.x), l = log(max(r, 0.02)), body = max(osaBody, 0.08); vec3 heard = osaHear(1.0 - (r - body) / max(1.0 - body, 0.1)), arrived = osaHear(0.95);
    float lane = 0.5 + 0.5 * cos(a * 2.0 + l * 5.5 + osaTurn), clump = osaFbm(vec3(osaRot(l * 2.4 + osaTurn * 0.5) * (p / max(r, 0.001)) * 2.2, l * 2.5 + time * 0.3));
    float spark = pow(osaNoise(vec3(osaRot(l * 2.75 + osaTurn * 0.5) * (p / max(r, 0.001)) * 14.0, l * 7.0 + time)), 4.0), ring = exp(-abs(r - body * 1.22) * 24.0);
    return 0.12 + pow(lane, mix(3.0, 1.3, heard.x)) * smoothstep(0.25, 0.7, clump) * (0.3 + (0.7 + 0.3 * s) * (0.75 * heard.x + 0.4 * heard.y)) + 4.0 * spark * heard.z + ring * (0.2 + 0.9 * max(arrived.x, arrived.y));`,
};

const blank = () => ({ osaBody: 0, osaScroll: 0, osaTurn: 0, osaHeard: new Float32Array(HEARD * 3) });

/** How much of each is left at the rim: like the system's own starlight, they are strongest near the token and fade from there. */
const AT_RIM = { wind: 0.12, starfire: 0.12, accretion: 0.3, windSound: 0.4, accretionSound: 0.45 };

function shaders(pattern, atRim) {
  const { AdaptiveColorationShader, AdaptiveIlluminationShader } = foundry.canvas.rendering.shaders;
  const body = `${HELPERS} float pattern(vec2 p, float r) { float s = intensity * 0.2; ${pattern} }`;
  const at = `float k = pattern((vUvs - 0.5) * 2.0, dist) * mix(1.0, ${atRim.toFixed(2)}, smoothstep(osaBody, 0.9, dist)), even = 1.0 - smoothstep(osaBody, osaBody * 1.3 + 0.001, dist);`;
  class Coloration extends AdaptiveColorationShader {
    static defaultUniforms = { ...super.defaultUniforms, ...blank() };
    static _createFragmentShader() {
      return `${this.SHADER_HEADER} ${this.PERCEIVED_BRIGHTNESS} ${body}
      void main() {
        ${this.FRAGMENT_BEGIN}
        ${at}
        finalColor = color * colorationAlpha * mix(k, 0.12, even);
        ${this.COLORATION_TECHNIQUES}
        ${this.ADJUSTMENTS}
        ${this.FALLOFF}
        ${this.FRAGMENT_END}
      }`;
    }
  }
  class Illumination extends AdaptiveIlluminationShader {
    static defaultUniforms = { ...super.defaultUniforms, ...blank() };
    static _createFragmentShader() {
      return `${this.SHADER_HEADER} ${this.PERCEIVED_BRIGHTNESS} ${body}
      void main() {
        ${this.FRAGMENT_BEGIN}
        ${at}
        ${this.TRANSITION}
        finalColor = mix(computedBackgroundColor, finalColor, clamp(mix(0.02 + 0.24 * k, 0.55, even), 0.0, 0.7));
        ${this.ILLUMINATION_TECHNIQUES}
        ${this.ADJUSTMENTS}
        ${this.FALLOFF}
        ${this.FRAGMENT_END}
      }`;
    }
  }
  return { colorationShader: Coloration, illuminationShader: Illumination };
}

/** What this computer hears, for every light at once. Each band is measured against its own loudest moments, so quiet music works too, and
 * against how loud it has just been: a beat stands out, a steady wall of sound settles to a low light. */
const ear = { at: 0, now: [0, 0, 0], peaks: [0, 0, 0], usual: [0, 0, 0] };
function listen(now) {
  if (now === ear.at) return ear.now;
  const ms = Math.min(now - ear.at, 100);
  ear.at = now;
  const calm = isCalm();
  ["bass", "mid", "treble"].forEach((band, i) => {
    const level = game.audio.getMaxBandLevel(band, { ignoreVolume: true }) || 0;
    ear.peaks[i] = Math.max(level, ear.peaks[i] * Math.exp(-ms / 8000), 0.08);
    ear.usual[i] += (level - ear.usual[i]) * (1 - Math.exp(-ms / 900));
    const heard = Math.clamp((level - 0.75 * ear.usual[i]) / (ear.peaks[i] * 0.55), 0, 1) ** 1.5 * Math.min(1, level / 0.04);
    // Photosensitive mode: half as strong, and it swells and fades slowly where it would jump with a beat.
    ear.now[i] = calm ? ear.now[i] + (heard * 0.5 - ear.now[i]) * (1 - Math.exp(-ms / 1200)) : heard;
  });
  return ear.now;
}

/** The sound a light remembers, by light source. */
const memories = new WeakMap();
function remember(source) {
  const now = canvas.app.ticker.lastTime;
  let memory = memories.get(source);
  if (!memory) memories.set(source, memory = { heard: new Float32Array(HEARD * 3), next: [0, 0, 0], since: 0, at: now, turn: 0 });
  const ms = Math.min(Math.max(now - memory.at, 0), 200);
  memory.at = now;
  const heard = listen(now);
  heard.forEach((level, i) => { memory.next[i] = Math.max(memory.next[i], level); });
  memory.turn = (memory.turn + (ms / 1000) * (0.8 + 3.2 * heard[0])) % (Math.PI * 4); // both of its uses come round at two turns
  for (memory.since += ms; memory.since >= HEARD_MS; memory.since -= HEARD_MS) {
    const last = [...memory.heard.subarray(0, 3)];
    memory.heard.copyWithin(3, 0, (HEARD - 1) * 3);
    memory.heard.set(memory.next.map((level, i) => Math.max(level, last[i] * 0.72))); // a note leaves a fading tail
    memory.next = [...heard];
  }
  return { osaHeard: memory.heard, osaScroll: memory.since / HEARD_MS, osaTurn: memory.turn };
}

/** Foundry's own clock, and the size of the token that carries the light. `this` is the light source. */
function animate(dt, options) {
  this.animateTime(dt, options);
  const token = this.object instanceof foundry.canvas.placeables.Token ? this.object : null;
  const osaBody = token && this.data.radius ? Math.min(0.9, token.externalRadius / this.data.radius) : 0;
  const sound = [LIGHTS.windSound, LIGHTS.accretionSound].includes(this.animation.type) ? remember(this) : {};
  for (const { mesh } of Object.values(this.layers)) if ("osaBody" in mesh.uniforms) Object.assign(mesh.uniforms, sound, { osaBody });
}

export function addLightAnimations() {
  for (const [id, label] of [["wind", "Solar Wind"], ["starfire", "Starfire"], ["accretion", "Accretion"], ["windSound", "Solar Wind, sound-reactive"], ["accretionSound", "Accretion, sound-reactive"]]) {
    CONFIG.Canvas.lightAnimations[LIGHTS[id]] ??= { label: `${label} (Stellar)`, animation: animate, ...shaders(PATTERNS[id], AT_RIM[id]) };
  }
}
