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

function makeCanvas(width: number, height: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Could not acquire 2D canvas context');
  }
  return [canvas, ctx];
}

function toTexture(
  canvas: HTMLCanvasElement,
  colorSpace: THREE.ColorSpace = THREE.NoColorSpace,
  repeatX = 1,
  repeatY = 1,
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = colorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  return tex;
}

export interface PBRMapSet {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
  metalnessMap?: THREE.CanvasTexture;
}

/**
 * Sifted Dutch-process bitter cocoa powder with velvety micro-granules
 */
export function createCocoaTextures(): PBRMapSet {
  const size = 1024;
  const rand = mulberry32(193701);

  const [cColor, ctxC] = makeCanvas(size, size);
  const [cBump, ctxB] = makeCanvas(size, size);
  const [cRough, ctxR] = makeCanvas(size, size);

  ctxC.fillStyle = '#31160b';
  ctxC.fillRect(0, 0, size, size);

  ctxB.fillStyle = '#808080';
  ctxB.fillRect(0, 0, size, size);

  ctxR.fillStyle = '#f0f0f0';
  ctxR.fillRect(0, 0, size, size);

  // Soft tonal clouds (uneven dusting thickness)
  for (let i = 0; i < 420; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const r = 18 + rand() * 85;
    const g = ctxC.createRadialGradient(x, y, 0, x, y, r);
    const dark = rand() > 0.45;
    g.addColorStop(0, dark ? 'rgba(28, 11, 5, 0.24)' : 'rgba(79, 39, 19, 0.2)');
    g.addColorStop(1, 'rgba(49, 22, 11, 0)');
    ctxC.fillStyle = g;
    ctxC.beginPath();
    ctxC.arc(x, y, r, 0, Math.PI * 2);
    ctxC.fill();

    const gb = ctxB.createRadialGradient(x, y, 0, x, y, r);
    const v = dark ? 105 : 155;
    gb.addColorStop(0, `rgba(${v},${v},${v},0.22)`);
    gb.addColorStop(1, 'rgba(128,128,128,0)');
    ctxB.fillStyle = gb;
    ctxB.beginPath();
    ctxB.arc(x, y, r, 0, Math.PI * 2);
    ctxB.fill();
  }

  // Fine sifted cocoa powder grains & micro-clumps
  for (let i = 0; i < 55000; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const rad = rand() < 0.85 ? 0.6 + rand() * 1.4 : 1.5 + rand() * 2.8;
    const shade = rand();
    const r = Math.floor(30 + shade * 46);
    const g = Math.floor(12 + shade * 24);
    const b = Math.floor(6 + shade * 12);
    ctxC.fillStyle = `rgba(${r},${g},${b},${0.45 + rand() * 0.5})`;
    ctxC.fillRect(x, y, rad, rad);

    const bv = Math.floor(50 + shade * 195);
    ctxB.fillStyle = `rgb(${bv},${bv},${bv})`;
    ctxB.fillRect(x, y, rad * 1.1, rad * 1.1);

    const rv = Math.floor(225 + rand() * 30);
    ctxR.fillStyle = `rgb(${rv},${rv},${rv})`;
    ctxR.fillRect(x, y, rad * 1.3, rad * 1.3);
  }

  return {
    map: toTexture(cColor, THREE.SRGBColorSpace, 2, 2),
    bumpMap: toTexture(cBump, THREE.NoColorSpace, 2, 2),
    roughnessMap: toTexture(cRough, THREE.NoColorSpace, 2, 2),
  };
}

/**
 * Silky Italian Mascarpone Zabaglione with Madagascar vanilla bean specks
 */
