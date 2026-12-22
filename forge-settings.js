/* forge-settings.js — shared keys, defaults and media library for every PageForge tool.
   Loaded as a module by the tools that need it. Everything is kept in this browser only. */

const SETTINGS_KEY='forge:settings:v1';
const DEFAULTS={ format:'9:16', quality:'1080', voice:'', people:'nowomen', bgSound:'', srcMode:'ai' };

const KEY_DEFS=[
  { id:'gemini', label:'Gemini API keys', multi:true, help:'Google AI Studio', url:'https://aistudio.google.com/app/apikey',
    legacy:['forge:geminiKey','sf_gemini_key','forge:cv:gemkey'], single:['sf_gemini_key','forge:cv:gemkey'] },
  { id:'groq', label:'Groq API keys', multi:true, help:'Groq Console', url:'https://console.groq.com/keys',
    legacy:['forge:groqKey','sf_groq_key'], single:['sf_groq_key'] },
  { id:'pixabay', label:'Pixabay API keys', multi:true, help:'Pixabay API docs', url:'https://pixabay.com/api/docs/',
    legacy:['forge:pixabayKey','ab5:pix'], single:['ab5:pix'] },
  { id:'pexels', label:'Pexels API keys', multi:true, help:'Pexels API', url:'https://www.pexels.com/api/',
    legacy:['forge:pexelsKey','sf_pexels_key'] },
  { id:'huggingface', label:'Hugging Face tokens', multi:true, help:'Hugging Face tokens', url:'https://huggingface.co/settings/tokens',
    legacy:['forge:hfToken','sf_avatar_hf_token','ab6:hf'] },
  { id:'giphy', label:'Giphy API keys', multi:true, help:'Giphy Developer', url:'https://developers.giphy.com/dashboard/',
    legacy:['forge:giphyKey'] },
  { id:'freesound', label:'Freesound tokens', multi:true, help:'Freesound API', url:'https://freesound.org/apiv2/apply/',
    legacy:['forge:freesoundKey'] },
  { id:'jamendo', label:'Jamendo Client IDs', multi:true, help:'Jamendo Dev Portal', url:'https://devportal.jamendo.com/',
    legacy:['forge:jamendoKey'] },
  { id:'magichour', label:'Magic Hour API keys', multi:true, help:'Magic Hour API keys', url:'https://magichour.ai/developer?tab=api-keys',
    legacy:['sf_avatar_mh_key'] },
  { id:'elevenlabs', label:'ElevenLabs API keys', multi:true, help:'ElevenLabs API keys', url:'https://elevenlabs.io/app/settings/api-keys',
    legacy:['forge:elevenlabsKey'] }
];

function load(){ try{ const s=JSON.parse(localStorage.getItem(SETTINGS_KEY)||'null'); return s && typeof s==='object' ? s : { keys:{}, defaults:{...DEFAULTS} }; }catch{ return { keys:{}, defaults:{...DEFAULTS} }; } }
function persist(s){ try{ localStorage.setItem(SETTINGS_KEY,JSON.stringify(s)); }catch{} }
function tokens(s,id){ return String((s.keys&&s.keys[id])||'').split(/[\s,;]+/).map(x=>x.trim()).filter(Boolean).slice(0,25); }
function mirror(id,single){
  const def=KEY_DEFS.find(d=>d.id===id); if(!def) return;
  const vals=tokens(load(),id);
  for(const k of def.legacy||[]) localStorage.setItem(k, vals.length ? (single && single.includes(k) ? vals[0] : vals.join('\n')) : '');
}
function migrateLegacy(){
  const s=load(); let changed=false;
  for(const d of KEY_DEFS){
    const found=[];
    for(const k of d.legacy||[]){ try{ const v=localStorage.getItem(k); if(v) found.push(...v.split(/[\s,;]+/).map(x=>x.trim()).filter(Boolean)); }catch{} }
    if(found.length && !tokens(s,d.id).length){ s.keys[d.id]=[...new Set(found)].slice(0,25).join('\n'); changed=true; }
  }
  if(changed) persist(s);
  for(const d of KEY_DEFS) mirror(d.id,d.single||[]);
}

