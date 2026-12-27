import * as THREE from 'three';
import { createState, resetState, addLog } from './src/state.js';
import { createScene } from './src/scene.js';
import { createEnvironment, createEnvironmentMaterials, DEBRIS_HOME } from './src/environment.js';
import { createMaterials } from './src/robot/materials.js';
import { createRobot } from './src/robot/robotBuilder.js';
import { createArm } from './src/robot/arm.js';
import { createSensors } from './src/robot/sensors.js';
import { createDrone } from './src/robot/drone.js';
import { updateTimed } from './src/missions.js';
import { bindControls } from './src/ui/controls.js';
import { createTelemetry } from './src/ui/telemetry.js';
import { createMinimap } from './src/ui/minimap.js';

const container = document.getElementById('viewport');
const pipCanvas = document.getElementById('pip-canvas');
const pipEl = document.getElementById('drone-pip');

const state = createState();
const scene3d = createScene(container, pipCanvas);
const mats = createMaterials();
const env = createEnvironment(createEnvironmentMaterials(mats));
const arm = createArm(mats);
const sensors = createSensors(mats);
const droneApi = createDrone(mats);
const robot = createRobot(mats, { arm, sensors, droneDock: droneApi.dock, debris: env.debris });

scene3d.scene.add(env.group);
scene3d.scene.add(robot.robotRoot);
scene3d.scene.add(droneApi.drone);
scene3d.scene.add(sensors.marker);
env.debris.position.copy(DEBRIS_HOME);

// ---- Theme (Dark startet standardmäßig; ?theme=, Umschalter, Systemwechsel) ----
let themeLocked = false;
function currentTheme() {
  return document.documentElement.dataset.theme === 'light' ? 'light' : 'dark';
}
function applyTheme(theme) {
  document.documentElement.dataset.theme = theme;
  const light = theme === 'light';
  scene3d.applyTheme(light);
  env.setTheme(light);
  document.getElementById('btn-theme-toggle').textContent = light ? 'Theme: Light' : 'Theme: Dark';
}
{
  const param = new URLSearchParams(location.search).get('theme');
  if (param === 'light' || param === 'dark') {
    themeLocked = true;
    applyTheme(param);
  } else {
    applyTheme('dark');
  }
  document.getElementById('btn-theme-toggle').addEventListener('click', () => {
    themeLocked = true;
    applyTheme(currentTheme() === 'light' ? 'dark' : 'light');
  });
  const mq = window.matchMedia('(prefers-color-scheme: light)');
  if (mq && typeof mq.addEventListener === 'function') {
    mq.addEventListener('change', (e) => { if (!themeLocked) applyTheme(e.matches ? 'light' : 'dark'); });
  }
}

let controls = null;
// Fallzustand des Trümmerstücks (Schwerkraft nach Loslassen/Not-Aus).
let debrisFalling = false;
let debrisFallV = 0;
let wasGrabbed = false;
function onReset() {
  resetState(state);
  state._gaitActive = false;
  debrisFalling = false;
  debrisFallV = 0;
  wasGrabbed = false;
  env.debris.position.copy(DEBRIS_HOME);
  env.debris.rotation.set(0, 0, 0);
  env.setZoneHighlight(null);
  mats.setWireframe(false);
  addLog(state, 'ARES EMBER initialized – Simulation zurückgesetzt');
}

controls = bindControls(state, { materials: mats, env, drone: droneApi, debris: env.debris, body: robot.bodyGroup, onReset });
const minimap = createMinimap(document.getElementById('minimap'));
const _dockV = new THREE.Vector3();
const telemetry = createTelemetry(state, {
  debris: env.debris,
  minimap: { draw: (s) => minimap.draw(s, { debris: env.debris, dronePos: droneApi.drone.position }) },
  onTick: () => {
    if (!controls) return;
    controls.syncButtons();
    if (!state.legs[state.selectedLeg].manual) controls.syncLegSliders();
    // Autonomous dreht den Kopf laufend selbsttätig lenken – Regler mitführen.
    if (state.autonomous && state.powered) controls.syncHeadSliders();
  },
});

addLog(state, 'ARES EMBER initialized');
addLog(state, 'Systeme bereit – Demo-Momente oben oder links auslösen');

