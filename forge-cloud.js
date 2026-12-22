/* forge-cloud.js — per-account cloud sync for every PageForge tool.
   Syncs the app's localStorage namespace (settings, API keys, last project
   state, profiles, drafts) to the signed-in user's account so a phone, tablet
   or another computer picks up exactly where the owner left off.
   Loaded automatically on every tool page. Does nothing when signed out. */

const SYNC_TOOL = '_forge';
const PREFIXES = ['forge', 'mj', 'sfcl', 'sf_', 'ab5', 'ab6'];
const MAX_VALUE = 400 * 1024;
const POLL_MS = 20000;

const state = { ready: false, email: null, role: null, baseline: null, timer: 0, pushing: false, everSynced: false };

function allowed(key) {
  return PREFIXES.some(p => key.startsWith(p));
}
function snapshot() {
  const out = {};
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (!k || !allowed(k)) continue;
      const v = localStorage.getItem(k);
      if (v != null && v.length <= MAX_VALUE) out[k] = v;
    }
  } catch {}
  return out;
}
function sameState(a, b) {
  if (!a || !b) return false;
  const ak = Object.keys(a), bk = Object.keys(b);
  if (ak.length !== bk.length) return false;
  for (const k of ak) if (a[k] !== b[k]) return false;
  return true;
}
async function me() {
  try {
    const r = await fetch('/api/auth/me', { cache: 'no-store' });
    if (!r.ok) return null;
    const j = await r.json();
    return j && j.user ? j.user : null;
  } catch { return null; }
}
async function pull() {
  const r = await fetch('/api/user-data?tool=' + encodeURIComponent(SYNC_TOOL), { cache: 'no-store' });
  if (!r.ok) return null;
  const j = await r.json();
  return j && j.data && j.data.ls && typeof j.data.ls === 'object' ? j.data.ls : null;
}
async function push() {
  if (state.pushing || !state.ready || !state.baseline) return;
  state.pushing = true;
  try {
    const snap = snapshot();
    const r = await fetch('/api/user-data', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ tool: SYNC_TOOL, data: { ls: snap, v: 1 } })
    });
    if (r.ok) { state.baseline = snap; state.everSynced = true; }
  } catch {} finally { state.pushing = false; }
}
function dirty() {
  return !sameState(snapshot(), state.baseline);
}
function schedulePush() {
  if (state.timer) return;
  state.timer = setTimeout(() => { state.timer = 0; if (state.ready && dirty()) push(); }, 1500);
}
try {
  const proto = window.Storage && Storage.prototype;
  if (proto && !proto.__forgeCloudWrapped) {
    const origSet = proto.setItem, origRem = proto.removeItem, origClear = proto.clear;
    proto.setItem = function (k, v) { const r = origSet.call(this, k, v); try { if (this === window.localStorage && allowed(String(k))) schedulePush(); } catch {} return r; };
    proto.removeItem = function (k) { const r = origRem.call(this, k); try { if (this === window.localStorage && allowed(String(k))) schedulePush(); } catch {} return r; };
    proto.clear = function () { const r = origClear.call(this); try { if (this === window.localStorage) schedulePush(); } catch {} return r; };
    proto.__forgeCloudWrapped = true;
  }
} catch {}
async function init() {
  const user = await me();
  if (!user || !user.email) return;
  state.email = user.email; state.role = user.role || 'user'; state.ready = true;
  window.dispatchEvent(new CustomEvent('forge:cloud-ready', { detail: { email: state.email, role: state.role } }));
  try {
    const cloud = await pull();
    if (cloud) {
      let applied = 0;
      for (const k of Object.keys(cloud)) {
        if (!allowed(k)) continue;
        const v = cloud[k];
        if (typeof v !== 'string' || v.length > MAX_VALUE) continue;
        if (localStorage.getItem(k) !== v) { try { localStorage.setItem(k, v); applied++; } catch {} }
      }
      if (applied) window.dispatchEvent(new Event('forge:cloud-applied'));
    }
  } catch {}
  state.baseline = snapshot();
  state.timer = setInterval(() => { if (document.visibilityState === 'visible' && dirty()) push(); }, POLL_MS);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden' && dirty()) push(); });
  window.addEventListener('pagehide', () => { if (dirty()) push(); });
}

export const ForgeCloud = {
  get ready() { return state.ready; },
  get email() { return state.email; },
  get role() { return state.role; },
  flush: () => push(),
  resync: init
};
if (typeof window !== 'undefined') {
  window.ForgeCloud = ForgeCloud;
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
}
