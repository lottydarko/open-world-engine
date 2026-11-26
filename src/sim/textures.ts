import * as THREE from 'three';
import { BuildingStyle, mulberry32 } from './mapData';

export interface BuildingMaterialSet {
  side: THREE.MeshStandardMaterial;
  roof: THREE.MeshStandardMaterial;
}

export interface TextureLibrary {
  asphaltMap: THREE.CanvasTexture; // Double solid yellow center line (Avenues / Coastal / Roundabout)
  asphaltDottedMap: THREE.CanvasTexture; // Dotted single yellow center line (Neighborhood Streets)
  asphaltRoughness: THREE.CanvasTexture;
  asphaltBump: THREE.CanvasTexture;
  grassGroundMap: THREE.CanvasTexture;
  grassGroundBump: THREE.CanvasTexture;
  sidewalkMap: THREE.CanvasTexture;
  cathedralWallMap: THREE.CanvasTexture;
  cathedralDomeGoldMap: THREE.CanvasTexture;
  cathedralDomeBlueMap: THREE.CanvasTexture;
  concreteWeatheredMap: THREE.CanvasTexture;
  concreteBump: THREE.CanvasTexture;
  containerMaps: THREE.CanvasTexture[];
  carPaintMap: THREE.CanvasTexture;
  carPaintRoughness: THREE.CanvasTexture;
  carBodyBump: THREE.CanvasTexture;
  trafficPaintMap: THREE.CanvasTexture;
  trafficPaintRoughness: THREE.CanvasTexture;
  trafficPaintBump: THREE.CanvasTexture;
  truckCargoMap: THREE.CanvasTexture;
  tireTreadMap: THREE.CanvasTexture;
  licensePlateMap: THREE.CanvasTexture;
  tailLightMap: THREE.CanvasTexture;
  carbonWeaveMap: THREE.CanvasTexture;
  contactShadowMap: THREE.CanvasTexture;
  raindropMap: THREE.CanvasTexture;
  softRainStreakMap: THREE.CanvasTexture;
  rippleMap: THREE.CanvasTexture;
  puddleMap: THREE.CanvasTexture;
  pedClothingMap: THREE.CanvasTexture;
  pedClothingBump: THREE.CanvasTexture;
  pedFaceMap: THREE.CanvasTexture;
  pedFaceBump: THREE.CanvasTexture;
  pedHairMap: THREE.CanvasTexture;
  pedHairBump: THREE.CanvasTexture;
  newspaperMap: THREE.CanvasTexture;
  phoneScreenMap: THREE.CanvasTexture;
  metroFloorMap: THREE.CanvasTexture;
  metroFloorRoughness: THREE.CanvasTexture;
  metroWallMap: THREE.CanvasTexture;
  metroWallBump: THREE.CanvasTexture;
  metroSeatMap: THREE.CanvasTexture;
  metroSeatBump: THREE.CanvasTexture;
  buildingMaterials: Record<BuildingStyle, BuildingMaterialSet>;
  emissiveMaterials: THREE.MeshStandardMaterial[];
  dispose: () => void;
}

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  return [c, ctx];
}

function finalizeTex(
  canvas: HTMLCanvasElement,
  isColor: boolean,
  anisotropy: number,
  repeatX = 1,
  repeatY = 1
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  if (isColor) {
    tex.colorSpace = THREE.SRGBColorSpace;
  }
  tex.anisotropy = anisotropy;
  tex.needsUpdate = true;
  return tex;
}

// Smooth, Pitch-Black Rain-Flooded Wet Asphalt with Crisp Yellow Double Solid OR Dotted Single Center Lines (ZERO snow!)
function buildAsphaltTextures(anisotropy: number) {
  const size = 512;
  const [cDouble, ctxD] = makeCanvas(size, size);
  const [cDotted, ctxS] = makeCanvas(size, size);
  const [cRough, ctxR] = makeCanvas(size, size);
  const [cBump, ctxB] = makeCanvas(size, size);
  const rng = mulberry32(4201);

  // Smooth dark wet obsidian-black asphalt base
  for (const ctx of [ctxD, ctxS]) {
    ctx.fillStyle = '#0e1116';
    ctx.fillRect(0, 0, size, size);
  }

  // Controlled wet roughness (glossy puddles ~0.22, damp tarmac ~0.46 — rich dark sheen, NEVER blinding mirror!)
  ctxR.fillStyle = '#686868';
  ctxR.fillRect(0, 0, size, size);

  ctxB.fillStyle = '#808080';
  ctxB.fillRect(0, 0, size, size);

  // Subtle dark stone aggregate grain
  for (let i = 0; i < 14000; i++) {
    const x = rng() * size;
    const y = rng() * size;
    const v = Math.floor(11 + rng() * 18);
    const col = `rgb(${v},${v + 2},${v + 5})`;
    ctxD.fillStyle = col;
    ctxD.fillRect(x, y, 2, 2);
    ctxS.fillStyle = col;
    ctxS.fillRect(x, y, 2, 2);

    const b = Math.floor(116 + rng() * 24);
    ctxB.fillStyle = `rgb(${b},${b},${b})`;
    ctxB.fillRect(x, y, 2, 2);
  }

  // Subtle dark wet tire-track channels in BOTH lanes
  const trackXs = [size * 0.23, size * 0.35, size * 0.65, size * 0.77];
  for (const tx of trackXs) {
    const gr = ctxR.createLinearGradient(tx - 26, 0, tx + 26, 0);
    gr.addColorStop(0, 'rgba(104,104,104,0)');
    gr.addColorStop(0.5, 'rgba(38,38,38,0.82)');
    gr.addColorStop(1, 'rgba(104,104,104,0)');
    ctxR.fillStyle = gr;
    ctxR.fillRect(tx - 26, 0, 52, size);

    for (const ctx of [ctxD, ctxS]) {
      const gc = ctx.createLinearGradient(tx - 24, 0, tx + 24, 0);
      gc.addColorStop(0, 'rgba(6,8,12,0)');
      gc.addColorStop(0.5, 'rgba(5,7,11,0.55)');
      gc.addColorStop(1, 'rgba(6,8,12,0)');
      ctx.fillStyle = gc;
      ctx.fillRect(tx - 24, 0, 48, size);
    }
  }

  // Quiet, glassy dark rainwater puddles with delicate illusionary distant city shimmer
  const shimmerHues = [
    'rgba(48, 128, 165, 0.11)',
    'rgba(165, 112, 54, 0.10)',
    'rgba(142, 58, 108, 0.09)',
    'rgba(78, 108, 145, 0.11)',
  ];
  for (let i = 0; i < 34; i++) {
    const px = size * (0.08 + rng() * 0.84);
    const py = rng() * size;
    const rx = 24 + rng() * 64;
    const ry = 28 + rng() * 88;
    const rot = (rng() - 0.5) * 0.45;
    const g = ctxR.createRadialGradient(px, py, 2, px, py, Math.max(rx, ry));
    g.addColorStop(0, 'rgba(18,18,18,0.96)');
    g.addColorStop(0.65, 'rgba(38,38,38,0.58)');
    g.addColorStop(1, 'rgba(104,104,104,0)');
    ctxR.fillStyle = g;
    ctxR.beginPath();
    ctxR.ellipse(px, py, rx, ry, rot, 0, Math.PI * 2);
    ctxR.fill();

    // Subtle darkened puddle depth + quiet vertical city-light shimmer streak inside the puddle
    const shimmerCol = shimmerHues[i % shimmerHues.length];
    for (const ctx of [ctxD, ctxS]) {
      const gp = ctx.createRadialGradient(px, py, 2, px, py, Math.max(rx, ry));
      gp.addColorStop(0, 'rgba(3,5,9,0.56)');
      gp.addColorStop(0.75, 'rgba(5,8,13,0.22)');
      gp.addColorStop(1, 'rgba(5,8,13,0)');
      ctx.fillStyle = gp;
      ctx.beginPath();
      ctx.ellipse(px, py, rx, ry, rot, 0, Math.PI * 2);
      ctx.fill();

      const gs = ctx.createLinearGradient(px, py - ry * 0.75, px, py + ry * 0.75);
      gs.addColorStop(0, 'rgba(0,0,0,0)');
      gs.addColorStop(0.5, shimmerCol);
      gs.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = gs;
      ctx.fillRect(px - rx * 0.24, py - ry * 0.72, rx * 0.48, ry * 1.44);
    }
  }

  // Dark rainwater gutter strips along outer curbs (no snow!)
  for (const ctx of [ctxD, ctxS]) {
    for (const side of [0, 1]) {
      const grad = ctx.createLinearGradient(
        side === 0 ? 0 : size,
        0,
        side === 0 ? size * 0.08 : size * 0.92,
        0
      );
      grad.addColorStop(0, 'rgba(4,7,12,0.85)');
      grad.addColorStop(1, 'rgba(4,7,12,0)');
      ctx.fillStyle = grad;
      ctx.fillRect(side === 0 ? 0 : size * 0.92, 0, size * 0.08, size);
    }
  }

  // Crisp Solid White Outer Shoulder Lines on BOTH road types
  for (const ctx of [ctxD, ctxS]) {
    ctx.fillStyle = 'rgba(225, 232, 240, 0.85)';
    ctx.fillRect(size * 0.055, 0, 6, size);
    ctx.fillRect(size * 0.945 - 6, 0, 6, size);
  }

  // 1) DOUBLE SOLID BRIGHT YELLOW CENTER LINE (Avenues, Roundabout, Coastal Ring)
  ctxD.fillStyle = 'rgba(246, 198, 28, 0.94)';
  ctxD.fillRect(size * 0.5 - 9, 0, 6, size);
  ctxD.fillRect(size * 0.5 + 3, 0, 6, size);

  // 2) DOTTED SINGLE BRIGHT YELLOW CENTER LINE (Neighborhood & District Streets)
  ctxS.fillStyle = 'rgba(246, 198, 28, 0.94)';
  for (let y = 10; y < size; y += 84) {
    ctxS.fillRect(size * 0.5 - 4, y, 8, 46);
  }

  // Subtle asphalt cracks
  ctxB.strokeStyle = 'rgba(40,40,40,0.65)';
  ctxB.lineWidth = 1.4;
  for (let i = 0; i < 12; i++) {
    let cx = rng() * size;
    let cy = rng() * size;
    ctxB.beginPath();
    ctxB.moveTo(cx, cy);
    for (let s = 0; s < 5; s++) {
      cx += (rng() - 0.5) * 32;
      cy += (rng() - 0.5) * 32;
      ctxB.lineTo(cx, cy);
    }
    ctxB.stroke();
  }

  return {
    doubleMap: finalizeTex(cDouble, true, anisotropy, 1, 1),
    dottedMap: finalizeTex(cDotted, true, anisotropy, 1, 1),
    roughness: finalizeTex(cRough, false, anisotropy, 1, 1),
    bump: finalizeTex(cBump, false, anisotropy, 1, 1),
  };
}

// Rich Dark Rain-Soaked Grass & Damp Earth Terrain (ZERO Snow!)
function buildWetGrassGroundTextures(anisotropy: number) {
  const size = 512;
  const [cCol, ctxC] = makeCanvas(size, size);
  const [cBump, ctxB] = makeCanvas(size, size);
  const rng = mulberry32(9102);

  // Deep rain-drenched Russian dark pine-forest grass & damp soil
  ctxC.fillStyle = '#142016';
  ctxC.fillRect(0, 0, size, size);
  ctxB.fillStyle = '#808080';
  ctxB.fillRect(0, 0, size, size);

  // Organic damp earth & lush dark wet grass patches
  for (let i = 0; i < 130; i++) {
    const x = rng() * size;
    const y = rng() * size;
    const r = 18 + rng() * 64;
    const isMud = rng() < 0.28;
    const g = ctxC.createRadialGradient(x, y, 2, x, y, r);
    if (isMud) {
      g.addColorStop(0, 'rgba(34,27,20,0.58)');
      g.addColorStop(1, 'rgba(34,27,20,0)');
    } else {
      g.addColorStop(0, 'rgba(26,46,28,0.52)');
      g.addColorStop(1, 'rgba(26,46,28,0)');
    }
    ctxC.fillStyle = g;
    ctxC.beginPath();
    ctxC.arc(x, y, r, 0, Math.PI * 2);
    ctxC.fill();

    const gb = ctxB.createRadialGradient(x, y, 2, x, y, r);
    gb.addColorStop(0, isMud ? 'rgba(65,65,65,0.45)' : 'rgba(165,165,165,0.42)');
    gb.addColorStop(1, 'rgba(128,128,128,0)');
    ctxB.fillStyle = gb;
    ctxB.beginPath();
    ctxB.arc(x, y, r, 0, Math.PI * 2);
    ctxB.fill();
  }

  // Fine dark blades of wet grass
  for (let i = 0; i < 11000; i++) {
    const x = rng() * size;
    const y = rng() * size;
    const gVal = Math.floor(24 + rng() * 34);
    ctxC.fillStyle = `rgba(${Math.floor(gVal * 0.65)},${gVal},${Math.floor(gVal * 0.6)},0.48)`;
    ctxC.fillRect(x, y, 2, 3);
  }

  return {
    map: finalizeTex(cCol, true, anisotropy, 36, 36),
    bump: finalizeTex(cBump, false, anisotropy, 36, 36),
  };
}

function buildWeatheredConcrete(anisotropy: number) {
  const size = 256;
  const [cCol, ctxC] = makeCanvas(size, size);
  const [cBump, ctxB] = makeCanvas(size, size);
  const rng = mulberry32(3310);

  ctxC.fillStyle = '#757d85';
  ctxC.fillRect(0, 0, size, size);
  ctxB.fillStyle = '#808080';
  ctxB.fillRect(0, 0, size, size);

  ctxC.strokeStyle = 'rgba(30,34,38,0.45)';
  ctxC.lineWidth = 2;
  ctxB.strokeStyle = 'rgba(30,30,30,0.8)';
  ctxB.lineWidth = 2;
  for (let i = 0; i <= size; i += 64) {
    ctxC.beginPath();
    ctxC.moveTo(i, 0);
    ctxC.lineTo(i, size);
    ctxC.stroke();
    ctxC.beginPath();
    ctxC.moveTo(0, i);
    ctxC.lineTo(size, i);
    ctxC.stroke();

    ctxB.beginPath();
    ctxB.moveTo(i, 0);
    ctxB.lineTo(i, size);
    ctxB.stroke();
    ctxB.beginPath();
    ctxB.moveTo(0, i);
    ctxB.lineTo(size, i);
    ctxB.stroke();
  }

  for (let i = 0; i < 3500; i++) {
    const x = rng() * size;
    const y = rng() * size;
    const v = Math.floor(90 + rng() * 55);
    ctxC.fillStyle = `rgba(${v},${v + 2},${v + 4},0.35)`;
    ctxC.fillRect(x, y, 2, 2);
  }

  return {
    map: finalizeTex(cCol, true, anisotropy, 2, 2),
    bump: finalizeTex(cBump, false, anisotropy, 2, 2),
  };
}

