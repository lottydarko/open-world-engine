import * as THREE from 'three';
import { TextureLibrary } from './textures';

export type HumanBuildType = 'athletic_male' | 'slender_female' | 'stocky_heavy' | 'tall_lean';
export type HairStyleType =
  | 'short_cropped'
  | 'long_flowing'
  | 'bob_cut'
  | 'ponytail'
  | 'knit_beanie'
  | 'newsboy_cap'
  | 'side_part';

export type OutfitStyleType =
  // Varied Civilian Jackets & Streetwear
  | 'trench_coat'
  | 'puffer_jacket'
  | 'leather_biker'
  | 'hoodie_parka'
  | 'tailored_blazer'
  | 'cardigan_scarf'
  // Distinct Transit & Civic Uniforms
  | 'metro_worker'
  | 'transit_security'
  | 'rail_engineer';

export type CommuterActivityType = 'none' | 'newspaper' | 'phone' | 'cigarette';

export interface HumanPoseParams {
  mode: 'seated' | 'standing_strap' | 'standing_idle' | 'walking' | 'worker_desk' | 'worker_guide';
  elapsed: number;
  phase: number;
  walkCycle?: number;
  railSway?: number;
  windStrength?: number; // 0.0 (still) .. 1.0+ (rainy outdoor gust)
  variantStyle?: number;
}

export interface HumanRig {
  root: THREE.Group;
  pelvis: THREE.Bone;
  spine: THREE.Bone;
  chest: THREE.Bone;
  neck: THREE.Group;
  head: THREE.Group;
  leftShoulder: THREE.Bone;
  leftElbow: THREE.Bone;
  leftHandGrp: THREE.Group;
  rightShoulder: THREE.Bone;
  rightElbow: THREE.Bone;
  rightHandGrp: THREE.Group;
  leftHip: THREE.Bone;
  leftKnee: THREE.Bone;
  leftAnkle: THREE.Group;
  rightHip: THREE.Bone;
  rightKnee: THREE.Bone;
  rightAnkle: THREE.Group;
  // Wind-driven secondary cloth & hair bones
  coatTailBone: THREE.Bone;
  scarfTailBone: THREE.Group | null;
  scarfSideTailBone: THREE.Group | null;
  hairTailBone: THREE.Group | null;
  jacketFlapLeft: THREE.Group | null;
  jacketFlapRight: THREE.Group | null;
  // Articulated 3D eyes, eyelids & brows for natural blinking, saccades & micro-expressions
  eyelidLeft: THREE.Object3D;
  eyelidRight: THREE.Object3D;
  eyeballLeft: THREE.Object3D;
  eyeballRight: THREE.Object3D;
  browLeft: THREE.Object3D;
  browRight: THREE.Object3D;
  // Per-rig GPU wind cloth shader uniform (smoothly matches indoor cabin vs outdoor gusts!)
  windUniform: { value: number };
  // Lifelike commuter activity props (newspaper, glowing phone, cigarette + ember + rising smoke!)
  activity: CommuterActivityType;
  newspaperProp: THREE.Group | null;
  phoneProp: THREE.Group | null;
  cigaretteProp: THREE.Group | null;
  cigEmberMat: THREE.MeshStandardMaterial | null;
  smokePuffs: THREE.Sprite[];
  build: HumanBuildType;
  outfit: OutfitStyleType;
  heightScale: number;
  standingPelvisY: number;
  seatedPelvisY: number;
}

// =========================================================================
// SHARED GPU WIND CLOTH SHADER (PBR-preserving travelling wind waves!)
// Runs on BOTH SkinnedMesh (metro/station humans) AND InstancedMesh (314 street pedestrians!)
// Uses customProgramCacheKey so WebGL compiles the program ONCE for all civilians!
// =========================================================================
export const CLOTH_WIND_TIME_UNIFORM = { value: 0 };

