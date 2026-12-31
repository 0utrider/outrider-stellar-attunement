import { NONE } from "../effect-choices.js";
import { AnimationPicker, pickerAvailable, playPreview } from "./animation-picker.js";

/**
 * The controls the Outpost Panel has no field type for, drawn into the space it gives a
 * `custom` field: a Sequencer path with its browse and play buttons, a color that can be left
 * blank, and a number that can be left blank.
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

/**
 * A Sequencer database path.
 * @param {string} o.kind           Which entries the picker lists: "border" or "ranged".
 * @param {string} o.name           The setting's name, for the picker's title.
 * @param {Function} o.preview      (form) => { scale, below } for "Play on token".
 * @param {Function} [o.inherit]    () => the GM's value. Given for a player's own choice.
 */
export const pathControl = ({ kind, name, preview, inherit }) => (box, { value, set, disabled, form }) => {
  const input = document.createElement("input");
  Object.assign(input, { type: "text", value: value ?? "", spellcheck: false, disabled, ariaLabel: name });
  if (inherit) input.placeholder = placeholder(inherit());
  const store = () => {
    const text = input.value.trim();
    set(inherit && isNone(text) ? NONE : text);
  };
  const fill = (text) => {
    input.value = text;
    store();
    // The picker stays open while the panel moves to another page or redraws this one. The
    // field it was opened from is gone then, so the page is drawn again with the new value.
    if (!input.isConnected) form.refresh();
  };
  input.addEventListener("input", store);

  const parts = [input];
  if (pickerAvailable()) {
    parts.push(button("fa-solid fa-film", "Browse the Sequencer database", disabled, () => {
      closePicker();
      // Beside the panel where there is room, so the field stays in view.
      const panel = box.closest(".application")?.getBoundingClientRect();
      const position = panel && panel.right + 8 + 520 <= window.innerWidth ? { left: panel.right + 8, top: panel.top } : {};
      picker = new AnimationPicker({
        position,
        kind,
        // From "none" there is no path to open on: start from what the GM has.
        current: pathOf(input.value, inherit?.()),
        label: name,
        previewOptions: () => preview(form),
        onPick: fill,
      });
      picker.render({ force: true });
    }));
    parts.push(button("fa-solid fa-play", "Play on a token (only you see it)", disabled, () => {
      if (inherit && isNone(input.value)) return ui.notifications.info("This field is set to none: nothing plays.");
      return playPreview(kind, pathOf(input.value, inherit?.()), preview(form));
    }));
  }
  if (inherit) parts.push(noneButton(kind === "border" ? "no border" : "no animation", disabled, fill));
  row(box, ...parts);
};

/** A color that can be left blank. The panel's own color field always holds one. */
export const colorControl = ({ name, inherit }) => (box, { value, set, disabled }) => {
  const input = HTMLColorPickerElement.create({ name: "osa-color", value: value ?? "", placeholder: inherit ? placeholder(inherit()) : "" });
  input.disabled = disabled;
  input.ariaLabel = name;
  const store = () => set(String(input.value ?? "").trim().toLowerCase());
  input.addEventListener("change", store);
  const parts = [input];
  if (inherit) {
    parts.push(noneButton("the token's own color", disabled, (text) => {
      input.value = text;
      set(text);
    }));
  }
  row(box, ...parts);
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
