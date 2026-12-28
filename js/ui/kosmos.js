// Kleine Anzeige-Effekte, die nur zuschauen: Tacho-Bogen und Countdown-Animation.
const speed = document.getElementById('speed'), center = document.getElementById('center');
new MutationObserver(() => speed.parentElement.style.setProperty('--v', Math.min(1, speed.textContent / 420).toFixed(3))).observe(speed, { childList: true });
let shown = '';
new MutationObserver(() => {
  if (center.textContent === shown) return;
  shown = center.textContent;
  center.classList.remove('tick');
  if (shown) { void center.offsetWidth; center.classList.add('tick'); }
}).observe(center, { childList: true });
