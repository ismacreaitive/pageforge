const CANVA_API='https://api.canva.com/rest';
const TOKEN_URL=CANVA_API+'/v1/oauth/token';

function json(body,status=200){
  return new Response(JSON.stringify(body),{ status, headers:{ 'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Access-Control-Allow-Origin':'*','Access-Control-Allow-Methods':'POST, OPTIONS','Access-Control-Allow-Headers':'Content-Type' } });
}
function creds(body){
  return {
    client_id: process.env.CANVA_CLIENT_ID || body.clientId || '',
    client_secret: process.env.CANVA_CLIENT_SECRET || body.clientSecret || ''
  };
}
async function tokenRequest(params){
  const body=new URLSearchParams(params);
  const res=await fetch(TOKEN_URL,{ method:'POST', headers:{ 'Content-Type':'application/x-www-form-urlencoded', Accept:'application/json' }, body });
  const text=await res.text();
  let data={}; try{ data=text?JSON.parse(text):{}; }catch{ data={ error:text.slice(0,200) }; }
  if(!res.ok) throw new Error(data.error_description || data.error || data.message || ('Canva token error '+res.status));
  return data;
}
async function apiRequest(accessToken,method,path,body,query){
  let url=CANVA_API+path;
  if(query && typeof query==='object'){
    const qs=new URLSearchParams();
    for(const k in query){ if(query[k]!=null && query[k]!=='') qs.set(k,String(query[k])); }
    const s=qs.toString(); if(s) url+=(path.includes('?')?'&':'?')+s;
  }
  const opts={ method:method||'GET', headers:{ Authorization:'Bearer '+accessToken, Accept:'application/json' } };
  if(body!==undefined && body!==null){ opts.headers['Content-Type']='application/json'; opts.body=JSON.stringify(body); }
  const res=await fetch(url,opts);
  const text=await res.text();
  let data={}; try{ data=text?JSON.parse(text):{}; }catch{ data={ error:text.slice(0,300) }; }
  if(!res.ok) throw new Error(data.message || data.error || ('Canva API error '+res.status));
  return data;
}

export default async function handler(request){
  if(request.method==='OPTIONS') return new Response(null,{ status:204, headers:{ 'Access-Control-Allow-Origin':'*','Access-Control-Allow-Methods':'POST, OPTIONS','Access-Control-Allow-Headers':'Content-Type' } });
  if(request.method!=='POST') return json({ error:'Use POST for this endpoint.' },405);
  let body; try{ body=await request.json(); }catch{ return json({ error:'Send a valid JSON request.' },400); }
  const action=body && body.action;
  try{
    if(action==='exchange'){
      const c=creds(body);
      if(!c.client_id || !c.client_secret) return json({ error:'Canva client ID and secret are required (set CANVA_CLIENT_ID and CANVA_CLIENT_SECRET in Netlify, or enter them in Settings).' },400);
      if(!body.code || !body.codeVerifier || !body.redirectUri) return json({ error:'Missing authorization code, verifier or redirect URI.' },400);
      const data=await tokenRequest({ grant_type:'authorization_code', code:body.code, redirect_uri:body.redirectUri, code_verifier:body.codeVerifier, client_id:c.client_id, client_secret:c.client_secret });
      return json({ access_token:data.access_token, refresh_token:data.refresh_token||'', expires_in:data.expires_in||14400, scope:data.scope||'' });
    }
    if(action==='refresh'){
      const c=creds(body);
      if(!c.client_id || !c.client_secret) return json({ error:'Canva client ID and secret are required.' },400);
      if(!body.refreshToken) return json({ error:'Missing refresh token.' },400);
      const data=await tokenRequest({ grant_type:'refresh_token', refresh_token:body.refreshToken, client_id:c.client_id, client_secret:c.client_secret });
      return json({ access_token:data.access_token, refresh_token:data.refresh_token||body.refreshToken, expires_in:data.expires_in||14400, scope:data.scope||'' });
    }
    if(action==='api'){
      if(!body.accessToken) return json({ error:'Missing Canva access token.' },400);
      if(typeof body.path!=='string' || !body.path.startsWith('/v1/')) return json({ error:'Invalid Canva API path.' },400);
      const data=await apiRequest(body.accessToken,body.method,body.path,body.body,body.query);
      return json(data);
    }
    return json({ error:'Unsupported action.' },400);
  }catch(e){
    return json({ error:e && e.message ? e.message : 'Canva request failed.' },502);
  }
}
