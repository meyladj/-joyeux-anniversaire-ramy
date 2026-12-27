import * as THREE from 'three';

export interface BalloonSystem {
  group: THREE.Group;
  update: (elapsed: number, dt: number) => void;
}

interface TetheredBalloon {
  balloonGroup: THREE.Group;
  stringLine: THREE.Line;
  anchor: THREE.Vector3;
  basePos: THREE.Vector3;
  phase: number;
  bobSpeed: number;
  swayAmp: number;
  bobAmp: number;
  baseRotZ: number;
}

interface FreeFloatingBalloon {
  mesh: THREE.Group;
  baseX: number;
  baseZ: number;
  y: number;
  minY: number;
  maxY: number;
  riseSpeed: number;
  phase: number;
  swayAmp: number;
}

/**
 * Sculpted photorealistic inflated latex balloon silhouette (LatheGeometry):
 * Full rounded upper dome tapering smoothly to a pinched neck and tied knot lip at y=0.
 */
function createBalloonGeometry(): THREE.BufferGeometry {
  const pts: THREE.Vector2[] = [
    new THREE.Vector2(0.0, -0.05),
    new THREE.Vector2(0.055, -0.045), // flared lip below knot
    new THREE.Vector2(0.022, 0.0), // tied knot pinch
    new THREE.Vector2(0.045, 0.05),
    new THREE.Vector2(0.16, 0.19),
    new THREE.Vector2(0.31, 0.39),
    new THREE.Vector2(0.42, 0.62),
    new THREE.Vector2(0.46, 0.84), // widest plump belly
    new THREE.Vector2(0.43, 1.04),
    new THREE.Vector2(0.33, 1.19),
    new THREE.Vector2(0.17, 1.28),
    new THREE.Vector2(0.0, 1.31),
  ];
  const geo = new THREE.LatheGeometry(pts, 28);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds colorful glossy 3D birthday balloons:
 * - Two lush festive tethered bouquets flanking left & right (visible on desktop & portrait phones)
 * - Gentle free-floating colorful balloons drifting softly upward across the bright backdrop
 */
export function buildFloatingBalloons(): BalloonSystem {
  const group = new THREE.Group();
  const sharedGeo = createBalloonGeometry();

  // Vibrant festive latex color palette
  const palette = [
    '#e4002b', // vivid crimson red
    '#f4b400', // sunny birthday gold
    '#1f78e8', // bright sky cobalt
    '#18a96b', // festive emerald
    '#eb3f7c', // vibrant coral pink
    '#f26a21', // warm tangerine
    '#7c42dc', // royal violet
    '#f3f5f8', // pearl white
  ];

  const balloonMats = palette.map(
    (hex) =>
      new THREE.MeshPhysicalMaterial({
        color: hex,
        roughness: 0.16,
        metalness: 0.02,
        clearcoat: 0.94,
        clearcoatRoughness: 0.09,
        sheen: 0.24,
        sheenRoughness: 0.45,
        sheenColor: new THREE.Color('#ffffff'),
      }),
  );

  const stringMat = new THREE.LineBasicMaterial({
    color: '#9aa0a8',
    transparent: true,
    opacity: 0.72,
  });

  const tethered: TetheredBalloon[] = [];

  // Flanking bouquet clusters positioned cleanly so they frame the cake on BOTH desktop & portrait phones
  // without overlapping the "24" candles or the chocolate plaque!
  const bouquetSpecs: Array<{
    anchor: [number, number, number];
    pos: [number, number, number];
    scale: number;
    colorIdx: number;
  }> = [
    // Left festive bouquet (anchored behind left gift cluster)
    { anchor: [-4.1, 1.2, -2.1], pos: [-4.55, 3.35, -2.25], scale: 0.88, colorIdx: 0 },
    { anchor: [-4.1, 1.2, -2.1], pos: [-3.75, 4.05, -2.55], scale: 0.92, colorIdx: 1 },
    { anchor: [-4.1, 1.2, -2.1], pos: [-5.15, 4.15, -1.85], scale: 0.82, colorIdx: 2 },
    { anchor: [-4.1, 1.2, -2.1], pos: [-3.15, 3.45, -3.15], scale: 0.84, colorIdx: 4 },
    { anchor: [-4.1, 1.2, -2.1], pos: [-4.35, 4.75, -2.65], scale: 0.86, colorIdx: 3 },

    // Right festive bouquet (anchored behind right gift cluster)
    { anchor: [4.55, 1.35, -2.35], pos: [4.65, 3.45, -2.45], scale: 0.9, colorIdx: 2 },
    { anchor: [4.55, 1.35, -2.35], pos: [3.85, 4.15, -2.75], scale: 0.88, colorIdx: 0 },
    { anchor: [4.55, 1.35, -2.35], pos: [5.25, 4.2, -1.95], scale: 0.82, colorIdx: 5 },
    { anchor: [4.55, 1.35, -2.35], pos: [3.2, 3.55, -3.2], scale: 0.84, colorIdx: 1 },
    { anchor: [4.55, 1.35, -2.35], pos: [4.4, 4.85, -2.75], scale: 0.86, colorIdx: 6 },

    // Upper portrait-friendly framing balloons (visible cleanly in upper 390x844 mobile viewport!)
    { anchor: [-2.4, 0.9, -3.65], pos: [-2.45, 4.45, -3.75], scale: 0.86, colorIdx: 5 },
    { anchor: [-2.4, 0.9, -3.65], pos: [-1.7, 5.15, -4.15], scale: 0.82, colorIdx: 3 },
    { anchor: [2.6, 0.2, -3.75], pos: [2.35, 4.55, -3.85], scale: 0.86, colorIdx: 4 },
    { anchor: [2.6, 0.2, -3.75], pos: [1.65, 5.25, -4.2], scale: 0.82, colorIdx: 7 },
  ];

  bouquetSpecs.forEach((spec, idx) => {
    const bGroup = new THREE.Group();
    const mesh = new THREE.Mesh(sharedGeo, balloonMats[spec.colorIdx % balloonMats.length]);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    bGroup.add(mesh);
    bGroup.scale.setScalar(spec.scale);
    bGroup.position.set(spec.pos[0], spec.pos[1], spec.pos[2]);
    group.add(bGroup);

    // Smooth curved ribbon string connecting anchor to balloon knot
    const lineGeo = new THREE.BufferGeometry();
    const positions = new Float32Array(12 * 3);
    lineGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const line = new THREE.Line(lineGeo, stringMat);
    group.add(line);

    tethered.push({
      balloonGroup: bGroup,
      stringLine: line,
      anchor: new THREE.Vector3(...spec.anchor),
      basePos: new THREE.Vector3(...spec.pos),
      phase: idx * 1.17 + 0.4,
      bobSpeed: 0.95 + (idx % 4) * 0.16,
      swayAmp: 0.13 + (idx % 3) * 0.04,
      bobAmp: 0.12 + (idx % 3) * 0.045,
      baseRotZ: ((idx % 2 === 0 ? 1 : -1) * (0.04 + (idx % 3) * 0.03)),
    });
  });

  // --- Gentle Free-Floating Background Balloons Drifting Upward ---
  const freeFloaters: FreeFloatingBalloon[] = [];
  const freeSpecs: Array<{ x: number; y: number; z: number; scale: number; colorIdx: number }> = [
    { x: -3.2, y: 5.2, z: -5.8, scale: 0.72, colorIdx: 4 },
    { x: -0.9, y: 6.1, z: -6.4, scale: 0.78, colorIdx: 2 },
    { x: 1.4, y: 5.5, z: -6.1, scale: 0.74, colorIdx: 1 },
    { x: 3.4, y: 6.4, z: -5.7, scale: 0.72, colorIdx: 3 },
    { x: -5.8, y: 4.8, z: -4.6, scale: 0.76, colorIdx: 6 },
    { x: 5.9, y: 5.6, z: -4.8, scale: 0.75, colorIdx: 0 },
  ];

  // Static curled dangling tail string attached directly to each free-floating balloon
  const tailCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, -0.04, 0),
    new THREE.Vector3(0.06, -0.42, 0.03),
    new THREE.Vector3(-0.05, -0.88, -0.04),
    new THREE.Vector3(0.04, -1.38, 0.03),
  ]);
  const tailGeo = new THREE.BufferGeometry().setFromPoints(tailCurve.getPoints(16));

  freeSpecs.forEach((fs, idx) => {
    const holder = new THREE.Group();
    const mesh = new THREE.Mesh(sharedGeo, balloonMats[fs.colorIdx % balloonMats.length]);
    holder.add(mesh);
    holder.add(new THREE.Line(tailGeo, stringMat));
    holder.scale.setScalar(fs.scale);
    holder.position.set(fs.x, fs.y, fs.z);
    group.add(holder);

    freeFloaters.push({
      mesh: holder,
      baseX: fs.x,
      baseZ: fs.z,
      y: fs.y,
      minY: 2.2,
      maxY: 9.2,
      riseSpeed: 0.24 + (idx % 3) * 0.07,
      phase: idx * 1.63,
      swayAmp: 0.32 + (idx % 3) * 0.08,
    });
  });

  const update = (elapsed: number, dt: number) => {
    // Update tethered bouquet balloons + live curved strings
    for (const tb of tethered) {
      const t = elapsed * tb.bobSpeed + tb.phase;
      const dx = Math.sin(t * 0.85) * tb.swayAmp;
      const dy = Math.sin(t) * tb.bobAmp;
      const dz = Math.cos(t * 0.72) * (tb.swayAmp * 0.65);

      const bx = tb.basePos.x + dx;
      const by = tb.basePos.y + dy;
      const bz = tb.basePos.z + dz;

      tb.balloonGroup.position.set(bx, by, bz);
      tb.balloonGroup.rotation.z = tb.baseRotZ - dx * 0.55;
      tb.balloonGroup.rotation.x = dz * 0.45;
      tb.balloonGroup.rotation.y = Math.sin(t * 0.45) * 0.35;

      // Update quadratic-bezier sagging string between anchor and balloon knot
      const attr = tb.stringLine.geometry.attributes.position as THREE.BufferAttribute;
      const ax = tb.anchor.x;
      const ay = tb.anchor.y;
      const az = tb.anchor.z;
      const midX = (ax + bx) * 0.5 + Math.sin(t * 0.9) * 0.08;
      const midY = (ay + by) * 0.5 - 0.12;
      const midZ = (az + bz) * 0.5 + Math.cos(t * 0.8) * 0.06;

      for (let i = 0; i < 12; i++) {
        const u = i / 11;
        const inv = 1 - u;
        const px = inv * inv * ax + 2 * inv * u * midX + u * u * bx;
        const py = inv * inv * ay + 2 * inv * u * midY + u * u * by;
        const pz = inv * inv * az + 2 * inv * u * midZ + u * u * bz;
        attr.setXYZ(i, px, py, pz);
      }
      attr.needsUpdate = true;
    }

    // Update free-floating background balloons rising gently through the room air
    for (const fb of freeFloaters) {
      fb.y += fb.riseSpeed * dt;
      if (fb.y > fb.maxY) {
        fb.y = fb.minY;
      }
      const swayX = Math.sin(elapsed * 0.65 + fb.phase) * fb.swayAmp;
      const swayZ = Math.cos(elapsed * 0.5 + fb.phase) * (fb.swayAmp * 0.45);
      fb.mesh.position.set(fb.baseX + swayX, fb.y, fb.baseZ + swayZ);
      fb.mesh.rotation.z = -Math.cos(elapsed * 0.65 + fb.phase) * 0.09;
      fb.mesh.rotation.y = Math.sin(elapsed * 0.35 + fb.phase) * 0.4;
    }
  };

  return { group, update };
}
