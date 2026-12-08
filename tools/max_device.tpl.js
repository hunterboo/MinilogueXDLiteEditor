// minilogue xd LiteControler - device a onglets (genere par tools/gen_max_device.js : ne pas editer a la main)
// Entree 0 : octets bruts de [midiin] (decodage seul : le passage des donnees est assure par la ligne midiin -> midiout)
//           messages : u <index> <valeur> (controle utilise) | tab <n> | chan <1..16> | loadbang
// Sorties : 0 = octets MIDI vers [midiout] ; 1 = nom du programme (set) ; 2 = etat (set) ; 3 = thispatcher (script hide/show) ; 4 = date du dump (set)
inlets = 1;
outlets = 5;

// ligne : {n nom d'objet, id, k 0 potard/1 menu/2 case, t 'k' bouton 10 bits (affiche 0..127) | 'n' nombre | 'e' liste | 's' sous-type, lo, hi, cc, b biais, N nb de valeurs,
//          o decalages (un par branche), s taille, w decalage du champ « type » (-1 = aucun), wb biais de ce champ, sub 'multi'|'mfx'}
var CTL = __CTL__;
var TABS = __TABS__;      // [[noms des objets de l'onglet], ...]
var MT_OFF = __MT__, FT_OFF = __FT__;      // decalages de MULTI TYPE et MOD FX TYPE dans le programme
var SUBN = { multi: [4, 16, 16], mfx: [8, 3, 8, 8, 16] };      // nombre de sous-types selon le type
var DEFAULT_PATHS = ["~/AppData/Roaming/MinilogueXD Editor Lite/MinilogueXDPatchs.json"];

var BUILD = "__BUILD__";
var ch = 0, curTab = 0, bank = 0, curKey = "", dict = null, inited = false, lastLoad = 0, hex = "";
var mType = 0, fType = 0;
var byCC = {};
var rs = 0, d1 = 0, cnt = 0, need = 2, inSysex = false;
var objs = {};

function buildIndex() { for (var i = 0; i < CTL.length; i++) byCC[CTL[i].cc] = i; }
function ui(i) { var n = CTL[i].n; if (!objs[n]) objs[n] = this.patcher.getnamed(n); return objs[n]; }
function setUI(i, v) { var o = ui(i); if (o) o.message("set", v); }   // "set" : pas de sortie, donc aucun renvoi MIDI
function status(t) { outlet(2, "set", t); }
function pad2(n) { n = String(n); return n.length < 2 ? "0" + n : n; }
function pad3(n) { n = String(n); while (n.length < 3) n = "0" + n; return n; }
function nSub(c) { return c.sub === "multi" ? SUBN.multi[mType] : SUBN.mfx[fType]; }
function nVals(c) { return c.t === "s" ? nSub(c) : c.N; }
function track(c, v) { if (c.id === "multi-type") mType = Math.max(0, Math.min(2, v)); else if (c.id === "mfx-type") fType = Math.max(0, Math.min(4, v)); }

// ---- decodage MIDI recu
function msg_int(b) {
    if (b >= 0xF8) return;
    if (b >= 0x80) {
        if (b === 0xF0) { inSysex = true; rs = 0; return; }
        if (b === 0xF7) { inSysex = false; return; }
        if (b >= 0xF0) { rs = 0; return; }
        rs = b; need = ((b & 0xF0) === 0xC0 || (b & 0xF0) === 0xD0) ? 1 : 2; cnt = 0; inSysex = false; return;
    }
    if (inSysex || !rs) return;
    if (cnt === 0) { d1 = b; if (need === 1) { handle(rs, d1, 0); } else cnt = 1; return; }
    cnt = 0; handle(rs, d1, b);
}
function handle(st, a, b) {
    if ((st & 15) !== ch) return;
    var t = st & 0xF0;
    if (t === 0xC0) { if (new Date().getTime() - lastLoad > 10000) { curKey = ""; load(); } show(bank, a); return; }
    if (t !== 0xB0) return;
    if (a === 32) { if (b <= 4) bank = b; return; }     // Bank Select : le synthe utilise le CC32 (0..4), le CC0 est ignore
    if (byCC[a] !== undefined) applyRaw(byCC[a], b);
}
function applyRaw(i, cc) {      // CC recu -> affichage
    var c = CTL[i], v;
    if (c.t === "k" || c.t === "n") v = cc;
    else { var N = nVals(c); v = N <= 2 ? (cc >= 64 ? 1 : 0) : Math.min(N - 1, Math.floor(cc * N / 128)); }
    track(c, v); setUI(i, v);
}

