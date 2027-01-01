import { LABELS, MODULE_ID, OPPOSITE } from "../constants.js";
import { NONE } from "../effect-choices.js";
import { AURA_REACH, EFFECTS, VARIANTS, WEAPONS, plate } from "../drawn/engine.js";
import { paletteInForm } from "../drawn/palette.js";
import { isCalm } from "../drawn/stage.js";
import { STRIKE, isDrawn, styleOf, weaponStyle } from "../drawn/values.js";
import { findTokenArt, keepBase } from "../features/attunement.js";
import { getState } from "../state.js";

/**
 * The preview panel: the drawn effects on a stage of their own, with the colors and styles as the settings
 * form shows them, saved or not. Only the user who opened it sees it, and nothing on the map changes.
 *
 * It has its own small PIXI canvas, so it also works with no scene open. The effects are the same code as on
 * the map (scripts/drawn/engine.js). JB2A clips cannot be shown here: Sequencer plays those on the map only.
 */

const { ApplicationV2 } = foundry.applications.api;

const WIDTH = 460;
const HEIGHT = 340;
/** A square, in the stage's own units. */
const G = 120;
const RADIUS = 0.48 * G;
const CYCLE_MS = 5000;
const FADE_MS = 300;
/** Between two attacks, and around a change of attunement. */
const PAUSE_MS = 550;
/** Between the damage types of a Solar Weapon, and around its change of attunement. */
const LONG_PAUSE_MS = 1000;
const DAMAGE_TYPES = ["slashing", "bludgeoning", "piercing"];
/** The border scale an aura is designed at (scripts/drawn/auras.js). */
const DESIGN_SCALE = 2.05;

/** Dae, the iconic Solarian, whose token comes with the Starfinder system. */
const ICONIC = "systems/sf2e/icons/iconics/tokens/dae.webp";
/** The settings a player has a field of their own for, of those read here. */
const PLAYER_KEYS = /^(border|attack)\./;
const VIDEO = /\.(webm|mp4|m4v|ogv)$/i;

/** Where the stage looks from: zoom, and the middle of the view in squares. */
const VIEWS = { idle: { zoom: 1, x: 0 }, attack: { zoom: 0.74, x: 1.5 }, feat: { zoom: 0.52, x: 0 } };
const TARGETS = { attack: [{ x: 3, y: 0 }], feat: [{ x: 2.1, y: -0.9 }, { x: -1.9, y: 1.1 }] };

/** What each button plays. A feat has one attunement, an attack has both. */
const SHOWS = {
  weapon: { label: "Solar Weapon", icon: "fa-solid fa-hand-fist", setting: "attack.solar-weapon" },
  flare: { label: "Solar Flare", icon: "fa-solid fa-meteor", setting: "attack.solar-flare" },
  supernova: { label: "Supernova", icon: "fa-solid fa-explosion", state: "photon" },
  blackHole: { label: "Black Hole", icon: "fa-solid fa-hurricane", state: "graviton" },
};

/** The player's own Solarian, else their character. Null for the GM, who sees Dae. */
function ownActor() {
  if (game.user.isGM) return null;
  const owned = game.actors.filter((actor) => actor.isOwner);
  const mine = [game.user.character, ...owned].filter(Boolean);
  return mine.find((actor) => getState(actor)) ?? game.user.character ?? null;
}

/** The token art to show for each attunement. */
async function artOf(actor) {
  if (!actor) return { photon: ICONIC, graviton: ICONIC };
  const base = (await findTokenArt(actor, "unattuned")) ?? actor.prototypeToken.texture.src ?? ICONIC;
  const swaps = game.settings.get(MODULE_ID, "tokenArt") && !keepBase(actor).token;
  const pick = async (state) => (swaps && getState(actor) ? await findTokenArt(actor, state) : null) ?? base;
  return { photon: await pick("photon"), graviton: await pick("graviton") };
}

/** Art that cannot be loaded gives way to Dae. */
async function textureOf(src) {
  if (!VIDEO.test(src)) {
    for (const path of [src, ICONIC, "icons/svg/mystery-man.svg"]) {
      const texture = await foundry.canvas.loadTexture(path).catch(() => null);
      if (texture) return texture;
    }
    return PIXI.Texture.WHITE;
  }
  const video = document.createElement("video");
  Object.assign(video, { src: foundry.utils.getRoute(src), muted: true, loop: true, autoplay: true, playsInline: true, crossOrigin: "anonymous" });
  await video.play().catch(() => {});
  return PIXI.Texture.from(video);
}

