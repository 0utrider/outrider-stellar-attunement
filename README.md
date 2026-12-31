# Outrider's Stellar Attunement

<div align="center">

[![Part of Outrider's Outpost](https://img.shields.io/badge/Part%20of-Outrider%27s%20Outpost-7000d6?style=for-the-badge)](https://0utrider.github.io/outpost/)
[![Available on Foundry Package Browser](https://img.shields.io/badge/Foundry-Package%20Page-7000d6?style=for-the-badge)](https://foundryvtt.com/packages/outrider-stellar-attunement)

</div>

For Solarians in Starfinder 2e on [Foundry VTT](https://foundryvtt.com/). One click moves your character between
Unattuned, Graviton and Photon, and the token shows which one you are in: its art, a border or its ring changes with you.

<p align="center"><img src="media/demo-cycle.webp" alt="A Solarian token cycles from Unattuned to Graviton to Photon from the Token HUD, with matching art and border, then hits a target with Solar Flare" width="480"></p>

## Features

- **One-click cycling:** a button on the Token HUD, or a macro. The first click from Graviton or Photon goes to the opposite,
  the second to Unattuned. Changing attunement on the character sheet works too.
- **Follows your actions:** use an action with the cycle or disharmony trait and the attunement changes by itself. Attune asks
  which aspect you want, and so does rolling initiative while Unattuned. When the encounter ends, everyone goes back to
  Unattuned.
- **Token art per attunement:** name the files `solarian.webp`, `solarian-1.webp` (Graviton) and `solarian-2.webp` (Photon) and
  they are found on their own, or right-click the HUD button to choose them. The actor portrait can follow as well.
- **Borders and attack animations:** with Sequencer and JB2A, an animated border marks the attunement, and Solar Weapon and
  Solar Flare rolls play an animation from the Solarian to the target. A picker lets you browse and preview others.
- **Token ring colors:** without JB2A, Foundry's own Dynamic Token Ring takes the color of the attunement.
- **Player choices:** the GM can let each player pick the border, ring colors and attack animations for their own character.

<p align="center"><img src="media/three-states.webp" alt="Three tokens side by side: Unattuned, Graviton with a green border, Photon with a red border" width="640"></p>

An action that includes Strikes changes the attunement after them, so post the action's card first and then roll its Strikes.

Every part can be turned off. The [reference](docs/reference.md) explains each in detail, with the API for macros.

## Settings and macros

Settings are in [Outrider's Outpost](https://github.com/0utrider/outpost), the free settings panel shared by all Outrider
modules: open **Configure Settings -> Outrider's Stellar Attunement -> Open Settings Panel**. Without Outpost, Stellar
Attunement keeps running on the settings it has, but they cannot be changed. A later version will require it.

<p align="center"><img src="media/settings-borders.webp" alt="The Outpost Panel at Token borders, with the animation picker open beside it" width="800"></p>

The macros are in the Macros sidebar under **Outrider's Mods / Stellar Attunement**. Players can see and run them.

## Install

You need Foundry VTT v14 and the Starfinder 2e system. [Sequencer](https://foundryvtt.com/packages/sequencer) and JB2A
([free](https://foundryvtt.com/packages/JB2A_DnD5e) or Patreon) are optional, for borders and attack animations.

Paste this manifest URL into **Add-on Modules > Install Module**:

```
https://github.com/0utrider/outrider-stellar-attunement/releases/latest/download/module.json
```

## License

GPL-3.0-or-later. See `LICENSE`.
