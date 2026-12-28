// Kosmos-Stil: jede Strecke fliegt durch ihren eigenen Teil des Alls.
// neb: drei Nebelfarben, edgeL/edgeR: Leuchtkanten links/rechts (helfen bei der Orientierung),
// ground: schwebender Untergrund abseits der Fahrbahn (dort fährt man langsamer).
export const THEMES = {
  morning: {
    space: 0x05031a, neb: [0x7a1fb8, 0x0b6f9e, 0xff7a4a], galaxy: 0.7,
    sun: 0xffe2c0, sunDir: [0.55, 0.55, 0.35], sunI: 2.2, hemiSky: 0xa58cff, hemiGround: 0x1b4a63, hemiI: 1.5, fog: 0x1a0f3c,
    road: 0x23243f, edgeL: 0x35f2ff, edgeR: 0xff3fc8, accent: 0x6dfcff, wall: 0x2a1f55,
    ground: 0x10243a, grid: 0x1fd6a8, crystal: [0x35f2c0, 0x4aa8ff, 0xc56bff], rock: 0x4a3a70,
    planet: { colors: [0x6b1e4a, 0xff9a4d], ring: 0xffc890, at: [-0.55, 0.22, 0.8], size: 150 }, moon: { color: 0x8f88c8, at: [0.7, 0.35, -0.6], size: 45 },
  },
  noon: {
    space: 0x02081c, neb: [0x0a5fc4, 0x12b89a, 0xd8f4ff], galaxy: 0.9,
    sun: 0xf0faff, sunDir: [0.3, 0.8, 0.2], sunI: 2.3, hemiSky: 0x9fd8ff, hemiGround: 0x16505a, hemiI: 1.5, fog: 0x072040,
    road: 0x1d2a44, edgeL: 0x3dffd0, edgeR: 0xffc23d, accent: 0x3dffd0, wall: 0x123a58,
    ground: 0x0b2a36, grid: 0x2ee6c8, crystal: [0x3dffd0, 0x3db8ff, 0xfff07a], rock: 0x355a70,
    planet: { colors: [0x0d3b7a, 0x6fe0ff], ring: 0xbfefff, at: [0.6, 0.4, 0.65], size: 170 }, moon: { color: 0xd8d0b8, at: [-0.8, 0.3, -0.3], size: 38 },
  },
  desert: {
    space: 0x120312, neb: [0xb8321a, 0xd98a0c, 0x6a1670], galaxy: 0.55,
    sun: 0xffc080, sunDir: [-0.6, 0.45, 0.3], sunI: 2.5, hemiSky: 0xffb08a, hemiGround: 0x5a2038, hemiI: 1.3, fog: 0x38101f,
    road: 0x2c2030, edgeL: 0xffb020, edgeR: 0xff3d5c, accent: 0xffb020, wall: 0x4a1a30,
    ground: 0x3a1a1c, grid: 0xff7a1a, crystal: [0xffa424, 0xff4a4a, 0xffe07a], rock: 0x7a3a30, ripple: 1,
    planet: { colors: [0x7a1c10, 0xffc25a], ring: 0xff9a6a, at: [0.15, 0.2, -0.97], size: 230 }, moon: { color: 0xd07850, at: [-0.75, 0.45, 0.5], size: 55 },
  },
  snow: {
    space: 0x020a18, neb: [0x1450b0, 0x10a880, 0x8fd8ff], galaxy: 1.0,
    sun: 0xe0efff, sunDir: [0.4, 0.5, -0.5], sunI: 2.1, hemiSky: 0xcfe8ff, hemiGround: 0x3a5a90, hemiI: 1.5, fog: 0x0d2442,
    road: 0x27324e, edgeL: 0x5ae8ff, edgeR: 0xa678ff, accent: 0x8fe8ff, wall: 0x1d3566,
    ground: 0x55709c, grid: 0xdff6ff, crystal: [0xbff4ff, 0x6fc8ff, 0xc8a8ff], rock: 0x8aa0c8, aurora: true,
    planet: { colors: [0x1c2f6a, 0xbfe4ff], ring: 0x9fd0ff, at: [-0.7, 0.3, -0.65], size: 190 }, moon: { color: 0xe8f0ff, at: [0.65, 0.5, 0.55], size: 40 },
  },
  night: {
    space: 0x04020e, neb: [0x3a0a80, 0x90105a, 0x1060c0], galaxy: 0.8,
    sun: 0x9db4ff, sunDir: [-0.3, 0.7, -0.4], sunI: 1.8, hemiSky: 0xa9a4ff, hemiGround: 0x50246a, hemiI: 2.2, fog: 0x140a30,
    road: 0x24223c, edgeL: 0x3df0ff, edgeR: 0xff2f92, accent: 0x3df0ff, wall: 0x2b2250,
    ground: 0x0c0a20, grid: 0xff2f92, crystal: [0x3df0ff, 0xff4fa3, 0x8a6bff], rock: 0x39305e, station: true,
    planet: { colors: [0x2a0a4a, 0xff5aa0], ring: 0xb080ff, at: [0.75, 0.18, 0.62], size: 200 }, moon: { color: 0x9a8ad8, at: [-0.5, 0.55, -0.67], size: 50 },
  },
};
