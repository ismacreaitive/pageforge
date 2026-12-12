/* forge-canva.js — connect a Canva account and pull designs/assets into PageForge.
   Uses the Canva Connect API through a small serverless proxy (Vercel api/canva.js,
   with a Netlify fallback) so the client secret never has to live in the browser. */

const LS={ clientId:'forge:canvaClientId', clientSecret:'forge:canvaClientSecret', tokens:'forge:canvaTokens' };
const SS={ verifier:'forge:canvaVerifier', state:'forge:canvaState' };
const ENDPOINTS=['/api/canva','/.netlify/functions/canva'];
let endpointIdx=0;
const SCOPES='design:meta:read design:content:read profile:read asset:read';
const REDIRECT='canva-callback.html';

function b64url(buf){ return btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,''); }
function rand(n){ const a=new Uint8Array(n); crypto.getRandomValues(a); return b64url(a.buffer); }
async function sha256(text){ return crypto.subtle.digest('SHA-256',new TextEncoder().encode(text)); }

export const ForgeCanva={
  get clientId(){ return localStorage.getItem(LS.clientId)||''; },
  set clientId(v){ localStorage.setItem(LS.clientId,String(v||'').trim()); },
  get clientSecret(){ return localStorage.getItem(LS.clientSecret)||''; },
  set clientSecret(v){ localStorage.setItem(LS.clientSecret,String(v||'').trim()); },
  get tokens(){ try{ return JSON.parse(localStorage.getItem(LS.tokens)||'null'); }catch{ return null; } },
  set tokens(v){ if(v) localStorage.setItem(LS.tokens,JSON.stringify(v)); else localStorage.removeItem(LS.tokens); },
  get connected(){ const t=this.tokens; return !!(t && t.access_token); },
  redirectUri(){ return location.origin+'/'+REDIRECT; },

  async connect(){
    const clientId=this.clientId;
    if(!clientId) throw new Error('Add your Canva Client ID in Settings first.');
    const verifier=rand(48), state=rand(24);
    const challenge=b64url(await sha256(verifier));
    sessionStorage.setItem(SS.verifier,verifier); sessionStorage.setItem(SS.state,state);
    const u=new URL('https://www.canva.com/api/oauth/authorize');
    u.searchParams.set('response_type','code');
    u.searchParams.set('client_id',clientId);
    u.searchParams.set('redirect_uri',this.redirectUri());
    u.searchParams.set('scope',SCOPES);
    u.searchParams.set('code_challenge',challenge);
    u.searchParams.set('code_challenge_method','S256');
    u.searchParams.set('state',state);
    location.href=u.toString();
  },

  async handleCallback(){
    const q=new URLSearchParams(location.search);
    const code=q.get('code'), state=q.get('state'), err=q.get('error');
    if(err) throw new Error('Canva said: '+(q.get('error_description')||err));
    if(!code) throw new Error('No authorization code returned.');
    const savedState=sessionStorage.getItem(SS.state), verifier=sessionStorage.getItem(SS.verifier);
    sessionStorage.removeItem(SS.state); sessionStorage.removeItem(SS.verifier);
    if(!savedState || state!==savedState) throw new Error('State mismatch. Please try connecting again.');
    if(!verifier) throw new Error('Missing PKCE verifier. Please try connecting again.');
    const data=await this._call('exchange',{ code, codeVerifier:verifier, redirectUri:this.redirectUri(), clientId:this.clientId, clientSecret:this.clientSecret });
    this.tokens={ access_token:data.access_token, refresh_token:data.refresh_token||'', expires_at:Date.now()+((data.expires_in||14400)-60)*1000, scope:data.scope||'' };
    return data;
  },

  async _call(action,payload){
    const body=JSON.stringify({ action, ...payload });
    let lastErr=null;
    for(let i=0;i<ENDPOINTS.length;i++){
      const ep=ENDPOINTS[(endpointIdx+i)%ENDPOINTS.length];
      try{
        const res=await fetch(ep,{ method:'POST', headers:{ 'Content-Type':'application/json' }, body });
        const data=await res.json().catch(()=>({}));
        if(res.status===404 || res.status===405){ lastErr=new Error('proxy not found'); continue; }
        endpointIdx=(endpointIdx+i)%ENDPOINTS.length;
        if(!res.ok) throw new Error(data.error||('Canva request failed ('+res.status+')'));
        return data;
      }catch(e){ lastErr=e; if(e && e.message && e.message!=='proxy not found') throw e; }
    }
    throw lastErr||new Error('Canva proxy not found. Deploy the api/canva.js function.');
  },

  async token(){
    const t=this.tokens;
    if(!t || !t.access_token) throw new Error('Connect your Canva account in Settings first.');
    if(t.expires_at && Date.now()>t.expires_at && t.refresh_token){
      try{
        const data=await this._call('refresh',{ refreshToken:t.refresh_token, clientId:this.clientId, clientSecret:this.clientSecret });
        this.tokens={ ...t, access_token:data.access_token, refresh_token:data.refresh_token||t.refresh_token, expires_at:Date.now()+((data.expires_in||14400)-60)*1000 };
      }catch(e){ this.tokens=null; throw new Error('Canva session expired. Connect again in Settings.'); }
    }
    return this.tokens.access_token;
  },

  async api(path,opts={}){
    const accessToken=await this.token();
    const p=path.startsWith('/') ? path : '/'+path;
    return this._call('api',{ accessToken, method:opts.method||'GET', path:p, body:opts.body, query:opts.query });
  },

  async listDesigns({ query='', continuation='', limit=25, ownership='any', sort_by='relevance' }={}){
    const params=new URLSearchParams();
    if(query) params.set('query',query);
    if(continuation) params.set('continuation',continuation);
    params.set('ownership',ownership); params.set('sort_by',sort_by); params.set('limit',String(limit));
    return this.api('/v1/designs?'+params.toString());
  },

  async listFolderItems(folderId,{ itemTypes='design,image', continuation='', limit=50, sort_by='modified_descending' }={}){
    const params=new URLSearchParams();
    if(continuation) params.set('continuation',continuation);
    params.set('item_types',itemTypes); params.set('limit',String(limit)); params.set('sort_by',sort_by);
    return this.api('/v1/folders/'+encodeURIComponent(folderId)+'/items?'+params.toString());
  },

  async exportDesign(designId,format){
    const body={ design_id:designId, format };
    return this.api('/v1/exports',{ method:'POST', body });
  },

  async exportStatus(exportId){ return this.api('/v1/exports/'+encodeURIComponent(exportId)); },

  async waitExport(exportId,timeoutMs=180000){
    const t0=Date.now();
    while(Date.now()-t0<timeoutMs){
      const r=await this.exportStatus(exportId);
      const job=r.job||{};
      if(job.status==='success') return job;
      if(job.status==='failed') throw new Error(job.error && job.error.message || 'Canva export failed');
      await new Promise(r=>setTimeout(r,2500));
    }
    throw new Error('Canva export took too long. Try again.');
  },

  async download(url){
    const res=await fetch(url);
    if(!res.ok) throw new Error('Could not download the exported file ('+res.status+')');
    return res.blob();
  },

  async listAssets({ continuation='', limit=50 }={}){
    const params=new URLSearchParams();
    if(continuation) params.set('continuation',continuation);
    params.set('limit',String(limit));
    return this.api('/v1/assets?'+params.toString());
  },

  async importAsset(asset,name,ForgeLibrary){
    const url=asset.url || (asset.urls && asset.urls.download);
    if(!url) throw new Error('Canva did not return a download link for that asset');
    const res=await fetch(url);
    if(!res.ok) throw new Error('Could not download the asset ('+res.status+')');
    const blob=await res.blob();
    const type=(asset.type||'').toLowerCase();
    const mime=blob.type || (type==='video' ? 'video/mp4' : type==='audio' ? 'audio/mpeg' : type==='image' ? 'image/png' : 'application/octet-stream');
    const file=new File([blob],(name||asset.name||'canva-asset').replace(/[^\w\- ]+/g,'').slice(0,60)||'canva-asset',{ type:mime });
    if(type==='video') return ForgeLibrary.putBroll(file,{ name:file.name, source:'Canva', tags:'canva asset' });
    if(type==='audio') return ForgeLibrary.putSound(file,file.name);
    return ForgeLibrary.putBackground(file,file.name);
  },

  async importDesign(designId,format,name,ForgeLibrary,target){
    const job=await this.exportDesign(designId,format);
    const exportId=job.job && job.job.id;
    if(!exportId) throw new Error('Canva did not start an export job');
    const done=await this.waitExport(exportId);
    const urls=done.urls||[];
    if(!urls.length) throw new Error('Canva export finished but returned no file');
    const blob=await this.download(urls[0]);
    const ext=format.type==='mp4' ? 'mp4' : format.type==='png' ? 'png' : 'jpg';
    const mime=ext==='mp4' ? 'video/mp4' : ext==='png' ? 'image/png' : 'image/jpeg';
    const file=new File([blob],(name||'canva-design')+'.'+ext,{ type:blob.type||mime });
    const dest=target||'backgrounds';
    if(dest==='brolls') return ForgeLibrary.putBroll(file,{ name:name||'canva-design', source:'Canva' });
    if(dest==='both'){ const bg=await ForgeLibrary.putBackground(file,name||'canva-design'); await ForgeLibrary.putBroll(file,{ name:name||'canva-design', source:'Canva' }); return bg; }
    return ForgeLibrary.putBackground(file,name||'canva-design');
  },

  disconnect(){ this.tokens=null; }
};