export function createMascarponeTextures(): PBRMapSet {
  const size = 1024;
  const rand = mulberry32(240419);

  const [cColor, ctxC] = makeCanvas(size, size);
  const [cBump, ctxB] = makeCanvas(size, size);
  const [cRough, ctxR] = makeCanvas(size, size);

  ctxC.fillStyle = '#efe0c4';
  ctxC.fillRect(0, 0, size, size);

  ctxB.fillStyle = '#808080';
  ctxB.fillRect(0, 0, size, size);

  ctxR.fillStyle = '#787878';
  ctxR.fillRect(0, 0, size, size);

  // Soft whipped cream folds
  for (let i = 0; i < 320; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const rx = 25 + rand() * 110;
    const ry = 8 + rand() * 32;
    const rot = rand() * Math.PI;
    ctxC.save();
    ctxC.translate(x, y);
    ctxC.rotate(rot);
    const warm = rand() > 0.5;
    ctxC.fillStyle = warm ? 'rgba(248, 238, 218, 0.25)' : 'rgba(222, 198, 160, 0.18)';
    ctxC.beginPath();
    ctxC.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
    ctxC.fill();
    ctxC.restore();

    ctxB.save();
    ctxB.translate(x, y);
    ctxB.rotate(rot);
    const v = warm ? 148 : 112;
    ctxB.fillStyle = `rgba(${v},${v},${v},0.22)`;
    ctxB.beginPath();
    ctxB.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
    ctxB.fill();
    ctxB.restore();
  }

  // Fine creamy micro-stipple & tiny whipped air bubbles
  for (let i = 0; i < 9000; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const r = 0.7 + rand() * 1.6;
    ctxB.fillStyle = rand() > 0.5 ? 'rgba(155,155,155,0.28)' : 'rgba(105,105,105,0.28)';
    ctxB.beginPath();
    ctxB.arc(x, y, r, 0, Math.PI * 2);
    ctxB.fill();
  }

  // Authentic Madagascar vanilla bean specks
  for (let i = 0; i < 520; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const r = 0.7 + rand() * 1.4;
    ctxC.fillStyle = `rgba(42, 22, 11, ${0.45 + rand() * 0.45})`;
    ctxC.beginPath();
    ctxC.ellipse(x, y, r * 1.4, r * 0.8, rand() * Math.PI, 0, Math.PI * 2);
    ctxC.fill();
  }

  // Subtle glossy sheen patches
  for (let i = 0; i < 200; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const r = 20 + rand() * 65;
    const g = ctxR.createRadialGradient(x, y, 0, x, y, r);
    const rv = Math.floor(90 + rand() * 55);
    g.addColorStop(0, `rgba(${rv},${rv},${rv},0.25)`);
    g.addColorStop(1, 'rgba(120,120,120,0)');
    ctxR.fillStyle = g;
    ctxR.beginPath();
    ctxR.arc(x, y, r, 0, Math.PI * 2);
    ctxR.fill();
  }

  return {
    map: toTexture(cColor, THREE.SRGBColorSpace, 2, 2),
    bumpMap: toTexture(cBump, THREE.NoColorSpace, 2, 2),
    roughnessMap: toTexture(cRough, THREE.NoColorSpace, 2, 2),
  };
}

/**
 * Authentic multi-layered Tiramisu cross-section & exposed perimeter:
 * Bottom espresso-soaked Savoiardi -> Mascarpone -> Mid Savoiardi -> Upper Mascarpone -> Cocoa top seam
 */
