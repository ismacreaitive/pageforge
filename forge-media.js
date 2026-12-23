/* forge-media.js — syncs the media library and rendered videos to the signed-in
   account's private Supabase Storage bucket, so files follow the user across
   devices. State/settings sync lives in forge-cloud.js; this handles the blobs.
   Does nothing when signed out or when Supabase Auth has no session. */

const BUCKET = 'forge-media';
const MANIFEST_TOOL = '_media';
const STORES = ['sounds', 'bgImages', 'bgVideos', 'voices', 'brolls', 'results'];
const MAX_BLOB = 400 * 1024 * 1024;
const POLL_MS = 60000;

const S = { ready: false, uid: null, sb: null, FL: null, manifest: null, timer: 0, running: false };

function extFor(rec) {
  const t = String((rec.blob && rec.blob.type) || rec.type || '');
  if (/mp4|video/.test(t)) return 'mp4';
  if (/webm/.test(t)) return 'webm';
  if (/png/.test(t)) return 'png';
  if (/jpe?g/.test(t)) return 'jpg';
  if (/gif/.test(t)) return 'gif';
  if (/webp/.test(t)) return 'webp';
  if (/wav/.test(t)) return 'wav';
  if (/ogg/.test(t)) return 'ogg';
  if (/m4a|aac/.test(t)) return 'm4a';
  if (/mp3/.test(t)) return 'mp3';
  const n = String(rec.name || '');
  const m = n.match(/\.([a-z0-9]{2,5})$/i);
  return m ? m[1].toLowerCase() : (rec.kind === 'video' ? 'mp4' : rec.kind === 'image' ? 'png' : 'bin');
}
function pathFor(store, rec) { return S.uid + '/media/' + store + '/' + rec.id + '.' + extFor(rec); }

async function getManifest() {
  try {
    const r = await fetch('/api/user-data?tool=' + encodeURIComponent(MANIFEST_TOOL), { cache: 'no-store' });
    if (!r.ok) return { files: {} };
    const j = await r.json();
    return (j && j.data && j.data.files && typeof j.data.files === 'object') ? j.data.files : { files: {} };
  } catch { return { files: {} }; }
}
async function saveManifest(files) {
  try {
    await fetch('/api/user-data', {
      method: 'PUT', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ tool: MANIFEST_TOOL, data: { v: 1, files } })
    });
  } catch {}
}
async function localRecords() {
  const out = [];
  if (!S.FL) return out;
  for (const st of STORES) {
    try {
      const list = await S.FL.list(st);
      for (const rec of list) if (rec && rec.id && rec.blob) out.push({ store: st, rec });
    } catch {}
  }
  return out;
}
async function putLocal(store, rec) {
  const F = S.FL;
  if (store === 'sounds') return F.putSound(rec.blob, rec.name, rec.id);
  if (store === 'voices') return F.putVoice(rec.blob, rec.name, rec.id);
  if (store === 'bgImages' || store === 'bgVideos') return F.putBackground(rec.blob, rec.name, rec.id);
  if (store === 'brolls') return F.putBroll(rec.blob, { name: rec.name, tags: rec.tags, source: rec.source, query: rec.query, duration: rec.duration }, rec.id);
  if (store === 'results') return F.putResult(rec.blob, rec.name, { tool: rec.tool }, rec.id);
}
async function uploadOne(store, rec, path) {
  const ct = rec.blob.type || 'application/octet-stream';
  const { error } = await S.sb.storage.from(BUCKET).upload(path, rec.blob, { upsert: true, contentType: ct });
  if (error) throw error;
}
async function downloadOne(store, entry) {
  const { data, error } = await S.sb.storage.from(BUCKET).download(entry.path);
  if (error || !data) throw error || new Error('empty download');
  const blob = data instanceof Blob ? data : new Blob([data]);
  if (!blob.type) { try { Object.defineProperty(blob, 'type', { value: entry.type || 'application/octet-stream' }); } catch {} }
  await putLocal(store, { id: entry.id, name: entry.name, kind: entry.kind, type: entry.type, tool: entry.tool, tags: entry.tags, source: entry.source, query: entry.query, duration: entry.duration, blob });
}

async function syncOnce() {
  if (S.running || !S.ready) return;
  S.running = true;
  try {
    const files = await getManifest();
    const manifest = files && typeof files === 'object' ? files : {};
    const locals = await localRecords();
    let changed = false;

    // Upload local files that are new or changed size.
    for (const { store, rec } of locals) {
      if (!rec.blob || rec.blob.size > MAX_BLOB) continue;
      const path = pathFor(store, rec);
      const prev = manifest[path];
      if (prev && prev.size === rec.blob.size && prev.name === (rec.name || '')) continue;
      try {
        await uploadOne(store, rec, path);
        manifest[path] = { id: rec.id, store, name: rec.name || '', kind: rec.kind || '', type: rec.blob.type || '', size: rec.blob.size, tool: rec.tool || '', tags: rec.tags || '', source: rec.source || '', query: rec.query || '', duration: rec.duration || 0 };
        changed = true;
      } catch (e) { console.warn('forge-media upload failed', path, e); }
    }

    // Download cloud files missing locally.
    const localKeys = new Set(locals.map(x => pathFor(x.store, x.rec)));
    for (const path of Object.keys(manifest)) {
      if (localKeys.has(path)) continue;
      const entry = manifest[path];
      const store = entry.store || path.split('/').slice(-2)[0] || '';
      if (!STORES.includes(store)) continue;
      try {
        await downloadOne(store, { ...entry, path });
      } catch (e) { console.warn('forge-media download failed', path, e); }
    }

    if (changed) await saveManifest(manifest);
  } finally { S.running = false; }
}

async function init() {
  try {
    const cfgR = await fetch('/api/auth/config', { cache: 'no-store' });
    const cfg = await cfgR.json();
    if (!cfg || !cfg.url || !cfg.anonKey) return;
    const mod = await import('https://esm.sh/@supabase/supabase-js@2');
    S.sb = mod.createClient(cfg.url, cfg.anonKey, { auth: { persistSession: true, autoRefreshToken: true } });
    const { data } = await S.sb.auth.getSession();
    if (!data || !data.session || !data.session.user) return;
    S.uid = data.session.user.id;
    S.FL = (await import('./forge-settings.js')).ForgeLibrary;
    S.ready = true;
    window.dispatchEvent(new CustomEvent('forge:media-ready', { detail: { uid: S.uid } }));
    syncOnce();
    S.timer = setInterval(() => { if (document.visibilityState === 'visible') syncOnce(); }, POLL_MS);
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') syncOnce(); });
  } catch (e) { console.warn('forge-media init failed', e); }
}

export const ForgeMedia = { get ready() { return S.ready; }, sync: syncOnce };
if (typeof window !== 'undefined') {
  window.ForgeMedia = ForgeMedia;
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
}
