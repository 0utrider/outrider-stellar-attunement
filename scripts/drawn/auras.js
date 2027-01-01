import { MODULE_ID } from "../constants.js";
import { effectValue, playerFor } from "../effect-choices.js";
import { clipExists, clipsPending } from "../sequencer.js";
import { auraMode, seesHere } from "../screen.js";
import { getState } from "../state.js";
import { AURA_REACH, plate } from "./engine.js";
import { paletteFor } from "./palette.js";
import { isCalm, isSeen, playDrawn, spotOf } from "./stage.js";
import { isDrawn, styleOf } from "./values.js";

/**
 * The aura around an attuned Solarian. Each client works out what every token on the scene should show,
 * from data it already has (the actor's attunement, the settings, the players' choices), and draws it.
 *
 * An aura is painted into a small texture, and the map shows that texture. Foundry draws the whole
 * canvas every frame, so slowing the aura's clock would save nothing by itself: painting it only 30
 * times a second does. "Smooth auras" paints it on every frame Foundry draws.
 */

/** The border scale that gives an aura its designed size: the default of the scale settings. */
const DESIGN_SCALE = 2.05;
const FRAME_MS = 1000 / 30;
const FADE_MS = 300;

const drawn = new Map(); // token id -> { token, style, state, mesh, texture, sprite, ... }
const states = new Map(); // token id -> the attunement last seen, to notice a change
const previews = new Map(); // token id -> what the settings panel wants shown for a moment

const setting = (key) => game.settings.get(MODULE_ID, key);
const usable = (value) => isDrawn(value) || clipsPending() || clipExists(value);

/** What this token should show: { state, style, palette, size }, or null. */
function wanted(token) {
  const preview = previews.get(token.id);
  if (preview) return preview;
  if (auraMode() === "off") return null;
  const state = getState(token.actor);
  if (!setting("borders") || !state || state === "unattuned") return null;
  const user = playerFor(token.actor);
  const value = String(effectValue(`border.${state}`, user, usable) ?? "").trim();
  if (!value) return null;
  // A clip that Sequencer can play is Sequencer's (features/borders.js). One it cannot play gives way to ours.
  if (!isDrawn(value) && (clipsPending() || clipExists(value))) return null;
  return { state, style: styleOf(state, value), palette: paletteFor(user), size: effectValue(`border.${state}.scale`, user) / DESIGN_SCALE };
}

let layer = null;
/** Over the lighting, like the turn marker, and under every token: each cuts its own shape out of what was drawn before it. */
function layerOf() {
  if (!layer || layer.destroyed || layer.parent !== canvas.tokens) {
    layer = new PIXI.Container();
    layer.eventMode = "none";
    layer.zIndex = -Infinity;
    canvas.tokens.addChildAt(layer, 0);
  }
  return layer;
}

function create(token, { state, style, palette }) {
  const mesh = plate(PIXI, style, palette[state], { uCalm: isCalm() ? 1 : 0 });
  const texture = PIXI.RenderTexture.create({ width: 256, height: 256 });
  const sprite = new PIXI.Sprite(texture);
  sprite.anchor.set(0.5);
  sprite.eventMode = "none";
  sprite.alpha = 0;
  return { token, state, style, mesh, texture, sprite, strength: 0, wait: 0, painted: false, leaving: false };
}

function destroy(aura) {
  if (!aura.sprite.destroyed) aura.sprite.destroy();
  if (!aura.mesh.destroyed) aura.mesh.destroy();
  aura.texture.destroy(true);
}

const leaving = new Set(); // auras fading out
function leave(id) {
  const aura = drawn.get(id);
  if (!aura) return;
  drawn.delete(id);
  leaving.add(aura);
}

/** Brings every token on the scene in line. Cheap when nothing changed. */
function update() {
  if (!canvas.ready) return;
  const here = new Set();
  for (const token of canvas.tokens.placeables) {
    here.add(token.id);
    const state = getState(token.actor);
    const before = states.get(token.id);
    states.set(token.id, state);
    const want = wanted(token);
    let aura = drawn.get(token.id);
    if (aura && (!want || aura.token !== token || aura.style !== want.style || aura.sprite.destroyed)) {
      leave(token.id);
      aura = null;
    }
    if (want) {
      if (!aura) drawn.set(token.id, aura = create(token, want));
      aura.state = want.state;
      aura.size = want.size;
      aura.mesh.paint(want.palette[want.state]);
      // Art with see-through parts would show the hole that is left out under a token.
      aura.mesh.shader.uniforms.uHole = token.document.ring?.enabled ? 0.93 : 0;
      aura.painted = false;
    }
    if (before && state && before !== state && state !== "unattuned" && isSeen(token) && setting("drawn.change") && seesHere("abilities")) {
      playDrawn("change", paletteFor(playerFor(token.actor)), state, { from: spotOf(token) });
    }
  }
  for (const id of [...drawn.keys()]) if (!here.has(id)) leave(id);
  for (const id of [...states.keys()]) if (!here.has(id)) states.delete(id);
}

/** Checks the scene shortly, once, however many hooks ask in the meantime. */
let timer = null;
export function refreshAuras() {
  timer ??= setTimeout(() => {
    timer = null;
    update();
  }, 30);
}

