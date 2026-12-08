# Simulation de « recuperer tous les programmes » avec un minilogue xd simule a DEUX ports, comme le vrai (capture USB du Sound Librarian) :
# port 1 « minilogue xd » = prise MIDI OUT (ne repond a rien), port 2 « MIDIOUT2 (minilogue xd) » = moteur sonore (repond aux SysEx).
# (a) mode rapide : le synthe repond a Search Device et aux demandes 0x1C ; (b) repli lent : il ne repond qu'a PC + 0x10.
import sys, pathlib
from playwright.sync_api import sync_playwright
root = pathlib.Path(__file__).resolve().parent.parent
def init(mode, gch):
    return """
window.__mode='%s'; window.__gch=%d; window.__out=[]; window.__out1=[]; window.__bank=0; window.__pc=0; window.__reqs=0;
const prog=n=>{const d=new Uint8Array(1024); d.set([0x50,0x52,0x4F,0x47]); const nm='P'+n; for(let i=0;i<nm.length;i++) d[4+i]=nm.charCodeAt(i); d[17]=n&127; return d;};
const mk=(id,name,type)=>({id,name,state:'connected',type,onmidimessage:null});
const in1=mk('i1','minilogue xd','input'), in2=mk('i2','MIDIIN2 (minilogue xd)','input'), other=mk('i3','Bass Station II','input');
const reply=m=>setTimeout(()=>in2.onmidimessage&&in2.onmidimessage({data:Uint8Array.from(m),target:in2}),5);
const out1=mk('o1','minilogue xd','output'); out1.send=m=>window.__out1.push(Array.from(m));      // prise MIDI OUT : muette
const out3=mk('o3','Bass Station II','output'); out3.send=m=>{ window.__other=(window.__other||0)+1; };
const out2=mk('o2','MIDIOUT2 (minilogue xd)','output');
out2.send=m=>{ m=Array.from(m); window.__out.push(m); const ch=window.__gch;
  if(m[0]===0xF0&&m[1]===0x42&&m[2]===0x50&&m[3]===0x00) reply([0xF0,0x42,0x50,0x01,ch,m[4],0x51,0x01,0,0,2,0,10,0,0xF7]);
  else if(m[0]===(0xB0|ch)&&m[1]===32) window.__bank=m[2]; else if(m[0]===(0xC0|ch)) window.__pc=m[1];
  else if(m[0]===0xF0&&m[2]===(0x30|ch)&&m[6]===0x1C&&window.__mode==='fast'){ window.__reqs++; const n=m[7]|(m[8]<<7); reply(Codec.buildProgram(prog(n),n,ch)); }
  else if(m[0]===0xF0&&m[2]===(0x30|ch)&&m[6]===0x10){ const n=window.__bank*100+window.__pc; reply(Codec.buildCurrent(prog(n),ch)); } };
navigator.requestMIDIAccess=async()=>({inputs:new Map([['i1',in1],['i2',in2],['i3',other]]),outputs:new Map([['o1',out1],['o2',out2],['o3',out3]]),onstatechange:null});
window.confirm=()=>true;
""" % (mode, gch)
ok = True
def chk(n, c):
    global ok; ok &= bool(c); print('OK  ' if c else 'FAIL', n)
with sync_playwright() as p:
    for mode, gch in (('fast', 2), ('slow', 0)):
        b = p.chromium.launch(); pg = b.new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e))); pg.add_init_script(init(mode, gch))
        pg.goto((root/'renderer/index.html').as_uri()); pg.wait_for_timeout(1500)
        J = pg.evaluate
        chk(mode + ' : detection au demarrage -> sortie MIDIOUT2', J("document.querySelector('#midiOut').value")=='o2' and J("document.querySelector('#midiIn').value")=='i2')
        chk(mode + ' : canal global repris de la reponse (%d)' % (gch + 1), J("+document.querySelector('#midiCh').value")==gch+1)
        chk(mode + ' : libelle de detection', 'MIDIOUT2' in J("document.querySelector('#midiState').textContent"))
        chk(mode + ' : aucun message vers les autres instruments', not J("window.__other"))
        if mode == 'slow':   # repli : on n'attend que quelques programmes pour garder un test court (N_PROG est une constante)
            J("window.__stop=setTimeout(()=>{abortFetch=true},9000)")
        J("fetchBank()")
        pg.wait_for_function("!fetching", timeout=70000)
        n = J("Object.keys(store.patches).length"); txt = J("document.querySelector('#lastIn').textContent")
        if mode == 'fast':
            chk('mode rapide : 500 programmes recus', n == 500)
            chk('numerotation exacte (nom = P<n>)', J("[0,99,100,250,499].every(k=>Codec.nameOf(store.patches[k])==='P'+k)"))
            chk('aucun Program Change envoye (le synthe ne bouge pas)', J("!window.__out.some(m=>(m[0]&0xF0)===0xC0||((m[0]&0xF0)===0xB0&&m[1]===32))"))
            chk('requetes 0x1C = 500, sur le canal detecte', J("window.__reqs")==500)
            chk('libelle : mode rapide', 'mode rapide' in txt or 'fast mode' in txt)
            chk('lastDump renseigne', J("!!store.lastDump"))
        else:
            chk('repli lent declenche (pas de reponse 0x1C)', ('mode lent' in txt or 'slow mode' in txt) and ('pas de réponse' in txt or 'no answer' in txt))
            chk('repli : programmes lus via PC + 0x10', n >= 1 and J("Codec.nameOf(store.patches[0])")=='P0')
        chk('pas d\'erreur JS', not errs); print('   ', txt[:150]); b.close()
sys.exit(0 if ok else 1)
