// Prüft das Fahrverhalten auf einer freien Fläche (Beschleunigung, Kurve, Drift, Eis, Wand)
import { Collider } from '../js/physics/collider.js';
import { Car } from '../js/physics/car.js';
import { DT } from '../js/physics/tuning.js';
import { Vector3 } from '../js/core/three.js';

export function run(surface, script, seconds) {
  const col = new Collider(); col.ground = { y: 0, surface };
  const car = new Car(col); car.reset(new Vector3(0, 0.55, 0), 0);
  const log = [];
  for (let n = 0; n <= seconds / DT; n++) {
    const t = n * DT;
    car.step(script(t, car));
    if (n % 100 === 0) {
      const f = car.forward(new Vector3()), v = car.vel;
      log.push(`t=${t.toFixed(1)} v=${(car.speed() * 3.6).toFixed(0)} slip=${(car.slip * 57.3).toFixed(0)}° gier=${car.angvel.y.toFixed(2)} y=${car.pos.y.toFixed(2)}${car.drifting ? ' DRIFT' : ''}`);
    }
  }
  return log;
}
const gas = { throttle: 1, brake: 0, steer: 0 };
console.log('— Beschleunigung'); console.log(run('road', () => gas, 10).filter((_, i) => i % 2 === 0).join('\n'));
console.log('— Kurve ohne Bremse ab 4 s'); console.log(run('road', t => ({ ...gas, steer: t > 4 ? 1 : 0 }), 7).slice(8).join('\n'));
console.log('— Drift: Bremse antippen bei 4 s, lenken bis 6.5 s'); console.log(run('road', t => ({ throttle: 1, brake: t > 4 && t < 4.25 ? 1 : 0, steer: t > 4 && t < 6.5 ? 1 : 0 }), 8.5).slice(8).join('\n'));
console.log('— Eis'); console.log(run('ice', t => ({ ...gas, steer: t > 5 && t < 6 ? 1 : 0 }), 8).slice(10).join('\n'));
console.log('— Bremsweg von ~250 km/h (Bremse halten, dabei lenken)');
for (const surface of ['road', 'grass', 'sand']) for (const steer of [0, 1]) {
  const col = new Collider(); col.ground = { y: 0, surface };
  const car = new Car(col); car.reset(new Vector3(0, 0.55, 0), 0); car.vel.set(0, 0, 70);
  let t = 0, dist = 0;
  while (car.speed() > 28 && t < 15) { car.step({ throttle: 0, brake: 1, steer }); t += DT; dist += car.speed() * DT; }
  console.log(`${surface} lenken=${steer}: ${t.toFixed(1)} s, ${dist.toFixed(0)} m bis 100 km/h`);
}