export function createTiramisuLayerTextures(): PBRMapSet {
  const width = 2048;
  const height = 1024;
  const rand = mulberry32(987654);

  const [cColor, ctxC] = makeCanvas(width, height);
  const [cBump, ctxB] = makeCanvas(width, height);
  const [cRough, ctxR] = makeCanvas(width, height);

  // Base cream background
  ctxC.fillStyle = '#efe0c5';
  ctxC.fillRect(0, 0, width, height);
  ctxB.fillStyle = '#848484';
  ctxB.fillRect(0, 0, width, height);
  ctxR.fillStyle = '#787878';
  ctxR.fillRect(0, 0, width, height);

  const drawMascarponeBand = (yStart: number, yEnd: number) => {
    const grad = ctxC.createLinearGradient(0, yStart, 0, yEnd);
    grad.addColorStop(0, '#f4e8cf');
    grad.addColorStop(0.5, '#eedec1');
    grad.addColorStop(1, '#e6d2b0');
    ctxC.fillStyle = grad;
    ctxC.fillRect(0, yStart, width, yEnd - yStart);

    ctxR.fillStyle = '#747474';
    ctxR.fillRect(0, yStart, width, yEnd - yStart);

    // Whipped horizontal streaks + tiny air holes
    for (let i = 0; i < 600; i++) {
      const x = rand() * width;
      const y = yStart + rand() * (yEnd - yStart);
      const w = 30 + rand() * 140;
      const h = 3 + rand() * 12;
      ctxC.fillStyle = rand() > 0.5 ? 'rgba(255,248,235,0.22)' : 'rgba(212,188,150,0.16)';
      ctxC.fillRect(x, y, w, h);

      const bv = rand() > 0.5 ? 142 : 118;
      ctxB.fillStyle = `rgba(${bv},${bv},${bv},0.25)`;
      ctxB.fillRect(x, y, w, h);
    }

    // Air micro-bubbles
    for (let i = 0; i < 950; i++) {
      const x = rand() * width;
      const y = yStart + rand() * (yEnd - yStart);
      const rad = 0.8 + rand() * 2.2;
      ctxC.fillStyle = 'rgba(182, 152, 114, 0.32)';
      ctxC.beginPath();
      ctxC.arc(x, y, rad, 0, Math.PI * 2);
      ctxC.fill();

      ctxB.fillStyle = 'rgba(55, 55, 55, 0.55)';
      ctxB.beginPath();
      ctxB.arc(x, y, rad, 0, Math.PI * 2);
      ctxB.fill();
    }

    // Vanilla specks
    for (let i = 0; i < 380; i++) {
      const x = rand() * width;
      const y = yStart + rand() * (yEnd - yStart);
      ctxC.fillStyle = 'rgba(38, 20, 10, 0.65)';
      ctxC.fillRect(x, y, 2, 2);
    }
  };

  const drawSavoiardiBand = (yStart: number, yEnd: number, soakIntensity: number) => {
    const bandH = yEnd - yStart;
    // Espresso dark syrup base layer behind biscuits
    const bgGrad = ctxC.createLinearGradient(0, yStart, 0, yEnd);
    bgGrad.addColorStop(0, '#3a1b0c');
    bgGrad.addColorStop(0.5, '#6b3b1b');
    bgGrad.addColorStop(1, '#261006');
    ctxC.fillStyle = bgGrad;
    ctxC.fillRect(0, yStart, width, bandH);

    ctxR.fillStyle = '#585858'; // moist espresso sheen
    ctxR.fillRect(0, yStart, width, bandH);

    // Distinct side-by-side Savoiardi ladyfinger biscuit cross-sections
    const numFingers = 16;
    const fingerW = width / numFingers;

    for (let f = 0; f < numFingers; f++) {
      const fx = f * fingerW + fingerW * 0.5;
      const fy = yStart + bandH * 0.5;
      const rx = fingerW * 0.47;
      const ry = bandH * 0.48;

      // Golden sponge interior fading to dark espresso-soaked rim
      const fg = ctxC.createRadialGradient(
        fx,
        fy - ry * 0.08,
        ry * 0.1,
        fx,
        fy,
        Math.max(rx, ry) * 1.05,
      );
      fg.addColorStop(0, soakIntensity > 0.7 ? '#b78146' : '#cfa062');
      fg.addColorStop(0.52, '#8b5426');
      fg.addColorStop(0.78, '#4a230e');
      fg.addColorStop(1, '#240f05');

      ctxC.fillStyle = fg;
      ctxC.beginPath();
      ctxC.ellipse(fx, fy, rx, ry, 0, 0, Math.PI * 2);
      ctxC.fill();

      // Cream filling nestled in gaps between rounded ladyfingers
      ctxC.fillStyle = 'rgba(235, 218, 188, 0.55)';
      ctxC.beginPath();
      ctxC.arc(f * fingerW, yStart + 6, 12, 0, Math.PI * 2);
      ctxC.arc(f * fingerW, yEnd - 6, 10, 0, Math.PI * 2);
      ctxC.fill();

      // Bump contour for biscuit pillow
      const bg = ctxB.createRadialGradient(fx, fy, 4, fx, fy, Math.max(rx, ry));
      bg.addColorStop(0, 'rgba(180,180,180,0.45)');
      bg.addColorStop(1, 'rgba(70,70,70,0.55)');
      ctxB.fillStyle = bg;
      ctxB.beginPath();
      ctxB.ellipse(fx, fy, rx, ry, 0, 0, Math.PI * 2);
      ctxB.fill();
    }

    // Porous sponge crumb holes (thousands of realistic baked sponge cavities!)
    for (let i = 0; i < 11000; i++) {
      const x = rand() * width;
      const y = yStart + rand() * bandH;
      const rad = 0.8 + rand() * 3.1;
      const dark = rand() > 0.35;
      ctxC.fillStyle = dark
        ? `rgba(28, 11, 4, ${0.35 + rand() * 0.45})`
        : `rgba(218, 174, 116, ${0.22 + rand() * 0.25})`;
      ctxC.beginPath();
      ctxC.ellipse(x, y, rad * 1.2, rad * 0.85, rand() * Math.PI, 0, Math.PI * 2);
      ctxC.fill();

      const bv = dark ? Math.floor(25 + rand() * 45) : Math.floor(155 + rand() * 65);
      ctxB.fillStyle = `rgba(${bv},${bv},${bv},0.65)`;
      ctxB.beginPath();
      ctxB.arc(x, y, rad, 0, Math.PI * 2);
      ctxB.fill();

      const rv = dark ? 80 : 185;
      ctxR.fillStyle = `rgba(${rv},${rv},${rv},0.45)`;
      ctxR.fillRect(x, y, rad * 1.5, rad * 1.5);
    }

    // Espresso bleed drips along layer transitions
    for (let i = 0; i < 180; i++) {
      const x = rand() * width;
      const r = 6 + rand() * 20;
      const g = ctxC.createRadialGradient(x, yEnd, 0, x, yEnd, r);
      g.addColorStop(0, 'rgba(38, 16, 6, 0.45)');
      g.addColorStop(1, 'rgba(38, 16, 6, 0)');
      ctxC.fillStyle = g;
      ctxC.beginPath();
      ctxC.arc(x, yEnd, r, 0, Math.PI * 2);
      ctxC.fill();
    }
  };

  // Top to bottom layout (UV v=1 is top -> y=0 on canvas)
  // 0..48: Top cocoa dusting seam
  // 48..320: Upper mascarpone cream
  // 320..530: Mid espresso-soaked savoiardi
  // 530..790: Lower mascarpone cream
  // 790..1024: Base heavily soaked espresso savoiardi
  drawMascarponeBand(44, 325);
  drawSavoiardiBand(322, 535, 0.7);
  drawMascarponeBand(530, 792);
  drawSavoiardiBand(788, 1024, 0.9);

  // Subtle internal cocoa-dusted line between mid biscuit & upper cream
  for (let i = 0; i < 3200; i++) {
    const x = rand() * width;
    const y = 322 + (rand() - 0.5) * 18;
    ctxC.fillStyle = `rgba(48, 21, 10, ${0.25 + rand() * 0.45})`;
    ctxC.fillRect(x, y, 2 + rand() * 3, 2 + rand() * 2);
  }

  // Thick velvety top cocoa powder rim spilling organically over the top edge
  const topCocoaGrad = ctxC.createLinearGradient(0, 0, 0, 72);
  topCocoaGrad.addColorStop(0, '#2a1208');
  topCocoaGrad.addColorStop(0.55, '#3b1b0e');
  topCocoaGrad.addColorStop(1, 'rgba(59, 27, 14, 0)');
  ctxC.fillStyle = topCocoaGrad;
  ctxC.fillRect(0, 0, width, 72);

  for (let i = 0; i < 9000; i++) {
    const x = rand() * width;
    const fall = Math.pow(rand(), 2.2) * 120;
    const rad = 0.8 + rand() * 2.2;
    ctxC.fillStyle = `rgba(45, 19, 9, ${0.45 + rand() * 0.5})`;
    ctxC.fillRect(x, fall, rad, rad);

    ctxR.fillStyle = 'rgba(242,242,242,0.85)';
    ctxR.fillRect(x, fall, rad * 1.4, rad * 1.4);

    const bv = Math.floor(80 + rand() * 140);
    ctxB.fillStyle = `rgba(${bv},${bv},${bv},0.6)`;
    ctxB.fillRect(x, fall, rad, rad);
  }

  // Organic wavy layer seams so boundaries aren't laser-straight
  for (const seamY of [324, 534, 790]) {
    for (let i = 0; i < 160; i++) {
      const x = (i / 160) * width;
      const dy = Math.sin(i * 0.45) * 5 + (rand() - 0.5) * 8;
      ctxC.fillStyle = 'rgba(52, 24, 10, 0.28)';
      ctxC.beginPath();
      ctxC.ellipse(x, seamY + dy, 14, 4, 0, 0, Math.PI * 2);
      ctxC.fill();
    }
  }

  return {
    map: toTexture(cColor, THREE.SRGBColorSpace, 1, 1),
    bumpMap: toTexture(cBump, THREE.NoColorSpace, 1, 1),
    roughnessMap: toTexture(cRough, THREE.NoColorSpace, 1, 1),
  };
}

