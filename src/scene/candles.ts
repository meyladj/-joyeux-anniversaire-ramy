import * as THREE from 'three';
import { createSoftGlowTexture, createSoftSmokeTexture } from './textures';

export type CandleMode = 'digits' | 'twentyfour';

export interface CandleStateSummary {
  lit: number;
  total: number;
  allOut: boolean;
}

export interface CandleSystem {
  group: THREE.Group;
  getMode: () => CandleMode;
  setMode: (mode: CandleMode) => void;
  relightAll: () => void;
  extinguishByHit: (object: THREE.Object3D) => boolean;
  getInteractiveMeshes: () => THREE.Object3D[];
  update: (
    elapsed: number,
    dt: number,
    blowStrength: number,
    blowDirection: THREE.Vector3,
    onCandleOut?: (remaining: number) => void,
  ) => CandleStateSummary;
}

interface SingleCandle {
  id: number;
  group: THREE.Group;
  worldPos: THREE.Vector3;
  wickTopLocal: THREE.Vector3;
  flameMesh: THREE.Mesh;
  flameMat: THREE.ShaderMaterial;
  glowSprite: THREE.Sprite;
  emberMesh: THREE.Mesh;
  emberMat: THREE.MeshBasicMaterial;
  waxGlowUniform: { value: number };
  hitMesh: THREE.Mesh;
  lit: boolean;
  health: number; // 1.0 fully lit -> 0.0 out
  relightDelay: number;
  relightProgress: number;
  emberHeat: number; // 1.0 right after blowout -> decays over ~3s
  smokeTimer: number; // seconds remaining to emit curling smoke
  smokeSpawnAcc: number;
  seed: number;
  blowResistance: number;
}

interface SmokeParticle {
  sprite: THREE.Sprite;
  active: boolean;
  age: number;
  maxAge: number;
  vx: number;
  vy: number;
  vz: number;
  phase: number;
  spin: number;
  baseScale: number;
}

/**
 * Custom sculptural 3D "2" shape (uniform ~0.17 stroke, bevel-safe, zero self-intersection)
 */
function createDigitTwoShape(): THREE.Shape {
  const s = new THREE.Shape();
  s.moveTo(-0.33, 0.0);
  s.lineTo(0.33, 0.0);
  s.lineTo(0.33, 0.17);
  s.lineTo(-0.05, 0.17);
  s.bezierCurveTo(0.16, 0.36, 0.33, 0.55, 0.33, 0.76);
  s.bezierCurveTo(0.33, 0.97, 0.19, 1.08, 0.0, 1.08);
  s.bezierCurveTo(-0.2, 1.08, -0.33, 0.96, -0.33, 0.74);
  s.lineTo(-0.15, 0.74);
  s.bezierCurveTo(-0.15, 0.86, -0.09, 0.92, 0.0, 0.92);
  s.bezierCurveTo(0.1, 0.92, 0.15, 0.86, 0.15, 0.75);
  s.bezierCurveTo(0.15, 0.6, -0.02, 0.44, -0.33, 0.15);
  s.closePath();
  return s;
}

/**
 * Custom sculptural 3D "4" shape with crisp triangular counter-hole (bevel-safe)
 */
function createDigitFourShape(): THREE.Shape {
  const s = new THREE.Shape();
  s.moveTo(0.07, 0.0);
  s.lineTo(0.24, 0.0);
  s.lineTo(0.24, 0.24);
  s.lineTo(0.36, 0.24);
  s.lineTo(0.36, 0.4);
  s.lineTo(0.24, 0.4);
  s.lineTo(0.24, 1.08);
  s.lineTo(0.05, 1.08);
  s.lineTo(-0.35, 0.41);
  s.lineTo(-0.35, 0.24);
  s.lineTo(0.07, 0.24);
  s.closePath();

  const hole = new THREE.Path();
  hole.moveTo(-0.15, 0.4);
  hole.lineTo(0.07, 0.79);
  hole.lineTo(0.07, 0.4);
  hole.closePath();
  s.holes.push(hole);

  return s;
}

/**
 * Smooth sculpted flame teardrop revolution geometry (origin at wick tip y=0 -> peak y=1)
 */
function createFlameGeometry(): THREE.BufferGeometry {
  const pts: THREE.Vector2[] = [];
  const steps = 20;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    // Realistic aerodynamic teardrop profile: round bottom belly peaking around t=0.26, tapering cleanly to tip
    const r = Math.sin(Math.pow(t, 0.62) * Math.PI) * (1.0 - t * 0.22) * 0.22;
    pts.push(new THREE.Vector2(Math.max(0.001, r), t));
  }
  return new THREE.LatheGeometry(pts, 22);
}