class EffectPreview extends ApplicationV2 {
  static DEFAULT_OPTIONS = {
    id: `${MODULE_ID}-effect-preview`,
    classes: ["osa-preview"],
    window: { title: "Effect preview", icon: "fa-solid fa-eye", resizable: false },
    position: { width: WIDTH + 34 },
    actions: { cycle: EffectPreview.#onCycle, swap: EffectPreview.#onSwap, show: EffectPreview.#onShow },
  };

  /** Reads a setting as the form shows it: a player's own choice, else the GM's. */
  #read = () => "";
  #palette = () => null;
  #app = null;
  #world = null;
  #ground = null; // under the token: its aura
  #solarian = null;
  #over = null; // over every token: attacks and abilities
  #textures = null;
  #videos = [];
  #state = "photon";
  #aura = null;
  #fading = new Set();
  #view = { ...VIEWS.idle };
  #aim = VIEWS.idle;
  #targets = [];
  #cycling = true;
  #since = 0;
  #serial = 0; // goes up when another show starts: the one before it stops there
  #busy = false;
  #ready = null;

  /** Follows this form from now on. `prefix`: of a player's own fields. */
  follow(form, prefix) {
    this.#read = (key) => {
      const own = prefix && PLAYER_KEYS.test(key) ? form.value(`${prefix}${key}`) : "";
      if (String(own ?? "").trim().toLowerCase() === NONE) return "";
      return own === "" || own === null || own === undefined ? form.value(key) : own;
    };
    this.#palette = () => paletteInForm(form, prefix);
  }

  async _renderHTML() {
    const box = document.createElement("div");
    const tool = (action, icon, label, extra = "") => `<button type="button" data-action="${action}" ${extra}><i class="${icon}" inert></i> ${label}</button>`;
    box.innerHTML = `
      <div class="osa-preview-stage"></div>
      <p class="osa-preview-note" role="status"></p>
      <div class="osa-preview-tools">
        ${tool("cycle", "fa-solid fa-pause", "Stop swapping", 'aria-pressed="false"')}
        ${tool("swap", "fa-solid fa-rotate", "Swap now")}
        ${Object.entries(SHOWS).map(([id, { icon, label }]) => tool("show", icon, label, `data-show="${id}"`)).join("")}
      </div>`;
    return box;
  }

  _replaceHTML(result, content) {
    if (!this.#app) content.replaceChildren(...result.children);
  }

  async _onRender(context, options) {
    await super._onRender(context, options);
    this.#ready ??= this.#build();
  }

  async #build() {
    this.#app = new PIXI.Application({ width: WIDTH, height: HEIGHT, antialias: true, backgroundColor: 0x25252c, autoDensity: true, resolution: Math.min(2, window.devicePixelRatio || 1), sharedTicker: false });
    const { stage, ticker, view } = this.#app;
    view.ariaLabel = "Preview of the Solarian effects";
    this.element.querySelector(".osa-preview-stage").append(view);
    this.#world = stage.addChild(new PIXI.Container());
    const floor = this.#world.addChild(new PIXI.Graphics());
    floor.beginFill(0x4b4b55).drawRect(-8 * G, -6 * G, 16 * G, 12 * G).endFill().lineStyle({ width: 2, color: 0x35353d });
    for (let i = -8; i <= 8; i++) floor.moveTo((i + 0.5) * G, -6 * G).lineTo((i + 0.5) * G, 6 * G).moveTo(-8 * G, (i + 0.5) * G).lineTo(8 * G, (i + 0.5) * G);
    this.#ground = this.#world.addChild(new PIXI.Container());
    this.#targets = [0, 1].map(() => this.#dummy());
    this.#solarian = this.#world.addChild(new PIXI.Sprite(PIXI.Texture.EMPTY));
    this.#solarian.anchor.set(0.5);
    this.#over = this.#world.addChild(new PIXI.Container());
    ticker.add(this.#frame, this);
    const actor = ownActor();
    this.#title(actor?.prototypeToken.name ?? "Dae");
    const art = await artOf(actor);
    const photon = await textureOf(art.photon);
    const graviton = art.graviton === art.photon ? photon : await textureOf(art.graviton);
    if (!this.#app) return;
    this.#textures = { photon, graviton };
    this.#videos = [photon, graviton].map((texture) => texture?.baseTexture.resource?.source).filter((source) => source instanceof HTMLVideoElement);
    this.#dress();
  }

  #title(name) {
    this.window.title.textContent = `Effect preview: ${name}`;
  }

  /** Something to hit. */
  #dummy() {
    const dummy = this.#world.addChild(new PIXI.Graphics());
    dummy.beginFill(0x8d8d99).drawCircle(0, 0, RADIUS).endFill().beginFill(0x62626d).drawCircle(0, 0, RADIUS * 0.7).endFill().beginFill(0xb4b4bf).drawCircle(0, 0, RADIUS * 0.36).endFill();
    dummy.alpha = 0;
    return dummy;
  }

