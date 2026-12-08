// minilogue xd LiteControler - module d'initialisation des controles depuis le JSON de l'editeur (injecte par tools/build_device.js).
// Entree : octets bruts de [midiin] + bang du [loadbang]. Sortie 0 : texte pour le commentaire « programme / date du dump » (message set).
// Les controles existants du Performer ne sont PAS modifies : on leur envoie « set <valeur> », qui ne produit aucune sortie (donc aucun MIDI renvoye).
inlets = 1;
outlets = 1;

var MAP = __MAP__;          // cc -> [nom d'objet, classe : dial | tab | text]
var CCS = __CCS__;          // cc -> {t:'k'|'n'|'e', o:[decalages par branche], s:taille, w:decalage du champ type (-1 : aucun), wb:biais}
var DEFAULT_PATHS = ["~/AppData/Roaming/MinilogueXD Editor Lite/MinilogueXDPatchs.json"];
var BUILD = "__BUILD__";
var dict = null, hex = "", bank = 0, lastLoad = 0, curKey = "", inited = false;
var rs = 0, d1 = 0, cnt = 0, need = 2, inSysex = false;

function pad2(n) { n = String(n); return n.length < 2 ? "0" + n : n; }
function pad3(n) { n = String(n); while (n.length < 3) n = "0" + n; return n; }
function byteAt(o) { return parseInt(hex.substr(o * 2, 2), 16) || 0; }
function label(line1, line2) { outlet(0, "set", line1 + (line2 ? "\n" + line2 : "")); }

function msg_int(b) {
    if (b >= 0xF8) return;
    if (b >= 0x80) {
        if (b === 0xF0) { inSysex = true; rs = 0; return; }
        if (b === 0xF7) { inSysex = false; return; }
        if (b >= 0xF0) { rs = 0; return; }
        rs = b; need = ((b & 0xF0) === 0xC0 || (b & 0xF0) === 0xD0) ? 1 : 2; cnt = 0; inSysex = false; return;
    }
    if (inSysex || !rs) return;
    if (cnt === 0) { d1 = b; if (need === 1) handle(rs, d1, 0); else cnt = 1; return; }
    cnt = 0; handle(rs, d1, b);
}
function handle(st, a, b) {
    var t = st & 0xF0;
    if (t === 0xB0 && a === 32) { if (b <= 4) bank = b; return; }      // Bank Select : le minilogue xd utilise le CC32 (0..4)
    if (t !== 0xC0) return;
    if (new Date().getTime() - lastLoad > 10000) load();                // l'editeur a pu mettre le JSON a jour
    show(bank * 100 + a);
}
function dumpLabel() {
    var t = null;
    try { t = dict.get("lastDump"); } catch (e) { t = null; }
    if (typeof t !== "string" || t.length < 10) return "Données dumpées : date inconnue";
    var d = null;
    try { d = new Date(t); } catch (e) { d = null; }
    var dd, mm, yy;
    if (d && !isNaN(d.getTime())) { dd = pad2(d.getDate()); mm = pad2(d.getMonth() + 1); yy = pad2(d.getFullYear() % 100); }
    else { dd = t.substr(8, 2); mm = t.substr(5, 2); yy = t.substr(2, 2); }
    return "Données dumpées au " + dd + "/" + mm + "/" + yy;
}
function load() {
    var ok = false;
    for (var i = 0; i < DEFAULT_PATHS.length && !ok; i++) {
        try { var d = new Dict(); d.import_json(DEFAULT_PATHS[i]); var ks = d.getkeys("patches"); if (ks !== null && ks !== undefined) { dict = d; ok = true; } } catch (e) { }
    }
    lastLoad = new Date().getTime();
    if (!ok) { dict = null; label("JSON introuvable", "Données dumpées : aucune"); }
    return ok;
}
function setCtl(name, v) {
    var o = this.patcher.getnamed(name);
    if (o) o.message("set", v);       // « set » : aucune sortie, donc aucun CC renvoye au synthe
}
function show(num) {
    if (!dict) { return; }
    curKey = pad3(num);
    var nm = "", t = null;
    try { nm = dict.get("patches::" + curKey + "::name"); } catch (e) { nm = null; }
    if (nm === null || nm === undefined) { label(pad3(num + 1) + " (absent du JSON)", dumpLabel()); return; }
    try { hex = dict.get("patches::" + curKey + "::hex"); } catch (e) { hex = ""; }
    if (typeof hex !== "string" || hex.length < 320) { label(pad3(num + 1) + " " + nm, dumpLabel()); return; }
    for (var cc in MAP) {
        var c = CCS[cc], br = 0;
        if (!c) continue;
        if (c.w >= 0) br = Math.max(0, Math.min(c.o.length - 1, byteAt(c.w) - c.wb));
        var o = c.o[br], v;
        if (c.t === "k") v = Math.round((byteAt(o) | (byteAt(o + 1) << 8)) * 127 / 1023);     // bouton 10 bits -> valeur de CC 0..127
        else if (c.t === "n") v = byteAt(o);
        else v = Math.max(0, Math.min(c.N - 1, byteAt(o) - c.b));                                // liste : index (onglet) ou 0/1 (bouton)
        setCtl(MAP[cc][0], v);
    }
    label(pad3(num + 1) + "  " + nm, dumpLabel());
}
function init() { if (inited) return; inited = true; if (load()) label("JSON chargé", dumpLabel()); }
function loadbang() { var t = new Task(init, this); t.schedule(800); }
