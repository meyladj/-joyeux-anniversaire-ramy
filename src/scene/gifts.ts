import * as THREE from 'three';

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

type WrapPattern = 'solid-linen' | 'usma-stripes' | 'gold-dots' | 'diagonal-stripe' | 'chevron';

function createWrappingPaperTexture(
  baseColor: string,
  accentColor: string,
  pattern: WrapPattern,
  seed: number,
): { map: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture } {
  const size = 512;
  const rand = mulberry32(seed);

  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;

  const b = document.createElement('canvas');
  b.width = size;
  b.height = size;
  const bCtx = b.getContext('2d')!;

  ctx.fillStyle = baseColor;
  ctx.fillRect(0, 0, size, size);

  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, size, size);

  // Paper fiber grain
  for (let i = 0; i < 6500; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const len = 2 + rand() * 8;
    const shade = rand() > 0.5 ? 'rgba(255,255,255,0.045)' : 'rgba(0,0,0,0.05)';
    ctx.fillStyle = shade;
    ctx.fillRect(x, y, len, 1.2);

    const bv = rand() > 0.5 ? 142 : 114;
    bCtx.fillStyle = `rgba(${bv},${bv},${bv},0.35)`;
    bCtx.fillRect(x, y, len, 1.2);
  }

  if (pattern === 'usma-stripes') {
    const stripeW = 32;
    ctx.fillStyle = accentColor;
    for (let x = 0; x < size; x += stripeW * 2) {
      ctx.fillRect(x, 0, stripeW, size);
      bCtx.fillStyle = 'rgba(155,155,155,0.22)';
      bCtx.fillRect(x, 0, stripeW, size);
    }
  } else if (pattern === 'gold-dots') {
    ctx.fillStyle = accentColor;
    bCtx.fillStyle = 'rgba(180,180,180,0.45)';
    const step = 44;
    for (let row = 0; row < size / step + 1; row++) {
      for (let col = 0; col < size / step + 1; col++) {
        const cx = col * step + (row % 2 === 0 ? 0 : step * 0.5);
        const cy = row * step;
        ctx.beginPath();
        ctx.arc(cx, cy, 5.5, 0, Math.PI * 2);
        ctx.fill();
        bCtx.beginPath();
        bCtx.arc(cx, cy, 5.5, 0, Math.PI * 2);
        bCtx.fill();
      }
    }
  } else if (pattern === 'diagonal-stripe') {
    ctx.save();
    ctx.strokeStyle = accentColor;
    ctx.lineWidth = 14;
    for (let i = -size; i < size * 2; i += 48) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i + size, size);
      ctx.stroke();
    }
    ctx.restore();
  } else if (pattern === 'chevron') {
    ctx.strokeStyle = accentColor;
    ctx.lineWidth = 8;
    const step = 42;
    for (let y = -step; y < size + step; y += step) {
      ctx.beginPath();
      for (let x = 0; x <= size + step; x += step) {
        const dy = ((x / step) % 2 === 0 ? -12 : 12);
        if (x === 0) ctx.moveTo(x, y + dy);
        else ctx.lineTo(x, y + dy);
      }
      ctx.stroke();
    }
  }

  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.anisotropy = 4;

  const bumpMap = new THREE.CanvasTexture(b);
  bumpMap.wrapS = bumpMap.wrapT = THREE.RepeatWrapping;

  return { map, bumpMap };
}

