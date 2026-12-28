// Alles, was auf diesem Rechner gespeichert wird: Profile, Einstellungen, eigene Zeiten.
const mem = new Map();
export const load = (key, fallback) => {
  try { const v = localStorage.getItem('tk.' + key); if (v !== null) return JSON.parse(v); } catch { /* gesperrt */ }
  return mem.has(key) ? mem.get(key) : fallback;
};
export const save = (key, value) => {
  mem.set(key, value);
  try { localStorage.setItem('tk.' + key, JSON.stringify(value)); return true; } catch { return false; }
};

const newId = () => 'p' + Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);

export const profiles = {
  all: () => load('profiles', []),
  active() { const list = this.all(); return list.find(p => p.id === load('active', null)) || list[0] || null; },
  select: id => save('active', id),
  create(data) { const p = { id: newId(), stats: { runs: 0, finishes: 0, meters: 0, seconds: 0 }, color: '#ff5a36', stripe: 1, ...data }; save('profiles', [...this.all(), p]); this.select(p.id); return p; },
  update(p) { save('profiles', this.all().map(x => x.id === p.id ? p : x)); },
  remove(id) { save('profiles', this.all().filter(x => x.id !== id)); },
};

export const settings = {
  get: () => ({ quality: 'auto', sound: 0.6, camera: 0, ghosts: { own: true, top: true, bot: true }, ...load('settings', {}) }),
  set(patch) { save('settings', { ...this.get(), ...patch }); },
};
