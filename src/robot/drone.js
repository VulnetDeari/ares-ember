import * as THREE from 'three';
import { COLLIDERS } from '../environment.js';

const _hover = new THREE.Vector3();
const _q1 = new THREE.Quaternion();
const _q2 = new THREE.Quaternion();
const _rest = new THREE.Vector3();
const _up = new THREE.Vector3(0, 1, 0);

// Scout-Drohne mit Rückendock. Zustandsmaschine:
// DOCKED -> LAUNCHING -> HOVERING -> ORBITING -> RECALLING -> DOCKED
export function createDrone(mats) {
  const dock = new THREE.Group();
  dock.name = 'droneDock';
  dock.position.set(-0.18, 0.3, 0.48);
  const dockPad = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.05, 0.42), mats.darkSteel);
  dockPad.name = 'droneDockPad';
  dock.add(dockPad);
  for (const [x, z] of [[-0.17, -0.17], [0.17, -0.17], [-0.17, 0.17], [0.17, 0.17]]) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.09, 0.05), mats.steel);
    post.position.set(x, 0.06, z);
    dock.add(post);
  }

  const drone = new THREE.Group();
  drone.name = 'scoutDrone';
  const bodyMesh = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.11, 0.3), mats.armor);
  bodyMesh.castShadow = true;
  drone.add(bodyMesh);
  const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.04, 0.08), mats.yellow);
  stripe.position.set(0, 0.03, -0.12);
  drone.add(stripe);
  const camBall = new THREE.Mesh(new THREE.SphereGeometry(0.055, 14, 12), mats.lens);
  camBall.name = 'droneCameraBall';
  camBall.position.set(0, -0.08, -0.08);
  drone.add(camBall);

  const rotors = [];
  for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    const armGeo = new THREE.BoxGeometry(0.3, 0.035, 0.05);
    const armMesh = new THREE.Mesh(armGeo, mats.darkSteel);
    armMesh.position.set(sx * 0.19, 0.03, sz * 0.19);
    armMesh.rotation.y = sx * sz > 0 ? Math.PI / 4 : -Math.PI / 4;
    drone.add(armMesh);
    const pod = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.04, 0.06, 12), mats.steel);
    pod.position.set(sx * 0.26, 0.05, sz * 0.26);
    drone.add(pod);
    const rotor = new THREE.Group();
    rotor.position.set(sx * 0.26, 0.1, sz * 0.26);
    const bladeGeo = new THREE.BoxGeometry(0.3, 0.008, 0.045);
    const blade = new THREE.Mesh(bladeGeo, new THREE.MeshBasicMaterial({ color: 0xcfd8e2, transparent: true, opacity: 0.65, side: THREE.DoubleSide }));
    rotor.add(blade);
    const disc = new THREE.Mesh(new THREE.CircleGeometry(0.16, 20), new THREE.MeshBasicMaterial({ color: 0x9fb4c8, transparent: true, opacity: 0.14, side: THREE.DoubleSide, depthWrite: false }));
    disc.rotation.x = -Math.PI / 2;
    rotor.add(disc);
    rotor.userData.dir = sx * sz;
    drone.add(rotor);
    rotors.push(rotor);
  }
  for (const sx of [-1, 1]) {
    const skid = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.03, 0.3), mats.darkSteel);
    skid.position.set(sx * 0.1, -0.13, 0);
    drone.add(skid);
    // Streben verbinden Körper und Kufen (sonst schweben die Kufen losgelöst).
    for (const sz of [-1, 1]) {
      const strut = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.065, 0.03), mats.darkSteel);
      strut.position.set(sx * 0.1, -0.085, sz * 0.11);
      drone.add(strut);
    }
  }

  let fromPos = new THREE.Vector3();
  let hoverT = 0;
  const fromQuat = new THREE.Quaternion();
  let flyYLaunch = 2.05;
  let flyYRecall = 2.05;
  const smooth = (t) => { const c = THREE.MathUtils.clamp(t, 0, 1); return c * c * (3 - 2 * c); };
  // Ruheposition auf der Dockplatte: entlang der Dock-Normalen (Neigung inklusive),
  // damit die Drohne dem geneigten Rumpf folgt statt waagrecht in der Platte zu stecken.
  function dockRest(dockWorld, out) {
    dock.getWorldQuaternion(_q1);
    return out.set(0, 0.17, 0).applyQuaternion(_q1).add(dockWorld);
  }
  // Freie Flughöhe: über Mast (ausgefahren) und über dem Tunnel (Oberkante 3,3 m),
  // wenn Orbit oder Hover den Tunnelbereich berühren.
  function flyHeight(state, dockWorldY) {
    const mastTop = dockWorldY + 0.17 + state.sensors.mastHeight;
    let y = Math.max(2.05, mastTop + 0.55);
    const tun = COLLIDERS.tunnel;
    const qx = THREE.MathUtils.clamp(state.robot.x, tun.minX, tun.maxX);
    const qz = THREE.MathUtils.clamp(state.robot.z, tun.minZ, tun.maxZ);
    const dRect = Math.hypot(state.robot.x - qx, state.robot.z - qz);
    if (dRect < Math.max(1.2, state.drone.orbitRadius + 0.45)) y = Math.max(y, tun.top + 0.25);
    return y;
  }

  return {
    dock, drone, rotors,
    launch(state) {
      if (!state.powered || state.drone.status !== 'DOCKED') return false;
      fromPos.copy(drone.position);
      fromQuat.copy(drone.quaternion);
      state.drone.status = 'LAUNCHING';
      state.drone.t = 0;
      return true;
    },
    recall(state) {
      if (state.drone.status === 'DOCKED' || state.drone.status === 'RECALLING') return false;
      fromPos.copy(drone.position);
      fromQuat.copy(drone.quaternion);
      state.drone.status = 'RECALLING';
      state.drone.t = 0;
      return true;
    },
    update(state, dt, dockWorld) {
      const d = state.drone;
      const flying = d.status !== 'DOCKED';
      for (const r of rotors) {
        if (flying) r.rotation.y += dt * 38 * r.userData.dir;
      }
      const dynFlyY = flyHeight(state, dockWorld.y);
      _hover.set(state.robot.x, dynFlyY, state.robot.z);
      switch (d.status) {
        case 'DOCKED': {
          // Ruheposition mit Dock-Neigung: Kufen parallel zur Platte, kein Versinken.
          dockRest(dockWorld, _rest);
          drone.position.copy(_rest);
          dock.getWorldQuaternion(_q1);
          drone.quaternion.copy(_q1);
          break;
        }
        case 'LAUNCHING': {
          // Erst senkrecht über Mast-/Tunnel-Freihöhe steigen, dann horizontal zum Hover.
          if (d.t === 0) flyYLaunch = dynFlyY;
          d.t += dt;
          const p = Math.min(1, d.t / 1.6);
          if (p < 0.45) {
            const e = smooth(p / 0.45);
            drone.position.set(fromPos.x, THREE.MathUtils.lerp(fromPos.y, flyYLaunch, e), fromPos.z);
          } else {
            const e = smooth((p - 0.45) / 0.55);
            drone.position.set(
              THREE.MathUtils.lerp(fromPos.x, _hover.x, e),
              flyYLaunch,
              THREE.MathUtils.lerp(fromPos.z, _hover.z, e),
            );
          }
          _q2.setFromAxisAngle(_up, d.angle);
          drone.quaternion.copy(fromQuat).slerp(_q2, smooth(p));
          if (p >= 1) { d.status = 'HOVERING'; hoverT = 0; }
          break;
        }
        case 'HOVERING': {
          hoverT += dt;
          drone.position.x = _hover.x;
          drone.position.z = _hover.z;
          const targetY = dynFlyY + Math.sin(state.elapsed * 2.1) * 0.05;
          drone.position.y += THREE.MathUtils.clamp(targetY - drone.position.y, -2 * dt, 2 * dt);
          _q2.setFromAxisAngle(_up, d.angle);
          drone.quaternion.slerp(_q2, Math.min(1, dt * 4));
          if (hoverT > 0.9) d.status = 'ORBITING';
          break;
        }
        case 'ORBITING': {
          d.angle += dt * (2.2 / Math.max(0.8, d.orbitRadius)) * 0.55;
          const rad = Math.max(0.8, d.orbitRadius);
          drone.position.x = state.robot.x + Math.cos(d.angle) * rad;
          drone.position.z = state.robot.z + Math.sin(d.angle) * rad;
          const targetY = dynFlyY + Math.sin(state.elapsed * 1.7) * 0.12;
          drone.position.y += THREE.MathUtils.clamp(targetY - drone.position.y, -2 * dt, 2 * dt);
          // Waagerecht zum Roboter ausgerichtet schauen (kein Sturzflug mehr).
          const dx = state.robot.x - drone.position.x;
          const dz = state.robot.z - drone.position.z;
          drone.rotation.set(0, Math.atan2(-dx, -dz), 0);
          break;
        }
        case 'RECALLING': {
          // Erst über das Dock fliegen (Freihöhe), dann senkrecht in der Dock-Neigung landen.
          if (d.t === 0) flyYRecall = dynFlyY;
          d.t += dt;
          const p = Math.min(1, d.t / 1.6);
          dockRest(dockWorld, _rest);
          if (p < 0.5) {
            const e = smooth(p / 0.5);
            drone.position.set(
              THREE.MathUtils.lerp(fromPos.x, dockWorld.x, e),
              THREE.MathUtils.lerp(fromPos.y, flyYRecall, e),
              THREE.MathUtils.lerp(fromPos.z, dockWorld.z, e),
            );
          } else {
            const e = smooth((p - 0.5) / 0.5);
            drone.position.set(_rest.x, THREE.MathUtils.lerp(flyYRecall, _rest.y, e), _rest.z);
          }
          dock.getWorldQuaternion(_q2);
          drone.quaternion.copy(fromQuat).slerp(_q2, smooth(p));
          if (p >= 1) {
            d.status = 'DOCKED';
            drone.position.copy(_rest);
            drone.quaternion.copy(_q2);
          }
          break;
        }
        default: drone.position.copy(dockWorld);
      }
      return drone.position;
    },
  };
}