/**
 * Baked Savoiardi Ladyfinger Biscuit with sugar-dusted top & espresso-stained bottom
 */
export function createSavoiardiTextures(): PBRMapSet {
  const size = 512;
  const rand = mulberry32(445566);

  const [cColor, ctxC] = makeCanvas(size, size);
  const [cBump, ctxB] = makeCanvas(size, size);
  const [cRough, ctxR] = makeCanvas(size, size);

  const g = ctxC.createLinearGradient(0, 0, 0, size);
  g.addColorStop(0, '#d5a162');
  g.addColorStop(0.45, '#be8444');
  g.addColorStop(0.75, '#7c4720');
  g.addColorStop(1, '#36180a');
  ctxC.fillStyle = g;
  ctxC.fillRect(0, 0, size, size);

  ctxB.fillStyle = '#808080';
  ctxB.fillRect(0, 0, size, size);
  ctxR.fillStyle = '#d4d4d4';
  ctxR.fillRect(0, 0, size, size);

  // Baked sponge pores & sugar crust crystals
  for (let i = 0; i < 14000; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const r = 0.7 + rand() * 2.1;
    const isSugar = y < size * 0.55 && rand() < 0.22;
    if (isSugar) {
      ctxC.fillStyle = `rgba(248, 232, 204, ${0.35 + rand() * 0.45})`;
      ctxB.fillStyle = 'rgba(225,225,225,0.75)';
      ctxR.fillStyle = 'rgba(130,130,130,0.6)';
    } else {
      const dark = rand() > 0.4;
      ctxC.fillStyle = dark
        ? `rgba(68, 34, 14, ${0.22 + rand() * 0.35})`
        : `rgba(226, 180, 118, ${0.18 + rand() * 0.25})`;
      const bv = dark ? 52 : 168;
      ctxB.fillStyle = `rgba(${bv},${bv},${bv},0.55)`;
      ctxR.fillStyle = 'rgba(215,215,215,0.5)';
    }
    ctxC.fillRect(x, y, r, r);
    ctxB.fillRect(x, y, r, r);
    ctxR.fillRect(x, y, r, r);
  }

  return {
    map: toTexture(cColor, THREE.SRGBColorSpace, 1, 1),
    bumpMap: toTexture(cBump, THREE.NoColorSpace, 1, 1),
    roughnessMap: toTexture(cRough, THREE.NoColorSpace, 1, 1),
  };
}

