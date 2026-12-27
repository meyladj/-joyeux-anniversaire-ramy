import * as THREE from 'three';
import {
  createChocolatePlaqueTextures,
  createCocoaTextures,
  createEspressoCremaTexture,
  createMascarponeTextures,
  createSavoiardiTextures,
  createSoftSmokeTexture,
  createStonewarePlateTextures,
  createTiramisuLayerTextures,
  createWalnutTableTextures,
} from './textures';

export interface TiramisuRig {
  root: THREE.Group;
  cakeTopY: number;
  cakeRadius: number;
  sliceGroup: THREE.Group;
  setSliced: (sliced: boolean) => void;
  update: (elapsed: number, dt: number) => void;
  isPointInSlice: (x: number, z: number) => boolean;
}

function seededRand(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Normalizes an angle to [0, 2*PI)
 */
function normAngle(a: number): number {
  const twoPi = Math.PI * 2;
  return ((a % twoPi) + twoPi) % twoPi;
}

/**
 * Builds a watertight cake sector (either the 315-degree main body or the 45-degree slice)
 * with subtle organic radial contour so the mascarpone & savoiardi bands feel hand-crafted,
 * plus watertight radial interior cut faces textured with real tiramisu cross-section layers.
 */
function buildCakeSector(
  radius: number,
  height: number,
  thetaStart: number,
  thetaLength: number,
  sideMat: THREE.Material,
  topMat: THREE.Material,
  bottomMat: THREE.Material,
  cutMat: THREE.Material,
): THREE.Group {
  const group = new THREE.Group();
  const radialSegs = Math.max(24, Math.round((thetaLength / (Math.PI * 2)) * 96));
  const heightSegs = 28;

  // Outer curved side wall (open-ended cylinder with organic sculpted layer profile)
  const sideGeo = new THREE.CylinderGeometry(
    radius,
    radius,
    height,
    radialSegs,
    heightSegs,
    true,
    thetaStart,
    thetaLength,
  );
  const pos = sideGeo.attributes.position;
  const sideUV = sideGeo.attributes.uv;
  for (let i = 0; i < pos.count; i++) {
    const vx = pos.getX(i);
    const vy = pos.getY(i);
    const vz = pos.getZ(i);
    const vNorm = (vy + height * 0.5) / height; // 0 bottom -> 1 top
    const angle = Math.atan2(vx, vz);

    // Map UV.x continuously from unwrapped sector angle so wrapS handles 2*PI crossing seamlessly with zero smear!
    const origU = sideUV.getX(i);
    sideUV.setX(i, (thetaStart + origU * thetaLength) / (Math.PI * 2));

    // Gentle organic pillowing on the two mascarpone bands and subtle inward tuck on savoiardi layers
    const layerWave =
      Math.sin(vNorm * Math.PI * 4.0 - 0.5) * 0.015 +
      Math.sin(angle * 7.0 + vNorm * 5.0) * 0.004 +
      Math.cos(angle * 13.0) * 0.0025;

    // Slight soft bevel rounding at very top & very bottom edges
    const edgeRound =
      vNorm > 0.94
        ? -Math.pow((vNorm - 0.94) / 0.06, 2) * 0.032
        : vNorm < 0.05
          ? -Math.pow((0.05 - vNorm) / 0.05, 2) * 0.018
          : 0;

    const r = Math.hypot(vx, vz);
    if (r > 0.001) {
      const scale = (r + layerWave + edgeRound) / r;
      pos.setX(i, vx * scale);
      pos.setZ(i, vz * scale);
    }
  }
  sideUV.needsUpdate = true;
  sideGeo.computeVertexNormals();

  const sideMesh = new THREE.Mesh(sideGeo, sideMat);
  sideMesh.position.y = height * 0.5;
  sideMesh.castShadow = true;
  sideMesh.receiveShadow = true;
  group.add(sideMesh);

  // Top & Bottom circular sector caps (built in XZ plane)
  const buildSectorCap = (yPos: number, faceUp: boolean): THREE.Mesh => {
    const capGeo = new THREE.BufferGeometry();
    const positions: number[] = [];
    const normals: number[] = [];
    const uvs: number[] = [];
    const indices: number[] = [];

    // Center vertex
    positions.push(0, yPos, 0);
    normals.push(0, faceUp ? 1 : -1, 0);
    uvs.push(0.5, 0.5);

    for (let i = 0; i <= radialSegs; i++) {
      const t = thetaStart + (i / radialSegs) * thetaLength;
      const x = Math.sin(t) * (radius - 0.018);
      const z = Math.cos(t) * (radius - 0.018);
      positions.push(x, yPos, z);
      normals.push(0, faceUp ? 1 : -1, 0);
      uvs.push(0.5 + (x / (radius * 2)), 0.5 + (z / (radius * 2)));
    }

    for (let i = 1; i <= radialSegs; i++) {
      if (faceUp) {
        indices.push(0, i, i + 1);
      } else {
        indices.push(0, i + 1, i);
      }
    }

    capGeo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    capGeo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
    capGeo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    capGeo.setIndex(indices);

    const mesh = new THREE.Mesh(capGeo, faceUp ? topMat : bottomMat);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    return mesh;
  };

  group.add(buildSectorCap(height, true));
  group.add(buildSectorCap(0.002, false));

  // Two watertight radial interior cut walls (at thetaStart and thetaStart + thetaLength)
  const buildRadialCutWall = (angle: number, outwardFlip: boolean): THREE.Mesh => {
    const cosA = Math.cos(angle);
    const sinA = Math.sin(angle);
    const wGeo = new THREE.BufferGeometry();
    const cols = 10;
    const rows = 14;
    const verts: number[] = [];
    const norms: number[] = [];
    const uvs: number[] = [];
    const idx: number[] = [];

    // Tangent direction along the cut wall from center -> perimeter is (sinA, 0, cosA)
    // Outward normal perpendicular to wall:
    // At thetaStart, sector goes to larger angles (CCW from +Z -> +X), so outward points to -cosA, 0, +sinA
    const nx = outwardFlip ? cosA : -cosA;
    const nz = outwardFlip ? -sinA : sinA;

    for (let r = 0; r <= rows; r++) {
      const v = r / rows;
      const y = v * height;
      for (let c = 0; c <= cols; c++) {
        const u = c / cols;
        const dist = u * radius;
        // Subtle organic knife-cut irregularity in the mascarpone & sponge layers
        const micro =
          u > 0.04 && u < 0.96
            ? Math.sin(v * Math.PI * 5 + u * 8) * 0.006
            : 0;
        verts.push(sinA * dist + nx * micro, y, cosA * dist + nz * micro);
        norms.push(nx, 0, nz);
        uvs.push(u * 0.35 + (outwardFlip ? 0.5 : 0.1), v);
      }
    }

    const stride = cols + 1;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const a = r * stride + c;
        const b = a + 1;
        const d = a + stride;
        const e = d + 1;
        if (outwardFlip) {
          idx.push(a, d, b, b, d, e);
        } else {
          idx.push(a, b, d, b, e, d);
        }
      }
    }

    wGeo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
    wGeo.setAttribute('normal', new THREE.Float32BufferAttribute(norms, 3));
    wGeo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    wGeo.setIndex(idx);
    wGeo.computeVertexNormals();

    const mesh = new THREE.Mesh(wGeo, cutMat);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    return mesh;
  };

  group.add(buildRadialCutWall(thetaStart, false));
  group.add(buildRadialCutWall(thetaStart + thetaLength, true));

  return group;
}

