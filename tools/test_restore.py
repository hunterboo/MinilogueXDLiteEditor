# Restauration d'une sauvegarde .syx : un patch importe qui differe du synthe est marque modifie, survit au redemarrage (champ « synth »
# du JSON) et « Enregistrer les patchs modifies » l'ecrit dans le synthe. Synthe simule (memoire 500 patchs), aucun materiel.
import sys, pathlib
from playwright.sync_api import sync_playwright
root = pathlib.Path(__file__).resolve().parent.parent
INIT = """
window.__store=null;
window.api={ readStore: async()=>window.__store?{ok:true,text:window.__store,path:'x'}:{ok:false},
  writeStore: async t=>{window.__store=t; return {ok:true,path:'x'};}, writeBackup: async()=>({ok:true,path:'bak.syx'}),
  openSyx: async()=>({ok:true,name:'sauvegarde.syx',data:window.__file}), saveSyx: async(n,d)=>{window.__saved=Array.from(d); return {ok:true};} };
const mem={}; for(let n=0;n<500;n++){const d=new Uint8Array(1024); d.set([0x50,0x52,0x4F,0x47]); const nm='S'+n; for(let i=0;i<nm.length;i++) d[4+i]=nm.charCodeAt(i); mem[n]=d;}
window.__mem=mem; let bank=0,pc=0;
const inp={id:'i',name:'MIDIIN2 (minilogue xd)',state:'connected',type:'input',onmidimessage:null};
const reply=m=>setTimeout(()=>inp.onmidimessage&&inp.onmidimessage({data:Uint8Array.from(m),target:inp}),2);
const out={id:'o',name:'MIDIOUT2 (minilogue xd)',state:'connected',type:'output',send:m=>{ m=Array.from(m);
  if(m[0]===0xF0&&m[1]===0x42&&m[2]===0x50) reply([0xF0,0x42,0x50,0x01,0,m[4],0x51,1,0,0,2,0,10,0,0xF7]);
  else if(m[0]===0xB0&&m[1]===32) bank=m[2]; else if(m[0]===0xC0) pc=m[1];
  else if(m[0]===0xF0&&m[6]===0x1C){ const n=m[7]|(m[8]<<7); reply(Codec.buildProgram(mem[n],n,0)); }
  else if(m[0]===0xF0&&m[6]===0x4C){ const c=Codec.classify(Uint8Array.from(m)); mem[c.n]=c.data; }
  else if(m[0]===0xF0&&m[6]===0x10){ reply(Codec.buildCurrent(mem[bank*100+pc],0)); } }};
navigator.requestMIDIAccess=async()=>({inputs:new Map([['i',inp]]),outputs:new Map([['o',out]]),onstatechange:null});
window.confirm=()=>true;
"""
ok = True
def chk(n, c):
    global ok; ok &= bool(c); print('OK  ' if c else 'FAIL', n)
with sync_playwright() as p:
    b = p.chromium.launch(); pg = b.new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e))); pg.add_init_script(INIT)
    pg.goto((root/'renderer/index.html').as_uri()); pg.wait_for_timeout(800); J = pg.evaluate
    J("fetchBank()"); pg.wait_for_function("!fetching", timeout=60000)
    chk('500 patchs recuperes, aucun modifie', J("Object.keys(store.patches).length")==500 and J("modifiedList().length")==0)
    J("document.querySelector('#btnExport').click()"); pg.wait_for_timeout(200)
    chk('sauvegarde .syx = 500 dumps', J("Codec.splitSyx(Uint8Array.from(window.__saved)).length")==500)
    # fichier a importer : les patchs 3 et 250 renommes (sauvegarde plus ancienne), le 7 identique
    J("""(()=>{ const out=[]; for (const n of [3,7,250]) { const d=Uint8Array.from(window.__mem[n]); if(n!==7) Codec.setName(d,'OLD '+n); out.push(...Codec.buildProgram(d,n,0)); } window.__file=Uint8Array.from(out); })()""")
    J("document.querySelector('#btnImport').click()"); pg.wait_for_timeout(1500)
    chk('import : 2 patchs marques modifies (3 et 250)', J("modifiedList()")==[3,250])
    chk("message d'import", '2' in J("document.querySelector('#lastIn').textContent"))
    chk('JSON : champ synth pour les seuls patchs modifies', J("(()=>{const j=JSON.parse(window.__store); return !!j.patches['003'].synth && !!j.patches['250'].synth && !j.patches['007'].synth;})()"))
    st = J("window.__store")
    pg.reload(); pg.add_init_script("window.__store=%s;" % __import__('json').dumps(st)); pg.reload(); pg.wait_for_timeout(800)
    chk('apres redemarrage : toujours 2 modifies', J("modifiedList()")==[3,250])
    J("storeModified()"); pg.wait_for_function("!fetching", timeout=30000); pg.wait_for_timeout(200)
    chk('restauration : le synthe contient les anciens noms', J("Codec.nameOf(window.__mem[3])")=='OLD 3' and J("Codec.nameOf(window.__mem[250])")=='OLD 250')
    chk('plus aucun patch modifie apres verification', J("modifiedList().length")==0)
    chk("pas d'erreur JS", not errs); print('   ', J("document.querySelector('#lastOut').textContent")[:140]); b.close()
sys.exit(0 if ok else 1)