// 16 Richly Differentiated Russian Architectural Facades (Imperial St. Petersburg, Stalinist Brick, Soviet Panelkas, Brutalist, Industrial)
interface FacadePalette {
  wall: string;
  trim: string;
  seam: string;
  accent?: string;
  rows: number;
  cols: number;
  warmChance: number;
  pattern: 'brick' | 'plaster' | 'panel' | 'corrugated' | 'concrete';
  archedWindows?: boolean;
  balconies?: boolean;
  storefront?: boolean;
}

const FACADE_PALETTES: Record<BuildingStyle, FacadePalette> = {
  commercial_brick: {
    wall: '#784638',
    trim: '#c9bba8',
    seam: '#42251d',
    accent: '#9a5846',
    rows: 6,
    cols: 6,
    warmChance: 0.62,
    pattern: 'brick',
    archedWindows: true,
    storefront: true,
  },
  commercial_ochre: {
    wall: '#b89454', // Classic St. Petersburg Imperial Ochre
    trim: '#e2dcd0',
    seam: '#7d6233',
    accent: '#d2ae6c',
    rows: 5,
    cols: 6,
    warmChance: 0.65,
    pattern: 'plaster',
    archedWindows: true,
    storefront: true,
  },
  commercial_mint: {
    wall: '#6e8c7e', // Heritage Russian Neoclassical Sage/Mint Plaster
    trim: '#dedcd5',
    seam: '#475c52',
    accent: '#87a698',
    rows: 5,
    cols: 5,
    warmChance: 0.58,
    pattern: 'plaster',
    archedWindows: true,
    storefront: true,
  },
  commercial_burgundy: {
    wall: '#643238', // Deep Merchant Terracotta-Burgundy Brick
    trim: '#cbbca9',
    seam: '#381a1e',
    accent: '#804148',
    rows: 6,
    cols: 6,
    warmChance: 0.6,
    pattern: 'brick',
    storefront: true,
  },
  commercial_cream: {
    wall: '#b5ab98', // Stalinist Sandstone/Cream Stucco
    trim: '#ddd6c7',
    seam: '#756e61',
    rows: 6,
    cols: 6,
    warmChance: 0.56,
    pattern: 'plaster',
    storefront: true,
  },
  commercial_slate: {
    wall: '#3a4858', // Northern Baltic Slate-Blue Facade
    trim: '#9aa4ae',
    seam: '#222c36',
    rows: 6,
    cols: 5,
    warmChance: 0.58,
    pattern: 'plaster',
    archedWindows: true,
    storefront: true,
  },
  brick_apt_red: {
    wall: '#6e322a', // Classic Russian Red-Brick Apartment Building
    trim: '#b2a696',
    seam: '#381814',
    accent: '#8a4035',
    rows: 7,
    cols: 7,
    warmChance: 0.56,
    pattern: 'brick',
    balconies: true,
  },
  brick_apt_terracotta: {
    wall: '#844b36', // Warm Terracotta Clay Brick Tenement Flats
    trim: '#bfb4a2',
    seam: '#48281c',
    accent: '#9c5b43',
    rows: 6,
    cols: 7,
    warmChance: 0.52,
    pattern: 'brick',
    balconies: true,
    archedWindows: true,
  },
  brick_apt_dark: {
    wall: '#4a2d29', // Soot-Weathered Dark Brown-Red Brick Apartment Block
    trim: '#8e867c',
    seam: '#241513',
    accent: '#633c36',
    rows: 8,
    cols: 7,
    warmChance: 0.5,
    pattern: 'brick',
    balconies: true,
  },
  panelka_grey: {
    wall: '#7b838a',
    trim: '#5c636a',
    seam: '#43494f',
    rows: 8,
    cols: 8,
    warmChance: 0.44,
    pattern: 'panel',
    balconies: true,
  },
  panelka_sand: {
    wall: '#9f8f72', // Warm Soviet ochre-sandstone prefab panel
    trim: '#756953',
    seam: '#544b3c',
    rows: 8,
    cols: 8,
    warmChance: 0.48,
    pattern: 'panel',
    balconies: true,
  },
  panelka_teal: {
    wall: '#5e797d', // Soviet turquoise-grey ceramic tile panelka
    trim: '#465b5e',
    seam: '#324245',
    rows: 8,
    cols: 8,
    warmChance: 0.45,
    pattern: 'panel',
    balconies: true,
  },
  panelka_rose: {
    wall: '#8c6966', // Faded Soviet dusty-rose brick/panel block
    trim: '#694d4b',
    seam: '#4a3533',
    rows: 7,
    cols: 7,
    warmChance: 0.46,
    pattern: 'panel',
    balconies: true,
  },
  panelka_cobalt: {
    wall: '#68798f', // Soviet blue-white geometric Brezhnevka mosaic
    trim: '#c9d0d8',
    seam: '#424e5e',
    accent: '#3e5d84',
    rows: 9,
    cols: 8,
    warmChance: 0.45,
    pattern: 'panel',
    balconies: true,
  },
  military_bunker: {
    wall: '#545b56',
    trim: '#3a3f3c',
    seam: '#272b28',
    rows: 3,
    cols: 6,
    warmChance: 0.25,
    pattern: 'concrete',
  },
  prison_block: {
    wall: '#5c6166',
    trim: '#3f4348',
    seam: '#2b2e32',
    rows: 5,
    cols: 10,
    warmChance: 0.34,
    pattern: 'concrete',
  },
  industrial_warehouse: {
    wall: '#694034', // Sooty Russian red factory brick
    trim: '#494e54',
    seam: '#331e18',
    rows: 4,
    cols: 6,
    warmChance: 0.4,
    pattern: 'brick',
  },
  dock_shed: {
    wall: '#4d5d6b', // Corrugated maritime steel shed
    trim: '#36424d',
    seam: '#262f38',
    rows: 3,
    cols: 8,
    warmChance: 0.32,
    pattern: 'corrugated',
  },
  industrial_concrete: {
    wall: '#6d706b', // Heavy weathered concrete depot/silo
    trim: '#4c4f4a',
    seam: '#343633',
    rows: 4,
    cols: 6,
    warmChance: 0.3,
    pattern: 'concrete',
  },
};

function buildFacadeMaterial(
  style: BuildingStyle,
  indexSeed: number,
  anisotropy: number,
  emissiveList: THREE.MeshStandardMaterial[]
): BuildingMaterialSet {
  const w = 512;
  const h = 512;
  const [cAlb, ctxA] = makeCanvas(w, h);
  const [cEmi, ctxE] = makeCanvas(w, h);
  const [cBmp, ctxB] = makeCanvas(w, h);
  const rng = mulberry32(1000 + indexSeed * 137);

  const p = FACADE_PALETTES[style];
  ctxA.fillStyle = p.wall;
  ctxA.fillRect(0, 0, w, h);
  ctxE.fillStyle = '#000000';
  ctxE.fillRect(0, 0, w, h);
  ctxB.fillStyle = '#808080';
  ctxB.fillRect(0, 0, w, h);

  // Surface Material Grain & Masonry Pattern
  if (p.pattern === 'brick') {
    for (let y = 0; y < h; y += 8) {
      const offset = (y / 8) % 2 === 0 ? 0 : 12;
      for (let x = -12; x < w; x += 24) {
        const shade = (rng() - 0.5) * 28;
        ctxA.fillStyle = `rgba(${shade > 0 ? 225 : 18}, ${shade > 0 ? 190 : 10}, ${shade > 0 ? 165 : 8}, ${Math.abs(shade) / 120})`;
        ctxA.fillRect(x + offset, y, 22, 6);
      }
      ctxA.fillStyle = 'rgba(28,18,14,0.24)';
      ctxA.fillRect(0, y + 7, w, 1);
      ctxB.fillStyle = 'rgba(52,52,52,0.5)';
      ctxB.fillRect(0, y + 7, w, 1);
    }
  } else if (p.pattern === 'corrugated') {
    for (let x = 0; x < w; x += 8) {
      ctxA.fillStyle = x % 16 === 0 ? 'rgba(255,255,255,0.1)' : 'rgba(0,0,0,0.2)';
      ctxA.fillRect(x, 0, 4, h);
      ctxB.fillStyle = x % 16 === 0 ? '#b0b0b0' : '#505050';
      ctxB.fillRect(x, 0, 4, h);
    }
  } else if (p.pattern === 'plaster') {
    // Russian classical stucco with subtle stone rustication on lower floors & pilasters
    for (let i = 0; i < 5500; i++) {
      const x = rng() * w;
      const y = rng() * h;
      ctxA.fillStyle = rng() > 0.5 ? 'rgba(255,252,245,0.08)' : 'rgba(24,22,20,0.08)';
      ctxA.fillRect(x, y, 4, 4);
    }
    // Decorative neoclassical pilasters between window columns
    const colW = w / p.cols;
    for (let c = 0; c <= p.cols; c++) {
      const px = c * colW;
      ctxA.fillStyle = p.trim;
      ctxA.fillRect(px - 4, 0, 8, h);
      ctxB.fillStyle = '#c4c4c4';
      ctxB.fillRect(px - 4, 0, 8, h);
    }
  } else {
    // Concrete / Panelka weathering
    for (let i = 0; i < 6500; i++) {
      const x = rng() * w;
      const y = rng() * h;
      ctxA.fillStyle = rng() > 0.5 ? 'rgba(225,230,235,0.09)' : 'rgba(18,22,26,0.11)';
      ctxA.fillRect(x, y, 3, 3);
    }
  }

  // Horizontal cornices & prefab panel joints
  const rowH = h / p.rows;
  const colW = w / p.cols;
  for (let r = 0; r <= p.rows; r++) {
    const y = Math.floor(r * rowH);
    ctxA.fillStyle = p.seam;
    ctxA.fillRect(0, y, w, 3);
    ctxA.fillStyle = p.trim;
    ctxA.fillRect(0, y + 3, w, p.pattern === 'plaster' ? 6 : 3);
    ctxB.fillStyle = '#363636';
    ctxB.fillRect(0, y, w, 3);
    ctxB.fillStyle = '#b8b8b8';
    ctxB.fillRect(0, y + 3, w, 4);
  }
  if (p.pattern === 'panel' || p.pattern === 'concrete') {
    for (let c = 0; c <= p.cols; c++) {
      const x = Math.floor(c * colW);
      ctxA.fillStyle = p.seam;
      ctxA.fillRect(x, 0, 2, h);
      ctxB.fillStyle = '#3e3e3e';
      ctxB.fillRect(x, 0, 2, h);
    }
  }

  // Soviet Brezhnevka accent stripe for cobalt panelka
  if (style === 'panelka_cobalt' && p.accent) {
    ctxA.fillStyle = p.accent;
    ctxA.fillRect(0, 0, w, rowH * 0.45);
    ctxA.fillRect(0, h - rowH * 1.15, w, rowH * 0.25);
  }

  // Winter rain & soot weathering streaks
  for (let i = 0; i < 38; i++) {
    const sx = rng() * w;
    const sy = Math.floor(rng() * p.rows) * rowH;
    const sh = 18 + rng() * 52;
    const g = ctxA.createLinearGradient(sx, sy, sx, sy + sh);
    g.addColorStop(0, 'rgba(18,22,26,0.34)');
    g.addColorStop(1, 'rgba(18,22,26,0)');
    ctxA.fillStyle = g;
    ctxA.fillRect(sx, sy, 3 + rng() * 7, sh);
  }

  // Windows, Arched Pediments, Balconies, Prison Bars & Glowing Cyrillic Storefronts
  for (let r = 0; r < p.rows; r++) {
    const isGround = r === p.rows - 1;
    for (let c = 0; c < p.cols; c++) {
      const cellX = c * colW;
      const cellY = r * rowH;

      if (isGround && p.storefront) {
        ctxA.fillStyle = '#262b30';
        ctxA.fillRect(cellX + 4, cellY + 6, colW - 8, rowH - 10);

        const litShop = rng() < 0.86;
        ctxA.fillStyle = litShop ? '#8e7c5a' : '#192028';
        ctxA.fillRect(cellX + 8, cellY + 18, colW - 16, rowH - 26);
        if (litShop) {
          ctxE.fillStyle = rng() < 0.72 ? '#ffca82' : '#9ee2ff';
          ctxE.fillRect(cellX + 8, cellY + 18, colW - 16, rowH - 26);
        }

        const signColors = ['#1c5e3a', '#7c241f', '#20446c', '#8a581c', '#5e2b58'];
        const signColor = signColors[(c + indexSeed + Math.floor(rng() * 5)) % signColors.length];
        ctxA.fillStyle = signColor;
        ctxA.fillRect(cellX + 6, cellY + 5, colW - 12, 11);
        ctxE.fillStyle =
          signColor === '#1c5e3a'
            ? '#3ae08c'
            : signColor === '#7c241f'
            ? '#ff6b5a'
            : '#ffd47e';
        ctxE.fillRect(cellX + 10, cellY + 8, colW - 20, 5);
        continue;
      }

      const padX = style === 'prison_block' ? colW * 0.28 : colW * 0.21;
      const padY = style === 'military_bunker' ? rowH * 0.36 : rowH * 0.21;
      const winW = colW - padX * 2;
      const winH = style === 'military_bunker' ? rowH * 0.22 : rowH - padY * 2;
      const wx = cellX + padX;
      const wy = cellY + padY;

      // Decorative window casing / arched pediment
      ctxA.fillStyle = p.trim;
      ctxA.fillRect(wx - 4, wy - 4, winW + 8, winH + 8);
      if (p.archedWindows) {
        ctxA.beginPath();
        ctxA.arc(wx + winW * 0.5, wy, winW * 0.52, Math.PI, 0);
        ctxA.fill();
      }
      // Snow resting on window sill
      ctxA.fillStyle = '#d0dae4';
      ctxA.fillRect(wx - 5, wy + winH + 2, winW + 10, 4);

      // Dark glazed interior
      ctxA.fillStyle = '#17202a';
      ctxA.fillRect(wx, wy, winW, winH);
      ctxB.fillStyle = '#242424';
      ctxB.fillRect(wx, wy, winW, winH);

      if (rng() < p.warmChance) {
        const temp = rng();
        const emiCol =
          temp < 0.62
            ? '#ffb969'
            : temp < 0.85
            ? '#ffe0a8'
            : '#8fc6ea';
        ctxE.fillStyle = emiCol;
        ctxE.fillRect(wx + 2, wy + 2, winW - 4, winH - 4);
        if (rng() < 0.45) {
          ctxE.fillStyle = 'rgba(0,0,0,0.45)';
          ctxE.fillRect(wx + 2, wy + 2, (winW - 4) * 0.35, winH - 4);
        }
        ctxA.fillStyle = '#484339';
        ctxA.fillRect(wx + 2, wy + 2, winW - 4, winH - 4);
      }

      // Mullions / prison bars
      ctxA.fillStyle = '#2b3138';
      ctxE.fillStyle = '#000000';
      if (style === 'prison_block') {
        for (let bx = wx + 5; bx < wx + winW - 3; bx += 6) {
          ctxA.fillRect(bx, wy, 2, winH);
          ctxE.fillRect(bx, wy, 2, winH);
        }
      } else {
        ctxA.fillRect(wx + winW * 0.5 - 1, wy, 2, winH);
        ctxA.fillRect(wx, wy + winH * 0.38, winW, 2);
        ctxE.fillRect(wx + winW * 0.5 - 1, wy, 2, winH);
        ctxE.fillRect(wx, wy + winH * 0.38, winW, 2);
      }

      // Soviet Panelka balconies
      if (p.balconies && c % 2 === 1 && r > 0 && !isGround) {
        ctxA.fillStyle = p.trim;
        ctxA.fillRect(wx - 6, wy + winH * 0.44, winW + 12, winH * 0.62);
        ctxA.fillStyle = '#d4dde8';
        ctxA.fillRect(wx - 6, wy + winH * 0.44, winW + 12, 3);
        ctxE.fillStyle = '#000000';
        ctxE.fillRect(wx - 6, wy + winH * 0.44, winW + 12, winH * 0.62);
        ctxB.fillStyle = '#e0e0e0';
        ctxB.fillRect(wx - 6, wy + winH * 0.44, winW + 12, winH * 0.62);
      }
    }
  }

  // Rain-soaked dark masonry moisture along building base (zero snow!)
  const baseGrad = ctxA.createLinearGradient(0, h - 32, 0, h);
  baseGrad.addColorStop(0, 'rgba(10,14,18,0)');
  baseGrad.addColorStop(1, 'rgba(8,10,14,0.68)');
  ctxA.fillStyle = baseGrad;
  ctxA.fillRect(0, h - 32, w, 32);

  const map = finalizeTex(cAlb, true, anisotropy, 1, 1);
  const emiMap = finalizeTex(cEmi, true, anisotropy, 1, 1);
  const bmpMap = finalizeTex(cBmp, false, anisotropy, 1, 1);

  const sideMat = new THREE.MeshStandardMaterial({
    map,
    emissiveMap: emiMap,
    emissive: new THREE.Color('#ffbe78'),
    emissiveIntensity: 0.85,
    bumpMap: bmpMap,
    bumpScale: 0.36,
    roughness: p.pattern === 'corrugated' ? 0.48 : 0.78,
    metalness: p.pattern === 'corrugated' ? 0.42 : 0.08,
  });
  emissiveList.push(sideMat);

  // Dark rain-drenched tar & gravel rooftop (zero white snow!)
  const [cRoof, ctxRoof] = makeCanvas(256, 256);
  ctxRoof.fillStyle = '#1b1f25';
  ctxRoof.fillRect(0, 0, 256, 256);
  ctxRoof.strokeStyle = 'rgba(42,48,56,0.5)';
  ctxRoof.lineWidth = 4;
  ctxRoof.strokeRect(4, 4, 248, 248);
  for (let i = 0; i < 1200; i++) {
    const v = Math.floor(20 + rng() * 26);
    ctxRoof.fillStyle = `rgba(${v},${v + 2},${v + 5},0.5)`;
    ctxRoof.fillRect(rng() * 256, rng() * 256, 4, 4);
  }
  const roofMap = finalizeTex(cRoof, true, anisotropy, 1, 1);
  const roofMat = new THREE.MeshStandardMaterial({
    map: roofMap,
    roughness: 0.65,
    metalness: 0.12,
  });

  return { side: sideMat, roof: roofMat };
}

