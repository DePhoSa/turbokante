// Kleine Helfer. Texte werden immer als Text gesetzt, nie als HTML.
export function el(tag, props = {}, ...children) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (k.startsWith('on')) node.addEventListener(k.slice(2), v);
    else if (k === 'style') node.style.cssText = v;
    else if (k in node) node[k] = v;
    else node.setAttribute(k, v);
  }
  node.append(...children.flat().filter(c => c !== null && c !== undefined && c !== false));
  return node;
}

export const formatTime = ms => {
  if (!Number.isFinite(ms)) return '–';
  const cs = Math.floor(ms / 10);
  return `${Math.floor(cs / 6000)}:${String(Math.floor(cs / 100) % 60).padStart(2, '0')}.${String(cs % 100).padStart(2, '0')}`;
};

export function drawMap(canvas, track, dots = [], line = '#ffffff') {
  const g = canvas.getContext('2d'), W = canvas.width, H = canvas.height;
  g.clearRect(0, 0, W, H);
  if (!track.mapBounds) {
    const all = [track.main, ...track.extras].flatMap(p => p.samples);
    const xs = all.map(s => s.p.x), zs = all.map(s => s.p.z);
    track.mapBounds = [Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)];
  }
  const [x0, x1, z0, z1] = track.mapBounds, k = Math.min((W - 24) / (x1 - x0 || 1), (H - 24) / (z1 - z0 || 1));
  const P = p => [W / 2 - (p.x - (x0 + x1) / 2) * k, H / 2 - (p.z - (z0 + z1) / 2) * k];
  g.lineCap = g.lineJoin = 'round';
  for (const [i, path] of [track.main, ...track.extras].entries()) {
    for (const [width, color] of [[i ? 4 : 7, 'rgba(0,0,0,.5)'], [i ? 1.5 : 3.5, line]]) {
      g.strokeStyle = color; g.lineWidth = width; g.beginPath();
      path.samples.forEach((s, j) => j ? g.lineTo(...P(s.p)) : g.moveTo(...P(s.p)));
      if (path.closed) g.closePath();
      g.stroke();
    }
  }
  const mark = (p, color, r) => { g.fillStyle = color; g.beginPath(); g.arc(...P(p), r, 0, 7); g.fill(); };
  mark(track.finish.p, '#fff', 5);
  for (const d of dots) mark(d.p, d.color, d.r || 5);
}