/**
 * Hand-tempered dark chocolate plaque with raised gold-piped "Joyeux Anniversaire Ramy"
 */
export function createChocolatePlaqueTextures(): PBRMapSet {
  const width = 2048;
  const height = 1024;
  const rand = mulberry32(241937);

  const [cColor, ctxC] = makeCanvas(width, height);
  const [cBump, ctxB] = makeCanvas(width, height);
  const [cRough, ctxR] = makeCanvas(width, height);
  const [cMetal, ctxM] = makeCanvas(width, height);

  // Rich tempered 70% Valrhona dark chocolate base
  const chocoGrad = ctxC.createLinearGradient(0, 0, width, height);
  chocoGrad.addColorStop(0, '#1e0e08');
  chocoGrad.addColorStop(0.5, '#160904');
  chocoGrad.addColorStop(1, '#22110a');
  ctxC.fillStyle = chocoGrad;
  ctxC.fillRect(0, 0, width, height);

  ctxB.fillStyle = '#555555';
  ctxB.fillRect(0, 0, width, height);

  // Tempered chocolate is smooth & glossy (low roughness ~0.18)
  ctxR.fillStyle = '#343434';
  ctxR.fillRect(0, 0, width, height);

  // Chocolate is non-metallic
  ctxM.fillStyle = '#080808';
  ctxM.fillRect(0, 0, width, height);

  // Subtle tempered spatula brush strokes & cocoa-butter marbling
  for (let i = 0; i < 160; i++) {
    const y = rand() * height;
    ctxC.strokeStyle = rand() > 0.5 ? 'rgba(54, 27, 15, 0.14)' : 'rgba(10, 4, 2, 0.2)';
    ctxC.lineWidth = 4 + rand() * 18;
    ctxC.beginPath();
    ctxC.moveTo(0, y);
    ctxC.bezierCurveTo(
      width * 0.33,
      y + (rand() - 0.5) * 40,
      width * 0.66,
      y + (rand() - 0.5) * 40,
      width,
      y + (rand() - 0.5) * 25,
    );
    ctxC.stroke();

    ctxR.strokeStyle = 'rgba(65, 65, 65, 0.12)';
    ctxR.lineWidth = 6 + rand() * 14;
    ctxR.stroke();
  }

  // Fine edible gold leaf dust brushed gently along the chocolate corners
  for (let i = 0; i < 420; i++) {
    const corner = rand();
    let x = rand() * width;
    let y = rand() * height;
    if (corner < 0.45) {
      x = rand() * 440;
      y = rand() * 280;
    } else if (corner < 0.9) {
      x = width - rand() * 460;
      y = height - rand() * 280;
    }
    const r = 1 + rand() * 4.5;
    ctxC.fillStyle = `rgba(232, 186, 88, ${0.25 + rand() * 0.5})`;
    ctxC.beginPath();
    ctxC.arc(x, y, r, 0, Math.PI * 2);
    ctxC.fill();

    ctxM.fillStyle = 'rgba(215, 215, 215, 0.7)';
    ctxM.beginPath();
    ctxM.arc(x, y, r, 0, Math.PI * 2);
    ctxM.fill();
  }

  // Helper to paint piped confectioner lettering onto Color + Bump + Roughness + Metalness simultaneously
  const drawPipedCalligraphy = (
    ctx: CanvasRenderingContext2D,
    fillStyle: string | CanvasGradient,
    strokeStyle: string | CanvasGradient,
    extraBlur = 0,
    strokeScale = 1,
  ) => {
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    if (extraBlur > 0) {
      ctx.shadowColor = typeof fillStyle === 'string' ? fillStyle : '#f5d27a';
      ctx.shadowBlur = extraBlur;
    }

    // Delicate double border frame
    ctx.strokeStyle = strokeStyle;
    ctx.lineWidth = 5 * strokeScale;
    ctx.strokeRect(86, 76, width - 172, height - 152);
    ctx.lineWidth = 2 * strokeScale;
    ctx.strokeRect(108, 98, width - 216, height - 196);

    // Top ornamental pastry flourish
    ctx.lineWidth = 5 * strokeScale;
    ctx.beginPath();
    ctx.moveTo(width * 0.3, 210);
    ctx.quadraticCurveTo(width * 0.42, 165, width * 0.5, 200);
    ctx.quadraticCurveTo(width * 0.58, 165, width * 0.7, 210);
    ctx.stroke();

    // "Joyeux Anniversaire"
    ctx.font = 'italic 600 142px "Georgia", "Palatino Linotype", "Times New Roman", serif';
    ctx.fillStyle = fillStyle;
    ctx.lineWidth = 4 * strokeScale;
    ctx.fillText('Joyeux Anniversaire', width * 0.5, 392);
    ctx.strokeText('Joyeux Anniversaire', width * 0.5, 392);

    // "Ramy" — prominent hand-piped centerpiece
    ctx.font = 'italic 700 250px "Georgia", "Palatino Linotype", "Times New Roman", serif';
    ctx.lineWidth = 7 * strokeScale;
    ctx.fillText('Ramy', width * 0.5, 650);
    ctx.strokeText('Ramy', width * 0.5, 650);

    // Bottom subtle "24 ANS" accent
    ctx.font = '600 62px "Georgia", serif';
    ctx.fillText('—  24 ANS  —', width * 0.5, 845);

    ctx.restore();
  };

  const goldGrad = ctxC.createLinearGradient(width * 0.2, 200, width * 0.8, 860);
  goldGrad.addColorStop(0, '#fae29e');
  goldGrad.addColorStop(0.35, '#e8b956');
  goldGrad.addColorStop(0.65, '#f9df94');
  goldGrad.addColorStop(1, '#c89232');

  // Subtle dark drop recess under piped icing
  ctxC.save();
  ctxC.translate(5, 7);
  drawPipedCalligraphy(ctxC, 'rgba(6, 2, 1, 0.8)', 'rgba(6, 2, 1, 0.8)', 6, 1.15);
  ctxC.restore();

  // Golden piped lettering
  drawPipedCalligraphy(ctxC, goldGrad, '#f6d889', 0, 1);

  // Raised 3D bump map for piped lettering
  drawPipedCalligraphy(ctxB, '#ffffff', '#ffffff', 5, 1.35);

  // Metallic gold roughness (~0.26) & high metalness (0.85) on letters
  drawPipedCalligraphy(ctxR, '#484848', '#484848', 2, 1.1);
  drawPipedCalligraphy(ctxM, '#dcdcdc', '#dcdcdc', 2, 1.1);

  const map = toTexture(cColor, THREE.SRGBColorSpace, 1, 1);
  const bumpMap = toTexture(cBump, THREE.NoColorSpace, 1, 1);
  const roughnessMap = toTexture(cRough, THREE.NoColorSpace, 1, 1);
  const metalnessMap = toTexture(cMetal, THREE.NoColorSpace, 1, 1);

  map.wrapS = map.wrapT = THREE.ClampToEdgeWrapping;
  bumpMap.wrapS = bumpMap.wrapT = THREE.ClampToEdgeWrapping;
  roughnessMap.wrapS = roughnessMap.wrapT = THREE.ClampToEdgeWrapping;
  metalnessMap.wrapS = metalnessMap.wrapT = THREE.ClampToEdgeWrapping;

  return { map, bumpMap, roughnessMap, metalnessMap };
}