function buildCathedralTextures(anisotropy: number) {
  const [cW, ctxW] = makeCanvas(256, 256);
  ctxW.fillStyle = '#c8c2b4';
  ctxW.fillRect(0, 0, 256, 256);
  ctxW.fillStyle = '#8b3c32';
  ctxW.fillRect(0, 12, 256, 16);
  ctxW.fillRect(0, 122, 256, 12);
  ctxW.fillStyle = '#b49246';
  ctxW.fillRect(0, 28, 256, 5);
  for (let x = 22; x < 256; x += 64) {
    ctxW.fillStyle = '#242a34';
    ctxW.fillRect(x, 48, 20, 56);
    ctxW.beginPath();
    ctxW.arc(x + 10, 48, 10, Math.PI, 0);
    ctxW.fill();
    ctxW.strokeStyle = '#d4c9a8';
    ctxW.lineWidth = 3;
    ctxW.strokeRect(x - 2, 48, 24, 56);
  }
  const wallMap = finalizeTex(cW, true, anisotropy, 2, 1);

  const [cG, ctxG] = makeCanvas(256, 256);
  ctxG.fillStyle = '#cfa03a';
  ctxG.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 16) {
    for (let x = 0; x < 256; x += 16) {
      ctxG.strokeStyle = 'rgba(110,72,12,0.45)';
      ctxG.beginPath();
      ctxG.arc(x + ((y / 16) % 2) * 8, y, 8, 0, Math.PI);
      ctxG.stroke();
    }
  }
  const domeGoldMap = finalizeTex(cG, true, anisotropy, 3, 3);

  const [cB, ctxB] = makeCanvas(256, 256);
  ctxB.fillStyle = '#1d365c';
  ctxB.fillRect(0, 0, 256, 256);
  ctxB.fillStyle = '#e5bc55';
  for (let y = 16; y < 256; y += 32) {
    for (let x = 16; x < 256; x += 32) {
      ctxB.beginPath();
      ctxB.arc(x + ((y / 32) % 2) * 16, y, 3, 0, Math.PI * 2);
      ctxB.fill();
    }
  }
  const domeBlueMap = finalizeTex(cB, true, anisotropy, 2, 2);

  return { wallMap, domeGoldMap, domeBlueMap };
}

function buildContainerTextures(anisotropy: number): THREE.CanvasTexture[] {
  const colors = ['#7c3128', '#27445e', '#3c533c', '#8c692b'];
  return colors.map((col, idx) => {
    const [c, ctx] = makeCanvas(256, 128);
    const rng = mulberry32(5500 + idx * 17);
    ctx.fillStyle = col;
    ctx.fillRect(0, 0, 256, 128);
    for (let x = 0; x < 256; x += 10) {
      ctx.fillStyle = 'rgba(0,0,0,0.22)';
      ctx.fillRect(x, 6, 4, 116);
      ctx.fillStyle = 'rgba(255,255,255,0.08)';
      ctx.fillRect(x + 4, 6, 2, 116);
    }
    for (let i = 0; i < 45; i++) {
      ctx.fillStyle = rng() > 0.35 ? 'rgba(92,42,18,0.32)' : 'rgba(200,212,224,0.28)';
      ctx.fillRect(rng() * 256, rng() * 128, 6 + rng() * 18, 4 + rng() * 16);
    }
    ctx.fillStyle = 'rgba(235,235,230,0.68)';
    ctx.font = 'bold 14px monospace';
    ctx.fillText(`MSKU ${4012 + idx * 318}`, 16, 30);
    return finalizeTex(c, true, anisotropy, 1, 1);
  });
}

