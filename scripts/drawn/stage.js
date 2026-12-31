import { MODULE_ID } from "../constants.js";
import { EFFECTS } from "./engine.js";

/**
 * Plays the short effects (attacks, abilities, an attunement change) on the viewed scene. Every client
 * draws for itself, so there is nothing to send and nothing to store.
 */

/** "animated" | "still" | "off": this browser's own setting. */
export const drawnMode = () => game.settings.get(MODULE_ID, "drawn.mode");
export const isCalm = () => game.settings.get("core", "photosensitiveMode") === true;

/**
 * Does this user see the token itself? A token that is only heard or felt is "visible" to Foundry too, as an
 * outline, and the system blacks out its art. An aura or an attack would give away its attunement.
 */
export function isSeen(token) {
  const Outline = foundry.canvas?.rendering?.filters?.OutlineOverlayFilter;
  return token.visible && !(Outline && token.detectionFilter instanceof Outline);
}

/** The middle and radius of a token, as the engine wants them. */
export const spotOf = (token) => ({ x: token.center.x, y: token.center.y, r: 0.48 * Math.max(token.w, token.h), token });

let layer = null;
/** Above every token, and gone with the scene. */
function layerOf() {
  if (!layer || layer.destroyed || layer.parent !== canvas.tokens) {
    layer = new PIXI.Container();
    layer.eventMode = "none";
    layer.zIndex = Infinity;
    canvas.tokens.addChild(layer);
  }
  return layer;
}

/** Calls step(0 to 1) every frame. Ends early when the scene goes away. */
const run = (ms, step) => new Promise((resolve) => {
  const { scene } = canvas;
  const { ticker } = canvas.app;
  const start = performance.now();
  const frame = () => {
    const t = Math.min((performance.now() - start) / ms, 1);
    if (canvas.scene === scene && canvas.ready) step(t);
    if (t < 1 && canvas.scene === scene) return;
    ticker.remove(frame);
    resolve();
  };
  ticker.add(frame);
});

/** A token trembles: its picture, not its place. */
function shake({ token }, ms) {
  const mesh = token?.mesh;
  if (!mesh || mesh.destroyed) return;
  const { x } = mesh;
  const far = 0.05 * canvas.dimensions.size;
  run(ms, (t) => {
    if (!mesh.destroyed) mesh.x = x + Math.sin((t * ms) / 10.7) * far * (1 - t);
  }).then(() => {
    if (!token.destroyed) token.renderFlags.set({ refreshPosition: true });
  });
}

/**
 * Plays one effect here, on this client.
 * @param {"weapon"|"flare"|"change"|"feat"} name
 * @param {object} palette   Both attunements' colors (palette.js).
 * @param {string} state     "photon" or "graviton".
 * @param {object} what      from, to, targets: spotOf(token) or a point { x, y, r }. miss, crit, reach.
 */
export async function playDrawn(name, palette, state, what) {
  if (!canvas.ready || drawnMode() === "off") return;
  const { scene } = canvas;
  const calm = isCalm();
  const ctx = { PIXI, layer: layerOf(), g: canvas.dimensions.size, run, calm, shake: calm ? undefined : shake };
  try {
    await EFFECTS[name](ctx, palette[state], { photon: state === "photon", ...what });
  } catch (err) {
    // The scene changed under it: its layer is gone and so is the effect.
    if (canvas.scene === scene && canvas.ready) console.warn(`${MODULE_ID} | Drawn effect "${name}"`, err);
  }
}