export const ForgeSettings={
  defs:KEY_DEFS,
  get(id){ return tokens(load(),id); },
  first(id){ return tokens(load(),id)[0]||''; },
  set(id,value){ const s=load(); s.keys=s.keys||{}; s.keys[id]=String(value||'').split(/[\s,;]+/).map(x=>x.trim()).filter(Boolean).slice(0,25).join('\n'); persist(s); mirror(id,(KEY_DEFS.find(d=>d.id===id)||{}).single||[]); },
  clear(id){ const s=load(); if(s.keys) delete s.keys[id]; persist(s); mirror(id,(KEY_DEFS.find(d=>d.id===id)||{}).single||[]); },
  has(id){ return tokens(load(),id).length>0; },
  defaults(){ const s=load(); return {...DEFAULTS,...(s.defaults||{})}; },
  setDefault(k,v){ const s=load(); s.defaults={...DEFAULTS,...(s.defaults||{}),[k]:v}; persist(s); },
  exportJSON(){ return JSON.stringify(load(),null,2); },
  importJSON(text){ try{ const s=JSON.parse(text); if(!s || typeof s!=='object') return false; s.defaults={...DEFAULTS,...(s.defaults||{})}; s.keys=s.keys||{}; persist(s); for(const d of KEY_DEFS) mirror(d.id,d.single||[]); return true; }catch{ return false; } },
  scanBrowser(){
    const s=load(); let added=0;
    const add=(id,toks)=>{ toks=[...new Set((toks||[]).map(x=>String(x||'').trim()).filter(Boolean))]; if(!toks.length) return; const cur=new Set(String(s.keys[id]||'').split(/[\s,;]+/).filter(Boolean)); toks=toks.slice(0,Math.max(0,25-cur.size)); if(!toks.length) return; toks.forEach(k=>{ if(!cur.has(k)){ cur.add(k); added++; } }); s.keys[id]=[...cur].slice(0,25).join('\n'); };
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
    if(added){ persist(s); for(const d of KEY_DEFS) mirror(d.id,d.single||[]); }
    return { added };
  },
  importText(text){
    const s=load(); let added=0;
    const add=(id,toks)=>{ toks=[...new Set((toks||[]).map(x=>String(x||'').trim()).filter(Boolean))]; if(!toks.length) return; const cur=new Set(String(s.keys[id]||'').split(/[\s,;]+/).filter(Boolean)); toks=toks.slice(0,Math.max(0,25-cur.size)); if(!toks.length) return; toks.forEach(k=>{ if(!cur.has(k)){ cur.add(k); added++; } }); s.keys[id]=[...cur].slice(0,25).join('\n'); };
    const patterns={ gemini:/AIza[0-9A-Za-z_\-]{30,}|AQ\.[0-9A-Za-z_\-.]{20,}/g, groq:/gsk_[0-9A-Za-z]{20,}/g, pixabay:/\b\d{4,12}-[0-9a-f]{20,40}\b/gi, huggingface:/hf_[0-9A-Za-z]{20,}/g };
    const found={ gemini:[], groq:[], pixabay:[], huggingface:[] };
    const t=String(text||'');
    for(const id in patterns){ const m=t.match(patterns[id])||[]; found[id].push(...m); }
    for(const id in found){ if(id==='pixabay') found[id]=found[id].map(x=>x.toLowerCase()); add(id,found[id]); }
    for(const d of KEY_DEFS){ if(d.multi) continue; const vals=[]; for(const k of d.legacy){ try{ const v=localStorage.getItem(k); if(v) vals.push(v); }catch{} } add(d.id,vals); }
    if(added){ persist(s); for(const d of KEY_DEFS) mirror(d.id,d.single||[]); }
    return { added };
  },
  status(id){ const n=tokens(load(),id).length; return n ? (n+' key'+(n>1?'s':'')+' saved') : 'not set'; },
  getPref(k){ return this.defaults()[k]; },
  setPref(k,v){ this.setDefault(k,v); }
};
ForgeSettings.KEY_DEFS=KEY_DEFS;
migrateLegacy();

