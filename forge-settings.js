/* forge-settings.js — shared StoryForge settings: API keys, defaults, and the media library.
   Loaded as a classic script (sets window.ForgeSettings / window.ForgeLibrary). Module pages may
   `import './forge-settings.js'` for side effects and then use the same globals. */
(function(){
'use strict';
const LS='forge:settings';
const KEY_DEFS=[
  { id:'gemini', label:'Gemini API keys', multi:true, help:'Google AI Studio', url:'https://aistudio.google.com/apikey',
    legacy:['forge:geminiKey','sf_gemini_key','forge:cv:gemkey'], single:['sf_gemini_key','forge:cv:gemkey'] },
  { id:'groq', label:'Groq API keys', multi:true, help:'Groq Console', url:'https://console.groq.com/keys',
    legacy:['forge:groqKey','sf_groq_key'], single:['sf_groq_key'] },
  { id:'pixabay', label:'Pixabay API keys', multi:true, help:'Pixabay API docs', url:'https://pixabay.com/api/docs/',
    legacy:['forge:pixabayKey','ab5:pix'], single:['ab5:pix'] },
  { id:'pexels', label:'Pexels API key', multi:false, help:'Pexels API', url:'https://www.pexels.com/api/',
    legacy:['forge:pexelsKey','sf_pexels_key'] },
  { id:'huggingface', label:'Hugging Face token', multi:false, help:'Hugging Face tokens', url:'https://huggingface.co/settings/tokens',
    legacy:['forge:hfToken','sf_avatar_hf_token','ab6:hf'] },
  { id:'magichour', label:'Magic Hour API key', multi:false, help:'Magic Hour developer', url:'https://magichour.ai/developer?tab=api-keys',
    legacy:['sf_avatar_mh_key'] }
];
const PREF_MAP={ format:'forge:set:format', quality:'forge:set:quality', voice:'forge:voice', people:'forge:people' };
const listeners=new Set();
function load(){ try{ const s=JSON.parse(localStorage.getItem(LS)||'null'); return s && typeof s==='object' ? { keys:s.keys||{}, prefs:s.prefs||{} } : { keys:{}, prefs:{} }; }catch{ return { keys:{}, prefs:{} }; } }
function persist(s){ try{ localStorage.setItem(LS,JSON.stringify(s)); }catch(e){ console.warn('Could not save settings',e); } mirror(s); listeners.forEach(fn=>{ try{ fn(s); }catch(e){ console.warn(e); } }); }
function firstToken(v){ return String(v||'').split(/[\s,;]+/).map(x=>x.trim()).filter(Boolean)[0]||''; }
function mirror(s){
  for(const d of KEY_DEFS){
    const v=String(s.keys[d.id]||'').trim();
    for(const k of d.legacy){
      const val=d.single && d.single.includes(k) ? firstToken(v) : v;
      if(val) localStorage.setItem(k,val); else localStorage.removeItem(k);
    }
  }
  for(const id in PREF_MAP){ const v=s.prefs[id]; const k=PREF_MAP[id]; if(v==null || v==='') localStorage.removeItem(k); else localStorage.setItem(k,String(v)); }
}
function normalize(id,value){
  const d=KEY_DEFS.find(x=>x.id===id); if(!d) return String(value||'').trim();
  if(!d.multi) return String(value||'').trim();
  return [...new Set(String(value||'').split(/[\s,;]+/).map(x=>x.trim()).filter(x=>x.length>5))].join('\n');
}
const ForgeSettings={
  KEY_DEFS,
  get(id){ return String(load().keys[id]||''); },
  set(id,value){ const s=load(); s.keys[id]=normalize(id,value); persist(s); },
  clear(id){ const s=load(); delete s.keys[id]; persist(s); },
  has(id){ return !!String(load().keys[id]||'').trim(); },
  all(){ return load(); },
  getPref(id){ return load().prefs[id]; },
  setPref(id,value){ const s=load(); if(value==null || value==='') delete s.prefs[id]; else s.prefs[id]=value; persist(s); },
  onChange(fn){ listeners.add(fn); return ()=>listeners.delete(fn); },
  mask(v){ v=String(v||'').trim(); if(!v) return ''; const t=firstToken(v); return '••••'+t.slice(-4); },
  status(id){ const v=this.get(id); if(!v) return 'Not saved'; const n=v.split(/\s+/).filter(Boolean).length; return 'Saved · '+n+' key'+(n>1?'s':'')+' · ends …'+firstToken(v).slice(-4); },
  importText(text){
    const found={ gemini:[], groq:[], pixabay:[], huggingface:[] };
    const gem=String(text||'').match(/AIza[0-9A-Za-z_\-]{30,}|AQ\.[0-9A-Za-z_\-.]{20,}/g)||[];
    const groq=String(text||'').match(/gsk_[0-9A-Za-z]{20,}/g)||[];
    const pix=String(text||'').match(/\b\d{4,12}-[0-9a-f]{20,40}\b/gi)||[];
    const hf=String(text||'').match(/hf_[0-9A-Za-z]{20,}/g)||[];
    found.gemini=[...new Set(gem)]; found.groq=[...new Set(groq)]; found.pixabay=[...new Set(pix.map(x=>x.toLowerCase()))]; found.huggingface=[...new Set(hf)];
    const s=load(); let added=0;
    for(const id in found){ if(!found[id].length) continue; const cur=new Set(String(s.keys[id]||'').split(/[\s,;]+/).filter(Boolean)); found[id].forEach(k=>{ if(!cur.has(k)){ cur.add(k); added++; } }); s.keys[id]=[...cur].join('\n'); }
    if(added) persist(s);
    return { added, found };
  },
  scanBrowser(){
    const s=load(); let added=0;
    const add=(id,tokens)=>{ tokens=[...new Set((tokens||[]).map(x=>String(x||'').trim()).filter(Boolean))]; if(!tokens.length) return; const cur=new Set(String(s.keys[id]||'').split(/[\s,;]+/).filter(Boolean)); tokens.forEach(k=>{ if(!cur.has(k)){ cur.add(k); added++; } }); s.keys[id]=[...cur].join('\n'); };
    const patterns={ gemini:/AIza[0-9A-Za-z_\-]{30,}|AQ\.[0-9A-Za-z_\-.]{20,}/g, groq:/gsk_[0-9A-Za-z]{20,}/g, pixabay:/\b\d{4,12}-[0-9a-f]{20,40}\b/gi, huggingface:/hf_[0-9A-Za-z]{20,}/g };
    const found={ gemini:[], groq:[], pixabay:[], huggingface:[] };
    try{
      for(let i=0;i<localStorage.length;i++){
        const k=localStorage.key(i); if(!k) continue;
        const v=localStorage.getItem(k)||''; if(v.length>300000) continue;
        for(const id in patterns){ const m=v.match(patterns[id])||[]; found[id].push(...m); }
      }
    }catch{}
    for(const id in found){ if(id==='pixabay') found[id]=found[id].map(x=>x.toLowerCase()); add(id,found[id]); }
    for(const d of KEY_DEFS){ if(d.multi) continue; const vals=[]; for(const k of d.legacy){ try{ const v=localStorage.getItem(k); if(v) vals.push(v); }catch{} } add(d.id,vals); }
    if(added) persist(s);
    return { added };
  }
};

/* ---------- shared media library (the same 'storyforge' database the tools use) ---------- */
let DBP=null;
function idb(){ return DBP||(DBP=new Promise((res,rej)=>{ const r=indexedDB.open('storyforge',3); r.onupgradeneeded=()=>{ const db=r.result; for(const st of ['sounds','bgs','voices']) if(!db.objectStoreNames.contains(st)) db.createObjectStore(st,{ keyPath:'id' }); }; r.onsuccess=()=>res(r.result); r.onerror=()=>rej(r.error); })); }
const ForgeLibrary={
  async list(store){ const db=await idb(); return new Promise((res,rej)=>{ const q=db.transaction(store).objectStore(store).getAll(); q.onsuccess=()=>res(q.result||[]); q.onerror=()=>rej(q.error); }); },
  async get(store,id){ const db=await idb(); return new Promise((res,rej)=>{ const q=db.transaction(store).objectStore(store).get(id); q.onsuccess=()=>res(q.result||null); q.onerror=()=>rej(q.error); }); },
  async put(store,rec){ const db=await idb(); return new Promise((res,rej)=>{ const t=db.transaction(store,'readwrite'); t.objectStore(store).put(rec); t.oncomplete=()=>res(); t.onerror=()=>rej(t.error); t.onabort=()=>rej(t.error||new Error('storage full')); }); },
  async del(store,id){ const db=await idb(); return new Promise((res,rej)=>{ const t=db.transaction(store,'readwrite'); t.objectStore(store).delete(id); t.oncomplete=()=>res(); t.onerror=()=>rej(t.error); t.onabort=()=>rej(t.error||new Error('storage full')); }); },
  newId(){ return Date.now().toString(36)+Math.random().toString(36).slice(2,7); },
  url(rec){ return rec && rec.blob ? URL.createObjectURL(rec.blob) : ''; }
};
window.ForgeSettings=ForgeSettings;
window.ForgeLibrary=ForgeLibrary;
})();
