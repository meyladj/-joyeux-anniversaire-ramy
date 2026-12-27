import './styles.css';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';

import { buildStudioEnvironment } from './scene/environment';
import { buildTiramisuScene } from './scene/tiramisu';
import { buildGiftBoxes } from './scene/gifts';
import { buildFloatingBalloons } from './scene/balloons';
import { buildCandleSystem } from './scene/candles';
import { createCelebrationSystem } from './scene/celebration';
import { BreathAudioEngine } from './audio/breath';
import { initUsmaModal } from './ui/usmaModal';

const HERO_BASE_POS = new THREE.Vector3(0.55, 4.95, 10.65);
const HERO_BASE_TARGET = new THREE.Vector3(0.0, 1.18, -0.25);

/**
 * Computes responsive camera position & look target so portrait smartphone screens
 * pull back smoothly and frame the entire tiramisu, "24" candles & flanking gift boxes above the bottom controls!
 */
function getResponsiveHeroCamera(aspect: number): { pos: THREE.Vector3; target: THREE.Vector3 } {
  const pos = HERO_BASE_POS.clone();
  const target = HERO_BASE_TARGET.clone();

  if (aspect < 1.0) {
    const distScale = Math.min(1.88, Math.max(1.12, 1.04 / Math.max(0.42, aspect)));
    const offset = pos.clone().sub(target).multiplyScalar(distScale);
    offset.y *= 0.88;
    target.y -= 0.42;
    pos.copy(target).add(offset);
  }
  return { pos, target };
}

const DEDICACE_DURATION_MS = 2600;

