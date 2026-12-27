import * as THREE from 'three';
import { objectMinY } from './leg.js';

const DEG = Math.PI / 180;
export const ARM_L1 = 0.5;
export const ARM_L2 = 0.45;
// Arm-Wurzel im Körperraum und Handgelenk→Greifpunkt-Länge (einzige FK-Quelle,
// auch für die Kollisionsprüfung in robotBuilder genutzt).
export const ARM_ROOT = [0.18, 0.02, -0.76];
export const ARM_L3 = 0.24;
// Vorwärtskinematik in Körperkoordinaten: [Wurzel, Ellbogen, Handgelenk, Handmitte, FingerspitzeL, FingerspitzeR].
// Segmente liegen in der Armebene (Blickrichtung -Z, um yawSwing geschwenkt).
export function armLocalPoints(a) {
  const yaw = a.yawSwing || 0;
  const ux = -Math.sin(yaw);
  const uz = -Math.cos(yaw);
  const segs = [
    { ang: a.shoulder, len: ARM_L1 },
    { ang: a.shoulder + a.elbow, len: ARM_L2 },
    { ang: a.shoulder + a.elbow + a.wrist, len: ARM_L3 },
  ];
  const pts = [[...ARM_ROOT]];
  let cur = pts[0].slice();
  for (const { ang, len } of segs) {
    const t = ang * DEG;
    cur = [cur[0] + ux * Math.sin(t) * len, cur[1] - Math.cos(t) * len, cur[2] + uz * Math.sin(t) * len];
    pts.push(cur.slice());
  }
  // Fingerspitzen aus der echten Klaue-Geometrie: Fingergruppe bei Palm-lokal
  // (0,-0,12,±0,055), Spitze bei (0,-0,245,±0,04), um die Palm-X-Achse um
  // worksheet ±spread gedreht (spread = 0,1 + clawOpen*0,52 wie in update()).
  // Palm-lokal -Y = Palm-Richtung, Palm-lokal Z = Ebenen-Normale (-uz, 0, ux).
  const palmDir = [pts[3][0] - pts[2][0], pts[3][1] - pts[2][1], pts[3][2] - pts[2][2]];
  const pl = Math.hypot(...palmDir) || 1;
  const pd = palmDir.map((v) => v / pl);
  const nx = -uz;
  const nz = ux;
  const spread = 0.1 + (a.clawOpen ?? 0.7) * 0.52;
  const along = 0.245 * Math.cos(spread) + 0.04 * Math.sin(spread);
  const latBase = -0.245 * Math.sin(spread) + 0.04 * Math.cos(spread);
  const tipFor = (sideSign) => {
    const lat = sideSign * latBase;
    const wrist = pts[2];
    return [
      wrist[0] + pd[0] * along + nx * lat,
      wrist[1] + pd[1] * along,
      wrist[2] + pd[2] * along + nz * lat,
    ];
  };
  return [...pts, tipFor(-1), tipFor(1)];
}