/**
 * Artisanal wheel-thrown matte charcoal stoneware ceramic plate with cocoa powder halo dusting
 */
export function createStonewarePlateTextures(): PBRMapSet {
  const size = 1024;
  const half = size * 0.5;
  const rand = mulberry32(771122);

  const [cColor, ctxC] = makeCanvas(size, size);
  const [cBump, ctxB] = makeCanvas(size, size);
  const [cRough, ctxR] = makeCanvas(size, size);

  // Radial charcoal-basalt stoneware glaze
  const baseGrad = ctxC.createRadialGradient(half, half, 20, half, half, half);
  baseGrad.addColorStop(0, '#1d1d1b');
  baseGrad.addColorStop(0.62, '#22221f');
  baseGrad.addColorStop(0.86, '#292824');
  baseGrad.addColorStop(0.95, '#3b322a'); // exposed toasted clay rim edge
  baseGrad.addColorStop(1, '#26211c');
  ctxC.fillStyle = baseGrad;
  ctxC.fillRect(0, 0, size, size);

  ctxB.fillStyle = '#808080';
  ctxB.fillRect(0, 0, size, size);

  ctxR.fillStyle = '#888888';
  ctxR.fillRect(0, 0, size, size);

  // Concentric potter's wheel turning grooves
  for (let r = 24; r < half; r += 3.5) {
    const alpha = 0.04 + rand() * 0.08;
    const bright = rand() > 0.5;
    ctxC.strokeStyle = bright ? `rgba(255,250,242,${alpha * 0.6})` : `rgba(0,0,0,${alpha})`;
    ctxC.lineWidth = 1 + rand() * 1.8;
    ctxC.beginPath();
    ctxC.arc(half, half, r, 0, Math.PI * 2);
    ctxC.stroke();

    const bv = bright ? 148 : 112;
    ctxB.strokeStyle = `rgba(${bv},${bv},${bv},0.3)`;
    ctxB.lineWidth = 1.6;
    ctxB.beginPath();
    ctxB.arc(half, half, r, 0, Math.PI * 2);
    ctxB.stroke();
  }

  // Mineral iron stoneware glaze speckles
  for (let i = 0; i < 6500; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const rad = 0.6 + rand() * 1.4;
    ctxC.fillStyle = rand() > 0.6 ? 'rgba(72, 66, 58, 0.35)' : 'rgba(12, 12, 10, 0.45)';
    ctxC.fillRect(x, y, rad, rad);
  }

  // Organic sifted cocoa powder halo dusted onto the plate around the cake perimeter!
  for (let i = 0; i < 16000; i++) {
    const angle = rand() * Math.PI * 2;
    // Concentrate between cake edge (~0.52) and outer rim (~0.84) with natural falloff
    const dist = half * (0.48 + Math.pow(rand(), 1.65) * 0.41);
    const x = half + Math.cos(angle) * dist;
    const y = half + Math.sin(angle) * dist;
    const r = 0.7 + rand() * 2.1;
    const opacity = Math.max(0.08, (1 - (dist / half - 0.48) / 0.44) * (0.28 + rand() * 0.52));

    ctxC.fillStyle = `rgba(68, 33, 16, ${opacity})`;
    ctxC.fillRect(x, y, r, r);

    ctxR.fillStyle = `rgba(240, 240, 240, ${opacity * 0.9})`;
    ctxR.fillRect(x, y, r * 1.5, r * 1.5);

    ctxB.fillStyle = `rgba(175, 175, 175, ${opacity * 0.6})`;
    ctxB.fillRect(x, y, r, r);
  }

  return {
    map: toTexture(cColor, THREE.SRGBColorSpace, 1, 1),
    bumpMap: toTexture(cBump, THREE.NoColorSpace, 1, 1),
    roughnessMap: toTexture(cRough, THREE.NoColorSpace, 1, 1),
  };
}

