import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { createLeg } from './leg.js';
import { LEG_IDS, TRIPOD_A } from '../state.js';

const DEG = Math.PI / 180;
const HIP_Y = -0.05;
const LEG_DEFS = {
  FL: { hip: [-0.44, HIP_Y, -0.52], foot: [-0.86, 0, -0.74] },
  ML: { hip: [-0.47, HIP_Y, 0.0], foot: [-0.95, 0, 0.0] },
  RL: { hip: [-0.44, HIP_Y, 0.52], foot: [-0.86, 0, 0.74] },
  FR: { hip: [0.44, HIP_Y, -0.52], foot: [0.86, 0, -0.74] },
  MR: { hip: [0.47, HIP_Y, 0.0], foot: [0.95, 0, 0.0] },
  RR: { hip: [0.44, HIP_Y, 0.52], foot: [0.86, 0, 0.74] },
};

const _v1 = new THREE.Vector3();
const _v2 = new THREE.Vector3();
const _target = new THREE.Vector3();
const _radial = new THREE.Vector3();
const _tangential = new THREE.Vector3();
const UP = new THREE.Vector3(0, 1, 0);

export function createRobot(mats, attachments = {}) {
  const robotRoot = new THREE.Group();
  robotRoot.name = 'robotRoot';

  const bodyGroup = new THREE.Group();
  bodyGroup.name = 'body';
  bodyGroup.rotation.order = 'YXZ';
  robotRoot.add(bodyGroup);

  // Gepanzertes Zentralchassis mit Label, Streifen, Beleuchtung, Heckbatterie
  const chassis = new THREE.Mesh(new RoundedBoxGeometry(1.05, 0.34, 1.5, 4, 0.06), mats.armor);
  chassis.name = 'chassis';
  chassis.castShadow = true;
  bodyGroup.add(chassis);
  const topPlate = new THREE.Mesh(new RoundedBoxGeometry(0.86, 0.1, 1.1, 3, 0.04), mats.armorDark);
  topPlate.position.set(0, 0.2, 0.05);
  topPlate.castShadow = true;
  bodyGroup.add(topPlate);
  const labelPlane = new THREE.Mesh(new THREE.PlaneGeometry(0.92, 0.29), mats.label);
  labelPlane.position.set(0, 0.02, -0.757);
  labelPlane.rotation.y = Math.PI;
  bodyGroup.add(labelPlane);
  for (const sx of [-1, 1]) {
    const sideLabel = new THREE.Mesh(new THREE.PlaneGeometry(0.95, 0.26), mats.label);
    sideLabel.position.set(sx * 0.532, 0.05, 0);
    sideLabel.rotation.y = sx > 0 ? Math.PI / 2 : -Math.PI / 2;
    bodyGroup.add(sideLabel);
    const skirt = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.16, 1.3), mats.hazard);
    skirt.position.set(sx * 0.545, -0.06, 0);
    bodyGroup.add(skirt);
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.07, 1.2), mats.yellow);
    stripe.position.set(sx * 0.535, 0.12, 0);
    bodyGroup.add(stripe);
  }
  const battery = new THREE.Mesh(new RoundedBoxGeometry(0.62, 0.22, 0.34, 3, 0.04), mats.armorDark);
  battery.name = 'battery';
  battery.position.set(0, 0.16, 0.62);
  battery.castShadow = true;
  bodyGroup.add(battery);
  const battStripe = new THREE.Mesh(new THREE.BoxGeometry(0.64, 0.06, 0.1), mats.yellow);
  battStripe.position.set(0, 0.2, 0.79);
  bodyGroup.add(battStripe);

  // Status-LEDs vorn (grün) und Warn-LEDs oben (amber/rot, blinken im Fehlerfall)
  const leds = [];
  for (let i = 0; i < 3; i++) {
    const led = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.045, 0.03), mats.ledGreen);
    led.position.set(-0.18 + i * 0.18, 0.1, -0.76);
    bodyGroup.add(led); leds.push(led);
  }
  const warnLeds = [];
  for (const sx of [-1, 1]) {
    const wl = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.06, 0.09), mats.ledRed);
    wl.position.set(sx * 0.38, 0.28, -0.42);
    bodyGroup.add(wl); warnLeds.push(wl);
    const wa = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.05, 0.07), mats.ledAmber);
    wa.position.set(sx * 0.38, 0.28, 0.3);
    bodyGroup.add(wa); warnLeds.push(wa);
  }

  // Beine
  const legs = {};
  for (const id of LEG_IDS) {
    const def = LEG_DEFS[id];
    const leg = createLeg(id, new THREE.Vector3(...def.hip), new THREE.Vector3(...def.foot), mats);
    leg._group = TRIPOD_A.includes(id) ? 'A' : 'B';
    bodyGroup.add(leg.legRoot);
    legs[id] = leg;
    // Hüftmontage am Chassis
    const mount = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.16, 0.24), mats.darkSteel);
    mount.position.set(def.hip[0] * 0.92, HIP_Y + 0.03, def.hip[2]);
    mount.castShadow = true;
    bodyGroup.add(mount);
  }

  // Anbauteile (Arm, Sensorkopf/Mast, Drohnendock) aus Etappe 3 einhängen
  if (attachments.arm) bodyGroup.add(attachments.arm.root);
  if (attachments.sensors) {
    bodyGroup.add(attachments.sensors.root);
    bodyGroup.add(attachments.sensors.mast);
  }
  if (attachments.droneDock) bodyGroup.add(attachments.droneDock);

  // Debug-Anzeige: Körperachsen + Fußziel-Marker
  const debugAxes = new THREE.AxesHelper(0.95);
  debugAxes.name = 'debugAxes';
  debugAxes.visible = false;
  bodyGroup.add(debugAxes);
  const debugMarkers = new THREE.Group();
  debugMarkers.name = 'debugMarkers';
  debugMarkers.visible = false;
  const markerGeo = new THREE.SphereGeometry(0.045, 10, 8);
  const markerMat = new THREE.MeshBasicMaterial({ color: 0xff2a2a });
  const markerByLeg = {};
  for (const id of LEG_IDS) {
    const m = new THREE.Mesh(markerGeo, markerMat);
    m.name = `debugFoot_${id}`;
    debugMarkers.add(m);
    markerByLeg[id] = m;
  }
  robotRoot.add(debugMarkers);

  const footTargets = {};
  for (const id of LEG_IDS) footTargets[id] = new THREE.Vector3();

  function update(state, dt) {
    const b = state.body;
    const r = state.robot;
    const powered = state.powered;
    const locomotion = !powered ? 'idle' : (state.autonomous && r.locomotion === 'idle' ? 'walk' : r.locomotion);
    const gaitActive = locomotion !== 'idle';

    // Gangphase & Bewegung
    const freq = (0.35 + r.walkSpeed * 1.5) * (locomotion === 'crawl' ? 0.55 : 1);
    if (gaitActive && powered) {
      r.gaitPhase = (r.gaitPhase + dt * freq) % 1;
    }
    const totalYawRad = (b.yaw + r.heading) * DEG;
    // Vorwärtsrichtung des Roboters in der Welt (lokal -Z)
    _v1.set(0, 0, -1).applyAxisAngle(UP, totalYawRad);
    if (powered && (locomotion === 'walk' || locomotion === 'crawl')) {
      const dist = Math.hypot(r.x, r.z);
      const stepScale = dt * (locomotion === 'crawl' ? 0.35 : 0.75) * (0.3 + r.walkSpeed);
      const nextDist = Math.hypot(r.x + _v1.x * stepScale, r.z + _v1.z * stepScale);
      if (nextDist < 5.2 || nextDist < dist) { // am Rand wieder Richtung Zentrum erlaubt
        r.x += _v1.x * stepScale;
        r.z += _v1.z * stepScale;
      }
    } else if (powered && locomotion === 'rotate') {
      r.heading = (r.heading + dt * 24 + 360) % 360;
    }

    robotRoot.position.set(r.x, 0, r.z);
    robotRoot.rotation.y = r.heading * DEG;

    // Körperlage (Fehler-Unruhe und Kletter-Schwingen zusätzlich aufschlagen)
    let pitch = b.pitch;
    let roll = b.roll;
    if (state.failure && powered) {
      pitch += Math.sin(state.elapsed * 6.3) * 1.6;
      roll += Math.cos(state.elapsed * 5.1) * 2.0;
    }
    if (r.climbT >= 0 && powered) {
      pitch += Math.sin(r.climbT * 3.2) * 4;
      roll += Math.cos(r.climbT * 2.4) * 3;
    }
    bodyGroup.position.set(0, b.height, 0);
    bodyGroup.rotation.set(pitch * DEG, b.yaw * DEG, roll * DEG);
    robotRoot.updateMatrixWorld(true);

    const stepLen = locomotion === 'rotate' ? 0.18 : 0.36;
    let stepHeightM = r.stepHeight * 0.4;
    if (locomotion === 'climb') stepHeightM = 0.42;
    if (locomotion === 'crawl') stepHeightM = Math.min(stepHeightM, 0.1);

    for (const id of LEG_IDS) {
      const leg = legs[id];
      const ls = state.legs[id];
      const phase = (r.gaitPhase + (leg._group === 'B' ? 0.5 : 0)) % 1;
      let along = 0;
      let lift = 0;
      if (gaitActive && powered && !ls.manual) {
        if (phase < 0.5) {
          along = THREE.MathUtils.lerp(stepLen / 2, -stepLen / 2, phase / 0.5);
          lift = 0;
        } else {
          const p = (phase - 0.5) / 0.5;
          along = THREE.MathUtils.lerp(-stepLen / 2, stepLen / 2, p);
          lift = Math.sin(p * Math.PI) * stepHeightM;
          if (locomotion === 'climb' && (id === 'FL' || id === 'FR')) lift += 0.12 * Math.sin(p * Math.PI);
        }
      }
      if (ls.lifted && !ls.manual) lift += 0.38;

      // Fußziel in der Welt: neutrale Position gedreht mit (Body-Yaw + Heading)
      _target.copy(leg.neutralFoot);
      _target.applyAxisAngle(UP, totalYawRad);
      _target.x += r.x; _target.z += r.z;
      if (locomotion === 'rotate' && powered) {
        _v2.set(_target.x - r.x, 0, _target.z - r.z);
        _radial.copy(_v2).normalize();
        _tangential.set(_radial.z, 0, -_radial.x);
        _target.addScaledVector(_tangential, along);
      } else {
        _target.addScaledVector(_v1, along);
      }
      _target.y = lift > 0 ? lift : 0;
      footTargets[id].copy(_target);
      leg.update(bodyGroup, _target, ls);

      if (state.failure && id === 'ML') ls.status = 'error';
      else if (!powered) ls.status = 'idle';
      else if (ls.manual) ls.status = ls.lifted || ls.footLift > 0.05 ? 'lifting' : 'grounded';
      else if (ls.footLift > 0.045) ls.status = 'lifting';
      else if (gaitActive) ls.status = 'moving';
      else ls.status = 'grounded';

      if (debugMarkers.visible) {
        markerByLeg[id].position.copy(_target).sub(robotRoot.position).applyAxisAngle(UP, -r.heading * DEG);
      }
    }

    debugAxes.visible = state.showDebug;
    debugMarkers.visible = state.showDebug;

    // Warnleuchten blinken im Fehlerfall, LEDs aus bei abgeschaltetem System
    const t = state.elapsed;
    mats.ledRed.emissiveIntensity = !powered ? 0.05 : state.failure ? (Math.sin(t * 9) > 0 ? 2.6 : 0.15) : 0.15;
    mats.ledAmber.emissiveIntensity = !powered ? 0.05 : state.failure ? (Math.sin(t * 9) > 0 ? 0.2 : 2.2) : 0.4;
    mats.ledGreen.emissiveIntensity = powered ? 1.6 : 0.05;
    return { locomotion, gaitActive };
  }

  return { robotRoot, bodyGroup, legs, debugAxes, debugMarkers, footTargets, update };
}