function buildCarTextures(anisotropy: number) {
  const size = 512;
  const [cPaint, ctxP] = makeCanvas(size, size);
  const [cRough, ctxR] = makeCanvas(size, size);
  const rng = mulberry32(7771);

  // Deep Gloss Obsidian Charcoal Metallic Paint (calibrated so sculpted curves shine at night without crushing to flat #000)
  const grad = ctxP.createLinearGradient(0, 0, 0, size);
  grad.addColorStop(0, '#18202c');
  grad.addColorStop(0.45, '#11161f');
  grad.addColorStop(0.82, '#161c26');
  grad.addColorStop(1, '#202630');
  ctxP.fillStyle = grad;
  ctxP.fillRect(0, 0, size, size);

  ctxR.fillStyle = '#242424';
  ctxR.fillRect(0, 0, size, size);
  const gradR = ctxR.createLinearGradient(0, size * 0.78, 0, size);
  gradR.addColorStop(0, 'rgba(36,36,36,0)');
  gradR.addColorStop(1, 'rgba(115,115,115,0.55)');
  ctxR.fillStyle = gradR;
  ctxR.fillRect(0, size * 0.78, size, size * 0.22);

  // Ultra-fine metallic charcoal-sapphire pearl flake
  for (let i = 0; i < 8000; i++) {
    const x = rng() * size;
    const y = rng() * size;
    const a = 0.03 + rng() * 0.055;
    ctxP.fillStyle = `rgba(135,170,210,${a})`;
    ctxP.fillRect(x, y, 1.2, 1.2);
  }

  // Subtle wet rain-sheen streaks along clearcoat roughness (organic flow, no chunky dots!)
  for (let i = 0; i < 240; i++) {
    const x = rng() * size;
    const y = rng() * size;
    const len = 10 + rng() * 28;
    ctxR.strokeStyle = 'rgba(10,10,10,0.45)';
    ctxR.lineWidth = 1.1;
    ctxR.beginPath();
    ctxR.moveTo(x, y);
    ctxR.lineTo(x + (rng() - 0.5) * 3, y + len);
    ctxR.stroke();
  }

  // Smooth neutral-white metallic automotive paint map for ALL traffic cars (tinted per-vehicle via material.color!)
  const [cTP, ctxTP] = makeCanvas(256, 256);
  const [cTR, ctxTR] = makeCanvas(256, 256);
  const tGrad = ctxTP.createLinearGradient(0, 0, 0, 256);
  tGrad.addColorStop(0, '#f4f7fa');
  tGrad.addColorStop(0.55, '#dfe5ec');
  tGrad.addColorStop(0.86, '#cfd6de');
  tGrad.addColorStop(1, '#aeb6bf');
  ctxTP.fillStyle = tGrad;
  ctxTP.fillRect(0, 0, 256, 256);
  // Subtle crisp automotive panel seams & trim creases
  ctxTP.strokeStyle = 'rgba(20,26,34,0.22)';
  ctxTP.lineWidth = 2;
  ctxTP.strokeRect(8, 8, 240, 240);
  ctxTP.beginPath();
  ctxTP.moveTo(0, 128);
  ctxTP.lineTo(256, 128);
  ctxTP.stroke();
  for (let i = 0; i < 3200; i++) {
    const v = 215 + Math.floor(rng() * 40);
    ctxTP.fillStyle = `rgba(${v},${v},${v},0.14)`;
    ctxTP.fillRect(rng() * 256, rng() * 256, 1.3, 1.3);
  }

  ctxTR.fillStyle = '#383838';
  ctxTR.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 140; i++) {
    const x = rng() * 256;
    const y = rng() * 256;
    ctxTR.strokeStyle = 'rgba(16,16,16,0.5)';
    ctxTR.lineWidth = 1.2;
    ctxTR.beginPath();
    ctxTR.moveTo(x, y);
    ctxTR.lineTo(x + (rng() - 0.5) * 2, y + 12 + rng() * 24);
    ctxTR.stroke();
  }

  // Ribbed weathered metallic cargo trailer texture for freight trucks
  const [cCargo, ctxCg] = makeCanvas(256, 128);
  ctxCg.fillStyle = '#b8c0c8';
  ctxCg.fillRect(0, 0, 256, 128);
  for (let x = 0; x < 256; x += 8) {
    ctxCg.fillStyle = 'rgba(0,0,0,0.18)';
    ctxCg.fillRect(x, 6, 3, 116);
    ctxCg.fillStyle = 'rgba(255,255,255,0.12)';
    ctxCg.fillRect(x + 3, 6, 2, 116);
  }
  ctxCg.fillStyle = '#1e2836';
  ctxCg.fillRect(0, 108, 256, 14);
  ctxCg.fillStyle = '#f59e0b';
  for (let x = 10; x < 256; x += 28) {
    ctxCg.fillRect(x, 112, 14, 5);
  }

  const [cTire, ctxT] = makeCanvas(256, 256);
  ctxT.fillStyle = '#181a1d';
  ctxT.fillRect(0, 0, 256, 256);
  ctxT.strokeStyle = '#0c0d0f';
  ctxT.lineWidth = 6;
  for (let y = 0; y < 256; y += 22) {
    ctxT.beginPath();
    ctxT.moveTo(0, y);
    ctxT.lineTo(128, y + 14);
    ctxT.lineTo(256, y);
    ctxT.stroke();
    ctxT.strokeStyle = 'rgba(180,192,205,0.22)';
    ctxT.lineWidth = 2;
    ctxT.beginPath();
    ctxT.moveTo(20, y + 3);
    ctxT.lineTo(128, y + 16);
    ctxT.lineTo(236, y + 3);
    ctxT.stroke();
    ctxT.strokeStyle = '#0c0d0f';
    ctxT.lineWidth = 6;
  }

  const [cPlate, ctxPl] = makeCanvas(256, 64);
  ctxPl.fillStyle = '#e6e8eb';
  ctxPl.fillRect(0, 0, 256, 64);
  ctxPl.strokeStyle = '#111111';
  ctxPl.lineWidth = 4;
  ctxPl.strokeRect(3, 3, 250, 58);
  ctxPl.beginPath();
  ctxPl.moveTo(192, 4);
  ctxPl.lineTo(192, 60);
  ctxPl.stroke();
  ctxPl.fillStyle = '#111111';
  ctxPl.font = 'bold 34px monospace';
  ctxPl.fillText('A 774 MP', 14, 44);
  ctxPl.font = 'bold 24px monospace';
  ctxPl.fillText('78', 204, 30);
  ctxPl.font = 'bold 12px sans-serif';
  ctxPl.fillText('RUS', 198, 52);
  ctxPl.fillStyle = '#ffffff';
  ctxPl.fillRect(228, 39, 18, 4);
  ctxPl.fillStyle = '#1d4ed8';
  ctxPl.fillRect(228, 43, 18, 4);
  ctxPl.fillStyle = '#dc2626';
  ctxPl.fillRect(228, 47, 18, 4);

  // Crisp automotive panel-seam & fine brushed metallic micro-grain bump maps for Hero & Traffic cars!
  const [cCarBump, ctxCB] = makeCanvas(512, 512);
  ctxCB.fillStyle = '#808080';
  ctxCB.fillRect(0, 0, 512, 512);
  // Subtle sculpted panel shutlines & aerodynamic body crease grooves
  ctxCB.strokeStyle = '#3c3c3c';
  ctxCB.lineWidth = 3;
  ctxCB.strokeRect(18, 18, 476, 476);
  ctxCB.beginPath();
  ctxCB.moveTo(0, 170);
  ctxCB.lineTo(512, 170);
  ctxCB.moveTo(0, 342);
  ctxCB.lineTo(512, 342);
  ctxCB.moveTo(256, 0);
  ctxCB.lineTo(256, 512);
  ctxCB.stroke();
  ctxCB.strokeStyle = '#a4a4a4';
  ctxCB.lineWidth = 1.5;
  ctxCB.beginPath();
  ctxCB.moveTo(0, 173);
  ctxCB.lineTo(512, 173);
  ctxCB.moveTo(0, 345);
  ctxCB.lineTo(512, 345);
  ctxCB.stroke();
  for (let i = 0; i < 6500; i++) {
    const v = 120 + Math.floor(rng() * 17);
    ctxCB.fillStyle = `rgb(${v},${v},${v})`;
    ctxCB.fillRect(rng() * 512, rng() * 512, 2, 1);
  }

  const [cTBump, ctxTB] = makeCanvas(256, 256);
  ctxTB.fillStyle = '#808080';
  ctxTB.fillRect(0, 0, 256, 256);
  ctxTB.strokeStyle = '#404040';
  ctxTB.lineWidth = 2.5;
  ctxTB.strokeRect(8, 8, 240, 240);
  ctxTB.beginPath();
  ctxTB.moveTo(0, 128);
  ctxTB.lineTo(256, 128);
  ctxTB.moveTo(128, 0);
  ctxTB.lineTo(128, 256);
  ctxTB.stroke();
  for (let i = 0; i < 2400; i++) {
    const v = 118 + Math.floor(rng() * 20);
    ctxTB.fillStyle = `rgb(${v},${v},${v})`;
    ctxTB.fillRect(rng() * 256, rng() * 256, 2, 1);
  }

  // =========================================================================
  // PHOTOREALISTIC SMOKED OLED TAILLIGHT OPTICS TEXTURE (Multi-cell crimson core + prism ribs!)
  // =========================================================================
  const [cTail, ctxTl] = makeCanvas(256, 64);
  const tlBg = ctxTl.createLinearGradient(0, 0, 0, 64);
  tlBg.addColorStop(0.0, '#180205');
  tlBg.addColorStop(0.22, '#5c060e');
  tlBg.addColorStop(0.5, '#d61420');
  tlBg.addColorStop(0.78, '#5c060e');
  tlBg.addColorStop(1.0, '#140204');
  ctxTl.fillStyle = tlBg;
  ctxTl.fillRect(0, 0, 256, 64);

  // Hot luminous OLED filament core & sculpted crystalline prism ribs
  const coreGrad = ctxTl.createLinearGradient(0, 16, 0, 48);
  coreGrad.addColorStop(0.0, 'rgba(255, 64, 48, 0.0)');
  coreGrad.addColorStop(0.32, 'rgba(255, 86, 52, 0.85)');
  coreGrad.addColorStop(0.5, 'rgba(255, 198, 128, 0.96)');
  coreGrad.addColorStop(0.68, 'rgba(255, 78, 46, 0.85)');
  coreGrad.addColorStop(1.0, 'rgba(255, 40, 32, 0.0)');
  ctxTl.fillStyle = coreGrad;
  ctxTl.fillRect(4, 16, 248, 32);

  // Fine vertical Fresnel lens micro-flutes + sculpted dark divider blades
  for (let x = 0; x < 256; x += 4) {
    ctxTl.fillStyle = x % 8 === 0 ? 'rgba(255,220,190,0.16)' : 'rgba(18,0,4,0.34)';
    ctxTl.fillRect(x, 4, 2, 56);
  }
  for (let seg = 1; seg < 8; seg++) {
    const sx = seg * 32;
    ctxTl.fillStyle = 'rgba(12, 2, 4, 0.72)';
    ctxTl.fillRect(sx - 2, 2, 4, 60);
  }
  // Smoked outer polycarbonate bevel border
  ctxTl.strokeStyle = 'rgba(10, 2, 4, 0.88)';
  ctxTl.lineWidth = 5;
  ctxTl.strokeRect(2.5, 2.5, 251, 59);

  // =========================================================================
  // 2x2 TWILL CARBON FIBER WEAVE TEXTURE (Aero splitters, diffusers, mirrors!)
  // =========================================================================
  const [cCarb, ctxCb] = makeCanvas(128, 128);
  ctxCb.fillStyle = '#11151b';
  ctxCb.fillRect(0, 0, 128, 128);
  for (let y = 0; y < 128; y += 8) {
    for (let x = 0; x < 128; x += 8) {
      const diag = ((x + y) / 8) % 2 === 0;
      const g = ctxCb.createLinearGradient(x, y, x + 8, y + 8);
      if (diag) {
        g.addColorStop(0, '#2a313c');
        g.addColorStop(0.5, '#191f28');
        g.addColorStop(1, '#0d1015');
      } else {
        g.addColorStop(0, '#0f1318');
        g.addColorStop(0.5, '#222833');
        g.addColorStop(1, '#12161d');
      }
      ctxCb.fillStyle = g;
      ctxCb.fillRect(x, y, 7, 7);
    }
  }

  return {
    paintMap: finalizeTex(cPaint, true, anisotropy, 1, 1),
    paintRoughness: finalizeTex(cRough, false, anisotropy, 1, 1),
    bodyBump: finalizeTex(cCarBump, false, anisotropy, 1, 1),
    trafficPaintMap: finalizeTex(cTP, true, anisotropy, 1, 1),
    trafficPaintRoughness: finalizeTex(cTR, false, anisotropy, 1, 1),
    trafficBump: finalizeTex(cTBump, false, anisotropy, 1, 1),
    truckCargoMap: finalizeTex(cCargo, true, anisotropy, 1, 1),
    tireMap: finalizeTex(cTire, true, anisotropy, 1, 4),
    plateMap: finalizeTex(cPlate, true, anisotropy, 1, 1),
    tailLightMap: finalizeTex(cTail, true, anisotropy, 1, 1),
    carbonWeaveMap: finalizeTex(cCarb, true, anisotropy, 4, 4),
  };
}