// ---- controle utilise -> MIDI
function u(i, v) {
    var c = CTL[i]; if (!c) return;
    var d = Math.round(v), val;
    if (c.t === "k" || c.t === "n") val = d;
    else { var N = nVals(c); val = N <= 2 ? (d ? 127 : 0) : Math.min(127, Math.floor((d + 0.5) * 128 / N)); }
    val = Math.max(0, Math.min(127, val));
    track(c, d);
    outlet(0, [0xB0 | ch, c.cc, val]);
    status(c.id + " -> CC " + c.cc + " = " + val);
}
function showName(n) { outlet(3, "script", "show", n); }
function tab(n) {
    n = Math.max(0, Math.min(TABS.length - 1, n | 0));
    if (n !== curTab) { var a = TABS[curTab]; for (var i = 0; i < a.length; i++) outlet(3, "script", "hide", a[i]); }
    var b = TABS[n]; for (var j = 0; j < b.length; j++) showName(b[j]);
    curTab = n;
}
function chan(n) { ch = Math.max(0, Math.min(15, (n | 0) - 1)); }

// ---- programme + JSON (l'editeur stocke chaque programme en hexadecimal : 1024 octets)
function byteAt(o) { return parseInt(hex.substr(o * 2, 2), 16) || 0; }
function show(b, n) {
    var num = b * 100 + n;
    curKey = (b >= 0 && b <= 4 && n >= 0 && n <= 99) ? pad3(num) : "";
    var nm = "";
    if (dict && curKey) { try { nm = dict.get("patches::" + curKey + "::name"); } catch (e) { nm = ""; } }
    outlet(1, "set", curKey ? (pad3(num + 1) + "  " + (nm || "(sans nom)")) : "?");
    if (!dict || !curKey) return;
    hex = "";
    try { hex = dict.get("patches::" + curKey + "::hex"); } catch (e) { hex = ""; }
    if (typeof hex !== "string" || hex.length < 320) { hex = ""; status(curKey + " : programme absent du JSON"); return; }
    mType = Math.max(0, Math.min(2, byteAt(MT_OFF))); fType = Math.max(0, Math.min(4, byteAt(FT_OFF) - 1));
    var done = 0;
    for (var i = 0; i < CTL.length; i++) {
        var c = CTL[i], br = 0;
        if (c.w >= 0) br = Math.max(0, Math.min(c.o.length - 1, byteAt(c.w) - c.wb));
        var o = c.o[br], v;
        if (c.t === "k") v = Math.round((byteAt(o) | (byteAt(o + 1) << 8)) * 127 / 1023);
        else if (c.t === "n") v = byteAt(o);
        else { v = byteAt(o) - c.b; var N = nVals(c); v = Math.max(0, Math.min(N - 1, v)); }
        setUI(i, v); done++;
    }
    status(curKey + " : " + done + " valeurs lues");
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
        try {
            var d = new Dict();
            d.import_json(DEFAULT_PATHS[i]);
            var ks = d.getkeys("patches");
            if (ks !== null && ks !== undefined) { dict = d; ok = true; }
        } catch (e) { }
    }
    lastLoad = new Date().getTime();
    if (ok) {
        var n = dict.getkeys("patches"); status(BUILD + " | JSON charge : " + (typeof n === "string" ? 1 : n.length) + " programmes");
        outlet(4, "set", dumpLabel());
        if (curKey) show(parseInt(curKey, 10) / 100 | 0, parseInt(curKey, 10) % 100);
    } else { status("JSON introuvable : " + DEFAULT_PATHS[0] + " (lancez l'editeur minilogue xd et recuperez les programmes)"); outlet(4, "set", "Données dumpées : aucune"); }
}
function init() {
    if (inited) return; inited = true;
    buildIndex();
    for (var t = 0; t < TABS.length; t++) if (t !== 0) for (var i = 0; i < TABS[t].length; i++) outlet(3, "script", "hide", TABS[t][i]);
    for (var j = 0; j < TABS[0].length; j++) showName(TABS[0][j]);
    load();
}
function loadbang() { var t = new Task(init, this); t.schedule(500); }
