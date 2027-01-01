import { MODULE_ID } from "./constants.js";

/**
 * What this user wants to see of the module's effects (the page "Your screen", features/screen.js).
 *
 * Every client asks here before it draws something for its own user. Nothing that is stored or sent may
 * depend on it: a GM who hides the token borders still places them for everyone else.
 */
const own = (key) => game.settings.get(MODULE_ID, `screen.${key}`);

/** @param {"borders"|"attacks"|"abilities"} kind   Auras have a third choice: auraMode(). */
export const seesHere = (kind) => own("effects") && own(kind);

/** "animated" | "still" | "off" */
export const auraMode = () => (own("effects") ? own("auras") : "off");