function buildUtilitySprites(anisotropy: number) {
  const [cShad, ctxS] = makeCanvas(128, 128);
  const gs = ctxS.createRadialGradient(64, 64, 14, 64, 64, 62);
  gs.addColorStop(0, 'rgba(4,7,11,0.88)');
  gs.addColorStop(0.58, 'rgba(4,7,11,0.52)');
  gs.addColorStop(1, 'rgba(4,7,11,0)');
  ctxS.fillStyle = gs;
  ctxS.fillRect(0, 0, 128, 128);

  // Soft natural water-mist puff sprite (NO hard glowing blue bead!)
  const [cDrop, ctxDr] = makeCanvas(64, 64);
  const gdr = ctxDr.createRadialGradient(32, 32, 1, 32, 32, 30);
  gdr.addColorStop(0, 'rgba(210,224,236,0.42)');
  gdr.addColorStop(0.38, 'rgba(170,188,205,0.22)');
  gdr.addColorStop(0.72, 'rgba(140,160,180,0.08)');
  gdr.addColorStop(1, 'rgba(120,140,160,0)');
  ctxDr.fillStyle = gdr;
  ctxDr.fillRect(0, 0, 64, 64);

  // Crisp delicate reflective water ripple ring (subtle outer crest + tiny wet highlight core)
  const [cRip, ctxRip] = makeCanvas(128, 128);
  ctxRip.strokeStyle = 'rgba(218,232,248,0.68)';
  ctxRip.lineWidth = 2.1;
  ctxRip.beginPath();
  ctxRip.arc(64, 64, 48, 0, Math.PI * 2);
  ctxRip.stroke();
  ctxRip.strokeStyle = 'rgba(182,204,226,0.34)';
  ctxRip.lineWidth = 1.4;
  ctxRip.beginPath();
  ctxRip.arc(64, 64, 32, 0, Math.PI * 2);
  ctxRip.stroke();
  const ripCore = ctxRip.createRadialGradient(64, 64, 1, 64, 64, 14);
  ripCore.addColorStop(0, 'rgba(225,238,252,0.45)');
  ripCore.addColorStop(1, 'rgba(200,220,240,0)');
  ctxRip.fillStyle = ripCore;
  ctxRip.beginPath();
  ctxRip.arc(64, 64, 14, 0, Math.PI * 2);
  ctxRip.fill();

  // Barely-visible organic dark wet puddle silhouette (understated low-reflectivity street puddle!)
  const [cPud, ctxPud] = makeCanvas(256, 256);
  const pudGrad = ctxPud.createRadialGradient(128, 128, 18, 128, 128, 118);
  pudGrad.addColorStop(0.0, 'rgba(130, 152, 178, 0.36)');
  pudGrad.addColorStop(0.45, 'rgba(102, 124, 148, 0.24)');
  pudGrad.addColorStop(0.78, 'rgba(72, 92, 114, 0.08)');
  pudGrad.addColorStop(1.0, 'rgba(40, 56, 74, 0.0)');
  ctxPud.fillStyle = pudGrad;
  ctxPud.beginPath();
  ctxPud.ellipse(128, 128, 116, 92, 0.25, 0, Math.PI * 2);
  ctxPud.fill();
  // Subtle broken sky-streak shimmer across center of puddle
  const streakGrad = ctxPud.createLinearGradient(88, 60, 168, 196);
  streakGrad.addColorStop(0, 'rgba(180,206,232,0)');
  streakGrad.addColorStop(0.5, 'rgba(180,206,232,0.16)');
  streakGrad.addColorStop(1, 'rgba(180,206,232,0)');
  ctxPud.fillStyle = streakGrad;
  ctxPud.fillRect(72, 56, 112, 144);

  // =========================================================================
  // LIFELIKE 512x512 WOVEN CLOTHING FABRIC ALBEDO + DRAPED FOLD BUMP MAP
  // Diagonal wool/twill micro-weave + organic tension creases + stitched seams!
  // =========================================================================
  const [cCloth, ctxCl] = makeCanvas(512, 512);
  const [cClothB, ctxClB] = makeCanvas(512, 512);
  const clRng = mulberry32(41209);

  const clGrad = ctxCl.createLinearGradient(0, 0, 0, 512);
  clGrad.addColorStop(0.0, '#f5f6f8');
  clGrad.addColorStop(0.32, '#eaedf1');
  clGrad.addColorStop(0.74, '#d3d7df');
  clGrad.addColorStop(1.0, '#b5bbc5');
  ctxCl.fillStyle = clGrad;
  ctxCl.fillRect(0, 0, 512, 512);

  ctxClB.fillStyle = '#808080';
  ctxClB.fillRect(0, 0, 512, 512);

  // Fine woven wool/twill warp & weft micro-threads (both albedo & bump!)
  for (let y = 0; y < 512; y += 2) {
    ctxCl.fillStyle = y % 4 === 0 ? 'rgba(255,255,255,0.055)' : 'rgba(18,22,30,0.055)';
    ctxCl.fillRect(0, y, 512, 1);
    ctxClB.fillStyle = y % 4 === 0 ? 'rgba(155,155,155,0.28)' : 'rgba(102,102,102,0.28)';
    ctxClB.fillRect(0, y, 512, 1);
  }
  for (let x = 0; x < 512; x += 3) {
    ctxCl.fillStyle = x % 6 === 0 ? 'rgba(255,255,255,0.035)' : 'rgba(18,22,30,0.038)';
    ctxCl.fillRect(x, 0, 1, 512);
    ctxClB.fillStyle = x % 6 === 0 ? 'rgba(148,148,148,0.22)' : 'rgba(108,108,108,0.22)';
    ctxClB.fillRect(x, 0, 1, 512);
  }
  // Diagonal twill weave cross-hatch micro-texture
  ctxClB.strokeStyle = 'rgba(168,168,168,0.14)';
  ctxClB.lineWidth = 1;
  for (let d = -512; d < 512; d += 8) {
    ctxClB.beginPath();
    ctxClB.moveTo(d, 0);
    ctxClB.lineTo(d + 512, 512);
    ctxClB.stroke();
  }
  for (let i = 0; i < 9500; i++) {
    const x = clRng() * 512;
    const y = clRng() * 512;
    const hi = clRng() > 0.5;
    ctxCl.fillStyle = hi ? 'rgba(255,255,255,0.055)' : 'rgba(14,18,26,0.065)';
    ctxCl.fillRect(x, y, 2, 2);
    ctxClB.fillStyle = hi ? 'rgba(165,165,165,0.25)' : 'rgba(90,90,90,0.25)';
    ctxClB.fillRect(x, y, 2, 2);
  }

  // Organic draped cloth folds & tension wrinkles (soft S-curved shaded ridges & valleys!)
  const drawClothFold = (
    x0: number,
    y0: number,
    x1: number,
    y1: number,
    width: number,
    depth: number
  ) => {
    const cx = (x0 + x1) * 0.5 + (clRng() - 0.5) * 26;
    const cy = (y0 + y1) * 0.5 + (clRng() - 0.5) * 18;
    // Soft valley shadow on albedo + deep valley in bump
    ctxCl.save();
    ctxCl.strokeStyle = `rgba(14,18,26,${0.16 * depth})`;
    ctxCl.lineWidth = width;
    ctxCl.lineCap = 'round';
    ctxCl.filter = 'blur(5px)';
    ctxCl.beginPath();
    ctxCl.moveTo(x0, y0);
    ctxCl.quadraticCurveTo(cx, cy, x1, y1);
    ctxCl.stroke();
    // Soft ridge highlight adjacent to valley
    ctxCl.strokeStyle = `rgba(255,255,255,${0.11 * depth})`;
    ctxCl.lineWidth = width * 0.55;
    ctxCl.beginPath();
    ctxCl.moveTo(x0 + width * 0.45, y0);
    ctxCl.quadraticCurveTo(cx + width * 0.45, cy, x1 + width * 0.45, y1);
    ctxCl.stroke();
    ctxCl.restore();

    ctxClB.save();
    ctxClB.filter = 'blur(5px)';
    ctxClB.lineCap = 'round';
    ctxClB.strokeStyle = `rgba(38,38,38,${0.62 * depth})`;
    ctxClB.lineWidth = width;
    ctxClB.beginPath();
    ctxClB.moveTo(x0, y0);
    ctxClB.quadraticCurveTo(cx, cy, x1, y1);
    ctxClB.stroke();
    ctxClB.strokeStyle = `rgba(222,222,222,${0.56 * depth})`;
    ctxClB.lineWidth = width * 0.65;
    ctxClB.beginPath();
    ctxClB.moveTo(x0 + width * 0.55, y0);
    ctxClB.quadraticCurveTo(cx + width * 0.55, cy, x1 + width * 0.55, y1);
    ctxClB.stroke();
    ctxClB.restore();
  };

  // Vertical hanging drapery folds along coat/jacket body
  for (let k = 0; k < 10; k++) {
    const fx = 28 + k * 49 + (clRng() - 0.5) * 16;
    drawClothFold(fx, 40 + clRng() * 80, fx + (clRng() - 0.5) * 28, 450 + clRng() * 50, 14 + clRng() * 12, 0.72 + clRng() * 0.35);
  }
  // Diagonal elbow/waist/shoulder fabric tension creases
  for (let k = 0; k < 16; k++) {
    const y = 70 + clRng() * 360;
    const x = 30 + clRng() * 340;
    const dx = 75 + clRng() * 110;
    const dy = (clRng() - 0.5) * 48;
    drawClothFold(x, y, x + dx, y + dy, 9 + clRng() * 9, 0.55 + clRng() * 0.4);
  }

  // Tailored center front jacket placket + topstitching + subtle buttons
  const placketGrad = ctxCl.createLinearGradient(246, 0, 266, 0);
  placketGrad.addColorStop(0, 'rgba(0,0,0,0)');
  placketGrad.addColorStop(0.5, 'rgba(14,18,26,0.28)');
  placketGrad.addColorStop(1, 'rgba(0,0,0,0)');
  ctxCl.fillStyle = placketGrad;
  ctxCl.fillRect(246, 48, 20, 444);
  ctxClB.fillStyle = '#484848';
  ctxClB.fillRect(254, 48, 4, 444);
  ctxClB.fillStyle = '#c4c4c4';
  ctxClB.fillRect(258, 48, 3, 444);

  // Subtle tailored double-stitch dashed seam lines along placket & hem
  ctxCl.strokeStyle = 'rgba(240,244,250,0.18)';
  ctxCl.setLineDash([4, 4]);
  ctxCl.lineWidth = 1.4;
  ctxCl.beginPath();
  ctxCl.moveTo(244, 54);
  ctxCl.lineTo(244, 470);
  ctxCl.moveTo(268, 54);
  ctxCl.lineTo(268, 470);
  ctxCl.moveTo(0, 456);
  ctxCl.lineTo(512, 456);
  ctxCl.stroke();
  ctxCl.setLineDash([]);

  // Subtle pocket welts on lower jacket front
  for (const px of [158, 316]) {
    ctxCl.fillStyle = 'rgba(12,16,24,0.22)';
    ctxCl.fillRect(px, 344, 42, 7);
    ctxClB.fillStyle = '#3c3c3c';
    ctxClB.fillRect(px, 344, 42, 6);
    ctxClB.fillStyle = '#bcbcbc';
    ctxClB.fillRect(px, 350, 42, 4);
  }

  // =========================================================================
  // LIFELIKE 512x512 HUMAN FACE TEXTURE + SKIN RELIEF BUMP MAP
  // Aligned for sculpted head UV where u = 0.5 (x = 256) faces +Z!
  // =========================================================================
  // =========================================================================
  // HIGH-DETAIL 1024x1024 LIFELIKE HUMAN FACE ALBEDO + PORE/FEATURE BUMP MAP
  // =========================================================================
  const [cFace, ctxF] = makeCanvas(1024, 1024);
  const [cFaceB, ctxFB] = makeCanvas(1024, 1024);
  const fRng = mulberry32(73319);

  // Warm multi-zone human skin tone gradient (forehead, warm midface, subtle jaw & neck AO)
  const fGrad = ctxF.createLinearGradient(0, 0, 0, 1024);
  fGrad.addColorStop(0.0, '#f5ece4');
  fGrad.addColorStop(0.28, '#faf2eb');
  fGrad.addColorStop(0.56, '#f4e6dc');
  fGrad.addColorStop(0.8, '#e6d4c6');
  fGrad.addColorStop(1.0, '#c2aba0');
  ctxF.fillStyle = fGrad;
  ctxF.fillRect(0, 0, 1024, 1024);

  ctxFB.fillStyle = '#808080';
  ctxFB.fillRect(0, 0, 1024, 1024);

  // Fine high-frequency skin pores, subtle freckles & organic micro-tonal variation
  for (let i = 0; i < 24000; i++) {
    const x = fRng() * 1024;
    const y = fRng() * 1024;
    const warm = fRng() > 0.48;
    ctxF.fillStyle = warm ? 'rgba(208,154,132,0.06)' : 'rgba(255,248,242,0.055)';
    ctxF.fillRect(x, y, 2, 2);
    const bv = warm ? 114 : 142;
    ctxFB.fillStyle = `rgba(${bv},${bv},${bv},0.42)`;
    ctxFB.fillRect(x, y, 2, 2);
  }

  // Scale into 512-unit logical face coordinates at crisp 2x native resolution!
  ctxF.save();
  ctxF.scale(2, 2);
  ctxFB.save();
  ctxFB.scale(2, 2);

  const drawFaceRadial = (
    ctx: CanvasRenderingContext2D,
    cx: number,
    cy: number,
    rx: number,
    ry: number,
    col0: string,
    col1: string
  ) => {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(1, ry / rx);
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, rx);
    g.addColorStop(0, col0);
    g.addColorStop(1, col1);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, rx, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  };

  // Subsurface-like facial color zones: warm rosy cheeks, subtle nose-bridge warmth, cool temple/jaw shading
  drawFaceRadial(ctxF, 206, 290, 40, 29, 'rgba(212,114,104,0.25)', 'rgba(212,114,104,0)');
  drawFaceRadial(ctxF, 306, 290, 40, 29, 'rgba(212,114,104,0.25)', 'rgba(212,114,104,0)');
  drawFaceRadial(ctxF, 256, 276, 19, 25, 'rgba(214,130,114,0.18)', 'rgba(214,130,114,0)');
  // Subtle natural freckles across nose bridge & upper cheekbones
  for (let fr = 0; fr < 42; fr++) {
    const fx = 212 + fRng() * 88;
    const fy = 266 + fRng() * 28;
    ctxF.fillStyle = `rgba(148,96,74,${0.08 + fRng() * 0.1})`;
    ctxF.beginPath();
    ctxF.arc(fx, fy, 0.75 + fRng() * 0.8, 0, Math.PI * 2);
    ctxF.fill();
  }
  // Forehead, cheekbone & chin natural skin highlights
  drawFaceRadial(ctxF, 256, 196, 46, 22, 'rgba(255,252,246,0.26)', 'rgba(255,252,246,0)');
  drawFaceRadial(ctxF, 204, 273, 24, 12, 'rgba(255,250,244,0.22)', 'rgba(255,250,244,0)');
  drawFaceRadial(ctxF, 308, 273, 24, 12, 'rgba(255,250,244,0.22)', 'rgba(255,250,244,0)');
  drawFaceRadial(ctxF, 256, 358, 16, 9, 'rgba(255,250,245,0.2)', 'rgba(255,250,245,0)');

  // Orbital eye socket natural depth, tear trough & temple contour
  drawFaceRadial(ctxF, 222, 248, 29, 20, 'rgba(92,58,48,0.34)', 'rgba(92,58,48,0)');
  drawFaceRadial(ctxF, 290, 248, 29, 20, 'rgba(92,58,48,0.34)', 'rgba(92,58,48,0)');
  drawFaceRadial(ctxF, 168, 250, 26, 48, 'rgba(82,56,48,0.2)', 'rgba(82,56,48,0)');
  drawFaceRadial(ctxF, 344, 250, 26, 48, 'rgba(82,56,48,0.2)', 'rgba(82,56,48,0)');

  // Subtle nasolabial folds, under-eye contour & brow-furrow depth
  ctxF.strokeStyle = 'rgba(108,70,58,0.18)';
  ctxF.lineWidth = 2.8;
  ctxF.lineCap = 'round';
  ctxF.beginPath();
  ctxF.moveTo(234, 292);
  ctxF.quadraticCurveTo(222, 314, 224, 336);
  ctxF.moveTo(278, 292);
  ctxF.quadraticCurveTo(290, 314, 288, 336);
  ctxF.stroke();

  // Natural feathered multi-hair eyebrows (36 individual fine hair strokes per brow!)
  ctxF.lineCap = 'round';
  for (let side = -1; side <= 1; side += 2) {
    const cx = 256 + side * 34;
    for (let h = 0; h < 36; h++) {
      const t = h / 35;
      const bx = cx - side * 21 + side * t * 42;
      const arch = Math.sin(t * Math.PI) * 8.2;
      const by = 223 - arch + (fRng() - 0.5) * 2.0;
      const alpha = 0.28 + Math.sin(t * Math.PI) * 0.44;
      ctxF.strokeStyle = `rgba(34,22,16,${alpha})`;
      ctxF.lineWidth = 1.25;
      ctxF.beginPath();
      ctxF.moveTo(bx, by + 2.6);
      ctxF.lineTo(bx + side * 3.8, by - 3.0);
      ctxF.stroke();

      ctxFB.strokeStyle = 'rgba(196,196,196,0.5)';
      ctxFB.lineWidth = 1.3;
      ctxFB.beginPath();
      ctxFB.moveTo(bx, by + 2.6);
      ctxFB.lineTo(bx + side * 3.8, by - 3.0);
      ctxFB.stroke();
    }
  }

  // Lifelike High-Detail Human Eyes (deep eyelid crease, shadowed sclera, radial iris fibers, limbal ring, twin catchlights, individual lashes!)
  for (const ex of [222, 290]) {
    const isLeft = ex < 256;
    // Upper eyelid crease fold + subtle brow-bone highlight
    drawFaceRadial(ctxF, ex, 236, 15, 5, 'rgba(255,248,242,0.2)', 'rgba(255,248,242,0)');
    ctxF.strokeStyle = 'rgba(76,46,38,0.56)';
    ctxF.lineWidth = 1.85;
    ctxF.beginPath();
    ctxF.moveTo(ex - 16.5, 245.5);
    ctxF.quadraticCurveTo(ex, 230.5, ex + 16.5, 245.5);
    ctxF.stroke();
    ctxFB.strokeStyle = '#3c3c3c';
    ctxFB.lineWidth = 2.4;
    ctxFB.beginPath();
    ctxFB.moveTo(ex - 16.5, 245.5);
    ctxFB.quadraticCurveTo(ex, 230.5, ex + 16.5, 245.5);
    ctxFB.stroke();

    // Almond eye opening with crisp sclera shading + tear duct caruncle
    ctxF.save();
    ctxF.beginPath();
    ctxF.moveTo(ex - 15.5, 249);
    ctxF.quadraticCurveTo(ex, 237.2, ex + 15.5, 249);
    ctxF.quadraticCurveTo(ex, 257.2, ex - 15.5, 249);
    ctxF.closePath();
    ctxF.clip();

    const scleraGrad = ctxF.createLinearGradient(ex, 238, ex, 257);
    scleraGrad.addColorStop(0, '#c8c3bf');
    scleraGrad.addColorStop(0.28, '#faf8f6');
    scleraGrad.addColorStop(0.85, '#f2eeea');
    scleraGrad.addColorStop(1, '#dbd4cf');
    ctxF.fillStyle = scleraGrad;
    ctxF.fillRect(ex - 17, 237, 34, 22);

    // Subtle pink inner tear duct caruncle
    ctxF.fillStyle = 'rgba(202,114,108,0.68)';
    ctxF.beginPath();
    ctxF.arc(isLeft ? ex + 13.4 : ex - 13.4, 249.4, 3.2, 0, Math.PI * 2);
    ctxF.fill();

    // Dark limbal ring + detailed striated iris + jet-black pupil
    ctxF.fillStyle = '#1b1a1c';
    ctxF.beginPath();
    ctxF.arc(ex, 248.4, 7.6, 0, Math.PI * 2);
    ctxF.fill();

    const irisGrad = ctxF.createRadialGradient(ex, 248.4, 1.8, ex, 248.4, 6.9);
    irisGrad.addColorStop(0, '#5a7486');
    irisGrad.addColorStop(0.52, '#4a6476');
    irisGrad.addColorStop(0.85, '#2b3a46');
    irisGrad.addColorStop(1, '#1a2026');
    ctxF.fillStyle = irisGrad;
    ctxF.beginPath();
    ctxF.arc(ex, 248.4, 6.8, 0, Math.PI * 2);
    ctxF.fill();

    // Fine radial iris fibers
    ctxF.strokeStyle = 'rgba(175,205,220,0.34)';
    ctxF.lineWidth = 0.65;
    for (let f = 0; f < 18; f++) {
      const ang = (f / 18) * Math.PI * 2;
      ctxF.beginPath();
      ctxF.moveTo(ex + Math.cos(ang) * 3.1, 248.4 + Math.sin(ang) * 3.1);
      ctxF.lineTo(ex + Math.cos(ang) * 6.3, 248.4 + Math.sin(ang) * 6.3);
      ctxF.stroke();
    }

    ctxF.fillStyle = '#09090b';
    ctxF.beginPath();
    ctxF.arc(ex, 248.4, 3.2, 0, Math.PI * 2);
    ctxF.fill();

    // Upper eyelid cast shadow over top of iris
    const lidShadow = ctxF.createLinearGradient(ex, 238, ex, 247);
    lidShadow.addColorStop(0, 'rgba(14,10,12,0.55)');
    lidShadow.addColorStop(1, 'rgba(14,10,12,0)');
    ctxF.fillStyle = lidShadow;
    ctxF.fillRect(ex - 16, 238, 32, 9);

    // Crisp twin corneal specular catchlights
    ctxF.fillStyle = 'rgba(255,255,255,0.95)';
    ctxF.beginPath();
    ctxF.arc(ex - 2.3, 246.0, 1.65, 0, Math.PI * 2);
    ctxF.fill();
    ctxF.fillStyle = 'rgba(255,255,255,0.52)';
    ctxF.beginPath();
    ctxF.arc(ex + 2.4, 250.6, 0.9, 0, Math.PI * 2);
    ctxF.fill();
    ctxF.restore();

    // Rich upper lash line + individual delicate outer eyelashes + soft lower waterline
    ctxF.strokeStyle = 'rgba(22,14,12,0.88)';
    ctxF.lineWidth = 2.4;
    ctxF.beginPath();
    ctxF.moveTo(ex - 15.5, 249);
    ctxF.quadraticCurveTo(ex, 237.2, ex + 15.5, 249);
    ctxF.stroke();

    // Fine upper lashes fanning upward
    ctxF.strokeStyle = 'rgba(24,16,14,0.62)';
    ctxF.lineWidth = 0.85;
    for (let l = 0; l < 11; l++) {
      const lt = l / 10;
      const lx = ex - 13.5 + lt * 27;
      const ly = 248.5 - Math.sin(lt * Math.PI) * 6.8;
      const fanX = (lt - 0.5) * 4.5;
      ctxF.beginPath();
      ctxF.moveTo(lx, ly);
      ctxF.lineTo(lx + fanX, ly - 3.0);
      ctxF.stroke();
    }

    ctxF.strokeStyle = 'rgba(72,46,40,0.44)';
    ctxF.lineWidth = 1.25;
    ctxF.beginPath();
    ctxF.moveTo(ex - 13.5, 249.8);
    ctxF.quadraticCurveTo(ex, 257.2, ex + 13.5, 249.8);
    ctxF.stroke();
  }

  // Sculpted Nose Bridge Highlight, Soft Side Contour, Tip Highlight & Realistic Nostrils
  drawFaceRadial(ctxF, 256, 272, 6.2, 24, 'rgba(255,252,246,0.38)', 'rgba(255,252,246,0)');
  drawFaceRadial(ctxF, 256, 290, 6.5, 5.2, 'rgba(255,252,248,0.34)', 'rgba(255,252,248,0)');
  drawFaceRadial(ctxF, 242, 278, 8.5, 19, 'rgba(102,68,54,0.22)', 'rgba(102,68,54,0)');
  drawFaceRadial(ctxF, 270, 278, 8.5, 19, 'rgba(102,68,54,0.22)', 'rgba(102,68,54,0)');
  drawFaceRadial(ctxF, 256, 299, 17, 7.5, 'rgba(88,56,44,0.34)', 'rgba(88,56,44,0)');
  for (const nx of [247.5, 264.5]) {
    ctxF.fillStyle = 'rgba(56,30,24,0.58)';
    ctxF.beginPath();
    ctxF.ellipse(nx, 297.2, 4.4, 2.3, nx < 256 ? -0.26 : 0.26, 0, Math.PI * 2);
    ctxF.fill();
  }
  drawFaceRadial(ctxF, 256, 312, 4.5, 8.5, 'rgba(255,250,244,0.26)', 'rgba(255,250,244,0)');

  // Realistic Naturally Shaded Lips (cupid's bow upper lip, fine vertical lip creases, soft lower-lip sheen!)
  const upperLipGrad = ctxF.createLinearGradient(256, 317, 256, 329);
  upperLipGrad.addColorStop(0, 'rgba(156,80,76,0.66)');
  upperLipGrad.addColorStop(1, 'rgba(122,60,58,0.78)');
  ctxF.fillStyle = upperLipGrad;
  ctxF.beginPath();
  ctxF.moveTo(233, 326);
  ctxF.quadraticCurveTo(246, 317.5, 256, 321.8);
  ctxF.quadraticCurveTo(266, 317.5, 279, 326);
  ctxF.quadraticCurveTo(256, 330.2, 233, 326);
  ctxF.closePath();
  ctxF.fill();

  const lowerLipGrad = ctxF.createLinearGradient(256, 326, 256, 341);
  lowerLipGrad.addColorStop(0, 'rgba(168,90,84,0.62)');
  lowerLipGrad.addColorStop(0.55, 'rgba(186,108,100,0.56)');
  lowerLipGrad.addColorStop(1, 'rgba(136,72,68,0.36)');
  ctxF.fillStyle = lowerLipGrad;
  ctxF.beginPath();
  ctxF.moveTo(235, 326.5);
  ctxF.quadraticCurveTo(256, 341.8, 277, 326.5);
  ctxF.quadraticCurveTo(256, 329.2, 235, 326.5);
  ctxF.closePath();
  ctxF.fill();

  // Subtle vertical lip texture lines + glossy lower-lip highlight + mouth corner dimples (commissures)
  ctxF.strokeStyle = 'rgba(110,50,48,0.24)';
  ctxF.lineWidth = 0.7;
  for (let lp = -6; lp <= 6; lp++) {
    const lx = 256 + lp * 3.1;
    ctxF.beginPath();
    ctxF.moveTo(lx, 327.0);
    ctxF.quadraticCurveTo(lx + lp * 0.25, 333, lx, 337.6);
    ctxF.stroke();
    ctxFB.strokeStyle = 'rgba(92,92,92,0.45)';
    ctxFB.lineWidth = 0.85;
    ctxFB.beginPath();
    ctxFB.moveTo(lx, 327.0);
    ctxFB.quadraticCurveTo(lx + lp * 0.25, 333, lx, 337.6);
    ctxFB.stroke();
  }
  drawFaceRadial(ctxF, 256, 332.5, 11.5, 3.6, 'rgba(255,244,240,0.38)', 'rgba(255,244,240,0)');
  ctxF.strokeStyle = 'rgba(62,28,26,0.72)';
  ctxF.lineWidth = 1.65;
  ctxF.beginPath();
  ctxF.moveTo(231.5, 326.0);
  ctxF.quadraticCurveTo(256, 329.0, 280.5, 326.0);
  ctxF.stroke();
  ctxFB.strokeStyle = '#2c2c2c';
  ctxFB.lineWidth = 2.6;
  ctxFB.beginPath();
  ctxFB.moveTo(231.5, 326.0);
  ctxFB.quadraticCurveTo(256, 329.0, 280.5, 326.0);
  ctxFB.stroke();
  // Mouth corner commissure shadows + labiomental chin crease
  drawFaceRadial(ctxF, 231, 326.5, 5.2, 4.2, 'rgba(72,40,34,0.42)', 'rgba(72,40,34,0)');
  drawFaceRadial(ctxF, 281, 326.5, 5.2, 4.2, 'rgba(72,40,34,0.42)', 'rgba(72,40,34,0)');
  drawFaceRadial(ctxF, 256, 346.8, 17, 5.6, 'rgba(84,54,46,0.34)', 'rgba(84,54,46,0)');
  // Twin philtrum ridges framing the upper-lip groove
  for (const px of [251.5, 260.5]) {
    drawFaceRadial(ctxF, px, 311, 2.2, 8.2, 'rgba(255,248,242,0.22)', 'rgba(255,248,242,0)');
    ctxFB.strokeStyle = 'rgba(182,182,182,0.42)';
    ctxFB.lineWidth = 1.6;
    ctxFB.beginPath();
    ctxFB.moveTo(px, 303);
    ctxFB.lineTo(px + (px < 256 ? -1.4 : 1.4), 319);
    ctxFB.stroke();
  }

  // =========================================================================
  // PHOTOREALISTIC HUMAN FACIAL FOLDS, WRINKLES & SUBSURFACE PORTRAIT ZONES
  // Nasolabial smile folds, under-eye tear troughs, crow's feet, forehead creases & skin zones!
  // =========================================================================
  // Classic 3-zone human skin realism (warm golden forehead, rosy cheek/nose/lid blood flow, cool jaw/under-eye)
  drawFaceRadial(ctxF, 256, 188, 56, 26, 'rgba(255,232,198,0.16)', 'rgba(255,232,198,0)');
  drawFaceRadial(ctxF, 206, 284, 34, 24, 'rgba(214,104,96,0.16)', 'rgba(214,104,96,0)');
  drawFaceRadial(ctxF, 306, 284, 34, 24, 'rgba(214,104,96,0.16)', 'rgba(214,104,96,0)');
  drawFaceRadial(ctxF, 256, 290, 14, 10, 'rgba(210,112,104,0.14)', 'rgba(210,112,104,0)');
  drawFaceRadial(ctxF, 256, 368, 48, 22, 'rgba(92,108,128,0.12)', 'rgba(92,108,128,0)');

  // Nasolabial folds (natural curves from nostril wings sweeping down past mouth corners!)
  for (const side of [-1, 1]) {
    const nx0 = 256 + side * 16.5;
    const nx1 = 256 + side * 32.5;
    const nx2 = 256 + side * 31.0;
    ctxF.strokeStyle = 'rgba(96,60,48,0.28)';
    ctxF.lineWidth = 2.4;
    ctxF.beginPath();
    ctxF.moveTo(nx0, 294);
    ctxF.quadraticCurveTo(nx1, 308, nx2, 333);
    ctxF.stroke();

    // Subtle soft highlight just outside the nasolabial fold (cheek fullness!)
    ctxF.strokeStyle = 'rgba(255,248,240,0.14)';
    ctxF.lineWidth = 2.8;
    ctxF.beginPath();
    ctxF.moveTo(nx0 + side * 3.2, 292);
    ctxF.quadraticCurveTo(nx1 + side * 3.8, 307, nx2 + side * 3.2, 331);
    ctxF.stroke();

    // Matching bump groove so raking street/cabin light catches the fold!
    ctxFB.strokeStyle = 'rgba(72,72,72,0.58)';
    ctxFB.lineWidth = 3.0;
    ctxFB.beginPath();
    ctxFB.moveTo(nx0, 294);
    ctxFB.quadraticCurveTo(nx1, 308, nx2, 333);
    ctxFB.stroke();

    // Under-eye tear trough + soft orbital lower-lid crease
    const ex = 256 + side * 34;
    ctxF.strokeStyle = 'rgba(98,74,78,0.24)';
    ctxF.lineWidth = 1.9;
    ctxF.beginPath();
    ctxF.moveTo(ex - side * 14, 257);
    ctxF.quadraticCurveTo(ex - side * 2, 265.5, ex + side * 16, 260.5);
    ctxF.stroke();
    ctxFB.strokeStyle = 'rgba(84,84,84,0.48)';
    ctxFB.lineWidth = 2.2;
    ctxFB.beginPath();
    ctxFB.moveTo(ex - side * 14, 257);
    ctxFB.quadraticCurveTo(ex - side * 2, 265.5, ex + side * 16, 260.5);
    ctxFB.stroke();

    // Delicate fine crow's feet radiating from outer eye corners
    ctxF.strokeStyle = 'rgba(92,58,48,0.22)';
    ctxF.lineWidth = 0.85;
    ctxFB.strokeStyle = 'rgba(88,88,88,0.42)';
    ctxFB.lineWidth = 1.0;
    for (let cf = -1; cf <= 1; cf++) {
      const cx0 = ex + side * 15.5;
      const cy0 = 249.5 + cf * 2.2;
      const cx1 = cx0 + side * (8.5 - Math.abs(cf) * 1.5);
      const cy1 = cy0 + cf * 5.2;
      ctxF.beginPath();
      ctxF.moveTo(cx0, cy0);
      ctxF.quadraticCurveTo((cx0 + cx1) * 0.5, cy0 + cf * 1.6, cx1, cy1);
      ctxF.stroke();
      ctxFB.beginPath();
      ctxFB.moveTo(cx0, cy0);
      ctxFB.quadraticCurveTo((cx0 + cx1) * 0.5, cy0 + cf * 1.6, cx1, cy1);
      ctxFB.stroke();
    }
  }

  // Subtle horizontal forehead expression micro-lines + glabella bridge lines
  for (let fl = 0; fl < 3; fl++) {
    const fy = 186 + fl * 9.5;
    ctxF.strokeStyle = `rgba(98,66,54,${0.14 - fl * 0.02})`;
    ctxF.lineWidth = 1.0;
    ctxF.beginPath();
    ctxF.moveTo(212, fy + 2.5);
    ctxF.quadraticCurveTo(256, fy - 3.5, 300, fy + 2.5);
    ctxF.stroke();

    ctxFB.strokeStyle = 'rgba(92,92,92,0.34)';
    ctxFB.lineWidth = 1.3;
    ctxFB.beginPath();
    ctxFB.moveTo(212, fy + 2.5);
    ctxFB.quadraticCurveTo(256, fy - 3.5, 300, fy + 2.5);
    ctxFB.stroke();
  }
  for (const gx of [251.5, 260.5]) {
    ctxF.strokeStyle = 'rgba(92,58,48,0.18)';
    ctxF.lineWidth = 1.1;
    ctxF.beginPath();
    ctxF.moveTo(gx, 224);
    ctxF.lineTo(gx, 236);
    ctxF.stroke();
    ctxFB.strokeStyle = 'rgba(84,84,84,0.38)';
    ctxFB.lineWidth = 1.4;
    ctxFB.beginPath();
    ctxFB.moveTo(gx, 224);
    ctxFB.lineTo(gx, 236);
    ctxFB.stroke();
  }

  ctxF.restore();
  ctxFB.restore();

  // =========================================================================
  // SILKY ANISOTROPIC MULTI-STRAND HAIR TEXTURE + BUMP MAP (512x512)
  // Thousands of fine layered vertical hair fibers with root depth & natural sheen band!
  // =========================================================================
  const [cHair, ctxH] = makeCanvas(512, 512);
  const [cHairB, ctxHB] = makeCanvas(512, 512);
  const hRng = mulberry32(91357);

  // Base vertical hair gradient (slightly deeper roots at top -> rich mid-shaft -> luminous silk tips)
  const hBase = ctxH.createLinearGradient(0, 0, 0, 512);
  hBase.addColorStop(0.0, '#8d8d92');
  hBase.addColorStop(0.28, '#babac0');
  hBase.addColorStop(0.46, '#dcdce2'); // natural anisotropic hair highlight band
  hBase.addColorStop(0.68, '#b6b6bc');
  hBase.addColorStop(1.0, '#9a9aa0');
  ctxH.fillStyle = hBase;
  ctxH.fillRect(0, 0, 512, 512);

  ctxHB.fillStyle = '#808080';
  ctxHB.fillRect(0, 0, 512, 512);

  // Draw 2,600 fine silky vertical hair strands with subtle organic wave & multi-tone depth
  for (let s = 0; s < 2600; s++) {
    const x0 = hRng() * 512;
    const waveA = (hRng() - 0.5) * 7.0;
    const waveB = (hRng() - 0.5) * 7.0;
    const bright = 115 + Math.floor(hRng() * 135);
    const alpha = 0.16 + hRng() * 0.28;
    ctxH.strokeStyle = `rgba(${bright},${bright},${bright},${alpha})`;
    ctxH.lineWidth = 0.7 + hRng() * 1.4;
    ctxH.beginPath();
    ctxH.moveTo(x0, 0);
    ctxH.bezierCurveTo(x0 + waveA, 170, x0 + waveB, 340, x0 + (waveA + waveB) * 0.25, 512);
    ctxH.stroke();

    const bumpVal = 70 + Math.floor(hRng() * 145);
    ctxHB.strokeStyle = `rgba(${bumpVal},${bumpVal},${bumpVal},0.45)`;
    ctxHB.lineWidth = 0.9 + hRng() * 1.3;
    ctxHB.beginPath();
    ctxHB.moveTo(x0, 0);
    ctxHB.bezierCurveTo(x0 + waveA, 170, x0 + waveB, 340, x0 + (waveA + waveB) * 0.25, 512);
    ctxHB.stroke();
  }
  // Subtle silky horizontal sheen glints across individual fiber clusters
  for (let g = 0; g < 140; g++) {
    const gx = hRng() * 512;
    const gy = 170 + (hRng() - 0.5) * 110;
    ctxH.strokeStyle = `rgba(255,255,255,${0.08 + hRng() * 0.14})`;
    ctxH.lineWidth = 1.1;
    ctxH.beginPath();
    ctxH.moveTo(gx, gy - 16);
    ctxH.lineTo(gx + (hRng() - 0.5) * 3, gy + 16);
    ctxH.stroke();
  }

  // =========================================================================
  // NEWSPAPER BROADSHEET TEXTURE (256x256) & GLOWING SMARTPHONE SCREEN (128x256)
  // =========================================================================
  const [cNews, ctxN] = makeCanvas(256, 256);
  ctxN.fillStyle = '#e5dfd2';
  ctxN.fillRect(0, 0, 256, 256);
  // Subtle newsprint paper grain & center fold shadow
  const foldG = ctxN.createLinearGradient(118, 0, 138, 0);
  foldG.addColorStop(0, 'rgba(0,0,0,0)');
  foldG.addColorStop(0.5, 'rgba(40,35,28,0.28)');
  foldG.addColorStop(1, 'rgba(0,0,0,0)');
  ctxN.fillStyle = foldG;
  ctxN.fillRect(118, 0, 20, 256);
  // Masthead banner on left & right pages
  ctxN.fillStyle = '#1d1d20';
  ctxN.fillRect(10, 12, 108, 16);
  ctxN.fillRect(138, 12, 108, 12);
  ctxN.fillStyle = '#e5dfd2';
  ctxN.font = 'bold 11px serif';
  ctxN.fillText('КРОНСК ВЕСТНИК', 15, 24);
  ctxN.fillStyle = '#242428';
  ctxN.fillRect(10, 32, 108, 2);
  ctxN.fillRect(138, 28, 108, 2);
  // Monochrome editorial photo boxes + dense crisp multi-column text lines
  ctxN.fillStyle = '#525760';
  ctxN.fillRect(14, 42, 62, 54);
  ctxN.fillStyle = '#8b929c';
  ctxN.fillRect(18, 48, 54, 24);
  ctxN.fillStyle = '#484d55';
  ctxN.fillRect(144, 122, 96, 56);
  ctxN.fillStyle = '#2d2d30';
  for (let col = 0; col < 4; col++) {
    const cx = col < 2 ? 14 + col * 54 : 142 + (col - 2) * 54;
    for (let y = 40; y < 242; y += 6) {
      if (col === 0 && y < 102) continue;
      if (col >= 2 && y > 118 && y < 184) continue;
      ctxN.fillRect(cx, y, 44 - ((y * 7 + col * 13) % 10), 2.5);
    }
  }

  const [cPhone, ctxPh] = makeCanvas(128, 256);
  const phGrad = ctxPh.createLinearGradient(0, 0, 0, 256);
  phGrad.addColorStop(0, '#102138');
  phGrad.addColorStop(0.5, '#193558');
  phGrad.addColorStop(1, '#0e1d30');
  ctxPh.fillStyle = phGrad;
  ctxPh.fillRect(0, 0, 128, 256);
  // Top status bar & glowing chat / social feed cards
  ctxPh.fillStyle = '#7dd3fc';
  ctxPh.fillRect(12, 14, 42, 6);
  ctxPh.fillStyle = '#e2f2ff';
  ctxPh.fillRect(92, 14, 22, 6);
  // Photo card
  ctxPh.fillStyle = '#2a5c8a';
  ctxPh.fillRect(12, 36, 104, 68);
  ctxPh.fillStyle = '#f59e0b';
  ctxPh.fillRect(22, 48, 46, 28);
  ctxPh.fillStyle = '#38bdf8';
  ctxPh.fillRect(72, 56, 34, 34);
  // Glowing message bubbles
  ctxPh.fillStyle = '#38bdf8';
  ctxPh.fillRect(36, 120, 80, 24);
  ctxPh.fillStyle = '#d4e8f8';
  ctxPh.fillRect(12, 154, 76, 26);
  ctxPh.fillStyle = '#38bdf8';
  ctxPh.fillRect(42, 190, 74, 22);
  ctxPh.fillStyle = '#94a3b8';
  ctxPh.fillRect(14, 226, 100, 14);

  // Silky, soft-feathered elongated raindrop streak sprite (thicker, smoother, zero jagged 1px lines or hard beads!)
  const [cStreak, ctxSt] = makeCanvas(64, 256);
  const vGrad = ctxSt.createLinearGradient(0, 0, 0, 256);
  vGrad.addColorStop(0.0, 'rgba(185, 208, 228, 0.0)');
  vGrad.addColorStop(0.22, 'rgba(195, 218, 238, 0.35)');
  vGrad.addColorStop(0.68, 'rgba(218, 234, 248, 0.85)');
  vGrad.addColorStop(0.88, 'rgba(232, 242, 252, 0.96)');
  vGrad.addColorStop(1.0, 'rgba(215, 232, 248, 0.0)');
  ctxSt.fillStyle = vGrad;
  ctxSt.fillRect(0, 0, 64, 256);

  // Horizontal Gaussian-like feather mask so edges are silky smooth
  ctxSt.globalCompositeOperation = 'destination-in';
  const hGrad = ctxSt.createLinearGradient(0, 0, 64, 0);
  hGrad.addColorStop(0.0, 'rgba(255,255,255,0)');
  hGrad.addColorStop(0.28, 'rgba(255,255,255,0.45)');
  hGrad.addColorStop(0.5, 'rgba(255,255,255,1.0)');
  hGrad.addColorStop(0.72, 'rgba(255,255,255,0.45)');
  hGrad.addColorStop(1.0, 'rgba(255,255,255,0)');
  ctxSt.fillStyle = hGrad;
  ctxSt.fillRect(0, 0, 64, 256);
  ctxSt.globalCompositeOperation = 'source-over';

  const shadowMap = new THREE.CanvasTexture(cShad);
  shadowMap.anisotropy = anisotropy;
  const raindropMap = new THREE.CanvasTexture(cDrop);
  raindropMap.colorSpace = THREE.SRGBColorSpace;
  const softRainStreakMap = new THREE.CanvasTexture(cStreak);
  softRainStreakMap.colorSpace = THREE.SRGBColorSpace;
  const rippleMap = new THREE.CanvasTexture(cRip);
  rippleMap.colorSpace = THREE.SRGBColorSpace;
  const puddleMap = new THREE.CanvasTexture(cPud);
  puddleMap.colorSpace = THREE.SRGBColorSpace;
  const pedClothingMap = new THREE.CanvasTexture(cCloth);
  pedClothingMap.colorSpace = THREE.SRGBColorSpace;
  pedClothingMap.wrapS = pedClothingMap.wrapT = THREE.RepeatWrapping;
  pedClothingMap.anisotropy = anisotropy;
  const pedClothingBump = new THREE.CanvasTexture(cClothB);
  pedClothingBump.wrapS = pedClothingBump.wrapT = THREE.RepeatWrapping;
  pedClothingBump.anisotropy = anisotropy;
  const pedFaceMap = new THREE.CanvasTexture(cFace);
  pedFaceMap.colorSpace = THREE.SRGBColorSpace;
  pedFaceMap.anisotropy = anisotropy;
  const pedFaceBump = new THREE.CanvasTexture(cFaceB);
  pedFaceBump.anisotropy = anisotropy;
  const pedHairMap = new THREE.CanvasTexture(cHair);
  pedHairMap.colorSpace = THREE.SRGBColorSpace;
  pedHairMap.wrapS = pedHairMap.wrapT = THREE.RepeatWrapping;
  pedHairMap.anisotropy = anisotropy;
  const pedHairBump = new THREE.CanvasTexture(cHairB);
  pedHairBump.wrapS = pedHairBump.wrapT = THREE.RepeatWrapping;
  pedHairBump.anisotropy = anisotropy;
  const newspaperMap = new THREE.CanvasTexture(cNews);
  newspaperMap.colorSpace = THREE.SRGBColorSpace;
  newspaperMap.anisotropy = anisotropy;
  const phoneScreenMap = new THREE.CanvasTexture(cPhone);
  phoneScreenMap.colorSpace = THREE.SRGBColorSpace;

  return {
    shadowMap,
    raindropMap,
    softRainStreakMap,
    rippleMap,
    puddleMap,
    pedClothingMap,
    pedClothingBump,
    pedFaceMap,
    pedFaceBump,
    pedHairMap,
    pedHairBump,
    newspaperMap,
    phoneScreenMap,
  };
}

