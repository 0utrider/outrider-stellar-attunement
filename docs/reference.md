# Reference

How each part of Stellar Attunement behaves, in detail. The [README](../README.md) has the short version.

## Cycle

| Current | Click → |
|---|---|
| Unattuned | Graviton |
| Graviton / Photon (1st click) | the opposite attunement |
| Graviton / Photon (2nd click) | Unattuned |

Changing attunement from the character sheet (Actions › Encounter) or PF2e HUD also swaps the art, and resets the swap tracking.

## Actions that change attunement

With **Follow cycle and disharmony actions** on (the default), the module reads a Solarian's action cards in chat (the action icon or the **Use** button on the sheet) and changes the attunement the way the rules say:

- **cycle** (Stellar Rush, Eclipse Strike, Wormhole, ...): Graviton and Photon swap. Used while Unattuned, nothing changes.
- **disharmony** (Shattering Impact, Big Bang, ...): Unattuned.
- **Attune**: a small window asks Graviton or Photon. Closing it changes nothing.
- An **attuned** action used while Unattuned gives a warning and changes nothing.

The rules change the state once the action is complete. Eclipse Strike, Hampering Flare, Clinging Flare, Shattering Impact, Flicker Strike, Solar Barrage and Unstable Flare include Strikes, so post the action's card first and then roll its Strikes: the state changes after them (Solar Barrage after three, Flicker Strike after two or after a first Strike that misses), when the turn moves on, or after two minutes. The Strikes roll, and animate, in the attunement the action started in. Changing the attunement by hand in the meantime cancels the change.

Three more cases:

- **Requirements by attunement.** Black Hole and Singularity need Graviton, Supernova and Big Bang need Photon. Used in the other attunement, the card gives a warning and nothing changes.
- **Stellar Shield Collapse.** Posting its card asks whether to use Black Hole (Graviton) or Supernova (Photon), when the Solarian has that feat; yes posts that feat's card. The 10-minute limit is not tracked.
- **Halt Cycle.** With a Cycling Crystal, a critical hit inside a cycle action with the solar weapon or solar flare the crystal is set on asks whether to stay in the current attunement. The once per 10 minutes is not tracked.

**Ask to attune on initiative** (on by default): when an Unattuned Solarian rolls initiative (from the sheet, the tracker or Roll All), a window asks which aspect, once per encounter. It asks the user who rolled, or the Solarian's player when the GM rolled and that player is online. Closing it changes nothing.

Rolls made from the card (damage, saves) do not count. Posting the same card again to show it to the table counts as using it again. The change is made by the client of the user who posted the card, so it happens once however many users are connected.

## Art convention

Default art (unattuned) = the prototype token image. Graviton = `<base>-1.<ext>`, Photon = `<base>-2.<ext>`.
e.g. `tokens/solarian.webp` → `solarian-1.webp` / `solarian-2.webp`.
Videos work too (`solarian.webm`), and the states can be of different types: next to a still `solarian.webp`, `solarian-1.webm` is used when there is no `solarian-1.webp`, and next to a video, `-1` and `-2` can be `.webp`, `.png` or `.jpg`. Portraits are images only, that is Foundry's rule.
A token art file that does not exist is not used: the token keeps its current art (an iconic with no `-1` or `-2` file stays as it is).
The Outpost Panel has a page for it, **Token and portrait art**: a player sets the art of the characters they own, with a small preview per attunement, and a GM gets a list of every Solarian that opens to the same view. Nothing is stored until Save, and Reset there takes back unsaved edits only.
Override per actor: right-click the Token HUD button, or `api.configure(actor)`. The dialog has token art and portrait side by side. A field left blank uses the default for that state, and blanking a field you had filled removes that override.

The module writes each state's art to the prototype token, so new tokens come out right. It keeps a note of the original image on the actor, so Unattuned goes back to it even when only the attuned states have overrides. If you change the prototype token image yourself, that becomes the new original.

### Portraits