/**
 * Builds a plump, natural hand-piped mascarpone dome (douille lisse) — soft pillowy cushion
 * with a gentle rounded peak like authentic Italian patisserie tiramisu
 */
function createPipedDomeGeometry(): THREE.BufferGeometry {
  const pts: THREE.Vector2[] = [];
  const steps = 18;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    // Soft spherical-cushion pastry dome with only a whisper of a soft piped crown
    const r = Math.sin(Math.pow(t, 0.78) * Math.PI) * 0.268 * (1 - t * 0.08);
    const y = Math.sin(t * Math.PI * 0.5) * 0.255 + (t > 0.9 ? Math.pow((t - 0.9) / 0.1, 2) * 0.016 : 0);
    pts.push(new THREE.Vector2(Math.max(0.001, r), y));
  }
  const geo = new THREE.LatheGeometry(pts, 24);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Custom PBR Material for Mascarpone domes dusted from above with velvety Dutch cocoa powder:
 * Uses world-space normal.y + procedural micro-noise to blend ultra-matte granular dark cocoa
 * across top surfaces while letting creamy ivory mascarpone peek through lower valleys & crevices!
 */
function createCocoaDustedMascarponeMaterial(
  mascarponeTex: ReturnType<typeof createMascarponeTextures>,
  cocoaTex: ReturnType<typeof createCocoaTextures>,
): THREE.MeshPhysicalMaterial {
  const mat = new THREE.MeshPhysicalMaterial({
    map: mascarponeTex.map,
    bumpMap: cocoaTex.bumpMap,
    bumpScale: 0.018,
    roughnessMap: mascarponeTex.roughnessMap,
    roughness: 0.45,
    metalness: 0.0,
    sheen: 0.45,
    sheenRoughness: 0.85,
    sheenColor: new THREE.Color('#6b3b20'),
  });

  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uCocoaMap = { value: cocoaTex.map };

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
         varying vec3 vWorldPosCocoa;
         varying vec3 vWorldNormCocoa;`,
      )
      .replace(
        '#include <worldpos_vertex>',
        `#include <worldpos_vertex>
         vec4 wpCocoa = modelMatrix * vec4(transformed, 1.0);
         vWorldPosCocoa = wpCocoa.xyz;
         vWorldNormCocoa = normalize(mat3(modelMatrix) * objectNormal);`,
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
         uniform sampler2D uCocoaMap;
         varying vec3 vWorldPosCocoa;
         varying vec3 vWorldNormCocoa;

         float hashCocoa(vec2 p) {
           return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
         }
         float noiseCocoa(vec2 p) {
           vec2 i = floor(p);
           vec2 f = fract(p);
           f = f * f * (3.0 - 2.0 * f);
           float a = hashCocoa(i);
           float b = hashCocoa(i + vec2(1.0, 0.0));
           float c = hashCocoa(i + vec2(0.0, 1.0));
           float d = hashCocoa(i + vec2(1.0, 1.0));
           return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
         }`,
      )
      .replace(
        '#include <map_fragment>',
        `#include <map_fragment>
         vec2 cocoaUV = vWorldPosCocoa.xz * 0.62 + 0.5;
         vec3 cocoaSample = texture2D(uCocoaMap, cocoaUV).rgb;
         float fineGrain = noiseCocoa(vWorldPosCocoa.xz * 52.0) * 0.20 + noiseCocoa(vWorldPosCocoa.xz * 16.0) * 0.14;
         // Soft, natural sifted-powder falloff across dome tops and shoulders
         float dustMask = smoothstep(0.08, 0.76, vWorldNormCocoa.y + fineGrain - 0.05);
         // Delicate sifted cocoa speckles settling gently on the lower cream curves
         float flankSpeckle = smoothstep(0.58, 0.92, hashCocoa(floor(vWorldPosCocoa.xz * 155.0 + vWorldPosCocoa.y * 110.0)));
         float dustVeil = smoothstep(-0.08, 0.55, vWorldNormCocoa.y) * 0.24;
         float finalCocoa = clamp(dustMask * 0.94 + dustVeil + flankSpeckle * 0.32 * smoothstep(-0.12, 0.45, vWorldNormCocoa.y), 0.0, 0.98);
         diffuseColor.rgb = mix(diffuseColor.rgb, cocoaSample * 0.96, finalCocoa);`,
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>
         float cocoaRoughMask = smoothstep(0.10, 0.70, vWorldNormCocoa.y);
         roughnessFactor = mix(roughnessFactor, 0.97, cocoaRoughMask);`,
      );
  };

  return mat;
}

/**
 * Builds a realistic roasted espresso coffee bean with center cleft crease
 */
function createCoffeeBeanGeometry(): THREE.BufferGeometry {
  const geo = new THREE.SphereGeometry(0.085, 16, 12);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    let y = pos.getY(i);
    let z = pos.getZ(i);
    // Elongate along Z, flatten along Y
    z *= 1.42;
    y *= 0.62;
    // Flat underside with characteristic S-curved center cleft on top
    if (y < 0) {
      y *= 0.42;
    } else {
      const sCurve = Math.sin(z * 18.0) * 0.008;
      const distFromCleft = Math.abs(x - sCurve);
      if (distFromCleft < 0.024) {
        const depth = Math.cos((distFromCleft / 0.024) * (Math.PI * 0.5));
        y -= depth * 0.028;
      }
    }
    pos.setXYZ(i, x, y, z);
  }
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds a delicate hand-shaved dark chocolate ribbon/curl lying flat across mascarpone domes
 */
function createChocolateCurlGeometry(seed: number): THREE.BufferGeometry {
  const rand = seededRand(seed);
  const segsU = 16;
  const segsV = 5;
  const geo = new THREE.PlaneGeometry(0.26 + rand() * 0.12, 0.075 + rand() * 0.035, segsU, segsV);
  const pos = geo.attributes.position;
  const arch = 0.045 + rand() * 0.035;
  const twist = (rand() - 0.5) * 0.85;

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const t = x / 0.18;
    // Gentle horizontal ribbon wave with organic curled tips
    const waveY = Math.cos(t * 2.2) * arch + Math.abs(t) * 0.02;
    const curlZ = y * Math.cos(t * twist) + Math.sin(t * 1.8) * 0.035;
    pos.setXYZ(i, x, waveY + y * Math.sin(t * twist) * 0.45, curlZ);
  }
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds the gently curved artisanal dark chocolate plaque inscribed "Joyeux Anniversaire Ramy"
 */
function createChocolatePlaque(): THREE.Mesh {
  const tex = createChocolatePlaqueTextures();
  const width = 1.48;
  const height = 0.75;
  const thickness = 0.038;
  const segX = 28;
  const segY = 12;

  const geo = new THREE.BoxGeometry(width, height, thickness, segX, segY, 2);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    // Gentle artisanal curve wrapping gracefully along the front of the cake
    const nx = x / (width * 0.5);
    const curveZ = -nx * nx * 0.11;
    // Slight organic hand-tempered chamfer softening at corners
    const ny = y / (height * 0.5);
    const cornerSoft = Math.max(0, Math.abs(nx) + Math.abs(ny) - 1.82) * 0.035;
    pos.setXYZ(i, x * (1 - cornerSoft), y * (1 - cornerSoft), z + curveZ);
  }
  geo.computeVertexNormals();

  const chocoEdgeMat = new THREE.MeshPhysicalMaterial({
    color: '#190b05',
    roughness: 0.22,
    metalness: 0.02,
    clearcoat: 0.72,
    clearcoatRoughness: 0.16,
  });

  const frontFaceMat = new THREE.MeshPhysicalMaterial({
    map: tex.map,
    bumpMap: tex.bumpMap,
    bumpScale: 0.018,
    roughnessMap: tex.roughnessMap,
    roughness: 0.75,
    metalnessMap: tex.metalnessMap,
    metalness: 0.92,
    clearcoat: 0.65,
    clearcoatRoughness: 0.18,
  });

  // BoxGeometry face order: +x, -x, +y, -y, +z (front), -z (back)
  const materials = [
    chocoEdgeMat,
    chocoEdgeMat,
    chocoEdgeMat,
    chocoEdgeMat,
    frontFaceMat,
    chocoEdgeMat,
  ];

  const mesh = new THREE.Mesh(geo, materials);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

/**
 * Builds the artisanal Italian demitasse espresso cup, saucer, crema, and live rising steam
 */
function createEspressoService(
  smokeTex: THREE.CanvasTexture,
): { group: THREE.Group; updateSteam: (elapsed: number) => void } {
  const group = new THREE.Group();

  const porcelainMat = new THREE.MeshPhysicalMaterial({
    color: '#181817',
    roughness: 0.22,
    metalness: 0.04,
    clearcoat: 0.88,
    clearcoatRoughness: 0.12,
  });
  const innerPorcelainMat = new THREE.MeshPhysicalMaterial({
    color: '#e7e0d4',
    roughness: 0.15,
    clearcoat: 0.92,
    clearcoatRoughness: 0.08,
  });

  // Saucer
  const saucerPts = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.42, 0.0),
    new THREE.Vector2(0.46, 0.035),
    new THREE.Vector2(0.76, 0.105),
    new THREE.Vector2(0.78, 0.125),
    new THREE.Vector2(0.74, 0.135),
    new THREE.Vector2(0.43, 0.068),
    new THREE.Vector2(0.32, 0.055),
    new THREE.Vector2(0.0, 0.055),
  ];
  const saucer = new THREE.Mesh(new THREE.LatheGeometry(saucerPts, 44), porcelainMat);
  saucer.castShadow = true;
  saucer.receiveShadow = true;
  group.add(saucer);

  // Cup outer shell
  const cupOuterPts = [
    new THREE.Vector2(0.0, 0.055),
    new THREE.Vector2(0.28, 0.058),
    new THREE.Vector2(0.34, 0.16),
    new THREE.Vector2(0.43, 0.44),
    new THREE.Vector2(0.46, 0.64),
    new THREE.Vector2(0.44, 0.66),
    new THREE.Vector2(0.415, 0.64),
  ];
  const cupOuter = new THREE.Mesh(new THREE.LatheGeometry(cupOuterPts, 40), porcelainMat);
  cupOuter.castShadow = true;
  cupOuter.receiveShadow = true;
  group.add(cupOuter);

  // Cup glazed ivory interior rim
  const cupInnerPts = [
    new THREE.Vector2(0.0, 0.14),
    new THREE.Vector2(0.26, 0.15),
    new THREE.Vector2(0.39, 0.52),
    new THREE.Vector2(0.418, 0.645),
    new THREE.Vector2(0.438, 0.655),
  ];
  const cupInner = new THREE.Mesh(
    new THREE.LatheGeometry(cupInnerPts, 36),
    innerPorcelainMat,
  );
  cupInner.receiveShadow = true;
  group.add(cupInner);

  // Curved espresso handle
  const handleCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.42, 0.56, 0),
    new THREE.Vector3(0.64, 0.54, 0),
    new THREE.Vector3(0.66, 0.34, 0),
    new THREE.Vector3(0.49, 0.22, 0),
    new THREE.Vector3(0.35, 0.24, 0),
  ]);
  const handle = new THREE.Mesh(
    new THREE.TubeGeometry(handleCurve, 22, 0.036, 10, false),
    porcelainMat,
  );
  handle.castShadow = true;
  group.add(handle);

  // Glossy swirling Italian espresso crema disc
  const cremaTex = createEspressoCremaTexture();
  const crema = new THREE.Mesh(
    new THREE.CircleGeometry(0.395, 36),
    new THREE.MeshPhysicalMaterial({
      map: cremaTex,
      roughness: 0.18,
      metalness: 0.02,
      clearcoat: 0.9,
      clearcoatRoughness: 0.1,
    }),
  );
  crema.rotation.x = -Math.PI / 2;
  crema.position.y = 0.54;
  group.add(crema);

  // Subtle living wisps of espresso steam rising softly above the cup
  const steamSprites: Array<{ sprite: THREE.Sprite; phase: number; speed: number; radius: number }> = [];
  for (let i = 0; i < 6; i++) {
    const smat = new THREE.SpriteMaterial({
      map: smokeTex,
      color: '#e5ddd4',
      transparent: true,
      opacity: 0.0,
      depthWrite: false,
    });
    const sprite = new THREE.Sprite(smat);
    group.add(sprite);
    steamSprites.push({
      sprite,
      phase: i / 6,
      speed: 0.17 + (i % 3) * 0.025,
      radius: 0.05 + (i % 2) * 0.04,
    });
  }

  const updateSteam = (elapsed: number) => {
    for (const s of steamSprites) {
      const life = (elapsed * s.speed + s.phase) % 1;
      const y = 0.58 + life * 1.15;
      const swayX = Math.sin(elapsed * 0.9 + s.phase * 12) * (0.04 + life * 0.16);
      const swayZ = Math.cos(elapsed * 0.75 + s.phase * 9) * (0.04 + life * 0.14);
      s.sprite.position.set(swayX, y, swayZ);
      const sc = 0.28 + life * 0.68;
      s.sprite.scale.set(sc, sc * 1.25, 1);
      const fadeIn = Math.min(1, life * 4.0);
      const fadeOut = Math.pow(1 - life, 1.4);
      (s.sprite.material as THREE.SpriteMaterial).opacity = fadeIn * fadeOut * 0.11;
    }
  };

  return { group, updateSteam };
}

/**
 * Folded charcoal linen napkin & brushed brass vintage dessert fork beside the plate
 */
function createNapkinAndFork(): THREE.Group {
  const group = new THREE.Group();

  // Folded linen napkin
  const napkinGeo = new THREE.BoxGeometry(1.05, 0.045, 2.35, 12, 2, 18);
  const nPos = napkinGeo.attributes.position;
  for (let i = 0; i < nPos.count; i++) {
    const x = nPos.getX(i);
    const y = nPos.getY(i);
    const z = nPos.getZ(i);
    const drape = Math.sin(x * 4.5 + z * 2.1) * 0.008;
    nPos.setY(i, y + drape);
  }
  napkinGeo.computeVertexNormals();
  const napkinMat = new THREE.MeshStandardMaterial({
    color: '#191a18',
    roughness: 0.93,
    metalness: 0.0,
  });
  const napkin = new THREE.Mesh(napkinGeo, napkinMat);
  napkin.position.set(0, 0.024, 0);
  napkin.receiveShadow = true;
  napkin.castShadow = true;
  group.add(napkin);

  // Brushed aged brass dessert fork
  const brassMat = new THREE.MeshStandardMaterial({
    color: '#c7a466',
    roughness: 0.28,
    metalness: 0.92,
  });
  const forkGroup = new THREE.Group();

  // Handle
  const handleGeo = new THREE.BoxGeometry(0.11, 0.028, 1.28, 4, 2, 14);
  const hPos = handleGeo.attributes.position;
  for (let i = 0; i < hPos.count; i++) {
    const z = hPos.getZ(i);
    const t = (z + 0.64) / 1.28; // 0 (back) -> 1 (neck)
    const widthScale = 1.25 - t * 0.65;
    hPos.setX(i, hPos.getX(i) * widthScale);
    hPos.setY(i, hPos.getY(i) + Math.sin(t * Math.PI) * 0.018);
  }
  handleGeo.computeVertexNormals();
  const handleMesh = new THREE.Mesh(handleGeo, brassMat);
  handleMesh.position.set(0, 0.068, 0.34);
  handleMesh.castShadow = true;
  forkGroup.add(handleMesh);

  // Tine shoulder
  const shoulder = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.022, 0.14), brassMat);
  shoulder.position.set(0, 0.072, -0.34);
  shoulder.castShadow = true;
  forkGroup.add(shoulder);

  // 4 slender fork tines
  for (let i = 0; i < 4; i++) {
    const tx = -0.088 + i * 0.0585;
    const tine = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.018, 0.42), brassMat);
    tine.position.set(tx, 0.084, -0.58);
    tine.rotation.x = 0.07;
    tine.castShadow = true;
    forkGroup.add(tine);
  }

  forkGroup.position.set(0.06, 0.0, 0.05);
  forkGroup.rotation.y = 0.06;
  group.add(forkGroup);

  return group;
}

/**
 * Builds a realistic sculpted Boudoir / Savoiardi biscuit (biscuit à la cuillère):
 * Rounded dome top & bottom, slight classic hourglass waist, slightly flattened oval cross-section
 * like authentic artisanal French/Italian boudoirs standing around a Charlotte Tiramisu!
 */
function createBoudoirGeometry(height: number): THREE.BufferGeometry {
  const geo = new THREE.CapsuleGeometry(0.195, Math.max(0.2, height - 0.39), 10, 18);
  const pos = geo.attributes.position;
  const uv = geo.attributes.uv;
  const halfH = height * 0.5;

  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    const y = pos.getY(i);
    let z = pos.getZ(i);

    const t = (y + halfH) / height; // 0 bottom -> 1 top
    // Classic slight boudoir hourglass waist + slightly flatter front/back thickness (z)
    const waist = 1.0 - Math.sin(t * Math.PI) * 0.13;
    x *= waist * 1.08;
    z *= waist * 0.68;

    // Gentle organic baked pillow puff along outer face (+z)
    if (z > 0) {
      z += Math.sin(t * Math.PI) * 0.014;
    }

    pos.setXYZ(i, x, y, z);
    // With CanvasTexture flipY=true: v=1 is canvas top (golden sugar crust), v=0 is canvas bottom (espresso-kissed base)
    uv.setY(i, Math.max(0, Math.min(1, t)));
  }
  uv.needsUpdate = true;
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds the complete Photorealistic 3D Artisanal Tiramisu + Boudoir Crown + Studio Tabletop
 */
export function buildTiramisuScene(): TiramisuRig {
  const root = new THREE.Group();
  const rand = seededRand(242026);

  const cakeRadius = 2.05;
  const cakeHeight = 1.16;
  const plateTopY = 0.22;
  const cakeTopY = plateTopY + cakeHeight; // 1.38

  // Slice wedge angular range (front-right 44° sector, clear of the chocolate plaque at front-left)
  const sliceStart = 0.34; // ~19.5 deg right of +Z
  const sliceSweep = 0.78; // ~44.7 deg slice
  const sliceEnd = sliceStart + sliceSweep;
  const sliceMid = sliceStart + sliceSweep * 0.5;

  const isPointInSlice = (x: number, z: number): boolean => {
    const ang = normAngle(Math.atan2(x, z));
    return ang >= sliceStart && ang <= sliceEnd;
  };

  // --- 1. Bright Natural Brushed Oak Celebration Tabletop ---
  const tableTex = createWalnutTableTextures();
  const tableGeo = new THREE.CylinderGeometry(24, 24, 0.3, 72);
  const tableMat = new THREE.MeshStandardMaterial({
    map: tableTex.map,
    bumpMap: tableTex.bumpMap,
    bumpScale: 0.012,
    roughnessMap: tableTex.roughnessMap,
    roughness: 0.66,
    metalness: 0.02,
  });
  const tableMesh = new THREE.Mesh(tableGeo, tableMat);
  tableMesh.position.y = -0.15;
  tableMesh.receiveShadow = true;
  root.add(tableMesh);

  // --- 2. Hand-Thrown Dark Stoneware Ceramic Cake Plate ---
  const plateTex = createStonewarePlateTextures();
  const platePts = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(2.35, 0.0),
    new THREE.Vector2(2.45, 0.08),
    new THREE.Vector2(3.18, 0.22),
    new THREE.Vector2(3.32, 0.33),
    new THREE.Vector2(3.26, 0.355),
    new THREE.Vector2(3.08, 0.265),
    new THREE.Vector2(2.65, 0.22),
    new THREE.Vector2(0.0, 0.22),
  ];
  const plateGeo = new THREE.LatheGeometry(platePts, 96);
  // Planar top-down UVs so concentric wheel grooves + cocoa dusting map accurately across the plate!
  const pPos = plateGeo.attributes.position;
  const pUV = plateGeo.attributes.uv;
  for (let i = 0; i < pPos.count; i++) {
    const px = pPos.getX(i);
    const pz = pPos.getZ(i);
    pUV.setXY(i, 0.5 + px / 6.7, 0.5 + pz / 6.7);
  }
  pUV.needsUpdate = true;

  const plateMat = new THREE.MeshPhysicalMaterial({
    map: plateTex.map,
    bumpMap: plateTex.bumpMap,
    bumpScale: 0.014,
    roughnessMap: plateTex.roughnessMap,
    roughness: 0.62,
    metalness: 0.06,
    clearcoat: 0.28,
    clearcoatRoughness: 0.42,
  });
  const plateMesh = new THREE.Mesh(plateGeo, plateMat);
  plateMesh.receiveShadow = true;
  plateMesh.castShadow = true;
  root.add(plateMesh);

  // --- 3. Tiramisu Layered Cake Body (Main 315° Body + Detachable 45° Slice) ---
  const layerTex = createTiramisuLayerTextures();
  const cocoaTex = createCocoaTextures();
  const mascarponeTex = createMascarponeTextures();
  const savoiardiTex = createSavoiardiTextures();

  const sideMat = new THREE.MeshPhysicalMaterial({
    map: layerTex.map,
    bumpMap: layerTex.bumpMap,
    bumpScale: 0.032,
    roughnessMap: layerTex.roughnessMap,
    roughness: 0.68,
    metalness: 0.0,
    sheen: 0.28,
    sheenRoughness: 0.72,
    sheenColor: new THREE.Color('#d8bea0'),
  });

  const cutMat = new THREE.MeshPhysicalMaterial({
    map: layerTex.map,
    bumpMap: layerTex.bumpMap,
    bumpScale: 0.036,
    roughnessMap: layerTex.roughnessMap,
    roughness: 0.62,
    metalness: 0.0,
    sheen: 0.32,
    sheenRoughness: 0.65,
    sheenColor: new THREE.Color('#e2c9a8'),
  });

  const cocoaTopMat = new THREE.MeshStandardMaterial({
    map: cocoaTex.map,
    bumpMap: cocoaTex.bumpMap,
    bumpScale: 0.028,
    roughnessMap: cocoaTex.roughnessMap,
    roughness: 0.96,
    metalness: 0.0,
  });

  const cakeBaseMat = new THREE.MeshStandardMaterial({
    map: savoiardiTex.map,
    roughness: 0.85,
  });

  const mainCakeGroup = new THREE.Group();
  mainCakeGroup.position.y = plateTopY;
  const mainBody = buildCakeSector(
    cakeRadius,
    cakeHeight,
    sliceEnd,
    Math.PI * 2 - sliceSweep,
    sideMat,
    cocoaTopMat,
    cakeBaseMat,
    cutMat,
  );
  mainCakeGroup.add(mainBody);
  root.add(mainCakeGroup);

  const sliceGroup = new THREE.Group();
  sliceGroup.position.y = plateTopY;
  const sliceBody = buildCakeSector(
    cakeRadius,
    cakeHeight,
    sliceStart,
    sliceSweep,
    sideMat,
    cocoaTopMat,
    cakeBaseMat,
    cutMat,
  );
  sliceGroup.add(sliceBody);
  root.add(sliceGroup);

  // --- 3b. Artisanal Boudoirs (Biscuits à la Cuillère) Standing Upright Around the Entire Cake ---
  // Each boudoir belonging to the 45° slice attaches to sliceGroup so it rides out cleanly when slicing!
  const boudoirCount = 30;
  const boudoirHeight = cakeHeight + 0.18; // stands gracefully slightly above the cake rim like a real Charlotte Tiramisu
  const boudoirGeo = createBoudoirGeometry(boudoirHeight);
  const boudoirMat = new THREE.MeshPhysicalMaterial({
    map: savoiardiTex.map,
    bumpMap: savoiardiTex.bumpMap,
    bumpScale: 0.026,
    roughnessMap: savoiardiTex.roughnessMap,
    roughness: 0.86,
    metalness: 0.0,
    sheen: 0.22,
    sheenRoughness: 0.78,
    sheenColor: new THREE.Color('#f4dfc0'),
  });

  for (let i = 0; i < boudoirCount; i++) {
    // Align boudoirs cleanly so none straddle the slice boundaries (sliceStart = 0.34, sliceEnd = 1.12)
    const angle = sliceStart + ((i + 0.5) / boudoirCount) * Math.PI * 2;
    const r = cakeRadius + 0.065;
    const bx = Math.sin(angle) * r;
    const bz = Math.cos(angle) * r;

    const boudoir = new THREE.Mesh(boudoirGeo, boudoirMat);
    const hVar = 0.96 + rand() * 0.08;
    const wVar = 0.96 + rand() * 0.07;
    boudoir.scale.set(wVar, hVar, 1.0);
    boudoir.position.set(bx, (boudoirHeight * hVar) * 0.5 - 0.02, bz);
    // Face outward radially + tiny authentic hand-placed organic lean
    boudoir.rotation.y = angle;
    boudoir.rotation.x = 0.02 + (rand() - 0.5) * 0.03;
    boudoir.rotation.z = (rand() - 0.5) * 0.025;
    boudoir.castShadow = true;
    boudoir.receiveShadow = true;

    if (isPointInSlice(bx, bz)) {
      sliceGroup.add(boudoir);
    } else {
      mainCakeGroup.add(boudoir);
    }
  }

  // --- 4. Hand-Piped Cocoa-Dusted Mascarpone Domes (Concentric Rings Across Cake Top) ---
  const domeGeo = createPipedDomeGeometry();
  const domeMat = createCocoaDustedMascarponeMaterial(mascarponeTex, cocoaTex);

  const rings = [
    { radius: 1.72, count: 22, scale: 1.04 },
    { radius: 1.24, count: 16, scale: 1.0 },
    { radius: 0.78, count: 11, scale: 0.96 },
    { radius: 0.36, count: 6, scale: 0.92 },
    { radius: 0.0, count: 1, scale: 1.02 },
  ];

  for (const ring of rings) {
    for (let i = 0; i < ring.count; i++) {
      const baseAngle = ring.count === 1 ? 0 : (i / ring.count) * Math.PI * 2 + ring.radius * 0.35;
      const jitterR = ring.radius === 0 ? 0 : (rand() - 0.5) * 0.055;
      const jitterA = ring.radius === 0 ? 0 : (rand() - 0.5) * 0.06;
      const r = ring.radius + jitterR;
      const a = baseAngle + jitterA;
      const x = Math.sin(a) * r;
      const z = Math.cos(a) * r;

      const dome = new THREE.Mesh(domeGeo, domeMat);
      const sx = ring.scale * (0.94 + rand() * 0.14);
      const sy = ring.scale * (0.88 + rand() * 0.24);
      const sz = ring.scale * (0.94 + rand() * 0.14);
      dome.scale.set(sx, sy, sz);
      dome.position.set(x, cakeHeight - 0.035, z);
      dome.rotation.set((rand() - 0.5) * 0.1, rand() * Math.PI * 2, (rand() - 0.5) * 0.1);
      dome.castShadow = true;
      dome.receiveShadow = true;

      if (ring.radius > 0.15 && isPointInSlice(x, z)) {
        sliceGroup.add(dome);
      } else {
        mainCakeGroup.add(dome);
      }
    }
  }

  // --- 5. Roasted Espresso Coffee Beans (Clusters on Mascarpone Peaks & Plate Rim) ---
  const beanGeo = createCoffeeBeanGeometry();
  const beanMat = new THREE.MeshPhysicalMaterial({
    color: '#231108',
    roughness: 0.44,
    metalness: 0.0,
    clearcoat: 0.24,
    clearcoatRoughness: 0.36,
  });

  const isInPlaqueZone = (x: number, z: number): boolean =>
    z > 0.62 && x > -1.25 && x < 0.82;

  const beanAngles = [0.68, 1.52, 2.38, 3.22, 4.18, 5.12];
  for (const baseA of beanAngles) {
    const clusterCount = 2 + Math.floor(rand() * 2);
    for (let k = 0; k < clusterCount; k++) {
      const a = baseA + (rand() - 0.5) * 0.22;
      const r = 1.42 + (rand() - 0.5) * 0.32;
      const x = Math.sin(a) * r;
      const z = Math.cos(a) * r;
      if (isInPlaqueZone(x, z)) continue;
      const bean = new THREE.Mesh(beanGeo, beanMat);
      const sc = 0.78 + rand() * 0.26;
      bean.scale.set(sc, sc, sc);
      bean.position.set(x, cakeHeight + 0.23 + rand() * 0.025, z);
      bean.rotation.set(
        (rand() - 0.5) * 0.4,
        rand() * Math.PI * 2,
        (rand() - 0.5) * 0.4,
      );
      bean.castShadow = true;
      if (isPointInSlice(x, z)) {
        sliceGroup.add(bean);
      } else {
        mainCakeGroup.add(bean);
      }
    }
  }

  // Scattered espresso beans on the stoneware plate rim & dark walnut table
  const rimBeans: Array<[number, number, number]> = [
    [2.52, plateTopY + 0.05, 0.72],
    [2.64, plateTopY + 0.055, 0.54],
    [-2.48, plateTopY + 0.045, 1.12],
    [-2.38, plateTopY + 0.042, 1.32],
    [1.82, 0.035, 3.35],
    [2.05, 0.035, 3.18],
    [2.16, 0.035, 3.44],
  ];
  for (const [bx, by, bz] of rimBeans) {
    const bean = new THREE.Mesh(beanGeo, beanMat);
    bean.position.set(bx, by, bz);
    bean.rotation.set((rand() - 0.5) * 0.3, rand() * Math.PI * 2, (rand() - 0.5) * 0.3);
    bean.castShadow = true;
    root.add(bean);
  }

  // --- 6. Tempered Dark Chocolate Curls (Copeaux de Chocolat) ---
  const chocoCurlMat = new THREE.MeshPhysicalMaterial({
    color: '#221008',
    roughness: 0.32,
    metalness: 0.02,
    clearcoat: 0.46,
    clearcoatRoughness: 0.24,
    side: THREE.DoubleSide,
  });

  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2 + rand() * 0.22;
    const r = 1.1 + rand() * 0.68;
    const x = Math.sin(a) * r;
    const z = Math.cos(a) * r;
    if (isInPlaqueZone(x, z)) continue;

    const curl = new THREE.Mesh(createChocolateCurlGeometry(900 + i * 37), chocoCurlMat);
    curl.position.set(x, cakeHeight + 0.25 + rand() * 0.02, z);
    curl.rotation.set(
      (rand() - 0.5) * 0.35,
      rand() * Math.PI * 2,
      (rand() - 0.5) * 0.35,
    );
    curl.castShadow = true;
    if (isPointInSlice(x, z)) {
      sliceGroup.add(curl);
    } else {
      mainCakeGroup.add(curl);
    }
  }

  // --- 7. Shimmering 24k Edible Gold Leaf Flakes ---
  const goldMat = new THREE.MeshStandardMaterial({
    color: '#f3cb6a',
    roughness: 0.24,
    metalness: 0.94,
    side: THREE.DoubleSide,
  });
  for (let i = 0; i < 14; i++) {
    const a = rand() * Math.PI * 2;
    const r = 0.55 + rand() * 1.2;
    const x = Math.sin(a) * r;
    const z = Math.cos(a) * r;
    if (isInPlaqueZone(x, z)) continue;
    const flakeGeo = new THREE.PlaneGeometry(0.055 + rand() * 0.05, 0.04 + rand() * 0.04, 2, 2);
    const fp = flakeGeo.attributes.position;
    for (let k = 0; k < fp.count; k++) {
      fp.setZ(k, (rand() - 0.5) * 0.02);
    }
    flakeGeo.computeVertexNormals();
    const flake = new THREE.Mesh(flakeGeo, goldMat);
    flake.position.set(x, cakeHeight + 0.265 + rand() * 0.02, z);
    flake.rotation.set(-Math.PI * 0.44 + (rand() - 0.5) * 0.3, rand() * Math.PI * 2, (rand() - 0.5) * 0.3);
    if (isPointInSlice(x, z)) {
      sliceGroup.add(flake);
    } else {
      mainCakeGroup.add(flake);
    }
  }

  // --- 8. Curved Tempered Dark Chocolate Plaque: "Joyeux Anniversaire Ramy — 24 ANS" ---
  // Raised cleanly above the front mascarpone domes so every letter is 100% legible & unobstructed!
  const plaque = createChocolatePlaque();
  plaque.position.set(-0.22, cakeHeight + 0.56, 1.26);
  plaque.rotation.set(-0.26, -0.11, 0.01);
  mainCakeGroup.add(plaque);

  // Subtle dark chocolate ganache prop strut tucked cleanly behind the plaque
  const strut = new THREE.Mesh(
    new THREE.CylinderGeometry(0.042, 0.062, 0.44, 10),
    chocoCurlMat,
  );
  strut.position.set(-0.2, cakeHeight + 0.31, 1.12);
  strut.rotation.x = 0.42;
  mainCakeGroup.add(strut);

  // --- 9. Espresso Demitasse Cup with Rising Steam & Napkin/Brass Fork ---
  const smokeTex = createSoftSmokeTexture();
  const espresso = createEspressoService(smokeTex);
  espresso.group.position.set(3.55, 0.0, -1.65);
  espresso.group.rotation.y = -2.35;
  root.add(espresso.group);

  const napkinFork = createNapkinAndFork();
  napkinFork.position.set(-3.65, 0.0, 0.72);
  napkinFork.rotation.y = 0.24;
  root.add(napkinFork);

  // --- Slice Animation State ---
  let targetSlice = 0;
  let currentSlice = 0;
  const sliceDirX = Math.sin(sliceMid);
  const sliceDirZ = Math.cos(sliceMid);

  const setSliced = (sliced: boolean) => {
    targetSlice = sliced ? 1 : 0;
  };

  const update = (elapsed: number, dt: number) => {
    // Smooth critically-damped easing for the tiramisu slice sliding out
    const speed = 4.2;
    currentSlice += (targetSlice - currentSlice) * Math.min(1, dt * speed);
    const ease = currentSlice * currentSlice * (3 - 2 * currentSlice);

    const slideDist = ease * 0.96;
    const liftArc = Math.sin(ease * Math.PI) * 0.06;
    sliceGroup.position.set(
      sliceDirX * slideDist,
      plateTopY + liftArc,
      sliceDirZ * slideDist,
    );
    sliceGroup.rotation.y = ease * 0.07;

    espresso.updateSteam(elapsed);
  };

  return {
    root,
    cakeTopY: cakeTopY + 0.24, // top of mascarpone domes
    cakeRadius,
    sliceGroup,
    setSliced,
    update,
    isPointInSlice,
  };
}
