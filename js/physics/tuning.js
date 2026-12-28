// Nach Änderungen immer "npm test" laufen lassen (der Testfahrer prüft alle Strecken).
// Alle Stellschrauben für das Fahrgefühl an einem Ort.
export const DT = 1 / 200;

export const CAR = {
  gravity: 24,
  topSpeed: 84,          // m/s (ca. 300 km/h) - ab hier zieht der Motor nicht mehr
  engine: 19,            // Beschleunigung aus dem Stand, m/s²
  brake: 40,
  driftBrake: 8,         // Bremswirkung beim kurzen Antippen im Drift ...
  driftBrakeHeld: 30,    // ... und wenn die Bremse gehalten wird
  reverse: 11,
  reverseTop: 14,
  grip: 34,              // maximale Seitenführung, m/s²
  downforce: 0.0042,     // zusätzliche Seitenführung * v²
  maxYaw: 2.6,           // rad/s
  yawResponse: 13,
  driftMinSpeed: 24,
  driftYaw: 1.32,
  driftGrip: 0.62,
  maxSlip: 0.62,         // größter Driftwinkel (rad)
  suspension: { rest: 0.3, radius: 0.35, lift: 0.3, k: 50, c: 6.6, bump: 120 },
  inertia: { x: 1.9, y: 2.2, z: 1.0 }, // Nicken, Gieren, Rollen
  wheels: [[0.86, 0, 1.35], [-0.86, 0, 1.35], [0.86, 0, -1.3], [-0.86, 0, -1.3]],
  body: [[0.6, 0.1, 1.55, 0.42], [-0.6, 0.1, 1.55, 0.42], [0.6, 0.1, -1.45, 0.42], [-0.6, 0.1, -1.45, 0.42],
         [0.65, 0.12, 0, 0.42], [-0.65, 0.12, 0, 0.42], [0, 0.5, -0.25, 0.4]],
};

export const SURFACES = {
  road:  { grip: 1.00, accel: 1.00, brake: 1.00, drag: 0,    response: 1.00 },
  dirt:  { grip: 0.58, accel: 0.85, brake: 0.75, drag: 0.6,  response: 0.65, slide: true },
  // neben der Strecke: weniger Grip und etwas langsamer, aber immer lenk- und bremsbar
  grass: { grip: 0.82, accel: 0.75, brake: 0.95, drag: 4.0,  response: 0.90 },
  sand:  { grip: 0.76, accel: 0.70, brake: 0.95, drag: 4.8,  response: 0.85 },
  snow:  { grip: 0.62, accel: 0.70, brake: 0.80, drag: 3.0,  response: 0.75 },
  ice:   { grip: 0.11, accel: 0.40, brake: 0.18, drag: 0,    response: 0.22, slide: true },
  boost: { grip: 1.00, accel: 1.00, brake: 1.00, drag: 0,    response: 1.00, boost: 34 },
  turbo: { grip: 1.00, accel: 1.00, brake: 1.00, drag: 0,    response: 1.00, turbo: 1.1 },
  wall:  { grip: 0.2,  accel: 0.0,  brake: 0.2,  drag: 0,    response: 0.2 },
};