/**
 * Bright natural brushed light-oak celebration dining table
 * (looks airy & bright with lights on, warm & cozy under golden candlelight when dimmed)
 */
export function createWalnutTableTextures(): PBRMapSet {
  const size = 1024;
  const rand = mulberry32(314159);

  const [cColor, ctxC] = makeCanvas(size, size);
  const [cBump, ctxB] = makeCanvas(size, size);
  const [cRough, ctxR] = makeCanvas(size, size);

  ctxC.fillStyle = '#bca286';
  ctxC.fillRect(0, 0, size, size);
  ctxB.fillStyle = '#808080';
  ctxB.fillRect(0, 0, size, size);
  ctxR.fillStyle = '#a4a4a4';
  ctxR.fillRect(0, 0, size, size);

  // Subtle architectural oak plank join seams
  for (let p = 1; p < 5; p++) {
    const py = (p / 5) * size;
    ctxC.fillStyle = 'rgba(104, 84, 64, 0.45)';
    ctxC.fillRect(0, py - 1.5, size, 3);
    ctxB.fillStyle = 'rgb(45, 45, 45)';
    ctxB.fillRect(0, py - 1.5, size, 3);
    ctxR.fillStyle = 'rgb(210, 210, 210)';
    ctxR.fillRect(0, py - 1.5, size, 3);
  }

  // Soft brushed warm honey-oak fibers
  for (let i = 0; i < 1100; i++) {
    const y = rand() * size;
    const thickness = 0.8 + rand() * 3.8;
    const wave = (rand() - 0.5) * 16;
    const tone = rand();
    const r = Math.floor(158 + tone * 42);
    const g = Math.floor(132 + tone * 38);
    const b = Math.floor(104 + tone * 34);

    ctxC.strokeStyle = `rgba(${r},${g},${b},${0.26 + rand() * 0.34})`;
    ctxC.lineWidth = thickness;
    ctxC.beginPath();
    ctxC.moveTo(0, y);
    ctxC.bezierCurveTo(size * 0.3, y + wave, size * 0.7, y - wave, size, y);
    ctxC.stroke();

    const bv = Math.floor(104 + tone * 48);
    ctxB.strokeStyle = `rgba(${bv},${bv},${bv},0.28)`;
    ctxB.lineWidth = thickness * 0.8;
    ctxB.stroke();

    const rv = Math.floor(125 + (1 - tone) * 65);
    ctxR.strokeStyle = `rgba(${rv},${rv},${rv},0.24)`;
    ctxR.lineWidth = thickness;
    ctxR.stroke();
  }

  // Fine natural wood pore grain flecks
  for (let i = 0; i < 4200; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const len = 5 + rand() * 18;
    ctxC.fillStyle = 'rgba(148, 128, 105, 0.22)';
    ctxC.fillRect(x, y, len, 1.1);
    ctxB.fillStyle = 'rgba(65, 65, 65, 0.32)';
    ctxB.fillRect(x, y, len, 1.1);
  }

  return {
    map: toTexture(cColor, THREE.SRGBColorSpace, 4, 4),
    bumpMap: toTexture(cBump, THREE.NoColorSpace, 4, 4),
    roughnessMap: toTexture(cRough, THREE.NoColorSpace, 4, 4),
  };
}

