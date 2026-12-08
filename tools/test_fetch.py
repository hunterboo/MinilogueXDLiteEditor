# Simulation de « recuperer tous les programmes » : synthe simule qui repond (a) aux demandes 0x1C (mode rapide), (b) seulement a PC + 0x10 (repli lent).
import sys, pathlib
from playwright.sync_api import sync_playwright
root = pathlib.Path(__file__).resolve().parent.parent
def init(mode):
    return """
window.__mode='%s'; window.__out=[]; window.__bank=0; window.__pc=0; window.__reqs=0;
const prog=n=>{const d=new Uint8Array(1024); d.set([0x50,0x52,0x4F,0x47]); const nm='P'+n; for(let i=0;i<nm.length;i++) d[4+i]=nm.charCodeAt(i); d[17]=n&127; return d;};
window.__prog=prog;
const inp={id:'i',name:'minilogue xd',state:'connected',type:'input',onmidimessage:null};
const reply=m=>setTimeout(()=>inp.onmidimessage({data:Uint8Array.from(m)}),5);
const out={id:'o',name:'minilogue xd',state:'connected',type:'output',send:m=>{ m=Array.from(m); window.__out.push(m);
  if(m[0]===0xB0&&m[1]===32) window.__bank=m[2]; else if(m[0]===0xC0) window.__pc=m[1];
  else if(m[0]===0xF0&&m[1]===0x7E&&window.__mode==='stream'){ window.__trig=(window.__trig||0)+1; for(let n=0;n<500;n++) setTimeout(()=>inp.onmidimessage({data:Uint8Array.from(Codec.buildProgram(prog(n),n,0))}),20+n*2); }
  else if(m[0]===0xF0&&m[6]===0x1C&&window.__mode==='fast'){ window.__reqs++; const n=m[7]|(m[8]<<7); reply(Codec.buildProgram(prog(n),n,0)); }
  else if(m[0]===0xF0&&m[6]===0x10){ const n=window.__bank*100+window.__pc; reply(Codec.buildCurrent(prog(n),0)); } }};
window.__inp=inp; navigator.requestMIDIAccess=async()=>({inputs:new Map([['i',inp]]),outputs:new Map([['o',out]]),onstatechange:null});
window.confirm=()=>true; window.sleep0=0;
""" % mode
ok = True
def chk(n, c):
    global ok; ok &= bool(c); print('OK  ' if c else 'FAIL', n)
with sync_playwright() as p:
    for mode, limit in (('stream', 0), ('fast', 60000), ('slow', 5000)):
        b = p.chromium.launch(); pg = b.new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e))); pg.add_init_script(init(mode))
        pg.goto((root/'renderer/index.html').as_uri()); pg.wait_for_timeout(400)
        if mode == 'slow':   # repli : on ne simule que les 6 premiers programmes pour garder un test court (N_PROG est une constante)
            pg.evaluate("window.__stop=setTimeout(()=>{abortFetch=true},12000)")
        pg.evaluate("fetchBank()")
        pg.wait_for_function("!fetching", timeout=70000)
        n = pg.evaluate("Object.keys(store.patches).length"); txt = pg.evaluate("document.querySelector('#lastIn').textContent")
        if mode == 'stream':
            chk('mode flux : 500 programmes recus', n == 500)
            chk('numerotation exacte', pg.evaluate("[0,99,100,250,499].every(k=>Codec.nameOf(store.patches[k])==='P'+k)"))
            chk('aucun Program Change ni requete 0x1C', pg.evaluate("!window.__out.some(m=>m[0]===0xC0||(m[0]===0xB0&&m[1]===32)||(m[0]===0xF0&&m[6]===0x1C))"))
            chk('declencheur identity reconnu', 'stream mode' in txt or 'mode flux' in txt)
        elif mode == 'fast':
            chk('mode rapide : 500 programmes recus', n == 500)
            chk('numerotation exacte (nom = P<n>, octet 17 = n)', pg.evaluate("[0,99,100,250,499].every(k=>Codec.nameOf(store.patches[k])==='P'+k)"))
            chk('aucun Program Change envoye (le synthe ne bouge pas)', pg.evaluate("!window.__out.some(m=>m[0]===0xC0||(m[0]===0xB0&&m[1]===32))"))
            chk('requetes 0x1C = 500 (+0)', pg.evaluate("window.__reqs")==500)
            chk('libelle : mode rapide', 'mode rapide' in txt or 'fast mode' in txt)
            chk('lastDump renseigne', pg.evaluate("!!store.lastDump"))
        else:
            chk('repli lent declenche (pas de reponse 0x1C)', ('mode lent' in txt or 'slow mode' in txt) and ('pas de réponse' in txt or 'no answer' in txt))
            chk('repli : programmes lus via PC + 0x10', n >= 1 and pg.evaluate("Codec.nameOf(store.patches[0])")=='P0')
        chk('pas d\'erreur JS', not errs); print(txt[:140]); b.close()
sys.exit(0 if ok else 1)
