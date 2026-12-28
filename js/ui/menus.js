import { el, formatTime, drawMap } from './dom.js';
import { TRACKS } from '../tracks/index.js';
import BOTS from '../tracks/testfahrer-daten.js';
import { medalTimes, medalFor } from '../game/medals.js';
import { profiles, settings, load } from '../net/store.js';
import { CAR_COLORS } from '../render/carmodel.js';

const root = () => document.getElementById('ui');
const show = (...nodes) => { root().replaceChildren(...nodes); root().scrollTop = 0; };
export const clear = () => root().replaceChildren();

export const ownBest = (trackId, profile) => load('times.' + trackId, {})[profile?.id]?.time;

export function mainMenu(app) {
  const p = profiles.active();
  if (!p) return profileForm(app, null, true);
  show(el('div', { className: 'screen side panel' },
    el('div', { className: 'logo' }, 'Turbo', el('span', {}, 'kante')),
    el('div', { className: 'menu' },
      el('button', { className: 'primary', id: 'm-race', onclick: () => trackSelect(app) }, 'Rennen fahren'),
      el('button', { onclick: () => profileMenu(app) }, `Fahrer: ${p.name}`),
      el('button', { onclick: () => helpScreen(app) }, 'So fährt man'),
      el('button', { onclick: () => settingsScreen(app) }, 'Einstellungen')),
    el('div', { className: 'status' }, app.net.label)));
  document.getElementById('m-race').focus();
}

export function trackSelect(app, chosenId) {
  const p = profiles.active();
  const chosen = TRACKS.find(t => t.id === (chosenId || app.track?.def.id)) || TRACKS[0];
  app.preview(chosen);
  const cards = TRACKS.map((t, i) => {
    const canvas = el('canvas', { width: 220, height: 130 });
    const best = ownBest(t.id, p), medal = best && medalFor(best, BOTS[t.id]);
    const card = el('button', { className: 'card' + (t === chosen ? ' on' : ''), onclick: () => trackSelect(app, t.id) },
      canvas, el('b', {}, `${i + 1}. ${t.name}`),
      el('span', { className: 'stars' }, '★'.repeat(t.difficulty) + '☆'.repeat(5 - t.difficulty)),
      el('span', { className: 'dim' }, best ? `${formatTime(best)}${medal ? ' · ' + medal.name : ''}` : 'noch nicht gefahren'));
    drawMap(canvas, app.build(t), [], t === chosen ? '#ffc43d' : '#cfd0ea');
    return card;
  });
  const ghosts = settings.get().ghosts;
  const toggle = (key, label) => el('label', { className: 'check' },
    el('input', { type: 'checkbox', checked: ghosts[key], onchange: e => settings.set({ ghosts: { ...settings.get().ghosts, [key]: e.target.checked } }) }), label);
  const board = el('div', {}, el('p', { className: 'dim' }, 'Lade Bestenliste …'));
  app.net.leaderboard(chosen.id).then(list => board.replaceChildren(leaderboardTable(list, p)));
  const start = el('button', { className: 'primary', onclick: () => app.startRace(chosen) }, 'Start  ▶');
  show(el('div', { className: 'screen panel' },
    el('div', { className: 'row spread' }, el('h1', {}, 'Strecke wählen'), el('button', { onclick: () => mainMenu(app) }, '← Zurück')),
    el('div', { className: 'cards' }, cards),
    el('div', { className: 'columns' },
      el('div', {},
        el('h1', {}, chosen.name), el('p', {}, chosen.subtitle), el('p', { className: 'dim' }, chosen.hint),
        el('p', { className: 'dim' }, chosen.laps ? `Rundkurs, ${chosen.laps} Runden` : 'Von A nach B'),
        el('h2', {}, 'Medaillen'),
        el('div', { className: 'medals' }, medalTimes(BOTS[chosen.id]).map(m => el('span', { className: 'medal', style: `--m:${m.color}` }, `${m.name} ${formatTime(m.time)}`))),
        el('h2', {}, 'Ghosts mitfahren lassen'),
        el('div', { className: 'row' }, toggle('own', 'meine Bestzeit'), toggle('top', 'die 3 Schnellsten'), toggle('bot', 'Testfahrer')),
        el('div', { className: 'row', style: 'margin-top:16px' }, start)),
      el('div', {}, el('h2', {}, 'Bestenliste'), board, el('div', { className: 'status' }, app.net.label)))));
  start.focus({ preventScroll: true });
}

export function leaderboardTable(list, profile, limit = 10) {
  if (!list.length) return el('p', { className: 'dim' }, 'Noch keine Zeit. Leg die erste vor!');
  return el('table', {}, list.slice(0, limit).map((r, i) => el('tr', { className: r.id === profile?.id ? 'me' : '' },
    el('td', {}, `${i + 1}.`),
    el('td', {}, el('span', { className: 'chip', style: `background:${r.color}` }), r.name),
    el('td', {}, formatTime(r.time)))));
}