  /** The art of the attunement it is in. */
  #dress() {
    const texture = this.#textures?.[this.#state];
    if (!texture) return;
    this.#solarian.texture = texture;
    this.#solarian.scale.set(G / Math.max(texture.width, texture.height));
  }

  // --- every frame -----------------------------------------------------------------------------------------

  #frame() {
    const ms = this.#app.ticker.elapsedMS;
    const ease = 1 - Math.exp(-ms / 130);
    this.#view.zoom += (this.#aim.zoom - this.#view.zoom) * ease;
    this.#view.x += (this.#aim.x - this.#view.x) * ease;
    this.#world.scale.set(this.#view.zoom);
    this.#world.position.set(WIDTH / 2 - this.#view.x * G * this.#view.zoom, HEIGHT / 2);
    const spots = this.#aim === VIEWS.attack ? TARGETS.attack : this.#aim === VIEWS.feat ? TARGETS.feat : [];
    this.#targets.forEach((dummy, i) => {
      dummy.alpha = Math.clamp(dummy.alpha + ((spots[i] ? 1 : -1) * ms) / FADE_MS, 0, 1);
    });
    this.#drawAura(ms);
    if (this.#busy || !this.#cycling || !this.#textures) return;
    this.#since += ms;
    if (this.#since >= CYCLE_MS) this.#swap();
  }

  /** The aura as the form has it now, so a change in the settings shows at once. */
  #drawAura(ms) {
    const value = String(this.#read("border." + this.#state) ?? "").trim();
    const style = this.#read("borders") && isDrawn(value) ? styleOf(this.#state, value) : null;
    const key = style && `${this.#state}.${style}`;
    if (this.#aura && this.#aura.key !== key) {
      this.#fading.add(this.#aura);
      this.#aura = null;
    }
    const palette = this.#palette();
    if (key && !this.#aura) {
      const mesh = this.#ground.addChild(plate(PIXI, style, palette[this.#state], { uCalm: isCalm() ? 1 : 0, uHole: 0 }));
      this.#aura = { key, mesh, state: this.#state, strength: 0 };
    }
    const still = this.#read("screen.auras") === "still";
    for (const aura of [this.#aura, ...this.#fading]) {
      if (!aura) continue;
      const out = aura !== this.#aura;
      aura.strength = Math.clamp(aura.strength + ((out ? -1 : 1) * ms) / FADE_MS, 0, 1);
      if (out && !aura.strength) {
        this.#fading.delete(aura);
        aura.mesh.destroy();
        continue;
      }
      const { uniforms } = aura.mesh.shader;
      aura.mesh.paint(palette[aura.state]);
      uniforms.uPower = aura.strength;
      if (!still) uniforms.uTime += (Math.min(ms, 100) / 1000) * (isCalm() ? 0.5 : 1);
      const scale = Number(this.#read(`border.${aura.state}.scale`)) || DESIGN_SCALE;
      aura.mesh.scale.set((RADIUS * AURA_REACH * scale) / DESIGN_SCALE);
    }
    this.#note();
  }

  /** What is on show, and why something is not. */
  #said = "";
  #doing = "";
  #note() {
    const value = String(this.#read(`border.${this.#state}`) ?? "").trim();
    const aura = !this.#read("borders") ? "borders are off" : !value ? "no border" : isDrawn(value) ? null : "the border is a JB2A clip, which plays on the map only";
    const text = this.#doing || `${LABELS[this.#state]}${aura ? `: ${aura}` : ""}`;
    if (text === this.#said) return;
    this.#said = text;
    this.element.querySelector(".osa-preview-note").textContent = text;
  }

  // --- what it plays ---------------------------------------------------------------------------------------

  /** Calls step(0 to 1) every frame, for the engine. Ends early when the panel closes. */
  #run = (ms, step) => new Promise((resolve) => {
    const app = this.#app;
    if (!app) return resolve();
    let spent = 0;
    const frame = () => {
      const open = this.#app === app;
      spent += open ? app.ticker.elapsedMS : ms;
      const t = Math.min(spent / ms, 1);
      if (open) step(t);
      if (t < 1) return;
      app.ticker?.remove(frame);
      this.#running.delete(frame);
      resolve();
    };
    this.#running.add(frame);
    app.ticker.add(frame);
  });
  #running = new Set();

  #play(name, what) {
    const calm = isCalm();
    const shake = ({ sprite }, ms) => {
      if (!sprite) return;
      const { x } = sprite;
      this.#run(ms, (t) => { if (!sprite.destroyed) sprite.x = t < 1 ? x + Math.sin((t * ms) / 10.7) * 0.05 * G * (1 - t) : x; });
    };
    const from = { x: 0, y: 0, r: RADIUS };
    return EFFECTS[name]({ PIXI, layer: this.#over, g: G, run: this.#run, calm, shake: calm ? undefined : shake }, this.#palette()[this.#state], { photon: this.#state === "photon", from, ...what });
  }

  /** To the other attunement, with the flare or collapse where that is on. */
  #swap(state = OPPOSITE[this.#state], effect = this.#read("drawn.change")) {
    this.#since = 0;
    if (state === this.#state) return;
    this.#state = state;
    this.#dress();
    if (effect) this.#play("change").catch(() => {});
  }

  /**
   * The attacks to play in the attunement it is in, as groups with a pause between them. Solar Weapon on Auto: every
   * damage type, three times each for its variants. With one look picked: that one's three. Solar Flare: twice.
   */
  #rounds(id) {
    if (id !== "weapon") return [[{}, {}]];
    const value = String(this.#read(`${SHOWS[id].setting}.${this.#state}`) ?? "").trim();
    const styles = value === STRIKE ? DAMAGE_TYPES.map((type) => weaponStyle(value, type)) : [weaponStyle(value)];
    return styles.map((style) => Array.from({ length: VARIANTS }, (_, variant) => ({ style, variant })));
  }

  /** Why an attack has nothing to show in this attunement, or null. */
  #missing(id) {
    const { label, setting } = SHOWS[id];
    if (!this.#read("attacks")) return "attack animations are off";
    const value = String(this.#read(`${setting}.${this.#state}`) ?? "").trim();
    return !value ? `${label} has no animation` : !isDrawn(value) ? `${label} is a JB2A clip, which plays on the map only` : null;
  }

  /** Plays one attack of the attunement it is in. */
  #strike(id, look) {
    this.#doing = `${LABELS[this.#state]}: ${WEAPONS[look.style] ?? SHOWS[id].label}`;
    const [{ x, y }] = TARGETS.attack;
    return this.#play(id, { to: { x: x * G, y: y * G, r: RADIUS, sprite: this.#targets[0] }, ...look });
  }

  #feat(id) {
    this.#doing = `${LABELS[this.#state]}: ${SHOWS[id].label}`;
    const targets = TARGETS.feat.map(({ x, y }, i) => ({ x: x * G, y: y * G, r: RADIUS, sprite: this.#targets[i] }));
    return this.#play("feat", { targets, reach: 2.8 * G });
  }

  /**
   * An attack: its rounds in one attunement, then in the other. An ability: twice in the attunement it needs.
   * Then back to the slow swap. Another show takes over from the one that is running.
   */
  async show(id, state = null) {
    await this.#ready;
    if (!this.#app) return;
    const serial = ++this.#serial;
    const over = () => serial !== this.#serial || !this.#app;
    const wait = (ms) => this.#run(ms, () => {});
    this.#busy = true;
    const attack = !SHOWS[id].state;
    this.#aim = attack ? VIEWS.attack : VIEWS.feat;
    const spots = attack ? TARGETS.attack : TARGETS.feat;
    spots.forEach(({ x, y }, i) => this.#targets[i].position.set(x * G, y * G));
    const first = SHOWS[id].state ?? state ?? this.#state;
    const pause = id === "weapon" ? LONG_PAUSE_MS : PAUSE_MS;
    try {
      for (const now of attack ? [first, OPPOSITE[first]] : [first]) {
        if (now !== this.#state) {
          this.#swap(now);
          this.#doing = LABELS[now];
        }
        await wait(pause);
        if (over()) return;
        const missing = attack && this.#missing(id);
        if (missing) {
          this.#doing = `${LABELS[now]}: ${missing}`;
          await wait(1600);
          continue;
        }
        for (const round of attack ? this.#rounds(id) : [[{}, {}]]) {
          for (const look of round) {
            await (attack ? this.#strike(id, look) : this.#feat(id));
            if (over()) return;
            await wait(id === "weapon" ? 200 : PAUSE_MS);
            if (over()) return;
          }
          await wait(id === "weapon" ? LONG_PAUSE_MS - 200 : 0);
          if (over()) return;
        }
      }
    } catch (err) {
      console.warn(`${MODULE_ID} | Preview of "${id}"`, err);
    } finally {
      if (!over()) {
        this.#busy = false;
        this.#doing = "";
        this.#since = 0;
        this.#aim = VIEWS.idle;
      }
    }
  }

  /** Shows what was just picked: an attack plays, a border or a color switches to its attunement. */
  async focus({ state, effect } = {}) {
    await this.#ready;
    if (!this.#app) return;
    if (effect) return this.show(effect, state);
    if (this.#busy) return;
    this.#since = 0;
    if (state) this.#swap(state, false);
  }

  static #onShow(_event, target) {
    this.show(target.dataset.show);
  }

  /** Ends what is playing and swaps. The effect plays when it is on in the settings. */
  static #onSwap() {
    this.#serial++;
    this.#busy = false;
    this.#doing = "";
    this.#aim = VIEWS.idle;
    this.#swap();
  }

  static #onCycle(_event, target) {
    this.#cycling = !this.#cycling;
    this.#since = 0;
    target.ariaPressed = String(!this.#cycling);
    target.innerHTML = this.#cycling ? '<i class="fa-solid fa-pause" inert></i> Stop swapping' : '<i class="fa-solid fa-play" inert></i> Keep swapping';
  }

  _onClose(options) {
    super._onClose?.(options);
    const app = this.#app;
    this.#app = null;
    this.#serial++;
    for (const frame of [...this.#running]) frame(); // lets every effect end and clean up
    for (const video of this.#videos) video.pause();
    app?.destroy(true, { children: true }); // the textures stay: the map may use them
    if (preview === this) preview = null;
    if (!options?.osaPanelClosed) dismissed = true;
  }
}

/** The open preview, one at a time. */
let preview = null;
/** The user closed it: a change in the settings does not bring it back until the settings are opened again. */
let dismissed = false;

/** Beside the settings panel. That one moves aside when both only fit then; where they never do, the preview goes in the corner. */
function place() {
  const width = WIDTH + 34;
  const element = document.querySelector(".osa-palettes, .osa-effect")?.closest(".application");
  const panel = element?.getBoundingClientRect();
  if (!panel) return {};
  const free = window.innerWidth - width - 8;
  const top = Math.max(0, Math.min(panel.top, window.innerHeight - 520));
  if (panel.right + 8 <= free) return { left: panel.right + 8, top };
  if (panel.left - 8 - width >= 0) return { left: panel.left - 8 - width, top };
  if (panel.width + 8 <= free) {
    foundry.applications.instances.get(element.id)?.setPosition({ left: free - 8 - panel.width });
    return { left: free, top };
  }
  return { left: Math.max(0, free), top: Math.max(0, window.innerHeight - 520) };
}

/** Opens the preview, or brings it to the front. `focus`: { state, effect } to show first. */
export async function openPreview(form, prefix = "", focus = {}) {
  dismissed = false;
  const isNew = !preview;
  preview ??= new EffectPreview({ position: place() });
  preview.follow(form, prefix);
  if (isNew) await preview.render({ force: true });
  else preview.bringToFront();
  return preview?.focus(focus);
}

/** Something the preview shows was changed in the form. */
export function updatePreview(form, prefix = "", focus = {}) {
  if (!dismissed) openPreview(form, prefix, focus).catch((err) => console.warn(`${MODULE_ID} | Preview`, err));
}

/** With the settings panel. */
export function closePreview() {
  preview?.close({ osaPanelClosed: true });
  dismissed = false;
}
