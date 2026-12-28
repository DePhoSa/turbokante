// Bestenliste, Ghosts und Mitfahrer. Drei Wege mit derselben Schnittstelle:
// nur dieser Rechner, die Datenbank der Claude-Seite oder Firebase.
import { load, save } from './store.js';
import { FIREBASE_URL } from './config.js';

const safeId = s => typeof s === 'string' && /^[a-z0-9_-]{3,40}$/i.test(s);
const clean = (id, r) => r && safeId(id) && Number.isFinite(r.time) && r.time > 1000 && r.time < 3600000 ? {
  id, name: String(r.name || 'Fahrer').slice(0, 16), color: /^#[0-9a-f]{6}$/i.test(r.color) ? r.color : '#ffc43d',
  time: r.time, splits: Array.isArray(r.splits) ? r.splits.filter(Number.isFinite).slice(0, 200) : [], date: Number(r.date) || 0,
} : null;

const local = {
  kind: 'local', label: 'Zeiten nur auf diesem Rechner',
  async times(track) { return Object.entries(load('times.' + track, {})).map(([id, r]) => clean(id, r)).filter(Boolean); },
  async ghost(track, id) { return load(`ghost.${track}.${id}`, null); },
  async submit(track, rec, ghost) {
    save('times.' + track, { ...load('times.' + track, {}), [rec.id]: rec });
    save(`ghost.${track}.${rec.id}`, ghost);
  },
  live: null,
};

async function claudeBackend() {
  if (!window.claude?.use) return null;
  const timeout = new Promise(r => setTimeout(() => r(null), 8000));
  const db = await Promise.race([window.claude.use('db'), timeout]);
  if (!db) return null;
  const room = await Promise.race([window.claude.use('room'), timeout]);
  return {
    kind: 'claude', label: 'Gemeinsame Bestenliste',
    async times(track) {
      const snap = await db.collection(`tracks/${track}/times`).get();
      return snap.docs.map(d => clean(d.id, d.data())).filter(Boolean);
    },
    async ghost(track, id) { const s = await db.doc(`tracks/${track}/ghosts/${id}`).get(); return s.exists ? s.data().g : null; },
    async submit(track, rec, ghost) {
      // Die Datenbank nimmt höchstens 256 KB je Eintrag: sehr lange Fahrten ohne Ghost
      if (ghost.length < 250000) await db.doc(`tracks/${track}/ghosts/${rec.id}`).set({ g: ghost });
      const { id, ...data } = rec;
      await db.doc(`tracks/${track}/times/${id}`).set(data);
    },
    live: room && {
      send(state) { room.presence({ car: state }).catch(() => {}); },
      listen(cb) {
        return room.onPeers(({ peers }) => cb(peers.filter(p => !p.sameTab && p.presence.car).map(p => ({ key: p.peer, ...p.presence.car }))), () => {});
      },
      leave() { room.presence({ car: null }).catch(() => {}); },
    },
  };
}

function firebaseBackend(url) {
  if (!url) return null;
  const root = url.replace(/\/$/, '') + '/turbokante';
  const call = async (path, options) => {
    const res = await fetch(`${root}/${path}.json`, { signal: AbortSignal.timeout(8000), ...options });
    if (!res.ok) throw new Error('Datenbank: ' + res.status);
    return res.json();
  };
  const me = 'tab' + Math.random().toString(36).slice(2, 10);
  let trackNow = null, source = null, busy = false;
  return {
    kind: 'firebase', label: 'Gemeinsame Bestenliste (online)',
    async times(track) { return Object.entries(await call(`times/${track}`) || {}).map(([id, r]) => clean(id, r)).filter(Boolean); },
    async ghost(track, id) { return call(`ghosts/${track}/${id}`); },
    async submit(track, rec, ghost) {
      await call(`ghosts/${track}/${rec.id}`, { method: 'PUT', body: JSON.stringify(ghost) });
      const { id, ...data } = rec;
      await call(`times/${track}/${id}`, { method: 'PUT', body: JSON.stringify(data) });
    },
    live: {
      send(state, track) {
        trackNow = track;
        if (busy) return;
        busy = true;
        call(`live/${track}/${me}`, { method: 'PUT', body: JSON.stringify({ ...state, at: { '.sv': 'timestamp' } }) }).catch(() => {}).finally(() => busy = false);
      },
      listen(cb, track) {
        const peers = {};
        source = new EventSource(`${root}/live/${track}.json`);
        const apply = e => {
          const { path, data } = JSON.parse(e.data);
          const [key, field] = path.split('/').filter(Boolean);
          if (!key) { for (const k in peers) delete peers[k]; Object.assign(peers, data || {}); }
          else if (!field) { if (data) peers[key] = data; else delete peers[key]; }
          const newest = Math.max(0, ...Object.values(peers).map(p => p.at || 0));
          cb(Object.entries(peers).filter(([k, p]) => k !== me && p && newest - (p.at || 0) < 6000).map(([k, p]) => ({ key: k, ...p })));
        };
        source.addEventListener('put', apply);
        source.addEventListener('patch', apply);
        return () => { source?.close(); source = null; };
      },
      leave() { if (trackNow) fetch(`${root}/live/${trackNow}/${me}.json`, { method: 'DELETE', keepalive: true }).catch(() => {}); },
    },
  };
}

export class Net {
  constructor() { this.remote = null; this.online = false; this.error = null; }
  async init() {
    // Auf der Claude-Seite sind fremde Server gesperrt, dort zählt deren eigene Datenbank
    this.remote = window.claude?.use ? await claudeBackend().catch(() => null) : firebaseBackend(FIREBASE_URL);
    this.online = !!this.remote;
  }
  get label() { return this.error ? 'Online-Liste gerade nicht erreichbar' : (this.remote || local).label; }
  get live() { return this.remote?.live || null; }

  // Beste Zeit je Fahrer, schnellste zuerst
  async leaderboard(track) {
    const best = new Map();
    const add = (list, source) => { for (const r of list) if (!best.has(r.id) || r.time < best.get(r.id).time) best.set(r.id, { ...r, source }); };
    add(await local.times(track), local);
    if (this.remote) try { add(await this.remote.times(track), this.remote); this.error = null; } catch (e) { this.error = e; }
    return [...best.values()].sort((a, b) => a.time - b.time);
  }
  async ghost(track, entry) { try { return await entry.source.ghost(track, entry.id); } catch { return null; } }
  async submit(track, rec, ghost) {
    await local.submit(track, rec, ghost);
    if (this.remote) try { await this.remote.submit(track, rec, ghost); this.error = null; return true; } catch (e) { this.error = e; return false; }
    return true;
  }
}