/**
 * Custom Volumetric Blackbody GLSL Flame Shader:
 * - Translucent sapphire-blue oxygen intake base
 * - Incandescent HDR cream-white inner mantle (triggers subtle realistic UnrealBloomPass glow)
 * - Luminous golden-amber upper cone & soft crimson tip
 * - Real-time aerodynamic bending, fluttering & shrinking under breath airflow
 */
function createFlameShaderMaterial(seed: number): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uSeed: { value: seed },
      uBlow: { value: 0 },
      uBlowDir: { value: new THREE.Vector3(0, 0, -1) },
      uIntensity: { value: 1 },
    },
    vertexShader: /* glsl */ `
      uniform float uTime;
      uniform float uSeed;
      uniform float uBlow;
      uniform vec3 uBlowDir;
      uniform float uIntensity;

      varying float vHeight;
      varying vec3 vNormalView;
      varying vec3 vViewPos;

      void main() {
        vec3 pos = position;
        vHeight = clamp(pos.y, 0.0, 1.0);

        float t = uTime;
        // Organic gentle room-draft convection dance
        float swayX = sin(t * 4.4 + uSeed + vHeight * 3.8) * 0.032 +
                      sin(t * 9.7 + uSeed * 1.9 + vHeight * 6.5) * 0.015;
        float swayZ = cos(t * 3.9 + uSeed * 1.3 + vHeight * 3.4) * 0.030 +
                      cos(t * 8.9 + uSeed * 2.3 + vHeight * 6.0) * 0.014;

        // Turbulent aerodynamic flutter when blowing!
        float flutter = (sin(t * 28.0 + uSeed * 4.0 + vHeight * 11.0) * 0.65 +
                         cos(t * 41.0 + uSeed * 2.1 + vHeight * 15.0) * 0.35) * uBlow;

        float bendFactor = pow(vHeight, 1.55);
        pos.x += swayX * bendFactor;
        pos.z += swayZ * bendFactor;

        // Bend dramatically along the camera-forward breath vector & compress height slightly
        vec3 localWind = uBlowDir;
        pos.xz += localWind.xz * (uBlow * 0.78 * bendFactor);
        pos.x += flutter * 0.14 * bendFactor;
        pos.z -= flutter * 0.10 * bendFactor;

        // Stretch thinner and crouch lower under strong breath
        float heightScale = mix(0.18, 1.0, uIntensity) * (1.0 - uBlow * 0.26);
        float widthScale = mix(0.32, 1.0, uIntensity) * (1.0 - uBlow * 0.16 + sin(t * 11.0 + uSeed) * 0.04);
        pos.y *= heightScale;
        pos.xz *= widthScale;

        vec4 mvPosition = modelViewMatrix * vec4(pos, 1.0);
        vViewPos = -mvPosition.xyz;
        vNormalView = normalize(normalMatrix * normal);

        gl_Position = projectionMatrix * mvPosition;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uSeed;
      uniform float uBlow;
      uniform float uIntensity;

      varying float vHeight;
      varying vec3 vNormalView;
      varying vec3 vViewPos;

      void main() {
        if (uIntensity <= 0.01) discard;

        vec3 N = normalize(vNormalView);
        vec3 V = normalize(vViewPos);
        float ndotv = abs(dot(N, V));

        float flicker = 0.92 + 0.08 * sin(uTime * 16.0 + uSeed * 5.0 + vHeight * 8.0);

        // Multi-zone blackbody candle combustion palette (vivid in BOTH bright daylight and evening candlelight!)
        vec3 blueBase = vec3(0.18, 0.48, 1.35);
        vec3 whiteCore = vec3(1.45, 1.24, 0.78);
        vec3 goldenMid = vec3(1.38, 0.64, 0.08);
        vec3 orangeTip = vec3(1.12, 0.28, 0.02);

        // Vertical gradient from blue intake -> white-hot mantle -> golden cone -> amber tip
        vec3 col = mix(blueBase, whiteCore, smoothstep(0.08, 0.30, vHeight));
        col = mix(col, goldenMid, smoothstep(0.40, 0.72, vHeight));
        col = mix(col, orangeTip, smoothstep(0.72, 0.98, vHeight));

        // Hot luminous core brighter where viewing straight through center (high ndotv)
        float coreMask = pow(ndotv, 1.55) * smoothstep(0.12, 0.32, vHeight) * smoothstep(0.80, 0.38, vHeight);
        col += vec3(0.42, 0.32, 0.14) * coreMask;

        // Subtle cool hollow dark zone right at wick oxygen cone
        float wickHollow = smoothstep(0.24, 0.04, vHeight) * pow(ndotv, 2.2);
        col *= (1.0 - wickHollow * 0.45);

        // When heavily blown, flame turns slightly bluer/sparser right before snapping out
        col = mix(col, vec3(0.35, 0.62, 1.42), uBlow * 0.34 * (1.0 - vHeight));

        // Soft volumetric silhouette alpha (NormalBlending so flame stays crisp & fiery even over bright daylight backdrop!)
        float edgeFade = smoothstep(0.06, 0.72, pow(ndotv, 0.58));
        float bottomFade = smoothstep(0.0, 0.10, vHeight);
        float topFade = smoothstep(1.0, 0.80, vHeight);
        float alpha = clamp(edgeFade * bottomFade * topFade * uIntensity * 1.05, 0.0, 0.98);

        gl_FragColor = vec4(col * flicker * (0.78 + 0.32 * uIntensity), alpha);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.NormalBlending,
    side: THREE.DoubleSide,
  });
}

/**
 * Translucent Ivory-Champagne Beeswax Material with fake Subsurface Scattering (SSS)
 * driven dynamically by the live flame directly above the candle top!
 */
function createSubsurfaceWaxMaterial(
  baseHex: string,
  topY: number,
  glowDepth: number,
  glowUniform: { value: number },
): THREE.MeshPhysicalMaterial {
  const mat = new THREE.MeshPhysicalMaterial({
    color: baseHex,
    roughness: 0.34,
    metalness: 0.0,
    clearcoat: 0.24,
    clearcoatRoughness: 0.38,
    sheen: 0.32,
    sheenRoughness: 0.6,
    sheenColor: new THREE.Color('#ffcf96'),
  });

  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uWaxGlow = glowUniform;
    shader.uniforms.uWaxTopY = { value: topY };
    shader.uniforms.uWaxDepth = { value: glowDepth };

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
         varying vec3 vWaxLocalPos;`,
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
         vWaxLocalPos = position;`,
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
         uniform float uWaxGlow;
         uniform float uWaxTopY;
         uniform float uWaxDepth;
         varying vec3 vWaxLocalPos;`,
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
         float distTop = clamp((uWaxTopY - vWaxLocalPos.y) / uWaxDepth, 0.0, 1.0);
         float sssFalloff = pow(1.0 - distTop, 2.55);
         vec3 warmWaxSss = mix(vec3(0.82, 0.28, 0.03), vec3(1.12, 0.58, 0.14), pow(1.0 - distTop, 1.9));
         totalEmissiveRadiance += warmWaxSss * sssFalloff * uWaxGlow * 0.26;`,
      );
  };

  return mat;
}

/**
 * Adds organic melted wax drips beaded down the shoulder of a sculptural candle
 */
function addMeltedWaxDrips(
  parent: THREE.Group,
  waxMat: THREE.Material,
  originX: number,
  originY: number,
  frontZ: number,
  seed: number,
): void {
  const offsets = [
    { dx: -0.055, dz: frontZ + 0.01, len: 0.19, r: 0.02 },
    { dx: 0.045, dz: frontZ + 0.012, len: 0.13, r: 0.017 },
    { dx: -0.01, dz: -frontZ - 0.01, len: 0.16, r: 0.019 },
  ];
  offsets.forEach((d, idx) => {
    const dripLen = d.len * (0.85 + ((seed * 13 + idx * 7) % 10) * 0.03);
    const stem = new THREE.Mesh(
      new THREE.CylinderGeometry(d.r * 0.72, d.r, dripLen, 10),
      waxMat,
    );
    stem.position.set(originX + d.dx, originY - dripLen * 0.5, d.dz);
    parent.add(stem);

    const tear = new THREE.Mesh(new THREE.SphereGeometry(d.r * 1.18, 12, 10), waxMat);
    tear.scale.set(1.0, 1.25, 0.85);
    tear.position.set(originX + d.dx, originY - dripLen, d.dz);
    parent.add(tear);
  });
}

/**
 * Builds the complete dual-mode Candle & Dynamic Flame / Smoke System
 */
export function buildCandleSystem(
  cakeTopY: number,
  isPointInSlice: (x: number, z: number) => boolean,
): CandleSystem {
  const group = new THREE.Group();

  const glowTex = createSoftGlowTexture();
  const smokeTex = createSoftSmokeTexture();
  const sharedFlameGeo = createFlameGeometry();

  // Dynamic pooled flickering candlelights (2 shadow-free key lights + 1 soft shadow-casting hero light)
  // This keeps 60 FPS even in 24-candle mode while casting lush warm living light across the cocoa & plaque!
  const heroCandleLight = new THREE.PointLight('#ff9a3c', 5.2, 9.5, 1.55);
  heroCandleLight.position.set(0.0, cakeTopY + 1.45, 0.18);
  heroCandleLight.castShadow = true;
  heroCandleLight.shadow.mapSize.set(1024, 1024);
  heroCandleLight.shadow.bias = -0.0008;
  heroCandleLight.shadow.normalBias = 0.02;
  group.add(heroCandleLight);

  const warmFillLightA = new THREE.PointLight('#ffb15c', 2.4, 7.5, 1.7);
  warmFillLightA.position.set(-0.52, cakeTopY + 1.25, 0.35);
  group.add(warmFillLightA);

  const warmFillLightB = new THREE.PointLight('#ff842a', 2.2, 7.5, 1.7);
  warmFillLightB.position.set(0.55, cakeTopY + 1.25, -0.25);
  group.add(warmFillLightB);

  // Shared metallic gold pick material & charred cotton wick material
  const goldPickMat = new THREE.MeshStandardMaterial({
    color: '#e5bc63',
    roughness: 0.22,
    metalness: 0.94,
  });
  const wickMat = new THREE.MeshStandardMaterial({
    color: '#171513',
    roughness: 0.95,
    metalness: 0.0,
  });

  // --- Shared Rising Paraffin Smoke Particle Pool ---
  const smokeGroup = new THREE.Group();
  group.add(smokeGroup);
  const smokePool: SmokeParticle[] = [];
  for (let i = 0; i < 110; i++) {
    const mat = new THREE.SpriteMaterial({
      map: smokeTex,
      color: '#c4d2e4',
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });
    const sprite = new THREE.Sprite(mat);
    sprite.visible = false;
    smokeGroup.add(sprite);
    smokePool.push({
      sprite,
      active: false,
      age: 0,
      maxAge: 2.2,
      vx: 0,
      vy: 0.45,
      vz: 0,
      phase: Math.random() * Math.PI * 2,
      spin: (Math.random() - 0.5) * 1.4,
      baseScale: 0.14,
    });
  }
  let smokeCursor = 0;

  const spawnSmokePuff = (worldPos: THREE.Vector3, windDir: THREE.Vector3, burst: boolean) => {
    const p = smokePool[smokeCursor];
    smokeCursor = (smokeCursor + 1) % smokePool.length;
    p.active = true;
    p.age = 0;
    p.maxAge = burst ? 1.8 + Math.random() * 1.1 : 2.1 + Math.random() * 1.3;
    p.sprite.visible = true;
    p.sprite.position.set(
      worldPos.x + (Math.random() - 0.5) * 0.025,
      worldPos.y + 0.02,
      worldPos.z + (Math.random() - 0.5) * 0.025,
    );
    p.vx = windDir.x * (burst ? 0.32 : 0.08) + (Math.random() - 0.5) * 0.06;
    p.vy = burst ? 0.48 + Math.random() * 0.28 : 0.36 + Math.random() * 0.16;
    p.vz = windDir.z * (burst ? 0.32 : 0.08) + (Math.random() - 0.5) * 0.06;
    p.phase = Math.random() * Math.PI * 2;
    p.baseScale = burst ? 0.13 + Math.random() * 0.08 : 0.08 + Math.random() * 0.05;
    (p.sprite.material as THREE.SpriteMaterial).rotation = Math.random() * Math.PI * 2;
  };

  // Helper to attach wick + glowing ember + volumetric flame + soft bloom halo + raycast target
  const attachWickAndFlame = (
    id: number,
    candleGroup: THREE.Group,
    wickX: number,
    wickY: number,
    wickZ: number,
    flameScale: number,
    waxGlowUniform: { value: number },
    seed: number,
    blowResistance: number,
  ): SingleCandle => {
    // Slightly curved braided cotton wick
    const wickCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(wickX, wickY - 0.02, wickZ),
      new THREE.Vector3(wickX + 0.004, wickY + 0.055, wickZ + 0.003),
      new THREE.Vector3(wickX + 0.012, wickY + 0.115, wickZ + 0.006),
    ]);
    const wickMesh = new THREE.Mesh(
      new THREE.TubeGeometry(wickCurve, 8, 0.0095 * Math.min(1.15, flameScale), 6, false),
      wickMat,
    );
    candleGroup.add(wickMesh);

    const wickTipLocal = new THREE.Vector3(wickX + 0.012, wickY + 0.112, wickZ + 0.006);

    // Incandescent glowing ember tip (lights bright orange-red right after extinguishment!)
    const emberMat = new THREE.MeshBasicMaterial({
      color: '#ff4808',
      transparent: true,
      opacity: 0,
    });
    const emberMesh = new THREE.Mesh(new THREE.SphereGeometry(0.016, 10, 8), emberMat);
    emberMesh.position.copy(wickTipLocal);
    candleGroup.add(emberMesh);

    // Volumetric GLSL flame
    const flameMat = createFlameShaderMaterial(seed);
    const flameMesh = new THREE.Mesh(sharedFlameGeo, flameMat);
    flameMesh.position.set(wickTipLocal.x, wickTipLocal.y - 0.022, wickTipLocal.z);
    flameMesh.scale.set(0.46 * flameScale, 0.44 * flameScale, 0.46 * flameScale);
    candleGroup.add(flameMesh);

    // Soft additive bloom halo sprite behind flame (restrained so sculpted wax & flame detail stay crisp!)
    const glowMat = new THREE.SpriteMaterial({
      map: glowTex,
      color: '#ffa94d',
      transparent: true,
      opacity: 0.3,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const glowSprite = new THREE.Sprite(glowMat);
    glowSprite.position.set(wickTipLocal.x, wickTipLocal.y + 0.14 * flameScale, wickTipLocal.z);
    glowSprite.scale.set(0.46 * flameScale, 0.54 * flameScale, 1);
    candleGroup.add(glowSprite);

    // Invisible click-to-blow hitbox around flame
    const hitMesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.22 * Math.max(0.75, flameScale), 10, 8),
      new THREE.MeshBasicMaterial({ visible: false }),
    );
    hitMesh.position.set(wickTipLocal.x, wickTipLocal.y + 0.15 * flameScale, wickTipLocal.z);
    hitMesh.userData.candleId = id;
    candleGroup.add(hitMesh);

    return {
      id,
      group: candleGroup,
      worldPos: new THREE.Vector3(),
      wickTopLocal: wickTipLocal,
      flameMesh,
      flameMat,
      glowSprite,
      emberMesh,
      emberMat,
      waxGlowUniform,
      hitMesh,
      lit: true,
      health: 1.0,
      relightDelay: 0,
      relightProgress: 1.0,
      emberHeat: 0,
      smokeTimer: 0,
      smokeSpawnAcc: 0,
      seed,
      blowResistance,
    };
  };

  // --- Mode A: Sculpted Luxury Beeswax "2" and "4" Numeral Candles ---
  const digitsRoot = new THREE.Group();
  group.add(digitsRoot);
  const digitCandles: SingleCandle[] = [];

  const extrudeSettings: THREE.ExtrudeGeometryOptions = {
    depth: 0.14,
    bevelEnabled: true,
    bevelSegments: 7,
    steps: 1,
    bevelSize: 0.032,
    bevelThickness: 0.038,
    curveSegments: 32,
  };

  const buildNumeralCandle = (
    id: number,
    shape: THREE.Shape,
    xPos: number,
    zPos: number,
    rotY: number,
    wickX: number,
    seed: number,
  ): SingleCandle => {
    const cGroup = new THREE.Group();
    cGroup.position.set(xPos, cakeTopY + 0.06, zPos);
    cGroup.rotation.y = rotY;

    const waxGlowUniform = { value: 1.0 };
    const waxMat = createSubsurfaceWaxMaterial('#f5e8d0', 1.12, 0.56, waxGlowUniform);

    const geo = new THREE.ExtrudeGeometry(shape, extrudeSettings);
    // Center extrusion along Z so front & back are symmetric
    geo.translate(0, 0, -0.07);
    geo.computeVertexNormals();

    const mesh = new THREE.Mesh(geo, waxMat);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    cGroup.add(mesh);

    // Brushed gold collar band at base & delicate gold mounting pick inserted into the mascarpone
    const pick = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.015, 0.32, 12), goldPickMat);
    pick.position.set(wickX * 0.45, -0.14, 0);
    cGroup.add(pick);

    const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.058, 0.05, 16), goldPickMat);
    collar.position.set(wickX * 0.45, -0.015, 0);
    cGroup.add(collar);

    // Subtle glossy melted wax pool cup & beads near the top wick
    const pool = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.052, 0.024, 16), waxMat);
    pool.position.set(wickX, 1.11, 0);
    cGroup.add(pool);

    addMeltedWaxDrips(cGroup, waxMat, wickX, 1.1, 0.088, seed);

    digitsRoot.add(cGroup);
    return attachWickAndFlame(id, cGroup, wickX, 1.12, 0, 1.18, waxGlowUniform, seed, 0.92 + id * 0.14);
  };

  // Sculpted "2" on left-center, "4" on right-center (angled gently for sculptural depth!)
  digitCandles.push(buildNumeralCandle(0, createDigitTwoShape(), -0.46, -0.14, 0.08, 0.0, 1.37));
  digitCandles.push(buildNumeralCandle(1, createDigitFourShape(), 0.44, -0.18, -0.09, 0.155, 4.91));

  // --- Mode B: 24 Individual Slender Artisanal Wax Candles + Brushed Gold "24" Topper ---
  const twentyFourRoot = new THREE.Group();
  twentyFourRoot.visible = false;
  group.add(twentyFourRoot);
  const twentyFourCandles: SingleCandle[] = [];

  // Brushed gold slender keepsake "24" centerpiece topper for 24-candle mode
  const topperMat = new THREE.MeshStandardMaterial({
    color: '#ecc369',
    roughness: 0.22,
    metalness: 0.95,
  });
  const topperExtrude: THREE.ExtrudeGeometryOptions = {
    depth: 0.036,
    bevelEnabled: true,
    bevelSegments: 4,
    bevelSize: 0.012,
    bevelThickness: 0.012,
    curveSegments: 24,
  };
  const topperGroup = new THREE.Group();
  topperGroup.position.set(-0.04, cakeTopY + 0.34, -0.15);
  topperGroup.scale.setScalar(0.56);

  const g2 = new THREE.ExtrudeGeometry(createDigitTwoShape(), topperExtrude);
  g2.translate(-0.42, 0, -0.018);
  const m2 = new THREE.Mesh(g2, topperMat);
  m2.castShadow = true;
  topperGroup.add(m2);

  const g4 = new THREE.ExtrudeGeometry(createDigitFourShape(), topperExtrude);
  g4.translate(0.42, 0, -0.018);
  const m4 = new THREE.Mesh(g4, topperMat);
  m4.castShadow = true;
  topperGroup.add(m4);

  const topperPinL = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.012, 0.72, 10), topperMat);
  topperPinL.position.set(-0.42, -0.34, 0);
  topperGroup.add(topperPinL);

  const topperPinR = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.012, 0.72, 10), topperMat);
  topperPinR.position.set(0.56, -0.34, 0);
  topperGroup.add(topperPinR);

  twentyFourRoot.add(topperGroup);

  // Place 24 slender wax candles across two concentric rings, gracefully avoiding the plaque & slice seam
  const waxPalette = ['#f5e8cf', '#efe0c2', '#e8d5b3', '#f2e4cb'];
  const placements: Array<{ x: number; z: number; h: number }> = [];

  // Inner ring: 8 candles
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + 0.22;
    const r = 0.76;
    const x = Math.sin(a) * r;
    const z = Math.cos(a) * r;
    placements.push({ x, z, h: 0.72 + (i % 3) * 0.05 });
  }
  // Outer ring: 16 candles (keeping small window directly in front of plaque clear)
  let outerPlaced = 0;
  let step = 0;
  while (outerPlaced < 16 && step < 48) {
    const a = (step / 20) * Math.PI * 2 + 0.18;
    step++;
    const r = 1.42 + (outerPlaced % 2) * 0.14;
    const x = Math.sin(a) * r;
    const z = Math.cos(a) * r;
    // Avoid colliding directly into the front-left chocolate plaque AND avoid the slice boundary
    if (z > 0.96 && x > -1.05 && x < 0.52) continue;
    if (isPointInSlice(x, z) && Math.abs(Math.atan2(x, z) - 0.34) < 0.09) continue;
    placements.push({ x, z, h: 0.62 + (outerPlaced % 4) * 0.055 });
    outerPlaced++;
  }

  placements.slice(0, 24).forEach((pos, idx) => {
    const cGroup = new THREE.Group();
    cGroup.position.set(pos.x, cakeTopY - 0.02, pos.z);
    // Subtle natural hand-placed tilt
    cGroup.rotation.set(
      (Math.sin(idx * 2.1) * 0.035),
      idx * 0.7,
      (Math.cos(idx * 3.3) * 0.035),
    );

    const waxGlowUniform = { value: 1.0 };
    const waxMat = createSubsurfaceWaxMaterial(
      waxPalette[idx % waxPalette.length],
      pos.h,
      0.34,
      waxGlowUniform,
    );

    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.04, pos.h, 14), waxMat);
    body.position.y = pos.h * 0.5;
    body.castShadow = true;
    body.receiveShadow = true;
    cGroup.add(body);

    const holder = new THREE.Mesh(new THREE.CylinderGeometry(0.054, 0.046, 0.05, 14), goldPickMat);
    holder.position.y = 0.025;
    cGroup.add(holder);

    twentyFourRoot.add(cGroup);
    // Front candles blow out slightly earlier than back candles for realistic breath-wave progression!
    const depthFactor = 0.62 + ((1.6 - pos.z) / 3.2) * 0.68;
    twentyFourCandles.push(
      attachWickAndFlame(
        100 + idx,
        cGroup,
        0,
        pos.h,
        0,
        0.64,
        waxGlowUniform,
        10 + idx * 1.73,
        depthFactor,
      ),
    );
  });

  // --- Mode & State Management ---
  let mode: CandleMode = 'digits';
  const getActiveCandles = (): SingleCandle[] =>
    mode === 'digits' ? digitCandles : twentyFourCandles;

  const setMode = (nextMode: CandleMode) => {
    if (mode === nextMode) return;
    mode = nextMode;
    digitsRoot.visible = mode === 'digits';
    twentyFourRoot.visible = mode === 'twentyfour';
    relightAll();
  };

  const relightAll = () => {
    const list = getActiveCandles();
    list.forEach((c, idx) => {
      c.lit = true;
      c.health = 1.0;
      c.emberHeat = 0;
      c.smokeTimer = 0;
      c.relightDelay = idx * (mode === 'digits' ? 0.12 : 0.028);
      c.relightProgress = 0.0;
      c.flameMesh.visible = true;
      c.glowSprite.visible = true;
      c.emberMat.opacity = 0;
    });
  };

  const extinguishCandle = (
    c: SingleCandle,
    windDir: THREE.Vector3,
    onCandleOut?: (remaining: number) => void,
  ) => {
    if (!c.lit) return;
    c.lit = false;
    c.health = 0;
    c.emberHeat = 1.0;
    c.smokeTimer = 4.2;
    c.smokeSpawnAcc = 0;
    c.flameMesh.visible = false;
    c.glowSprite.visible = false;

    c.group.updateWorldMatrix(true, false);
    c.worldPos.copy(c.wickTopLocal).applyMatrix4(c.group.matrixWorld);

    // Initial puff burst of paraffin smoke!
    for (let i = 0; i < 4; i++) {
      spawnSmokePuff(c.worldPos, windDir, true);
    }

    const remaining = getActiveCandles().filter((x) => x.lit).length;
    onCandleOut?.(remaining);
  };

  const extinguishByHit = (object: THREE.Object3D): boolean => {
    const id = object.userData?.candleId;
    if (typeof id !== 'number') return false;
    const found = getActiveCandles().find((c) => c.id === id && c.lit);
    if (!found) return false;
    extinguishCandle(found, new THREE.Vector3(0, 0.2, -1));
    return true;
  };

  const getInteractiveMeshes = (): THREE.Object3D[] =>
    getActiveCandles().map((c) => c.hitMesh);

  // --- Frame Update Loop ---
  const tempWind = new THREE.Vector3();

  const update = (
    elapsed: number,
    dt: number,
    blowStrength: number,
    blowDirection: THREE.Vector3,
    onCandleOut?: (remaining: number) => void,
  ): CandleStateSummary => {
    const list = getActiveCandles();
    let litCount = 0;
    let totalFlickerEnergy = 0;

    tempWind.copy(blowDirection).normalize();

    for (const c of list) {
      // Staggered match-lighting ease-in
      if (c.lit && c.relightProgress < 1.0) {
        if (c.relightDelay > 0) {
          c.relightDelay -= dt;
        } else {
          c.relightProgress = Math.min(1.0, c.relightProgress + dt * 3.8);
        }
      }

      if (c.lit) {
        litCount++;

        // Blowing drains candle health proportional to excess airflow above threshold!
        if (blowStrength > 0.16) {
          const drainRate = ((blowStrength - 0.12) * 1.55) / c.blowResistance;
          c.health = Math.max(0, c.health - drainRate * dt);
          if (c.health <= 0.03) {
            extinguishCandle(c, tempWind, onCandleOut);
            continue;
          }
        } else {
          // Flame recovers gracefully if Ramy only gave a gentle teaser puff!
          c.health = Math.min(1.0, c.health + dt * 0.55);
        }

        const effectiveIntensity = c.health * c.relightProgress;
        const microFlicker =
          0.9 +
          Math.sin(elapsed * 13.5 + c.seed) * 0.055 +
          Math.cos(elapsed * 23.1 + c.seed * 1.7) * 0.045;

        c.flameMesh.visible = effectiveIntensity > 0.01;
        c.glowSprite.visible = effectiveIntensity > 0.01;

        c.flameMat.uniforms.uTime.value = elapsed;
        c.flameMat.uniforms.uBlow.value = blowStrength;
        c.flameMat.uniforms.uBlowDir.value.copy(tempWind);
        c.flameMat.uniforms.uIntensity.value = effectiveIntensity;

        const gMat = c.glowSprite.material as THREE.SpriteMaterial;
        gMat.opacity = 0.28 * effectiveIntensity * microFlicker * (1 - blowStrength * 0.4);

        // Subsurface wax glow reacts live to the flame right above it!
        c.waxGlowUniform.value = effectiveIntensity * microFlicker;
        totalFlickerEnergy += effectiveIntensity * microFlicker;
      } else {
        // Cool down wax subsurface glow smoothly
        c.waxGlowUniform.value = Math.max(0, c.waxGlowUniform.value - dt * 0.9);

        // Incandescent orange-red charred wick ember cools over ~2.8 seconds
        if (c.emberHeat > 0) {
          c.emberHeat = Math.max(0, c.emberHeat - dt * 0.36);
          const pulse = 0.78 + 0.22 * Math.sin(elapsed * 16 + c.seed);
          c.emberMat.opacity = c.emberHeat * pulse;
          c.emberMesh.scale.setScalar(0.65 + c.emberHeat * 0.55);
        } else {
          c.emberMat.opacity = 0;
        }

        // Emit continuous curling paraffin smoke wisp ribbon for ~4.2s after blowout
        if (c.smokeTimer > 0) {
          c.smokeTimer -= dt;
          c.smokeSpawnAcc += dt;
          const interval = mode === 'digits' ? 0.095 : 0.24;
          if (c.smokeSpawnAcc >= interval) {
            c.smokeSpawnAcc = 0;
            c.group.updateWorldMatrix(true, false);
            c.worldPos.copy(c.wickTopLocal).applyMatrix4(c.group.matrixWorld);
            spawnSmokePuff(c.worldPos, tempWind, false);
          }
        }
      }
    }

    // Update living warm candlelights dynamically from active flames
    const normEnergy = list.length > 0 ? totalFlickerEnergy / list.length : 0;
    const baseBrightness = mode === 'digits' ? 3.5 : 4.6;
    const blowDip = 1.0 - blowStrength * 0.28;
    const globalFlicker =
      1.0 +
      Math.sin(elapsed * 11.2) * 0.045 +
      Math.cos(elapsed * 19.8) * 0.035 +
      Math.sin(elapsed * 33.4) * blowStrength * 0.14;

    heroCandleLight.intensity = baseBrightness * normEnergy * blowDip * globalFlicker;
    heroCandleLight.position.x = Math.sin(elapsed * 6.5) * 0.03 + tempWind.x * blowStrength * 0.12;
    heroCandleLight.position.z =
      0.18 + Math.cos(elapsed * 5.8) * 0.03 + tempWind.z * blowStrength * 0.12;

    warmFillLightA.intensity = 1.55 * normEnergy * blowDip * globalFlicker;
    warmFillLightB.intensity = 1.35 * normEnergy * blowDip * globalFlicker;

    // Update curling paraffin smoke particles
    for (const p of smokePool) {
      if (!p.active) continue;
      p.age += dt;
      if (p.age >= p.maxAge) {
        p.active = false;
        p.sprite.visible = false;
        continue;
      }
      const life = p.age / p.maxAge;
      const curlX = Math.sin(elapsed * 2.2 + p.phase + life * 5.5) * (0.08 + life * 0.22);
      const curlZ = Math.cos(elapsed * 1.9 + p.phase + life * 4.8) * (0.08 + life * 0.22);

      p.vx *= Math.exp(-1.5 * dt);
      p.vz *= Math.exp(-1.5 * dt);

      p.sprite.position.x += (p.vx + curlX) * dt;
      p.sprite.position.y += p.vy * dt * (1.0 - life * 0.35);
      p.sprite.position.z += (p.vz + curlZ) * dt;

      const sc = p.baseScale * (1.0 + life * 3.8);
      p.sprite.scale.set(sc, sc * 1.18, 1);

      const smat = p.sprite.material as THREE.SpriteMaterial;
      smat.rotation += p.spin * dt;
      const fadeIn = Math.min(1.0, life * 6.0);
      const fadeOut = Math.pow(1.0 - life, 1.5);
      smat.opacity = fadeIn * fadeOut * 0.28;
    }

    return {
      lit: litCount,
      total: list.length,
      allOut: litCount === 0,
    };
  };

  return {
    group,
    getMode: () => mode,
    setMode,
    relightAll,
    extinguishByHit,
    getInteractiveMeshes,
    update,
  };
}
