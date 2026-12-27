import * as THREE from 'three';
import { createSoftGlowTexture } from './textures';

export interface CelebrationSystem {
  group: THREE.Group;
  trigger: () => void;
  reset: () => void;
  update: (elapsed: number, dt: number) => void;
}

interface ConfettiPiece {
  mesh: THREE.Mesh;
  vx: number;
  vy: number;
  vz: number;
  rx: number;
  ry: number;
  rz: number;
  wobblePhase: number;
  wobbleSpeed: number;
}

/**
 * Manages two atmospheric layers:
 * 1. Subtle floating warm studio cocoa/gold dust motes drifting softly in the key spotlight.
 * 2. USMA Rouge (#FF3B30) & Noir (#141513) celebratory foil confetti & rising red flare embers
 *    triggered the moment Ramy blows out all candles!
 */
export function createCelebrationSystem(): CelebrationSystem {
  const group = new THREE.Group();

  const bokehTex = createSoftGlowTexture();

  // --- 1. Ambient Studio Dust Motes (soft circular bokeh orbs in studio light) ---
  const dustCount = 85;
  const dustPos = new Float32Array(dustCount * 3);
  const dustSeeds = new Float32Array(dustCount);
  for (let i = 0; i < dustCount; i++) {
    const a = Math.random() * Math.PI * 2;
    const r = 0.8 + Math.random() * 4.8;
    dustPos[i * 3] = Math.cos(a) * r;
    dustPos[i * 3 + 1] = 0.5 + Math.random() * 4.2;
    dustPos[i * 3 + 2] = Math.sin(a) * r;
    dustSeeds[i] = Math.random() * Math.PI * 2;
  }
  const dustGeo = new THREE.BufferGeometry();
  dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3));
  const dustMat = new THREE.PointsMaterial({
    map: bokehTex,
    color: '#ffe2b8',
    size: 0.085,
    transparent: true,
    opacity: 0.42,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const dustPoints = new THREE.Points(dustGeo, dustMat);
  group.add(dustPoints);

  // --- 2. USMA Rouge & Noir Celebration Confetti & Flare Embers ---
  const confettiGroup = new THREE.Group();
  confettiGroup.visible = false;
  group.add(confettiGroup);

  const pieces: ConfettiPiece[] = [];
  const confettiGeo = new THREE.PlaneGeometry(0.11, 0.055);
  const mats = [
    new THREE.MeshStandardMaterial({
      color: '#ff3b30',
      roughness: 0.25,
      metalness: 0.55,
      emissive: '#550906',
      emissiveIntensity: 0.4,
      side: THREE.DoubleSide,
    }),
    new THREE.MeshStandardMaterial({
      color: '#121311',
      roughness: 0.22,
      metalness: 0.65,
      side: THREE.DoubleSide,
    }),
    new THREE.MeshStandardMaterial({
      color: '#f2f2ee',
      roughness: 0.2,
      metalness: 0.72,
      side: THREE.DoubleSide,
    }),
  ];

  for (let i = 0; i < 150; i++) {
    const mat = mats[i % 10 < 5 ? 0 : i % 10 < 8 ? 1 : 2]; // 50% Rouge, 30% Noir, 20% White foil
    const mesh = new THREE.Mesh(confettiGeo, mat);
    confettiGroup.add(mesh);
    pieces.push({
      mesh,
      vx: 0,
      vy: 0,
      vz: 0,
      rx: 0,
      ry: 0,
      rz: 0,
      wobblePhase: Math.random() * Math.PI * 2,
      wobbleSpeed: 2.5 + Math.random() * 4.0,
    });
  }

  // Rising USMA Crimson Flare Sparks
  const sparkCount = 65;
  const sparkPos = new Float32Array(sparkCount * 3);
  const sparkVel = new Float32Array(sparkCount * 3);
  const sparkGeo = new THREE.BufferGeometry();
  sparkGeo.setAttribute('position', new THREE.BufferAttribute(sparkPos, 3));
  const sparkMat = new THREE.PointsMaterial({
    map: bokehTex,
    color: '#ff3b30',
    size: 0.16,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const sparkPoints = new THREE.Points(sparkGeo, sparkMat);
  group.add(sparkPoints);

  let active = false;
  let burstAge = 0;

  const trigger = () => {
    active = true;
    burstAge = 0;
    confettiGroup.visible = true;
    sparkMat.opacity = 0.9;

    for (const p of pieces) {
      const angle = Math.random() * Math.PI * 2;
      const spread = 0.6 + Math.random() * 3.2;
      p.mesh.position.set(
        Math.cos(angle) * (0.3 + Math.random() * 1.1),
        1.8 + Math.random() * 0.8,
        Math.sin(angle) * (0.3 + Math.random() * 1.1),
      );
      p.vx = Math.cos(angle) * spread;
      p.vy = 2.6 + Math.random() * 3.8;
      p.vz = Math.sin(angle) * spread;
      p.rx = (Math.random() - 0.5) * 9;
      p.ry = (Math.random() - 0.5) * 9;
      p.rz = (Math.random() - 0.5) * 9;
      p.mesh.rotation.set(Math.random() * 6, Math.random() * 6, Math.random() * 6);
      p.mesh.scale.setScalar(0.8 + Math.random() * 0.7);
    }

    for (let i = 0; i < sparkCount; i++) {
      const a = Math.random() * Math.PI * 2;
      const r = 1.4 + Math.random() * 2.4;
      sparkPos[i * 3] = Math.cos(a) * r;
      sparkPos[i * 3 + 1] = 0.2 + Math.random() * 1.5;
      sparkPos[i * 3 + 2] = Math.sin(a) * r;
      sparkVel[i * 3] = (Math.random() - 0.5) * 0.45;
      sparkVel[i * 3 + 1] = 0.8 + Math.random() * 1.6;
      sparkVel[i * 3 + 2] = (Math.random() - 0.5) * 0.45;
    }
    sparkGeo.attributes.position.needsUpdate = true;
  };

  const reset = () => {
    active = false;
    burstAge = 0;
    confettiGroup.visible = false;
    sparkMat.opacity = 0;
  };

  const update = (elapsed: number, dt: number) => {
    // Gentle floating studio motes
    const dp = dustGeo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < dustCount; i++) {
      const seed = dustSeeds[i];
      let y = dp.getY(i) + dt * 0.045;
      if (y > 4.8) y = 0.45;
      const x = dp.getX(i) + Math.sin(elapsed * 0.35 + seed) * dt * 0.03;
      const z = dp.getZ(i) + Math.cos(elapsed * 0.28 + seed) * dt * 0.03;
      dp.setXYZ(i, x, y, z);
    }
    dp.needsUpdate = true;

    if (!active) return;

    burstAge += dt;

    // Confetti aerodynamics (gravity + drag + flutter)
    for (const p of pieces) {
      p.vy -= 3.6 * dt;
      const drag = Math.exp(-1.25 * dt);
      p.vx *= drag;
      p.vz *= drag;
      p.vy = Math.max(p.vy, -1.05); // terminal flutter velocity

      const flutterX = Math.sin(elapsed * p.wobbleSpeed + p.wobblePhase) * 0.45;
      const flutterZ = Math.cos(elapsed * p.wobbleSpeed * 0.8 + p.wobblePhase) * 0.45;

      p.mesh.position.x += (p.vx + flutterX) * dt;
      p.mesh.position.y += p.vy * dt;
      p.mesh.position.z += (p.vz + flutterZ) * dt;

      if (p.mesh.position.y > 0.04) {
        p.mesh.rotation.x += p.rx * dt;
        p.mesh.rotation.y += p.ry * dt;
        p.mesh.rotation.z += p.rz * dt;
      } else {
        // Settle cleanly onto tabletop / plate
        p.mesh.position.y = 0.04;
        p.vx *= 0.85;
        p.vz *= 0.85;
      }
    }

    // Rising crimson stadium flare sparks
    const sp = sparkGeo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < sparkCount; i++) {
      let x = sp.getX(i) + (sparkVel[i * 3] + Math.sin(elapsed * 2 + i) * 0.25) * dt;
      let y = sp.getY(i) + sparkVel[i * 3 + 1] * dt;
      let z = sp.getZ(i) + (sparkVel[i * 3 + 2] + Math.cos(elapsed * 1.7 + i) * 0.25) * dt;
      if (y > 5.8) {
        const a = Math.random() * Math.PI * 2;
        const r = 1.6 + Math.random() * 2.4;
        x = Math.cos(a) * r;
        y = 0.25;
        z = Math.sin(a) * r;
      }
      sp.setXYZ(i, x, y, z);
    }
    sp.needsUpdate = true;
    sparkMat.opacity = Math.min(0.85, burstAge * 1.2) * (0.65 + 0.35 * Math.sin(elapsed * 4.5));
  };

  return { group, trigger, reset, update };
}
