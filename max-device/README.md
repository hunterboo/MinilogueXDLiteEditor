# MinilogueXD_LiteControler_v1.amxd

Max for Live **MIDI effect** (Live 12 / Max 9) — tabbed controller for the Korg minilogue xd, companion of *minilogue xd Editor Lite*.

## Use
1. Put the device on a MIDI track whose **input is the minilogue xd** (Program Change and front-panel knob moves) and whose **output goes to the synth**.
2. Pick the same **MIDI channel** as the synth (default 1).
3. **Initialisation**: on every Program Change (Bank Select **CC32** 0–4 + PC 0–99 → program 1–500) the 53 controls are set from the editor JSON `%APPDATA%\MinilogueXD Editor Lite\MinilogueXDPatchs.json`. The header shows the program number/name and **"Données dumpées au dd/mm/yy"** (the `lastDump` date stored by the editor). The file is read at start-up and re-read at the next Program Change when older than 10 s. If it is missing, the status line says so — launch the editor and fetch the programs.
4. Moving a control sends the CC to the synth edit buffer; moving a knob on the synth updates the control (no MIDI loop: controls are updated with `set`, which does not output).

All incoming MIDI is passed through unchanged. Tabs: Osc (VCO 1/2, Multi Engine, Mixer) · Filtre / EG · LFO / Mod FX · Delay / Reverb · Voix.

Knobs are shown 0–127 (the CC resolution); lists use equal zones over 0–127, and the Multi/Mod FX sub-type dials (0–15) follow the current Multi Engine / Mod FX type. These mappings are the ones to validate on the synth (see the repository README).

## Generation / tests
The device is generated from `renderer/params.js` (same table as the editor):
```
node tools/gen_max_device.js v1
node tools/test_max_device.js max-device/MinilogueXD_LiteControler_v1.amxd
```
The test checks the file structure and simulates the v8 code (JSON initialisation identical to the editor, CC round trip for every control).