// Mobile Tab-Leiste: scrollt zum jeweiligen Bereich (Panels bleiben sichtbar)
for (const btn of document.querySelectorAll('.mobile-tabs .btn')) {
  btn.addEventListener('click', () => {
    const target = document.getElementById(btn.dataset.scrollTarget);
    if (target) target.scrollIntoView({ block: 'start' });
  });
}

let last = performance.now();
let syncCounter = 0;
let firstFrame = true;
// Kamera-Folgen: Orbit-Ziel bleibt beim Roboter, statt dass er aus dem Bild läuft.
let prevCamX = null;
let prevCamZ = null;

function frame(now) {
  requestAnimationFrame(frame);
  // Klemmung 0.25s: Zeitabläufe bleiben auch bei niedrigen FPS echtzeitnah.
  const dt = Math.min(0.25, Math.max(0.0001, (now - last) / 1000));
  last = now;
  state.elapsed += dt;

  updateTimed(state, dt, {
    env,
    syncUi: () => { syncCounter++; if (controls && syncCounter % 6 === 0) controls.syncArmSliders(); },
  });

  const info = robot.update(state, dt);
  state._gaitActive = !!info.gaitActive;

  if (prevCamX !== null) {
    const dx = state.robot.x - prevCamX;
    const dz = state.robot.z - prevCamZ;
    if (dx !== 0 || dz !== 0) {
      scene3d.camera.position.x += dx;
      scene3d.camera.position.z += dz;
      scene3d.controls.target.x += dx;
      scene3d.controls.target.z += dz;
    }
  }
  prevCamX = state.robot.x;
  prevCamZ = state.robot.z;

  arm.update(state, dt);
  if (state.arm.grabbed) {
    const cw = arm.clawWorld();
    env.debris.position.set(cw.x, Math.max(DEBRIS_HOME.y, cw.y - 0.05), cw.z);
    env.debris.rotation.y = state.robot.heading * Math.PI / 180 + robot.bodyGroup.rotation.y;
    debrisFalling = false;
    debrisFallV = 0;
    wasGrabbed = true;
  } else {
    if (wasGrabbed && env.debris.position.y > DEBRIS_HOME.y + 0.001) {
      debrisFalling = true;
      debrisFallV = 0;
    }
    wasGrabbed = false;
    if (debrisFalling) {
      // Fall in kleinen Teilschritten rechnen, damit er auch bei niedriger
      // Bildrate nicht in einem Sprung auf dem Boden landet.
      let rest = dt;
      while (rest > 0 && debrisFalling) {
        const h = Math.min(0.02, rest);
        rest -= h;
        debrisFallV -= 9.81 * h;
        env.debris.position.y += debrisFallV * h;
        if (env.debris.position.y <= DEBRIS_HOME.y) {
          env.debris.position.y = DEBRIS_HOME.y;
          debrisFalling = false;
          debrisFallV = 0;
        }
      }
    }
  }
  sensors.update(state, state.elapsed, env);

  droneApi.dock.updateWorldMatrix(true, false);
  droneApi.dock.getWorldPosition(_dockV);
  droneApi.update(state, dt, _dockV);

  env.update(state.elapsed);
  telemetry.update(dt);

  // Drohnen-PiP einblenden und aus der Bordkamera rendern
  const feed = state.drone.cameraFeed && state.powered;
  pipEl.hidden = !feed;
  scene3d.renderMain();
  if (feed) {
    scene3d.droneCamera.position.copy(droneApi.drone.position);
    scene3d.droneCamera.position.y -= 0.14; // keine eigenen Kufen/Streifen im PiP-Rand
    scene3d.droneCamera.lookAt(state.robot.x, 0.45, state.robot.z);
    scene3d.renderPip();
  }

  if (firstFrame) {
    firstFrame = false;
    window.__ARES_EMBER__ = {
      version: '1.0.0',
      state,
      scene: scene3d.scene,
      camera: scene3d.camera,
      renderer: scene3d.renderer,
      controls: scene3d.controls,
      robotRoot: robot.robotRoot,
      body: robot.bodyGroup,
      legs: robot.legs,
      arm,
      sensors,
      drone: droneApi,
      droneGroup: droneApi.drone,
      debris: env.debris,
      debrisHome: DEBRIS_HOME.clone(),
      environment: env,
      targetGroup: env.targetGroup,
      footTargets: robot.footTargets,
      ready: true,
    };
    document.body.dataset.ready = 'true';
  }
}
requestAnimationFrame(frame);
