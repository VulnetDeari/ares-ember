import * as THREE from 'three';

const _v = new THREE.Vector3();
const _hover = new THREE.Vector3();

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
  }

  let fromPos = new THREE.Vector3();
  let hoverT = 0;

  return {
    dock, drone, rotors,
    launch(state) {
      if (!state.powered || state.drone.status !== 'DOCKED') return false;
      fromPos.copy(drone.position);
      state.drone.status = 'LAUNCHING';
      state.drone.t = 0;
      return true;
    },
    recall(state) {
      if (state.drone.status === 'DOCKED' || state.drone.status === 'RECALLING') return false;
      fromPos.copy(drone.position);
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
      _hover.set(state.robot.x, 2.05, state.robot.z);
      switch (d.status) {
        case 'DOCKED': {
          drone.position.copy(dockWorld);
          drone.rotation.set(0, (state.body.yaw + state.robot.heading) * Math.PI / 180, 0);
          break;
        }
        case 'LAUNCHING': {
          d.t += dt;
          const p = Math.min(1, d.t / 1.4);
          const e = p * p * (3 - 2 * p);
          drone.position.lerpVectors(fromPos, _hover, e);
          drone.rotation.y = e * d.angle;
          if (p >= 1) { d.status = 'HOVERING'; hoverT = 0; }
          break;
        }
        case 'HOVERING': {
          hoverT += dt;
          drone.position.copy(_hover);
          drone.position.y += Math.sin(state.elapsed * 2.1) * 0.05;
          drone.rotation.y = d.angle;
          if (hoverT > 0.9) d.status = 'ORBITING';
          break;
        }
        case 'ORBITING': {
          d.angle += dt * (2.2 / Math.max(0.8, d.orbitRadius)) * 0.55;
          const rad = Math.max(0.8, d.orbitRadius);
          drone.position.set(
            state.robot.x + Math.cos(d.angle) * rad,
            2.05 + Math.sin(state.elapsed * 1.7) * 0.12,
            state.robot.z + Math.sin(d.angle) * rad,
          );
          _v.set(state.robot.x, 0.8, state.robot.z);
          drone.lookAt(_v);
          break;
        }
        case 'RECALLING': {
          d.t += dt;
          const p = Math.min(1, d.t / 1.4);
          const e = p * p * (3 - 2 * p);
          drone.position.lerpVectors(fromPos, dockWorld, e);
          _v.copy(dockWorld); _v.y += 0.06;
          drone.position.lerp(_v, 0.35 * e);
          drone.rotation.y *= (1 - e * 0.5);
          if (p >= 1) { d.status = 'DOCKED'; drone.position.copy(dockWorld); drone.rotation.set(0, 0, 0); }
          break;
        }
        default: drone.position.copy(dockWorld);
      }
      return drone.position;
    },
  };
}
