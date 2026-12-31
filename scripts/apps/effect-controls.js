import { NONE } from "../effect-choices.js";
import { previewAura } from "../drawn/auras.js";
import { PALETTES } from "../drawn/engine.js";
import { drawnMode, playDrawn, spotOf } from "../drawn/stage.js";
import { isDrawn, weaponStyle } from "../drawn/values.js";
import { animationModulesActive } from "../sequencer.js";
import { AnimationPicker, pickerAvailable, playPreview, previewToken } from "./animation-picker.js";
import { openPreview, updatePreview } from "./effect-preview.js";

/**
 * The controls the Outpost Panel has no field type for, drawn into the space it gives a
 * `custom` field: an effect (one the module draws, or a Sequencer path with its browse button), the
 * color presets, a color that can be left blank, and a number that can be left blank.
 *
 * The same controls serve the GM's settings and a player's own choices. A player's one also
 * says what a blank field uses (`inherit`), and has a button that fills in "none".
 *
 * Every control stores through the panel's `set`: text as text, a number as a number, and a
 * blank as "". The panel compares values strictly, so the types matter.
 */

const { HTMLColorPickerElement } = foundry.applications.elements;

/** The open animation picker. One at a time, and it closes with the panel. */
let picker = null;
export function closePicker() {
  picker?.close();
  picker = null;
}

const isNone = (value) => String(value ?? "").trim().toLowerCase() === NONE;
/** The path a field stands for: its own, else what a blank field uses. "none" has no path. */
const pathOf = (value, inherit) => (isNone(value) ? "" : String(value ?? "").trim()) || String(inherit ?? "").trim();
/** What a player's blank field shows. "blank", not "none": none is what a player picks. */
const placeholder = (inherit) => (inherit === "" || inherit === null || inherit === undefined ? "GM: blank" : `GM: ${inherit}`);

function button(icon, tooltip, disabled, onClick) {
  const el = document.createElement("button");
  el.type = "button";
  el.className = "osa-icon";
  el.dataset.tooltip = tooltip;
  el.ariaLabel = tooltip;
  el.disabled = disabled;
  const i = document.createElement("i");
  i.className = icon;
  i.inert = true;
  el.append(i);
  el.addEventListener("click", onClick);
  return el;
}

function row(box, ...parts) {
  const el = document.createElement("div");
  el.className = "osa-control";
  el.append(...parts);
  box.append(el);
}

/** Fills in the word a player stores to have nothing here, where blank would mean the GM's. */
const noneButton = (what, disabled, fill) => button("fa-solid fa-ban", `None: ${what}, whatever the GM set`, disabled, () => fill(NONE));

/** Plays a drawn effect for this user only, from the same token as a clip's preview. */
function playDrawnPreview({ state, effect }, value, { scale, palette }) {
  if (!canvas.ready) return;
  if (drawnMode() === "off") return void ui.notifications.info("Drawn effects are turned off on your screen.");
  const token = previewToken();
  if (!token) return void ui.notifications.info("Select a token to play it on.");
  if (!effect) return previewAura(token, { state, value, palette, scale });
  const from = spotOf(token);
  const target = [...game.user.targets].find((other) => other !== token);
  const to = target ? spotOf(target) : { x: from.x + 6 * canvas.grid.size, y: from.y, r: from.r };
  const damageType = token.actor?.system.actions?.find?.((strike) => strike.slug === "solar-weapon")?.item?.system.damage.damageType;
  return playDrawn(effect, palette, state, { from, to, style: weaponStyle(value, damageType) });
}

/** The list's entry for "a clip", which shows the path field. Never stored. */
const CLIP = "clip";

