import * as THREE from 'three';

export interface StudioRig {
  celebrationLight: THREE.PointLight;
  setLightsOn: (on: boolean) => void;
  getLightLevel: () => number;
  update: (dt: number) => void;
  dispose: () => void;
}

const DAY_BG = new THREE.Color('#d8dce3');
const NIGHT_BG = new THREE.Color('#0b0c0f');

const DAY_SKY = new THREE.Color('#f7f9fc');
const NIGHT_SKY = new THREE.Color('#425068');

const DAY_GROUND = new THREE.Color('#baa892');
const NIGHT_GROUND = new THREE.Color('#0e0906');

/**
 * Builds a bright, natural sunlit celebration studio that smoothly dims down
 * into intimate evening candlelight when Ramy clicks "Éteindre la lumière".
 */
export function buildStudioEnvironment(renderer: THREE.WebGLRenderer, scene: THREE.Scene): StudioRig {
  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();

  const envScene = new THREE.Scene();
  envScene.background = new THREE.Color('#cfd5dc');

  // Bright soft studio ceiling dome
  const topBox = new THREE.Mesh(
    new THREE.PlaneGeometry(24, 24),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(2.2, 2.15, 2.08), side: THREE.DoubleSide }),
  );
  topBox.position.set(0, 10, 0);
  topBox.rotation.x = Math.PI / 2;
  envScene.add(topBox);

  // Warm sunlit window panel on right-front
  const windowPanel = new THREE.Mesh(
    new THREE.PlaneGeometry(10, 12),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(2.8, 2.55, 2.2), side: THREE.DoubleSide }),
  );
  windowPanel.position.set(11, 5.5, 6);
  windowPanel.lookAt(0, 1.2, 0);
  envScene.add(windowPanel);

  // Soft cool daylight bounce panel on left
  const coolBounce = new THREE.Mesh(
    new THREE.PlaneGeometry(10, 10),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(1.5, 1.65, 1.85), side: THREE.DoubleSide }),
  );
  coolBounce.position.set(-11, 5, -4);
  coolBounce.lookAt(0, 1.2, 0);
  envScene.add(coolBounce);

  // Warm light table bounce floor
  const bounceFloor = new THREE.Mesh(
    new THREE.PlaneGeometry(24, 24),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(0.85, 0.78, 0.68), side: THREE.DoubleSide }),
  );
  bounceFloor.position.set(0, -4, 0);
  bounceFloor.rotation.x = -Math.PI / 2;
  envScene.add(bounceFloor);

  const envRT = pmrem.fromScene(envScene, 0.04);
  scene.environment = envRT.texture;
  scene.environmentIntensity = 1.05;

  topBox.geometry.dispose();
  (topBox.material as THREE.Material).dispose();
  windowPanel.geometry.dispose();
  (windowPanel.material as THREE.Material).dispose();
  coolBounce.geometry.dispose();
  (coolBounce.material as THREE.Material).dispose();
  bounceFloor.geometry.dispose();
  (bounceFloor.material as THREE.Material).dispose();
  pmrem.dispose();

  // Ambient Hemisphere Light (bright sunlit room -> intimate dark evening)
  const hemiLight = new THREE.HemisphereLight(DAY_SKY.clone(), DAY_GROUND.clone(), 1.32);
  scene.add(hemiLight);

  // Primary Sunlit Daylight Key DirectionalLight with wide shadow frustum covering the cake + all 18 gift boxes!
  const sunKeyLight = new THREE.DirectionalLight('#fff8ee', 2.05);
  sunKeyLight.position.set(6.5, 11.5, 7.2);
  sunKeyLight.castShadow = true;
  sunKeyLight.shadow.mapSize.set(2048, 2048);
  sunKeyLight.shadow.camera.near = 2.0;
  sunKeyLight.shadow.camera.far = 28.0;
  sunKeyLight.shadow.camera.left = -8.5;
  sunKeyLight.shadow.camera.right = 8.5;
  sunKeyLight.shadow.camera.top = 8.5;
  sunKeyLight.shadow.camera.bottom = -8.5;
  sunKeyLight.shadow.bias = -0.0005;
  sunKeyLight.shadow.normalBias = 0.025;
  scene.add(sunKeyLight);

  // Gentle opposite fill light to lift gift box flanks in bright mode
  const fillLight = new THREE.DirectionalLight('#e4ecf8', 0.95);
  fillLight.position.set(-7.5, 6.2, 4.5);
  scene.add(fillLight);

  // Subtle back-rim light that stays gently on in dark mode to sculpt rising smoke & silhouette
  const rimLight = new THREE.DirectionalLight('#b4cae6', 0.65);
  rimLight.position.set(-5.0, 5.5, -6.5);
  scene.add(rimLight);

  // Dormant crimson USMA Rouge & Noir celebration light (fades in when candles are blown out!)
  const celebrationLight = new THREE.PointLight('#e4002b', 0, 18, 1.4);
  celebrationLight.position.set(-2.8, 4.4, -2.5);
  scene.add(celebrationLight);

  // Initialize bright background & light fog
  const bgColor = DAY_BG.clone();
  scene.background = bgColor;
  const fog = new THREE.FogExp2(DAY_BG.getHex(), 0.018);
  scene.fog = fog;

  let targetLevel = 1.0; // Starts BRIGHT!
  let currentLevel = 1.0;

  const setLightsOn = (on: boolean) => {
    targetLevel = on ? 1.0 : 0.0;
  };

  const update = (dt: number) => {
    const speed = 3.2;
    currentLevel += (targetLevel - currentLevel) * Math.min(1, dt * speed);
    const t = currentLevel;

    // Smooth cubic curve so the room dims dramatically like a real dimmer switch
    const smooth = t * t * (3 - 2 * t);

    bgColor.copy(NIGHT_BG).lerp(DAY_BG, smooth);
    fog.color.copy(bgColor);
    fog.density = 0.036 - smooth * 0.022;

    hemiLight.color.copy(NIGHT_SKY).lerp(DAY_SKY, smooth);
    hemiLight.groundColor.copy(NIGHT_GROUND).lerp(DAY_GROUND, smooth);
    hemiLight.intensity = 0.05 + smooth * 0.74;

    sunKeyLight.intensity = 0.02 + smooth * 1.48;
    fillLight.intensity = 0.015 + smooth * 0.44;
    rimLight.intensity = 0.14 + smooth * 0.28;

    scene.environmentIntensity = 0.1 + smooth * 0.62;
  };

  return {
    celebrationLight,
    setLightsOn,
    getLightLevel: () => currentLevel,
    update,
    dispose: () => {
      envRT.dispose();
    },
  };
}