function bootstrap(): void {
  const container = document.getElementById('canvas-root') as HTMLDivElement;

  const scene = new THREE.Scene();

  const initialAspect = window.innerWidth / window.innerHeight;
  const camera = new THREE.PerspectiveCamera(36, initialAspect, 0.1, 75);
  const initialPreset = getResponsiveHeroCamera(initialAspect);
  camera.position.copy(initialPreset.pos);

  const renderer = new THREE.WebGLRenderer({
    antialias: true,
    powerPreference: 'high-performance',
  });
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  container.appendChild(renderer.domElement);

  const composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  const bloomPass = new UnrealBloomPass(
    new THREE.Vector2(window.innerWidth, window.innerHeight),
    0.16,
    0.38,
    1.15,
  );
  composer.addPass(bloomPass);
  composer.addPass(new OutputPass());

  const controls = new OrbitControls(camera, renderer.domElement);
  controls.target.copy(initialPreset.target);
  controls.enableDamping = true;
  controls.dampingFactor = 0.06;
  controls.enablePan = false;
  controls.minDistance = 3.2;
  controls.maxDistance = 24.0;
  controls.minPolarAngle = 0.18;
  controls.maxPolarAngle = Math.PI * 0.465;
  controls.update();

  // --- Scene Components ---
  const studioRig = buildStudioEnvironment(renderer, scene);
  const tiramisu = buildTiramisuScene();
  scene.add(tiramisu.root);

  const giftBoxes = buildGiftBoxes();
  scene.add(giftBoxes);

  const balloons = buildFloatingBalloons();
  scene.add(balloons.group);

  const candles = buildCandleSystem(tiramisu.cakeTopY, tiramisu.isPointInSlice);
  scene.add(candles.group);

  const celebration = createCelebrationSystem();
  scene.add(celebration.group);

  const breathAudio = new BreathAudioEngine();

  // --- DOM References ---
  const breathPanelEl = document.getElementById('breath-panel') as HTMLElement;
  const breathStatusEl = document.getElementById('breath-status-label') as HTMLSpanElement;
  const micStateLabelEl = document.getElementById('mic-state-label') as HTMLSpanElement;
  const breathBarsContainer = document.getElementById('breath-bars') as HTMLDivElement;
  const lightHintEl = document.getElementById('light-hint') as HTMLDivElement;

  const btnHeroLight = document.getElementById('btn-hero-light') as HTMLButtonElement;
  const btnLightToggle = document.getElementById('btn-light-toggle') as HTMLButtonElement;
  const heroBlowGroup = document.getElementById('hero-blow-group') as HTMLDivElement;
  const btnBlow = document.getElementById('btn-blow') as HTMLButtonElement;
  const btnMic = document.getElementById('btn-mic') as HTMLButtonElement;
  const btnMicText = document.getElementById('btn-mic-text') as HTMLSpanElement;
  const btnRelight = document.getElementById('btn-relight') as HTMLButtonElement;
  const btnSlice = document.getElementById('btn-slice') as HTMLButtonElement;
  const btnSliceText = document.getElementById('btn-slice-text') as HTMLSpanElement;
  const btnReopenUsma = document.getElementById('btn-reopen-usma') as HTMLButtonElement;

  const dedicaceOverlay = document.getElementById('dedicace-overlay') as HTMLDivElement;
  const dedicaceProgressFill = document.getElementById('dedicace-progress-fill') as HTMLDivElement;
  const btnSkipDedicace = document.getElementById('btn-skip-dedicace') as HTMLButtonElement;

  const barEls: HTMLDivElement[] = [];
  for (let i = 0; i < 16; i++) {
    const bar = document.createElement('div');
    bar.className = 'breath-bar';
    breathBarsContainer.appendChild(bar);
    barEls.push(bar);
  }

  // --- State ---
  let lightsOn = true;
  let manualBlowHeld = false;
  let manualBlowStrength = 0;
  let sliced = false;
  let hasCelebrated = false;
  let celebrationLightTarget = 0;
  let dedicaceStartTimer: number | null = null;
  let dedicaceEndTimer: number | null = null;
  let dedicaceAnimFrame: number | null = null;
  let hintTimer: number | null = null;

  let camAnimActive = false;
  const camTargetPos = new THREE.Vector3();
  const camTargetLook = new THREE.Vector3();

  controls.addEventListener('start', () => {
    camAnimActive = false;
  });

  const showLightFirstHint = () => {
    lightHintEl.classList.remove('hidden');
    if (hintTimer !== null) window.clearTimeout(hintTimer);
    hintTimer = window.setTimeout(() => {
      lightHintEl.classList.add('hidden');
      hintTimer = null;
    }, 2400);
  };

  const clearCelebrationTimers = () => {
    if (dedicaceStartTimer !== null) {
      window.clearTimeout(dedicaceStartTimer);
      dedicaceStartTimer = null;
    }
    if (dedicaceEndTimer !== null) {
      window.clearTimeout(dedicaceEndTimer);
      dedicaceEndTimer = null;
    }
    if (dedicaceAnimFrame !== null) {
      window.cancelAnimationFrame(dedicaceAnimFrame);
      dedicaceAnimFrame = null;
    }
    dedicaceOverlay.classList.add('hidden');
    dedicaceProgressFill.style.width = '0%';
  };

  const syncLightUI = () => {
    studioRig.setLightsOn(lightsOn);

    // Step 1 (lightsOn): Big obvious "ÉTEINDRE LA LUMIÈRE" hero CTA!
    // Step 2 (!lightsOn): Big thumb-friendly "MAINTENIR POUR SOUFFLER" + "Micro" + compact "Rallumer la lumière" in utility rail!
    btnHeroLight.classList.toggle('hidden', !lightsOn);
    heroBlowGroup.classList.toggle('hidden', lightsOn);
    btnLightToggle.classList.toggle('hidden', lightsOn);
    breathPanelEl.classList.toggle('hidden', lightsOn);

    if (lightsOn) {
      manualBlowHeld = false;
      btnBlow.classList.remove('pressing');
      if (breathAudio.isMicActive()) {
        breathAudio.stopMicrophone();
        btnMic.setAttribute('aria-pressed', 'false');
        btnMicText.textContent = 'Micro';
        micStateLabelEl.textContent = 'Appui / Micro';
      }
    } else {
      lightHintEl.classList.add('hidden');
    }
  };

  const setSlicedState = (next: boolean) => {
    sliced = next;
    tiramisu.setSliced(sliced);
    btnSlice.setAttribute('aria-pressed', String(sliced));
    btnSliceText.textContent = sliced ? 'Refermer la part' : 'Couper une part';
  };

  const relightSequence = () => {
    clearCelebrationTimers();
    hasCelebrated = false;
    celebrationLightTarget = 0;
    celebration.reset();
    candles.relightAll();
    breathAudio.playRelightSpark();
    breathStatusEl.textContent = 'Prêt à souffler';
    btnRelight.classList.add('hidden');
    syncLightUI();
  };

  const usmaModal = initUsmaModal(() => {
    relightSequence();
  });

  const openUsmaNow = () => {
    clearCelebrationTimers();
    usmaModal.open(0);
  };

  btnSkipDedicace.addEventListener('click', openUsmaNow);

  const triggerAllCandlesOut = () => {
    if (hasCelebrated) return;
    hasCelebrated = true;
    celebrationLightTarget = 7.5;
    celebration.trigger();
    breathAudio.playCelebrationCue();
    breathStatusEl.textContent = 'Bougies soufflées';
    btnReopenUsma.classList.remove('hidden');

    dedicaceStartTimer = window.setTimeout(() => {
      dedicaceStartTimer = null;
      dedicaceOverlay.classList.remove('hidden');
      const startTime = performance.now();

      const tickProgress = (now: number) => {
        const pct = Math.min(100, ((now - startTime) / DEDICACE_DURATION_MS) * 100);
        dedicaceProgressFill.style.width = `${pct.toFixed(1)}%`;
        if (pct < 100 && !dedicaceOverlay.classList.contains('hidden')) {
          dedicaceAnimFrame = window.requestAnimationFrame(tickProgress);
        }
      };
      dedicaceAnimFrame = window.requestAnimationFrame(tickProgress);

      dedicaceEndTimer = window.setTimeout(() => {
        openUsmaNow();
      }, DEDICACE_DURATION_MS);
    }, 450);
  };

  // --- Light Switch Handlers ---
  const toggleLights = () => {
    breathAudio.unlockAudio();
    breathAudio.playLightSwitchClick();
    lightsOn = !lightsOn;
    syncLightUI();
  };

  btnHeroLight.addEventListener('click', toggleLights);
  btnLightToggle.addEventListener('click', toggleLights);

  // --- Blow Controls (Touch-safe & Keyboard-safe) ---
  const startManualBlow = () => {
    if (lightsOn) {
      showLightFirstHint();
      return;
    }
    breathAudio.unlockAudio();
    manualBlowHeld = true;
    btnBlow.classList.add('pressing');
  };

  const stopManualBlow = () => {
    manualBlowHeld = false;
    btnBlow.classList.remove('pressing');
  };

  btnBlow.addEventListener('contextmenu', (e) => e.preventDefault());
  btnBlow.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    startManualBlow();
  });
  window.addEventListener('pointerup', stopManualBlow);
  window.addEventListener('pointercancel', stopManualBlow);
  btnBlow.addEventListener('pointerleave', () => {
    if (manualBlowHeld) stopManualBlow();
  });

  window.addEventListener('keydown', (e) => {
    if (e.code === 'Space' && !usmaModal.isOpen() && dedicaceOverlay.classList.contains('hidden')) {
      e.preventDefault();
      if (!e.repeat) startManualBlow();
    }
  });
  window.addEventListener('keyup', (e) => {
    if (e.code === 'Space') {
      stopManualBlow();
    }
  });

  btnMic.addEventListener('click', async () => {
    if (lightsOn) {
      showLightFirstHint();
      return;
    }
    const res = await breathAudio.toggleMicrophone();
    btnMic.setAttribute('aria-pressed', String(res.active));
    if (res.active) {
      btnMicText.textContent = 'Actif';
      micStateLabelEl.textContent = 'Micro en direct';
      breathStatusEl.textContent = 'Souffle dans le micro';
    } else if (res.error) {
      btnMicText.textContent = 'Micro';
      micStateLabelEl.textContent = 'Appui / Micro';
      breathStatusEl.textContent = res.error;
    } else {
      btnMicText.textContent = 'Micro';
      micStateLabelEl.textContent = 'Appui / Micro';
      breathStatusEl.textContent = 'Prêt à souffler';
    }
  });

  btnRelight.addEventListener('click', relightSequence);

  btnSlice.addEventListener('click', () => {
    setSlicedState(!sliced);
  });

  btnReopenUsma.addEventListener('click', () => {
    clearCelebrationTimers();
    usmaModal.open();
  });

  // Direct tap/click on any candle flame (only when lights are OFF)
  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  let pointerDownPos = { x: 0, y: 0 };

  renderer.domElement.addEventListener('pointerdown', (e) => {
    pointerDownPos = { x: e.clientX, y: e.clientY };
  });

  renderer.domElement.addEventListener('pointerup', (e) => {
    const dist = Math.hypot(e.clientX - pointerDownPos.x, e.clientY - pointerDownPos.y);
    if (dist > 8 || usmaModal.isOpen() || !dedicaceOverlay.classList.contains('hidden')) return;

    const rect = renderer.domElement.getBoundingClientRect();
    pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;

    raycaster.setFromCamera(pointer, camera);
    const hits = raycaster.intersectObjects(candles.getInteractiveMeshes(), false);
    if (hits.length > 0) {
      if (lightsOn) {
        showLightFirstHint();
        return;
      }
      breathAudio.unlockAudio();
      const extinguished = candles.extinguishByHit(hits[0].object);
      if (extinguished) {
        breathAudio.playCandlePuff();
      }
    }
  });

  // Responsive Resize & Orientation Change Handling (Phone Rotate!)
  window.addEventListener('resize', () => {
    const w = window.innerWidth;
    const h = window.innerHeight;
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h);
    composer.setSize(w, h);
    bloomPass.setSize(w, h);
    // Re-fit hero camera smoothly on phone rotation / resize
    const fitted = getResponsiveHeroCamera(w / h);
    camTargetPos.copy(fitted.pos);
    camTargetLook.copy(fitted.target);
    camAnimActive = true;
  });

  syncLightUI();

  const clock = new THREE.Clock();
  const blowDir = new THREE.Vector3();

  const animate = () => {
    requestAnimationFrame(animate);
    const dt = Math.min(clock.getDelta(), 0.05);
    const elapsed = clock.getElapsedTime();

    studioRig.update(dt);
    const lightLevel = studioRig.getLightLevel();
    bloomPass.strength = 0.06 + (1 - lightLevel) * 0.2;

    if (camAnimActive) {
      const k = Math.min(1, dt * 4.5);
      camera.position.lerp(camTargetPos, k);
      controls.target.lerp(camTargetLook, k);
      if (
        camera.position.distanceTo(camTargetPos) < 0.015 &&
        controls.target.distanceTo(camTargetLook) < 0.015
      ) {
        camAnimActive = false;
      }
    }
    controls.update();

    if (!lightsOn && manualBlowHeld) {
      manualBlowStrength = Math.min(1.0, manualBlowStrength + dt * 2.1);
    } else {
      manualBlowStrength = Math.max(0.0, manualBlowStrength - dt * 3.4);
    }

    const breath = lightsOn
      ? { level: 0, bands: new Array<number>(16).fill(0) }
      : breathAudio.sampleBreath(manualBlowStrength);

    camera.getWorldDirection(blowDir);
    blowDir.y = 0.08;
    blowDir.normalize();

    tiramisu.update(elapsed, dt);
    balloons.update(elapsed, dt);

    const state = candles.update(elapsed, dt, breath.level, blowDir, (remaining) => {
      breathAudio.playCandlePuff();
      if (remaining === 0) {
        triggerAllCandlesOut();
      }
    });

    if (state.allOut && !hasCelebrated) {
      triggerAllCandlesOut();
    }

    celebration.update(elapsed, dt);
    studioRig.celebrationLight.intensity +=
      (celebrationLightTarget - studioRig.celebrationLight.intensity) * Math.min(1, dt * 2.4);

    btnRelight.classList.toggle('hidden', state.lit === state.total);

    const breathPct = Math.round(breath.level * 100);
    breathPanelEl.classList.toggle('blowing', breathPct >= 22);

    if (!lightsOn && !state.allOut) {
      if (breathPct >= 25) {
        breathStatusEl.textContent = 'Souffle détecté';
      } else if (breathAudio.isMicActive()) {
        breathStatusEl.textContent = 'Souffle dans le micro';
      } else {
        breathStatusEl.textContent = 'Prêt à souffler';
      }
    }

    for (let i = 0; i < 16; i++) {
      const v = breath.bands[i];
      const hPx = Math.max(3, Math.round(v * 20));
      barEls[i].style.height = `${hPx}px`;
      barEls[i].classList.toggle('active', v > 0.24);
    }

    composer.render();
  };

  animate();
}

bootstrap();
