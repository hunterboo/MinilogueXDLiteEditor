'use strict';
/* Minilogue XD Editor Lite - textes d'interface FR/EN (ne touche pas aux identifiants de parametres) */
(function (root) {
  const KEY = 'mxd.lang';
  let lang = 'fr';
  try { const s = localStorage.getItem(KEY); lang = (s === 'fr' || s === 'en') ? s : ((navigator.language || 'fr').toLowerCase().startsWith('fr') ? 'fr' : 'en'); } catch (e) {}
  const T = {
    fr: {
      title: 'minilogue xd', sub: 'Editor Lite', langTitle: 'Switch to English',
      midi: 'MIDI', midiIn: 'Entrée MIDI', midiOut: 'Sortie MIDI', channel: 'Canal', midiInit: "MIDI en cours d'initialisation…",
      midiNone: 'Aucun port MIDI trouvé', midiDenied: 'Accès MIDI refusé : ', midiOk: (i, o) => `${i} entrée(s), ${o} sortie(s)`,
      follow: 'Suivre le Program Change du synthé',
      liveSend: 'Édition directe (programme en cours du synthé)', liveSendTitle: "Chaque modification est envoyée au synthé en CC et le choix d'un programme dans la liste envoie Bank Select + Program Change : vous entendez tout de suite. Rien n'est écrit dans les mémoires du synthé tant que vous n'enregistrez pas.",
      syncIn: 'Suivre les potards du synthé (CC reçus)', syncInTitle: "Un CC reçu du synthé met à jour le contrôle correspondant comme une modification manuelle (sans renvoi MIDI).",
      liveBuffer: n => `Direct : programme « ${n} » envoyé dans le tampon du synthé (non sauvegardé).`,
      patches: 'Programmes', btnImport: 'Importer…', btnImportTitle: 'Importe des programmes depuis un fichier .syx ou une capture USB Wireshark/USBPcap (.pcapng, .pcap) du Sound Librarian', btnExport: 'Sauvegarder les patchs (.syx)', btnExportTitle: 'Enregistre tous les patchs de l\'éditeur dans un fichier .syx (relisible par le Sound Librarian), sans manipulation sur le synthé', btnRevert: 'Annuler les modifications', btnResend: 'Renvoyer au synthé', btnResendTitle: "Envoie les réglages affichés dans le patch en cours du synthé (non sauvegardé) pour les entendre, sans les enregistrer en mémoire",
      btnFetch: 'Récupérer tous les patchs du synthé', btnFetchTitle: 'Lit les 500 patchs par demande de dump SysEx, comme le Sound Librarian de Korg (environ 20 s)', btnFetchStop: 'Arrêter la récupération',
      fetchConfirm: 'Récupérer les 500 patchs du synthé ?\n\nMode rapide (demande SysEx par patch, comme le Sound Librarian, environ 20 s). Si le synthé ne répond pas ainsi, repli sur le mode lent (Bank Select + Program Change, environ 20 minutes) pendant lequel les modifications non sauvegardées du patch en cours seraient perdues.',
      fetchModeFast: 'mode rapide', fetchModeSlow: 'mode lent', fetchNoDirect: "pas de réponse à la demande de dump par programme", fetchNumMismatch: n => `réponse au programme 0 numérotée ${n} : numérotation à vérifier`,
      btnDetect: 'Détecter le synthé', btnDetectTitle: 'Interroge les ports « minilogue » (Search Device Request) et choisit automatiquement entrée, sortie et canal, comme le Sound Librarian',
      detecting: 'Recherche du minilogue xd…', synthFound: (p, ch, fw) => `minilogue xd détecté sur « ${p} », canal ${ch}, firmware ${fw}`,
      notDetected: "minilogue xd non détecté : vérifiez qu'il est allumé (et pas en veille) et qu'aucun autre logiciel n'occupe ses ports",
      fetchProgress: (n, ok) => `Récupération… patch ${n}/500 (${ok} reçu(s))`, fetchDone: (ok, ko) => `Récupération terminée : ${ok} patch(s) reçu(s)` + (ko ? `, ${ko} sans réponse` : ''),
      fetchStopped: ok => `Récupération interrompue : ${ok} patch(s) reçu(s)`, fetchNoSynth: "Sélectionnez l'entrée ET la sortie MIDI du synthé.",
      btnStore: 'Enregistrer les patchs modifiés', btnStoreTitle: "Écrit dans la mémoire du synthé tous les patchs modifiés ou importés (sauvegarde automatique avant, vérification après)",
      storeNone: 'Aucun patch modifié.', storeNoSynth: "Sélectionnez l'entrée ET la sortie MIDI du synthé.",
      storeConfirm: (n, l) => `Écrire ${n} patch(s) modifié(s) dans la mémoire du synthé ?\n\n${l}\n\nLes patchs actuels du synthé seront ÉCRASÉS (une copie est sauvegardée automatiquement avant).`,
      storeProgress: (i, n) => `Écriture… ${i}/${n}`, storeVerify: (i, n) => `Vérification… ${i}/${n}`,
      storeDone: (ok, ko, bad, path) => `Enregistrement : ${ok} patch(s) écrit(s) et vérifié(s)` + (ko ? `, ${ko} non vérifié(s) : ${bad}` : '') + (path ? ` — sauvegarde : ${path}` : ''),
      storeCount: n => ` (${n})`,
      search: 'Rechercher…', modified: 'modifié', patchNo: n => 'Programme ' + n,
      storeSaved: (n, p) => `${n} programme(s) enregistré(s) — ${p}`, storeFail: e => "Échec de l'enregistrement : " + e, storeBrowser: "Mode navigateur : pas d'enregistrement",
      imported: (n, f, m) => `${n} patch(s) importé(s) depuis ${f}` + (m ? ` — ${m} différent(s) du synthé, marqué(s) modifié(s) : « Enregistrer les patchs modifiés » les écrira dans le synthé` : ' — identiques au synthé'), importNone: 'Aucun programme minilogue xd reconnu dans ce fichier.', importNoneCapture: 'Aucun dump de programme minilogue xd dans cette capture USB (lancez « Receive » dans le Librarian pendant la capture).',
      gotCurrent: n => `Programme courant reçu : « ${n} »`, noOut: 'Aucune sortie MIDI sélectionnée',
      nameEdit: 'Cliquez pour renommer le programme (12 caractères ASCII max)', nameLabel: 'Nom du programme (modifiable)',
      empty: 'Aucun patch. Cliquez sur « Récupérer tous les patchs du synthé » (synthé branché) ou importez un .syx.',
      tabs: { A: 'Voix / Programme / Oscillateurs / Mixer', B: 'Filtre / Enveloppes / LFO / Delay / Reverb' },
      secs: { 'VCO 1': 'VCO 1', 'VCO 2': 'VCO 2', 'VCO 1+2': 'VCO 1 + 2', 'Multi Engine': 'Multi Engine', Mixer: 'Mixer', Filter: 'Filtre', 'Amp EG': "Enveloppe d'amplitude", EG: 'Enveloppe EG', LFO: 'LFO', 'Mod FX': 'Mod FX', Delay: 'Delay', Reverb: 'Reverb', Voice: 'Voix', Program: 'Programme', Joystick: 'Joystick' },
      msgIn: s => 'Reçu : ' + s, msgOut: s => 'Envoyé : ' + s, dblReset: 'Double-clic : valeur par défaut'
    },
    en: {
      title: 'minilogue xd', sub: 'Editor Lite', langTitle: 'Passer en français',
      midi: 'MIDI', midiIn: 'MIDI input', midiOut: 'MIDI output', channel: 'Channel', midiInit: 'Initialising MIDI…',
      midiNone: 'No MIDI port found', midiDenied: 'MIDI access denied: ', midiOk: (i, o) => `${i} input(s), ${o} output(s)`,
      follow: "Follow the synth's Program Change",
      liveSend: 'Live edit (synth current program)', liveSendTitle: "Every change is sent to the synth as CC and choosing a program in the list sends Bank Select + Program Change, so you hear it immediately. Nothing is written to the synth's memory until you store.",
      syncIn: 'Follow synth knobs (incoming CC)', syncInTitle: 'An incoming CC from the synth updates the matching control like a manual edit (no MIDI sent back).',
      liveBuffer: n => `Live: program "${n}" sent to the synth edit buffer (not stored).`,
      patches: 'Programs', btnImport: 'Import…', btnImportTitle: 'Imports programs from a .syx file or a Wireshark/USBPcap USB capture (.pcapng, .pcap) of the Sound Librarian', btnExport: 'Back up patches (.syx)', btnExportTitle: 'Saves every patch in the editor to a .syx file (readable by the Sound Librarian), with no action needed on the synth', btnRevert: 'Discard changes', btnResend: 'Resend to synth', btnResendTitle: 'Sends the displayed settings to the synth current patch (not saved) so you can hear them, without writing them to memory',
      btnFetch: 'Fetch all patches from the synth', btnFetchTitle: 'Reads the 500 patches with SysEx dump requests, like the Korg Sound Librarian (about 20 s)', btnFetchStop: 'Stop fetching',
      fetchConfirm: 'Fetch the 500 patches from the synth?\n\nFast mode (per-patch SysEx request, like the Sound Librarian, about 20 s). If the synth does not answer that way, fall back to slow mode (Bank Select + Program Change, about 20 minutes) during which unsaved changes to the current patch would be lost.',
      fetchModeFast: 'fast mode', fetchModeSlow: 'slow mode', fetchNoDirect: 'no answer to the per-program dump request', fetchNumMismatch: n => `program 0 answered as number ${n}: numbering to check`,
      btnDetect: 'Detect the synth', btnDetectTitle: 'Queries the "minilogue" ports (Search Device Request) and picks input, output and channel automatically, like the Sound Librarian',
      detecting: 'Looking for the minilogue xd…', synthFound: (p, ch, fw) => `minilogue xd found on "${p}", channel ${ch}, firmware ${fw}`,
      notDetected: 'minilogue xd not found: check it is switched on (not asleep) and that no other software is using its ports',
      fetchProgress: (n, ok) => `Fetching… patch ${n}/500 (${ok} received)`, fetchDone: (ok, ko) => `Fetch complete: ${ok} patch(es) received` + (ko ? `, ${ko} no answer` : ''),
      fetchStopped: ok => `Fetch interrupted: ${ok} patch(es) received`, fetchNoSynth: "Select the synth's MIDI input AND output.",
      btnStore: 'Store modified patches', btnStoreTitle: "Writes every modified or imported patch into the synth's memory (automatic backup first, verification after)",
      storeNone: 'No modified patch.', storeNoSynth: "Select the synth's MIDI input AND output.",
      storeConfirm: (n, l) => `Write ${n} modified patch(es) into the synth's memory?\n\n${l}\n\nThe synth's current patches will be OVERWRITTEN (a copy is saved automatically first).`,
      storeProgress: (i, n) => `Writing… ${i}/${n}`, storeVerify: (i, n) => `Verifying… ${i}/${n}`,
      storeDone: (ok, ko, bad, path) => `Store: ${ok} patch(es) written and verified` + (ko ? `, ${ko} not verified: ${bad}` : '') + (path ? ` — backup: ${path}` : ''),
      storeCount: n => ` (${n})`,
      search: 'Search…', modified: 'modified', patchNo: n => 'Program ' + n,
      storeSaved: (n, p) => `${n} program(s) saved — ${p}`, storeFail: e => 'Save failed: ' + e, storeBrowser: 'Browser mode: nothing is saved',
      imported: (n, f, m) => `${n} patch(es) imported from ${f}` + (m ? ` — ${m} differ from the synth and are marked modified: "Store modified patches" will write them to the synth` : ' — same as the synth'), importNone: 'No minilogue xd program recognised in this file.', importNoneCapture: 'No minilogue xd program dump in this USB capture (run "Receive" in the Librarian while capturing).',
      gotCurrent: n => `Current program received: "${n}"`, noOut: 'No MIDI output selected',
      nameEdit: 'Click to rename the program (12 ASCII characters max)', nameLabel: 'Program name (editable)',
      empty: 'No patch. Click "Fetch all patches from the synth" (synth connected) or import a .syx.',
      tabs: { A: 'Voice / Program / Oscillators / Mixer', B: 'Filter / Envelopes / LFO / Delay / Reverb' },
      secs: { 'VCO 1': 'VCO 1', 'VCO 2': 'VCO 2', 'VCO 1+2': 'VCO 1 + 2', 'Multi Engine': 'Multi Engine', Mixer: 'Mixer', Filter: 'Filter', 'Amp EG': 'Amp envelope', EG: 'EG', LFO: 'LFO', 'Mod FX': 'Mod FX', Delay: 'Delay', Reverb: 'Reverb', Voice: 'Voice', Program: 'Program', Joystick: 'Joystick' },
      msgIn: s => 'Received: ' + s, msgOut: s => 'Sent: ' + s, dblReset: 'Double-click: default value'
    }
  };
  const listeners = [];
  root.I18N = {
    M: () => T[lang], lang: () => lang, onChange: fn => listeners.push(fn),
    setLang(l) { if (l !== 'fr' && l !== 'en') return; lang = l; try { localStorage.setItem(KEY, l); } catch (e) {} document.documentElement.lang = l; listeners.forEach(f => f()); },
    apply() {
      const M = T[lang];
      document.querySelectorAll('[data-i18n]').forEach(e => { const v = M[e.dataset.i18n]; if (typeof v === 'string') e.textContent = v; });
      document.querySelectorAll('[data-i18n-title]').forEach(e => { const v = M[e.dataset.i18nTitle]; if (typeof v === 'string') e.title = v; });
      document.querySelectorAll('[data-i18n-ph]').forEach(e => { const v = M[e.dataset.i18nPh]; if (typeof v === 'string') e.placeholder = v; });
    }
  };
})(window);