function createGiftTagTexture(label: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#f8f6f2';
  ctx.fillRect(0, 0, 256, 128);
  ctx.strokeStyle = '#e4002b';
  ctx.lineWidth = 5;
  ctx.strokeRect(10, 10, 236, 108);
  ctx.fillStyle = '#151515';
  ctx.font = '700 40px "Helvetica Neue", Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, 128, 66);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Builds a realistic sculpted 3D satin bow (4 arched ribbon loops, center knot & 2 trailing ribbon tails)
 */
function createSculptedBow(ribbonMat: THREE.Material, scale: number): THREE.Group {
  const bow = new THREE.Group();

  // 4 full curved satin ribbon loops arranged symmetrically
  const loopAngles = [0.35, Math.PI - 0.35, Math.PI + 0.35, -0.35];
  for (const ang of loopAngles) {
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0.01, 0),
      new THREE.Vector3(Math.cos(ang) * 0.14, 0.15, Math.sin(ang) * 0.14),
      new THREE.Vector3(Math.cos(ang) * 0.26, 0.12, Math.sin(ang) * 0.26),
      new THREE.Vector3(Math.cos(ang) * 0.21, 0.02, Math.sin(ang) * 0.21),
      new THREE.Vector3(0, 0.008, 0),
    ]);
    const tubeGeo = new THREE.TubeGeometry(curve, 18, 0.036, 8, false);
    // Slightly flatten ribbon tube vertically so it reads as wide satin ribbon!
    tubeGeo.scale(1.0, 0.42, 1.0);
    const loopMesh = new THREE.Mesh(tubeGeo, ribbonMat);
    loopMesh.castShadow = true;
    bow.add(loopMesh);
  }

  // Two softer upper secondary loops for lush gift-shop fullness
  for (const ang of [Math.PI * 0.5, -Math.PI * 0.5]) {
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0.02, 0),
      new THREE.Vector3(Math.cos(ang) * 0.11, 0.18, Math.sin(ang) * 0.11),
      new THREE.Vector3(Math.cos(ang) * 0.19, 0.14, Math.sin(ang) * 0.19),
      new THREE.Vector3(0, 0.02, 0),
    ]);
    const tubeGeo = new THREE.TubeGeometry(curve, 14, 0.03, 7, false);
    tubeGeo.scale(1.0, 0.45, 1.0);
    const mesh = new THREE.Mesh(tubeGeo, ribbonMat);
    mesh.castShadow = true;
    bow.add(mesh);
  }

  // Central tied knot pillow
  const knot = new THREE.Mesh(new THREE.SphereGeometry(0.052, 14, 10), ribbonMat);
  knot.scale.set(1.0, 0.72, 1.0);
  knot.position.y = 0.045;
  knot.castShadow = true;
  bow.add(knot);

  // Two draped ribbon tails flowing onto the box lid
  for (const dir of [-1, 1]) {
    const tailCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0.03, 0),
      new THREE.Vector3(dir * 0.14, 0.038, 0.14),
      new THREE.Vector3(dir * 0.25, 0.014, 0.27),
      new THREE.Vector3(dir * 0.32, 0.008, 0.36),
    ]);
    const tailGeo = new THREE.TubeGeometry(tailCurve, 12, 0.028, 6, false);
    tailGeo.scale(1.0, 0.25, 1.0);
    const tail = new THREE.Mesh(tailGeo, ribbonMat);
    bow.add(tail);
  }

  bow.scale.setScalar(scale);
  return bow;
}

interface GiftSpec {
  x: number;
  y: number;
  z: number;
  w: number;
  h: number;
  d: number;
  rotY: number;
  styleIndex: number;
  tag?: string;
}

/**
 * Creates a rich ring and stacked clusters of 18 photorealistic wrapped 3D gift boxes
 * surrounding the tiramisu cake on the celebration table.
 */
