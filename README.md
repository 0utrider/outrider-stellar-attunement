# Outrider's Stellar Attunement

<div align="center">

[![Part of Outrider's Outpost](https://img.shields.io/badge/Part%20of-Outrider%27s%20Outpost-7000d6?style=for-the-badge)](https://0utrider.github.io/outpost/)
[![Available on Foundry Package Browser](https://img.shields.io/badge/Foundry-Package%20Page-7000d6?style=for-the-badge)](https://foundryvtt.com/packages/outrider-stellar-attunement)

</div>

For Solarians in Starfinder 2e on [Foundry VTT](https://foundryvtt.com/). One click moves your character between
Unattuned, Graviton and Photon, and the token shows which one you are in: its art and an animated aura change with you.

<p align="center"><img src="media/demo-cycle.webp" alt="A Solarian token cycles from Unattuned to Graviton to Photon from the Token HUD, each with its own aura, then hits a target with Solar Weapon and Solar Flare" width="480"></p>

## Features

- **One-click cycling:** a button on the Token HUD, or a macro. The first click from Graviton or Photon goes to the opposite,
  the second to Unattuned. Changing attunement on the character sheet works too.
- **Follows your actions:** use an action with the cycle or disharmony trait and the attunement changes by itself. Attune asks
  which aspect you want, and so does rolling initiative while Unattuned. When the encounter ends, everyone goes back to
  Unattuned.
- **Token art per attunement:** name the files `solarian.webp`, `solarian-1.webp` (Graviton) and `solarian-2.webp` (Photon) and
  they are found on their own, or right-click the HUD button to choose them. The actor portrait can follow as well.
- **Auras, attacks and abilities, drawn by the module:** a glowing aura marks the attunement, with three styles for each. Solar
  Weapon rolls cut, slam or thrust by the weapon's damage type, and Solar Flare, Supernova, Black Hole and the change of attunement
  have effects too. A preview panel shows them all before you save.
- **Light:** the light of your Solar Weapon can take your Photon color and another light effect, and Graviton can shed light too.
- **Your colors:** seven pairs for Photon and Graviton, or your own. One choice colors the aura, the attacks, the abilities and
  the token ring.
- **JB2A if you like it:** with Sequencer and JB2A, use their clips for borders and attacks. A picker lets you browse and preview.
- **Token ring colors:** Foundry's own Dynamic Token Ring can take the color of the attunement.
- **Player choices:** each player can pick the colors, aura and attack animations for their own character. The GM can turn that off.

<p align="center"><img src="media/three-states.webp" alt="Three tokens side by side: Unattuned, Graviton with the Event Horizon aura, Photon with the Radiance aura" width="640"></p>

<p align="center"><img src="media/presets.webp" alt="The seven color pairs, each on a Photon and a Graviton token: Main Sequence, Dark Star, Doppler, Aurora, Eclipse, Nebula and Pulsar" width="800"></p>

An action that includes Strikes changes the attunement after them, so post the action's card first and then roll its Strikes.

Every part can be turned off. The [reference](docs/reference.md) explains each in detail, with the API for macros.

## Settings and macros

Settings are in [Outrider's Outpost](https://github.com/0utrider/outpost), the free settings panel shared by all Outrider
modules, which Foundry installs along with this one: open **Configure Settings -> Outrider's Stellar Attunement -> Open Settings
Panel**.

<p align="center"><img src="media/settings-borders.webp" alt="The effects page in the Outpost Panel, with the live preview open beside it" width="800"></p>

The macros are in the Macros sidebar under **Outrider's Mods / Stellar Attunement**. Players can see and run them.

## Install

You need Foundry VTT v14, the Starfinder 2e system and [Outrider's Outpost](https://github.com/0utrider/outpost). [Sequencer](https://foundryvtt.com/packages/sequencer) and JB2A
([free](https://foundryvtt.com/packages/JB2A_DnD5e) or Patreon) are optional, for their clips in place of the drawn effects.

Paste this manifest URL into **Add-on Modules > Install Module**:

```
https://github.com/0utrider/outrider-stellar-attunement/releases/latest/download/module.json
```

## License

GPL-3.0-or-later. See `LICENSE`.