/**
 * A border or an attack animation: a list with what the module draws, nothing, and a JB2A clip. For
 * a clip the Sequencer database path is beside it.
 * @param {string} o.kind           Which entries the picker lists: "border" or "ranged".
 * @param {string} o.name           The setting's name, for the picker's title.
 * @param {object} o.drawn          { state, effect, options: [value, label][], clip: () => path }.
 * @param {Function} o.preview      (form) => { scale, below, palette } for "Play on a token".
 * @param {Function} [o.inherit]    () => the GM's value. Given for a player's own choice.
 * @param {string} [o.prefix]       Of a player's own fields, for the preview panel.
 */
export const effectControl = ({ kind, name, drawn, preview, inherit, prefix = "" }) => (box, { value, set, disabled, form }) => {
  let current = String(value ?? "").trim();
  const nothing = kind === "border" ? "No border" : "No animation";
  const nameOf = (stored) => drawn.options.find(([id]) => id === stored)?.[1] ?? (stored || nothing.toLowerCase());
  const el = document.createElement("div");
  el.className = "osa-effect";
  box.append(el);

  const store = (text) => {
    current = isNone(text) && inherit ? NONE : text;
    set(current);
  };
  const fill = (text) => {
    store(text);
    draw();
    // The picker stays open while the panel moves to another page or redraws this one. The
    // field it was opened from is gone then, so the page is drawn again with the new value.
    if (!el.isConnected) form.refresh();
  };

  function draw() {
    const isClip = !!current && !isDrawn(current) && !(inherit && isNone(current));
    const list = document.createElement("select");
    list.disabled = disabled;
    list.ariaLabel = name;
    if (inherit) list.append(new Option(`GM: ${nameOf(String(inherit() ?? "").trim())}`, ""));
    list.append(new Option(nothing, inherit ? NONE : ""));
    const clips = animationModulesActive();
    const clip = new Option(clips ? "JB2A clip (choose below)" : "JB2A clip (needs Sequencer and JB2A)", CLIP);
    clip.disabled = !clips && !isClip;
    for (const [label, options] of [["Drawn by the module", drawn.options.map(([id, text]) => new Option(text, id))], ["JB2A", [clip]]]) {
      const group = document.createElement("optgroup");
      group.label = label;
      group.append(...options);
      list.append(group);
    }
    list.value = isClip ? CLIP : current;
    // A drawn style this version does not know reads as the default one (scripts/drawn/values.js).
    if (list.selectedIndex < 0) list.value = drawn.options[0][0];
    const focus = { state: drawn.state, effect: drawn.effect };
    list.addEventListener("change", () => {
      fill(list.value === CLIP ? drawn.clip() : list.value);
      if (isDrawn(pathOf(current, inherit?.())) && !isNone(current)) updatePreview(form, prefix, focus);
    });

    const play = button("fa-solid fa-play", "Play on a token (only you see it)", disabled, () => {
      const path = pathOf(current, inherit?.());
      if (!path || (inherit && isNone(current))) return void ui.notifications.info("Nothing to play: this field is set to none.");
      if (isDrawn(path)) return playDrawnPreview(drawn, path, preview(form));
      return playPreview(kind, path, preview(form));
    });
    const look = button("fa-solid fa-eye", "Show in the preview panel (only you see it)", false, () => openPreview(form, prefix, focus));
    look.classList.add("osa-look");
    const lines = [[list, look, play]];

    if (isClip) {
      const input = document.createElement("input");
      Object.assign(input, { type: "text", value: current, spellcheck: false, disabled, ariaLabel: `${name}: Sequencer path` });
      input.addEventListener("input", () => store(input.value.trim()));
      const parts = [input];
      if (pickerAvailable()) {
        parts.push(button("fa-solid fa-film", "Browse the Sequencer database", disabled, () => {
          closePicker();
          // Beside the panel where there is room, so the field stays in view.
          const panel = box.closest(".application")?.getBoundingClientRect();
          const position = panel && panel.right + 8 + 520 <= window.innerWidth ? { left: panel.right + 8, top: panel.top } : {};
          picker = new AnimationPicker({ position, kind, current, label: name, previewOptions: () => preview(form), onPick: fill });
          picker.render({ force: true });
        }));
      }
      lines.push(parts);
    }
    el.replaceChildren();
    for (const parts of lines) row(el, ...parts);
  }
  draw();
};

