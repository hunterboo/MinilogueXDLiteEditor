# MinilogueXD_LiteControler_v1.amxd

Max for Live **MIDI effect** (Live 12 / Max 9) — votre device *Minilogue XD Performer* (mise en forme et câblage d'origine **inchangés**) complété par l'**initialisation des contrôles depuis le JSON de l'éditeur** *minilogue xd Editor Lite*.

## Ce qui a été ajouté
- Un module `v8` caché, relié à `midiin` : à chaque **Program Change** (Bank Select **CC32** 0–4 + PC 0–99 → programme 1–500), il lit le programme dans `%APPDATA%\MinilogueXD Editor Lite\MinilogueXDPatchs.json` et envoie `set <valeur>` aux potards, onglets et boutons existants. `set` ne produit aucune sortie : **aucun CC n'est renvoyé au synthé**.
- 46 contrôles initialisés. **Non initialisés** (la correspondance valeur SysEx ↔ valeur de CC n'est pas validée) : FX MOD Type / Sub Type, FX Delay Type, FX Reverb Type, Voice Mode, MULTI Type (+ les contrôles sans CC).
- Un commentaire dans le cadre PRESET : numéro + nom du programme et **« Données dumpées au dd/mm/yy »** (date `lastDump` écrite par l'éditeur).
- Le JSON est lu au chargement, puis relu au prochain Program Change s'il date de plus de 10 s. S'il est absent, le commentaire l'indique.

## Reconstruction
`max-device/base/Minilogue_XD_Performer_base.amxd` est le device d'origine. Le fichier livré est produit par :
```
node tools/build_device.js v1
node tools/test_max_device.js max-device/MinilogueXD_LiteControler_v1.amxd
```
Le test vérifie que les 353 objets et 322 liaisons d'origine sont strictement identiques, et simule le module (valeurs initialisées = valeurs affichées par l'éditeur).

## Points relevés dans le device d'origine (non modifiés)
- **FX MOD Depth** (dial) reçoit le CC 29 mais **envoie le CC 28** (comme FX MOD Time) : probablement un `ctlout 29` attendu.
- **VCO 1 Wave** (onglet) envoie le CC 50 mais n'a **pas de `ctlin 50`** : il ne suit pas le synthé.