With **Swap the actor portrait** on (off by default), the actor's portrait follows the attunement by the same convention: `<name>-portrait.webp`, `<name>-portrait-1.webp`, `<name>-portrait-2.webp`, or any base name with `-1` and `-2` added. The art dialog has a portrait override per state beside the token one. As with token art, a portrait file that does not exist is not used: the current portrait stays. Unattuned puts the base back, and a portrait you set by hand becomes the new base.

### Staying on the base art

**Swap token art** (on by default) can be turned off for the world: token art is then left as it is. Per actor, the art dialog's **Keep base art** row has a box for the token and one for the portrait: that actor stays on its base art in every state. Overrides are kept, not used, and nothing needs a reload.

A world that used overrides on 1.0.x may already have lost the original (1.0.x kept no note). Set the prototype token image once, or fill in the Unattuned override, and it is remembered from then on.

## API

```js
game.modules.get("outrider-stellar-attunement").api.cycle();          // controlled token / assigned character
game.modules.get("outrider-stellar-attunement").api.cycle("Actor Name");                // by name, id or uuid
game.modules.get("outrider-stellar-attunement").api.setAttunement(null, "photon");
game.modules.get("outrider-stellar-attunement").api.openSettings();     // the settings panel; openSettings("borders") for one page
```

## Macros

On install and on every update, the module copies its macros from the compendium into the world, in the **Macros** sidebar under **Outrider's Mods > Stellar Attunement**. They default to Observer, so players can see and run them without a GM having to share them by hand. The compendium itself, **Macros** (`outrider-stellar-attunement.outrider-stellar-attunement-macros`), lives directly in the brand-violet **Outrider's Mods** compendium folder, alongside the rest of the Outrider family's packs.

| Macro | Does |
|---|---|
| Graviton Attunement | Set Graviton |
| Photon Attunement | Set Photon |
| Unattuned | Set Unattuned |
| Cycle Attunement | Run the cycle above |

Each acts on the controlled token, or your assigned character. If a GM changes a macro's ownership or moves it to another folder, that choice is kept on later syncs. A copy at the top level, or loose in **Outrider's Mods**, is put back in the module's folder. Pack source lives in `src/packs/`, and `packs/` is built with `@foundryvtt/foundryvtt-cli` `compilePack`.

## Drawn effects

The module draws these itself, with no other module and no files to download:

- **Auras** around an attuned Solarian. Photon: Radiance (default), Corona, Prominence. Graviton: Event Horizon (default), Gravity Well, Void Rift. Pick them on the **Token borders** page.
- **Solar Weapon and Solar Flare** attack rolls, on the **Attack animations** page. Solar Weapon has three looks: **Solar Slash**, **Solar Impact** and **Solar Lance**. **Auto** follows the damage type of the strike (slashing, bludgeoning, piercing), which the player picks when the Solar Weapon is formed. Each look has three variants. Which one plays is worked out from the chat card, so every screen shows the same one.
- **The change of attunement**, and **Supernova and Black Hole**, each with a switch on the **Drawn effects** page. The feat's effect plays when its card is posted in the attunement it needs. Black Hole pulls at the targets the player has selected. Supernova is always drawn at 30 feet, because the card does not say which size was chosen.

**Defaults.** The drawn auras are the default in every world. A world without Sequencer and JB2A gets the other effects too. A world with both keeps its JB2A attack animations until someone picks a drawn one, and starts with the two switches off. If a JB2A clip is set and cannot be played, because the pack is off or the entry is gone, the drawn effect is used.

**Colors.** Seven pairs: Main Sequence (default), Dark Star, Doppler, Aurora, Eclipse, Nebula and Pulsar. Three single colors per attunement can replace those of the pair: the main color, the hottest part and what it fades to. The choice colors the aura, the attacks, the abilities and the token ring. The ring follows it while the ring's own color is at its default. JB2A clips keep their own colors.

