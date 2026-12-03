import * as THREE from 'three';
import { LightingPresetId } from '../types/card';

/**
 * Generates bespoke high-contrast HDR-like studio reflection environments via PMREMGenerator.
 * Wide softbox panels + dark negative-fill walls give metallic cards authentic sweeping
 * specular light gradients (ROSSMASON / Quantum / NO.7 studio product look).
 */
export function buildStudioEnvironment(
  renderer: THREE.WebGLRenderer,
  preset: LightingPresetId
): THREE.Texture {
  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();

  const envScene = new THREE.Scene();

  const addPanel = (
    color: number | string,
    intensity: number,
    width: number,
    height: number,
    position: [number, number, number],
    lookAt: [number, number, number] = [0, 0, 0]
  ) => {
    const col = new THREE.Color(color).multiplyScalar(intensity);
    const mat = new THREE.MeshBasicMaterial({
      color: col,
      side: THREE.DoubleSide,
    });
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(width, height), mat);
    mesh.position.set(...position);
    mesh.lookAt(...lookAt);
    envScene.add(mesh);
  };

  if (preset === 'obsidian') {
    // High-contrast darkroom with sweeping diagonal softbox & luminous gradient fill (ROSSMASON / Quantum!)
    envScene.background = new THREE.Color(0x050508);

    // Hero diagonal sweeping key softbox (produces the signature silky silver-to-black sheen!)
    addPanel(0xffffff, 5.6, 13, 3.6, [6.5, 7.5, 9]);
    // Lower-left satin sweeping sheen panel (catches dark satin metal like ROSSMASON inspo #8!)
    addPanel(0xdbe2ee, 3.2, 10, 5.0, [-7.5, -4.5, 8.5]);
    // Crisp razor rim light behind card for beveled edge separation
    addPanel(0xffffff, 4.6, 14, 1.8, [-4, 7, -10]);
    // Subtle overhead strip
    addPanel(0xe2e8f0, 2.4, 12, 2.6, [0, 12, 2.5]);
    // Soft floor bounce
    addPanel(0x3a3f4a, 1.1, 16, 16, [0, -11, 2]);
  } else if (preset === 'gallery') {
    // Architectural neutral grey softbox cyclorama (M22 / Beyond / Esco vibe)
    envScene.background = new THREE.Color(0x303338);

    // Broad overhead studio scrim
    addPanel(0xffffff, 3.6, 16, 12, [0, 11, 4]);
    // Left warm-neutral wrap panel
    addPanel(0xf5f5f4, 2.4, 10, 10, [-11, 3, 6]);
    // Right subtle negative-fill contrast strip + highlight bar
    addPanel(0xe2e8f0, 2.8, 4, 11, [11, 5, 5]);
    // Rear rim strip
    addPanel(0xffffff, 3.0, 12, 3, [2, 6, -11]);
    // Neutral floor bounce
    addPanel(0x646870, 1.1, 18, 18, [0, -10, 0]);
  } else if (preset === 'editorial') {
    // Warm champagne tungsten key + cool architectural slate fill
    envScene.background = new THREE.Color(0x090807);

    addPanel(0xffdfb0, 4.8, 10, 4.5, [9, 7, 8]);
    addPanel(0xfff1d6, 2.6, 8, 2.5, [2, 11, 5]);
    addPanel(0x7ca7e8, 2.4, 8, 5, [-11, 2, 4]);
    addPanel(0xffd29d, 3.8, 12, 1.8, [-2, 6, -10]);
    addPanel(0x3a3026, 0.9, 16, 16, [0, -10, 0]);
  } else if (preset === 'cobalt') {
    // Hyper-modern cyber-chrome studio with electric blue & cyan rim panels
    envScene.background = new THREE.Color(0x040712);

    addPanel(0xe0f2fe, 4.5, 10, 3.2, [8, 8, 9]);
    addPanel(0x2563eb, 5.5, 11, 4.2, [-10, 4, 5]);
    addPanel(0x38bdf8, 4.2, 14, 2.0, [0, 9, -9]);
    addPanel(0x818cf8, 2.4, 7, 6, [10, -4, -6]);
    addPanel(0x0f172a, 1.0, 18, 18, [0, -10, 0]);
  } else {
    // Daylight Frost: bright diffused studio tent ideal for frosted acrylic translucency
    envScene.background = new THREE.Color(0x747b86);

    addPanel(0xffffff, 4.0, 20, 16, [0, 12, 5]);
    addPanel(0xf8fafc, 3.2, 14, 12, [-12, 4, 7]);
    addPanel(0xeef2f7, 3.0, 14, 12, [12, 4, 7]);
    addPanel(0xffffff, 3.4, 16, 10, [0, 4, -12]);
    addPanel(0xdbe2ec, 2.2, 20, 20, [0, -10, 0]);
  }

  const rt = pmrem.fromScene(envScene, 0.035);
  const envTex = rt.texture;

  // Clean up temporary environment geometries/materials & generator
  envScene.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      obj.geometry.dispose();
      if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose());
      else obj.material.dispose();
    }
  });
  pmrem.dispose();

  return envTex;
}
