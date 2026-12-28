// Ghost kompakt speichern: je Aufnahme Position (cm) und Lage
export function encodeGhost(frames) {
  const buf = new DataView(new ArrayBuffer(frames.length * 20));
  frames.forEach((f, i) => {
    const o = i * 20;
    for (let k = 0; k < 3; k++) buf.setInt32(o + k * 4, Math.round(f[k] * 100), true);
    for (let k = 0; k < 4; k++) buf.setInt16(o + 12 + k * 2, Math.round(Math.max(-1, Math.min(1, f[3 + k])) * 32767), true);
  });
  const bytes = new Uint8Array(buf.buffer);
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
}

export function decodeGhost(text) {
  if (typeof text !== 'string' || text.length > 800000) return null;
  try {
    const s = atob(text), bytes = Uint8Array.from(s, c => c.charCodeAt(0));
    const v = new DataView(bytes.buffer), frames = [];
    for (let o = 0; o + 20 <= bytes.length; o += 20) frames.push([
      v.getInt32(o, true) / 100, v.getInt32(o + 4, true) / 100, v.getInt32(o + 8, true) / 100,
      v.getInt16(o + 12, true) / 32767, v.getInt16(o + 14, true) / 32767, v.getInt16(o + 16, true) / 32767, v.getInt16(o + 18, true) / 32767,
    ]);
    return frames;
  } catch { return null; }
}
