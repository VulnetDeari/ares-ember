import * as THREE from 'three';
import { TARGET_POS } from '../environment.js';

const DEG = Math.PI / 180;
const _headPos = new THREE.Vector3();
const _headQuat = new THREE.Quaternion();

// Sensorkopf (Yaw/Pitch mit Linse, Lidar-Puck, Thermal-Optik, Suchscheinwerfer),
// teleskopischer Kameramast, Lidar-/Thermal-/Suchlicht-Visualisierungen
// und die 3D-Zielmarkierung am Wärmeziel.
export function createSensors(mats) {
  const root = new THREE.Group();
  root.name = 'sensorMount';
  root.position.set(0, 0.24, -0.42);
  root.add(new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.11, 0.12, 16), mats.darkSteel));

  const head = new THREE.Group();
  head.name = 'sensorHead';
  head.position.y = 0.1;
  head.rotation.order = 'YXZ';
  root.add(head);

  const headBox = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.2, 0.3), mats.armor);
  headBox.castShadow = true;
  head.add(headBox);
  const face = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.15, 0.04), mats.armorDark);
  face.position.set(0, 0, -0.16);
  head.add(face);

  const lensGeo = new THREE.CylinderGeometry(0.055, 0.065, 0.08, 20);
  lensGeo.rotateX(Math.PI / 2);
  const lens = new THREE.Mesh(lensGeo, mats.lens);
  lens.name = 'cameraLens';
  lens.position.set(-0.07, 0.02, -0.2);
  head.add(lens);
  const lidarPuck = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.07, 20), mats.darkSteel);
  lidarPuck.name = 'lidarPuck';
  lidarPuck.position.set(0.08, 0.02, -0.2);
  head.add(lidarPuck);
  const thermalWin = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.06, 0.03), new THREE.MeshStandardMaterial({ color: 0x331105, emissive: 0xff5a1e, emissiveIntensity: 0.25, roughness: 0.35 }));
  thermalWin.name = 'thermalWindow';
  thermalWin.position.set(0.08, -0.06, -0.19);
  head.add(thermalWin);
  const lamp = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.055, 0.06, 16), mats.yellow);
  lamp.name = 'searchLamp';
  lamp.rotation.x = Math.PI / 2;
  lamp.position.set(-0.07, -0.06, -0.19);
  head.add(lamp);

  // Lidar-Puck oben auf dem Kopf (rotiert bei aktivem Scan)
  const lidarSpin = new THREE.Group();
  lidarSpin.name = 'lidarSpin';
  lidarSpin.position.y = 0.14;
  const puckTop = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, 0.05, 20), mats.yellow);
  lidarSpin.add(puckTop);
  head.add(lidarSpin);

  // Lidar-Kegel + Sweep-Ring + Sweep-Linie (um den Kopf)
  const lidarGroup = new THREE.Group();
  lidarGroup.name = 'lidarViz';
  const coneMat = new THREE.MeshBasicMaterial({ color: 0x22d3ee, transparent: true, opacity: 0.13, side: THREE.DoubleSide, depthWrite: false });
  const cone = new THREE.Mesh(new THREE.ConeGeometry(1.35, 0.85, 36, 1, true), coneMat);
  cone.position.y = -0.33;
  lidarGroup.add(cone);
  const sweepGroup = new THREE.Group();
  sweepGroup.name = 'lidarSweep';
  const ring = new THREE.Mesh(new THREE.TorusGeometry(1.25, 0.018, 8, 48), new THREE.MeshBasicMaterial({ color: 0x22d3ee, transparent: true, opacity: 0.75 }));
  ring.rotation.x = Math.PI / 2;
  sweepGroup.add(ring);
  const sweepBarGeo = new THREE.BoxGeometry(1.25, 0.015, 0.05);
  sweepBarGeo.translate(0.625, 0, 0);
  const sweepBar = new THREE.Mesh(sweepBarGeo, new THREE.MeshBasicMaterial({ color: 0x7deefc, transparent: true, opacity: 0.85 }));
  sweepGroup.add(sweepBar);
  sweepGroup.position.y = -0.72;
  lidarGroup.add(sweepGroup);
  lidarGroup.position.y = 0.06;
  head.add(lidarGroup);

  // Suchscheinwerfer: SpotLight + sichtbarer Lichtkegel
  const spot = new THREE.SpotLight(0xffe9a8, 0, 14, 0.42, 0.45, 1.2);
  spot.position.set(-0.07, -0.02, -0.2);
  const spotTarget = new THREE.Object3D();
  spotTarget.position.set(-0.07, -1.4, -6);
  head.add(spotTarget);
  spot.target = spotTarget;
  head.add(spot);
  const beamMat = new THREE.MeshBasicMaterial({ color: 0xffdf7e, transparent: true, opacity: 0.16, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending });
  const beamGeo = new THREE.ConeGeometry(1.15, 4.4, 24, 1, true);
  beamGeo.rotateX(Math.PI / 2); // Spitze an der Lampe (z≈0), Öffnung nach vorn (-Z)
  beamGeo.translate(0, 0, -2.2);
  const beam = new THREE.Mesh(beamGeo, beamMat);
  beam.name = 'searchBeam';
  beam.position.set(-0.07, -0.04, -0.22);
  beam.rotation.x = 0.18;
  head.add(beam);

  // Kameramast (teleskopierbar) am Oberdeck
  const mast = new THREE.Group();
  mast.name = 'mast';
  mast.position.set(0.3, 0.24, 0.18);
  const mastBase = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.09, 0.18, 14), mats.darkSteel);
  mastBase.position.y = 0.06;
  mast.add(mastBase);
  const mastInnerGeo = new THREE.CylinderGeometry(0.035, 0.035, 1, 12);
  mastInnerGeo.translate(0, 0.5, 0);
  const mastInner = new THREE.Mesh(mastInnerGeo, mats.steel);
  mastInner.name = 'mastInner';
  mastInner.position.y = 0.14;
  mastInner.castShadow = true;
  mast.add(mastInner);
  const mastCamera = new THREE.Group();
  mastCamera.name = 'mastCamera';
  const mcBox = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.11, 0.2), mats.armor);
  mcBox.castShadow = true;
  mastCamera.add(mcBox);
  const mcLensGeo = new THREE.CylinderGeometry(0.035, 0.04, 0.06, 16);
  mcLensGeo.rotateX(Math.PI / 2);
  const mcLens = new THREE.Mesh(mcLensGeo, mats.lens);
  mcLens.position.set(0, 0.01, -0.12);
  mastCamera.add(mcLens);
  const mcLed = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.025, 0.02), mats.ledGreen);
  mcLed.position.set(0.06, 0.04, -0.11);
  mastCamera.add(mcLed);
  mast.add(mastCamera);

  // Zielmarkierung (Ring + Säule) am Wärmeziel, wird der Szene hinzugefügt
  const marker = new THREE.Group();
  marker.name = 'targetMarker';
  marker.position.set(TARGET_POS.x, 0, TARGET_POS.z);
  const mRing = new THREE.Mesh(new THREE.RingGeometry(0.55, 0.72, 36), new THREE.MeshBasicMaterial({ color: 0xff5a3c, transparent: true, opacity: 0.9, side: THREE.DoubleSide, depthWrite: false }));
  mRing.rotation.x = -Math.PI / 2; mRing.position.y = 0.05;
  const mBeam = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.09, 2.6, 12, 1, true), new THREE.MeshBasicMaterial({ color: 0xff7a3c, transparent: true, opacity: 0.4, depthWrite: false, blending: THREE.AdditiveBlending }));
  mBeam.position.y = 1.3;
  const mBall = new THREE.Mesh(new THREE.SphereGeometry(0.13, 16, 12), new THREE.MeshBasicMaterial({ color: 0xffa03c }));
  mBall.position.y = 1.15;
  marker.add(mRing, mBeam, mBall);
  marker.visible = false;

  return {
    root, head, mast, mastInner, mastCamera, lidarGroup, sweepGroup, lidarSpin,
    beam, spot, thermalWin, marker,
    update(state, t, env) {
      const s = state.sensors;
      const on = state.powered;
      head.rotation.y = s.headYaw * DEG;
      head.rotation.x = -s.headPitch * DEG;
      const ext = Math.max(0.05, s.mastHeight);
      mastInner.scale.y = ext;
      mastCamera.position.y = 0.14 + ext + 0.03;
      const conesOn = on && state.showSensorCones;
      lidarGroup.visible = on && s.lidar && conesOn;
      if (lidarGroup.visible) {
        // Scan-Ebene waagrecht zur Welt ausrichten (Kopf-/Körperneigung steckt
        // nicht im Ring) und die Tiefe so begrenzen, dass der Ring oberhalb
        // des Bodens bleibt – sonst taucht er bei Kriechpose/Kopfneigung ab.
        head.getWorldPosition(_headPos);
        head.getWorldQuaternion(_headQuat);
        lidarGroup.quaternion.copy(_headQuat.invert());
        const sweepWorldY = Math.max(0.06, _headPos.y - 0.66);
        const depth = Math.max(0.18, _headPos.y - sweepWorldY);
        cone.scale.y = depth / 0.85;
        cone.position.y = -depth / 2;
        sweepGroup.position.y = -depth;
        sweepGroup.rotation.y = t * 2.4;
        lidarSpin.rotation.y = t * 5;
        coneMat.opacity = 0.11 + Math.sin(t * 3) * 0.03;
      }
      beam.visible = on && s.searchLight && conesOn;
      spot.intensity = on && s.searchLight ? 55 : 0;
      thermalWin.material.emissiveIntensity = on && s.thermal ? 2.2 : 0.25;
      if (env) {
        const pulse = on && s.thermal ? 0.5 + Math.sin(t * 4) * 0.18 : 0;
        env.thermalMats.opacity = pulse;
        env.targetRingMat.opacity = on && s.thermal ? 0.75 : 0;
      }
      marker.visible = on && s.targetMarked;
      if (marker.visible) {
        const sc = 1 + Math.sin(t * 3.5) * 0.12;
        mRing.scale.set(sc, sc, sc);
        mBall.position.y = 1.15 + Math.sin(t * 2.2) * 0.08;
      }
    },
  };
}