/* ---------- shared media library (IndexedDB "storyforge") ---------- */
const DB_NAME='storyforge', DB_VERSION=5;
let DBP=null, MIGP=null;
function idb(){ return DBP||(DBP=new Promise((res,rej)=>{ const r=indexedDB.open(DB_NAME,DB_VERSION); r.onupgradeneeded=()=>{ const db=r.result; for(const st of ['sounds','bgs','bgImages','bgVideos','voices','brolls','results']) if(!db.objectStoreNames.contains(st)) db.createObjectStore(st,{ keyPath:'id' }); }; r.onsuccess=()=>res(r.result); r.onerror=()=>rej(r.error); })); }
function req(p){ return new Promise((res,rej)=>{ p.onsuccess=()=>res(p.result); p.onerror=()=>rej(p.error); }); }
async function all(store){ const db=await idb(); return req(db.transaction(store).objectStore(store).getAll()); }
async function get(store,id){ const db=await idb(); return req(db.transaction(store).objectStore(store).get(id)); }
async function put(store,rec){ const db=await idb(); await new Promise((res,rej)=>{ const t=db.transaction(store,'readwrite'); t.objectStore(store).put(rec); t.oncomplete=()=>res(); t.onerror=()=>rej(t.error); t.onabort=()=>rej(t.error||new Error('storage full')); }); }
async function del(store,id){ const db=await idb(); await new Promise((res,rej)=>{ const t=db.transaction(store,'readwrite'); t.objectStore(store).delete(id); t.oncomplete=()=>res(); t.onerror=()=>rej(t.error); t.onabort=()=>rej(t.error||new Error('storage full')); }); }
async function clear(store){ const db=await idb(); await new Promise((res,rej)=>{ const t=db.transaction(store,'readwrite'); t.objectStore(store).clear(); t.oncomplete=()=>res(); t.onerror=()=>rej(t.error); t.onabort=()=>rej(t.error||new Error('storage full')); }); }

function newId(){ return Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,9); }
function kindOf(fileOrType){
  const f=(fileOrType && typeof fileOrType==='object') ? fileOrType : null;
  const t=(typeof fileOrType==='string' ? fileOrType : (f && f.type) || '') + ' ' + ((f && f.name) || '');
  if(t.startsWith('video/') || /\.(mp4|mov|webm|mkv|m4v)\b/i.test(t)) return 'video';
  if(t.startsWith('image/') || /\.(png|jpe?g|gif|webp|bmp|svg)\b/i.test(t)) return 'image';
  if(t.startsWith('audio/') || /\.(mp3|wav|ogg|m4a|aac|flac)\b/i.test(t)) return 'audio';
  return '';
}
function bgKind(rec){ return rec && (rec.kind==='video' || rec.type==='vid' || rec.type==='video') ? 'video' : 'image'; }

async function migrate(){
  if(MIGP) return MIGP;
  MIGP=(async()=>{
    if(localStorage.getItem('forge:libMigrated:v1')) return;
    try{
      const db=await idb();
      if(db.objectStoreNames.contains('bgs')){
        const old=await all('bgs');
        for(const r of old){
          const kind=bgKind(r)==='video' ? 'video' : 'image';
          const store=kind==='video' ? 'bgVideos' : 'bgImages';
          await put(store,{ id:r.id||newId(), name:r.name||'background', kind, blob:r.blob });
        }
        await clear('bgs');
      }
      localStorage.setItem('forge:libMigrated:v1','1');
    }catch(e){ console.warn('media library migration skipped',e); }
  })();
  return MIGP;
}