// =========================================================================
// PHOTOREALISTIC METRO TRAIN INTERIOR PBR TEXTURES
// Anti-slip speckled rubber flooring with wet rain-boot scuffs, brushed anodized
// composite wall panels with riveted joints & subtle grime, and woven moquette seats!
// =========================================================================
function buildMetroInteriorTextures(anisotropy: number) {
  const rng = mulberry32(88421);

  // 1. Speckled Dark Anti-Slip Transit Floor + Wet Scuffed Roughness Map
  const [cFl, ctxFl] = makeCanvas(512, 512);
  const [cFlR, ctxFlR] = makeCanvas(512, 512);
  ctxFl.fillStyle = '#242930';
  ctxFl.fillRect(0, 0, 512, 512);
  ctxFlR.fillStyle = '#a8a8a8';
  ctxFlR.fillRect(0, 0, 512, 512);

  // Subtle floor panel seams & brushed aluminum threshold edge strips
  ctxFl.fillStyle = '#181c22';
  for (let y = 0; y < 512; y += 128) {
    ctxFl.fillRect(0, y, 512, 3);
  }
  ctxFl.fillStyle = '#4a5460';
  ctxFl.fillRect(0, 0, 26, 512);
  ctxFl.fillRect(486, 0, 26, 512);
  // Subtle worn yellow safety line along side doorways
  ctxFl.fillStyle = 'rgba(202, 162, 48, 0.55)';
  ctxFl.fillRect(28, 0, 10, 512);
  ctxFl.fillRect(474, 0, 10, 512);

  // Dense terrazzo/rubber anti-slip mineral flecks
  for (let i = 0; i < 6200; i++) {
    const x = rng() * 512;
    const y = rng() * 512;
    const sz = 1 + rng() * 2.2;
    const v = rng();
    ctxFl.fillStyle =
      v > 0.72
        ? 'rgba(145,158,172,0.42)'
        : v > 0.35
        ? 'rgba(18,22,26,0.45)'
        : 'rgba(84,96,110,0.35)';
    ctxFl.fillRect(x, y, sz, sz);
  }

  // Subtle wet rain-tracked glossy scuff marks along center walkway
  for (let i = 0; i < 42; i++) {
    const sx = 80 + rng() * 352;
    const sy = rng() * 512;
    const rx = 18 + rng() * 44;
    const ry = 28 + rng() * 72;
    const gWet = ctxFlR.createRadialGradient(sx, sy, 4, sx, sy, ry);
    gWet.addColorStop(0, 'rgba(32,32,32,0.75)'); // wet glossy spot
    gWet.addColorStop(1, 'rgba(168,168,168,0)');
    ctxFlR.fillStyle = gWet;
    ctxFlR.beginPath();
    ctxFlR.ellipse(sx, sy, rx, ry, rng() * Math.PI, 0, Math.PI * 2);
    ctxFlR.fill();

    ctxFl.fillStyle = 'rgba(12,16,22,0.12)';
    ctxFl.beginPath();
    ctxFl.ellipse(sx, sy, rx * 0.8, ry * 0.8, 0, 0, Math.PI * 2);
    ctxFl.fill();
  }

  // 2. Brushed Composite Metro Wall Panels + Riveted Seams + Bump
  const [cWl, ctxWl] = makeCanvas(512, 512);
  const [cWlB, ctxWlB] = makeCanvas(512, 512);
  const wGrad = ctxWl.createLinearGradient(0, 0, 0, 512);
  wGrad.addColorStop(0, '#cfd6de'); // crisp upper transit panel
  wGrad.addColorStop(0.55, '#b6c0ca');
  wGrad.addColorStop(0.85, '#7e8a96'); // lower scuff-resistant wainscoting
  wGrad.addColorStop(1, '#58626e');
  ctxWl.fillStyle = wGrad;
  ctxWl.fillRect(0, 0, 512, 512);

  ctxWlB.fillStyle = '#808080';
  ctxWlB.fillRect(0, 0, 512, 512);

  // Fine horizontal brushed-metal / composite grain
  for (let y = 0; y < 512; y += 2) {
    const a = 0.02 + rng() * 0.035;
    ctxWl.fillStyle = rng() > 0.5 ? `rgba(255,255,255,${a})` : `rgba(18,24,32,${a})`;
    ctxWl.fillRect(0, y, 512, 1);
  }
  // Vertical panel expansion joints, aluminum molding trim & tiny rivets
  for (let x = 0; x < 512; x += 128) {
    ctxWl.fillStyle = '#3c4550';
    ctxWl.fillRect(x, 0, 4, 512);
    ctxWl.fillStyle = 'rgba(255,255,255,0.22)';
    ctxWl.fillRect(x + 4, 0, 2, 512);
    ctxWlB.fillStyle = '#282828';
    ctxWlB.fillRect(x, 0, 4, 512);

    for (let ry = 24; ry < 512; ry += 64) {
      ctxWl.fillStyle = '#525d6a';
      ctxWl.beginPath();
      ctxWl.arc(x + 12, ry, 2.5, 0, Math.PI * 2);
      ctxWl.fill();
      ctxWlB.fillStyle = '#d0d0d0';
      ctxWlB.beginPath();
      ctxWlB.arc(x + 12, ry, 2.5, 0, Math.PI * 2);
      ctxWlB.fill();
    }
  }
  // Horizontal stainless belt molding & subtle wear patina near lower kickplate
  ctxWl.fillStyle = '#475260';
  ctxWl.fillRect(0, 340, 512, 12);
  ctxWl.fillStyle = 'rgba(225,235,245,0.35)';
  ctxWl.fillRect(0, 342, 512, 3);
  ctxWlB.fillStyle = '#d8d8d8';
  ctxWlB.fillRect(0, 340, 512, 12);

  // 3. Plush Woven Velvet-Moquette Transit Upholstery Fabric (512x512 Albedo + Tufted Cushion Bump!)
  const [cSt, ctxSt] = makeCanvas(512, 512);
  const [cStB, ctxStB] = makeCanvas(512, 512);
  ctxSt.fillStyle = '#203652';
  ctxSt.fillRect(0, 0, 512, 512);
  ctxStB.fillStyle = '#888888';
  ctxStB.fillRect(0, 0, 512, 512);

  // Soft plush wool-moquette geometric chevron/diamond weave pattern
  for (let y = 0; y < 512; y += 16) {
    for (let x = 0; x < 512; x += 16) {
      const alt = ((x + y) / 16) % 2 === 0;
      ctxSt.fillStyle = alt ? 'rgba(66, 134, 186, 0.24)' : 'rgba(14, 26, 44, 0.30)';
      ctxSt.beginPath();
      ctxSt.moveTo(x + 8, y + 1);
      ctxSt.lineTo(x + 15, y + 8);
      ctxSt.lineTo(x + 8, y + 15);
      ctxSt.lineTo(x + 1, y + 8);
      ctxSt.closePath();
      ctxSt.fill();

      if ((x * 3 + y * 5) % 48 === 0) {
        ctxSt.fillStyle = 'rgba(228, 162, 68, 0.38)';
        ctxSt.fillRect(x + 6, y + 6, 4, 4);
      } else if ((x + y * 2) % 64 === 0) {
        ctxSt.fillStyle = 'rgba(84, 198, 224, 0.30)';
        ctxSt.fillRect(x + 4, y + 7, 8, 2.5);
      }
    }
  }
  // Fine plush textile nap & fabric threads on both albedo & bump!
  for (let y = 0; y < 512; y += 2) {
    ctxStB.fillStyle = y % 4 === 0 ? 'rgba(165,165,165,0.28)' : 'rgba(98,98,98,0.28)';
    ctxStB.fillRect(0, y, 512, 1);
  }
  for (let i = 0; i < 8500; i++) {
    const x = rng() * 512;
    const y = rng() * 512;
    const hi = rng() > 0.5;
    ctxSt.fillStyle = hi ? 'rgba(255,255,255,0.055)' : 'rgba(8,14,22,0.08)';
    ctxSt.fillRect(x, y, 2, 2);
    ctxStB.fillStyle = hi ? 'rgba(182,182,182,0.34)' : 'rgba(76,76,76,0.34)';
    ctxStB.fillRect(x, y, 2, 2);
  }
  // Plush upholstered cushion pillow puffs + deep stitched tuft channels & piped borders!
  for (let col = 0; col < 2; col++) {
    const cx = 128 + col * 256;
    const puff = ctxSt.createRadialGradient(cx, 256, 22, cx, 256, 170);
    puff.addColorStop(0, 'rgba(255,255,255,0.12)');
    puff.addColorStop(0.72, 'rgba(255,255,255,0.02)');
    puff.addColorStop(1, 'rgba(8,14,24,0.36)');
    ctxSt.fillStyle = puff;
    ctxSt.fillRect(col * 256, 0, 256, 512);

    const puffB = ctxStB.createRadialGradient(cx, 256, 18, cx, 256, 165);
    puffB.addColorStop(0, 'rgba(235,235,235,0.58)');
    puffB.addColorStop(0.72, 'rgba(145,145,145,0.2)');
    puffB.addColorStop(1, 'rgba(32,32,32,0.68)');
    ctxStB.fillStyle = puffB;
    ctxStB.fillRect(col * 256, 0, 256, 512);

    // Subtle recessed fabric tuft button dimples
    for (const ty of [148, 364]) {
      const dimp = ctxSt.createRadialGradient(cx, ty, 2, cx, ty, 18);
      dimp.addColorStop(0, 'rgba(6,10,18,0.55)');
      dimp.addColorStop(1, 'rgba(6,10,18,0)');
      ctxSt.fillStyle = dimp;
      ctxSt.beginPath();
      ctxSt.arc(cx, ty, 18, 0, Math.PI * 2);
      ctxSt.fill();

      const dimpB = ctxStB.createRadialGradient(cx, ty, 2, cx, ty, 18);
      dimpB.addColorStop(0, 'rgba(20,20,20,0.9)');
      dimpB.addColorStop(1, 'rgba(128,128,128,0)');
      ctxStB.fillStyle = dimpB;
      ctxStB.beginPath();
      ctxStB.arc(cx, ty, 18, 0, Math.PI * 2);
      ctxStB.fill();
    }
  }
  ctxSt.strokeStyle = 'rgba(8, 14, 24, 0.72)';
  ctxSt.lineWidth = 6;
  ctxSt.strokeRect(4, 4, 504, 504);
  ctxSt.beginPath();
  ctxSt.moveTo(256, 0);
  ctxSt.lineTo(256, 512);
  ctxSt.stroke();

  ctxStB.strokeStyle = '#202020';
  ctxStB.lineWidth = 8;
  ctxStB.strokeRect(4, 4, 504, 504);
  ctxStB.beginPath();
  ctxStB.moveTo(256, 0);
  ctxStB.lineTo(256, 512);
  ctxStB.stroke();

  const floorMap = new THREE.CanvasTexture(cFl);
  floorMap.colorSpace = THREE.SRGBColorSpace;
  floorMap.wrapS = floorMap.wrapT = THREE.RepeatWrapping;
  floorMap.repeat.set(1, 5);
  floorMap.anisotropy = anisotropy;

  const floorRoughness = new THREE.CanvasTexture(cFlR);
  floorRoughness.wrapS = floorRoughness.wrapT = THREE.RepeatWrapping;
  floorRoughness.repeat.set(1, 5);

  const wallMap = new THREE.CanvasTexture(cWl);
  wallMap.colorSpace = THREE.SRGBColorSpace;
  wallMap.wrapS = wallMap.wrapT = THREE.RepeatWrapping;
  wallMap.repeat.set(4, 1);
  wallMap.anisotropy = anisotropy;

  const wallBump = new THREE.CanvasTexture(cWlB);
  wallBump.wrapS = wallBump.wrapT = THREE.RepeatWrapping;
  wallBump.repeat.set(4, 1);

  const seatMap = new THREE.CanvasTexture(cSt);
  seatMap.colorSpace = THREE.SRGBColorSpace;
  seatMap.wrapS = seatMap.wrapT = THREE.RepeatWrapping;
  seatMap.repeat.set(1, 1);
  seatMap.anisotropy = anisotropy;

  const seatBump = new THREE.CanvasTexture(cStB);
  seatBump.wrapS = seatBump.wrapT = THREE.RepeatWrapping;
  seatBump.repeat.set(1, 1);
  seatBump.anisotropy = anisotropy;

  return { floorMap, floorRoughness, wallMap, wallBump, seatMap, seatBump };
}