export function applyClothWindShader(
  mat: THREE.MeshStandardMaterial | THREE.MeshPhysicalMaterial,
  windStrengthUniform: { value: number },
  cacheTag = 'cloth-wind-pbr-v2'
): void {
  mat.customProgramCacheKey = () => cacheTag;
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uClothTime = CLOTH_WIND_TIME_UNIFORM;
    shader.uniforms.uClothWind = windStrengthUniform;

    shader.vertexShader =
      `attribute float aClothWind;\nuniform float uClothTime;\nuniform float uClothWind;\n` +
      shader.vertexShader;

    shader.vertexShader = shader.vertexShader.replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
      {
        float cw = aClothWind * uClothWind;
        if (cw > 0.0005) {
          #ifdef USE_INSTANCING
            vec3 wOrigin = vec3(instanceMatrix[3][0], instanceMatrix[3][1], instanceMatrix[3][2]);
          #else
            vec3 wOrigin = vec3(modelMatrix[3][0], modelMatrix[3][1], modelMatrix[3][2]);
          #endif
          float wPhase = wOrigin.x * 0.37 + wOrigin.z * 0.53;
          float gustEnv = 0.62 + 0.38 * sin(uClothTime * 1.45 + wPhase);
          float w1 = sin(uClothTime * 5.6 - position.y * 10.5 + position.x * 6.5 + wPhase * 1.7);
          float w2 = cos(uClothTime * 9.2 - position.y * 15.0 - position.z * 8.0 + wPhase * 2.3) * 0.48;
          float w3 = sin(uClothTime * 3.1 + position.x * 4.0 + wPhase) * 0.32;
          float ripple = (w1 + w2) * gustEnv;
          transformed.z -= cw * (0.048 * gustEnv + 0.042 * ripple);
          transformed.x += cw * (0.034 * ripple + 0.022 * w3);
          transformed.y += cw * abs(ripple) * 0.014;
        }
      }`
    );
  };
}

/** Assign aClothWind attribute to any static geometry rendered with a cloth-wind material */
function tagClothWindAttr(
  geo: THREE.BufferGeometry,
  weightFn: (x: number, y: number, z: number) => number
): THREE.BufferGeometry {
  const pos = geo.attributes.position;
  const arr = new Float32Array(pos.count);
  for (let i = 0; i < pos.count; i++) {
    arr[i] = weightFn(pos.getX(i), pos.getY(i), pos.getZ(i));
  }
  geo.setAttribute('aClothWind', new THREE.BufferAttribute(arr, 1));
  return geo;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = THREE.MathUtils.clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

// =========================================================================
// HIGH-DETAIL DRAPED-FABRIC & CONTINUOUS SKINNED GARMENT SCULPTORS
// ZERO exposed ball joints — single continuous skinned jacket+sleeves & trousers!
// =========================================================================

// Bone indices in every HumanRig skeleton (12 bones)
const BONE_PELVIS = 0;
const BONE_SPINE = 1;
const BONE_CHEST = 2;
const BONE_L_SHOULDER = 3;
const BONE_L_ELBOW = 4;
const BONE_R_SHOULDER = 5;
const BONE_R_ELBOW = 6;
const BONE_L_HIP = 7;
const BONE_L_KNEE = 8;
const BONE_R_HIP = 9;
const BONE_R_KNEE = 10;
const BONE_COAT_TAIL = 11;

interface LoftRing {
  y: number;
  rx: number;
  rz: number;
  xShift?: number;
  zShift?: number;
  frontBulge?: number;
  backBulge?: number;
  foldAmp?: number;
  foldFreq?: number;
  creaseAmp?: number;
  windWeight?: number;
}

function buildDrapedLoft(rings: LoftRing[], radialSegs = 28, foldPhase = 0): THREE.BufferGeometry {
  const numRings = rings.length;
  const positions: number[] = [];
  const uvs: number[] = [];
  const winds: number[] = [];
  const indices: number[] = [];

  for (let r = 0; r < numRings; r++) {
    const ring = rings[r];
    const v = r / Math.max(1, numRings - 1);
    const xShift = ring.xShift ?? 0;
    const zShift = ring.zShift ?? 0;
    const fBulge = ring.frontBulge ?? 0;
    const bBulge = ring.backBulge ?? 0;
    const foldAmp = ring.foldAmp ?? 0;
    const foldFreq = ring.foldFreq ?? 6;
    const creaseAmp = ring.creaseAmp ?? 0;
    const windW = ring.windWeight ?? 0;

    for (let s = 0; s <= radialSegs; s++) {
      const u = s / radialSegs;
      // Align u = 0.5 directly with +Z (front of body/face!)
      const theta = (u - 0.5) * Math.PI * 2;
      const sinT = Math.sin(theta);
      const cosT = Math.cos(theta);

      let foldScale = 1.0;
      if (foldAmp > 0) {
        const w1 = Math.sin(theta * foldFreq + v * 4.2 + foldPhase);
        const w2 = Math.sin(theta * (foldFreq * 1.5 - 1) - v * 6.5 + foldPhase * 1.7) * 0.45;
        const w3 = Math.cos(v * Math.PI * 5.0 + theta * 2.0 + foldPhase) * creaseAmp;
        foldScale += (w1 + w2) * foldAmp + w3;
      }

      const x = sinT * ring.rx * foldScale + xShift;
      let z = cosT * ring.rz * foldScale + zShift;

      if (cosT > 0 && fBulge !== 0) {
        z += Math.pow(cosT, 1.8) * fBulge;
      }
      if (cosT < 0 && bBulge !== 0) {
        z -= Math.pow(-cosT, 1.8) * bBulge;
      }

      positions.push(x, ring.y, z);
      uvs.push(u, 1 - v);
      winds.push(windW);
    }
  }

  const stride = radialSegs + 1;
  for (let r = 0; r < numRings - 1; r++) {
    for (let s = 0; s < radialSegs; s++) {
      const a = r * stride + s;
      const b = a + 1;
      const c = (r + 1) * stride + s;
      const d = c + 1;
      indices.push(a, c, b);
      indices.push(b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setAttribute('aClothWind', new THREE.Float32BufferAttribute(winds, 1));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/** Merge multiple skinned BufferGeometries into a single draw call while preserving skinIndex, skinWeight & aClothWind */
function mergeSkinnedGeometries(geos: THREE.BufferGeometry[]): THREE.BufferGeometry {
  let totalVerts = 0;
  let totalIndices = 0;
  for (let g = 0; g < geos.length; g++) {
    totalVerts += geos[g].attributes.position.count;
    totalIndices += geos[g].index ? geos[g].index!.count : geos[g].attributes.position.count;
  }

  const positions = new Float32Array(totalVerts * 3);
  const normals = new Float32Array(totalVerts * 3);
  const uvs = new Float32Array(totalVerts * 2);
  const skinIndices = new Uint16Array(totalVerts * 4);
  const skinWeights = new Float32Array(totalVerts * 4);
  const clothWinds = new Float32Array(totalVerts);
  const indices = new Uint32Array(totalIndices);

  let vOff = 0;
  let iOff = 0;
  for (let g = 0; g < geos.length; g++) {
    const geo = geos[g];
    const pos = geo.attributes.position;
    const norm = geo.attributes.normal;
    const uv = geo.attributes.uv;
    const si = geo.attributes.skinIndex;
    const sw = geo.attributes.skinWeight;
    const cw = geo.attributes.aClothWind;
    const count = pos.count;

    positions.set(pos.array as Float32Array, vOff * 3);
    normals.set(norm.array as Float32Array, vOff * 3);
    uvs.set(uv.array as Float32Array, vOff * 2);
    skinIndices.set(si.array as Uint16Array, vOff * 4);
    skinWeights.set(sw.array as Float32Array, vOff * 4);
    clothWinds.set(cw.array as Float32Array, vOff);

    if (geo.index) {
      const idxArr = geo.index.array;
      for (let k = 0; k < idxArr.length; k++) {
        indices[iOff + k] = idxArr[k] + vOff;
      }
      iOff += idxArr.length;
    } else {
      for (let k = 0; k < count; k++) {
        indices[iOff + k] = vOff + k;
      }
      iOff += count;
    }
    vOff += count;
  }

  const merged = new THREE.BufferGeometry();
  merged.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  merged.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  merged.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  merged.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(skinIndices, 4));
  merged.setAttribute('skinWeight', new THREE.Float32BufferAttribute(skinWeights, 4));
  merged.setAttribute('aClothWind', new THREE.BufferAttribute(clothWinds, 1));
  merged.setIndex(new THREE.BufferAttribute(indices, 1));
  return merged;
}

/** Build build-specific skeleton proportion metrics (shared between bones and skinned garment builders!) */
function getBuildMetrics(build: HumanBuildType) {
  const standingPelvisY = 0.92;
  const chestBaseY = standingPelvisY + 0.085; // 1.005
  const torsoTopY = build === 'tall_lean' ? 0.53 : build === 'slender_female' ? 0.47 : 0.5;
  const shoulderHalfW =
    build === 'slender_female'
      ? 0.158
      : build === 'stocky_heavy'
      ? 0.208
      : build === 'tall_lean'
      ? 0.174
      : 0.194;
  const shoulderY = torsoTopY - 0.082;
  const hipHalfW =
    build === 'slender_female'
      ? 0.094
      : build === 'stocky_heavy'
      ? 0.112
      : 0.098;
  const legThick = build === 'slender_female' ? 0.94 : build === 'stocky_heavy' ? 1.18 : 1.02;
  const armThickBase = build === 'slender_female' ? 0.9 : build === 'stocky_heavy' ? 1.18 : 1.02;
  return {
    standingPelvisY,
    chestBaseY,
    torsoTopY,
    shoulderHalfW,
    shoulderY,
    hipHalfW,
    legThick,
    armThickBase,
  };
}

/**
 * Build ONE seamless, continuous skinned jacket + flowing coat hem + left & right draped sleeves!
 * Eliminates shoulder balls, elbow balls, waist gaps, and sleeve/torso seams completely!
 */
function buildSkinnedJacketAndSleevesGeo(
  build: HumanBuildType,
  outfit: OutfitStyleType
): THREE.BufferGeometry {
  const m = getBuildMetrics(build);
  const wScale =
    build === 'slender_female'
      ? 0.9
      : build === 'stocky_heavy'
      ? 1.18
      : build === 'tall_lean'
      ? 0.96
      : 1.02;
  const armThick = m.armThickBase * (outfit === 'puffer_jacket' ? 1.14 : 1.05);

  const isLongCoat = outfit === 'trench_coat';
  const isMidCoat =
    outfit === 'hoodie_parka' ||
    outfit === 'cardigan_scarf' ||
    outfit === 'metro_worker';
  const isBlazer = outfit === 'tailored_blazer' || outfit === 'transit_security';
  const isPuffer = outfit === 'puffer_jacket';

  // EVERY civilian outfit has a continuous hip/thigh/knee-covering draped coat hem (zero waist seam!)
  const coatLen = isLongCoat ? 0.56 : isMidCoat ? 0.38 : isBlazer ? 0.30 : 0.22;
  const hemFlare = isLongCoat ? 1.44 : isMidCoat ? 1.28 : isBlazer ? 1.18 : 1.1;
  const maxHemWind = isLongCoat ? 1.0 : isMidCoat ? 0.85 : isBlazer ? 0.65 : 0.45;

  const waistY = m.chestBaseY; // 1.005
  const topY = waistY + m.torsoTopY;
  const hemBottomY = 0.95 - coatLen;

  // 1. CONTINUOUS JACKET TORSO -> PELVIS -> FLOWING COAT SKIRT (17 smooth rings!)
  const bodyRings: LoftRing[] = [];
  const skirtSteps = 6;
  for (let i = 0; i < skirtSteps; i++) {
    const f = i / skirtSteps; // 0 = bottom hem, 1 = just below waist
    const tDown = 1 - f; // 1 = bottom hem, 0 = waist
    const y = THREE.MathUtils.lerp(hemBottomY, 0.95, f);
    const flare = THREE.MathUtils.lerp(1.04, hemFlare, Math.pow(tDown, 1.15));
    bodyRings.push({
      y,
      rx: 0.168 * wScale * flare,
      rz: 0.126 * wScale * flare,
      backBulge: 0.016 + tDown * 0.024,
      frontBulge: 0.008 + tDown * 0.012,
      foldAmp: 0.022 + tDown * (isLongCoat ? 0.072 : 0.052),
      foldFreq: isLongCoat ? 9 : 7,
      creaseAmp: 0.014,
      windWeight: Math.pow(tDown, 1.25) * maxHemWind,
    });
  }

  if (isPuffer) {
    const ps = build === 'slender_female' ? 0.92 : build === 'stocky_heavy' ? 1.16 : 1.04;
    const pRings: LoftRing[] = [
      { y: waistY + 0.01, rx: 0.184 * ps, rz: 0.142 * ps, frontBulge: 0.014, foldAmp: 0.022, foldFreq: 8, windWeight: 0.06 },
      { y: waistY + 0.065, rx: 0.204 * ps, rz: 0.162 * ps, frontBulge: 0.02, foldAmp: 0.016, foldFreq: 6, windWeight: 0.03 },
      { y: waistY + 0.115, rx: 0.186 * ps, rz: 0.144 * ps, foldAmp: 0.014, foldFreq: 6 },
      { y: waistY + 0.185, rx: 0.214 * ps, rz: 0.168 * ps, frontBulge: 0.024, foldAmp: 0.016, foldFreq: 6 },
      { y: waistY + 0.24, rx: 0.196 * ps, rz: 0.15 * ps, foldAmp: 0.014, foldFreq: 6 },
      { y: waistY + 0.315, rx: 0.228 * ps, rz: 0.172 * ps, frontBulge: 0.024, backBulge: 0.016, foldAmp: 0.015, foldFreq: 6 },
      { y: waistY + 0.375, rx: 0.218 * ps, rz: 0.154 * ps, foldAmp: 0.014, foldFreq: 5 },
      { y: waistY + m.torsoTopY * 0.84, rx: (m.shoulderHalfW + 0.044), rz: 0.148 * ps, foldAmp: 0.014, foldFreq: 5 },
      { y: topY - 0.035, rx: 0.176 * ps, rz: 0.118 * ps },
      { y: topY + 0.012, rx: 0.104 * ps, rz: 0.094 * ps },
    ];
    bodyRings.push(...pRings);
  } else {
    const chestBulge = build === 'slender_female' ? 0.034 : build === 'stocky_heavy' ? 0.026 : 0.022;
    const upperRings: LoftRing[] = [
      { y: waistY + 0.02, rx: 0.168 * wScale, rz: 0.124 * wScale, frontBulge: 0.01, foldAmp: 0.034, foldFreq: 7, creaseAmp: 0.016, windWeight: 0.08 },
      { y: waistY + 0.1, rx: 0.166 * wScale, rz: 0.122 * wScale, frontBulge: 0.014, foldAmp: 0.028, foldFreq: 7, creaseAmp: 0.016, windWeight: 0.04 },
      { y: waistY + 0.2, rx: 0.184 * wScale, rz: 0.132 * wScale, frontBulge: chestBulge, backBulge: 0.012, foldAmp: 0.022, foldFreq: 6 },
      { y: waistY + 0.31, rx: 0.208 * wScale, rz: 0.138 * wScale, frontBulge: chestBulge * 0.9, backBulge: 0.016, foldAmp: 0.018, foldFreq: 5 },
      // Draped extended shoulder mantel seamlessly covering top of arm sockets!
      { y: waistY + m.shoulderY - 0.015, rx: m.shoulderHalfW + 0.038, rz: 0.13 * wScale, backBulge: 0.016, foldAmp: 0.018, foldFreq: 5 },
      { y: waistY + m.shoulderY + 0.038, rx: m.shoulderHalfW + 0.028, rz: 0.116 * wScale, foldAmp: 0.014, foldFreq: 4 },
      { y: topY - 0.03, rx: 0.134 * wScale, rz: 0.094 * wScale },
      { y: topY + 0.014, rx: 0.088 * wScale, rz: 0.078 * wScale },
    ];
    bodyRings.push(...upperRings);
  }

  const bodyGeo = buildDrapedLoft(bodyRings, 28, build === 'slender_female' ? 0.5 : 1.2);
  const bPos = bodyGeo.attributes.position;
  const bSkinIdx = new Uint16Array(bPos.count * 4);
  const bSkinWgt = new Float32Array(bPos.count * 4);

  for (let i = 0; i < bPos.count; i++) {
    const x = bPos.getX(i);
    const y = bPos.getY(i);
    const z = bPos.getZ(i);

    if (y >= 1.07) {
      // Upper chest & draped shoulder yoke follow chest cleanly
      bSkinIdx[i * 4] = BONE_CHEST;
      bSkinWgt[i * 4] = 1.0;
    } else if (y >= 0.95) {
      // Smooth flexible waist transition between pelvis and chest
      const wChest = smoothstep(0.95, 1.07, y);
      bSkinIdx[i * 4] = BONE_CHEST;
      bSkinIdx[i * 4 + 1] = BONE_PELVIS;
      bSkinWgt[i * 4] = wChest;
      bSkinWgt[i * 4 + 1] = 1.0 - wChest;
    } else {
      // Lower coat skirt/hem: drapes naturally over seated/walking thighs AND trails in the wind!
      const tHem = THREE.MathUtils.clamp((0.95 - y) / Math.max(0.16, coatLen), 0, 1);
      const tSmooth = Math.pow(tHem, 0.85);
      const frontAmt = THREE.MathUtils.clamp((z + 0.02) / 0.16, 0, 1);
      const sideBone = x < 0 ? BONE_L_HIP : BONE_R_HIP;
      const wHip = tSmooth * frontAmt * 0.42;
      const wTail = tSmooth * (0.86 - frontAmt * 0.36);
      const wPelvis = Math.max(0.08, 1.0 - wHip - wTail);
      const sum = wPelvis + wTail + wHip;

      bSkinIdx[i * 4] = BONE_PELVIS;
      bSkinIdx[i * 4 + 1] = BONE_COAT_TAIL;
      bSkinIdx[i * 4 + 2] = sideBone;
      bSkinWgt[i * 4] = wPelvis / sum;
      bSkinWgt[i * 4 + 1] = wTail / sum;
      bSkinWgt[i * 4 + 2] = wHip / sum;
    }
  }
  bodyGeo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(bSkinIdx, 4));
  bodyGeo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(bSkinWgt, 4));

  // 2. CONTINUOUS SEAMLESS SKINNED SLEEVES (Left & Right — Shoulder Cap -> Elbow Blouson -> Wrist Cuff!)
  const buildSkinnedSleeve = (sideSign: -1 | 1): THREE.BufferGeometry => {
    const shX = sideSign * m.shoulderHalfW;
    const shY = waistY + m.shoulderY;
    const shZ = -0.004;
    const shoulderBone = sideSign < 0 ? BONE_L_SHOULDER : BONE_R_SHOULDER;
    const elbowBone = sideSign < 0 ? BONE_L_ELBOW : BONE_R_ELBOW;

    // 16 smooth rings from tucked shoulder cap (+0.062) smoothly past elbow (-0.275) to wrist cuff (-0.538)
    const sleeveProfile: {
      dy: number;
      r: number;
      inward: number;
      fold: number;
      wind: number;
    }[] = [
      { dy: -0.538, r: 0.041, inward: 0.0, fold: 0.042, wind: 0.36 }, // cuff edge covering wrist
      { dy: -0.505, r: 0.048, inward: 0.0, fold: 0.068, wind: 0.34 }, // gathered blouson cuff
      { dy: -0.455, r: 0.052, inward: 0.0, fold: 0.058, wind: 0.28 },
      { dy: -0.395, r: 0.055, inward: 0.0, fold: 0.052, wind: 0.22 },
      { dy: -0.335, r: 0.058, inward: 0.0, fold: 0.055, wind: 0.18 },
      { dy: -0.275, r: 0.060, inward: 0.0, fold: 0.062, wind: 0.16 }, // seamless cloth-draped elbow!
      { dy: -0.220, r: 0.062, inward: 0.0, fold: 0.054, wind: 0.13 },
      { dy: -0.160, r: 0.064, inward: 0.0, fold: 0.048, wind: 0.10 },
      { dy: -0.100, r: 0.067, inward: 0.004, fold: 0.042, wind: 0.06 },
      { dy: -0.045, r: 0.070, inward: 0.012, fold: 0.036, wind: 0.03 },
      { dy: 0.005, r: 0.072, inward: 0.024, fold: 0.028, wind: 0.01 }, // deltoid shoulder blend
      { dy: 0.042, r: 0.064, inward: 0.044, fold: 0.018, wind: 0.0 },
      { dy: 0.064, r: 0.040, inward: 0.064, fold: 0.010, wind: 0.0 }, // tucked cleanly inside jacket chest!
    ];

    const sRings: LoftRing[] = sleeveProfile.map((p) => ({
      y: shY + p.dy,
      rx: p.r * armThick,
      rz: p.r * armThick * 1.05,
      xShift: shX - sideSign * p.inward,
      zShift: shZ,
      backBulge: p.dy < -0.15 && p.dy > -0.38 ? 0.008 * armThick : 0,
      foldAmp: p.fold,
      foldFreq: 6,
      creaseAmp: 0.024,
      windWeight: p.wind,
    }));

    const sGeo = buildDrapedLoft(sRings, 20, sideSign < 0 ? 1.1 : 2.7);
    const pos = sGeo.attributes.position;
    const sIdx = new Uint16Array(pos.count * 4);
    const sWgt = new Float32Array(pos.count * 4);

    for (let i = 0; i < pos.count; i++) {
      const dy = pos.getY(i) - shY;
      // Smooth Hermite blend across shoulder seam (-0.055..+0.064) and elbow bend (-0.19..-0.36)!
      const wChest = smoothstep(-0.055, 0.055, dy) * 0.86;
      const wElbow = smoothstep(-0.185, -0.365, dy);
      const wSh = Math.max(0, 1.0 - wChest) * (1.0 - wElbow);
      const wElbFinal = Math.max(0, 1.0 - wChest) * wElbow;
      const sum = wChest + wSh + wElbFinal;

      sIdx[i * 4] = BONE_CHEST;
      sIdx[i * 4 + 1] = shoulderBone;
      sIdx[i * 4 + 2] = elbowBone;
      sWgt[i * 4] = wChest / sum;
      sWgt[i * 4 + 1] = wSh / sum;
      sWgt[i * 4 + 2] = wElbFinal / sum;
    }

    sGeo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(sIdx, 4));
    sGeo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sWgt, 4));
    return sGeo;
  };

  return mergeSkinnedGeometries([
    bodyGeo,
    buildSkinnedSleeve(-1),
    buildSkinnedSleeve(1),
  ]);
}

/**
 * Build ONE seamless, continuous skinned trouser mesh (pelvis/seat + left & right draped legs!).
 * Eliminates hip gaps and knee joint balls completely — bends like real draped cloth when sitting or walking!
 */
function buildSkinnedTrousersGeo(build: HumanBuildType): THREE.BufferGeometry {
  const m = getBuildMetrics(build);
  const hipRx =
    build === 'slender_female'
      ? 0.174
      : build === 'stocky_heavy'
      ? 0.198
      : build === 'tall_lean'
      ? 0.152
      : 0.166;
  const hipRz =
    build === 'slender_female'
      ? 0.124
      : build === 'stocky_heavy'
      ? 0.15
      : 0.122;

  // 1. Pelvis / Seat Core (100% bound to pelvis)
  const pelvisGeo = buildDrapedLoft(
    [
      { y: m.standingPelvisY - 0.12, rx: hipRx * 0.9, rz: hipRz * 0.9, backBulge: 0.016, foldAmp: 0.025, foldFreq: 6 },
      { y: m.standingPelvisY - 0.02, rx: hipRx, rz: hipRz, backBulge: 0.026, foldAmp: 0.022, foldFreq: 6 },
      { y: m.standingPelvisY + 0.07, rx: hipRx * 0.92, rz: hipRz * 0.92, foldAmp: 0.018, foldFreq: 6 },
      { y: m.standingPelvisY + 0.13, rx: hipRx * 0.84, rz: hipRz * 0.86, foldAmp: 0.015, foldFreq: 6 },
    ],
    22
  );
  const pPos = pelvisGeo.attributes.position;
  const pIdx = new Uint16Array(pPos.count * 4);
  const pWgt = new Float32Array(pPos.count * 4);
  for (let i = 0; i < pPos.count; i++) {
    pIdx[i * 4] = BONE_PELVIS;
    pWgt[i * 4] = 1.0;
  }
  pelvisGeo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(pIdx, 4));
  pelvisGeo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(pWgt, 4));

  // 2. Continuous Draped Left & Right Trouser Legs (Upper Hip -> Thigh -> Smooth Knee -> Draped Ankle Cuff!)
  const buildLeg = (sideSign: -1 | 1): THREE.BufferGeometry => {
    const hipX = sideSign * m.hipHalfW;
    const hipY = m.standingPelvisY - 0.03; // 0.89
    const hipBone = sideSign < 0 ? BONE_L_HIP : BONE_R_HIP;
    const kneeBone = sideSign < 0 ? BONE_L_KNEE : BONE_R_KNEE;
    const lt = m.legThick;

    const legProfile: { dy: number; r: number; back: number; fold: number; wind: number }[] = [
      { dy: -0.852, r: 0.056, back: 0.004, fold: 0.068, wind: 0.34 }, // loose trouser hem over shoe
      { dy: -0.790, r: 0.061, back: 0.008, fold: 0.062, wind: 0.28 },
      { dy: -0.690, r: 0.064, back: 0.014, fold: 0.052, wind: 0.20 },
      { dy: -0.575, r: 0.068, back: 0.014, fold: 0.052, wind: 0.14 },
      { dy: -0.495, r: 0.072, back: 0.010, fold: 0.058, wind: 0.10 },
      { dy: -0.425, r: 0.075, back: 0.008, fold: 0.064, wind: 0.08 }, // seamless cloth-draped knee!
      { dy: -0.345, r: 0.080, back: 0.010, fold: 0.052, wind: 0.05 },
      { dy: -0.245, r: 0.088, back: 0.012, fold: 0.044, wind: 0.02 },
      { dy: -0.130, r: 0.095, back: 0.012, fold: 0.036, wind: 0.0 },
      { dy: -0.025, r: 0.100, back: 0.014, fold: 0.028, wind: 0.0 },
      { dy: 0.055, r: 0.094, back: 0.012, fold: 0.020, wind: 0.0 }, // seated seamlessly into pelvis!
      { dy: 0.100, r: 0.076, back: 0.006, fold: 0.012, wind: 0.0 },
    ];

    const lRings: LoftRing[] = legProfile.map((p) => ({
      y: hipY + p.dy,
      rx: p.r * lt,
      rz: p.r * lt * 1.04,
      xShift: hipX,
      backBulge: p.back * lt,
      foldAmp: p.fold,
      foldFreq: 6,
      creaseAmp: 0.022,
      windWeight: p.wind,
    }));

    const lGeo = buildDrapedLoft(lRings, 20, sideSign < 0 ? 0.8 : 2.3);
    const pos = lGeo.attributes.position;
    const sIdx = new Uint16Array(pos.count * 4);
    const sWgt = new Float32Array(pos.count * 4);

    for (let i = 0; i < pos.count; i++) {
      const dy = pos.getY(i) - hipY;
      // Smooth Hermite blend across hip socket (-0.08..+0.095) and knee bend (-0.32..-0.53)!
      const wPelvis = smoothstep(-0.075, 0.09, dy) * 0.84;
      const wKnee = smoothstep(-0.32, -0.53, dy);
      const wHip = Math.max(0, 1.0 - wPelvis) * (1.0 - wKnee);
      const wKneeFinal = Math.max(0, 1.0 - wPelvis) * wKnee;
      const sum = wPelvis + wHip + wKneeFinal;

      sIdx[i * 4] = BONE_PELVIS;
      sIdx[i * 4 + 1] = hipBone;
      sIdx[i * 4 + 2] = kneeBone;
      sWgt[i * 4] = wPelvis / sum;
      sWgt[i * 4 + 1] = wHip / sum;
      sWgt[i * 4 + 2] = wKneeFinal / sum;
    }

    lGeo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(sIdx, 4));
    lGeo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sWgt, 4));
    return lGeo;
  };

  return mergeSkinnedGeometries([pelvisGeo, buildLeg(-1), buildLeg(1)]);
}

/**
 * Photorealistic anatomically sculpted human head (64x48 high-res close-up mesh):
 * Captures subtle human curves, edges, creases & folds — supraorbital brow overhang,
 * glabella dip, orbital eye sockets & tear troughs, malar cheekbones & cheek hollows,
 * crisp jawline/gonion, sculpted nasal bridge/tip/alar wings/nostrils, philtrum groove,
 * Cupid's bow & full sculpted lips, oral commissures, nasolabial folds & chin crease!
 */
function createSculptedHeadGeometry(
  jawSlimness = 0.0,
  radialSegs = 64,
  heightSegs = 48
): THREE.BufferGeometry {
  const geo = new THREE.SphereGeometry(1, radialSegs, heightSegs);
  geo.rotateY(-Math.PI * 0.5);

  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const ax = Math.abs(x);

    let sx = 0.0865;
    const sy = 0.1125;
    let sz = 0.1015;

    // Natural occipital cranial fullness at the back of the skull
    if (y > 0.06 && z < 0) {
      sz += 0.011 * Math.sin(Math.min(1, y) * Math.PI * 0.5) * (-z);
    }
    // Realistic temporal hollowing above cheekbones on the sides of the forehead
    if (y > 0.06 && y < 0.52 && ax > 0.58) {
      const tempMask = Math.sin(THREE.MathUtils.clamp((y - 0.06) / 0.46, 0, 1) * Math.PI);
      sx -= 0.0056 * tempMask * smoothstep(0.58, 0.9, ax);
    }

    // Tapered jawline, distinct gonion (jaw angle) & realistic submental chin curve
    if (y < 0.08) {
      const t = Math.min(1, (0.08 - y) / 1.08);
      const jawNarrow = Math.pow(t, 1.18) * (0.31 + jawSlimness * 0.13);
      // Subtle mandibular jaw corner definition around y = -0.35..-0.58, |x| ~ 0.65
      const gonion =
        Math.exp(-Math.pow((y + 0.46) * 4.8, 2)) *
        Math.exp(-Math.pow((ax - 0.64) * 4.5, 2)) *
        (1.0 - jawSlimness * 0.42);
      sx *= 1.0 - jawNarrow + gonion * 0.055;
      sz *= z > 0 ? 1.0 - t * 0.13 : 1.0 - t * 0.37;
    }

    let px = x * sx;
    let py = y * sy;
    let pz = z * sz;

    if (z > 0.18) {
      // 1. Forehead bossing + subtle supraorbital brow ridge & central glabella furrow
      const foreheadBoss =
        Math.exp(-Math.pow((y - 0.42) * 3.8, 2)) * Math.exp(-Math.pow(x * 2.2, 2));
      const browArchY = 0.205 + 0.03 * Math.exp(-Math.pow((ax - 0.35) * 4.0, 2));
      const browRidge =
        Math.exp(-Math.pow((y - browArchY) * 8.2, 2)) *
        Math.exp(-Math.pow((ax - 0.28) * 3.1, 2));
      const glabellaDip =
        Math.exp(-Math.pow((y - 0.15) * 11.0, 2)) * Math.exp(-Math.pow(x * 11.5, 2));
      pz += foreheadBoss * 0.0038 + browRidge * 0.0092 - glabellaDip * 0.0034;

      // 2. Deeply recessed orbital sockets, upper eyelid crease & lower tear-trough hollow
      const eyeSocket =
        Math.exp(-Math.pow((y - 0.03) * 8.0, 2)) *
        Math.exp(-Math.pow((ax - 0.332) * 5.8, 2));
      const tearTrough =
        Math.exp(-Math.pow((y + 0.068 + (ax - 0.26) * 0.12) * 15.5, 2)) *
        Math.exp(-Math.pow((ax - 0.31) * 6.2, 2));
      const upperHood =
        Math.exp(-Math.pow((y - 0.115) * 14.0, 2)) *
        Math.exp(-Math.pow((ax - 0.34) * 5.6, 2));
      pz -= eyeSocket * 0.0118 + tearTrough * 0.0028;
      pz += upperHood * 0.0024;

      // 3. Prominent zygomatic cheekbone tapering into realistic sub-malar cheek hollow
      const malarCheek =
        Math.exp(-Math.pow((y + 0.105) * 4.6, 2)) *
        Math.exp(-Math.pow((ax - 0.455) * 4.2, 2));
      const cheekHollow =
        Math.exp(-Math.pow((y + 0.36) * 5.2, 2)) *
        Math.exp(-Math.pow((ax - 0.50) * 4.6, 2));
      pz += malarCheek * 0.0095 - cheekHollow * 0.0042;
      px += Math.sign(x) * (malarCheek * 0.0052 - cheekHollow * 0.0028);

      // 4. Sculpted human nose: narrow bony bridge, rounded cartilaginous tip, flared alar wings & nostril hollows
      const noseRoot =
        Math.exp(-Math.pow((y - 0.065) * 10.5, 2)) * Math.exp(-Math.pow(x * 10.5, 2));
      const noseBridge =
        Math.exp(-Math.pow((y + 0.095) * 5.2, 2)) * Math.exp(-Math.pow(x * 10.2, 2));
      const noseTip =
        Math.exp(-Math.pow((y + 0.228) * 10.8, 2)) * Math.exp(-Math.pow(x * 10.4, 2));
      const alarWing =
        Math.exp(-Math.pow((y + 0.236) * 13.5, 2)) *
        Math.exp(-Math.pow((ax - 0.132) * 13.5, 2));
      const nostrilHollow =
        Math.exp(-Math.pow((y + 0.272) * 20.0, 2)) *
        Math.exp(-Math.pow((ax - 0.088) * 18.0, 2));
      pz +=
        noseBridge * 0.0148 +
        noseTip * 0.0142 +
        alarWing * 0.0056 -
        noseRoot * 0.0022 -
        nostrilHollow * 0.0046;
      py -= noseTip * 0.0022;

      // 5. Realistic nasolabial smile fold (soft diagonal crease + upper cheek roll beside mouth)
      const foldLineX = 0.145 + THREE.MathUtils.clamp((-y - 0.21) * 0.42, 0, 0.22);
      const nasolabialCrease =
        Math.exp(-Math.pow((ax - foldLineX) * 19.0, 2)) *
        Math.exp(-Math.pow((y + 0.355) * 6.5, 2));
      const nasolabialRoll =
        Math.exp(-Math.pow((ax - (foldLineX + 0.045)) * 14.0, 2)) *
        Math.exp(-Math.pow((y + 0.335) * 6.2, 2));
      pz += nasolabialRoll * 0.0026 - nasolabialCrease * 0.0022;

      // 6. Sculpted philtrum groove, Cupid's bow, full vermilion lips, lip seam & oral commissure dimples
      const philtrumGroove =
        Math.exp(-Math.pow((y + 0.34) * 16.0, 2)) * Math.exp(-Math.pow(x * 19.0, 2));
      const philtrumRidge =
        Math.exp(-Math.pow((y + 0.34) * 15.0, 2)) *
        Math.exp(-Math.pow((ax - 0.055) * 18.0, 2));

      // Cupid's bow curves slightly upward on either side of center
      const cupidOffset = 0.012 * Math.exp(-Math.pow((ax - 0.068) * 15.0, 2));
      const upperLip =
        Math.exp(-Math.pow((y + 0.415 - cupidOffset) * 15.5, 2)) *
        Math.exp(-Math.pow(x * 5.3, 2));
      const lipParting =
        Math.exp(-Math.pow((y + 0.462) * 26.0, 2)) *
        Math.exp(-Math.pow(x * 5.0, 2));
      const lowerLip =
        Math.exp(-Math.pow((y + 0.512) * 14.0, 2)) *
        Math.exp(-Math.pow(x * 5.7, 2));
      const mouthCorner =
        Math.exp(-Math.pow((y + 0.468) * 16.5, 2)) *
        Math.exp(-Math.pow((ax - 0.225) * 13.5, 2));

      // 7. Labiomental chin crease + sculpted chin boss
      const chinCrease =
        Math.exp(-Math.pow((y + 0.615) * 13.5, 2)) * Math.exp(-Math.pow(x * 6.5, 2));
      const chinBoss =
        Math.exp(-Math.pow((y + 0.775) * 7.2, 2)) * Math.exp(-Math.pow(x * 4.8, 2));

      pz +=
        philtrumRidge * 0.0018 -
        philtrumGroove * 0.0024 +
        upperLip * 0.0094 +
        lowerLip * 0.0088 -
        lipParting * 0.0038 -
        mouthCorner * 0.0034 -
        chinCrease * 0.0036 +
        chinBoss * 0.0115;
    }

    pos.setXYZ(i, px, py + 0.088, pz);
  }

  geo.computeVertexNormals();
  return geo;
}

/** Anatomically curved 3D human ear (outer helix rim, recessed concha bowl & soft earlobe) */
function createSculptedEarGeometry(): THREE.BufferGeometry {
  const geo = new THREE.SphereGeometry(0.017, 16, 14);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const ny = y / 0.017;
    const nz = z / 0.017;
    // Taper slightly toward earlobe at bottom, curve outer helix rim & recess central concha
    const lobeTaper = ny < 0 ? 1.0 + ny * 0.24 : 1.0;
    const rOuter = Math.hypot(ny * 0.88, nz * 1.05);
    const conchaDip = Math.exp(-Math.pow((rOuter - 0.12) * 2.6, 2)) * (x > 0 ? 0.0045 : 0);
    const helixRim = Math.exp(-Math.pow((rOuter - 0.82) * 3.8, 2)) * 0.0022;
    const px = x * 0.44 + (x >= 0 ? helixRim - conchaDip : 0) - Math.max(0, -nz) * 0.0028;
    const py = y * 1.42;
    const pz = z * 0.88 * lobeTaper - ny * 0.0022;
    pos.setXYZ(i, px, py, pz);
  }
  geo.computeVertexNormals();
  return geo;
}

/**
 * Organic, asymmetric, multi-fold draped wool scarf neck wrap (ZERO stiff donut torus!).
 * Rests loosely over the collarbones & upper chest with diagonal folds and gentle wind flutter!
 */
function createDrapedScarfWrapGeometry(): THREE.BufferGeometry {
  const rings: LoftRing[] = [];
  const steps = 12;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps; // 0 = loose draped lower edge over chest/shoulders, 1 = soft top collar fold
    const y = THREE.MathUtils.lerp(-0.115, 0.058, t);
    // Natural loose shawl drape: wider & drooping lower over the front chest, snugger at back nape
    const ease = Math.sin(t * Math.PI);
    const rx = THREE.MathUtils.lerp(0.158, 0.094, Math.pow(t, 0.72)) + ease * 0.016;
    const rz = THREE.MathUtils.lerp(0.142, 0.092, Math.pow(t, 0.72)) + ease * 0.018;
    const frontDroop = Math.pow(1 - t, 1.25) * 0.044;
    const asymShiftX = Math.sin(t * Math.PI * 1.4) * 0.012 + (1 - t) * 0.014;
    rings.push({
      y,
      rx,
      rz,
      xShift: asymShiftX,
      zShift: 0.012 + (1 - t) * 0.022,
      frontBulge: frontDroop,
      backBulge: (1 - t) * 0.014,
      foldAmp: 0.055 + (1 - t) * 0.068,
      foldFreq: 7,
      creaseAmp: 0.032,
      windWeight: Math.pow(1 - t, 1.5) * 0.38,
    });
  }
  const geo = buildDrapedLoft(rings, 36, 0.85);
  // Add organic asymmetric diagonal scarf overlap drape (so it looks genuinely wrapped, never circular!)
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const ang = Math.atan2(x, z);
    const tNorm = THREE.MathUtils.clamp((y + 0.115) / 0.173, 0, 1);
    const diagFold = Math.sin(ang * 2.0 + tNorm * 7.5) * 0.0085 * (1.15 - tNorm * 0.45);
    const frontVDrop = Math.max(0, Math.cos(ang - 0.25)) * (1 - tNorm) * 0.038;
    const radialScale = 1.0 + diagFold * 5.2;
    pos.setXYZ(i, x * radialScale, y - frontVDrop, z * radialScale);
  }
  geo.computeVertexNormals();
  return geo;
}

/**
 * Smooth, organic, ergonomically contoured commuter backpack (ZERO polygonal capsules!):
 * Sculpted teardrop fabric body with gravity belly & curved back, rounded front zippered pocket,
 * curved fabric top grab handle, and dual padded shoulder straps wrapping forward over the coat!
 */
function createSculptedBackpackGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];

  // 1. Main sculpted teardrop pack body (32 radial x 16 vertical rings — ultra-smooth curves!)
  const bodyGeo = new THREE.SphereGeometry(1, 32, 16);
  const bPos = bodyGeo.attributes.position;
  for (let i = 0; i < bPos.count; i++) {
    const nx = bPos.getX(i);
    const ny = bPos.getY(i); // -1 bottom .. +1 top
    const nz = bPos.getZ(i); // +1 toward coat back, -1 outward rear of pack

    // Teardrop silhouette: fuller & wider near the base (gravity sag), smoothly tapered dome at top
    const tUp = (ny + 1) * 0.5; // 0 bottom .. 1 top
    const widthProfile = 0.146 * (1.06 - Math.pow(tUp, 1.55) * 0.28 + Math.sin(tUp * Math.PI) * 0.08);
    const depthProfile = 0.094 * (1.12 - Math.pow(tUp, 1.4) * 0.34 + Math.sin(tUp * Math.PI) * 0.1);
    const heightHalf = 0.195;

    // Soft squircle cross-section (gently rounded edges like real canvas/nylon fabric, not a round egg!)
    const sqX = Math.sign(nx) * Math.pow(Math.abs(nx), 0.84);
    let sqZ = Math.sign(nz) * Math.pow(Math.abs(nz), 0.84);

    // Ergonomically flatten & gently curve the inner back panel (+Z) so it hugs the wearer's coat!
    if (sqZ > 0) {
      sqZ *= 0.42;
      sqZ -= (1 - Math.abs(sqX)) * 0.06;
    }

    // Subtle fabric crease around upper zipper gusset & soft bottom gravity bulge
    const zipSeam = Math.exp(-Math.pow((tUp - 0.72) * 14.0, 2)) * (sqZ < -0.2 ? -0.004 : 0);
    const px = sqX * widthProfile;
    const py = ny * heightHalf - (1 - tUp) * Math.max(0, -sqZ) * 0.016;
    const pz = sqZ * depthProfile + zipSeam;
    bPos.setXYZ(i, px, py, pz);
  }
  bodyGeo.computeVertexNormals();
  parts.push(bodyGeo);

  // 2. Smooth contoured lower-front zippered pouch pocket (24x10 smooth mesh)
  const pocketGeo = new THREE.SphereGeometry(1, 24, 10);
  const pPos = pocketGeo.attributes.position;
  for (let i = 0; i < pPos.count; i++) {
    const nx = pPos.getX(i);
    const ny = pPos.getY(i);
    const nz = pPos.getZ(i);
    const sqX = Math.sign(nx) * Math.pow(Math.abs(nx), 0.78);
    const sqY = Math.sign(ny) * Math.pow(Math.abs(ny), 0.78);
    const sqZ = nz > 0 ? nz * 0.25 : -Math.pow(Math.abs(nz), 0.82);
    pPos.setXYZ(i, sqX * 0.114, sqY * 0.082 - 0.072, sqZ * 0.044 - 0.086);
  }
  pocketGeo.computeVertexNormals();
  parts.push(pocketGeo);

  // 3. Curved woven top grab loop
  const handleCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.044, 0.172, 0.006),
    new THREE.Vector3(-0.026, 0.228, 0.012),
    new THREE.Vector3(0.026, 0.228, 0.012),
    new THREE.Vector3(0.044, 0.172, 0.006),
  ]);
  parts.push(new THREE.TubeGeometry(handleCurve, 18, 0.0085, 8, false));

  // 4. Dual smooth contoured padded shoulder straps arcing over the shoulders and down around sides!
  for (const sx of [-1, 1]) {
    const strapCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(sx * 0.068, 0.165, 0.028),
      new THREE.Vector3(sx * 0.128, 0.185, 0.095),
      new THREE.Vector3(sx * 0.148, 0.105, 0.175),
      new THREE.Vector3(sx * 0.156, -0.055, 0.168),
      new THREE.Vector3(sx * 0.148, -0.155, 0.072),
      new THREE.Vector3(sx * 0.112, -0.148, 0.012),
    ]);
    const strapGeo = new THREE.TubeGeometry(strapCurve, 24, 0.016, 8, false);
    // Slightly flatten strap cross-section along X/Z for a realistic webbing/padded strap look
    strapGeo.computeVertexNormals();
    parts.push(strapGeo);
  }

  return mergeStaticGeometries(parts, false);
}

/** Short, anatomically proportional neck tucked naturally into the collar & trapezius */
function createNeckGeometry(): THREE.BufferGeometry {
  return buildDrapedLoft(
    [
      { y: -0.032, rx: 0.082, rz: 0.072, zShift: -0.006 },
      { y: 0.006, rx: 0.062, rz: 0.06, zShift: -0.003 },
      { y: 0.042, rx: 0.056, rz: 0.057, zShift: 0.0 },
      { y: 0.078, rx: 0.057, rz: 0.06, zShift: 0.003 },
    ],
    20
  );
}

/** Draped torso for high-visibility uniform vests & instanced street pedestrians (with wide overlapping shoulders!) */
function createTorsoGeometry(build: HumanBuildType, wideShoulders = false): THREE.BufferGeometry {
  const shBoost = wideShoulders ? 0.038 : 0.0;
  if (build === 'slender_female') {
    return buildDrapedLoft(
      [
        { y: -0.04, rx: 0.146, rz: 0.11, zShift: -0.004, foldAmp: 0.034, foldFreq: 7, creaseAmp: 0.012, windWeight: 0.14 },
        { y: 0.07, rx: 0.132, rz: 0.098, zShift: -0.005, foldAmp: 0.028, foldFreq: 7, creaseAmp: 0.016, windWeight: 0.06 },
        { y: 0.16, rx: 0.144, rz: 0.108, frontBulge: 0.024, zShift: 0.004, foldAmp: 0.024, foldFreq: 6, creaseAmp: 0.012 },
        { y: 0.25, rx: 0.16, rz: 0.116, frontBulge: 0.036, backBulge: 0.01, foldAmp: 0.018, foldFreq: 5 },
        { y: 0.34, rx: 0.184 + shBoost, rz: 0.112, frontBulge: 0.016, backBulge: 0.014, foldAmp: 0.016, foldFreq: 5 },
        { y: 0.415, rx: 0.182 + shBoost, rz: 0.104, zShift: -0.002, foldAmp: 0.014, foldFreq: 4 },
        { y: 0.46, rx: 0.122, rz: 0.086, zShift: -0.003 },
        { y: 0.485, rx: 0.082, rz: 0.074, zShift: -0.004 },
      ],
      26,
      0.5
    );
  }
  if (build === 'stocky_heavy') {
    return buildDrapedLoft(
      [
        { y: -0.04, rx: 0.204, rz: 0.158, frontBulge: 0.018, foldAmp: 0.032, foldFreq: 7, creaseAmp: 0.014, windWeight: 0.14 },
        { y: 0.08, rx: 0.205, rz: 0.16, frontBulge: 0.026, foldAmp: 0.028, foldFreq: 6, creaseAmp: 0.016, windWeight: 0.06 },
        { y: 0.19, rx: 0.214, rz: 0.162, frontBulge: 0.024, backBulge: 0.014, foldAmp: 0.024, foldFreq: 6 },
        { y: 0.3, rx: 0.226, rz: 0.154, frontBulge: 0.018, backBulge: 0.016, foldAmp: 0.018, foldFreq: 5 },
        { y: 0.39, rx: 0.234 + shBoost, rz: 0.142, backBulge: 0.014, foldAmp: 0.016, foldFreq: 5 },
        { y: 0.455, rx: 0.202 + shBoost, rz: 0.12 },
        { y: 0.495, rx: 0.132, rz: 0.094 },
        { y: 0.52, rx: 0.09, rz: 0.082 },
      ],
      26,
      1.3
    );
  }
  if (build === 'tall_lean') {
    return buildDrapedLoft(
      [
        { y: -0.04, rx: 0.152, rz: 0.112, foldAmp: 0.034, foldFreq: 7, creaseAmp: 0.014, windWeight: 0.14 },
        { y: 0.09, rx: 0.146, rz: 0.106, zShift: -0.004, foldAmp: 0.028, foldFreq: 7, creaseAmp: 0.015, windWeight: 0.06 },
        { y: 0.21, rx: 0.166, rz: 0.118, frontBulge: 0.014, backBulge: 0.01, foldAmp: 0.022, foldFreq: 6 },
        { y: 0.33, rx: 0.194, rz: 0.122, frontBulge: 0.018, backBulge: 0.014, foldAmp: 0.018, foldFreq: 5 },
        { y: 0.42, rx: 0.204 + shBoost, rz: 0.116, foldAmp: 0.015, foldFreq: 5 },
        { y: 0.485, rx: 0.172 + shBoost, rz: 0.102 },
        { y: 0.525, rx: 0.114, rz: 0.084 },
        { y: 0.55, rx: 0.08, rz: 0.074 },
      ],
      26,
      2.1
    );
  }
  return buildDrapedLoft(
    [
      { y: -0.04, rx: 0.168, rz: 0.124, zShift: -0.003, foldAmp: 0.032, foldFreq: 7, creaseAmp: 0.014, windWeight: 0.14 },
      { y: 0.08, rx: 0.162, rz: 0.118, zShift: -0.004, foldAmp: 0.028, foldFreq: 7, creaseAmp: 0.016, windWeight: 0.06 },
      { y: 0.19, rx: 0.184, rz: 0.13, frontBulge: 0.018, backBulge: 0.01, foldAmp: 0.022, foldFreq: 6 },
      { y: 0.3, rx: 0.21, rz: 0.138, frontBulge: 0.024, backBulge: 0.016, foldAmp: 0.018, foldFreq: 5 },
      { y: 0.39, rx: 0.222 + shBoost, rz: 0.13, backBulge: 0.016, foldAmp: 0.016, foldFreq: 5 },
      { y: 0.455, rx: 0.192 + shBoost, rz: 0.114 },
      { y: 0.495, rx: 0.126, rz: 0.09 },
      { y: 0.52, rx: 0.088, rz: 0.078 },
    ],
    26,
    0.0
  );
}

function createPelvisGeometry(build: HumanBuildType): THREE.BufferGeometry {
  const hipRx =
    build === 'slender_female'
      ? 0.178
      : build === 'stocky_heavy'
      ? 0.2
      : build === 'tall_lean'
      ? 0.152
      : 0.168;
  const hipRz =
    build === 'slender_female'
      ? 0.126
      : build === 'stocky_heavy'
      ? 0.152
      : 0.124;
  const waistRx =
    build === 'slender_female'
      ? 0.136
      : build === 'stocky_heavy'
      ? 0.194
      : build === 'tall_lean'
      ? 0.146
      : 0.16;

  return buildDrapedLoft(
    [
      { y: -0.13, rx: hipRx * 0.92, rz: hipRz * 0.92, backBulge: 0.016, foldAmp: 0.028, foldFreq: 6 },
      { y: -0.02, rx: hipRx, rz: hipRz, backBulge: 0.026, foldAmp: 0.022, foldFreq: 6 },
      { y: 0.06, rx: (hipRx + waistRx) * 0.52, rz: hipRz * 0.94, backBulge: 0.012, foldAmp: 0.02, foldFreq: 6 },
      { y: 0.13, rx: waistRx, rz: hipRz * 0.88, foldAmp: 0.018, foldFreq: 6 },
    ],
    22
  );
}

/** Flowing multi-pleat wind-animated lower coat skirt with full GPU cloth-wave wind weights! */
function createCoatSkirtGeometry(length: number, widthScale: number): THREE.BufferGeometry {
  return buildDrapedLoft(
    [
      { y: -length, rx: 0.258 * widthScale, rz: 0.194 * widthScale, backBulge: 0.032, foldAmp: 0.088, foldFreq: 9, windWeight: 1.0 },
      { y: -length * 0.74, rx: 0.236 * widthScale, rz: 0.176 * widthScale, backBulge: 0.026, foldAmp: 0.072, foldFreq: 9, windWeight: 0.72 },
      { y: -length * 0.45, rx: 0.212 * widthScale, rz: 0.158 * widthScale, backBulge: 0.018, foldAmp: 0.05, foldFreq: 8, windWeight: 0.42 },
      { y: -length * 0.18, rx: 0.188 * widthScale, rz: 0.14 * widthScale, backBulge: 0.012, foldAmp: 0.03, foldFreq: 7, windWeight: 0.16 },
      { y: 0.06, rx: 0.172 * widthScale, rz: 0.13 * widthScale, foldAmp: 0.014, foldFreq: 6, windWeight: 0.0 },
    ],
    24,
    0.4
  );
}

/** Flowing open front coat lapel/flap panel with live GPU wind ripple + natural shoulder curve! */
function createJacketFlapGeometry(sideSign: -1 | 1): THREE.BufferGeometry {
  const geo = new THREE.PlaneGeometry(0.136, 0.46, 6, 14);
  const pos = geo.attributes.position;
  const winds = new Float32Array(pos.count);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const tDown = THREE.MathUtils.clamp(0.5 - y / 0.46, 0, 1); // 0 at chest, 1 at bottom flap tip
    const curveZ = -Math.pow((x * sideSign + 0.055) * 4.2, 2) * 0.009;
    const rippleZ = Math.sin(tDown * Math.PI * 3.2 + sideSign) * 0.008 * tDown;
    pos.setXYZ(i, x, y - 0.23, curveZ + rippleZ);
    winds[i] = Math.pow(tDown, 1.2) * 0.95;
  }
  geo.setAttribute('aClothWind', new THREE.BufferAttribute(winds, 1));
  geo.computeVertexNormals();
  return geo;
}

/**
 * Generous overlapping draped fabric sleeve / trouser leg for outdoor instanced pedestrians:
 * Extends cleanly PAST both top & bottom joint pivots with rounded cloth caps & loose cuffs
 * so elbows, shoulders, hips, and knees NEVER look like separated sticks or ball joints!
 */
function createOverlappingDrapedLimbGeometry(
  length: number,
  topR: number,
  midR: number,
  botR: number,
  backCurve = 0,
  radialSegs = 16,
  isSleeve = false
): THREE.BufferGeometry {
  const foldA = isSleeve ? 0.062 : 0.05;
  const topOver = isSleeve ? 0.058 : 0.065;
  const botOver = isSleeve ? 0.048 : 0.055;
  return buildDrapedLoft(
    [
      { y: -length - botOver, rx: botR * 0.88, rz: botR * 0.9, foldAmp: foldA * 0.9, foldFreq: 6, windWeight: 0.32 },
      { y: -length - botOver * 0.35, rx: botR * 1.12, rz: botR * 1.14, foldAmp: foldA * 1.25, foldFreq: 6, creaseAmp: 0.025, windWeight: 0.28 },
      { y: -length * 0.78, rx: midR * 1.02, rz: midR * 1.05, backBulge: backCurve * 0.65, foldAmp: foldA, foldFreq: 5, creaseAmp: 0.02, windWeight: 0.18 },
      { y: -length * 0.46, rx: midR * 1.1, rz: midR * 1.12, backBulge: backCurve, foldAmp: foldA * 0.95, foldFreq: 5, creaseAmp: 0.02, windWeight: 0.12 },
      { y: -length * 0.14, rx: topR * 1.08, rz: topR * 1.1, foldAmp: foldA * 0.72, foldFreq: 5, windWeight: 0.05 },
      { y: topOver * 0.45, rx: topR * 1.06, rz: topR * 1.06, foldAmp: foldA * 0.45, foldFreq: 4, windWeight: 0.02 },
      { y: topOver, rx: topR * 0.72, rz: topR * 0.72, foldAmp: foldA * 0.25, foldFreq: 4, windWeight: 0.0 },
    ],
    radialSegs,
    isSleeve ? 1.1 : 2.4
  );
}

function createSculptedShoeGeometry(): THREE.BufferGeometry {
  return buildDrapedLoft(
    [
      { y: 0.0, rx: 0.048, rz: 0.122, zShift: 0.036 },
      { y: 0.026, rx: 0.053, rz: 0.128, zShift: 0.044 },
      { y: 0.056, rx: 0.049, rz: 0.106, zShift: 0.028 },
      { y: 0.09, rx: 0.045, rz: 0.065, zShift: 0.002 },
      { y: 0.118, rx: 0.048, rz: 0.054, zShift: -0.004 },
    ],
    18
  );
}

/** Merge static BufferGeometries into one draw call (preserving position, normal, uv & optional aClothWind) */
function mergeStaticGeometries(geos: THREE.BufferGeometry[], includeWind = false): THREE.BufferGeometry {
  let totalVerts = 0;
  let totalIndices = 0;
  for (let g = 0; g < geos.length; g++) {
    totalVerts += geos[g].attributes.position.count;
    totalIndices += geos[g].index ? geos[g].index!.count : geos[g].attributes.position.count;
  }

  const positions = new Float32Array(totalVerts * 3);
  const normals = new Float32Array(totalVerts * 3);
  const uvs = new Float32Array(totalVerts * 2);
  const winds = includeWind ? new Float32Array(totalVerts) : null;
  const indices = new Uint32Array(totalIndices);

  let vOff = 0;
  let iOff = 0;
  for (let g = 0; g < geos.length; g++) {
    const geo = geos[g];
    if (!geo.attributes.normal) geo.computeVertexNormals();
    const pos = geo.attributes.position;
    const norm = geo.attributes.normal;
    const uv = geo.attributes.uv;
    const wAttr = geo.attributes.aClothWind;
    const vc = pos.count;

    for (let i = 0; i < vc; i++) {
      const vi = vOff + i;
      positions[vi * 3] = pos.getX(i);
      positions[vi * 3 + 1] = pos.getY(i);
      positions[vi * 3 + 2] = pos.getZ(i);
      normals[vi * 3] = norm ? norm.getX(i) : 0;
      normals[vi * 3 + 1] = norm ? norm.getY(i) : 1;
      normals[vi * 3 + 2] = norm ? norm.getZ(i) : 0;
      uvs[vi * 2] = uv ? uv.getX(i) : 0;
      uvs[vi * 2 + 1] = uv ? uv.getY(i) : 0;
      if (winds) {
        winds[vi] = wAttr ? wAttr.getX(i) : 0;
      }
    }

    if (geo.index) {
      const idx = geo.index;
      for (let k = 0; k < idx.count; k++) {
        indices[iOff++] = idx.getX(k) + vOff;
      }
    } else {
      for (let k = 0; k < vc; k++) {
        indices[iOff++] = vOff + k;
      }
    }
    vOff += vc;
  }

  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  out.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  out.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  if (winds) {
    out.setAttribute('aClothWind', new THREE.BufferAttribute(winds, 1));
  }
  out.setIndex(new THREE.BufferAttribute(indices, 1));
  return out;
}

// =========================================================================
// PROCEDURAL GLOSSY 3D EYEBALL MATERIALS (Untinted crisp white sclera + striated iris!)
// =========================================================================
const EYE_IRIS_PALETTE: [string, string, string][] = [
  ['#426c94', '#7ea8cc', '#c8b478'], // steel blue
  ['#5d6e3e', '#8aa05e', '#c99c52'], // emerald hazel
  ['#5c3a1e', '#8c5e34', '#c28c4e'], // warm amber-brown
  ['#301e12', '#523420', '#7a5234'], // deep espresso
  ['#4e6662', '#7c9690', '#b8b288'], // slate grey-green
];
const cachedEyeMaterials: THREE.MeshPhysicalMaterial[] = [];

function getGlossyEyeMaterial(colorIdx: number): THREE.MeshPhysicalMaterial {
  const idx = ((colorIdx % EYE_IRIS_PALETTE.length) + EYE_IRIS_PALETTE.length) % EYE_IRIS_PALETTE.length;
  if (cachedEyeMaterials[idx]) return cachedEyeMaterials[idx];

  const [outerCol, innerCol, fleckCol] = EYE_IRIS_PALETTE[idx];
  const cv = document.createElement('canvas');
  cv.width = 256;
  cv.height = 256;
  const ctx = cv.getContext('2d')!;

  // Moist warm-white untinted sclera with subtle natural periphery shading
  const sclGrad = ctx.createRadialGradient(128, 128, 22, 128, 128, 128);
  sclGrad.addColorStop(0, '#fbfaf7');
  sclGrad.addColorStop(0.55, '#f2eee8');
  sclGrad.addColorStop(0.85, '#e2d2ca');
  sclGrad.addColorStop(1.0, '#cfaea6');
  ctx.fillStyle = sclGrad;
  ctx.fillRect(0, 0, 256, 256);

  // Subtle sclera micro-vessels near corners
  ctx.strokeStyle = 'rgba(182, 86, 82, 0.14)';
  ctx.lineWidth = 1.1;
  for (let v = 0; v < 12; v++) {
    const side = v % 2 === 0 ? -1 : 1;
    const yOff = 104 + ((v * 11) % 48);
    ctx.beginPath();
    ctx.moveTo(128 + side * 124, yOff);
    ctx.quadraticCurveTo(128 + side * 86, yOff + (v % 3 - 1) * 7, 128 + side * 52, 128 + (v % 5 - 2) * 6);
    ctx.stroke();
  }

  // Iris sits squarely at (128, 128) -> maps to +Z cornea front!
  const irisR = 35;
  // Crisp dark limbal ring
  ctx.fillStyle = '#14171c';
  ctx.beginPath();
  ctx.arc(128, 128, irisR + 3, 0, Math.PI * 2);
  ctx.fill();

  const irisGrad = ctx.createRadialGradient(128, 128, 9, 128, 128, irisR);
  irisGrad.addColorStop(0, fleckCol);
  irisGrad.addColorStop(0.32, innerCol);
  irisGrad.addColorStop(0.82, outerCol);
  irisGrad.addColorStop(1, '#12161c');
  ctx.fillStyle = irisGrad;
  ctx.beginPath();
  ctx.arc(128, 128, irisR, 0, Math.PI * 2);
  ctx.fill();

  // Radial iris stroma fibers for close-up photographic realism
  for (let f = 0; f < 56; f++) {
    const a = (f / 56) * Math.PI * 2;
    ctx.strokeStyle = f % 3 === 0 ? 'rgba(255,244,218,0.28)' : 'rgba(12,14,18,0.26)';
    ctx.lineWidth = f % 4 === 0 ? 1.5 : 0.9;
    ctx.beginPath();
    ctx.moveTo(128 + Math.cos(a) * 11, 128 + Math.sin(a) * 11);
    ctx.lineTo(128 + Math.cos(a) * (irisR - 2), 128 + Math.sin(a) * (irisR - 2));
    ctx.stroke();
  }

  // Jet-black pupil
  ctx.fillStyle = '#040507';
  ctx.beginPath();
  ctx.arc(128, 128, 13.5, 0, Math.PI * 2);
  ctx.fill();

  // Crisp moist corneal specular catchlight
  ctx.fillStyle = 'rgba(255, 255, 255, 0.92)';
  ctx.beginPath();
  ctx.arc(120, 118, 4.4, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(220, 238, 255, 0.55)';
  ctx.beginPath();
  ctx.arc(136, 135, 2.2, 0, Math.PI * 2);
  ctx.fill();

  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;

  const mat = new THREE.MeshPhysicalMaterial({
    color: '#ffffff',
    map: tex,
    roughness: 0.04,
    metalness: 0.0,
    clearcoat: 1.0,
    clearcoatRoughness: 0.02,
    envMapIntensity: 1.45,
  });
  cachedEyeMaterials[idx] = mat;
  return mat;
}

type HandGripMode = 'relaxed' | 'phone' | 'newspaper' | 'cigarette';

/**
 * Anatomically sculpted human hand geometry (true anatomical neutral orientation!):
 * - Wrist enters from +Y (y=+0.028 tucked inside skinned sleeve cuff -> ZERO wrist gap!)
 * - Inner palm faces INWARD (-sideSign * X), dorsum faces OUTWARD (+sideSign * X)
 * - Thumb sits on the FRONT (+Z) side (points UP toward face when elbow bends!)
 * - 4 fingers line up Index (+Z) -> Pinky (-Z) and curl INWARD toward the palm!
 * - Dedicated ergonomic grip modes ('relaxed', 'phone', 'newspaper', 'cigarette') so props NEVER clip!
 */
function buildSculptedHandGeometries(
  sideSign: -1 | 1,
  gripMode: HandGripMode = 'relaxed'
): { skin: THREE.BufferGeometry; nails: THREE.BufferGeometry } {
  const skinParts: THREE.BufferGeometry[] = [];
  const nailParts: THREE.BufferGeometry[] = [];

  // 1. Continuous wrist-to-palm anatomical loft (thin in X, wide along Z from pinky to index!)
  const palmLoft = buildDrapedLoft(
    [
      { y: -0.084, rx: 0.0115, rz: 0.035, xShift: -sideSign * 0.002, zShift: 0.002 }, // knuckle ridge
      { y: -0.062, rx: 0.0145, rz: 0.039, xShift: -sideSign * 0.002, zShift: 0.002 },
      { y: -0.035, rx: 0.0165, rz: 0.037, xShift: -sideSign * 0.001, zShift: 0.003 }, // palm body
      { y: -0.012, rx: 0.018, rz: 0.031, zShift: 0.0 }, // heel of hand
      { y: 0.006, rx: 0.0205, rz: 0.0265, zShift: 0.0 }, // carpal wrist
      { y: 0.028, rx: 0.0245, rz: 0.0295, zShift: 0.0 }, // tucked seamlessly inside sleeve cuff!
    ],
    18
  );
  skinParts.push(palmLoft);

  // Subtle thenar (thumb-base) muscle pad on the inner-front palm
  const thenarPad = new THREE.SphereGeometry(0.0175, 10, 8);
  thenarPad.scale(0.68, 1.32, 0.92);
  thenarPad.translate(-sideSign * 0.01, -0.036, 0.022);
  skinParts.push(thenarPad);

  // Helper to append a 2-segment finger curling INWARD (-sideSign * X) with dorsal fingernail on (+sideSign * X)
  const addCurvedFinger = (
    baseX: number,
    baseY: number,
    baseZ: number,
    rBase: number,
    len1: number,
    len2: number,
    curl1: number, // positive curls INWARD toward palm (-sideSign * X)!
    curl2: number,
    splayX: number, // tilt forward (+Z) or back (-Z) along hand width
    yawY = 0
  ) => {
    const qBase = new THREE.Quaternion().setFromEuler(
      new THREE.Euler(splayX, yawY, -sideSign * curl1, 'YXZ')
    );
    const dir1 = new THREE.Vector3(0, -1, 0).applyQuaternion(qBase);
    const midPos = new THREE.Vector3(baseX, baseY, baseZ).addScaledVector(dir1, len1);

    // Subtle MCP knuckle mound
    const mcp = new THREE.SphereGeometry(rBase * 1.06, 8, 6);
    mcp.translate(baseX, baseY, baseZ);
    skinParts.push(mcp);

    // Proximal phalanx
    const seg1 = new THREE.CapsuleGeometry(rBase * 0.94, Math.max(0.007, len1 - rBase * 0.55), 4, 8);
    seg1.applyQuaternion(qBase);
    seg1.translate(
      baseX + dir1.x * len1 * 0.5,
      baseY + dir1.y * len1 * 0.5,
      baseZ + dir1.z * len1 * 0.5
    );
    skinParts.push(seg1);

    // Middle + distal phalanx curled cleanly inward
    const qDist = new THREE.Quaternion().setFromEuler(
      new THREE.Euler(splayX * 0.55, yawY, -sideSign * (curl1 + curl2), 'YXZ')
    );
    const dir2 = new THREE.Vector3(0, -1, 0).applyQuaternion(qDist);
    const seg2 = new THREE.CapsuleGeometry(rBase * 0.8, Math.max(0.007, len2 - rBase * 0.48), 4, 8);
    seg2.applyQuaternion(qDist);
    seg2.translate(
      midPos.x + dir2.x * len2 * 0.5,
      midPos.y + dir2.y * len2 * 0.5,
      midPos.z + dir2.z * len2 * 0.5
    );
    skinParts.push(seg2);

    // Glossy dorsal fingernail on the OUTER (+sideSign * X) face of the fingertip!
    const dorsalN = new THREE.Vector3(sideSign, 0, 0).applyQuaternion(qDist);
    const tipPos = midPos.clone().addScaledVector(dir2, len2 * 0.85);
    const nail = new THREE.SphereGeometry(rBase * 0.72, 6, 5);
    nail.scale(0.24, 1.25, 0.82);
    nail.applyQuaternion(qDist);
    nail.translate(
      tipPos.x + dorsalN.x * rBase * 0.68,
      tipPos.y + dorsalN.y * rBase * 0.68,
      tipPos.z + dorsalN.z * rBase * 0.68
    );
    nailParts.push(nail);
  };

  if (gripMode === 'phone') {
    // True ergonomic smartphone portrait grip:
    // Phone width (0.068m) spans y = -0.042..-0.110 across the palm; phone height (0.136m) spans z = -0.052..+0.084!
    // Phone back sits flat on palm (x = -0.016), glowing screen faces -X (x = -0.025) toward the eyes!
    // All 4 fingers stay flat BEHIND the phone back and hook their distal tips around the y = -0.110 side bezel!
    const phoneFingers: [number, number, number, number, number, number, number, number][] = [
      // [baseZ, baseY, r, len1, len2, curl1, curl2, splayX]
      [0.026, -0.082, 0.0076, 0.033, 0.03, 0.06, 1.08, 0.04],   // Index bracing upper-back & hooking side bezel
      [0.008, -0.086, 0.0079, 0.032, 0.031, 0.06, 1.12, 0.0],   // Middle hooking side bezel
      [-0.01, -0.084, 0.0074, 0.032, 0.03, 0.08, 1.14, -0.03],  // Ring hooking side bezel
      [-0.026, -0.078, 0.0064, 0.03, 0.026, 0.14, 1.12, -0.08], // Pinky cradling lower-back edge
    ];
    for (let f = 0; f < phoneFingers.length; f++) {
      const [bz, by, r, l1, l2, c1, c2, sx] = phoneFingers[f];
      addCurvedFinger(-sideSign * 0.002, by, bz, r, l1, l2, c1, c2, sx, 0);
    }
    // Thumb rests lightly along the near (y = -0.042) bezel edge — clear of screen!
    addCurvedFinger(
      -sideSign * 0.015,
      -0.038,
      0.03,
      0.0086,
      0.026,
      0.022,
      0.48,
      0.22,
      -0.38,
      sideSign * 0.22
    );
  } else if (gripMode === 'newspaper') {
    // Classic pinch grip: 4 fingers curled smoothly behind page edge, thumb pressing flat on front margin!
    const paperFingers: [number, number, number, number, number, number, number][] = [
      [0.026, -0.082, 0.0076, 0.036, 0.035, 0.36, 0.68],
      [0.008, -0.086, 0.0079, 0.039, 0.038, 0.4, 0.72],
      [-0.01, -0.084, 0.0074, 0.036, 0.035, 0.46, 0.76],
      [-0.026, -0.078, 0.0064, 0.028, 0.028, 0.52, 0.8],
    ];
    for (let f = 0; f < paperFingers.length; f++) {
      const [bz, by, r, l1, l2, c1, c2] = paperFingers[f];
      addCurvedFinger(-sideSign * 0.003, by, bz, r, l1, l2, c1, c2, (1.4 - f) * 0.03, 0);
    }
    // Opposed thumb pinching the front edge of the newspaper!
    addCurvedFinger(
      -sideSign * 0.014,
      -0.046,
      0.032,
      0.0088,
      0.028,
      0.025,
      0.56,
      0.22,
      -0.38,
      sideSign * 0.18
    );
  } else if (gripMode === 'cigarette') {
    // Classic 2-finger V-grip: Index & Middle extend slightly splayed holding filter; Ring & Pinky curl into palm!
    addCurvedFinger(-sideSign * 0.003, -0.082, 0.027, 0.0076, 0.036, 0.036, 0.08, 0.16, 0.11, 0);  // Index
    addCurvedFinger(-sideSign * 0.003, -0.086, 0.007, 0.0079, 0.04, 0.04, 0.1, 0.18, -0.08, 0);    // Middle
    addCurvedFinger(-sideSign * 0.003, -0.084, -0.011, 0.0074, 0.036, 0.035, 0.62, 0.92, -0.04, 0); // Ring curled
    addCurvedFinger(-sideSign * 0.003, -0.078, -0.027, 0.0064, 0.028, 0.028, 0.72, 0.96, -0.06, 0); // Pinky curled
    // Thumb resting casually against curled ring finger
    addCurvedFinger(
      -sideSign * 0.014,
      -0.045,
      0.03,
      0.0088,
      0.028,
      0.024,
      0.66,
      0.34,
      -0.44,
      sideSign * 0.25
    );
  } else {
    // Natural relaxed resting hand (palm facing inward, progressive gentle finger curl)
    const relaxedFingers: [number, number, number, number, number, number, number][] = [
      [0.026, -0.082, 0.0077, 0.036, 0.036, 0.16, 0.28], // Index
      [0.008, -0.086, 0.008, 0.04, 0.04, 0.2, 0.34],     // Middle
      [-0.01, -0.084, 0.0075, 0.037, 0.036, 0.24, 0.4],  // Ring
      [-0.026, -0.078, 0.0064, 0.029, 0.028, 0.28, 0.46], // Pinky
    ];
    for (let f = 0; f < relaxedFingers.length; f++) {
      const [bz, by, r, l1, l2, c1, c2] = relaxedFingers[f];
      const splay = (1.4 - f) * 0.042;
      addCurvedFinger(-sideSign * 0.003, by, bz, r, l1, l2, c1, c2, splay, 0);
    }
    // Natural relaxed thumb on the front (+Z) side curving gently inward
    addCurvedFinger(
      -sideSign * 0.013,
      -0.044,
      0.031,
      0.0088,
      0.028,
      0.025,
      0.36,
      0.24,
      -0.42,
      sideSign * 0.2
    );
  }

  return {
    skin: mergeStaticGeometries(skinParts, false),
    nails: mergeStaticGeometries(nailParts, false),
  };
}

/** Streamlined sculpted hand for 314 outdoor instanced pedestrians (anatomical palm-inward + thumb-forward!) */
function buildInstancedHandGeometry(sideSign: -1 | 1 = 1): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const palm = buildDrapedLoft(
    [
      { y: -0.084, rx: 0.012, rz: 0.034, xShift: -sideSign * 0.002 },
      { y: -0.042, rx: 0.016, rz: 0.037, xShift: -sideSign * 0.001 },
      { y: 0.0, rx: 0.021, rz: 0.027 },
      { y: 0.028, rx: 0.025, rz: 0.03 },
    ],
    10
  );
  parts.push(palm);
  for (let f = 0; f < 4; f++) {
    const fg = new THREE.CapsuleGeometry(0.0072, 0.054, 3, 6);
    fg.rotateZ(-sideSign * (0.28 + f * 0.07));
    fg.translate(-sideSign * 0.014, -0.112 + Math.abs(f - 1.3) * 0.005, 0.024 - f * 0.016);
    parts.push(fg);
  }
  const thumb = new THREE.CapsuleGeometry(0.0082, 0.036, 3, 6);
  thumb.rotateX(-0.42);
  thumb.rotateZ(-sideSign * 0.34);
  thumb.translate(-sideSign * 0.018, -0.068, 0.036);
  parts.push(thumb);
  return mergeStaticGeometries(parts, false);
}

/** High-resolution silky skull-hugging hair crown (38x22 smooth mesh with natural part & organic hairline!) */
function buildSmoothHairCrown(
  rxScale = 0.94,
  ryScale = 1.04,
  rzScale = 1.05,
  coverage = Math.PI * 0.58,
  partOffsetX = 0.018
): THREE.BufferGeometry {
  const geo = new THREE.SphereGeometry(0.098, 38, 22, 0, Math.PI * 2, 0, coverage);
  const pos = geo.attributes.position;
  const winds = new Float32Array(pos.count);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const az = Math.atan2(x, z);
    // Soft feathered organic forehead hairline (natural widow's peak & temple curve)
    const frontLift = z > 0.025 ? Math.pow(z / 0.098, 1.55) * 0.019 : 0;
    const templeCurve =
      z > 0.0 && Math.abs(x) > 0.04 ? Math.sin((Math.abs(x) / 0.098) * Math.PI) * 0.005 : 0;
    // Subtle natural hair part indentation along the crown top
    const partDip =
      y > 0.045
        ? Math.exp(-Math.pow((x - partOffsetX) * 44.0, 2)) *
          smoothstep(0.045, 0.088, y) *
          0.0046
        : 0;
    // Multi-frequency fine hair strand volume relief
    const strandWave =
      Math.sin(az * 22.0 + y * 24.0) * 0.0014 +
      Math.cos(az * 37.0 - y * 18.0) * 0.0008;
    const lowerT = THREE.MathUtils.clamp((0.03 - y) / 0.07, 0, 1);
    pos.setXYZ(
      i,
      x * rxScale * (1 + strandWave),
      y * ryScale + 0.102 + frontLift - templeCurve - partDip,
      z * rzScale * (1 + strandWave) - 0.007
    );
    winds[i] = lowerT * 0.06;
  }
  geo.setAttribute('aClothWind', new THREE.BufferAttribute(winds, 1));
  geo.computeVertexNormals();
  return geo;
}

/** High-subdivision silky, feather-tapered flowing hair lock (10x20 mesh — zero blocky card edges!) */
function buildFlowingHairRibbon(
  length: number,
  topW: number,
  botW: number,
  archZ: number,
  sweepX: number,
  windMax: number,
  wavePhase = 0
): THREE.BufferGeometry {
  const geo = new THREE.PlaneGeometry(1, length, 10, 20);
  const pos = geo.attributes.position;
  const winds = new Float32Array(pos.count);
  for (let i = 0; i < pos.count; i++) {
    const u = pos.getX(i); // -0.5 .. 0.5
    const y = pos.getY(i); // -length/2 .. +length/2
    const tDown = THREE.MathUtils.clamp(0.5 - y / length, 0, 1); // 0 at root -> 1 at tip
    // Smooth organic feather taper at the ends so tips narrow into delicate silky wisps (no rectangular corners!)
    const tipFeather = Math.pow(Math.max(0.04, 1.0 - Math.pow(tDown, 2.35)), 0.62);
    const w = THREE.MathUtils.lerp(topW, botW, Math.pow(tDown, 0.78)) * tipFeather;
    const sWaveX = Math.sin(tDown * Math.PI * 2.2 + wavePhase) * 0.0075 * Math.pow(tDown, 1.15);
    const x = u * w + sweepX * Math.pow(tDown, 1.32) + sWaveX;
    // Rounded 3D cross-section curvature + silky multi-strand wave relief
    const strandGroove = Math.sin(u * Math.PI * 7.0 + tDown * 4.5 + wavePhase) * 0.0018 * (1 - tDown * 0.4);
    const curveZ =
      -Math.pow(u * 2, 2) * (0.015 * (1 - tDown * 0.45)) +
      Math.sin(tDown * Math.PI) * archZ -
      tDown * 0.015;
    const softWave =
      Math.sin(tDown * Math.PI * 2.6 + u * 3.4 + wavePhase) * 0.0052 * Math.pow(tDown, 0.9);
    // Feather the outer edges slightly shorter than center like real layered hair strands
    const edgeFeatherY = Math.pow(Math.abs(u) * 2, 1.8) * 0.018 * Math.pow(tDown, 1.4);
    pos.setXYZ(i, x, -tDown * length + edgeFeatherY, curveZ + softWave + strandGroove);
    winds[i] = Math.pow(tDown, 1.25) * windMax;
  }
  geo.setAttribute('aClothWind', new THREE.BufferAttribute(winds, 1));
  geo.computeVertexNormals();
  return geo;
}

/** High-resolution silky flowing hair for 314 outdoor street pedestrians (smooth crown + multi-ring layered drape + feathered locks!) */
function buildInstancedFlowingHairGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  parts.push(buildSmoothHairCrown(0.95, 1.04, 1.05, Math.PI * 0.58, 0.016));

  // Smooth 26x8 flowing back drape with silky tapered tips & rich GPU wind waves
  const backDrape = buildDrapedLoft(
    [
      { y: -0.175, rx: 0.098, rz: 0.044, zShift: -0.056, foldAmp: 0.11, foldFreq: 11, creaseAmp: 0.032, windWeight: 1.0 },
      { y: -0.115, rx: 0.112, rz: 0.056, zShift: -0.048, foldAmp: 0.09, foldFreq: 10, creaseAmp: 0.026, windWeight: 0.72 },
      { y: -0.045, rx: 0.108, rz: 0.068, zShift: -0.036, foldAmp: 0.065, foldFreq: 9, creaseAmp: 0.02, windWeight: 0.44 },
      { y: 0.02, rx: 0.102, rz: 0.078, zShift: -0.024, foldAmp: 0.04, foldFreq: 8, windWeight: 0.18 },
      { y: 0.072, rx: 0.096, rz: 0.086, zShift: -0.015, foldAmp: 0.022, foldFreq: 7, windWeight: 0.05 },
      { y: 0.112, rx: 0.091, rz: 0.092, zShift: -0.009, windWeight: 0.0 },
    ],
    26
  );
  parts.push(backDrape);

  // Feathered face-framing side locks + windswept curtain bangs
  for (const sx of [-1, 1]) {
    const sideLock = buildFlowingHairRibbon(0.185, 0.056, 0.028, 0.014, sx * -0.015, 0.76, sx * 1.1);
    sideLock.rotateZ(sx * -0.06);
    sideLock.rotateY(sx * 1.18);
    sideLock.rotateX(0.05);
    sideLock.translate(sx * 0.086, 0.146, 0.022);
    parts.push(sideLock);

    const bang = buildFlowingHairRibbon(0.072, 0.058, 0.024, 0.015, sx * 0.024, 0.42, sx * 0.7);
    bang.rotateZ(sx * -0.15);
    bang.rotateY(sx * 0.34);
    bang.rotateX(-0.34);
    bang.translate(sx * 0.022, 0.178, 0.072);
    parts.push(bang);
  }

  return mergeStaticGeometries(parts, true);
}

/** Build silky, high-resolution, organically layered flowing hairstyles & transit uniform headwear */
function createHairOrHeadwear(
  style: HairStyleType,
  outfit: OutfitStyleType,
  hairMat: THREE.Material,
  hatMat: THREE.Material
): { group: THREE.Group; hairTailBone: THREE.Group | null } {
  const grp = new THREE.Group();
  let hairTailBone: THREE.Group | null = null;
  const zeroWind = () => 0;

  if (outfit === 'rail_engineer') {
    const helmet = new THREE.Mesh(
      new THREE.SphereGeometry(0.112, 28, 16, 0, Math.PI * 2, 0, Math.PI * 0.54),
      hatMat
    );
    helmet.scale.set(0.98, 1.02, 1.1);
    helmet.position.set(0, 0.125, -0.002);
    grp.add(helmet);

    const brim = new THREE.Mesh(new THREE.TorusGeometry(0.106, 0.012, 12, 28), hatMat);
    brim.rotation.x = Math.PI * 0.5;
    brim.scale.set(0.98, 1.12, 1.0);
    brim.position.set(0, 0.122, 0.005);
    grp.add(brim);

    const ridge = new THREE.Mesh(new THREE.CapsuleGeometry(0.016, 0.14, 8, 16), hatMat);
    ridge.rotation.x = Math.PI * 0.5;
    ridge.position.set(0, 0.222, -0.004);
    grp.add(ridge);
    return { group: grp, hairTailBone: null };
  }

  if (outfit === 'metro_worker' || outfit === 'transit_security') {
    const nape = new THREE.Mesh(tagClothWindAttr(new THREE.SphereGeometry(0.092, 22, 16), zeroWind), hairMat);
    nape.scale.set(0.94, 0.78, 0.72);
    nape.position.set(0, 0.08, -0.044);
    grp.add(nape);

    const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.114, 0.098, 0.072, 28), hatMat);
    crown.scale.set(0.96, 1, 1.08);
    crown.position.set(0, 0.178, -0.004);
    grp.add(crown);

    const topDome = new THREE.Mesh(
      new THREE.SphereGeometry(0.112, 24, 14, 0, Math.PI * 2, 0, Math.PI * 0.35),
      hatMat
    );
    topDome.scale.set(0.96, 0.55, 1.08);
    topDome.position.set(0, 0.198, -0.004);
    grp.add(topDome);

    const visorMat = new THREE.MeshStandardMaterial({ color: '#11151c', roughness: 0.2, metalness: 0.38 });
    const visor = new THREE.Mesh(
      new THREE.CylinderGeometry(0.094, 0.104, 0.012, 22, 1, false, -Math.PI * 0.38, Math.PI * 0.76),
      visorMat
    );
    visor.position.set(0, 0.138, 0.056);
    visor.rotation.x = 0.16;
    grp.add(visor);

    const emblemMat = new THREE.MeshStandardMaterial({
      color: outfit === 'metro_worker' ? '#e6b842' : '#cfd8e3',
      roughness: 0.25,
      metalness: 0.85,
    });
    const emblem = new THREE.Mesh(new THREE.SphereGeometry(0.014, 14, 12), emblemMat);
    emblem.scale.set(1, 1.2, 0.45);
    emblem.position.set(0, 0.178, 0.108);
    grp.add(emblem);
    return { group: grp, hairTailBone: null };
  }

  if (style === 'short_cropped' || style === 'side_part') {
    const partX = style === 'side_part' ? -0.036 : 0.012;
    grp.add(new THREE.Mesh(buildSmoothHairCrown(0.945, 1.04, 1.055, Math.PI * 0.58, partX), hairMat));

    hairTailBone = new THREE.Group();
    hairTailBone.position.set(0, 0.106, -0.018);
    grp.add(hairTailBone);

    // Smooth layered nape flow catching breeze at the collar
    const napeFlow = new THREE.Mesh(
      buildDrapedLoft(
        [
          { y: -0.105, rx: 0.084, rz: 0.046, zShift: -0.048, foldAmp: 0.085, foldFreq: 11, creaseAmp: 0.025, windWeight: 0.56 },
          { y: -0.068, rx: 0.092, rz: 0.058, zShift: -0.039, foldAmp: 0.068, foldFreq: 10, creaseAmp: 0.02, windWeight: 0.36 },
          { y: -0.028, rx: 0.094, rz: 0.070, zShift: -0.027, foldAmp: 0.046, foldFreq: 9, windWeight: 0.18 },
          { y: 0.008, rx: 0.092, rz: 0.079, zShift: -0.016, foldAmp: 0.024, foldFreq: 8, windWeight: 0.04 },
          { y: 0.032, rx: 0.089, rz: 0.084, zShift: -0.008, windWeight: 0.0 },
        ],
        28
      ),
      hairMat
    );
    hairTailBone.add(napeFlow);

    // Layered feathered windswept fringe across forehead
    const fringeMain = new THREE.Mesh(
      buildFlowingHairRibbon(0.082, 0.118, 0.064, 0.018, style === 'side_part' ? 0.036 : 0.018, 0.48, 0.4),
      hairMat
    );
    fringeMain.position.set(style === 'side_part' ? 0.012 : 0.0, 0.180, 0.071);
    fringeMain.rotation.set(-0.36, style === 'side_part' ? 0.24 : 0.08, 0.08);
    grp.add(fringeMain);

    const fringeUpper = new THREE.Mesh(
      buildFlowingHairRibbon(0.068, 0.078, 0.038, 0.022, style === 'side_part' ? 0.044 : -0.018, 0.56, 1.9),
      hairMat
    );
    fringeUpper.position.set(style === 'side_part' ? -0.012 : 0.016, 0.186, 0.068);
    fringeUpper.rotation.set(-0.32, style === 'side_part' ? 0.14 : -0.16, 0.04);
    grp.add(fringeUpper);

    // Soft feathered temple wisps framing the ears
    for (const sx of [-1, 1]) {
      const wisp = new THREE.Mesh(
        buildFlowingHairRibbon(0.094, 0.042, 0.018, 0.009, sx * -0.012, 0.42, sx * 1.2),
        hairMat
      );
      wisp.position.set(sx * 0.085, 0.140, 0.012);
      wisp.rotation.set(0.04, sx * 1.44, sx * -0.04);
      grp.add(wisp);
    }
  } else if (style === 'long_flowing') {
    // Silky, high-resolution, multi-layered flowing shoulder-to-back hair!
    grp.add(new THREE.Mesh(buildSmoothHairCrown(0.965, 1.055, 1.065, Math.PI * 0.6, 0.012), hairMat));

    hairTailBone = new THREE.Group();
    hairTailBone.position.set(0, 0.104, -0.022);
    grp.add(hairTailBone);

    // Smooth 32x10 inner curtain volume with tapered ends & silky folds
    const backCurtain = new THREE.Mesh(
      buildDrapedLoft(
        [
          { y: -0.37, rx: 0.108, rz: 0.038, zShift: -0.068, foldAmp: 0.135, foldFreq: 13, creaseAmp: 0.036, windWeight: 1.08 },
          { y: -0.31, rx: 0.128, rz: 0.048, zShift: -0.060, foldAmp: 0.115, foldFreq: 12, creaseAmp: 0.032, windWeight: 0.94 },
          { y: -0.24, rx: 0.128, rz: 0.056, zShift: -0.050, foldAmp: 0.095, foldFreq: 11, creaseAmp: 0.026, windWeight: 0.72 },
          { y: -0.17, rx: 0.122, rz: 0.064, zShift: -0.040, foldAmp: 0.075, foldFreq: 10, creaseAmp: 0.022, windWeight: 0.48 },
          { y: -0.10, rx: 0.112, rz: 0.072, zShift: -0.029, foldAmp: 0.054, foldFreq: 9, windWeight: 0.28 },
          { y: -0.04, rx: 0.102, rz: 0.080, zShift: -0.017, foldAmp: 0.034, foldFreq: 8, windWeight: 0.11 },
          { y: 0.015, rx: 0.095, rz: 0.086, zShift: -0.004, windWeight: 0.0 },
        ],
        32
      ),
      hairMat
    );
    hairTailBone.add(backCurtain);

    // Overlapping outer flowing silky back locks so silhouette breaks into genuine hair strands!
    for (let k = -2; k <= 2; k++) {
      const ang = Math.PI + k * 0.42;
      const lockLen = 0.34 - Math.abs(k) * 0.024;
      const outerLock = new THREE.Mesh(
        buildFlowingHairRibbon(lockLen, 0.068, 0.036, 0.022, k * 0.014, 1.02, k * 1.15),
        hairMat
      );
      outerLock.position.set(Math.sin(ang) * 0.086, 0.022, Math.cos(ang) * 0.078 - 0.014);
      outerLock.rotation.set(0.14, ang, k * 0.04);
      hairTailBone.add(outerLock);
    }

    // Layered face-framing flowing side curtains (inner + wispy outer locks) streaming in the breeze
    for (const sx of [-1, 1]) {
      const sideLock = new THREE.Mesh(
        buildFlowingHairRibbon(0.295, 0.070, 0.036, 0.018, sx * -0.016, 0.92, sx * 0.9),
        hairMat
      );
      sideLock.position.set(sx * 0.086, 0.148, 0.020);
      sideLock.rotation.set(0.06, sx * 1.24, sx * -0.05);
      grp.add(sideLock);

      const frontTendril = new THREE.Mesh(
        buildFlowingHairRibbon(0.215, 0.042, 0.018, 0.016, sx * -0.012, 0.88, sx * 2.4),
        hairMat
      );
      frontTendril.position.set(sx * 0.078, 0.156, 0.044);
      frontTendril.rotation.set(0.02, sx * 0.88, sx * -0.08);
      grp.add(frontTendril);
    }

    // Soft parted curtain bangs with layered wispy volume
    for (const sx of [-1, 1]) {
      const bang = new THREE.Mesh(
        buildFlowingHairRibbon(0.098, 0.068, 0.028, 0.018, sx * 0.028, 0.44, sx * 0.6),
        hairMat
      );
      bang.position.set(sx * 0.024, 0.180, 0.072);
      bang.rotation.set(-0.34, sx * 0.36, sx * -0.16);
      grp.add(bang);
    }
  } else if (style === 'bob_cut') {
    // Silky smooth chin-to-shoulder layered bob with feathered movement!
    grp.add(new THREE.Mesh(buildSmoothHairCrown(0.965, 1.05, 1.06, Math.PI * 0.6, -0.016), hairMat));

    hairTailBone = new THREE.Group();
    hairTailBone.position.set(0, 0.102, -0.016);
    grp.add(hairTailBone);

    const bobCurtain = new THREE.Mesh(
      buildDrapedLoft(
        [
          { y: -0.175, rx: 0.106, rz: 0.062, zShift: -0.040, foldAmp: 0.095, foldFreq: 12, creaseAmp: 0.028, windWeight: 0.82 },
          { y: -0.125, rx: 0.118, rz: 0.074, zShift: -0.032, foldAmp: 0.076, foldFreq: 11, creaseAmp: 0.022, windWeight: 0.56 },
          { y: -0.068, rx: 0.115, rz: 0.084, zShift: -0.024, foldAmp: 0.052, foldFreq: 10, windWeight: 0.30 },
          { y: -0.020, rx: 0.106, rz: 0.090, zShift: -0.015, foldAmp: 0.028, foldFreq: 8, windWeight: 0.10 },
          { y: 0.018, rx: 0.098, rz: 0.093, zShift: -0.006, windWeight: 0.0 },
        ],
        32
      ),
      hairMat
    );
    hairTailBone.add(bobCurtain);

    for (const sx of [-1, 1]) {
      const sideFlow = new THREE.Mesh(
        buildFlowingHairRibbon(0.185, 0.068, 0.038, 0.018, sx * -0.012, 0.72, sx * 0.8),
        hairMat
      );
      sideFlow.position.set(sx * 0.088, 0.145, 0.022);
      sideFlow.rotation.set(0.05, sx * 1.24, sx * -0.05);
      grp.add(sideFlow);

      const cheekWisp = new THREE.Mesh(
        buildFlowingHairRibbon(0.145, 0.040, 0.018, 0.016, sx * -0.008, 0.64, sx * 2.1),
        hairMat
      );
      cheekWisp.position.set(sx * 0.076, 0.154, 0.048);
      cheekWisp.rotation.set(0.02, sx * 0.82, sx * -0.08);
      grp.add(cheekWisp);
    }

    const sweptFringe = new THREE.Mesh(
      buildFlowingHairRibbon(0.088, 0.108, 0.044, 0.018, 0.032, 0.42, 0.5),
      hairMat
    );
    sweptFringe.position.set(0.010, 0.180, 0.072);
    sweptFringe.rotation.set(-0.34, 0.22, -0.12);
    grp.add(sweptFringe);
  } else if (style === 'ponytail') {
    grp.add(new THREE.Mesh(buildSmoothHairCrown(0.945, 1.045, 1.055, Math.PI * 0.6, 0.0), hairMat));

    hairTailBone = new THREE.Group();
    hairTailBone.position.set(0, 0.098, -0.094);
    grp.add(hairTailBone);

    const tail = new THREE.Mesh(
      buildDrapedLoft(
        [
          { y: -0.33, rx: 0.022, rz: 0.020, zShift: -0.066, foldAmp: 0.12, foldFreq: 9, creaseAmp: 0.03, windWeight: 1.08 },
          { y: -0.24, rx: 0.046, rz: 0.044, zShift: -0.054, foldAmp: 0.09, foldFreq: 8, creaseAmp: 0.024, windWeight: 0.80 },
          { y: -0.15, rx: 0.052, rz: 0.052, zShift: -0.038, foldAmp: 0.065, foldFreq: 8, windWeight: 0.48 },
          { y: -0.06, rx: 0.046, rz: 0.048, zShift: -0.022, foldAmp: 0.035, foldFreq: 7, windWeight: 0.18 },
          { y: 0.0, rx: 0.024, rz: 0.024, zShift: 0.0, windWeight: 0.0 },
        ],
        24
      ),
      hairMat
    );
    hairTailBone.add(tail);

    // Outer flowing strands trailing off the ponytail
    for (const sx of [-1, 1]) {
      const tailRibbon = new THREE.Mesh(
        buildFlowingHairRibbon(0.28, 0.038, 0.016, 0.022, sx * 0.016, 1.05, sx * 1.4),
        hairMat
      );
      tailRibbon.position.set(sx * 0.022, -0.02, -0.022);
      tailRibbon.rotation.set(0.22, Math.PI + sx * 0.42, sx * 0.08);
      hairTailBone.add(tailRibbon);

      // Loose wind-blown temple tendrils framing the face
      const tendril = new THREE.Mesh(
        buildFlowingHairRibbon(0.135, 0.030, 0.012, 0.014, sx * -0.014, 0.64, sx * 1.8),
        hairMat
      );
      tendril.position.set(sx * 0.080, 0.142, 0.028);
      tendril.rotation.set(0.08, sx * 1.02, sx * -0.06);
      grp.add(tendril);
    }
  } else if (style === 'knit_beanie') {
    hairTailBone = new THREE.Group();
    hairTailBone.position.set(0, 0.096, -0.02);
    grp.add(hairTailBone);

    const underFlow = new THREE.Mesh(
      buildDrapedLoft(
        [
          { y: -0.165, rx: 0.104, rz: 0.056, zShift: -0.048, foldAmp: 0.095, foldFreq: 10, creaseAmp: 0.026, windWeight: 0.84 },
          { y: -0.095, rx: 0.105, rz: 0.068, zShift: -0.038, foldAmp: 0.07, foldFreq: 9, windWeight: 0.50 },
          { y: -0.030, rx: 0.098, rz: 0.078, zShift: -0.025, foldAmp: 0.04, foldFreq: 8, windWeight: 0.22 },
          { y: 0.020, rx: 0.092, rz: 0.084, zShift: -0.010, windWeight: 0.0 },
        ],
        26
      ),
      hairMat
    );
    hairTailBone.add(underFlow);

    const dome = new THREE.Mesh(
      new THREE.SphereGeometry(0.105, 28, 18, 0, Math.PI * 2, 0, Math.PI * 0.55),
      hatMat
    );
    dome.scale.set(0.95, 1.15, 1.06);
    dome.position.set(0, 0.108, -0.005);
    grp.add(dome);

    const cuff = new THREE.Mesh(new THREE.TorusGeometry(0.095, 0.017, 14, 28), hatMat);
    cuff.rotation.x = Math.PI * 0.5 - 0.14;
    cuff.scale.set(0.94, 1.06, 1.0);
    cuff.position.set(0, 0.128, -0.006);
    grp.add(cuff);
  } else {
    // Medium wavy windswept flowing hair with smooth layered curtains!
    grp.add(new THREE.Mesh(buildSmoothHairCrown(0.955, 1.05, 1.06, Math.PI * 0.59, -0.02), hairMat));

    hairTailBone = new THREE.Group();
    hairTailBone.position.set(0, 0.104, -0.018);
    grp.add(hairTailBone);

    const medFlow = new THREE.Mesh(
      buildDrapedLoft(
        [
          { y: -0.205, rx: 0.112, rz: 0.052, zShift: -0.052, foldAmp: 0.105, foldFreq: 12, creaseAmp: 0.03, windWeight: 0.94 },
          { y: -0.140, rx: 0.118, rz: 0.064, zShift: -0.042, foldAmp: 0.082, foldFreq: 11, creaseAmp: 0.024, windWeight: 0.65 },
          { y: -0.072, rx: 0.110, rz: 0.075, zShift: -0.030, foldAmp: 0.056, foldFreq: 9, windWeight: 0.36 },
          { y: -0.020, rx: 0.102, rz: 0.082, zShift: -0.018, foldAmp: 0.032, foldFreq: 8, windWeight: 0.12 },
          { y: 0.015, rx: 0.094, rz: 0.086, zShift: -0.008, windWeight: 0.0 },
        ],
        30
      ),
      hairMat
    );
    hairTailBone.add(medFlow);

    for (const sx of [-1, 1]) {
      const sideWave = new THREE.Mesh(
        buildFlowingHairRibbon(0.185, 0.058, 0.026, 0.016, sx * -0.014, 0.72, sx * 1.3),
        hairMat
      );
      sideWave.position.set(sx * 0.086, 0.146, 0.020);
      sideWave.rotation.set(0.05, sx * 1.22, sx * -0.05);
      grp.add(sideWave);
    }

    const sweptBang = new THREE.Mesh(
      buildFlowingHairRibbon(0.092, 0.116, 0.052, 0.018, -0.030, 0.52, 0.9),
      hairMat
    );
    sweptBang.position.set(-0.010, 0.180, 0.072);
    sweptBang.rotation.set(-0.34, -0.22, -0.10);
    grp.add(sweptBang);
  }

  return { group: grp, hairTailBone };
}

// =========================================================================
// CACHED GEOMETRY LIBRARY (Built once, shared across ALL humans for 60 FPS!)
// =========================================================================
export interface SharedHumanGeometries {
  headMale: THREE.BufferGeometry;
  headFemale: THREE.BufferGeometry;
  neck: THREE.BufferGeometry;
  ear: THREE.BufferGeometry;
  eyeball: THREE.BufferGeometry;
  upperEyelid: THREE.BufferGeometry;
  lowerEyelid: THREE.BufferGeometry;
  eyelashRim: THREE.BufferGeometry;
  eyebrowArch: THREE.BufferGeometry;
  torso: Record<HumanBuildType, THREE.BufferGeometry>;
  pelvis: Record<HumanBuildType, THREE.BufferGeometry>;
  skinnedJacketCache: Map<string, THREE.BufferGeometry>;
  skinnedTrousers: Record<HumanBuildType, THREE.BufferGeometry>;
  jacketFlapLeft: THREE.BufferGeometry;
  jacketFlapRight: THREE.BufferGeometry;
  handSkinLeft: THREE.BufferGeometry;
  handSkinRight: THREE.BufferGeometry;
  handNailsLeft: THREE.BufferGeometry;
  handNailsRight: THREE.BufferGeometry;
  handPhoneSkinRight: THREE.BufferGeometry;
  handPhoneNailsRight: THREE.BufferGeometry;
  handPaperSkinLeft: THREE.BufferGeometry;
  handPaperNailsLeft: THREE.BufferGeometry;
  handPaperSkinRight: THREE.BufferGeometry;
  handPaperNailsRight: THREE.BufferGeometry;
  handCigSkinRight: THREE.BufferGeometry;
  handCigNailsRight: THREE.BufferGeometry;
  shoe: THREE.BufferGeometry;
  scarfWrap: THREE.BufferGeometry;
  scarfTail: THREE.BufferGeometry;
  scarfSideTail: THREE.BufferGeometry;
  collarLapel: THREE.BufferGeometry;
  hoodDrape: THREE.BufferGeometry;
  backpack: THREE.BufferGeometry;
  // Activity prop geometries
  newspaperSheet: THREE.BufferGeometry;
  phoneBody: THREE.BufferGeometry;
  phoneScreen: THREE.BufferGeometry;
  cigBody: THREE.BufferGeometry;
  cigFilter: THREE.BufferGeometry;
  cigEmber: THREE.BufferGeometry;
  // Seamless draped instanced geometries for 314 city street pedestrians
  instHead: THREE.BufferGeometry;
  instTorso: THREE.BufferGeometry;
  instPelvis: THREE.BufferGeometry;
  instCoatSkirt: THREE.BufferGeometry;
  instScarf: THREE.BufferGeometry;
  instThigh: THREE.BufferGeometry;
  instShin: THREE.BufferGeometry;
  instUpperArm: THREE.BufferGeometry;
  instForearm: THREE.BufferGeometry;
  instHandLeft: THREE.BufferGeometry;
  instHandRight: THREE.BufferGeometry;
  instBriefcase: THREE.BufferGeometry;
  instShoe: THREE.BufferGeometry;
  instHairCap: THREE.BufferGeometry;
  instFlowHair: THREE.BufferGeometry;
}

let cachedGeos: SharedHumanGeometries | null = null;

function createCurvedNewspaperGeometry(): THREE.BufferGeometry {
  const geo = new THREE.PlaneGeometry(0.42, 0.31, 10, 6);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const foldZ = Math.abs(x) * 0.24 - Math.pow(Math.abs(x), 2) * 0.35;
    const droopZ = -Math.max(0, y) * 0.08 * (0.4 + Math.abs(x) * 2.2);
    pos.setZ(i, foldZ + droopZ);
  }
  geo.computeVertexNormals();
  return geo;
}

export function getSharedHumanGeometries(): SharedHumanGeometries {
  if (cachedGeos) return cachedGeos;

  const shoe = createSculptedShoeGeometry();
  const handLeft = buildSculptedHandGeometries(-1, 'relaxed');
  const handRight = buildSculptedHandGeometries(1, 'relaxed');
  const handPhoneRight = buildSculptedHandGeometries(1, 'phone');
  const handPaperLeft = buildSculptedHandGeometries(-1, 'newspaper');
  const handPaperRight = buildSculptedHandGeometries(1, 'newspaper');
  const handCigRight = buildSculptedHandGeometries(1, 'cigarette');

  // Sculpted commuter briefcase/tote with top handle anchored at origin (0,0,0) = exact hand grip point!
  const briefBody = new THREE.BoxGeometry(0.088, 0.28, 0.36);
  briefBody.translate(0, -0.21, 0);
  const briefHandleTop = new THREE.CylinderGeometry(0.011, 0.011, 0.13, 8);
  briefHandleTop.rotateX(Math.PI * 0.5);
  briefHandleTop.translate(0, -0.012, 0);
  const briefPostF = new THREE.CylinderGeometry(0.009, 0.009, 0.068, 6);
  briefPostF.translate(0, -0.044, 0.06);
  const briefPostB = new THREE.CylinderGeometry(0.009, 0.009, 0.068, 6);
  briefPostB.translate(0, -0.044, -0.06);
  const instBriefcase = mergeStaticGeometries([briefBody, briefHandleTop, briefPostF, briefPostB], false);

  // 3D glossy eyeball rotated so canvas center (u=0.5, v=0.5) faces straight forward (+Z)!
  const eyeball = new THREE.SphereGeometry(0.0124, 18, 14);
  eyeball.rotateY(-Math.PI * 0.5);

  const upperEyelid = new THREE.SphereGeometry(0.0134, 14, 8, 0, Math.PI * 2, 0, Math.PI * 0.44);
  const lowerEyelid = new THREE.SphereGeometry(0.0132, 14, 6, 0, Math.PI * 2, Math.PI * 0.68, Math.PI * 0.32);
  const eyelashRim = new THREE.TorusGeometry(0.0133, 0.0011, 5, 14, Math.PI * 0.85);
  eyelashRim.rotateX(Math.PI * 0.5);
  eyelashRim.rotateY(Math.PI * 0.075);

  const eyebrowArch = new THREE.CapsuleGeometry(0.0024, 0.022, 4, 8);
  eyebrowArch.rotateZ(Math.PI * 0.5);
  eyebrowArch.scale(1.0, 0.72, 0.65);

  // Seamless overlapping draped geometries for 314 street pedestrians (zero exposed joints!)
  const instHead = createSculptedHeadGeometry(0.35, 24, 18);
  const instTorso = createTorsoGeometry('athletic_male', true);
  const instPelvis = createPelvisGeometry('athletic_male');
  const instCoatSkirt = createCoatSkirtGeometry(0.46, 1.05);
  const instThigh = createOverlappingDrapedLimbGeometry(0.425, 0.096, 0.088, 0.074, 0.01, 14, false);
  const instShin = createOverlappingDrapedLimbGeometry(0.415, 0.072, 0.068, 0.056, 0.014, 14, false);
  const instUpperArm = createOverlappingDrapedLimbGeometry(0.285, 0.068, 0.062, 0.056, 0.006, 14, true);
  const instForearm = createOverlappingDrapedLimbGeometry(0.255, 0.054, 0.05, 0.042, 0.005, 14, true);
  const instHandLeft = buildInstancedHandGeometry(-1);
  const instHandRight = buildInstancedHandGeometry(1);
  const instShoe = createSculptedShoeGeometry();
  const instHairCap = buildSmoothHairCrown(0.94, 1.05, 1.05, Math.PI * 0.6);
  const instFlowHair = buildInstancedFlowingHairGeometry();

  // Organic non-donut flowing draped scarf wrap + trailing wind-blown tail for street pedestrians!
  const instScarfWrap = createDrapedScarfWrapGeometry();
  const instScarfTail = buildDrapedLoft(
    [
      { y: -0.42, rx: 0.062, rz: 0.015, zShift: 0.145, xShift: 0.056, foldAmp: 0.22, foldFreq: 7, creaseAmp: 0.035, windWeight: 1.05 },
      { y: -0.29, rx: 0.058, rz: 0.018, zShift: 0.140, xShift: 0.050, foldAmp: 0.17, foldFreq: 6, creaseAmp: 0.028, windWeight: 0.72 },
      { y: -0.15, rx: 0.054, rz: 0.022, zShift: 0.128, xShift: 0.042, foldAmp: 0.12, foldFreq: 5, windWeight: 0.36 },
      { y: -0.04, rx: 0.048, rz: 0.025, zShift: 0.108, xShift: 0.032, foldAmp: 0.06, foldFreq: 4, windWeight: 0.10 },
    ],
    20
  );
  const instScarf = mergeStaticGeometries([instScarfWrap, instScarfTail], true);

  // Flowing multi-fold draped scarf main tail & shorter layered shoulder side-tail for close-up civilians!
  const scarfWrap = createDrapedScarfWrapGeometry();
  const scarfTailGeo = buildDrapedLoft(
    [
      { y: -0.44, rx: 0.064, rz: 0.013, foldAmp: 0.24, foldFreq: 7, creaseAmp: 0.036, windWeight: 1.08 },
      { y: -0.34, rx: 0.060, rz: 0.015, foldAmp: 0.19, foldFreq: 7, creaseAmp: 0.03, windWeight: 0.84 },
      { y: -0.24, rx: 0.056, rz: 0.017, foldAmp: 0.15, foldFreq: 6, creaseAmp: 0.024, windWeight: 0.58 },
      { y: -0.14, rx: 0.050, rz: 0.019, foldAmp: 0.11, foldFreq: 5, windWeight: 0.30 },
      { y: -0.05, rx: 0.046, rz: 0.021, foldAmp: 0.06, foldFreq: 5, windWeight: 0.10 },
      { y: 0.01, rx: 0.042, rz: 0.022, windWeight: 0.0 },
    ],
    24
  );
  const scarfSideTailGeo = buildDrapedLoft(
    [
      { y: -0.27, rx: 0.052, rz: 0.012, foldAmp: 0.20, foldFreq: 6, creaseAmp: 0.03, windWeight: 0.96 },
      { y: -0.18, rx: 0.048, rz: 0.015, foldAmp: 0.15, foldFreq: 6, windWeight: 0.60 },
      { y: -0.09, rx: 0.044, rz: 0.018, foldAmp: 0.09, foldFreq: 5, windWeight: 0.24 },
      { y: 0.01, rx: 0.040, rz: 0.020, windWeight: 0.0 },
    ],
    20
  );

  const collarLapel = tagClothWindAttr(
    new THREE.TorusGeometry(0.112, 0.029, 14, 28, Math.PI * 1.48),
    () => 0.04
  );
  const hoodDrape = tagClothWindAttr(
    new THREE.SphereGeometry(0.124, 24, 16, 0, Math.PI * 2, 0, Math.PI * 0.58),
    (_x, y, z) => (z < -0.02 ? THREE.MathUtils.clamp((0.06 - y) * 3.0, 0, 0.45) : 0.05)
  );
  const backpack = createSculptedBackpackGeometry();

  cachedGeos = {
    headMale: createSculptedHeadGeometry(0.12, 64, 48),
    headFemale: createSculptedHeadGeometry(0.85, 64, 48),
    neck: createNeckGeometry(),
    ear: createSculptedEarGeometry(),
    eyeball,
    upperEyelid,
    lowerEyelid,
    eyelashRim,
    eyebrowArch,
    torso: {
      athletic_male: createTorsoGeometry('athletic_male'),
      slender_female: createTorsoGeometry('slender_female'),
      stocky_heavy: createTorsoGeometry('stocky_heavy'),
      tall_lean: createTorsoGeometry('tall_lean'),
    },
    pelvis: {
      athletic_male: createPelvisGeometry('athletic_male'),
      slender_female: createPelvisGeometry('slender_female'),
      stocky_heavy: createPelvisGeometry('stocky_heavy'),
      tall_lean: createPelvisGeometry('tall_lean'),
    },
    skinnedJacketCache: new Map<string, THREE.BufferGeometry>(),
    skinnedTrousers: {
      athletic_male: buildSkinnedTrousersGeo('athletic_male'),
      slender_female: buildSkinnedTrousersGeo('slender_female'),
      stocky_heavy: buildSkinnedTrousersGeo('stocky_heavy'),
      tall_lean: buildSkinnedTrousersGeo('tall_lean'),
    },
    jacketFlapLeft: createJacketFlapGeometry(-1),
    jacketFlapRight: createJacketFlapGeometry(1),
    handSkinLeft: handLeft.skin,
    handSkinRight: handRight.skin,
    handNailsLeft: handLeft.nails,
    handNailsRight: handRight.nails,
    handPhoneSkinRight: handPhoneRight.skin,
    handPhoneNailsRight: handPhoneRight.nails,
    handPaperSkinLeft: handPaperLeft.skin,
    handPaperNailsLeft: handPaperLeft.nails,
    handPaperSkinRight: handPaperRight.skin,
    handPaperNailsRight: handPaperRight.nails,
    handCigSkinRight: handCigRight.skin,
    handCigNailsRight: handCigRight.nails,
    shoe,
    scarfWrap,
    scarfTail: scarfTailGeo,
    scarfSideTail: scarfSideTailGeo,
    collarLapel,
    hoodDrape,
    backpack,
    newspaperSheet: createCurvedNewspaperGeometry(),
    // Ergonomic portrait smartphone: thin in X (0.0085m), width across palm Y (0.068m), tall height along Z (0.136m)!
    phoneBody: new THREE.BoxGeometry(0.0085, 0.068, 0.136),
    phoneScreen: new THREE.PlaneGeometry(0.061, 0.124),
    cigBody: new THREE.CylinderGeometry(0.0036, 0.0036, 0.054, 8),
    cigFilter: new THREE.CylinderGeometry(0.0038, 0.0038, 0.022, 8),
    cigEmber: new THREE.SphereGeometry(0.0042, 8, 8),
    instHead,
    instTorso,
    instPelvis,
    instCoatSkirt,
    instScarf,
    instThigh,
    instShin,
    instUpperArm,
    instForearm,
    instHandLeft,
    instHandRight,
    instBriefcase,
    instShoe,
    instHairCap,
    instFlowHair,
  };

  return cachedGeos;
}

function getCachedSkinnedJacket(
  geos: SharedHumanGeometries,
  build: HumanBuildType,
  outfit: OutfitStyleType
): THREE.BufferGeometry {
  const key = `${build}:${outfit}`;
  let geo = geos.skinnedJacketCache.get(key);
  if (!geo) {
    geo = buildSkinnedJacketAndSleevesGeo(build, outfit);
    geos.skinnedJacketCache.set(key, geo);
  }
  return geo;
}

// =========================================================================
// VARIED CIVILIAN JACKETS & TRANSIT UNIFORMS PALETTES
// =========================================================================
const SKIN_PALETTE = ['#e5c0a8', '#d8ae92', '#c5977a', '#f0ceb8', '#a6765a', '#deb59b', '#bc8a6e'];
const HAIR_PALETTE = ['#1d1916', '#38281e', '#5a412d', '#8c7150', '#6e3422', '#8a8b90', '#26201c'];
const CIVILIAN_JACKET_COLORS = [
  '#3e4f63', // slate wool overcoat
  '#82664a', // camel trench
  '#2f5448', // forest parka
  '#7e313d', // burgundy puffer
  '#292b32', // black leather biker
  '#524e46', // olive field jacket
  '#375476', // navy tailored coat
  '#6f4b64', // plum wool coat
  '#905d3a', // cognac suede
  '#565f6c', // heather grey hoodie/cardigan
  '#2c4a62', // deep petrol blue
  '#683d35', // rust shearling
];
const PANTS_PALETTE = ['#242c38', '#323947', '#3d3832', '#263346', '#46413a', '#2c313c'];
const SHOE_PALETTE = ['#1e1b19', '#3f2c20', '#2a2e36', '#523a2c', '#cfd6de'];
const SCARF_PALETTE = ['#a0343e', '#387082', '#b98d46', '#587252', '#825c78', '#dcd2c4'];

const BUILDS: HumanBuildType[] = ['athletic_male', 'slender_female', 'stocky_heavy', 'tall_lean'];
const MALE_HAIRS: HairStyleType[] = ['side_part', 'newsboy_cap', 'short_cropped', 'long_flowing', 'knit_beanie'];
const FEMALE_HAIRS: HairStyleType[] = ['long_flowing', 'bob_cut', 'ponytail', 'long_flowing'];
const CIVILIAN_OUTFITS: OutfitStyleType[] = [
  'trench_coat',
  'puffer_jacket',
  'leather_biker',
  'hoodie_parka',
  'tailored_blazer',
  'cardigan_scarf',
];

/**
 * Create a lifelike, seamlessly clothed, SkinnedMesh human:
 * - ZERO exposed ball joints (continuous skinned jacket+sleeves+coat-hem & skinned draped trousers!)
 * - Live GPU vertex-shader cloth wind ripples + secondary articulated cloth bones
 * - Varied civilian jackets/coats/scarves & transit uniforms + newspaper / phone / smoking props!
 */
export function createRiggedHuman(
  variantIdx: number,
  textures: TextureLibrary,
  forcedOutfit?: OutfitStyleType,
  forcedActivity?: CommuterActivityType
): HumanRig {
  const geos = getSharedHumanGeometries();
  const outfit: OutfitStyleType =
    forcedOutfit ??
    (variantIdx % 13 === 12
      ? 'metro_worker'
      : variantIdx % 19 === 18
      ? 'transit_security'
      : CIVILIAN_OUTFITS[(variantIdx * 5 + Math.floor(variantIdx / 3)) % CIVILIAN_OUTFITS.length]);

  const isUniform =
    outfit === 'metro_worker' || outfit === 'transit_security' || outfit === 'rail_engineer';

  const activity: CommuterActivityType =
    forcedActivity ??
    (isUniform
      ? 'none'
      : variantIdx % 10 === 1 || variantIdx % 10 === 6
      ? 'phone'
      : variantIdx % 10 === 2 || variantIdx % 10 === 8
      ? 'newspaper'
      : variantIdx % 10 === 4
      ? 'cigarette'
      : 'none');

  const build: HumanBuildType = isUniform
    ? variantIdx % 3 === 0
      ? 'stocky_heavy'
      : 'athletic_male'
    : BUILDS[variantIdx % BUILDS.length];
  const isFemale = build === 'slender_female';
  const hairList = isFemale ? FEMALE_HAIRS : MALE_HAIRS;
  const hairStyle = hairList[(variantIdx * 5 + 1) % hairList.length];

  const heightScale =
    build === 'slender_female'
      ? 0.91 + ((variantIdx * 17) % 10) * 0.01
      : build === 'tall_lean'
      ? 1.02 + ((variantIdx * 13) % 8) * 0.01
      : build === 'stocky_heavy'
      ? 0.96 + ((variantIdx * 11) % 9) * 0.01
      : 0.98 + ((variantIdx * 19) % 9) * 0.01;

  const skinColor = SKIN_PALETTE[(variantIdx * 3) % SKIN_PALETTE.length];
  const hairColor = HAIR_PALETTE[(variantIdx * 5 + 2) % HAIR_PALETTE.length];
  let jacketColor = CIVILIAN_JACKET_COLORS[(variantIdx * 7 + 1) % CIVILIAN_JACKET_COLORS.length];
  let pantsColor = PANTS_PALETTE[(variantIdx * 5 + 3) % PANTS_PALETTE.length];
  let hatColor = SCARF_PALETTE[(variantIdx * 11) % SCARF_PALETTE.length];
  const shoeColor = isUniform ? '#181a1f' : SHOE_PALETTE[(variantIdx * 3 + 2) % SHOE_PALETTE.length];
  const scarfColor = SCARF_PALETTE[(variantIdx * 13 + 2) % SCARF_PALETTE.length];

  if (outfit === 'metro_worker') {
    jacketColor = '#1e3554';
    pantsColor = '#16253b';
    hatColor = '#1c304c';
  } else if (outfit === 'transit_security') {
    jacketColor = '#222b36';
    pantsColor = '#192029';
    hatColor = '#1c2430';
  } else if (outfit === 'rail_engineer') {
    jacketColor = '#343c44';
    pantsColor = '#283038';
    hatColor = '#e2a820';
  } else if (outfit === 'leather_biker') {
    jacketColor = variantIdx % 2 === 0 ? '#24252a' : '#4a2b20';
  }

  const windUniform = { value: 0.35 };

  const skinMat = new THREE.MeshPhysicalMaterial({
    color: skinColor,
    roughness: 0.56,
    metalness: 0.0,
    sheen: 0.25,
    sheenColor: new THREE.Color('#ffd6c2'),
    sheenRoughness: 0.75,
  });
  const faceMat = new THREE.MeshPhysicalMaterial({
    color: skinColor,
    map: textures.pedFaceMap,
    bumpMap: textures.pedFaceBump,
    bumpScale: 0.0068,
    roughness: 0.45,
    metalness: 0.0,
    clearcoat: 0.14,
    clearcoatRoughness: 0.56,
    sheen: 0.34,
    sheenColor: new THREE.Color('#ffd4be'),
    sheenRoughness: 0.68,
  });

  const isLeather = outfit === 'leather_biker';
  const isPuffer = outfit === 'puffer_jacket';
  const coatMat = new THREE.MeshPhysicalMaterial({
    color: jacketColor,
    map: textures.pedClothingMap,
    bumpMap: textures.pedClothingBump,
    bumpScale: isLeather ? 0.012 : 0.028,
    roughness: isLeather ? 0.36 : isPuffer ? 0.48 : 0.84,
    metalness: isLeather ? 0.14 : 0.02,
    sheen: isLeather ? 0.15 : 0.7,
    sheenColor: new THREE.Color(jacketColor).lerp(new THREE.Color('#ffffff'), 0.38),
    sheenRoughness: 0.78,
    side: THREE.DoubleSide,
  });
  applyClothWindShader(coatMat, windUniform, 'cloth-wind-pbr-v2');

  const pantsMat = new THREE.MeshPhysicalMaterial({
    color: pantsColor,
    map: textures.pedClothingMap,
    bumpMap: textures.pedClothingBump,
    bumpScale: 0.024,
    roughness: 0.88,
    metalness: 0.02,
    sheen: 0.54,
    sheenColor: new THREE.Color(pantsColor).lerp(new THREE.Color('#d8e2ee'), 0.28),
    sheenRoughness: 0.82,
    side: THREE.DoubleSide,
  });
  applyClothWindShader(pantsMat, windUniform, 'cloth-wind-pbr-v2');

  const shoeMat = new THREE.MeshStandardMaterial({
    color: shoeColor,
    roughness: 0.44,
    metalness: 0.14,
  });
  const hairMat = new THREE.MeshPhysicalMaterial({
    color: hairColor,
    map: textures.pedHairMap,
    bumpMap: textures.pedHairBump,
    bumpScale: 0.016,
    roughness: 0.42,
    metalness: 0.05,
    clearcoat: 0.24,
    clearcoatRoughness: 0.38,
    sheen: 0.72,
    sheenColor: new THREE.Color(hairColor).lerp(new THREE.Color('#f4e8dc'), 0.36),
    sheenRoughness: 0.42,
    side: THREE.DoubleSide,
  });
  applyClothWindShader(hairMat, windUniform, 'cloth-wind-pbr-v2');

  const hatMat = new THREE.MeshPhysicalMaterial({
    color: hatColor,
    bumpMap: outfit === 'rail_engineer' ? undefined : textures.pedClothingBump,
    bumpScale: 0.018,
    roughness: outfit === 'rail_engineer' ? 0.28 : 0.86,
    metalness: outfit === 'rail_engineer' ? 0.16 : 0.02,
    sheen: outfit === 'rail_engineer' ? 0.0 : 0.58,
    sheenRoughness: 0.82,
  });
  const scarfMat = new THREE.MeshPhysicalMaterial({
    color: scarfColor,
    map: textures.pedClothingMap,
    bumpMap: textures.pedClothingBump,
    bumpScale: 0.03,
    roughness: 0.92,
    metalness: 0.0,
    sheen: 0.74,
    sheenColor: new THREE.Color(scarfColor).lerp(new THREE.Color('#ffffff'), 0.35),
    sheenRoughness: 0.85,
    side: THREE.DoubleSide,
  });
  applyClothWindShader(scarfMat, windUniform, 'cloth-wind-pbr-v2');

  // =========================================================================
  // BUILD SKELETON HIERARCHY AT UNSCALED BIND POSE (root at identity!)
  // =========================================================================
  const m = getBuildMetrics(build);
  const root = new THREE.Group();
  const standingPelvisY = m.standingPelvisY;
  const seatedPelvisY = 0.54;

  const pelvis = new THREE.Bone();
  pelvis.position.set(0, standingPelvisY, 0);
  root.add(pelvis);

  const spine = new THREE.Bone();
  spine.position.set(0, 0.085, 0);
  pelvis.add(spine);

  const chest = new THREE.Bone();
  spine.add(chest);

  const coatTailBone = new THREE.Bone();
  coatTailBone.position.set(0, 0.08, 0);
  pelvis.add(coatTailBone);

  const leftShoulder = new THREE.Bone();
  leftShoulder.position.set(-m.shoulderHalfW, m.shoulderY, -0.004);
  chest.add(leftShoulder);

  const leftElbow = new THREE.Bone();
  leftElbow.position.set(0, -0.275, 0);
  leftShoulder.add(leftElbow);

  const rightShoulder = new THREE.Bone();
  rightShoulder.position.set(m.shoulderHalfW, m.shoulderY, -0.004);
  chest.add(rightShoulder);

  const rightElbow = new THREE.Bone();
  rightElbow.position.set(0, -0.275, 0);
  rightShoulder.add(rightElbow);

  const leftHip = new THREE.Bone();
  leftHip.position.set(-m.hipHalfW, -0.03, 0);
  pelvis.add(leftHip);

  const leftKnee = new THREE.Bone();
  leftKnee.position.set(0, -0.425, 0);
  leftHip.add(leftKnee);

  const rightHip = new THREE.Bone();
  rightHip.position.set(m.hipHalfW, -0.03, 0);
  pelvis.add(rightHip);

  const rightKnee = new THREE.Bone();
  rightKnee.position.set(0, -0.425, 0);
  rightHip.add(rightKnee);

  // Ordered exactly matching BONE_* constants (0..11)
  const bones: THREE.Bone[] = [
    pelvis,
    spine,
    chest,
    leftShoulder,
    leftElbow,
    rightShoulder,
    rightElbow,
    leftHip,
    leftKnee,
    rightHip,
    rightKnee,
    coatTailBone,
  ];

  // Compute exact unscaled bind matrices before binding the SkinnedMeshes!
  root.updateMatrixWorld(true);
  const skeleton = new THREE.Skeleton(bones);

  // 1. SEAMLESS CONTINUOUS SKINNED JACKET + FLOWING COAT HEM + DRAPED SLEEVES (1 draw call!)
  const jacketSkinnedMesh = new THREE.SkinnedMesh(
    getCachedSkinnedJacket(geos, build, outfit),
    coatMat
  );
  jacketSkinnedMesh.frustumCulled = false;
  root.add(jacketSkinnedMesh);
  jacketSkinnedMesh.bind(skeleton);

  // 2. SEAMLESS CONTINUOUS SKINNED DRAPED TROUSERS + PELVIS (1 draw call!)
  const trousersSkinnedMesh = new THREE.SkinnedMesh(geos.skinnedTrousers[build], pantsMat);
  trousersSkinnedMesh.frustumCulled = false;
  root.add(trousersSkinnedMesh);
  trousersSkinnedMesh.bind(skeleton);

  // Now safely scale root for varied human height!
  root.scale.setScalar(heightScale);

  // =========================================================================
  // OUTFIT DETAILS, FLOWING WIND LAPELS, SCARVES, COLLARS & UNIFORM GEAR
  // =========================================================================
  const torsoTopY = m.torsoTopY;
  let scarfTailBone: THREE.Group | null = null;
  let scarfSideTailBone: THREE.Group | null = null;
  let jacketFlapLeft: THREE.Group | null = null;
  let jacketFlapRight: THREE.Group | null = null;

  if (outfit === 'metro_worker' || outfit === 'rail_engineer') {
    const vestMat = new THREE.MeshPhysicalMaterial({
      color: outfit === 'metro_worker' ? '#e67e12' : '#b8d91c',
      emissive: new THREE.Color(outfit === 'metro_worker' ? '#ff7b00' : '#94b810'),
      emissiveIntensity: 0.25,
      bumpMap: textures.pedClothingBump,
      bumpScale: 0.015,
      roughness: 0.58,
      sheen: 0.4,
    });
    const vestMesh = new THREE.Mesh(geos.torso[build], vestMat);
    vestMesh.scale.set(1.06, 0.85, 1.07);
    vestMesh.position.set(0, 0.03, 0);
    chest.add(vestMesh);

    const reflMat = new THREE.MeshStandardMaterial({
      color: '#e2ebf4',
      emissive: new THREE.Color('#b8d4ec'),
      emissiveIntensity: 0.42,
      roughness: 0.25,
      metalness: 0.65,
    });
    for (const bandY of [0.13, 0.26]) {
      const band = new THREE.Mesh(new THREE.TorusGeometry(0.178, 0.014, 8, 24), reflMat);
      band.rotation.x = Math.PI * 0.5;
      band.scale.set(build === 'stocky_heavy' ? 1.24 : 1.09, build === 'stocky_heavy' ? 0.94 : 0.82, 1);
      band.position.set(0, bandY, 0.006);
      chest.add(band);
    }
  } else if (outfit === 'transit_security') {
    const badgeMat = new THREE.MeshStandardMaterial({ color: '#d8e2ec', roughness: 0.22, metalness: 0.9 });
    const badge = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.008, 12), badgeMat);
    badge.rotation.x = Math.PI * 0.5;
    badge.position.set(0.084, torsoTopY - 0.14, 0.148);
    chest.add(badge);

    const beltMat = new THREE.MeshStandardMaterial({ color: '#14161a', roughness: 0.42, metalness: 0.28 });
    const belt = new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.018, 10, 24), beltMat);
    belt.rotation.x = Math.PI * 0.5;
    belt.scale.set(build === 'stocky_heavy' ? 1.2 : 1.02, 0.8, 1);
    belt.position.set(0, 0.02, 0);
    chest.add(belt);
  } else if (outfit === 'hoodie_parka') {
    const hood = new THREE.Mesh(geos.hoodDrape, coatMat);
    hood.position.set(0, torsoTopY - 0.035, -0.078);
    hood.rotation.x = -0.75;
    hood.scale.set(1.2, 0.84, 1.08);
    chest.add(hood);
  } else if (outfit === 'leather_biker') {
    const zipMat = new THREE.MeshStandardMaterial({ color: '#c8d2dc', roughness: 0.2, metalness: 0.92 });
    const zip = new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.005, 0.38, 8), zipMat);
    zip.position.set(0.028, torsoTopY * 0.48, 0.142);
    zip.rotation.z = -0.14;
    chest.add(zip);
  }

  // Flowing open coat front panels / lapels on trench coats, blazers, parkas & cardigans!
  if (
    outfit === 'trench_coat' ||
    outfit === 'tailored_blazer' ||
    outfit === 'cardigan_scarf' ||
    outfit === 'hoodie_parka'
  ) {
    jacketFlapLeft = new THREE.Group();
    jacketFlapLeft.position.set(-0.084, torsoTopY - 0.095, 0.132);
    chest.add(jacketFlapLeft);
    jacketFlapLeft.add(new THREE.Mesh(geos.jacketFlapLeft, coatMat));

    jacketFlapRight = new THREE.Group();
    jacketFlapRight.position.set(0.084, torsoTopY - 0.095, 0.132);
    chest.add(jacketFlapRight);
    jacketFlapRight.add(new THREE.Mesh(geos.jacketFlapRight, coatMat));
  }

  // Organic flowing draped wool scarf (ZERO donut torus!) + dual wind-rippled cascading tails!
  if (outfit === 'cardigan_scarf' || (!isUniform && variantIdx % 2 === 0)) {
    const scarfWrap = new THREE.Mesh(geos.scarfWrap, scarfMat);
    scarfWrap.position.set(0, torsoTopY - 0.012, 0.004);
    chest.add(scarfWrap);

    scarfTailBone = new THREE.Group();
    scarfTailBone.position.set(0.056, torsoTopY - 0.036, 0.132);
    chest.add(scarfTailBone);
    scarfTailBone.add(new THREE.Mesh(geos.scarfTail, scarfMat));

    scarfSideTailBone = new THREE.Group();
    scarfSideTailBone.position.set(-0.072, torsoTopY - 0.048, 0.124);
    chest.add(scarfSideTailBone);
    scarfSideTailBone.add(new THREE.Mesh(geos.scarfSideTail, scarfMat));
  } else {
    const collar = new THREE.Mesh(geos.collarLapel, coatMat);
    collar.rotation.x = Math.PI * 0.5 + 0.22;
    collar.rotation.z = Math.PI * 0.8;
    collar.position.set(0, torsoTopY - 0.008, -0.004);
    chest.add(collar);
  }

  if (!isUniform && (variantIdx % 5 === 1 || variantIdx % 5 === 4)) {
    const pack = new THREE.Mesh(geos.backpack, hatMat);
    const packW = build === 'slender_female' ? 0.94 : build === 'stocky_heavy' ? 1.12 : 1.02;
    pack.scale.set(packW, 1.0, 1.0);
    pack.position.set(0, torsoTopY * 0.56, -0.148);
    chest.add(pack);
  }

  // Natural Neck -> High-Res Sculpted Head + Living 3D Eyes/Brows + Sculpted Ears + Silky Flowing Hair
  const neck = new THREE.Group();
  neck.position.set(0, torsoTopY - 0.012, 0);
  chest.add(neck);
  neck.add(new THREE.Mesh(geos.neck, skinMat));

  const head = new THREE.Group();
  head.position.set(0, 0.068, 0.006);
  neck.add(head);
  head.add(new THREE.Mesh(isFemale ? geos.headFemale : geos.headMale, faceMat));

  // Glossy 3D eyeballs (with live eye saccades!) + blinking 3D eyelids + lashes + expressive 3D brows
  const eyeMat = getGlossyEyeMaterial(variantIdx);
  const lashMat = new THREE.MeshStandardMaterial({
    color: '#120f0e',
    roughness: 0.72,
    metalness: 0.0,
  });
  const browMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(hairColor).multiplyScalar(0.82),
    roughness: 0.74,
    metalness: 0.02,
  });

  const buildEyeAssembly = (
    sx: -1 | 1
  ): { upperLidPivot: THREE.Object3D; eyeballMesh: THREE.Object3D; browMesh: THREE.Object3D } => {
    const socket = new THREE.Group();
    socket.position.set(sx * 0.0288, 0.0915, 0.0802);
    head.add(socket);

    // Glossy clearcoat eyeball (articulated for natural living saccades!)
    const eyeballMesh = new THREE.Mesh(geos.eyeball, eyeMat);
    socket.add(eyeballMesh);

    // Lower eyelid cradling bottom of sclera
    const lowerLid = new THREE.Mesh(geos.lowerEyelid, skinMat);
    lowerLid.rotation.x = 0.16;
    socket.add(lowerLid);

    // Articulated upper eyelid pivot + dark lash rim (rotates down smoothly when blinking!)
    const upperLidPivot = new THREE.Group();
    upperLidPivot.rotation.x = -0.24; // open resting angle
    socket.add(upperLidPivot);
    upperLidPivot.add(new THREE.Mesh(geos.upperEyelid, skinMat));

    const lash = new THREE.Mesh(geos.eyelashRim, lashMat);
    lash.position.set(0, 0.0024, 0.0012);
    lash.rotation.x = 0.22;
    upperLidPivot.add(lash);

    // 3D sculpted brow arch sitting along the brow ridge (articulated for subtle micro-expressions!)
    const browMesh = new THREE.Mesh(geos.eyebrowArch, browMat);
    browMesh.position.set(sx * 0.0295, 0.1118, 0.0908);
    browMesh.rotation.set(0, sx * -0.22, sx * -0.085);
    head.add(browMesh);

    return { upperLidPivot, eyeballMesh, browMesh };
  };

  const leftEye = buildEyeAssembly(-1);
  const rightEye = buildEyeAssembly(1);

  for (const sx of [-1, 1]) {
    const ear = new THREE.Mesh(geos.ear, skinMat);
    ear.scale.set(sx, 1.0, 1.0);
    ear.position.set(sx * 0.084, 0.086, -0.008);
    head.add(ear);
  }

  const hairBuilt = createHairOrHeadwear(hairStyle, outfit, hairMat, hatMat);
  head.add(hairBuilt.group);

  // Anatomically sculpted 5-finger hands + glossy fingernails matched to their activity grip!
  const nailMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(skinColor).lerp(new THREE.Color('#f4dcd6'), 0.55),
    roughness: 0.22,
    metalness: 0.0,
    clearcoat: 0.55,
    clearcoatRoughness: 0.18,
  });
  const handScale = isFemale ? 0.92 : 1.02;

  const leftHandSkinGeo =
    activity === 'newspaper' ? geos.handPaperSkinLeft : geos.handSkinLeft;
  const leftHandNailsGeo =
    activity === 'newspaper' ? geos.handPaperNailsLeft : geos.handNailsLeft;
  const rightHandSkinGeo =
    activity === 'phone'
      ? geos.handPhoneSkinRight
      : activity === 'newspaper'
      ? geos.handPaperSkinRight
      : activity === 'cigarette'
      ? geos.handCigSkinRight
      : geos.handSkinRight;
  const rightHandNailsGeo =
    activity === 'phone'
      ? geos.handPhoneNailsRight
      : activity === 'newspaper'
      ? geos.handPaperNailsRight
      : activity === 'cigarette'
      ? geos.handCigNailsRight
      : geos.handNailsRight;

  const leftHandGrp = new THREE.Group();
  leftHandGrp.scale.setScalar(handScale);
  leftHandGrp.position.set(0, -0.252, 0);
  leftHandGrp.add(new THREE.Mesh(leftHandSkinGeo, skinMat));
  leftHandGrp.add(new THREE.Mesh(leftHandNailsGeo, nailMat));
  leftElbow.add(leftHandGrp);

  const rightHandGrp = new THREE.Group();
  rightHandGrp.scale.setScalar(handScale);
  rightHandGrp.position.set(0, -0.252, 0);
  rightHandGrp.add(new THREE.Mesh(rightHandSkinGeo, skinMat));
  rightHandGrp.add(new THREE.Mesh(rightHandNailsGeo, nailMat));
  rightElbow.add(rightHandGrp);

  // Sculpted shoes tucked neatly under the continuous skinned trouser cuffs!
  const leftAnkle = new THREE.Group();
  leftAnkle.position.set(0, -0.415, 0);
  leftKnee.add(leftAnkle);
  const leftShoe = new THREE.Mesh(geos.shoe, shoeMat);
  leftShoe.position.set(0, -0.088, 0);
  leftAnkle.add(leftShoe);

  const rightAnkle = new THREE.Group();
  rightAnkle.position.set(0, -0.415, 0);
  rightKnee.add(rightAnkle);
  const rightShoe = new THREE.Mesh(geos.shoe, shoeMat);
  rightShoe.position.set(0, -0.088, 0);
  rightAnkle.add(rightShoe);

  // =========================================================================
  // COMMUTER ACTIVITY PROPS — ERGONOMICALLY CRADLED IN THE HANDS (ZERO CLIPPING!)
  // =========================================================================
  let newspaperProp: THREE.Group | null = null;
  let phoneProp: THREE.Group | null = null;
  let cigaretteProp: THREE.Group | null = null;
  let cigEmberMat: THREE.MeshStandardMaterial | null = null;
  const smokePuffs: THREE.Sprite[] = [];

  if (activity === 'newspaper') {
    newspaperProp = new THREE.Group();
    const newsMat = new THREE.MeshStandardMaterial({
      map: textures.newspaperMap,
      roughness: 0.92,
      metalness: 0.0,
      side: THREE.DoubleSide,
    });
    const sheet = new THREE.Mesh(geos.newspaperSheet, newsMat);
    newspaperProp.add(sheet);
    newspaperProp.position.set(0, torsoTopY - 0.14, 0.36);
    newspaperProp.rotation.set(-0.34, 0, 0);
    chest.add(newspaperProp);
  } else if (activity === 'phone') {
    // Portrait phone seated flat against right palm cradle (x=-0.0205), fingers wrapped behind & around y=-0.110 bezel!
    phoneProp = new THREE.Group();
    const bodyMat = new THREE.MeshStandardMaterial({ color: '#141820', roughness: 0.25, metalness: 0.72 });
    const screenMat = new THREE.MeshStandardMaterial({
      map: textures.phoneScreenMap,
      emissiveMap: textures.phoneScreenMap,
      emissive: new THREE.Color('#bce4ff'),
      emissiveIntensity: 1.55,
      roughness: 0.14,
    });
    phoneProp.add(new THREE.Mesh(geos.phoneBody, bodyMat));
    const screen = new THREE.Mesh(geos.phoneScreen, screenMat);
    screen.position.set(-0.0046, 0, 0);
    // Rotate plane so its normal (+Z) faces -X (toward eyes) and its portrait top (+Y) points along +Z (up)!
    screen.rotation.set(0, -Math.PI * 0.5, -Math.PI * 0.5, 'XYZ');
    phoneProp.add(screen);
    phoneProp.position.set(-0.0205, -0.076, 0.016);
    rightHandGrp.add(phoneProp);
  } else if (activity === 'cigarette') {
    // Filter pinched neatly between extended index & middle fingers; glowing ember pointing away!
    cigaretteProp = new THREE.Group();
    const paperMat = new THREE.MeshStandardMaterial({ color: '#e6e4de', roughness: 0.88 });
    const filterMat = new THREE.MeshStandardMaterial({ color: '#c88848', roughness: 0.82 });
    cigEmberMat = new THREE.MeshStandardMaterial({
      color: '#ff4800',
      emissive: new THREE.Color('#ff3c00'),
      emissiveIntensity: 2.2,
      roughness: 0.4,
    });

    const body = new THREE.Mesh(geos.cigBody, paperMat);
    body.rotation.z = Math.PI * 0.5;
    body.position.set(-0.037, 0, 0);
    cigaretteProp.add(body);

    const filter = new THREE.Mesh(geos.cigFilter, filterMat);
    filter.rotation.z = Math.PI * 0.5;
    filter.position.set(0.0, 0, 0);
    cigaretteProp.add(filter);

    const ember = new THREE.Mesh(geos.cigEmber, cigEmberMat);
    ember.position.set(-0.066, 0, 0);
    cigaretteProp.add(ember);

    cigaretteProp.position.set(-0.014, -0.118, 0.018);
    cigaretteProp.rotation.set(0.08, -0.25, -0.18);
    rightHandGrp.add(cigaretteProp);

    for (let s = 0; s < 3; s++) {
      const spMat = new THREE.SpriteMaterial({
        map: textures.raindropMap,
        color: '#c8d4e0',
        transparent: true,
        opacity: 0.24,
        depthWrite: false,
      });
      const sp = new THREE.Sprite(spMat);
      sp.scale.set(0.14, 0.14, 1);
      chest.add(sp);
      smokePuffs.push(sp);
    }
  }

  return {
    root,
    pelvis,
    spine,
    chest,
    neck,
    head,
    leftShoulder,
    leftElbow,
    leftHandGrp,
    rightShoulder,
    rightElbow,
    rightHandGrp,
    leftHip,
    leftKnee,
    leftAnkle,
    rightHip,
    rightKnee,
    rightAnkle,
    coatTailBone,
    scarfTailBone,
    scarfSideTailBone,
    hairTailBone: hairBuilt.hairTailBone,
    jacketFlapLeft,
    jacketFlapRight,
    eyelidLeft: leftEye.upperLidPivot,
    eyelidRight: rightEye.upperLidPivot,
    eyeballLeft: leftEye.eyeballMesh,
    eyeballRight: rightEye.eyeballMesh,
    browLeft: leftEye.browMesh,
    browRight: rightEye.browMesh,
    windUniform,
    activity,
    newspaperProp,
    phoneProp,
    cigaretteProp,
    cigEmberMat,
    smokePuffs,
    build,
    outfit,
    heightScale,
    standingPelvisY,
    seatedPelvisY,
  };
}

// Zero-GC scratch vectors/quaternions for exact FK alignment of held props (newspaper & smoke!)
const _fkQ1 = new THREE.Quaternion();
const _fkQ2 = new THREE.Quaternion();
const _fkV1 = new THREE.Vector3();
const _fkV2 = new THREE.Vector3();

function computeHandPalmInChest(
  shoulder: THREE.Bone,
  elbow: THREE.Bone,
  out: THREE.Vector3
): THREE.Vector3 {
  _fkQ1.setFromEuler(shoulder.rotation);
  _fkQ2.setFromEuler(elbow.rotation);
  // Elbow position in chest space
  _fkV1.copy(elbow.position).applyQuaternion(_fkQ1).add(shoulder.position);
  // Hand palm center (0, -0.305, 0) in elbow space -> chest space
  _fkV2.set(0, -0.305, 0).applyQuaternion(_fkQ2).applyQuaternion(_fkQ1);
  return out.copy(_fkV1).add(_fkV2);
}

// Smooth natural gaze-and-pause curve (humans glance, settle on a point, then shift — never metronomic!)
function naturalGazePlateau(t: number, sharpness = 2.2): number {
  return Math.tanh(Math.sin(t) * sharpness);
}

// =========================================================================
// BIOMECHANICAL POSE ANIMATOR + LIVING FACE + CONTRAPPOSTO + CLOTH WIND!
// =========================================================================
export function applyHumanPose(rig: HumanRig, params: HumanPoseParams): void {
  const { mode, elapsed, phase } = params;
  const sway = params.railSway ?? 0;
  const wind = params.windStrength ?? 0.28;
  const vStyle = params.variantStyle ?? 0;
  // Multi-harmonic natural chest breathing (gentle inhale & slightly slower relaxed exhale)
  const breath = (Math.sin(elapsed * 1.85 + phase) + Math.sin(elapsed * 3.7 + phase) * 0.16) * 0.013;

  // Drive live GPU vertex cloth waves (calm gentle ripple indoors, full billowing gusts outdoors!)
  CLOTH_WIND_TIME_UNIFORM.value = elapsed;
  rig.windUniform.value = mode === 'walking' ? Math.max(wind, 0.58) : wind;

  // Layered organic macro wind gust simulation for coats, dual scarf tails, lapels & flowing hair
  const windGust =
    (0.55 + 0.45 * Math.sin(elapsed * 1.45 + phase * 0.7)) *
    (Math.sin(elapsed * 4.6 + phase * 1.9) * 0.65 +
      Math.sin(elapsed * 9.8 + phase * 3.1) * 0.35);
  const windGust2 =
    (0.55 + 0.45 * Math.cos(elapsed * 1.32 + phase * 1.1)) *
    (Math.sin(elapsed * 5.2 + phase * 2.5 + 1.2) * 0.65 +
      Math.cos(elapsed * 10.4 + phase * 1.8) * 0.35);
  const clothFlutter = wind * windGust;
  const clothFlutter2 = wind * windGust2;

  if (rig.scarfTailBone) {
    rig.scarfTailBone.rotation.x = -0.12 - Math.abs(clothFlutter) * 0.44 - wind * 0.22;
    rig.scarfTailBone.rotation.z = -0.14 + clothFlutter * 0.56;
  }
  if (rig.scarfSideTailBone) {
    rig.scarfSideTailBone.rotation.x = -0.10 - Math.abs(clothFlutter2) * 0.38 - wind * 0.18;
    rig.scarfSideTailBone.rotation.z = 0.16 + clothFlutter2 * 0.48;
  }
  if (rig.hairTailBone) {
    rig.hairTailBone.rotation.x = 0.06 + Math.abs(clothFlutter) * 0.32 + wind * 0.14;
    rig.hairTailBone.rotation.z = clothFlutter * 0.38;
  }
  if (rig.jacketFlapLeft && rig.jacketFlapRight) {
    rig.jacketFlapLeft.rotation.y = -0.18 - wind * 0.26 + clothFlutter * 0.32;
    rig.jacketFlapLeft.rotation.x = -wind * 0.1 - Math.abs(clothFlutter) * 0.18;
    rig.jacketFlapRight.rotation.y = 0.18 + wind * 0.26 + clothFlutter * 0.32;
    rig.jacketFlapRight.rotation.x = -wind * 0.1 - Math.abs(clothFlutter) * 0.18;
  }

  // Organic periodic eye blinking + subtle quick double-blink rhythm
  const blinkPeriod = 3.9 + ((vStyle * 0.37) % 1.4);
  const blinkCycle = (((elapsed + phase * 1.37) % blinkPeriod) + blinkPeriod) % blinkPeriod;
  const blinkAmt = blinkCycle < 0.15 ? Math.sin((blinkCycle / 0.15) * Math.PI) : 0;

  // Living 3D eye saccades (quick darting focal fixations) + subtle 3D eyebrow micro-expressions!
  const isReadingProp =
    (mode === 'seated' || mode === 'standing_idle' || mode === 'standing_strap') &&
    (rig.activity === 'phone' || rig.activity === 'newspaper');
  const saccadeYaw = isReadingProp
    ? Math.tanh(Math.sin(elapsed * 2.1 + phase * 1.7) * 3.2) * 0.11
    : Math.tanh(Math.sin(elapsed * 0.85 + phase * 1.9) * 3.8) * 0.21;
  const saccadePitch = isReadingProp
    ? 0.14 + Math.tanh(Math.sin(elapsed * 1.2 + phase) * 2.5) * 0.05
    : Math.tanh(Math.sin(elapsed * 0.58 + phase * 2.3) * 2.8) * 0.08;
  rig.eyeballLeft.rotation.set(saccadePitch, saccadeYaw, 0);
  rig.eyeballRight.rotation.set(saccadePitch, saccadeYaw, 0);

  // Upper eyelid follows eye pitch slightly for natural realism + blinks cleanly
  const lidPitch = -0.24 + saccadePitch * 0.42 + blinkAmt * 0.58;
  rig.eyelidLeft.rotation.x = lidPitch;
  rig.eyelidRight.rotation.x = lidPitch;

  // Subtle eyebrow lift on upward/sideways glances, gentle focused knit when reading phone/newspaper
  const browExpr = isReadingProp
    ? -0.0014 + Math.sin(elapsed * 0.9 + phase) * 0.0006
    : Math.max(0, -saccadePitch) * 0.022 + Math.sin(elapsed * 0.55 + phase * 1.3) * 0.0012;
  const browAsym = Math.sin(elapsed * 0.38 + phase * 2.1) * 0.0007;
  rig.browLeft.position.y = 0.1118 + browExpr + browAsym;
  rig.browRight.position.y = 0.1118 + browExpr - browAsym;
  rig.browLeft.rotation.z = 0.085 + (isReadingProp ? -0.055 : browExpr * 18.0);
  rig.browRight.rotation.z = -0.085 - (isReadingProp ? -0.055 : browExpr * 18.0);

  const showProps = mode === 'seated' || mode === 'standing_idle' || mode === 'standing_strap';
  if (rig.newspaperProp) {
    rig.newspaperProp.visible = showProps && mode !== 'standing_strap';
  }
  if (rig.phoneProp) {
    rig.phoneProp.visible = showProps;
  }
  if (rig.cigaretteProp) {
    rig.cigaretteProp.visible = showProps;
  }

  const cigCycle = (((elapsed * 0.22 + phase * 0.37) % 1) + 1) % 1;
  const puffFactor =
    rig.activity === 'cigarette' && showProps
      ? Math.sin(THREE.MathUtils.clamp((cigCycle - 0.08) / 0.22, 0, 1) * Math.PI)
      : 0;
  if (rig.cigEmberMat) {
    rig.cigEmberMat.emissiveIntensity = 1.6 + puffFactor * 2.8 + Math.sin(elapsed * 9 + phase) * 0.25;
  }
  if (rig.smokePuffs.length > 0) {
    const activeSmoke = rig.activity === 'cigarette' && showProps;
    for (let s = 0; s < rig.smokePuffs.length; s++) {
      const sp = rig.smokePuffs[s];
      sp.visible = activeSmoke;
      if (!activeSmoke) continue;
      const t = (((elapsed * 0.42 + s / rig.smokePuffs.length + phase * 0.2) % 1) + 1) % 1;
      const originX = 0.16 - puffFactor * 0.13;
      const originY = 0.36 + puffFactor * 0.15;
      const originZ = 0.32 - puffFactor * 0.14;
      const driftX = Math.sin(elapsed * 2.1 + s * 2.3 + phase) * 0.06 * t + wind * 0.16 * t;
      sp.position.set(originX + driftX, originY + t * 0.48, originZ + t * 0.08);
      const sz = 0.06 + t * 0.24;
      sp.scale.set(sz, sz, 1);
      (sp.material as THREE.SpriteMaterial).opacity =
        Math.sin(t * Math.PI) * (0.24 + puffFactor * 0.16);
    }
  }

  // Reset wrists & neck cleanly to neutral before pose-specific shaping
  rig.leftHandGrp.rotation.set(0, 0, 0);
  rig.rightHandGrp.rotation.set(0, 0, 0);
  rig.neck.rotation.set(0, 0, 0);

  const applyActivityUpperPose = (isStandingStrap: boolean) => {
    if (rig.activity === 'newspaper' && !isStandingStrap) {
      const pageRustle = Math.sin(elapsed * 1.05 + phase) * 0.018;
      rig.leftShoulder.rotation.set(-0.62 + pageRustle, 0.12, 0.05);
      rig.leftElbow.rotation.set(-1.08, 0, -0.08);
      rig.leftHandGrp.rotation.set(0.12, -0.32, 0.08);

      rig.rightShoulder.rotation.set(-0.62 - pageRustle, -0.12, -0.05);
      rig.rightElbow.rotation.set(-1.08, 0, 0.08);
      rig.rightHandGrp.rotation.set(0.12, 0.32, -0.08);

      const readYaw = naturalGazePlateau(elapsed * 0.36 + phase, 1.8) * 0.11;
      rig.neck.rotation.set(0.08, readYaw * 0.35, 0);
      rig.head.rotation.set(
        0.18 + Math.sin(elapsed * 0.55 + phase) * 0.025,
        readYaw * 0.65,
        Math.sin(elapsed * 0.3 + phase) * 0.025
      );

      // Lock the newspaper margins EXACTLY between the left & right pinching hands for EVERY body build!
      if (rig.newspaperProp) {
        const lPalm = computeHandPalmInChest(rig.leftShoulder, rig.leftElbow, _fkV1);
        const lx = lPalm.x;
        const ly = lPalm.y;
        const lz = lPalm.z;
        const rPalm = computeHandPalmInChest(rig.rightShoulder, rig.rightElbow, _fkV2);
        const spanX = Math.max(0.24, Math.abs(rPalm.x - lx));
        rig.newspaperProp.position.set(
          (lx + rPalm.x) * 0.5,
          (ly + rPalm.y) * 0.5 + 0.042,
          (lz + rPalm.z) * 0.5 + 0.014
        );
        rig.newspaperProp.scale.set((spanX + 0.028) / 0.42, 1.0, 1.0);
        rig.newspaperProp.rotation.set(-0.34, 0, pageRustle * 0.7);
      }
      return true;
    }
    if (rig.activity === 'phone') {
      const scrollFlick = Math.sin(elapsed * 2.8 + phase) * 0.018;
      if (isStandingStrap) {
        rig.leftShoulder.rotation.set(-2.55, 0.08, 0.12);
        rig.leftElbow.rotation.set(-0.34, 0, 0);
        rig.leftHandGrp.rotation.set(0.18, -0.3, 0.12);
      } else {
        // Natural relaxed left arm hanging softly by hip/waist while right hand holds phone!
        rig.leftShoulder.rotation.set(-0.10 + breath * 1.4, 0.06, 0.045);
        rig.leftElbow.rotation.set(-0.32, 0, -0.06);
        rig.leftHandGrp.rotation.set(0, -0.10, 0);
      }
      // Ergonomic chest-height smartphone reading pose: forearm supinated so upright screen faces eyes cleanly!
      rig.rightShoulder.rotation.set(-0.56, -0.28, -0.06);
      rig.rightElbow.rotation.set(-1.32 + scrollFlick, 0, 0.22);
      rig.rightHandGrp.rotation.set(0.14, 0.72, -0.18);
      // Occasional brief glance up from phone, then natural return to screen
      const glanceUp = Math.max(0, Math.sin(elapsed * 0.32 + phase * 1.7) - 0.72) * 0.65;
      rig.neck.rotation.set(0.10 - glanceUp * 0.4, -0.02, 0);
      rig.head.rotation.set(
        0.22 - glanceUp * 0.75 + Math.sin(elapsed * 0.65 + phase) * 0.022,
        -0.05 + glanceUp * 0.22,
        -0.03
      );
      return true;
    }
    if (rig.activity === 'cigarette') {
      if (isStandingStrap) {
        rig.leftShoulder.rotation.set(-2.55, 0.08, 0.12);
        rig.leftElbow.rotation.set(-0.34, 0, 0);
        rig.leftHandGrp.rotation.set(0.18, -0.3, 0.12);
      } else {
        rig.leftShoulder.rotation.set(-0.12 + breath * 1.2, 0.06, 0.048);
        rig.leftElbow.rotation.set(-0.36, 0, -0.06);
      }
      // Smoothly bring V-gripped cigarette from relaxed chest poise up to lips during a puff!
      rig.rightShoulder.rotation.set(-0.48 - puffFactor * 0.54, -0.16 - puffFactor * 0.26, -0.08);
      rig.rightElbow.rotation.set(-0.98 - puffFactor * 0.78, 0, 0.2 + puffFactor * 0.22);
      rig.rightHandGrp.rotation.set(-0.12 - puffFactor * 0.14, 0.52 + puffFactor * 0.52, 0.14);
      const smokeLook = naturalGazePlateau(elapsed * 0.34 + phase, 2.0) * 0.18 * (1 - puffFactor * 0.75);
      rig.neck.rotation.set(-puffFactor * 0.04, smokeLook * 0.35, 0);
      rig.head.rotation.set(0.03 - puffFactor * 0.09, smokeLook * 0.65, 0.02);
      return true;
    }
    return false;
  };

  if (mode === 'seated') {
    rig.pelvis.position.set(0, rig.seatedPelvisY, 0.04);
    rig.pelvis.rotation.set(-0.08, 0, sway * 0.24);
    rig.coatTailBone.rotation.set(-0.52, 0, clothFlutter * 0.08);

    rig.spine.rotation.set(0.06 + breath, 0, sway * 0.45);
    rig.chest.rotation.set(breath * 0.7, 0, 0);

    const legStyle = vStyle % 3;
    rig.leftHip.rotation.set(-1.46, legStyle === 1 ? -0.12 : 0.06, -0.05);
    rig.leftKnee.rotation.set(1.42, 0, 0);
    rig.leftAnkle.rotation.set(0.04, 0, 0);
    rig.rightHip.rotation.set(-1.46, legStyle === 2 ? 0.12 : -0.06, 0.05);
    rig.rightKnee.rotation.set(1.42, 0, 0);
    rig.rightAnkle.rotation.set(0.04, 0, 0);

    if (!applyActivityUpperPose(false)) {
      const lookYaw = naturalGazePlateau(elapsed * 0.36 + phase, 2.1) * 0.26;
      const lookPitch = naturalGazePlateau(elapsed * 0.24 + phase * 1.4, 1.8) * 0.07;
      rig.neck.rotation.set(lookPitch * 0.35, lookYaw * 0.38, 0);
      rig.head.rotation.set(lookPitch * 0.65, lookYaw * 0.62, Math.sin(elapsed * 0.32 + phase) * 0.035);

      const armVar = vStyle % 3;
      if (armVar === 0) {
        rig.leftShoulder.rotation.set(-0.42, 0.16, 0.07);
        rig.leftElbow.rotation.set(-0.92, 0, -0.22);
        rig.rightShoulder.rotation.set(-0.42, -0.16, -0.07);
        rig.rightElbow.rotation.set(-0.92, 0, 0.22);
      } else if (armVar === 1) {
        rig.leftShoulder.rotation.set(-0.56, 0.34, 0.10);
        rig.leftElbow.rotation.set(-1.38, 0, -0.40);
        rig.rightShoulder.rotation.set(-0.52, -0.34, -0.10);
        rig.rightElbow.rotation.set(-1.34, 0, 0.40);
      } else {
        rig.leftShoulder.rotation.set(-0.34, 0.10, 0.08);
        rig.leftElbow.rotation.set(-0.78, 0, -0.16);
        rig.rightShoulder.rotation.set(-0.5, -0.22, -0.08);
        rig.rightElbow.rotation.set(-1.1, 0, 0.26);
      }
    }
    return;
  }

  if (mode === 'worker_desk') {
    rig.pelvis.position.set(0, rig.seatedPelvisY + 0.04, 0);
    rig.pelvis.rotation.set(-0.04, 0, 0);
    rig.coatTailBone.rotation.set(-0.36, 0, 0);
    const deskTurn = naturalGazePlateau(elapsed * 0.42 + phase, 2.0) * 0.12;
    rig.spine.rotation.set(0.1 + breath, deskTurn, 0);
    rig.chest.rotation.set(breath, 0, 0);
    rig.neck.rotation.set(0.03, deskTurn * 0.8, 0);
    rig.head.rotation.set(0.05, deskTurn * 1.4, 0);

    const typeMotion = Math.sin(elapsed * 4.8 + phase) * 0.048;
    rig.leftShoulder.rotation.set(-0.74, 0.16, 0.08);
    rig.leftElbow.rotation.set(-0.92 + typeMotion, 0, -0.10);
    rig.rightShoulder.rotation.set(-0.74, -0.16, -0.08);
    rig.rightElbow.rotation.set(-0.92 - typeMotion, 0, 0.10);

    rig.leftHip.rotation.set(-1.38, 0.04, 0);
    rig.leftKnee.rotation.set(1.36, 0, 0);
    rig.rightHip.rotation.set(-1.38, -0.04, 0);
    rig.rightKnee.rotation.set(1.36, 0, 0);
    return;
  }

  if (mode === 'worker_guide') {
    const wShift = naturalGazePlateau(elapsed * 0.28 + phase, 1.8); // -1..+1 weight transfer
    const rRelax = Math.max(0, -wShift);
    const lRelax = Math.max(0, wShift);
    rig.pelvis.position.set(wShift * 0.022, rig.standingPelvisY - 0.012, 0);
    rig.pelvis.rotation.set(0.01, -wShift * 0.04, -wShift * 0.038);
    rig.coatTailBone.rotation.set(
      0.08 + Math.abs(clothFlutter) * 0.22 + wind * 0.1,
      0,
      clothFlutter * 0.22
    );
    const gTurn = naturalGazePlateau(elapsed * 0.48 + phase, 2.0);
    rig.spine.rotation.set(breath, gTurn * 0.12, wShift * 0.032);
    rig.chest.rotation.set(breath * 0.8, 0, wShift * 0.016);
    rig.neck.rotation.set(0, gTurn * 0.09, 0);
    rig.head.rotation.set(0.02, gTurn * 0.18, 0);

    const wave = Math.sin(elapsed * 3.1 + phase) * 0.22;
    rig.rightShoulder.rotation.set(-1.12 + wave, -0.16, -0.28);
    rig.rightElbow.rotation.set(-0.68 + wave * 0.4, 0, 0);
    rig.leftShoulder.rotation.set(-0.12 + breath, 0.08, 0.055);
    rig.leftElbow.rotation.set(-0.34, 0, -0.04);

    rig.leftHip.rotation.set(-0.04 - lRelax * 0.08, -0.06 - lRelax * 0.08, -0.03 + wShift * 0.03);
    rig.leftKnee.rotation.set(0.06 + lRelax * 0.16, 0, 0);
    rig.leftAnkle.rotation.set(-0.02 - lRelax * 0.08, 0, 0);
    rig.rightHip.rotation.set(-0.04 - rRelax * 0.08, 0.06 + rRelax * 0.08, 0.03 + wShift * 0.03);
    rig.rightKnee.rotation.set(0.06 + rRelax * 0.16, 0, 0);
    rig.rightAnkle.rotation.set(-0.02 - rRelax * 0.08, 0, 0);
    return;
  }

  if (mode === 'standing_strap') {
    // Organic balanced contrapposto while holding metro strap + absorbing subtle rail sway
    const wShift = naturalGazePlateau(elapsed * 0.22 + phase, 1.8) * 0.72;
    const rRelax = Math.max(0, -wShift);
    const lRelax = Math.max(0, wShift);
    rig.pelvis.position.set(wShift * 0.020 + sway * 0.015, rig.standingPelvisY - 0.010, 0);
    rig.pelvis.rotation.set(0.015, -wShift * 0.04, -wShift * 0.035 + sway * 0.32);
    rig.coatTailBone.rotation.set(
      0.06 + Math.abs(clothFlutter) * 0.2 + wind * 0.08,
      0,
      clothFlutter * 0.22
    );
    rig.spine.rotation.set(0.01 + breath, wShift * 0.03, wShift * 0.028 + sway * 0.65);
    rig.chest.rotation.set(breath * 0.75, 0, wShift * 0.014);

    rig.leftHip.rotation.set(-0.04 - lRelax * 0.09, -0.07 - lRelax * 0.08, -0.035 + wShift * 0.03);
    rig.leftKnee.rotation.set(0.06 + lRelax * 0.17, 0, 0);
    rig.leftAnkle.rotation.set(-0.02 - lRelax * 0.08, 0, 0);
    rig.rightHip.rotation.set(-0.04 - rRelax * 0.09, 0.07 + rRelax * 0.08, 0.035 + wShift * 0.03);
    rig.rightKnee.rotation.set(0.06 + rRelax * 0.17, 0, 0);
    rig.rightAnkle.rotation.set(-0.02 - rRelax * 0.08, 0, 0);

    if (!applyActivityUpperPose(true)) {
      const lookYaw = naturalGazePlateau(elapsed * 0.34 + phase, 2.2) * 0.28;
      const lookPitch = naturalGazePlateau(elapsed * 0.23 + phase * 1.3, 1.8) * 0.06;
      rig.neck.rotation.set(lookPitch * 0.35, lookYaw * 0.38, -sway * 0.15);
      rig.head.rotation.set(lookPitch * 0.65, lookYaw * 0.62, -sway * 0.22 + wShift * 0.03);
      const useRight = vStyle % 2 === 0;
      if (useRight) {
        rig.rightShoulder.rotation.set(-2.55, -0.1, -0.14);
        rig.rightElbow.rotation.set(-0.34, 0, 0);
        rig.leftShoulder.rotation.set(-0.10 + sway * 0.32 + breath, 0.06, 0.048);
        rig.leftElbow.rotation.set(-0.32, 0, -0.05);
      } else {
        rig.leftShoulder.rotation.set(-2.55, 0.1, 0.14);
        rig.leftElbow.rotation.set(-0.34, 0, 0);
        rig.rightShoulder.rotation.set(-0.10 - sway * 0.32 + breath, -0.06, -0.048);
        rig.rightElbow.rotation.set(-0.32, 0, 0.05);
      }
    }
    return;
  }

  if (mode === 'standing_idle') {
    // Natural human contrapposto: resting weight on one hip/leg with slow, organic weight transfers!
    const stanceSide = vStyle % 2 === 0 ? 1 : -1;
    const wShift = THREE.MathUtils.clamp(
      stanceSide * 0.42 + naturalGazePlateau(elapsed * 0.24 + phase, 1.9) * 0.62,
      -1,
      1
    );
    const lRelax = Math.max(0, wShift); // >0 when resting on right leg, so left knee relaxes!
    const rRelax = Math.max(0, -wShift); // >0 when resting on left leg, so right knee relaxes!
    const settleDrop = Math.abs(wShift) * 0.015;

    rig.pelvis.position.set(wShift * 0.030, rig.standingPelvisY - settleDrop, 0);
    rig.pelvis.rotation.set(0.015, -wShift * 0.065, -wShift * 0.052);
    rig.coatTailBone.rotation.set(
      0.08 + Math.abs(clothFlutter) * 0.28 + wind * 0.14,
      0,
      clothFlutter * 0.32 - wShift * 0.04
    );
    // Natural spine S-curve counter-tilting over the loaded hip + subtle breathing
    rig.spine.rotation.set(0.012 + breath, wShift * 0.045, wShift * 0.044);
    rig.chest.rotation.set(breath * 0.85, wShift * 0.025, wShift * 0.022);

    // Loaded stance leg stays tall & straight; relaxed leg bends softly at the knee & turns gently out!
    rig.leftHip.rotation.set(
      -0.02 - lRelax * 0.12,
      -0.07 - lRelax * 0.10,
      -0.025 + wShift * 0.048
    );
    rig.leftKnee.rotation.set(0.04 + lRelax * 0.22, 0, 0);
    rig.leftAnkle.rotation.set(-0.02 - lRelax * 0.10, 0, -wShift * 0.02);

    rig.rightHip.rotation.set(
      -0.02 - rRelax * 0.12,
      0.07 + rRelax * 0.10,
      0.025 + wShift * 0.048
    );
    rig.rightKnee.rotation.set(0.04 + rRelax * 0.22, 0, 0);
    rig.rightAnkle.rotation.set(-0.02 - rRelax * 0.10, 0, -wShift * 0.02);

    if (!applyActivityUpperPose(false)) {
      const lookYaw = naturalGazePlateau(elapsed * 0.34 + phase, 2.2) * 0.29;
      const lookPitch = naturalGazePlateau(elapsed * 0.22 + phase * 1.4, 1.8) * 0.065;
      rig.neck.rotation.set(lookPitch * 0.36, lookYaw * 0.38, -wShift * 0.02);
      rig.head.rotation.set(
        lookPitch * 0.64,
        lookYaw * 0.62,
        -wShift * 0.032 + Math.sin(elapsed * 0.28 + phase) * 0.025
      );

      // Relaxed, natural hanging shoulders (close to torso, never awkward A-pose!) + subtle weight asymmetry
      const idleVar = vStyle % 3;
      if (idleVar === 0) {
        rig.leftShoulder.rotation.set(-0.07 + breath * 1.6, 0.05, 0.042 - wShift * 0.015);
        rig.leftElbow.rotation.set(-0.26 - lRelax * 0.08, 0, -0.05);
        rig.rightShoulder.rotation.set(-0.10 - breath * 1.2, -0.05, -0.042 - wShift * 0.015);
        rig.rightElbow.rotation.set(-0.32 - rRelax * 0.08, 0, 0.05);
      } else if (idleVar === 1) {
        // Casual relaxed stance with one hand gently raised near coat pocket / waist
        rig.leftShoulder.rotation.set(-0.22 + breath * 1.4, 0.14, 0.055);
        rig.leftElbow.rotation.set(-0.68, 0, -0.18);
        rig.rightShoulder.rotation.set(-0.08 - breath * 1.2, -0.05, -0.042);
        rig.rightElbow.rotation.set(-0.28, 0, 0.05);
      } else {
        // Lightly folded relaxed arms across lower torso
        rig.leftShoulder.rotation.set(-0.32 + breath * 1.4, 0.24, 0.065);
        rig.leftElbow.rotation.set(-1.12, 0, -0.32);
        rig.rightShoulder.rotation.set(-0.30 - breath * 1.2, -0.24, -0.065);
        rig.rightElbow.rotation.set(-1.08, 0, 0.32);
      }
    }
    return;
  }

  // Smooth, grounded biomechanical walking gait (natural hip sway/drop, soft knee drive, relaxed arms!)
  const w = params.walkCycle ?? elapsed * 6.8 + phase;
  const sinW = Math.sin(w);
  const cosW = Math.cos(w);
  const doubleBounce = Math.abs(cosW) * 0.028;

  rig.pelvis.position.set(sinW * 0.016, rig.standingPelvisY - 0.016 + doubleBounce, 0);
  rig.pelvis.rotation.set(0.035, sinW * 0.085, -sinW * 0.042);
  rig.coatTailBone.rotation.set(
    0.16 + Math.abs(sinW) * 0.18 + wind * 0.18 + Math.abs(clothFlutter) * 0.24,
    0,
    clothFlutter * 0.3
  );
  rig.spine.rotation.set(0.035 + breath * 0.6, -sinW * 0.11, sinW * 0.034);
  rig.chest.rotation.set(breath * 0.7, -sinW * 0.04, 0);
  const walkLook = naturalGazePlateau(elapsed * 0.42 + phase, 1.9) * 0.14;
  rig.neck.rotation.set(-0.01, walkLook * 0.38, 0);
  rig.head.rotation.set(-0.015, walkLook * 0.62, -sinW * 0.014);

  const lStride = sinW * 0.52;
  const rStride = -sinW * 0.52;
  rig.leftHip.rotation.set(-lStride, -0.03, -0.015 + sinW * 0.018);
  rig.leftKnee.rotation.set(Math.max(0.04, -cosW * 0.64 + 0.11), 0, 0);
  rig.leftAnkle.rotation.set(lStride * 0.28 - Math.max(0, -cosW) * 0.12, 0, 0);

  rig.rightHip.rotation.set(-rStride, 0.03, 0.015 + sinW * 0.018);
  rig.rightKnee.rotation.set(Math.max(0.04, cosW * 0.64 + 0.11), 0, 0);
  rig.rightAnkle.rotation.set(rStride * 0.28 - Math.max(0, cosW) * 0.12, 0, 0);

  rig.leftShoulder.rotation.set(sinW * 0.40 - 0.05, 0.04, 0.048);
  rig.leftElbow.rotation.set(-0.22 - Math.max(0, -sinW) * 0.34, 0, -0.04);
  rig.rightShoulder.rotation.set(-sinW * 0.40 - 0.05, -0.04, -0.048);
  rig.rightElbow.rotation.set(-0.22 - Math.max(0, sinW) * 0.34, 0, 0.04);
}
