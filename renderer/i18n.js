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
      patches: 'Programmes', btnImport: 'Importer .syx', btnExport: 'Exporter la banque (.syx)', btnRevert: 'Annuler les modifications',
      btnCur: 'Lire le programme courant', btnCurTitle: 'Demande au synthé le programme actuellement chargé (SysEx « Current Program Data Dump Request »)',
      btnFetch: 'Récupérer tous les programmes du synthé', btnFetchTitle: 'Lit les 500 programmes (Bank Select + Program Change + demande de dump)', btnFetchStop: 'Arrêter la récupération',
      fetchConfirm: 'Récupérer les 500 programmes du synthé ?\n\nMode flux (déclenchement comme le Sound Librarian, environ 20 s) ou mode rapide (demande par programme) ; si le synthé ne répond pas ainsi, repli sur le mode lent (Bank Select + Program Change, environ 20 minutes) pendant lequel les modifications non sauvegardées du programme en cours seraient perdues.',
      fetchModeStream: 'mode flux', fetchModeFast: 'mode rapide', fetchModeSlow: 'mode lent', fetchNoDirect: "pas de réponse à la demande de dump par programme", fetchNumMismatch: n => `réponse au programme 0 numérotée ${n} : numérotation à vérifier`,
      fetchProgress: (n, ok) => `Récupération… programme ${n}/500 (${ok} reçu(s))`, fetchDone: (ok, ko) => `Récupération terminée : ${ok} programme(s) reçu(s)` + (ko ? `, ${ko} sans réponse` : ''),
      fetchStopped: ok => `Récupération interrompue : ${ok} programme(s) reçu(s)`, fetchNoSynth: "Sélectionnez l'entrée ET la sortie MIDI du synthé.",
      btnStore: 'Enregistrer les programmes modifiés', btnStoreTitle: "Écrit dans la mémoire du synthé tous les programmes modifiés (sauvegarde automatique avant, vérification après)",
      storeNone: 'Aucun programme modifié.', storeNoSynth: "Sélectionnez l'entrée ET la sortie MIDI du synthé.",
      storeConfirm: (n, l) => `Écrire ${n} programme(s) modifié(s) dans la mémoire du synthé ?\n\n${l}\n\nLes programmes actuels du synthé seront ÉCRASÉS (une copie est sauvegardée automatiquement avant).`,
      storeProgress: (i, n) => `Écriture… ${i}/${n}`, storeVerify: (i, n) => `Vérification… ${i}/${n}`,
      storeDone: (ok, ko, bad, path) => `Enregistrement : ${ok} programme(s) écrit(s) et vérifié(s)` + (ko ? `, ${ko} non vérifié(s) : ${bad}` : '') + (path ? ` — sauvegarde : ${path}` : ''),
      storeCount: n => ` (${n})`,
      search: 'Rechercher…', modified: 'modifié', patchNo: n => 'Programme ' + n,
      storeSaved: (n, p) => `${n} programme(s) enregistré(s) — ${p}`, storeFail: e => "Échec de l'enregistrement : " + e, storeBrowser: "Mode navigateur : pas d'enregistrement",
      imported: (n, f) => `${n} programme(s) importé(s) depuis ${f}`, importNone: 'Aucun programme minilogue xd reconnu dans ce fichier.',
      gotCurrent: n => `Programme courant reçu : « ${n} »`, noOut: 'Aucune sortie MIDI sélectionnée',
      nameEdit: 'Cliquez pour renommer le programme (12 caractères ASCII max)', nameLabel: 'Nom du programme (modifiable)',
      empty: 'Aucun programme. Cliquez sur « Lire le programme courant » (synthé branché) ou importez un .syx.',
      tabs: { osc: 'Oscillateurs / Mixer', filt: 'Filtre / Enveloppes', mod: 'LFO / Mod FX', fx: 'Delay / Reverb', voice: 'Voix / Programme' },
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
      patches: 'Programs', btnImport: 'Import .syx', btnExport: 'Export bank (.syx)', btnRevert: 'Discard changes',
      btnCur: 'Read current program', btnCurTitle: 'Asks the synth for the program currently loaded (SysEx "Current Program Data Dump Request")',
      btnFetch: 'Fetch all programs from the synth', btnFetchTitle: 'Reads the 500 programs (Bank Select + Program Change + dump request)', btnFetchStop: 'Stop fetching',
      fetchConfirm: 'Fetch the 500 programs from the synth?\n\nStream mode (triggered like the Korg Sound Librarian, about 20 s) or fast mode (per-program request); if the synth does not answer that way, fall back to slow mode (Bank Select + Program Change, about 20 minutes) during which unsaved changes to the current program would be lost.',
      fetchModeStream: 'stream mode', fetchModeFast: 'fast mode', fetchModeSlow: 'slow mode', fetchNoDirect: 'no answer to the per-program dump request', fetchNumMismatch: n => `program 0 answered as number ${n}: numbering to check`,
      fetchProgress: (n, ok) => `Fetching… program ${n}/500 (${ok} received)`, fetchDone: (ok, ko) => `Fetch complete: ${ok} program(s) received` + (ko ? `, ${ko} no answer` : ''),
      fetchStopped: ok => `Fetch interrupted: ${ok} program(s) received`, fetchNoSynth: "Select the synth's MIDI input AND output.",
      btnStore: 'Store modified programs', btnStoreTitle: "Writes every modified program into the synth's memory (automatic backup first, verification after)",
      storeNone: 'No modified program.', storeNoSynth: "Select the synth's MIDI input AND output.",
      storeConfirm: (n, l) => `Write ${n} modified program(s) into the synth's memory?\n\n${l}\n\nThe synth's current programs will be OVERWRITTEN (a copy is saved automatically first).`,
      storeProgress: (i, n) => `Writing… ${i}/${n}`, storeVerify: (i, n) => `Verifying… ${i}/${n}`,
      storeDone: (ok, ko, bad, path) => `Store: ${ok} program(s) written and verified` + (ko ? `, ${ko} not verified: ${bad}` : '') + (path ? ` — backup: ${path}` : ''),
      storeCount: n => ` (${n})`,
      search: 'Search…', modified: 'modified', patchNo: n => 'Program ' + n,
      storeSaved: (n, p) => `${n} program(s) saved — ${p}`, storeFail: e => 'Save failed: ' + e, storeBrowser: 'Browser mode: nothing is saved',
      imported: (n, f) => `${n} program(s) imported from ${f}`, importNone: 'No minilogue xd program recognised in this file.',
      gotCurrent: n => `Current program received: "${n}"`, noOut: 'No MIDI output selected',
      nameEdit: 'Click to rename the program (12 ASCII characters max)', nameLabel: 'Program name (editable)',
      empty: 'No program. Click "Read current program" (synth connected) or import a .syx.',
      tabs: { osc: 'Oscillators / Mixer', filt: 'Filter / Envelopes', mod: 'LFO / Mod FX', fx: 'Delay / Reverb', voice: 'Voice / Program' },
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
