import * as THREE from 'three';

export const L1 = 0.62; // Oberschenkel
export const L2 = 0.68; // Unterschenkel

const DEG = Math.PI / 180;
const _footBody = new THREE.Vector3();
const _rel = new THREE.Vector3();
const _tmp = new THREE.Vector3();

// Ein parametrisches Bein, 6× instanziiert.
// Hierarchie: leg_<ID> -> hipJoint -> upperLeg -> kneeJoint -> lowerLeg -> ankleJoint -> foot
// Segmente zeigen lokal nach -Y; Hüfte dreht um Y (Schwenken) und Z (Heben/Senken
// in der Beinebene), Knie/Knöchel drehen um Z. Die IK rechnet analytisch in der
// Beinebene, daher bleibt der Fuß bei jeder Körperlage am Boden (y = 0 + Lift).
export function createLeg(id, hipPos, neutralFoot, mats) {
  const legRoot = new THREE.Group();
  legRoot.name = `leg_${id}`;
  legRoot.position.copy(hipPos);

  const hipJoint = new THREE.Group();
  hipJoint.name = `hip_${id}`;
  hipJoint.rotation.order = 'YZX';
  legRoot.add(hipJoint);

  // Hüftgehäuse (Zylinderachse quer zur Beinebene)
  const hipCylGeo = new THREE.CylinderGeometry(0.085, 0.085, 0.17, 20);
  hipCylGeo.rotateX(Math.PI / 2);
  const hipCyl = new THREE.Mesh(hipCylGeo, mats.darkSteel);
  hipCyl.castShadow = true;
  hipJoint.add(hipCyl);
  const hipCapGeo = new THREE.CylinderGeometry(0.045, 0.045, 0.2, 14);
  hipCapGeo.rotateX(Math.PI / 2);
  const hipCap = new THREE.Mesh(hipCapGeo, mats.steel);
  hipJoint.add(hipCap);

  const upperLeg = new THREE.Group();
  upperLeg.name = `upperLeg_${id}`;
  hipJoint.add(upperLeg);

  const upperGeo = new THREE.BoxGeometry(0.11, L1, 0.13);
  upperGeo.translate(0, -L1 / 2, 0);
  const upperMesh = new THREE.Mesh(upperGeo, mats.armor);
  upperMesh.castShadow = true;
  upperLeg.add(upperMesh);
  // Gelbe Markierung am Oberschenkel
  const stripeGeo = new THREE.BoxGeometry(0.115, 0.09, 0.135);
  stripeGeo.translate(0, -L1 * 0.32, 0);
  upperLeg.add(new THREE.Mesh(stripeGeo, mats.yellow));
  // Hydraulikkolben längs zum Oberschenkel (Deko, fest verbunden)
  const pistonGeo = new THREE.CylinderGeometry(0.026, 0.026, L1 * 0.72, 10);
  pistonGeo.translate(0.085, -L1 * 0.42, 0);
  const piston = new THREE.Mesh(pistonGeo, mats.steel);
  upperLeg.add(piston);
  const pistonRodGeo = new THREE.CylinderGeometry(0.015, 0.015, L1 * 0.3, 8);
  pistonRodGeo.translate(0.085, -L1 * 0.12, 0);
  upperLeg.add(new THREE.Mesh(pistonRodGeo, mats.darkSteel));

  const kneeJoint = new THREE.Group();
  kneeJoint.name = `knee_${id}`;
  kneeJoint.position.set(0, -L1, 0);
  upperLeg.add(kneeJoint);
  const kneeCyl = new THREE.Mesh(hipCylGeo, mats.darkSteel);
  kneeCyl.scale.setScalar(0.85);
  kneeCyl.castShadow = true;
  kneeJoint.add(kneeCyl);

  const lowerLeg = new THREE.Group();
  lowerLeg.name = `lowerLeg_${id}`;
  kneeJoint.add(lowerLeg);
  const lowerGeo = new THREE.BoxGeometry(0.08, L2, 0.095);
  lowerGeo.translate(0, -L2 / 2, 0);
  const lowerMesh = new THREE.Mesh(lowerGeo, mats.armorDark);
  lowerMesh.castShadow = true;
  lowerLeg.add(lowerMesh);
  const lowerPistonGeo = new THREE.CylinderGeometry(0.02, 0.02, L2 * 0.6, 10);
  lowerPistonGeo.translate(0.065, -L2 * 0.4, 0);
  lowerLeg.add(new THREE.Mesh(lowerPistonGeo, mats.steel));

  const ankleJoint = new THREE.Group();
  ankleJoint.name = `ankle_${id}`;
  ankleJoint.position.set(0, -L2, 0);
  lowerLeg.add(ankleJoint);
  const ankleCyl = new THREE.Mesh(hipCylGeo, mats.darkSteel);
  ankleCyl.scale.setScalar(0.62);
  ankleJoint.add(ankleCyl);

  const foot = new THREE.Group();
  foot.name = `foot_${id}`;
  ankleJoint.add(foot);
  const padGeo = new THREE.BoxGeometry(0.2, 0.055, 0.3);
  padGeo.translate(0, -0.045, 0);
  const pad = new THREE.Mesh(padGeo, mats.rubber);
  pad.castShadow = true;
  foot.add(pad);
  const toeGeo = new THREE.BoxGeometry(0.16, 0.04, 0.1);
  toeGeo.translate(0, -0.03, -0.16);
  foot.add(new THREE.Mesh(toeGeo, mats.darkSteel));

  // Natürlicher Auswärtswinkel der Beinachse (Neutrale Fußposition relativ zur Hüfte)
  const baseYaw = Math.atan2(-(neutralFoot.z - hipPos.z), neutralFoot.x - hipPos.x);
  const angleDiff = (a, b) => Math.atan2(Math.sin(a - b), Math.cos(a - b));

  const leg = {
    id, legRoot, hipJoint, upperLeg, kneeJoint, lowerLeg, ankleJoint, foot,
    hipPos: hipPos.clone(),
    neutralFoot: neutralFoot.clone(),
    baseYaw,
    _group: null, // Tripod-Gruppe A/B wird in robotBuilder gesetzt
    update(bodyGroup, footWorldTarget, legState) {
      if (legState.manual) {
        // Hip Rotation = horizontale Hüftdrehung relativ zur Beinachse;
        // hipPitch/knee/ankle kommen nahtlos aus der letzten IK-Pose.
        hipJoint.rotation.y = baseYaw + legState.hip * DEG;
        hipJoint.rotation.z = (legState.hipPitch ?? 96) * DEG;
        kneeJoint.rotation.z = legState.knee * DEG;
        ankleJoint.rotation.z = legState.ankle * DEG;
        foot.getWorldPosition(_tmp);
        legState.footWorld = { x: _tmp.x, y: _tmp.y, z: _tmp.z };
        legState.footLift = Math.max(0, _tmp.y);
        return;
      }
      // Ziel in den Körperraum holen, dann in die Beinebene zerlegen.
      _footBody.copy(footWorldTarget);
      bodyGroup.worldToLocal(_footBody);
      _rel.copy(_footBody).sub(leg.hipPos);
      const horiz = Math.hypot(_rel.x, _rel.z);
      // Hüft-Yaw: lokales +X auf die horizontale Zielrichtung ausrichten.
      hipJoint.rotation.y = Math.atan2(-_rel.z, _rel.x);
      // Ebenen-Koordinaten: u = horizontal hinaus, v = Höhe (negativ = hinunter).
      const u = Math.max(horiz, 0.001);
      const v = _rel.y;
      let dist = Math.hypot(u, v);
      const maxReach = L1 + L2 - 0.015;
      const minReach = Math.abs(L1 - L2) + 0.05;
      dist = THREE.MathUtils.clamp(dist, minReach, maxReach);
      const targetAngle = Math.atan2(u, -v); // 0 = senkrecht hinunter
      const cosPhi = THREE.MathUtils.clamp((L1 * L1 + dist * dist - L2 * L2) / (2 * L1 * dist), -1, 1);
      const phi = Math.acos(cosPhi);
      const cosKnee = THREE.MathUtils.clamp((L1 * L1 + L2 * L2 - dist * dist) / (2 * L1 * L2), -1, 1);
      const kneeInterior = Math.acos(cosKnee);
      hipJoint.rotation.z = targetAngle + phi; // Knie nach außen/oben
      kneeJoint.rotation.z = -(Math.PI - kneeInterior); // Unterschenkel zurück zum Fuß
      // Fußpad waagrecht halten: Knöchel gleicht beide Winkel aus.
      ankleJoint.rotation.z = -(hipJoint.rotation.z + kneeJoint.rotation.z);
      // Aktuelle Gelenkwinkel zurückschreiben: Sektion-4-Slider zeigen die
      // echte Pose und der Wechsel auf manuelle Steuerung springt nicht.
      legState.hip = angleDiff(hipJoint.rotation.y, baseYaw) / DEG;
      legState.hipPitch = hipJoint.rotation.z / DEG;
      legState.knee = kneeJoint.rotation.z / DEG;
      legState.ankle = ankleJoint.rotation.z / DEG;
      foot.getWorldPosition(_tmp);
      legState.footWorld = { x: _tmp.x, y: _tmp.y, z: _tmp.z };
      legState.footLift = Math.max(0, Math.min(2, _tmp.y));
    },
  };
  return leg;
}