export const ForgeLibrary={
  newId, kindOf,
  async listSounds(){ await migrate(); return (await all('sounds')).sort((a,b)=>String(a.name).localeCompare(String(b.name))); },
  async putSound(file,name,id){ await migrate(); const rec={ id:id||newId(), name:name||file.name||'sound', blob:file }; await put('sounds',rec); return rec; },
  async delSound(id){ await migrate(); await del('sounds',id); },
  async getSound(id){ await migrate(); return get('sounds',id); },
  async clearSounds(){ await migrate(); await clear('sounds'); },

  async listBgImages(){ await migrate(); return (await all('bgImages')).sort((a,b)=>String(a.name).localeCompare(String(b.name))); },
  async listBgVideos(){ await migrate(); return (await all('bgVideos')).sort((a,b)=>String(a.name).localeCompare(String(b.name))); },
  async listBackgrounds(){ await migrate(); const [i,v]=await Promise.all([all('bgImages'),all('bgVideos')]); return [...i.map(r=>({...r,kind:'image',type:'img'})),...v.map(r=>({...r,kind:'video',type:'vid'}))].sort((a,b)=>String(a.name).localeCompare(String(b.name))); },
  async putBackground(file,name,id){ await migrate(); const kind=kindOf(file); if(kind!=='image' && kind!=='video') throw new Error('not an image or video'); const store=kind==='video' ? 'bgVideos' : 'bgImages'; const rec={ id:id||newId(), name:name||file.name||'background', kind, blob:file }; await put(store,rec); return rec; },
  async delBackground(id){ await migrate(); await del('bgImages',id); await del('bgVideos',id); },
  async clearBackgrounds(){ await migrate(); await clear('bgImages'); await clear('bgVideos'); },

  async listVoices(){ await migrate(); return (await all('voices')).sort((a,b)=>String(a.name).localeCompare(String(b.name))); },
  async putVoice(file,name,id){ await migrate(); const rec={ id:id||newId(), name:name||file.name||'voice sample', type:file.type||'audio/wav', blob:file }; await put('voices',rec); return rec; },
  async delVoice(id){ await migrate(); await del('voices',id); },
  async getVoice(id){ await migrate(); return get('voices',id); },
  async clearVoices(){ await migrate(); await clear('voices'); },

  async listBrolls(){ await migrate(); return (await all('brolls')).sort((a,b)=>String(a.name).localeCompare(String(b.name))); },
  async putBroll(file,meta,id){ await migrate(); const kind=kindOf(file); if(kind!=='image' && kind!=='video') throw new Error('not an image or video'); const rec={ id:id||(meta&&meta.id)||newId(), name:(meta&&meta.name)||file.name||'b-roll', kind, blob:file, tags:(meta&&meta.tags)||'', source:(meta&&meta.source)||'', query:(meta&&meta.query)||'', duration:(meta&&meta.duration)||0 }; await put('brolls',rec); return rec; },
  async delBroll(id){ await migrate(); await del('brolls',id); },
  async clearBrolls(){ await migrate(); await clear('brolls'); },

  async listResults(){ await migrate(); return (await all('results')).sort((a,b)=>(b.created||0)-(a.created||0)); },
  async putResult(blob,name,meta,id){ await migrate(); const kind=kindOf(blob)||'video'; const rec={ id:id||newId(), name:name||'result', kind, blob, tool:(meta&&meta.tool)||'', created:Date.now(), size:(blob&&blob.size)||0 }; await put('results',rec); return rec; },
  async getResult(id){ await migrate(); return get('results',id); },
  async delResult(id){ await migrate(); await del('results',id); },

  url(rec){ return rec && rec.blob ? URL.createObjectURL(rec.blob) : ''; },
  async get(store,id){
    if(store==='sounds') return this.getSound(id);
    if(store==='voices') return this.getVoice(id);
    if(store==='bgs') return get('bgImages',id).then(r=>r||get('bgVideos',id));
    if(store==='bgImages') return get('bgImages',id);
    if(store==='bgVideos') return get('bgVideos',id);
    if(store==='brolls') return get('brolls',id);
    if(store==='results') return get('results',id);
    return null;
  },
  async list(store){
    if(store==='bgs') return this.listBackgrounds();
    if(store==='sounds') return this.listSounds();
    if(store==='voices') return this.listVoices();
    if(store==='brolls') return this.listBrolls();
    if(store==='bgImages') return this.listBgImages();
    if(store==='bgVideos') return this.listBgVideos();
    if(store==='results') return this.listResults();
    return [];
  },
  async put(store,rec){
    if(store==='bgs'){ const kind=rec.type==='vid'||rec.type==='video'||rec.kind==='video' ? 'video' : 'image'; const file=rec.blob||rec; const name=rec.name; const out=await this.putBackground(file,name,rec.id); return {...out,type:kind==='video'?'vid':'img'}; }
    if(store==='sounds') return this.putSound(rec.blob||rec,rec.name,rec.id);
    if(store==='voices') return this.putVoice(rec.blob||rec,rec.name,rec.id);
    if(store==='brolls') return this.putBroll(rec.blob||rec,rec,rec.id);
    if(store==='bgImages'){ const file=rec.blob||rec; const out=await this.putBackground(file,rec.name,rec.id); return out; }
    if(store==='bgVideos'){ const file=rec.blob||rec; const out=await this.putBackground(file,rec.name,rec.id); return out; }
    if(store==='results') return this.putResult(rec.blob||rec,rec.name,rec,rec.id);
    throw new Error('unknown store '+store);
  },
  async del(store,id){
    if(store==='bgs') return this.delBackground(id);
    if(store==='sounds') return this.delSound(id);
    if(store==='voices') return this.delVoice(id);
    if(store==='brolls') return this.delBroll(id);
    if(store==='bgImages') return del('bgImages',id);
    if(store==='bgVideos') return del('bgVideos',id);
    if(store==='results') return this.delResult(id);
  }
};

if(typeof window!=='undefined'){ window.ForgeSettings=ForgeSettings; window.ForgeLibrary=ForgeLibrary; }