export function profileMenu(app) {
  const p = profiles.active(), s = p.stats;
  const rows = [['Versuche', s.runs], ['Im Ziel', s.finishes], ['Gefahren', `${(s.meters / 1000).toFixed(1)} km`], ['Fahrzeit', `${Math.round(s.seconds / 60)} min`]];
  const medals = TRACKS.map(t => { const best = ownBest(t.id, p); return el('tr', {}, el('td', {}, t.name), el('td', {}, best ? medalFor(best, BOTS[t.id])?.name || '–' : '–'), el('td', {}, formatTime(best))); });
  show(el('div', { className: 'screen panel' },
    el('div', { className: 'row spread' }, el('h1', {}, p.name), el('button', { onclick: () => mainMenu(app) }, '← Zurück')),
    el('div', { className: 'columns' },
      el('div', {}, el('h2', {}, 'Meine Strecken'), el('table', {}, medals)),
      el('div', {}, el('h2', {}, 'Statistik'), el('table', {}, rows.map(([a, b]) => el('tr', {}, el('td', {}, a), el('td', {}, String(b))))))),
    el('h2', {}, 'Fahrer auf diesem Rechner'),
    el('div', { className: 'row' },
      profiles.all().map(x => el('button', { className: x.id === p.id ? 'primary' : '', onclick: () => { profiles.select(x.id); app.refreshCar(); profileMenu(app); } }, x.name)),
      el('button', { onclick: () => profileForm(app, null) }, '+ Neuer Fahrer')),
    el('div', { className: 'row', style: 'margin-top:14px' }, el('button', { onclick: () => profileForm(app, p) }, 'Name und Auto ändern'))));
}

export function profileForm(app, profile, first = false) {
  let color = profile?.color || CAR_COLORS[0], stripe = profile?.stripe || 1;
  const name = el('input', { type: 'text', maxLength: 16, value: profile?.name || '', placeholder: 'Dein Fahrername' });
  const swatches = el('div', { className: 'swatches' }), stripes = el('div', { className: 'row' });
  const paint = () => {
    swatches.replaceChildren(...CAR_COLORS.map(c => el('button', { type: 'button', title: c, className: c === color ? 'on' : '', style: `background:${c}`, onclick: () => { color = c; paint(); } })));
    stripes.replaceChildren(...['Mittelstreifen', 'Doppelstreifen', 'Seitenlinie'].map((label, i) => el('button', { type: 'button', className: stripe === i + 1 ? 'primary' : '', onclick: () => { stripe = i + 1; paint(); } }, label)));
    app.showCar(color, stripe);
  };
  const submit = e => {
    e.preventDefault();
    const n = name.value.trim();
    if (!n) return name.focus();
    if (profile) profiles.update({ ...profile, name: n, color, stripe });
    else profiles.create({ name: n, color, stripe });
    app.refreshCar();
    mainMenu(app);
  };
  show(el('form', { className: 'screen side panel', onsubmit: submit },
    first ? el('div', { className: 'logo' }, 'Turbo', el('span', {}, 'kante')) : el('h1', {}, profile ? 'Fahrer ändern' : 'Neuer Fahrer'),
    el('h2', {}, 'Name'), name, el('h2', {}, 'Lackfarbe'), swatches, el('h2', {}, 'Design'), stripes,
    el('div', { className: 'row', style: 'margin-top:20px' },
      el('button', { className: 'primary', type: 'submit' }, first ? 'Los geht\'s' : 'Speichern'),
      !first && el('button', { type: 'button', onclick: () => { app.refreshCar(); profileMenu(app); } }, 'Abbrechen'))));
  paint();
  name.focus();
}

export function helpScreen(app) {
  const key = (...k) => k.map(x => el('kbd', {}, x));
  const row = (a, b) => el('tr', {}, el('td', {}, a), el('td', {}, b));
  show(el('div', { className: 'screen panel' },
    el('div', { className: 'row spread' }, el('h1', {}, 'So fährt man'), el('button', { onclick: () => mainMenu(app) }, '← Zurück')),
    el('div', { className: 'columns' },
      el('div', {}, el('h2', {}, 'Tasten'), el('table', {},
        row('Gas', key('↑', 'W')), row('Bremse / Rückwärts', key('↓', 'S', 'Leertaste')), row('Lenken', key('←', '→', 'A', 'D')),
        row('Sofort neu starten', key('Enter', 'R')), row('Zum letzten Checkpoint', key('Rücktaste', 'Q')), row('Kamera wechseln', key('C')), row('Pause', key('Esc')), row('Ton aus/an', key('M'))),
        el('p', { className: 'dim', style: 'margin-top:10px' }, 'Ein Gamepad geht auch: Trigger für Gas und Bremse, linker Stick zum Lenken.')),
      el('div', {}, el('h2', {}, 'Tricks'),
        el('p', {}, 'Drift: beim Lenken mit hohem Tempo kurz die Bremse antippen und das Gas gedrückt halten.'),
        el('p', {}, 'In der Luft: Bremse antippen stoppt jede Drehung. So landest du gerade und verlierst kein Tempo.'),
        el('p', {}, 'Checkpoint: einmal Rücktaste setzt dich mit dem damaligen Schwung zurück, zweimal schnell hintereinander aus dem Stand.'),
        el('p', {}, 'Abkürzungen sind erlaubt, solange du durch jedes leuchtende Tor fährst.')))));
}

