// Jede Strecke hat eine eigene Stimmung. Neue Themen einfach hier ergänzen.
export const THEMES = {
  morning: { high: 0x93b455, rock: 0x8f9299, far: 0x8aa3c4, cloud: 0xfff0e0, cover: 0.42, tufts: 0.8, tuft: 0x4f8c34, skyTop: 0x3f7fd0, skyBottom: 0xffd9a8, fog: 0xf3d2ae, sun: 0xffe0b0, sunDir: [0.55, 0.6, 0.35], sunI: 2.4, hemiSky: 0xbfd8ff, hemiGround: 0x5d7a3a, hemiI: 1.1,
    ground: 0x6fae4e, ground2: 0x5f9c45, road: 0x4a4e57, wallA: 0xf4efe3, wallB: 0xe8603c, accent: 0xffc43d, scenery: ['tree', 'tree', 'bush', 'rock'], mountain: 0x6d8fb0 },
  noon: { high: 0x8cc05a, rock: 0x9aa0a8, far: 0x8fbad2, cloud: 0xffffff, cover: 0.48, tufts: 0.8, tuft: 0x3f8f3a, skyTop: 0x1668c7, skyBottom: 0xbfe6ff, fog: 0xc4e4f5, sun: 0xffffff, sunDir: [0.3, 0.85, 0.2], sunI: 2.6, hemiSky: 0xd4ecff, hemiGround: 0x6a7f4a, hemiI: 1.2,
    ground: 0x63b55a, ground2: 0x55a54f, road: 0x454b59, wallA: 0xffffff, wallB: 0x1fa6a0, accent: 0x2fe0c8, scenery: ['tree', 'bush', 'balloon', 'rock'], mountain: 0x5f93a8 },
  desert: { high: 0xf0c27e, rock: 0xa85a38, far: 0xc98068, cloud: 0xffd2b0, cover: 0.3, tufts: 0.25, tuft: 0x8a8a3c, ripple: 0.075, skyTop: 0x4a5fb0, skyBottom: 0xffb26b, fog: 0xeea871, sun: 0xffc080, sunDir: [-0.6, 0.45, 0.3], sunI: 2.7, hemiSky: 0xffdcb8, hemiGround: 0x9a6a3c, hemiI: 1.0,
    ground: 0xd9a05b, ground2: 0xcb8e4c, road: 0x57504c, dirt: 0x9c6b42, wallA: 0xf2d8a7, wallB: 0x8c3b2a, accent: 0xff7a3d, scenery: ['cactus', 'rock', 'rock', 'mesa'], mountain: 0xb0603f },
  snow: { high: 0xffffff, rock: 0x7f8ea8, far: 0xc3d3ea, cloud: 0xf2f6ff, cover: 0.55, tufts: 0.2, tuft: 0x7d8f7a, ripple: 0.02, skyTop: 0x2c4f8f, skyBottom: 0xdbe9f8, fog: 0xd3e1f0, sun: 0xfff2e0, sunDir: [0.4, 0.5, -0.5], sunI: 2.0, hemiSky: 0xe4f0ff, hemiGround: 0x8ea0b8, hemiI: 1.3,
    ground: 0xe9f0f8, ground2: 0xdde7f2, road: 0x4b5262, ice: 0x9fd8f0, snow: 0xcfdcea, wallA: 0xf8fbff, wallB: 0x3b6fd4, accent: 0x6fd3ff, scenery: ['pine', 'pine', 'rock', 'bush'], mountain: 0x9fb4cf, snowfall: true },
  night: { high: 0x101a33, far: 0x2b2552, cloud: 0x4a3a7a, cover: 0.35, tufts: 0, tuft: 0, skyTop: 0x070b1e, skyBottom: 0x3a2a63, fog: 0x241d45, sun: 0x9db4ff, sunDir: [-0.3, 0.7, -0.4], sunI: 2.0, hemiSky: 0xa9a4ff, hemiGround: 0x4a3f70, hemiI: 2.7,
    ground: 0x101a33, ground2: 0x0d162c, road: 0x3b3f55, wallA: 0x2b2f48, wallB: 0xff4fa3, accent: 0x3df0ff, scenery: ['container', 'container', 'crane', 'lamp'], mountain: 0x1d1a3a, stars: true, water: true, glow: true },
};