export function createTextureLibrary(renderer: THREE.WebGLRenderer): TextureLibrary {
  const anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const asphalt = buildAsphaltTextures(anisotropy);
  const grass = buildWetGrassGroundTextures(anisotropy);
  const concrete = buildWeatheredConcrete(anisotropy);
  const cathedral = buildCathedralTextures(anisotropy);
  const containers = buildContainerTextures(anisotropy);
  const car = buildCarTextures(anisotropy);
  const util = buildUtilitySprites(anisotropy);
  const metroInt = buildMetroInteriorTextures(anisotropy);

  const emissiveMaterials: THREE.MeshStandardMaterial[] = [];
  const styles = Object.keys(FACADE_PALETTES) as BuildingStyle[];

  const buildingMaterials = {} as Record<BuildingStyle, BuildingMaterialSet>;
  styles.forEach((s, idx) => {
    buildingMaterials[s] = buildFacadeMaterial(s, idx + 1, anisotropy, emissiveMaterials);
  });

  const allTextures: THREE.Texture[] = [
    asphalt.doubleMap,
    asphalt.dottedMap,
    asphalt.roughness,
    asphalt.bump,
    grass.map,
    grass.bump,
    concrete.map,
    concrete.bump,
    cathedral.wallMap,
    cathedral.domeGoldMap,
    cathedral.domeBlueMap,
    ...containers,
    car.paintMap,
    car.paintRoughness,
    car.bodyBump,
    car.trafficPaintMap,
    car.trafficPaintRoughness,
    car.trafficBump,
    car.truckCargoMap,
    car.tireMap,
    car.plateMap,
    car.tailLightMap,
    car.carbonWeaveMap,
    util.shadowMap,
    util.raindropMap,
    util.softRainStreakMap,
    util.rippleMap,
    util.puddleMap,
    util.pedClothingMap,
    util.pedClothingBump,
    util.pedFaceMap,
    util.pedFaceBump,
    util.pedHairMap,
    util.pedHairBump,
    util.newspaperMap,
    util.phoneScreenMap,
    metroInt.floorMap,
    metroInt.floorRoughness,
    metroInt.wallMap,
    metroInt.wallBump,
    metroInt.seatMap,
    metroInt.seatBump,
  ];

  return {
    asphaltMap: asphalt.doubleMap,
    asphaltDottedMap: asphalt.dottedMap,
    asphaltRoughness: asphalt.roughness,
    asphaltBump: asphalt.bump,
    grassGroundMap: grass.map,
    grassGroundBump: grass.bump,
    sidewalkMap: concrete.map,
    cathedralWallMap: cathedral.wallMap,
    cathedralDomeGoldMap: cathedral.domeGoldMap,
    cathedralDomeBlueMap: cathedral.domeBlueMap,
    concreteWeatheredMap: concrete.map,
    concreteBump: concrete.bump,
    containerMaps: containers,
    carPaintMap: car.paintMap,
    carPaintRoughness: car.paintRoughness,
    carBodyBump: car.bodyBump,
    trafficPaintMap: car.trafficPaintMap,
    trafficPaintRoughness: car.trafficPaintRoughness,
    trafficPaintBump: car.trafficBump,
    truckCargoMap: car.truckCargoMap,
    tireTreadMap: car.tireMap,
    licensePlateMap: car.plateMap,
    tailLightMap: car.tailLightMap,
    carbonWeaveMap: car.carbonWeaveMap,
    contactShadowMap: util.shadowMap,
    raindropMap: util.raindropMap,
    softRainStreakMap: util.softRainStreakMap,
    rippleMap: util.rippleMap,
    puddleMap: util.puddleMap,
    pedClothingMap: util.pedClothingMap,
    pedClothingBump: util.pedClothingBump,
    pedFaceMap: util.pedFaceMap,
    pedFaceBump: util.pedFaceBump,
    pedHairMap: util.pedHairMap,
    pedHairBump: util.pedHairBump,
    newspaperMap: util.newspaperMap,
    phoneScreenMap: util.phoneScreenMap,
    metroFloorMap: metroInt.floorMap,
    metroFloorRoughness: metroInt.floorRoughness,
    metroWallMap: metroInt.wallMap,
    metroWallBump: metroInt.wallBump,
    metroSeatMap: metroInt.seatMap,
    metroSeatBump: metroInt.seatBump,
    buildingMaterials,
    emissiveMaterials,
    dispose: () => {
      allTextures.forEach((t) => t.dispose());
      for (const s of styles) {
        buildingMaterials[s].side.map?.dispose();
        buildingMaterials[s].side.emissiveMap?.dispose();
        buildingMaterials[s].side.bumpMap?.dispose();
        buildingMaterials[s].side.dispose();
        buildingMaterials[s].roof.map?.dispose();
        buildingMaterials[s].roof.dispose();
      }
    },
  };
}