/** Is any of this circle on screen? */
function onScreen(x, y, radius) {
  const point = canvas.stage.worldTransform.apply({ x, y });
  const far = radius * canvas.stage.scale.x;
  const { width, height } = canvas.app.renderer.screen;
  return point.x > -far && point.y > -far && point.x < width + far && point.y < height + far;
}

/** Size, place and layer. Returns the radius the aura reaches. */
function place(aura) {
  const { token, sprite } = aura;
  const marker = token.turnMarker?.mesh && !token.turnMarker.destroyed ? setting("borderTurnMarker") : "none";
  const grow = marker === "expand" ? Math.max(1, token.turnMarker.mesh.width / Math.max(token.w, token.h)) : 1;
  const reach = spotOf(token).r * AURA_REACH * aura.size * grow;
  const above = marker === "above";
  // The turn marker is the token's first child. Right after it, the aura covers the marker and still goes under the token's art.
  if (above && sprite.parent !== token) token.addChildAt(sprite, Math.min(1, token.children.length));
  else if (!above && sprite.parent !== layerOf()) layerOf().addChild(sprite);
  if (above) sprite.position.set(token.w / 2, token.h / 2);
  else sprite.position.set(token.center.x, token.center.y);
  sprite.width = sprite.height = reach * 2;
  return reach;
}

/** Draws the aura into its texture, about as large as it is on screen. */
function paint(aura, reach) {
  const { mesh, texture, sprite } = aura;
  const side = Math.clamp(Math.ceil((reach * 2 * canvas.stage.scale.x * canvas.app.renderer.resolution) / 128) * 128, 128, 1024);
  // Grows at once, shrinks only when it is far too large, so that zooming back and forth does not resize it every time.
  if (side > texture.width || side <= texture.width / 2) {
    texture.resize(side, side);
    sprite.width = sprite.height = reach * 2; // its scale was worked out from the old size: without this it jumps for a frame
  }
  mesh.position.set(texture.width / 2, texture.height / 2);
  mesh.scale.set(texture.width / 2);
  canvas.app.renderer.render(mesh, { renderTexture: texture, clear: true });
  aura.painted = true;
}

function frame() {
  if (!canvas.ready || (!drawn.size && !leaving.size)) return;
  const ms = canvas.app.ticker.elapsedMS;
  const animated = auraMode() !== "still"; // hidden: what is left is a preview, or fading out
  const pace = setting("drawn.smooth") ? 0 : FRAME_MS - 2; // a little under, so that 60 a second halves to 30 and not to 20
  for (const aura of [...drawn.values(), ...leaving]) {
    const out = leaving.has(aura);
    if (aura.token.destroyed || (out && aura.sprite.destroyed)) {
      leaving.delete(aura);
      if (drawn.get(aura.token.id) === aura) drawn.delete(aura.token.id);
      destroy(aura);
      continue;
    }
    if (aura.sprite.destroyed) { // the token was drawn again, and its children with it
      refreshAuras();
      continue;
    }
    aura.strength = Math.clamp(aura.strength + ((out ? -1 : 1) * ms) / FADE_MS, 0, 1);
    if (out && !aura.strength) {
      leaving.delete(aura);
      destroy(aura);
      continue;
    }
    const reach = place(aura);
    aura.sprite.alpha = aura.strength * (aura.token.document.hidden ? 0.5 : 1);
    aura.sprite.visible = isSeen(aura.token) && onScreen(aura.token.center.x, aura.token.center.y, reach);
    if (!aura.sprite.visible) continue;
    aura.wait += ms;
    if (aura.painted && (!animated || aura.wait < pace)) continue;
    // A slow frame, while a scene loads for one, must not make it jump.
    if (animated) aura.mesh.shader.uniforms.uTime += (Math.min(aura.wait, 100) / 1000) * (isCalm() ? 0.5 : 1);
    aura.wait = 0;
    paint(aura, reach);
  }
}

/** Shows an aura on a token for a few seconds, for this user only: "Play on a token" in the settings panel. */
export function previewAura(token, { state, value, palette, scale = DESIGN_SCALE }) {
  const preview = { state, style: styleOf(state, value), palette, size: scale / DESIGN_SCALE };
  previews.set(token.id, preview);
  update();
  setTimeout(() => {
    if (previews.get(token.id) !== preview) return;
    previews.delete(token.id);
    refreshAuras();
  }, 4000);
}

function clear() {
  clearTimeout(timer);
  timer = null;
  for (const aura of [...drawn.values(), ...leaving]) destroy(aura);
  drawn.clear();
  leaving.clear();
  states.clear();
  previews.clear();
}

let ticker = null;
/** Registers everything that can change an aura. `hooks`: the feature's own (scripts/feature-hooks.js). */
export function watchAuras(hooks) {
  const start = () => {
    ticker?.remove(frame);
    ticker = canvas.app.ticker;
    ticker.add(frame);
    refreshAuras();
  };
  hooks.on("canvasReady", start);
  hooks.on("canvasTearDown", clear);
  for (const name of ["drawToken", "destroyToken", "updateToken", "createItem", "updateItem", "deleteItem", "updateActor", "sequencerEffectManagerReady"]) hooks.on(name, refreshAuras);
  // Sequencer's database opens half a second after this hook (scripts/sequencer.js).
  hooks.once("sequencerReady", () => setTimeout(refreshAuras, 600));
  if (canvas?.ready) start();
}