export function buildGiftBoxes(): THREE.Group {
  const root = new THREE.Group();

  // Curated luxury festive palette (harmonizing Rouge & Noir USMA nods + bright celebration tones)
  const styles: Array<{
    paper: THREE.MeshStandardMaterial;
    ribbon: THREE.MeshPhysicalMaterial;
  }> = [
    // 0: Deep USMA Crimson paper + Obsidian Black satin ribbon
    (() => {
      const t = createWrappingPaperTexture('#c4122b', '#a30d22', 'diagonal-stripe', 101);
      return {
        paper: new THREE.MeshStandardMaterial({ map: t.map, bumpMap: t.bumpMap, bumpScale: 0.01, roughness: 0.62 }),
        ribbon: new THREE.MeshPhysicalMaterial({ color: '#161618', roughness: 0.24, metalness: 0.08, clearcoat: 0.5 }),
      };
    })(),
    // 1: Crisp Swiss White paper + Gold polka dots + Vibrant Crimson satin ribbon
    (() => {
      const t = createWrappingPaperTexture('#f5f3ef', '#d9b15f', 'gold-dots', 202);
      return {
        paper: new THREE.MeshStandardMaterial({ map: t.map, bumpMap: t.bumpMap, bumpScale: 0.012, roughness: 0.56 }),
        ribbon: new THREE.MeshPhysicalMaterial({ color: '#d80b2a', roughness: 0.24, metalness: 0.05, clearcoat: 0.55 }),
      };
    })(),
    // 2: Iconic Rouge & Noir USMA vertical stripes + Brushed Gold ribbon
    (() => {
      const t = createWrappingPaperTexture('#151618', '#cc1028', 'usma-stripes', 303);
      return {
        paper: new THREE.MeshStandardMaterial({ map: t.map, bumpMap: t.bumpMap, bumpScale: 0.01, roughness: 0.54 }),
        ribbon: new THREE.MeshPhysicalMaterial({ color: '#e2ba62', roughness: 0.26, metalness: 0.72, clearcoat: 0.35 }),
      };
    })(),
    // 3: Matte Charcoal Noir paper + Swiss Red satin ribbon
    (() => {
      const t = createWrappingPaperTexture('#1d1e21', '#292b2f', 'chevron', 404);
      return {
        paper: new THREE.MeshStandardMaterial({ map: t.map, bumpMap: t.bumpMap, bumpScale: 0.014, roughness: 0.68 }),
        ribbon: new THREE.MeshPhysicalMaterial({ color: '#e4002b', roughness: 0.22, metalness: 0.06, clearcoat: 0.6 }),
      };
    })(),
    // 4: Warm Champagne Gold paper + Matte Black velvet ribbon
    (() => {
      const t = createWrappingPaperTexture('#dfc282', '#cba85d', 'diagonal-stripe', 505);
      return {
        paper: new THREE.MeshStandardMaterial({ map: t.map, bumpMap: t.bumpMap, bumpScale: 0.01, roughness: 0.36, metalness: 0.42 }),
        ribbon: new THREE.MeshPhysicalMaterial({ color: '#18181a', roughness: 0.45, metalness: 0.04 }),
      };
    })(),
    // 5: Warm Sand Kraft linen paper + White & Red satin ribbon
    (() => {
      const t = createWrappingPaperTexture('#d5bc98', '#c2a37a', 'solid-linen', 606);
      return {
        paper: new THREE.MeshStandardMaterial({ map: t.map, bumpMap: t.bumpMap, bumpScale: 0.018, roughness: 0.78 }),
        ribbon: new THREE.MeshPhysicalMaterial({ color: '#d4122e', roughness: 0.25, clearcoat: 0.45 }),
      };
    })(),
    // 6: Deep Midnight Navy paper + Champagne Gold ribbon
    (() => {
      const t = createWrappingPaperTexture('#1f2c40', '#d8b464', 'gold-dots', 707);
      return {
        paper: new THREE.MeshStandardMaterial({ map: t.map, bumpMap: t.bumpMap, bumpScale: 0.01, roughness: 0.58 }),
        ribbon: new THREE.MeshPhysicalMaterial({ color: '#e6c373', roughness: 0.24, metalness: 0.75 }),
      };
    })(),
  ];

  // 7 curated luxury gift boxes flanking the left & right sides of the cake
  // Keeps the backdrop behind the "24" candles 100% open and uncluttered!
  const specs: GiftSpec[] = [
    // Left flanking cluster (3 boxes, one stacked with "RAMY" tag)
    { x: -4.25, y: 0, z: -2.1, w: 1.48, h: 1.28, d: 1.38, rotY: 0.28, styleIndex: 2 },
    { x: -4.18, y: 1.28, z: -2.05, w: 0.96, h: 0.68, d: 0.92, rotY: 0.62, styleIndex: 1, tag: 'RAMY' },
    { x: -4.65, y: 0, z: 2.15, w: 1.15, h: 0.78, d: 1.08, rotY: 0.44, styleIndex: 3 },

    // Right flanking cluster (3 boxes, one with "24 ANS" tag)
    { x: 4.55, y: 0, z: -2.35, w: 1.42, h: 1.38, d: 1.32, rotY: -0.32, styleIndex: 0 },
    { x: 4.85, y: 0, z: 0.75, w: 1.28, h: 0.92, d: 1.18, rotY: -0.4, styleIndex: 4, tag: '24 ANS' },
    { x: 4.15, y: 0, z: 2.35, w: 0.98, h: 0.66, d: 0.96, rotY: 0.34, styleIndex: 1 },

    // Subtle accent box tucked cleanly back-left (clear of the 24 silhouette)
    { x: -2.75, y: 0, z: -3.65, w: 1.22, h: 0.96, d: 1.12, rotY: -0.2, styleIndex: 0 },
  ];

  // Box index 0 has box index 1 stacked directly on top
  const hasTopStack = new Set<number>([0]);

  specs.forEach((s, idx) => {
    const g = new THREE.Group();
    g.position.set(s.x, s.y, s.z);
    g.rotation.y = s.rotY;

    const style = styles[s.styleIndex % styles.length];
    const lidH = Math.min(0.24, s.h * 0.22);
    const bodyH = s.h - lidH * 0.78;
    const lidOverhang = 0.045;

    // Main gift box body
    const body = new THREE.Mesh(new THREE.BoxGeometry(s.w, bodyH, s.d), style.paper);
    body.position.y = bodyH * 0.5;
    body.castShadow = true;
    body.receiveShadow = true;
    g.add(body);

    // Separate overhanging box lid (creates an unmistakable realistic box lip shadow!)
    const lid = new THREE.Mesh(
      new THREE.BoxGeometry(s.w + lidOverhang, lidH, s.d + lidOverhang),
      style.paper,
    );
    lid.position.y = s.h - lidH * 0.5;
    lid.castShadow = true;
    lid.receiveShadow = true;
    g.add(lid);

    // Crisp crossing 3D satin ribbons snugly hugging both body and lid
    const ribW = Math.max(0.095, Math.min(0.18, Math.min(s.w, s.d) * 0.14));
    const ribThick = 0.014;

    // Ribbon wrap along X-axis
    const ribBodyX = new THREE.Mesh(
      new THREE.BoxGeometry(s.w + ribThick * 2, bodyH + 0.005, ribW),
      style.ribbon,
    );
    ribBodyX.position.y = bodyH * 0.5;
    ribBodyX.castShadow = true;
    g.add(ribBodyX);

    const ribLidX = new THREE.Mesh(
      new THREE.BoxGeometry(s.w + lidOverhang + ribThick * 2, lidH + ribThick, ribW),
      style.ribbon,
    );
    ribLidX.position.y = s.h - lidH * 0.5 + ribThick * 0.35;
    ribLidX.castShadow = true;
    g.add(ribLidX);

    // Ribbon wrap along Z-axis
    const ribBodyZ = new THREE.Mesh(
      new THREE.BoxGeometry(ribW, bodyH + 0.005, s.d + ribThick * 2),
      style.ribbon,
    );
    ribBodyZ.position.y = bodyH * 0.5;
    ribBodyZ.castShadow = true;
    g.add(ribBodyZ);

    const ribLidZ = new THREE.Mesh(
      new THREE.BoxGeometry(ribW, lidH + ribThick, s.d + lidOverhang + ribThick * 2),
      style.ribbon,
    );
    ribLidZ.position.y = s.h - lidH * 0.5 + ribThick * 0.35;
    ribLidZ.castShadow = true;
    g.add(ribLidZ);

    // Sculpted 3D multi-loop satin bow on top (unless another box is stacked directly on top!)
    if (!hasTopStack.has(idx)) {
      const bowScale = Math.max(0.72, Math.min(1.38, Math.min(s.w, s.d) * 0.92));
      const bow = createSculptedBow(style.ribbon, bowScale);
      bow.position.y = s.h + ribThick;
      bow.rotation.y = (idx * 0.83) % (Math.PI * 2);
      g.add(bow);
    }

    // Optional small paper gift tag resting diagonally on lid
    if (s.tag) {
      const tagMat = new THREE.MeshStandardMaterial({
        map: createGiftTagTexture(s.tag),
        roughness: 0.72,
      });
      const tagMesh = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.008, 0.16), tagMat);
      tagMesh.position.set(s.w * 0.22, s.h + ribThick + 0.008, s.d * 0.24);
      tagMesh.rotation.y = 0.42;
      tagMesh.castShadow = true;
      g.add(tagMesh);
    }

    root.add(g);
  });

  return root;
}