**Light.** The page **Solarian light** picks what an attuned Solarian sheds. The system gives Photon a small light while the Solar Weapon is out; it takes the Photon main color (the default color keeps the system's gold) and can have another of Foundry's light effects, or none. Graviton has no light in the system: pick one here and a Graviton-attuned Solarian always sheds it, as 10 feet of dim light (the sound-reactive one is bright for 5 of them). A player can pick another effect for either, or none. Turning a Graviton light on is up to the GM: while the GM's setting is No light, a player's own pick has no effect. A picked light replaces one set on the token itself, such as a torch in the token's configuration. A light from an item, like a torch in the hand, comes first. **Color strength** says how much the light colors the map and the tokens in it: Subtle by default, by mixing white into the color. The auras keep their full color. The two sound-reactive effects follow whatever sound Foundry plays on that computer: Graviton swells with it, Photon is pulled in. Every client works the light out for itself, and nothing is stored on the token.

Some of the light effects are the module's own: **Solar Wind** and **Starfire** for Photon, **Accretion** for Graviton. They are about as strong as the system's own light and stay low in the token's space, so that no pattern runs over its art. Solar Wind and Accretion also have a sound-reactive version: what Foundry plays blows outward from the token, or winds in to it, with bass, middle and treble in shapes of their own. They are also in the list of light animations for any light on the map, marked "(Stellar)". Without this module such a light stands still.

**Who sees what.** Every client draws the effects for itself from the chat card and the actor, so nothing is stored on the scene and no GM has to be online. A client draws an attack only when its user can read the roll and see both tokens, so a private roll gives nothing away. A token that is only heard or felt, which Foundry shows as an outline, has no aura and no effects.

Foundry's **photosensitive mode** slows and softens the effects, and a hit does not shake the token. The sound-reactive lights swell slowly and half as strong, and Foundry's own one stays steady.

**Updating from before 1.2.** The first time a GM loads the world, a border that was at its JB2A default becomes the drawn aura. If the GM had picked any JB2A clip other than a default one, for a border or an attack, the borders stay as they were. A popup tells the GM about the new effects, with a button to the **Drawn effects** page. It comes back until it is closed, then not again. A new world does not get it.

## JB2A token borders

With Sequencer and JB2A active, a border can be a JB2A clip, a persistent effect on the token. Picking **JB2A clip** starts with these, the defaults before 1.2:

- Graviton → `jb2a.token_border.circle.static.purple.006`
- Photon → `jb2a.token_border.circle.static.orange.008`
- Unattuned → border removed

Those two are in the Patreon JB2A pack. The free pack has blue borders only, so with the free pack alone they are its dark ring for Graviton (`jb2a.token_border.circle.static.blue.006`) and its bright ring for Photon (`jb2a.token_border.circle.static.blue.007`).

Borders draw behind the token by default and are scaled so the JB2A dark ring just peeks out from behind the token frame. Changing any border setting replays the borders live.

Switching removes this module's border first. It also removes any other JB2A token border, e.g. one from Automated Animations; you can turn that off in settings. Borders are Sequencer persistent effects on each token. When a scene loads or a token is placed, the active GM's client (or the owning player's, if no GM is online) re-checks the borders, once Sequencer has put its own persistent effects back.

### During the token's turn

Foundry draws the combat turn marker on the interface layer, above all token art, so it covers a behind-the-token border. The **Border during the token's turn** setting chooses what to do while it's that token's turn:

- **Above** (default): draw the border over the marker. A JB2A clip then also covers the portrait, a drawn aura does not.
- **Expand**: grow the border to wrap just outside the turn marker (scale × the marker's size ratio, 1.5 by default), then shrink it back when the turn passes.
- **Off**: leave it as is.

The default was Expand up to 1.1.0. A world that never changed this setting now gets Above; pick Expand to keep the old behavior.

## Dynamic Token Ring

On by default in a world without Sequencer and JB2A, off by default in a world that has both active. Either way it is a setting, and a value you saved is kept. With **Color the token ring** on, a token that has Foundry's Dynamic Token Ring enabled takes a ring color and a background color for its attunement:

- Graviton → the main Graviton color of the drawn effects (`#9a4dff` by default)
- Photon → the main Photon color (`#ffab1f` by default)
- Unattuned → the colors of the actor's prototype token

A ring color you set yourself is used in place of those. The background colors are blank by default, which keeps the token's own background. The colors travel in the same token update as the art swap, and follow **Update tokens in all scenes**. A token placed while its actor is attuned starts with the state's colors.

Only a ring that is already on is colored: the module does not turn rings on by itself, because that changes how the token art is framed. When the attunement changes to Graviton or Photon and a token of that Solarian on the scene has its ring off, the user who made the change is asked once per token per session: **Turn on for this token**, **This token and new ones** (the prototype token too), **Not now**, or **Do not ask for** that actor (stored on the actor). The prototype token's ring colors are never written, so turning the option off puts every token back to them. Ring, art swap and JB2A border work together on one token.

If the ring has its own subject texture (Appearance tab, Ring Subject), Foundry draws that image and the art swap does not show on that token.

**Flash the ring on a change** (off by default) flashes the ring in its new color when the module changes it, for everyone viewing the scene.

## Combat end

When the GM ends an encounter, every attuned Solarian in it drops to Unattuned (art and border included). Turn this off with **Unattune when the encounter ends**.

## Attack animations

Solarian strikes are synthetic weapons, so Automated Animations can't attach to them. Instead, an attack-roll card for **Solar Weapon** or **Solar Flare** plays an effect from the Solarian to the target: the drawn one, or a ranged JB2A clip through Sequencer. Every client plays it for itself, under the same rules as the drawn ones: only for a user who can read the roll and see both tokens. The attunement comes from the roll's own options, so the animation reflects the attunement at the moment of the roll. Misses animate as misses. Twin Weapons strikes use the Solar Weapon animations.

With Sequencer and the Patreon JB2A pack active, the defaults are:

| Attack | Graviton | Photon |
|---|---|---|
| Solar Weapon | `jb2a.energy_strands.range.multiple.dark_purple.01` | `jb2a.scorching_ray.02.orange` |
| Solar Flare | `jb2a.fireball.beam.dark_purple` | `jb2a.fireball.beam.orange` |

With the free JB2A pack alone, three of these are not in its database and the defaults are the nearest entries it has:

| Attack | Graviton | Photon |
|---|---|---|
| Solar Weapon | `jb2a.energy_strands.range.multiple.purple.01` | `jb2a.scorching_ray.01.orange` |
| Solar Flare | `jb2a.eldritch_blast.purple` | `jb2a.fireball.beam.orange` |

The Patreon defaults match the Automated Animations menu picks (AA "Energy Strand 02" is JB2A's `multiple` strand). The target is the one recorded on the roll, falling back to the roller's current target.

## Your screen

The page **Your screen** is for what one person sees. Every user has it, GM and player. Nothing on it changes what others see: a GM can hide everything and the players keep their effects, or a player can do without them while the table has them.

- **Show effects on your screen**: the main switch. Off hides all of the effects below and keeps the choices.
- **Auras**: animated, still, or hidden.
- **Smooth auras** (off by default): auras are painted 30 times a second, and with this on as often as Foundry draws, up to its **Maximum Framerate**. Attacks and abilities always run at Foundry's rate. An aura that is off screen is not painted.
- **JB2A token borders**: the clips that take the place of an aura. Only listed with Sequencer and JB2A active.
- **Attacks**: Solar Weapon and Solar Flare, drawn or JB2A.
- **Abilities and attunement changes**: Supernova, Black Hole, the burst when an attunement changes, and the flash of the token ring.
- **Token HUD button** and **Show notification**.

Token art, ring colors and light stay, because they are part of the scene. The effect switches are saved for the user, on any computer. Smooth auras, the HUD button and the notification are saved per browser. **Play** and the preview panel show an effect even while it is hidden.

To turn an effect off for the whole table, the GM uses the switch on its own page (**Token borders**, **Attack animations**, **Drawn effects**). To change how your own character's effects look to everyone, use **Your effects**.

Up to 1.2.0 there was one setting for this, **Drawn effects on my screen**, which did not cover JB2A clips. A value set there is carried over. Off becomes: auras, attacks and abilities hidden, JB2A attacks included.

## Player choices

On by default. With **Allow Players to Customize Effects** on, each player can pick their own effects on a page of their own in the settings panel, **Your effects**, and everyone sees them:

- the colors of the drawn effects
- the aura or border and its scale, for Graviton and for Photon
- the ring color and background color, for Graviton and for Photon
- the Solar Weapon and Solar Flare attack animations, for Graviton and for Photon

The GM's settings stay the default. A field a player leaves blank uses the GM's setting, which the field shows. A player who picks a color pair does not get the GM's single colors mixed into it. To have nothing where the GM set something, a player picks **No border** or **No animation**, or the crossed circle beside a ring color for the token's own. The on and off switches, the border layer, the turn marker behavior and the rest stay with the GM.

Whose choice applies:

- Borders, rings and attack animations follow the token's player: the player who has that actor as their assigned character, else the only player who owns it. A GM rolling a Strike for a player's character plays that player's attack animation.
- An actor only the GM owns, or one several players own with none of them assigned, uses the GM's settings for its border and ring. Its attack animations follow whoever rolled.

The choices are stored on the player's own User document, the way Dice So Nice stores its appearance settings. When a player saves, the active GM's client redraws that player's borders and rings (the player's own client, if no GM is online). Turning the switch off puts the GM's effects back at once; what players saved is kept and ignored until the switch is on again.

The GM's **Player choices** page names the players who have choices saved. **Clear all** removes them for good, after a confirmation. It acts at once and does not wait for **Save**, because it changes the players' User documents and not the module's settings.

## Settings

The settings are drawn by [Outrider's Outpost](https://github.com/0utrider/outpost) from `scripts/settings-declaration.js`, one page per feature. World settings are for the GM. A player sees **Your screen**, and **Your effects** when the GM allows player choices.

The default attack animations depend on what is active: the drawn ones without Sequencer and JB2A, the Patreon pack's entries when that pack is active, the free pack's when only the free pack is. A default is not a stored value, so a world that moves from one pack to the other gets the other defaults on its next load, and a path you saved yourself stays as you saved it.

Setting keys have not changed since 1.0.0, so a world keeps its values from version to version.

## Picking an animation

Each border and attack field is a list: nothing, what the module draws, and **JB2A clip** at the end, which needs Sequencer and JB2A active (without them it is greyed). Picking it shows the clip's database path with a **Browse** button.

- **Browse** opens a picker: one drop-down per part of the database path, a looping clip of the entry, and the path itself. Changing one part keeps the parts after it where the new path has them, so a border's color can change without losing its design number. Border fields list token borders, attack fields list ranged entries (the ones Sequencer can stretch to a target), with the energy and beam groups first. **Show the whole database** lifts the filter. **Use this animation** puts the path in the field. Nothing is stored until you save the panel.
- **Open the preview**, and the **eye** beside an effect, open the preview panel. It also opens by itself when you pick a drawn effect or a color. It shows the choices as they are in the form, saved or not, and only you see it. A player sees their own Solarian's token art, a GM sees Dae. It swaps the attunement every 5 seconds, and its buttons stop that, swap at once, or play Solar Weapon, Solar Flare, Supernova and Black Hole. Solar Weapon on Auto plays slashing, bludgeoning and piercing, three times each for the variants, in one attunement and then in the other; with one look picked it plays that look's three. Solar Flare plays twice in each attunement, the two abilities twice in the one they need. JB2A clips and the light do not show in it.
- **Play** shows the effect on the canvas, for you alone and without storing anything: a border on your selected token (else the first Solarian on the scene) at the scale and layer shown in the panel, an attack from that token to your target, or six squares to the right with no target.
