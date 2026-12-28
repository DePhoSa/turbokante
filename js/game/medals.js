// Medaillenzeiten leiten sich aus der Fahrt des Testfahrers ab
export const MEDALS = [
  { id: 'profi', name: 'Profi', color: '#3fe0d0', factor: 0.9 },
  { id: 'gold', name: 'Gold', color: '#ffc43d', factor: 1.0 },
  { id: 'silber', name: 'Silber', color: '#cfd6e6', factor: 1.15 },
  { id: 'bronze', name: 'Bronze', color: '#d1854a', factor: 1.35 },
];
export const medalTimes = bot => bot ? MEDALS.map(m => ({ ...m, time: Math.round(bot.time * m.factor / 10) * 10 })) : [];
export const medalFor = (time, bot) => medalTimes(bot).find(m => time <= m.time) || null;