// Front-Greifarm: armRoot -> shoulderJoint -> upperArm -> elbowJoint -> forearm
// -> wristJoint -> Handteller -> zwei Finger.
// Segmente zeigen lokal -Y; armRoot ist um 90° gedreht, sodass lokales +X
// der Blickrichtung des Körpers (-Z lokal) entspricht.
export function createArm(mats) {
  const root = new THREE.Group();
  root.name = 'armRoot';
  root.position.set(...ARM_ROOT);
  root.rotation.y = Math.PI / 2;

  const mount = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 0.16, 18), mats.darkSteel);
  mount.castShadow = true;
  root.add(mount);

  const shoulderJoint = new THREE.Group();
  shoulderJoint.name = 'shoulderJoint';
  root.add(shoulderJoint);
  const sCylGeo = new THREE.CylinderGeometry(0.075, 0.075, 0.16, 18);
  sCylGeo.rotateX(Math.PI / 2);
  const sCyl = new THREE.Mesh(sCylGeo, mats.steel);
  sCyl.castShadow = true;
  shoulderJoint.add(sCyl);

  const upperArm = new THREE.Group();
  upperArm.name = 'upperArm';
  shoulderJoint.add(upperArm);
  const upGeo = new THREE.BoxGeometry(0.1, ARM_L1, 0.12);
  upGeo.translate(0, -ARM_L1 / 2, 0);
  const upMesh = new THREE.Mesh(upGeo, mats.yellow);
  upMesh.castShadow = true;
  upperArm.add(upMesh);
  const upStripeGeo = new THREE.BoxGeometry(0.105, 0.08, 0.125);
  upStripeGeo.translate(0, -ARM_L1 * 0.35, 0);
  upperArm.add(new THREE.Mesh(upStripeGeo, mats.yellow));

  const elbowJoint = new THREE.Group();
  elbowJoint.name = 'elbowJoint';
  elbowJoint.position.set(0, -ARM_L1, 0);
  upperArm.add(elbowJoint);
  const eCyl = new THREE.Mesh(sCylGeo, mats.darkSteel);
  eCyl.scale.setScalar(0.85);
  eCyl.castShadow = true;
  elbowJoint.add(eCyl);

  const forearm = new THREE.Group();
  forearm.name = 'forearm';
  elbowJoint.add(forearm);
  const foGeo = new THREE.BoxGeometry(0.08, ARM_L2, 0.1);
  foGeo.translate(0, -ARM_L2 / 2, 0);
  const foMesh = new THREE.Mesh(foGeo, mats.armor);
  foMesh.castShadow = true;
  forearm.add(foMesh);
  const foPistonGeo = new THREE.CylinderGeometry(0.018, 0.018, ARM_L2 * 0.65, 10);
  foPistonGeo.translate(0.06, -ARM_L2 * 0.4, 0);
  forearm.add(new THREE.Mesh(foPistonGeo, mats.steel));

  const wristJoint = new THREE.Group();
  wristJoint.name = 'wristJoint';
  wristJoint.position.set(0, -ARM_L2, 0);
  forearm.add(wristJoint);
  const wCyl = new THREE.Mesh(sCylGeo, mats.steel);
  wCyl.scale.setScalar(0.65);
  wristJoint.add(wCyl);

  const palm = new THREE.Group();
  palm.name = 'clawPalm';
  wristJoint.add(palm);
  const palmGeo = new THREE.BoxGeometry(0.16, 0.1, 0.2);
  palmGeo.translate(0, -0.08, 0);
  const palmMesh = new THREE.Mesh(palmGeo, mats.darkSteel);
  palmMesh.castShadow = true;
  palm.add(palmMesh);

  function finger(name, side) {
    const g = new THREE.Group();
    g.name = name;
    g.position.set(0, -0.12, side * 0.055);
    const segGeo = new THREE.BoxGeometry(0.045, 0.17, 0.04);
    segGeo.translate(0, -0.085, 0);
    const seg = new THREE.Mesh(segGeo, mats.steel);
    seg.castShadow = true;
    g.add(seg);
    const tipGeo = new THREE.BoxGeometry(0.04, 0.09, 0.035);
    tipGeo.translate(0, -0.2, -side * 0.015);
    const tip = new THREE.Mesh(tipGeo, mats.darkSteel);
    tip.rotation.x = side * 0.5;
    g.add(tip);
    palm.add(g);
    return g;
  }
  const fingerL = finger('finger_L', -1);
  const fingerR = finger('finger_R', 1);

  // Griffpunkt zwischen den Fingern (für Trümmerstück und Marker)
  const clawTip = new THREE.Object3D();
  clawTip.name = 'clawTip';
  clawTip.position.set(0, -0.24, 0);
  palm.add(clawTip);

  const _v = new THREE.Vector3();
  // Zwischenspeicher der Bodenbegrenzung: Bei unveränderter Stellung wird die
  // gefundene Schulter-Korrektur direkt wieder angewendet (keine Suche je Bild).
  let clampKey = '';
  let clampSteps = 0;
  let clampSign = 1;

  return {
    root, shoulderJoint, elbowJoint, wristJoint, fingerL, fingerR, clawTip,
    baseYaw: Math.PI / 2,
    update(state, dt = 0.016) {
      const a = state.arm;
      const target = a.clawTarget !== undefined ? a.clawTarget : a.clawOpen;
      a.clawOpen += (target - a.clawOpen) * Math.min(1, dt * 10);
      root.rotation.y = this.baseYaw + (a.yawSwing || 0);
      shoulderJoint.rotation.z = a.shoulder * DEG;
      elbowJoint.rotation.z = a.elbow * DEG;
      wristJoint.rotation.z = a.wrist * DEG;
      const spread = 0.1 + a.clawOpen * 0.52;
      fingerL.rotation.x = -spread;
      fingerR.rotation.x = spread;
      // Bodenbegrenzung für den ganzen Arm (Ober-/Unterarm, Hand, Finger):
      // Schulter vom Abwärts-Ziel wegschwenken, bis kein Armteil unter dem Boden ist.
      // Höhenlage hängt an Körperhöhe/-neigung – alles im Schlüssel, sonst wird neu gesucht.
      const key = [a.shoulder, a.elbow, a.wrist, (a.yawSwing || 0).toFixed(3), a.clawOpen.toFixed(2),
        state.body.height, state.body.pitch, state.body.roll].join('|');
      if (key === clampKey) {
        shoulderJoint.rotation.z += clampSign * clampSteps * 2 * DEG;
      } else {
        clampKey = key;
        clampSteps = 0;
        root.updateWorldMatrix(true, true);
        if (objectMinY(root) < 0.03) {
          // Beide Richtungen suchen (bis 180°): In niedriger Pose zeigt nur eine
          // Richtung heraus aus dem Boden; die alte Ein-Richtungs-Suche gab auf.
          const baseRot = shoulderJoint.rotation.z;
          const tryDir = (sign) => {
            shoulderJoint.rotation.z = baseRot;
            root.updateWorldMatrix(true, true);
            let steps = 0;
            while (steps < 90 && objectMinY(root) < 0.03) {
              shoulderJoint.rotation.z += sign * 2 * DEG;
              steps++;
              root.updateWorldMatrix(true, true);
            }
            return objectMinY(root) >= 0.03 ? steps : -1;
          };
          const sign1 = baseRot >= 0 ? 1 : -1;
          let found = tryDir(sign1);
          if (found >= 0) {
            clampSign = sign1;
            clampSteps = found;
          } else {
            found = tryDir(-sign1);
            if (found >= 0) {
              clampSign = -sign1;
              clampSteps = found;
            } else {
              shoulderJoint.rotation.z = baseRot + sign1 * 90 * 2 * DEG;
              clampSign = sign1;
              clampSteps = 90;
            }
          }
        }
      }
    },
    clawWorld() {
      clawTip.getWorldPosition(_v);
      return _v;
    },
    // FK-Punkte in Körperkoordinaten (eine Quelle, s. armLocalPoints oben).
    points(state) {
      return armLocalPoints(state.arm);
    },
  };
}

