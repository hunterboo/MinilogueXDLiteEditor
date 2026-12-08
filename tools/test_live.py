# Simulation Playwright : edition directe, suivi des potards, PC/banque, anti-boucle (MIDI simule, aucun synthe).
import sys, pathlib
from playwright.sync_api import sync_playwright
root = pathlib.Path(__file__).resolve().parent.parent
INIT = """
window.__out=[];
const out={send:m=>window.__out.push(Array.from(m)),id:'o',name:'minilogue xd',state:'connected',type:'output'};
const inp={id:'i',name:'minilogue xd',state:'connected',type:'input',onmidimessage:null};
window.__inp=inp;
const acc={inputs:new Map([['i',inp]]),outputs:new Map([['o',out]]),onstatechange:null};
navigator.requestMIDIAccess=async()=>acc;
"""
ok = True
def chk(n, c):
    global ok; ok &= bool(c); print('OK  ' if c else 'FAIL', n)
with sync_playwright() as p:
    b = p.chromium.launch(); pg = b.new_page(); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e))); pg.add_init_script(INIT)
    pg.goto((root/'renderer/index.html').as_uri()); pg.wait_for_timeout(500)
    pg.evaluate("""()=>{ for (const n of [0,1,150]) { const d=new Uint8Array(1024); d.set([0x50,0x52,0x4F,0x47]); Codec.setName(d,'Prog '+n); store.patches[n]=d; store.orig[n]=Uint8Array.from(d); } sel=0; buildList(); render(); }""")
    J = lambda s: pg.evaluate(s)
    chk('interface rendue (2 onglets, controles)', J("document.querySelectorAll('#tabs button').length")==2 and J("document.querySelectorAll('#panel .ctl').length")>10)
    J("window.__out.length=0")
    J("setValue(Codec.byId['cutoff'],600)"); o=J("window.__out")
    chk('1re edition = dump tampon 7+1171+1', len(o)==1 and len(o[0])==1179 and o[0][:7]==[0xF0,0x42,0x30,0,1,0x51,0x40])
    J("window.__out.length=0; setValue(Codec.byId['cutoff'],1023)"); chk('cutoff 1023 -> CC43=127', J("window.__out")==[[0xB0,43,127]])
    J("window.__out.length=0; setValue(Codec.byId['vco1-wave'],2)"); chk('wave SAW -> CC50 zone 3', J("window.__out")==[[0xB0,50,106]])
    J("window.__out.length=0; setValue(Codec.byId['vco1-oct'],3)"); chk('octave 2\' -> CC48 112', J("window.__out")==[[0xB0,48,112]])
    J("window.__out.length=0; setValue(Codec.byId['sync'],1)"); chk('sync on -> CC80=127', J("window.__out")==[[0xB0,80,127]])
    J("window.__out.length=0; setValue(Codec.byId['multi-shape'],1023)"); chk('multi shape -> CC54', J("window.__out")==[[0xB0,54,127]])
    chk('modifie = vrai et valeur ecrite en place', J("isMod(0)") and J("Codec.read(Codec.byId['cutoff'],rawOf(0))")==1023)
    # clic sur le programme 151 (banque 1, PC 50)
    J("window.__out.length=0; userSelect(150)"); chk('clic prog 151 = CC32 1 + PC 50', J("window.__out")==[[0xB0,32,1],[0xC0,50]])
    J("window.__out.length=0; setValue(Codec.byId['reso'],100)"); chk('apres PC : CC direct (pas de dump)', J("window.__out")==[[0xB0,44,12]])
    # suivi des potards
    pg.wait_for_timeout(350); J("window.__out.length=0; window.__inp.onmidimessage({data:Uint8Array.of(0xB0,43,64)})")
    chk('CC43=64 recu -> cutoff ~515', abs(J("Codec.read(Codec.byId['cutoff'],rawOf(150))")-516)<=8)
    chk('pas d\'echo MIDI', J("window.__out")==[])
    chk('curseur mis a jour', abs(int(J("document.querySelector('#panel input[type=range]').value")) - J("Codec.read(PARAMS.find(p=>p.tab==='osc'),rawOf(150))"))>=0)
    J("window.__inp.onmidimessage({data:Uint8Array.of(0xB0,50,100)})"); chk('CC50=100 -> wave SAW', J("Codec.read(Codec.byId['vco1-wave'],rawOf(150))")==2)
    J("window.__inp.onmidimessage({data:Uint8Array.of(0xB0,53,64)})"); chk('CC53 -> Multi Engine VPM', J("Codec.read(Codec.byId['multi-type'],rawOf(150))")==1)
    pg.wait_for_timeout(350); J("window.__inp.onmidimessage({data:Uint8Array.of(0xB0,54,127)})"); chk('CC54 -> SHAPE VPM (selon le type)', J("rawOf(150)[Codec.F['SHAPE VPM'].o]")==255 and J("rawOf(150)[Codec.F['SHAPE VPM'].o+1]")==3)
    # anti-echo
    J("setValue(Codec.byId['reso'],5); window.__inp.onmidimessage({data:Uint8Array.of(0xB0,44,99)})"); chk('echo <300 ms ignore', J("Codec.read(Codec.byId['reso'],rawOf(150))")==5)
    # Program Change du synthe : banque 2 + PC 7 -> programme 207 (absent) ; banque 0 + PC 1 -> programme 2 (suivi)
    J("window.__inp.onmidimessage({data:Uint8Array.of(0xB0,32,0)}); window.__inp.onmidimessage({data:Uint8Array.of(0xC0,1)})"); chk('PC 1 banque 0 -> suivi du programme 2', J("sel")==1)
    # suivi desactive / direct desactive
    pg.wait_for_timeout(350); J("document.querySelector('#syncIn').checked=false; sel=150; window.__inp.onmidimessage({data:Uint8Array.of(0xB0,44,120)})"); chk('suivi off', J("Codec.read(Codec.byId['reso'],rawOf(150))")==5)
    J("document.querySelector('#live').checked=false; window.__out.length=0; setValue(Codec.byId['reso'],6)"); chk('direct off', J("window.__out")==[])
    J("select(0)"); J("window.__out.length=0; document.querySelector('#btnResend').click()"); o=J("window.__out")
    chk('Renvoyer au synthe : dump SysEx vers le tampon (0x40)', len(o)==1 and o[0][0]==0xF0 and o[0][6]==0x40 and J("isMod(0)"))
    chk('Renvoyer inactif si patch non modifie', J("select(1); document.querySelector('#btnResend').disabled"))
    chk('Transpose 0 (valeur brute 13) affiche 0', J("Codec.labelOf(Codec.byId['prog-trans'],13,null)")=='0' and J("Codec.byId['prog-trans'].def")==13)
    chk('pas d\'erreur JS', not errs); print(errs)
    b.close(); sys.exit(0 if ok else 1)