export function settingsScreen(app) {
  const s = settings.get();
  const quality = el('div', { className: 'row' }, ['auto', 'niedrig', 'mittel', 'hoch', 'ultra'].map(q =>
    el('button', { className: s.quality === q ? 'primary' : '', onclick: () => { settings.set({ quality: q }); app.view.setQuality(q); settingsScreen(app); } }, q)));
  const sound = el('input', { type: 'range', min: 0, max: 1, step: 0.05, value: s.sound, oninput: e => { settings.set({ sound: +e.target.value }); app.sound.setVolume(+e.target.value); } });
  show(el('div', { className: 'screen side panel' },
    el('h1', {}, 'Einstellungen'), el('h2', {}, 'Grafik'), quality,
    el('p', { className: 'dim' }, `„auto“ erkennt deinen Rechner, misst beim Fahren mit und regelt die Grafik selbst. Gerade aktiv: ${app.view.level}.`),
    el('h2', {}, 'Effekte'), sound,
    el('h2', {}, 'Musik'), el('input', { type: 'range', min: 0, max: 1, step: 0.05, value: s.music ?? 0.5, oninput: e => { settings.set({ music: +e.target.value }); app.sound.setMusicVolume(+e.target.value); } }),
    el('div', { className: 'row', style: 'margin-top:18px' }, el('button', { onclick: () => mainMenu(app) }, '← Zurück'))));
}

export function pauseMenu(app) {
  const resume = el('button', { className: 'primary', onclick: () => app.resume() }, 'Weiterfahren');
  show(el('div', { className: 'screen side panel' }, el('h1', {}, 'Pause'), el('div', { className: 'menu' },
    resume,
    el('button', { onclick: () => app.restart() }, 'Neu starten'),
    el('button', { onclick: () => app.leaveRace() }, 'Zur Streckenwahl'))));
  resume.focus();
}

export function finishScreen(app, result) {
  const { def, time, previous, medal, splits, reference } = result;
  const diff = previous ? time - previous : null;
  const board = el('div', {}, el('p', { className: 'dim' }, 'Speichere Zeit …'));
  result.saved.then(async ok => {
    const list = await app.net.leaderboard(def.id);
    const rank = list.findIndex(r => r.id === result.profile.id) + 1;
    board.replaceChildren(el('h2', {}, rank ? `Bestenliste · du bist Platz ${rank}` : 'Bestenliste'), leaderboardTable(list, result.profile, 8),
      ...(ok ? [] : [el('p', { className: 'dim' }, 'Online speichern hat nicht geklappt. Die Zeit liegt auf diesem Rechner.')]));
  });
  const again = el('button', { className: 'primary', onclick: () => app.restart() }, 'Nochmal (Enter)');
  show(el('div', { className: 'screen side panel' },
    el('h1', {}, 'Im Ziel!'),
    el('div', { className: 'big' }, formatTime(time)),
    el('p', {}, previous === undefined ? 'Deine erste Zeit auf dieser Strecke.' : diff < 0 ? `Neue Bestzeit, ${(-diff / 1000).toFixed(2)} s schneller!` : `${(diff / 1000).toFixed(2)} s hinter deiner Bestzeit.`),
    medal ? el('p', { className: 'medal', style: `--m:${medal.color}` }, `Medaille: ${medal.name}`) : el('p', { className: 'dim' }, 'Noch keine Medaille.'),
    el('div', { className: 'row', style: 'margin:14px 0' }, again, el('button', { onclick: () => app.leaveRace() }, 'Strecken')),
    el('h2', {}, 'Zwischenzeiten'),
    el('table', {}, splits.map((t, i) => el('tr', {}, el('td', {}, `${i + 1}`), el('td', {}, formatTime(t)),
      el('td', {}, Number.isFinite(reference?.[i]) ? `${t - reference[i] >= 0 ? '+' : '−'}${(Math.abs(t - reference[i]) / 1000).toFixed(2)}` : '')))),
    board));
}