/** The color presets, each with a disc per attunement. For a player the first one is the GM's. */
export const paletteControl = ({ name, inherit, prefix = "" }) => (box, { value, set, disabled, form }) => {
  const el = document.createElement("div");
  el.className = "osa-palettes";
  el.role = "group";
  el.ariaLabel = name;
  const known = Object.keys(PALETTES);
  const entries = known.map((id) => ({ id, look: id, label: PALETTES[id].label, note: PALETTES[id].note }));
  if (inherit) {
    const theirs = inherit();
    const look = known.includes(theirs) ? theirs : known[0];
    entries.unshift({ id: "", look, label: `GM: ${PALETTES[look].label}`, note: "The GM's colors" });
  }
  let current = entries.some(({ id }) => id === value) ? value : entries[0].id;
  const buttons = entries.map(({ id, look, label, note }) => {
    const one = document.createElement("button");
    Object.assign(one, { type: "button", className: "osa-palette", disabled });
    one.dataset.palette = id;
    one.dataset.tooltip = note;
    for (const state of ["photon", "graviton"]) {
      const { core, main, edge } = PALETTES[look][state];
      const disc = document.createElement("span");
      disc.className = "osa-disc";
      disc.style.background = `radial-gradient(circle, ${core} 8%, ${main} 45%, ${edge} 100%)`;
      one.append(disc);
    }
    one.append(label);
    one.addEventListener("click", () => {
      current = id;
      mark();
      set(id);
      updatePreview(form, prefix);
    });
    return one;
  });
  const mark = () => {
    for (const one of buttons) one.ariaPressed = String(one.dataset.palette === current);
  };
  mark();
  el.append(...buttons);
  box.append(el);
};

/**
 * A color that can be left blank. The panel's own color field always holds one.
 * `blank`: what a blank one uses, for a color that has no "none".
 */
export const colorControl = ({ name, inherit, blank, prefix = "", state = null }) => (box, { value, set, disabled, form }) => {
  const input = HTMLColorPickerElement.create({ name: "osa-color", value: value ?? "", placeholder: inherit && !(blank && !inherit()) ? placeholder(inherit()) : blank ?? "" });
  input.disabled = disabled;
  input.ariaLabel = name;
  const store = () => set(String(input.value ?? "").trim().toLowerCase());
  input.addEventListener("change", () => {
    store();
    if (state) updatePreview(form, prefix, { state });
  });
  const parts = [input];
  if (inherit && !blank) {
    parts.push(noneButton("the token's own color", disabled, (text) => {
      input.value = text;
      set(text);
    }));
  }
  row(box, ...parts);
};

/** A player's own pick from a list, blank for the GM's. */
export const choiceControl = ({ name, choices, inherit }) => (box, { value, set, disabled }) => {
  const list = document.createElement("select");
  Object.assign(list, { disabled, ariaLabel: name });
  list.append(new Option(`GM: ${choices[inherit()] ?? Object.values(choices)[0]}`, ""));
  for (const [id, label] of Object.entries(choices)) list.append(new Option(label, id));
  list.value = Object.hasOwn(choices, value ?? "") ? value : "";
  list.addEventListener("change", () => set(list.value));
  row(box, list);
};

/** A player's own number, blank for the GM's. */
export const numberControl = ({ name, range, inherit }) => (box, { value, set, disabled }) => {
  const input = document.createElement("input");
  Object.assign(input, { type: "number", value: value ?? "", placeholder: placeholder(inherit()), disabled, ariaLabel: name }, range);
  input.addEventListener("input", () => {
    // A number typed halfway ("-", "2e") reads as blank and invalid: wait for the rest.
    if (input.validity.badInput) return;
    set(input.value === "" ? "" : Number(input.value));
  });
  row(box, input);
};