/**
 * Italian Espresso Crema with hazelnut tiger-striping
 */
export function createEspressoCremaTexture(): THREE.CanvasTexture {
  const size = 512;
  const half = size * 0.5;
  const rand = mulberry32(551937);
  const [canvas, ctx] = makeCanvas(size, size);

  const g = ctx.createRadialGradient(half, half, 12, half, half, half);
  g.addColorStop(0, '#c6843d');
  g.addColorStop(0.55, '#9d5822');
  g.addColorStop(0.82, '#5a2a0e');
  g.addColorStop(1, '#261005');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);

  // Tiger-stripe swirls
  for (let i = 0; i < 85; i++) {
    const a = rand() * Math.PI * 2;
    const r = 20 + rand() * (half * 0.72);
    ctx.strokeStyle = rand() > 0.45 ? 'rgba(62, 24, 8, 0.32)' : 'rgba(222, 165, 92, 0.28)';
    ctx.lineWidth = 3 + rand() * 9;
    ctx.beginPath();
    ctx.arc(half, half, r, a, a + 0.5 + rand() * 1.1);
    ctx.stroke();
  }

  // Tiny crema microfoam bubbles
  for (let i = 0; i < 2400; i++) {
    const a = rand() * Math.PI * 2;
    const r = Math.sqrt(rand()) * half * 0.94;
    const x = half + Math.cos(a) * r;
    const y = half + Math.sin(a) * r;
    ctx.fillStyle = rand() > 0.5 ? 'rgba(235, 190, 125, 0.3)' : 'rgba(50, 20, 7, 0.32)';
    ctx.fillRect(x, y, 1.5, 1.5);
  }

  return toTexture(canvas, THREE.SRGBColorSpace, 1, 1);
}

/**
 * Wispy multi-lobe cloud texture for rising wax smoke & espresso steam
 */
export function createSoftSmokeTexture(): THREE.CanvasTexture {
  const size = 256;
  const half = size * 0.5;
  const rand = mulberry32(88824);
  const [canvas, ctx] = makeCanvas(size, size);

  ctx.clearRect(0, 0, size, size);
  for (let i = 0; i < 18; i++) {
    const ox = half + (rand() - 0.5) * 66;
    const oy = half + (rand() - 0.5) * 66;
    const r = 34 + rand() * 58;
    const g = ctx.createRadialGradient(ox, oy, 0, ox, oy, r);
    g.addColorStop(0, 'rgba(225, 232, 244, 0.16)');
    g.addColorStop(0.55, 'rgba(195, 205, 222, 0.08)');
    g.addColorStop(1, 'rgba(180, 192, 210, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(ox, oy, r, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = toTexture(canvas, THREE.SRGBColorSpace, 1, 1);
  tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
  return tex;
}

/**
 * Smooth quadratic radial glow halo for incandescent candle flames
 */
export function createSoftGlowTexture(): THREE.CanvasTexture {
  const size = 256;
  const half = size * 0.5;
  const [canvas, ctx] = makeCanvas(size, size);

  const g = ctx.createRadialGradient(half, half, 0, half, half, half);
  g.addColorStop(0, 'rgba(255, 238, 190, 0.95)');
  g.addColorStop(0.18, 'rgba(255, 174, 72, 0.58)');
  g.addColorStop(0.48, 'rgba(255, 110, 28, 0.16)');
  g.addColorStop(1, 'rgba(255, 70, 10, 0)');

  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);

  const tex = toTexture(canvas, THREE.SRGBColorSpace, 1, 1);
  tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
  return tex;
}
