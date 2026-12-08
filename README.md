# minilogue xd Editor Lite

Éditeur de programmes et contrôleur MIDI pour le **Korg minilogue xd** (Windows, Electron) — même logique que *Mininova Editor Lite* et *Bass Station 2 Editor Lite*.

**English summary:** program editor + MIDI controller for the Korg minilogue xd. Live edit of the synth's current program (full edit-buffer dump on first edit, then CC per change), knob following (incoming CC update the controls without MIDI echo), Bank Select + Program Change on click / follow, 500-program library with JSON storage, .syx import/export.

## Fonctions
- **Détection du synthé** comme le Sound Librarian de Korg : *Search Device Request* (`F0 42 50 00 <écho> F7`) sur les ports « minilogue », choix automatique de l'entrée, de la sortie et du canal global d'après la réponse. Seul le **2e port USB** du minilogue xd (« MIDIOUT2 (minilogue xd) » avec le pilote Windows standard) répond aux SysEx ; le 1er est la prise MIDI OUT.
- **Récupérer les 500 patchs** en ~10–20 s par *Program Data Dump Request* (`F0 42 3g 00 01 51 1C <n LSB> <n MSB> F7` → `… 4C`), séquence relevée sur une capture USB du Librarian ; repli lent par Bank Select + Program Change si le synthé ne répond pas.
- **Import de captures USB** Wireshark/USBPcap (`.pcapng`, `.pcap`) : les dumps de programmes qu'elles contiennent s'importent comme un `.syx`.
- **Édition directe du programme en cours** : la 1re modification envoie le programme complet dans le tampon d'édition du synthé, puis chaque réglage part en CC. Un clic dans la liste envoie Bank Select + Program Change. Rien n'est écrit en mémoire tant qu'on n'utilise pas « Enregistrer les programmes modifiés ».
- **Suivi des potards** : un CC reçu met à jour le contrôle comme une édition manuelle, sans renvoi MIDI (anti-écho 300 ms) ; suivi du Program Change (banque × 100 + PC).
- 68 paramètres (oscillateurs, Multi Engine, mixer, filtre, enveloppes, LFO, Mod FX, delay, reverb, voix, programme) ; le reste du programme (séquenceur, mouvements, paramètres utilisateur) est conservé octet pour octet.
- Base JSON lisible : `%APPDATA%/MinilogueXD Editor Lite/MinilogueXDPatchs.json` (`hex` = version de l'éditeur ; `synth` = version du synthé, présente seulement quand elle diffère).
- **Sauvegarde en 1 clic** de tous les patchs en `.syx` (sans « dump all » sur le synthé) et **restauration** : un patch importé qui diffère de celui du synthé est marqué modifié, puis « Enregistrer les patchs modifiés » l'écrit dans le synthé.
- Écriture en mémoire (avec sauvegarde `.syx` automatique avant et relecture de vérification).

## Statut de validation (v0.1)
Aucun test sur synthé réel à ce jour — tout ce qui suit est à valider. **Recoupé avec des sources publiques** : décalages du nom, Portamento, VCO 1 Level, Mod FX Type (tutoriel Cycling'74) ; numéros de CC (device Max *Performer* de l'utilisateur et tableau MIDI de Korg). **Hypothèses** (marquées `(?)` dans l'interface) : sous-types Multi/Mod FX/Delay/Reverb (CC 103, 104, 96, 89, 90), mode de voix, mode de portamento, Transpose, Program Level ; zones des listes sur 0..127 (réparties à parts égales) ; numérotation 0x4C (LSB + MSB×128) pour l'écriture mémoire ; canal SysEx = canal MIDI global.

## Device Max
`max-device/MinilogueXD_LiteControler_v1.amxd` : votre device *Performer* (sans onglets, mise en forme d'origine) complété par l'initialisation des potards depuis le JSON de l'éditeur au Program Change et l'affichage « Données dumpées au dd/mm/yy ». Voir `max-device/README.md`.

## Développement
`npm install` · `npm start` · `npm test` (auto-test du codec) · `python3 tools/test_live.py`, `python3 tools/test_fetch.py` et `python3 tools/test_restore.py` (simulations Playwright). Build Windows : `python3 build_win.py` ou tag `v*` (GitHub Actions).
