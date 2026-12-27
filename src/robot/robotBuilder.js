import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { createLeg, L1, L2 } from './leg.js';
import { LEG_IDS, TRIPOD_A, addLog } from '../state.js';
import { COLLIDERS } from '../environment.js';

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
const _kp = new THREE.Vector3();
const _fp = new THREE.Vector3();
const _ap = new THREE.Vector3();
const _poseM4 = new THREE.Matrix4();
const _poseE = new THREE.Euler(0, 0, 0, 'YXZ');
const _corner = new THREE.Vector3();
const UP = new THREE.Vector3(0, 1, 0);
// Chassis-Grundfläche (halbe Ausdehnung) + Sicherheitsabstand für Kollisionen.
const BODY_HALF_X = 0.56;
const BODY_HALF_Z = 0.79;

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
    // Schrittgedächtnis: Stützfuß bleibt in der Welt stehen (kein Gleiten).
    leg._planted = null;
    leg._swing = null;
    leg._finish = null;
    leg._idleStep = null;
    leg._prevSwing = false;
    leg._prevManual = false;
    leg._prevLifted = false;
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

  const debrisObj = attachments.debris || null;
  let prevRobotX = null;
  let prevRobotZ = null;
  let prevHeading = null;
  let prevLocoLocal = null;
  let prevElapsed = null;
  let rotateBlockedFrames = 0;
  let autoBlockedFrames = 0;
  let autoTurnDir = 0;
  let appliedYawDeg = null;
  let wasStuck = false;
  let rotateLatchDir = 0;
  let rotateLatchFrom = 0;
  let yawDir = 0;
  let yawRetreatAccum = 0;
  let rotateRetreatAccum = 0;
  let yawLastTarget = null;

  // Punkt–Segment-Abstand in der XZ-Ebene.
  function segDist(px, pz, s) {
    const dx = s.bx - s.ax;
    const dz = s.bz - s.az;
    const len2 = dx * dx + dz * dz || 1e-9;
    const t = THREE.MathUtils.clamp(((px - s.ax) * dx + (pz - s.az) * dz) / len2, 0, 1);
    const cx = s.ax + dx * t;
    const cz = s.az + dz * t;
    return { d: Math.hypot(px - cx, pz - cz), cx, cz };
  }

  // --- Kollisionsgeometrie (2D in XZ, Höhen über Y-Bereiche) ---
  function pointRectDist(px, pz, hx, hz) {
    const dx = Math.max(Math.abs(px) - hx, 0);
    const dz = Math.max(Math.abs(pz) - hz, 0);
    return Math.hypot(dx, dz);
  }
  function segRectIntersect(ax, az, bx, bz, hx, hz) {
    let t0 = 0;
    let t1 = 1;
    const dx = bx - ax;
    const dz = bz - az;
    for (const [p, q] of [[-dx, ax + hx], [dx, hx - ax], [-dz, az + hz], [dz, hz - az]]) {
      if (Math.abs(p) < 1e-12) { if (q < 0) return false; } else {
        const r = q / p;
        if (p < 0) { if (r > t1) return false; if (r > t0) t0 = r; } else { if (r < t0) return false; if (r < t1) t1 = r; }
      }
    }
    return true;
  }
  function segRectDist(ax, az, bx, bz, hx, hz) {
    if (segRectIntersect(ax, az, bx, bz, hx, hz)) return 0;
    let d = Math.min(pointRectDist(ax, az, hx, hz), pointRectDist(bx, bz, hx, hz));
    for (const cxp of [-hx, hx]) for (const czp of [-hz, hz]) {
      d = Math.min(d, segDist(cxp, czp, { ax, az, bx, bz }).d);
    }
    return d;
  }

  // Pose-Werte des laufenden Frames (vor der Bewegung berechnet).
  let effHeightNow = 0.65;
  let minCornerNow = -0.17;
  let maxCornerNow = 0.17;

  // Eindringtiefen der Kandidatenlage (cx,cz,Yaw), je Klasse [Rumpf, Arm, Beine]:
  // 0 = frei, >0 = Konflikt über die Sicherheitsmarge hinaus. EINE Prüfung gegen
  // EINE Hindernisliste (COLLIDERS.obbs + dynamisches Trümmerstück) für alle Teile.
  // Bewegung erlaubt ist, was keine Klasse verschlechtert – Flucht aus der Marge
  // bleibt möglich, Eindringen in ein Hindernis mit einem anderen Teil nicht.
  function candidateDepth(cx, cz, totalYawRad, state) {
    const cos = Math.cos(totalYawRad);
    const sin = Math.sin(totalYawRad);
    const HX = BODY_HALF_X;
    const HZ = BODY_HALF_Z;
    const chassisY0 = effHeightNow + minCornerNow;
    const chassisY1 = effHeightNow + maxCornerNow;
    const debrisObb = debrisObj ? {
      x: debrisObj.position.x, z: debrisObj.position.z, rot: debrisObj.rotation.y,
      hx: COLLIDERS.debris.hx, hz: COLLIDERS.debris.hz,
      bottom: debrisObj.position.y - 0.15, top: debrisObj.position.y + 0.15,
    } : null;
    const obbs = debrisObb ? [...COLLIDERS.obbs, debrisObb] : COLLIDERS.obbs;
    const yOv = (a0, a1, b0, b1) => a0 < b1 && a1 > b0;
    const satDepth = (bc, oc) => {
      const axes = [[1, 0], [0, 1]];
      for (const e of [[bc[1][0] - bc[0][0], bc[1][1] - bc[0][1]], [bc[3][0] - bc[0][0], bc[3][1] - bc[0][1]]]) {
        const l = Math.hypot(e[0], e[1]) || 1;
        axes.push([e[0] / l, e[1] / l]);
      }
      let minOv = Infinity;
      for (const [ax, az] of axes) {
        let bMn = Infinity, bMx = -Infinity, tMn = Infinity, tMx = -Infinity;
        for (const [px, pz] of bc) { const v = px * ax + pz * az; bMn = Math.min(bMn, v); bMx = Math.max(bMx, v); }
        for (const [px, pz] of oc) { const v = px * ax + pz * az; tMn = Math.min(tMn, v); tMx = Math.max(tMx, v); }
        minOv = Math.min(minOv, Math.min(bMx, tMx) - Math.max(bMn, tMn));
      }
      return minOv + 0.02;
    };
    let dChassis = 0;
    let dArm = 0;
    let dLegs = 0;
    for (const o of obbs) {
      if (!yOv(chassisY0, chassisY1, o.bottom, o.top)) continue;
      if (o === debrisObb && state.arm.grabbed) continue;
      const c = Math.cos(o.rot);
      const s = Math.sin(o.rot);
      const bc = [[-HX, -HZ], [HX, -HZ], [HX, HZ], [-HX, HZ]].map(([lx, lz]) => {
        const wx = cx + lx * cos + lz * sin;
        const wz = cz - lx * sin + lz * cos;
        return [(wx - o.x) * c - (wz - o.z) * s, (wx - o.x) * s + (wz - o.z) * c];
      });
      const oc = [[-o.hx, -o.hz], [o.hx, -o.hz], [o.hx, o.hz], [-o.hx, o.hz]];
      dChassis = Math.max(dChassis, satDepth(bc, oc));
    }
    function segDepth(ax, ay, az, bx, by, bz, segR, skipDebris) {
      const y0 = Math.min(ay, by) - segR;
      const y1 = Math.max(ay, by) + segR;
      let w = 0;
      for (const o of obbs) {
        if (skipDebris && o === debrisObb) continue;
        if (!yOv(y0, y1, o.bottom, o.top)) continue;
        const c = Math.cos(o.rot);
        const s = Math.sin(o.rot);
        const lx1 = (ax - o.x) * c - (az - o.z) * s;
        const lz1 = (ax - o.x) * s + (az - o.z) * c;
        const lx2 = (bx - o.x) * c - (bz - o.z) * s;
        const lz2 = (bx - o.x) * s + (bz - o.z) * c;
        w = Math.max(w, segR - segRectDist(lx1, lz1, lx2, lz2, o.hx, o.hz));
      }
      return Math.max(0, w);
    }
    // Armsegmente: FK-Punkte aus arm.js (eine Quelle), in Kandidatenlage transformiert.
    if (attachments.arm && typeof attachments.arm.points === 'function') {
      const skipDebris = state.arm.grabbed || state.arm.grabDemo >= 0;
      const ap = attachments.arm.points(state).map((p) => {
        _ap.set(p[0], p[1], p[2]).applyMatrix4(_poseM4);
        return [cx + _ap.x * cos + _ap.z * sin, effHeightNow + _ap.y, cz - _ap.x * sin + _ap.z * cos];
      });
      const segRs = [0.13, 0.06, 0.09, 0.085, 0.085];
      const segIdx = [[0, 1], [1, 2], [2, 3], [3, 4], [3, 5]];
      for (let i = 0; i < segIdx.length; i++) {
        const [a, b] = segIdx[i];
        dArm = Math.max(dArm, segDepth(ap[a][0], ap[a][1], ap[a][2], ap[b][0], ap[b][1], ap[b][2], segRs[i], skipDebris));
      }
    }
    // Beine: Hüfte in Kandidatenlage, stehende Füße weltfest, Knie folgt halb der Hüfte,
    // schwingende Füße folgen dem Körper; Fußpad als eigene Box (nur schwingend geprüft –
    // stehende Pads wurden beim Landen freigehalten und bewegen sich nicht mit).
    const curTotal = (appliedYawDeg + state.robot.heading) * DEG;
    const dYaw = totalYawRad - curTotal;
    const cosD = Math.cos(dYaw);
    const sinD = Math.sin(dYaw);
    const shiftPt = (wx, wy, wz) => {
      const dx = wx - state.robot.x;
      const dz = wz - state.robot.z;
      return [cx + dx * cosD + dz * sinD, wy, cz - dx * sinD + dz * cosD];
    };
    const padDepth = (fx, fy, fz) => {
      const oy0 = fy - 0.073;
      const oy1 = fy - 0.017;
      let w = 0;
      for (const o of obbs) {
        if (!yOv(oy0, oy1, o.bottom, o.top)) continue;
        const c = Math.cos(o.rot);
        const s = Math.sin(o.rot);
        const lx = (fx - o.x) * c - (fz - o.z) * s;
        const lz = (fx - o.x) * s + (fz - o.z) * c;
        if (Math.abs(lx) < o.hx && Math.abs(lz) < o.hz) {
          w = Math.max(w, 0.01 + Math.min(o.hx - Math.abs(lx), o.hz - Math.abs(lz)));
        } else {
          w = Math.max(w, 0.01 - segRectDist(lx, lz, lx, lz, o.hx, o.hz));
        }
      }
      return Math.max(0, w);
    };
    for (const id of LEG_IDS) {
      const leg = legs[id];
      const hp = LEG_DEFS[id].hip;
      _ap.set(hp[0], hp[1], hp[2]).applyMatrix4(_poseM4);
      const hipW = [cx + _ap.x * cos + _ap.z * sin, effHeightNow + _ap.y, cz - _ap.x * sin + _ap.z * cos];
      leg.hipJoint.getWorldPosition(_kp);
      const hipCur = [_kp.x, _kp.y, _kp.z];
      leg.kneeJoint.getWorldPosition(_kp);
      leg.foot.getWorldPosition(_fp);
      const plantedFoot = state.legs[id].footLift < 0.02 && !leg._swing && !leg._finish && !leg._idleStep;
      const footW = plantedFoot ? [_fp.x, _fp.y, _fp.z] : shiftPt(_fp.x, _fp.y, _fp.z);
      // Exakte Knieposition aus Hüfte+Fuß (gleiche 2-Glied-Geometrie wie die IK in
      // leg.js, Vorzeichen aus der aktuellen Knieposition): Die frühere
      // Halb-Verschiebung unterschätzte die Kniebahn und ließ den Roboter in
      // die Sicherheitsmarge fahren (Klemme am Trümmerstück).
      const kneeW = (() => {
        const fx = footW[0] - hipW[0];
        const fy = footW[1] - hipW[1];
        const fz = footW[2] - hipW[2];
        let d = Math.hypot(fx, fy, fz);
        const maxD = L1 + L2 - 0.015;
        const minD = 0.12;
        if (d < 1e-6) return [_kp.x, _kp.y, _kp.z];
        const dc = THREE.MathUtils.clamp(d, minD, maxD);
        const aDist = (L1 * L1 - L2 * L2 + dc * dc) / (2 * dc);
        const hh = Math.sqrt(Math.max(0, L1 * L1 - aDist * aDist));
        const ux = fx / d;
        const uy = fy / d;
        const uz = fz / d;
        // Senkrechte Komponente der aktuellen Knie-Richtung (Vorzeichen-Quelle).
        const kx = _kp.x - hipCur[0];
        const ky = _kp.y - hipCur[1];
        const kz = _kp.z - hipCur[2];
        const alongCur = kx * ux + ky * uy + kz * uz;
        let px = kx - ux * alongCur;
        let py = ky - uy * alongCur;
        let pz = kz - uz * alongCur;
        let pl = Math.hypot(px, py, pz);
        if (pl < 1e-6) {
          px = -uz; py = 0.3; pz = ux;
          pl = Math.hypot(px, py, pz) || 1;
        }
        px /= pl; py /= pl; pz /= pl;
        return [
          hipW[0] + ux * aDist + px * hh,
          hipW[1] + uy * aDist + py * hh,
          hipW[2] + uz * aDist + pz * hh,
        ];
      })();
      dLegs = Math.max(dLegs, segDepth(hipW[0], hipW[1], hipW[2], kneeW[0], kneeW[1], kneeW[2], 0.14, false));
      dLegs = Math.max(dLegs, segDepth(kneeW[0], kneeW[1], kneeW[2], footW[0], footW[1], footW[2], 0.14, false));
      if (!plantedFoot) {
        // Schwingendes Bein: auch die Hüft-Fuß-Sehne prüfen (Knie liegt darüber).
        dLegs = Math.max(dLegs, segDepth(hipW[0], hipW[1], hipW[2], footW[0], footW[1], footW[2], 0.10, false));
      }
      if (!plantedFoot) dLegs = Math.max(dLegs, padDepth(footW[0], footW[1], footW[2]));
    }
    return [Math.max(0, dChassis), Math.max(0, dArm), Math.max(0, dLegs)];
  }
  const depthOk = (next, cur) => next.every((v, i) => v <= cur[i] + 1e-9);
  // Trade-off: schlimmste Klasse nicht tiefer UND Gesamttiefe sinkt (entlang
  // einer Kante rutschen statt zu klemmen; Tiefe bleibt durch die Start-Tiefe begrenzt).
  const depthTradeOk = (next, cur) => Math.max(...next) <= Math.max(...cur) + 1e-9
    && next.reduce((a, b) => a + b, 0) < cur.reduce((a, b) => a + b, 0) - 1e-9;

  // Fußziel freihalten: Bahn und Ziel gegen dieselbe OBB-Liste prüfen. Die Bahn wird
  // vor dem ersten Eindringen (Pad-Radius = margin) gestoppt, das Ziel notfalls
  // entlang der Annäherung zurückgezogen – schwingende Füße landen nie im Hindernis.
  function pushOutFoot(x, z, fromX, fromZ, margin, held = false) {
    const obbs = (debrisObj && !held)
      ? [...COLLIDERS.obbs, {
        x: debrisObj.position.x, z: debrisObj.position.z, rot: debrisObj.rotation.y,
        hx: COLLIDERS.debris.hx, hz: COLLIDERS.debris.hz, bottom: 0, top: 9,
      }]
      : COLLIDERS.obbs;
    for (const o of obbs) {
      const c = Math.cos(o.rot);
      const s = Math.sin(o.rot);
      const toL = (wx, wz) => { const dx = wx - o.x; const dz = wz - o.z; return [dx * c - dz * s, dx * s + dz * c]; };
      const [lx1, lz1] = toL(fromX, fromZ);
      const [lx2, lz2] = toL(x, z);
      const hx = o.hx + margin;
      const hz = o.hz + margin;
      const distActualAt = (t) => {
        const px = lx1 + (lx2 - lx1) * t;
        const pz = lz1 + (lz2 - lz1) * t;
        return segRectDist(px, pz, px, pz, o.hx, o.hz);
      };
      // Annäherung an die echte Box stoppen: Schwelle ist die Marge, bei Start
      // innerhalb der Marge die Start-Distanz (Wegbewegen erlaubt, Näherkommen nicht –
      // sonst schwingt der Fuß von der Marge aus durchs Hindernis hindurch).
      const d0 = distActualAt(0);
      const thresh = Math.min(margin, d0);
      if (segRectIntersect(lx1, lz1, lx2, lz2, hx, hz)) {
        let prevT = 0;
        let entryT = -1;
        for (let i = 1; i <= 40; i++) {
          const t = i / 40;
          if (distActualAt(t) < thresh - 1e-9) { entryT = t; break; }
          prevT = t;
        }
        if (entryT >= 0) {
          let lo = prevT;
          let hi = entryT;
          for (let i = 0; i < 14; i++) {
            const mid = (lo + hi) / 2;
            if (distActualAt(mid) < thresh) hi = mid; else lo = mid;
          }
          const t = Math.max(0, hi - 0.03);
          x = fromX + (x - fromX) * t;
          z = fromZ + (z - fromZ) * t;
        }
      }
      let [lx, lz] = toL(x, z);
      if (Math.abs(lx) < hx && Math.abs(lz) < hz) {
        const dl = hx - Math.abs(lx);
        const dz2 = hz - Math.abs(lz);
        if (dl < dz2) lx = Math.sign(lx || 1) * hx; else lz = Math.sign(lz || 1) * hz;
        x = o.x + lx * c + lz * s;
        z = o.z - lx * s + lz * c;
      }
    }
    return [x, z];
  }

  function update(state, dt) {
    const b = state.body;
    const r = state.robot;
    const powered = state.powered;
    const locomotion = !powered ? 'idle' : (state.autonomous && r.locomotion === 'idle' ? 'walk' : r.locomotion);
    const gaitActive = locomotion !== 'idle';

    // Körperlage zuerst (Kollision braucht Pose + Effektivhöhe dieses Frames).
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
    _poseE.set(pitch * DEG, 0, roll * DEG);
    _poseM4.makeRotationFromEuler(_poseE);
    let minCornerY = Infinity;
    let maxCornerY = -Infinity;
    for (const cxp of [-0.525, 0.525]) for (const cyp of [-0.17, 0.17]) for (const czp of [-0.75, 0.75]) {
      _corner.set(cxp, cyp, czp).applyMatrix4(_poseM4);
      minCornerY = Math.min(minCornerY, _corner.y);
      maxCornerY = Math.max(maxCornerY, _corner.y);
    }
    let maxHipY = -Infinity;
    for (const id2 of LEG_IDS) {
      const hp = LEG_DEFS[id2].hip;
      _corner.set(hp[0], hp[1], hp[2]).applyMatrix4(_poseM4);
      maxHipY = Math.max(maxHipY, _corner.y);
    }
    const clearNeeded = -minCornerY + 0.03;
    const reachCap = Math.max(0.28, 1.20 - maxHipY);
    effHeightNow = Math.min(Math.max(b.height, clearNeeded), reachCap);
    minCornerNow = minCornerY;
    maxCornerNow = maxCornerY;

    // Gangphase & Bewegung. Tempo und Schrittfolge hängen am selben Regler:
    // 0 % heißt Stillstand (kein Vortrieb, keine Gangphase), sonst gilt
    // Vortrieb = Schrittlänge × Frequenz, damit Stützfüße zur Körperfahrt passen.
    const baseFreq = 2.0 * r.walkSpeed;
    const freq = baseFreq * (locomotion === 'crawl' ? 0.55 : 1);
    const strideLen = locomotion === 'crawl' ? 0.22 : 0.36;
    const moveSpeed = (locomotion === 'walk' || locomotion === 'crawl') ? strideLen * freq : 0;
    const headingRateDeg = locomotion === 'rotate' ? baseFreq * 22 : 0;
    // Teleport-Erkennung (Reset) vor der Bewegung: Schrittgedächtnis und
    // Körper-Yaw werden dann sofort auf die neue Lage gesetzt. Ein Reset ist
    // auch an der rückspringenden Simulationszeit erkennbar (auch bei gleicher
    // Position) – dann auch die Ausweich-/Sperr-Zustände zurücksetzen.
    const elapsedReset = prevElapsed !== null && state.elapsed < prevElapsed - 0.001;
    if (elapsedReset) {
      wasStuck = false;
      rotateLatchDir = 0;
      autoBlockedFrames = 0;
      autoTurnDir = 0;
      rotateBlockedFrames = 0;
      appliedYawDeg = b.yaw;
    }
    const headingDelta0 = prevHeading === null ? 0
      : Math.abs(THREE.MathUtils.euclideanModulo(r.heading - prevHeading + 540, 360) - 180);
    const snapPlant = elapsedReset || (prevRobotX !== null && Math.hypot(r.x - prevRobotX, r.z - prevRobotZ) > 0.25) || headingDelta0 > 45;
    // Körper-Yaw gekoppelt nachführen: Die Drehung läuft nur weiter, wenn kein
    // Nachstellschritt läuft – so bleiben immer mindestens drei Füße am Boden
    // (statt alle sechs gleichzeitig anzuheben und zu schweben). Zusätzlich wird
    // jede Yaw-Stufe gegen die Kandidatenlage geprüft: Der Rumpf dreht nicht
    // ungeprüft in Hindernisse (Arm/Beine schleifen sonst durch Wände/Blöcke).
    let totalYawRad = (appliedYawDeg + r.heading) * DEG;
    if (appliedYawDeg === null || snapPlant) {
      appliedYawDeg = b.yaw;
      yawDir = 0;
      yawLastTarget = b.yaw;
    } else if (!LEG_IDS.some((id) => legs[id]._idleStep || legs[id]._finish)) {
      // In kleinen Teilschritten (≤2°) drehen und jede Stufe prüfen; hängt die
      // Drehung am Hindernis, den langen Weg herum nehmen statt zu klemmen
      // (vorher: ein 22,5°-Schritt bei dt=0,25 oder Stillstand bei −13,5°).
      if (yawLastTarget !== b.yaw) {
        yawLastTarget = b.yaw;
        yawDir = 0;
        yawRetreatAccum = 0;
      }
      const wrapDeg = (a) => THREE.MathUtils.euclideanModulo(a + 540, 360) - 180;
      const mod360 = (a) => THREE.MathUtils.euclideanModulo(a, 360);
      const travelDiff = () => (yawDir === 0
        ? wrapDeg(b.yaw - appliedYawDeg)
        : yawDir * mod360((b.yaw - appliedYawDeg) * yawDir));
      let diff = travelDiff();
      let budget = 90 * dt;
      let progressed = false;
      while (Math.abs(diff) > 0.001 && budget > 0) {
        const stepDeg = Math.sign(diff) * Math.min(2, Math.abs(diff), budget);
        const proposed = wrapDeg(appliedYawDeg + stepDeg);
        const dCurYaw = candidateDepth(r.x, r.z, (appliedYawDeg + r.heading) * DEG, state);
        const dPropYaw = candidateDepth(r.x, r.z, (proposed + r.heading) * DEG, state);
        if (depthOk(dPropYaw, dCurYaw) || depthTradeOk(dPropYaw, dCurYaw)) {
          appliedYawDeg = proposed;
          diff -= stepDeg;
          budget -= Math.abs(stepDeg);
          progressed = true;
        } else if (yawDir === 0) {
          // Richtung festschreiben (nicht je Frame neu aus dem Wrap ableiten –
          // das pendelte an der ±180°-Grenze zwischen 0° und 1,5° hin und her).
          yawDir = -Math.sign(diff) || 1;
          diff = travelDiff();
        } else {
          break;
        }
      }
      if (!progressed && Math.abs(diff) > 2) {
        // Drehung in der Tasche blockiert: langsam zurücksetzen (geprüft), bis
        // der Schwenkraum frei ist – sonst hängt der Regler für immer. Zuerst
        // strikt (keine Klasse tiefer), dann Trade-off (schlechteste Klasse
        // nicht tiefer, Summe sinkt, absolut unter der Mesh-Grenze).
        const dCur0 = candidateDepth(r.x, r.z, totalYawRad, state);
        const yawRetreatOk = (dn) => depthOk(dn, dCur0)
          || (Math.max(...dn) <= Math.max(...dCur0) + 1e-9
            && dn.reduce((a, b) => a + b, 0) < dCur0.reduce((a, b) => a + b, 0) - 1e-9
            && Math.max(...dn) < 0.06);
        for (const ang of [0, Math.PI / 4, -Math.PI / 4, Math.PI / 2, -Math.PI / 2]) {
          const dirx = _v1.x * Math.cos(ang) - _v1.z * Math.sin(ang);
          const dirz = _v1.x * Math.sin(ang) + _v1.z * Math.cos(ang);
          let okPath = true;
          for (let k = 1; k <= 4; k++) {
            const rx = r.x - dirx * 0.30 * dt * (k / 4);
            const rz = r.z - dirz * 0.30 * dt * (k / 4);
            if (Math.hypot(rx, rz) >= 5.2 || !yawRetreatOk(candidateDepth(rx, rz, totalYawRad, state))) { okPath = false; break; }
          }
          if (okPath && yawRetreatAccum <= 0.6) {
            r.x -= dirx * 0.30 * dt;
            r.z -= dirz * 0.30 * dt;
            yawRetreatAccum += 0.30 * dt;
            break;
          }
        }
      }
    }
    totalYawRad = (appliedYawDeg + r.heading) * DEG;
    // Neustart nach Stopp: Gangphase bei 0 beginnen (Fuß setzt nicht aus der
    // eingefrorenen Schwungmitte in den nächsten Schritt – kein Sprung).
    const restarted = powered && prevLocoLocal === 'idle' && locomotion !== 'idle';
    if (restarted) r.gaitPhase = 0;
    // Ausweichrichtung bleibt über Stopp-Pausen erhalten (1-s-Drehstücke summieren
    // sich); erst eine erfolgreiche Fahrt (Walk/Crawl/Climb mit Bewegung) löscht sie.
    if ((locomotion === 'walk' || locomotion === 'crawl' || locomotion === 'climb')
      && prevRobotX !== null && Math.hypot(r.x - prevRobotX, r.z - prevRobotZ) > 0.0005) rotateLatchDir = 0;
    // Bewegung in Teilschritten (max. ~1/60 s): Bei niedriger Bildrate (dt bis
    // 0,25 s) würde ein einzelner großer Schritt Hindernisse überspringen und
    // Stopp-Positionen vom Zufall der Framegrößen abhängig machen.
    const subN = Math.min(15, Math.max(1, Math.ceil(dt / 0.0167)));
    const h = dt / subN;
    let blocked = false;
    let rotateBlocked = false;
    let headingRateRadEff = headingRateDeg * DEG;
    let moveSpeedEff = moveSpeed;
    for (let sub = 0; sub < subN; sub++) {
      totalYawRad = (appliedYawDeg + r.heading) * DEG;
      _v1.set(0, 0, -1).applyAxisAngle(UP, totalYawRad);
      const depthCur = candidateDepth(r.x, r.z, totalYawRad, state);
      blocked = false;
      if (powered && moveSpeed > 0) {
        const nx = r.x + _v1.x * moveSpeed * h;
        const nz = r.z + _v1.z * moveSpeed * h;
        const distNow = Math.hypot(r.x, r.z);
        const nextDist = Math.hypot(nx, nz);
        const depthNext = candidateDepth(nx, nz, totalYawRad, state);
        if ((nextDist >= 5.2 && nextDist >= distNow) || !depthOk(depthNext, depthCur)) {
          blocked = true;
        } else {
          r.x = nx;
          r.z = nz;
          wasStuck = false;
          autoBlockedFrames = 0;
          autoTurnDir = 0;
        }
      }
      moveSpeedEff = blocked ? 0 : moveSpeed;
      if (blocked && powered) {
        if (state.autonomous) autoBlockedFrames++;
        if (!wasStuck) {
          addLog(state, state.autonomous ? 'Hindernis voraus – Autonomous weicht aus' : 'Hindernis voraus – Fahrt gestoppt, bitte drehen oder umkehren', 'warn');
          wasStuck = true;
        }
        if (!state.autonomous) {
          state.robot.locomotion = 'idle';
          state.robot.walking = false;
          break;
        }
        // Autonomous: Gesamt-Yaw (Body-Yaw + Heading!) zum Zentrum lenken.
        // Vorher wurde heading ignoriert – mit Heading ≠ 0 lenkte er ins Hindernis.
        const desiredTotalDeg = Math.atan2(r.x, r.z) / DEG;
        const desiredAppliedDeg = THREE.MathUtils.euclideanModulo(desiredTotalDeg - r.heading + 540, 360) - 180;
        const diffDeg = THREE.MathUtils.euclideanModulo(desiredAppliedDeg - appliedYawDeg + 540, 360) - 180;
        const steer = THREE.MathUtils.clamp(diffDeg, -40 * h, 40 * h);
        b.yaw = THREE.MathUtils.euclideanModulo(appliedYawDeg + steer + 540, 360) - 180;
        // applied-Lage nur mit echter Tiefenprüfung nachführen (nie ungeprüft
        // gleichsetzen – das ließ Arm/Beine durch Hindernisse drehen).
        const appliedBeforeSteer = appliedYawDeg;
        {
          const proposedApplied = b.yaw;
          const dnYaw = candidateDepth(r.x, r.z, (proposedApplied + r.heading) * DEG, state);
          if (depthOk(dnYaw, depthCur) || depthTradeOk(dnYaw, depthCur)) appliedYawDeg = proposedApplied;
        }
        const steerProgress = appliedYawDeg !== appliedBeforeSteer;
        if (Math.abs(diffDeg) < 8 || !steerProgress) {
          // Ausgerichtet, aber immer noch blockiert: kurz zurücksetzen, um frei zu kommen.
          // Rückzug auch seitlich versuchen (am Arenarand zeigt „zurück“ sonst aus
          // dem Kreis). Eskalation nur mit absoluter Tiefen-Obergrenze (0,03 m),
          // nie kumulativ – sonst fährt er schrittweise durch Hindernisse.
          const tryRetreat = (angRad) => {
            const dirx = _v1.x * Math.cos(angRad) - _v1.z * Math.sin(angRad);
            const dirz = _v1.x * Math.sin(angRad) + _v1.z * Math.cos(angRad);
            const rx = r.x - dirx * 0.30 * h;
            const rz = r.z - dirz * 0.30 * h;
            if (Math.hypot(rx, rz) >= 5.2) return false;
            const dn = candidateDepth(rx, rz, totalYawRad, state);
            if (depthOk(dn, depthCur)
              || (autoBlockedFrames > 180 && Math.max(...dn) < 0.04 && Math.max(...dn) <= Math.max(...depthCur) + 1e-9 && dn.reduce((a, b) => a + b, 0) < depthCur.reduce((a, b) => a + b, 0) - 1e-9)) {
              r.x = rx;
              r.z = rz;
              return true;
            }
            return false;
          };
          let retreated = tryRetreat(0) || tryRetreat(Math.PI / 4) || tryRetreat(-Math.PI / 4) || tryRetreat(Math.PI / 2) || tryRetreat(-Math.PI / 2);
          if (!retreated) {
            // Letzter Ausweg: Heading in fester Richtung drehen (geprüft), bis
            // die Fahrtrichtung frei wird – sonst friert Autonomous in der Tasche ein.
            if (autoTurnDir === 0) autoTurnDir = 1;
            const stepH = 24 * h;
            const tryH = (dDeg) => { const dnH = candidateDepth(r.x, r.z, (appliedYawDeg + r.heading + dDeg) * DEG, state); return depthOk(dnH, depthCur) || depthTradeOk(dnH, depthCur); };
            if (tryH(autoTurnDir * stepH)) {
              r.heading = ((r.heading + autoTurnDir * stepH) % 360 + 360) % 360;
            } else if (tryH(-autoTurnDir * stepH)) {
              autoTurnDir *= -1;
              r.heading = ((r.heading + autoTurnDir * stepH) % 360 + 360) % 360;
            }
          }
        }
      }
      rotateBlocked = false;
      if (powered && locomotion === 'rotate' && headingRateDeg > 0) {
        const wrap360 = (hh) => ((hh % 360) + 360) % 360;
        const stepDeg = h * headingRateDeg;
        const tryHeading = (hh) => { const dnH = candidateDepth(r.x, r.z, (appliedYawDeg + hh) * DEG, state); return depthOk(dnH, depthCur) || depthTradeOk(dnH, depthCur); };
        let applied = 0;
        if (rotateLatchDir < 0) {
          // Ausweichrichtung festhalten, bis der Nutzer loslässt (kein Pendeln
          // an der Grenze): weiter rückwärts drehen, solange es geht.
          if (tryHeading(r.heading - stepDeg)) {
            r.heading = wrap360(r.heading - stepDeg);
            applied = -1;
            // Zusätzlich langsam zurücksetzen, wenn es die Tiefe erlaubt: Nur Drehen
            // an der Stelle findet in Taschen oft nie eine freie Richtung (Arm-Schwenkraum).
            if (rotateRetreatAccum <= 1.2) {
              for (const ang of [0, Math.PI / 4, -Math.PI / 4]) {
                const dirx = _v1.x * Math.cos(ang) - _v1.z * Math.sin(ang);
                const dirz = _v1.x * Math.sin(ang) + _v1.z * Math.cos(ang);
                const rx = r.x - dirx * 0.30 * h;
                const rz = r.z - dirz * 0.30 * h;
                if (Math.hypot(rx, rz) < 5.2) {
                  const dnR = candidateDepth(rx, rz, totalYawRad, state);
                  if (depthOk(dnR, depthCur) || depthTradeOk(dnR, depthCur)) {
                    r.x = rx;
                    r.z = rz;
                    rotateRetreatAccum += 0.30 * h;
                    break;
                  }
                }
              }
            }
          } else {
            rotateBlocked = true;
          }
        }
        if (applied === 0 && rotateLatchDir === 0 && !rotateBlocked) {
          const fwd = r.heading + stepDeg;
          if (tryHeading(fwd)) {
            r.heading = wrap360(fwd);
            applied = 1;
          } else if (tryHeading(r.heading - stepDeg)) {
            rotateLatchDir = -1;
            rotateLatchFrom = r.heading;
            rotateRetreatAccum = 0;
            r.heading = wrap360(r.heading - stepDeg);
            applied = -1;
          } else {
            rotateBlocked = true;
          }
        }
        if (rotateBlocked && applied === 0) {
          rotateBlockedFrames++;
        } else {
          rotateBlockedFrames = 0;
        }
        if (rotateBlocked && applied === 0) {
          // Beide Richtungen blockiert: kurz zurücksetzen (auch seitlich).
          // Eskalation nur bis zur absoluten Tiefen-Obergrenze 0,03 m – nie
          // kumulativ je Schritt, sonst fährt der Rückzug durch Hindernisse.
          const tryRetreatR = (angRad) => {
            const dirx = _v1.x * Math.cos(angRad) - _v1.z * Math.sin(angRad);
            const dirz = _v1.x * Math.sin(angRad) + _v1.z * Math.cos(angRad);
            const rx = r.x - dirx * 0.45 * h;
            const rz = r.z - dirz * 0.45 * h;
            if (Math.hypot(rx, rz) >= 5.2) return false;
            const dn = candidateDepth(rx, rz, totalYawRad, state);
            return depthOk(dn, depthCur)
              || (rotateBlockedFrames > 30 && Math.max(...dn) < 0.04 && Math.max(...dn) <= Math.max(...depthCur) + 1e-9 && dn.reduce((a, b) => a + b, 0) < depthCur.reduce((a, b) => a + b, 0) - 1e-9);
          };
          let movedBack = false;
          for (const ang of [0, Math.PI / 4, -Math.PI / 4, Math.PI / 2, -Math.PI / 2, Math.PI]) {
            const dirx = _v1.x * Math.cos(ang) - _v1.z * Math.sin(ang);
            const dirz = _v1.x * Math.sin(ang) + _v1.z * Math.cos(ang);
            if (tryRetreatR(ang)) {
              r.x -= dirx * 0.45 * h;
              r.z -= dirz * 0.45 * h;
              movedBack = true;
              break;
            }
          }
          if (movedBack) {
            rotateBlocked = false;
            headingRateRadEff = 0;
            if (!wasStuck) {
              addLog(state, 'Hindernis voraus – Roboter setzt zurück', 'warn');
              wasStuck = true;
            }
          }
        }
        headingRateRadEff = rotateBlocked ? 0 : applied * headingRateDeg * DEG;
        if (applied !== 0) wasStuck = false;
        else if (rotateBlocked && !wasStuck) {
          addLog(state, 'Hindernis voraus – Drehung gestoppt, bitte Body-Yaw oder Reset nutzen', 'warn');
          wasStuck = true;
        }
      }
      if (blocked && !state.autonomous) break;
    }
    const effGaitActive = gaitActive && !blocked && !rotateBlocked;
    // Gangphase pausiert, solange ein Landeschritt läuft – sonst hebt die
    // Gegengruppe ab, während die erste noch landet (alle 6 Füße in der Luft).
    const anyFinish = LEG_IDS.some((id) => legs[id]._finish);
    const freqEff = (blocked || rotateBlocked || anyFinish) ? 0 : freq;
    if (gaitActive && powered && freqEff > 0) {
      r.gaitPhase = (r.gaitPhase + dt * freqEff) % 1;
    }
    prevLocoLocal = locomotion;
    prevElapsed = state.elapsed;
    prevRobotX = r.x;
    prevRobotZ = r.z;
    prevHeading = r.heading;

    robotRoot.position.set(r.x, 0, r.z);
    robotRoot.rotation.y = r.heading * DEG;
    bodyGroup.position.set(0, effHeightNow, 0);
    bodyGroup.rotation.set(pitch * DEG, appliedYawDeg * DEG, roll * DEG);
    robotRoot.updateMatrixWorld(true);

    let stepHeightM = r.stepHeight * 0.4;
    if (locomotion === 'climb') stepHeightM = 0.42;
    if (locomotion === 'crawl') stepHeightM = Math.min(stepHeightM, 0.1);
    const swingDur = freq > 0 ? 0.5 / freq : 0.4;
    // Tripod-Folge für Nachstellschritte: nur eine Dreiergruppe hebt ab, die
    // andere bleibt stehen (mindestens drei Füße am Boden, kein Schweben).
    const groupBusyStart = { A: false, B: false };
    const prevLiftById = {};
    for (const gid of LEG_IDS) {
      const gl = legs[gid];
      if (gl._idleStep || gl._finish) groupBusyStart[gl._group] = true;
      prevLiftById[gid] = state.legs[gid].footLift ?? 0;
    }
    let startingGroup = null;

    for (const id of LEG_IDS) {
      const leg = legs[id];
      const ls = state.legs[id];
      const phase = (r.gaitPhase + (leg._group === 'B' ? 0.5 : 0)) % 1;
      // Neutrale Fußposition in der Welt (Body-Yaw + Heading, Roboterposition).
      _target.copy(leg.neutralFoot);
      _target.applyAxisAngle(UP, totalYawRad);
      _target.x += r.x; _target.z += r.z;
      const nx = _target.x;
      const nz = _target.z;
      let tx = nx;
      let ty = 0;
      let tz = nz;

      if (ls.manual) {
        leg._prevManual = true;
        leg._prevLifted = ls.lifted;
        leg._prevSwing = false;
      } else {
        if (leg._prevManual && ls.footWorld) {
          leg._planted = { x: ls.footWorld.x, z: ls.footWorld.z };
          leg._swing = null;
          leg._finish = null;
          leg._idleStep = null;
        }
        if (!ls.lifted && leg._prevLifted && ls.footWorld) {
          leg._planted = { x: ls.footWorld.x, z: ls.footWorld.z };
          leg._swing = null;
          leg._finish = null;
          leg._idleStep = null;
        }
        leg._prevManual = false;
        if (restarted) {
          // Neustart während der Landung: den angefangenen Schritt zu Ende führen
          // (Fußhöhe nicht verwerfen!), nur die Gangphase beginnt neu bei 0.
          // Ein noch aktiver Schwung wird wie beim Stopp in einen Finish-Schritt
          // umgewandelt; ein laufender Finish-/Nachstellschritt läuft weiter.
          if (leg._swing && !leg._finish) {
            const phase0 = r.gaitPhase;
            const legPhase = (phase0 + (leg._group === 'B' ? 0.5 : 0)) % 1;
            const p = THREE.MathUtils.clamp((legPhase - 0.5) / 0.5, 0, 1);
            const sw = leg._swing;
            leg._finish = {
              t: 0,
              dur: Math.max(0.05, (1 - p) * (sw.dur || swingDur)),
              fromX: THREE.MathUtils.lerp(sw.fromX, sw.toX, p),
              fromZ: THREE.MathUtils.lerp(sw.fromZ, sw.toZ, p),
              toX: sw.toX,
              toZ: sw.toZ,
              p0: p,
              liftMax: sw.liftMax ?? stepHeightM,
            };
          }
          leg._swing = null;
          leg._prevSwing = false;
        }
        if (snapPlant || !leg._planted) {
          const [px, pz] = pushOutFoot(nx, nz, nx, nz, 0.20, state.arm.grabbed);
          leg._planted = { x: px, z: pz };
          leg._swing = null;
          leg._finish = null;
          leg._idleStep = null;
        }
        if (effGaitActive && !restarted) leg._idleStep = null;
        const planted = leg._planted;
        const oppBusy = LEG_IDS.some((gid) => legs[gid]._group !== leg._group && (legs[gid]._finish || legs[gid]._idleStep));
        const swingNow = effGaitActive && powered && phase >= 0.5 && !oppBusy;
        if (swingNow && !leg._prevSwing && !leg._finish && !leg._idleStep) {
          // Schwungziel: vorausgesagte Neutralposition zum Aufsetzzeitpunkt.
          let gx = planted.x;
          let gz = planted.z;
          if (locomotion === 'walk' || locomotion === 'crawl') {
            if (moveSpeedEff > 0) {
              gx = nx + _v1.x * moveSpeedEff * swingDur;
              gz = nz + _v1.z * moveSpeedEff * swingDur;
            }
          } else if (locomotion === 'rotate' && headingRateRadEff > 0) {
            _v2.set(nx - r.x, 0, nz - r.z).applyAxisAngle(UP, headingRateRadEff * swingDur);
            gx = r.x + _v2.x;
            gz = r.z + _v2.z;
          }
          const [px, pz] = pushOutFoot(gx, gz, planted.x, planted.z, 0.20, state.arm.grabbed);
          leg._swing = {
            fromX: planted.x, fromZ: planted.z, toX: px, toZ: pz,
            dur: swingDur,
            liftMax: stepHeightM + (locomotion === 'climb' && (id === 'FL' || id === 'FR') ? 0.12 : 0),
          };
          leg._idleStep = null;
        }
        if (!swingNow && leg._prevSwing && leg._swing) {
          if (effGaitActive && powered) {
            planted.x = leg._swing.toX;
            planted.z = leg._swing.toZ;
            leg._swing = null;
          } else {
            // Stopp mitten im Schwung: Schritt zu Ende führen statt fallen zu lassen.
            const p = THREE.MathUtils.clamp((phase - 0.5) / 0.5, 0, 1);
            const sw = leg._swing;
            leg._finish = {
              t: 0,
              dur: Math.max(0.05, (1 - p) * (sw.dur || swingDur)),
              fromX: THREE.MathUtils.lerp(sw.fromX, sw.toX, p),
              fromZ: THREE.MathUtils.lerp(sw.fromZ, sw.toZ, p),
              toX: sw.toX,
              toZ: sw.toZ,
              p0: p,
              liftMax: sw.liftMax ?? stepHeightM,
            };
            leg._swing = null;
          }
        }
        if (ls.lifted) {
          // Gehaltener Fuß folgt dem Körper (Einzelbein-Demo).
          tx = nx;
          tz = nz;
          ty = 0.38;
          if (swingNow && leg._swing) {
            const p = THREE.MathUtils.clamp((phase - 0.5) / 0.5, 0, 1);
            ty += Math.sin(p * Math.PI) * stepHeightM;
          }
        } else if (leg._finish) {
          // Landung hat Vorrang vor neuem Schwung (Neustart während der Landung).
          const f = leg._finish;
          if (powered) f.t += dt;
          const p = Math.min(1, f.t / f.dur);
          const totalP = f.p0 + (1 - f.p0) * p;
          tx = THREE.MathUtils.lerp(f.fromX, f.toX, p);
          tz = THREE.MathUtils.lerp(f.fromZ, f.toZ, p);
          ty = Math.sin(totalP * Math.PI) * f.liftMax;
          if (p >= 1) {
            planted.x = f.toX;
            planted.z = f.toZ;
            leg._finish = null;
            tx = planted.x;
            tz = planted.z;
            ty = 0;
          }
        } else if (swingNow && leg._swing) {
          const p = THREE.MathUtils.clamp((phase - 0.5) / 0.5, 0, 1);
          tx = THREE.MathUtils.lerp(leg._swing.fromX, leg._swing.toX, p);
          tz = THREE.MathUtils.lerp(leg._swing.fromZ, leg._swing.toZ, p);
          ty = Math.sin(p * Math.PI) * stepHeightM;
          if (locomotion === 'climb' && (id === 'FL' || id === 'FR')) ty += 0.12 * Math.sin(p * Math.PI);
        } else if (leg._idleStep) {
          const st = leg._idleStep;
          if (powered) st.t += dt;
          const p = Math.min(1, st.t / st.dur);
          tx = THREE.MathUtils.lerp(st.fromX, st.toX, p);
          tz = THREE.MathUtils.lerp(st.fromZ, st.toZ, p);
          ty = Math.sin(p * Math.PI) * st.lift;
          if (p >= 1) {
            planted.x = st.toX;
            planted.z = st.toZ;
            leg._idleStep = null;
            tx = planted.x;
            tz = planted.z;
            ty = 0;
          }
        } else {
          // Stützphase / Stillstand: Fuß bleibt weltfest stehen.
          tx = planted.x;
          tz = planted.z;
          ty = 0;
          if (!effGaitActive && powered) {
            const distN = Math.hypot(nx - planted.x, nz - planted.z);
            _v2.set(leg.hipPos.x, 0, leg.hipPos.z).applyAxisAngle(UP, totalYawRad);
            const hipDist = Math.hypot((r.x + _v2.x) - planted.x, (r.z + _v2.z) - planted.z);
            // Nur eine Dreiergruppe zur Zeit nachtreten lassen (Frame-Snapshot):
            // die andere Gruppe bleibt als Stütze am Boden.
            const otherGroup = leg._group === 'A' ? 'B' : 'A';
            const otherGroundedPrev = LEG_IDS.every((gid) => legs[gid]._group !== otherGroup || prevLiftById[gid] < 0.02);
            const mayStartIdle = !groupBusyStart[leg._group] && !groupBusyStart[otherGroup] && otherGroundedPrev
              && (startingGroup === null || startingGroup === leg._group);
            if ((distN > 0.42 || hipDist > 1.02) && mayStartIdle) {
              // Körper hat sich gedreht/verschoben: Fuß steigt angehoben nach –
              // aber nur, wenn das (freigehaltene) Ziel nicht schon der Standplatz
              // ist, sonst würde der Fuß endlos am selben Fleck nachtreten.
              const [px, pz] = pushOutFoot(nx, nz, planted.x, planted.z, 0.20, state.arm.grabbed);
              if (Math.hypot(px - planted.x, pz - planted.z) >= 0.06) {
              startingGroup = leg._group;
              leg._idleStep = {
                t: 0,
                dur: THREE.MathUtils.clamp(0.16 + distN * 0.16, 0.24, 0.42),
                fromX: planted.x,
                fromZ: planted.z,
                toX: px,
                toZ: pz,
                lift: THREE.MathUtils.clamp(0.06 + distN * 0.10, 0.08, 0.14),
              };
              }
            }
          }
        }
        leg._prevSwing = swingNow;
        leg._prevLifted = ls.lifted;
        _target.set(tx, ty, tz);
      }
      footTargets[id].copy(_target);
      leg.update(bodyGroup, _target, ls);

      if (state.failure && id === 'ML') ls.status = 'error';
      else if (!powered) ls.status = 'idle';
      else if (ls.manual) ls.status = ls.lifted || ls.footLift > 0.05 ? 'lifting' : 'grounded';
      else if (ls.footLift > 0.045) ls.status = 'lifting';
      else if (effGaitActive) ls.status = 'moving';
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
    return { locomotion, gaitActive: effGaitActive };
  }

  return { robotRoot, bodyGroup, legs, debugAxes, debugMarkers, footTargets, update };
}
