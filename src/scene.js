import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

// Renderer (WebGL 2, Schatten), Hauptkamera + OrbitControls, Licht/Nebel je Theme,
// ResizeObserver und Sekundär-Renderer für den Drohnen-Kamerafeed (PiP).
export function createScene(container, pipCanvas) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.domElement.id = 'gl-main';
  renderer.domElement.setAttribute('aria-label', '3D-Ansicht von ARES EMBER');
  container.appendChild(renderer.domElement);

  const pipRenderer = new THREE.WebGLRenderer({ canvas: pipCanvas, antialias: true, preserveDrawingBuffer: true });
  pipRenderer.setPixelRatio(1);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x0b0e13);
  scene.fog = new THREE.FogExp2(0x0b0e13, 0.04);

  const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 100);
  camera.position.set(3.7, 2.5, 4.1);

  const controls = new OrbitControls(camera, renderer.domElement);
  controls.target.set(0, 0.65, 0);
  controls.enableDamping = true;
  controls.dampingFactor = 0.08;
  controls.minDistance = 1.1;
  controls.maxDistance = 16;
  controls.maxPolarAngle = Math.PI * 0.495;

  const droneCamera = new THREE.PerspectiveCamera(62, 1.5, 0.05, 80);

  const hemi = new THREE.HemisphereLight(0xbdd2e8, 0x1c1f24, 0.85);
  scene.add(hemi);
  const key = new THREE.DirectionalLight(0xffffff, 2.2);
  key.position.set(5, 8, 3);
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  key.shadow.camera.left = -8; key.shadow.camera.right = 8;
  key.shadow.camera.top = 8; key.shadow.camera.bottom = -8;
  key.shadow.camera.far = 30;
  key.shadow.bias = -0.0004;
  scene.add(key);
  const fill = new THREE.DirectionalLight(0x9fc2ff, 0.55);
  fill.position.set(-6, 3, -4);
  scene.add(fill);
  const rim = new THREE.PointLight(0xf7b500, 12, 14, 1.8);
  rim.position.set(-3.5, 2.2, 4.5);
  scene.add(rim);

  function applyTheme(light) {
    const bg = light ? 0xdfe5ea : 0x0b0e13;
    scene.background.set(bg);
    scene.fog.color.set(bg);
    scene.fog.density = light ? 0.022 : 0.04;
    hemi.intensity = light ? 1.15 : 1.05;
    key.intensity = light ? 1.7 : 2.2;
    fill.intensity = light ? 0.4 : 0.55;
    rim.intensity = light ? 4 : 12;
  }
  applyTheme(false);

  function resize() {
    const w = container.clientWidth || 2;
    const h = container.clientHeight || 2;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    pipRenderer.setSize(pipCanvas.clientWidth || 220, pipCanvas.clientHeight || 140, false);
    droneCamera.aspect = (pipCanvas.clientWidth || 220) / (pipCanvas.clientHeight || 140);
    droneCamera.updateProjectionMatrix();
  }
  const observer = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(resize) : null;
  if (observer) observer.observe(container);
  resize();

  return {
    renderer, pipRenderer, scene, camera, controls, droneCamera,
    applyTheme, resize,
    renderMain() {
      controls.update();
      renderer.render(scene, camera);
    },
    renderPip() {
      pipRenderer.render(scene, droneCamera);
    },
  };
}
