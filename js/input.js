const held = new Set();

// Vibration am Gamepad (Aufprall, Landung)
export function rumble(strength, ms) {
  const pad = [...(navigator.getGamepads?.() || [])].find(p => p?.connected);
  pad?.vibrationActuator?.playEffect?.('dual-rumble', { duration: ms, strongMagnitude: strength, weakMagnitude: strength * 0.6 }).catch(() => {});
}
export function initInput(onAction) {
  addEventListener('keydown', e => {
    const typing = e.target.matches?.('input, textarea');
    if (typing) return;
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'Backspace'].includes(e.code)) e.preventDefault();
    held.add(e.code);
    if (e.repeat) return;
    const action = { Enter: 'restart', NumpadEnter: 'restart', KeyR: 'restart', Backspace: 'respawn', KeyQ: 'respawn', KeyC: 'camera', Escape: 'pause', KeyP: 'pause', KeyM: 'mute' }[e.code];
    if (action && onAction(action, e)) e.preventDefault();
  });
  addEventListener('keyup', e => held.delete(e.code));
  addEventListener('blur', () => held.clear());

  const prev = {};
  return function read() {
    const any = (...k) => k.some(c => held.has(c));
    const out = {
      throttle: any('ArrowUp', 'KeyW') ? 1 : 0,
      brake: any('ArrowDown', 'KeyS', 'Space') ? 1 : 0,
      steer: (any('ArrowRight', 'KeyD') ? 1 : 0) - (any('ArrowLeft', 'KeyA') ? 1 : 0),
    };
    const pad = [...(navigator.getGamepads?.() || [])].find(p => p?.connected);
    if (pad) {
      const b = i => pad.buttons[i]?.value || 0;
      out.throttle = Math.max(out.throttle, b(7), b(0));
      out.brake = Math.max(out.brake, b(6), b(2));
      const x = pad.axes[0] || 0;
      if (Math.abs(x) > 0.08) out.steer = Math.sign(x) * Math.min(1, (Math.abs(x) - 0.08) / 0.85) ** 1.35; // feiner um die Mitte
      out.steer = Math.max(-1, Math.min(1, out.steer + b(15) - b(14)));
      for (const [i, action] of [[1, 'respawn'], [3, 'restart'], [5, 'camera'], [9, 'pause']]) {
        if (b(i) > 0.5 && !prev[i]) onAction(action);
        prev[i] = b(i) > 0.5;
      }
    }
    return out;
  };
}