// ---- Greif-Demo-Choreografie (Anfahren, Schließen, Heben, Ablegen, Öffnen) ----
const DEMO_DURATION = 7.2;
// Griffpose so gerechnet, dass der Greifpunkt (clawTip) bei der Standard-Körperhöhe
// genau am Trümmerstück liegt: Armebene auf das Stück ausgerichtet (yaw ±0,77),
// Kontaktpunkt 0,96 m vor der Schulter und 0,47 m darunter, Ellbogen -44°.
// Dadurch schließt die Klaue um das Stück, statt es per Sprung an den Greifpunkt
// zu ziehen; die Ablegepose senkt das Stück wieder auf den Boden ab.
const KEYS = [
  // t, shoulder, elbow, wrist, clawOpen, yawSwing
  [1.4, 93, -44, -20, 1.0, -0.77],
  [2.2, 93, -44, -20, 0.12, -0.77],
  [3.4, 110, -70, 40, 0.12, -0.77],
  [4.6, 110, -70, 40, 0.12, 0.77],
  [5.5, 93, -44, -20, 0.12, 0.77],
  [6.1, 93, -44, -20, 1.0, 0.77],
  [7.2, null, null, null, null, 0], // Rückkehr zur Startpose
];

export function startGrabDemo(state) {
  if (!state.powered) return false;
  const a = state.arm;
  a.grabFrom = { shoulder: a.shoulder, elbow: a.elbow, wrist: a.wrist, clawOpen: a.clawOpen, yawSwing: a.yawSwing || 0 };
  a.grabDemo = 0;
  a.grabPhase = 'Anfahren';
  a.clawTarget = 1;
  return true;
}

function lerp(a, b, t) { return a + (b - a) * t; }

export function advanceGrabDemo(state, dt) {
  const a = state.arm;
  if (!state.powered) { a.grabDemo = -1; a.grabbed = false; return; }
  if (a.grabDemo < 0) return;
  a.grabDemo += dt;
  const t = a.grabDemo;
  const from = a.grabFrom;
  let prev = [0, from.shoulder, from.elbow, from.wrist, from.clawOpen, from.yawSwing];
  let next = null;
  let nextT = DEMO_DURATION;
  for (const k of KEYS) {
    if (t <= k[0]) { next = k; nextT = k[0]; break; }
    prev = k;
  }
  if (!next) {
    a.shoulder = from.shoulder; a.elbow = from.elbow; a.wrist = from.wrist;
    a.clawOpen = from.clawOpen; a.yawSwing = from.yawSwing || 0;
    a.grabDemo = -1; a.grabPhase = '';
    return;
  }
  const resolve = (k, idx, fromVal) => (k[idx] === null ? fromVal : k[idx]);
  const segT = THREE.MathUtils.clamp((t - prev[0]) / Math.max(0.001, nextT - prev[0]), 0, 1);
  const ease = segT * segT * (3 - 2 * segT);
  a.shoulder = lerp(resolve(prev, 1, from.shoulder), resolve(next, 1, from.shoulder), ease);
  a.elbow = lerp(resolve(prev, 2, from.elbow), resolve(next, 2, from.elbow), ease);
  a.wrist = lerp(resolve(prev, 3, from.wrist), resolve(next, 3, from.wrist), ease);
  a.clawOpen = lerp(resolve(prev, 4, from.clawOpen), resolve(next, 4, from.clawOpen), ease);
  a.yawSwing = lerp(resolve(prev, 5, from.yawSwing), resolve(next, 5, from.yawSwing), ease);
  a.clawTarget = a.clawOpen;

  a.grabPhase = t < 1.4 ? 'Anfahren' : t < 2.2 ? 'Greifen' : t < 3.4 ? 'Anheben' : t < 5.5 ? 'Versetzen' : t < 6.1 ? 'Ablegen' : 'Loslassen';
  const wasGrabbed = a.grabbed;
  a.grabbed = t >= 2.2 && t < 6.0;
  if (!wasGrabbed && a.grabbed) a.justGrabbed = true;
  if (wasGrabbed && !a.grabbed) a.justReleased = true;
}
