import * as THREE from 'three';

export const TARGET_POS = new THREE.Vector3(-1.9, 0, -4.3);
export const DEBRIS_HOME = new THREE.Vector3(0.85, 0.15, -1.45);
// [x, Größe, z, Drehung] – wird auch von der 2D-Minimap genutzt.
export const BLOCK_SPOTS = [
  [-3.4, 0.45, -2.2, 0.4], [-3.9, 0.3, -1.4, 1.1], [3.2, 0.5, -2.8, 0.7],
  [3.9, 0.35, -1.9, 1.9], [-3.2, 0.35, 2.8, 0.2], [2.6, 0.4, 3.4, 1.4],
  [-1.2, 0.28, -5.2, 0.9], [1.8, 0.3, -4.6, 0.3], [-4.2, 0.6, 0.8, 1.7],
  [4.3, 0.55, 0.6, 2.4], [0.4, 0.26, 4.4, 0.5], [-2.4, 0.32, 4.2, 1.2],
];

// Kollisions-Geometrie (EINE Quelle für Rumpf, Arm, Beine und Füße):
// Alle Hindernisse als gedrehte Rechtecke (OBB) in der XZ-Ebene mit Höhenbereich
// [bottom, top] in Y. Das Trümmerstück kommt dynamisch dazu (Pose aus der Szene).
export const BEAM_DEFS = [
  [-2.8, -3.4, 0.5], [-3.6, 2.9, -0.9], [-1.6, -3.9, 1.25],
];
const obb = (x, z, rot, hx, hz, bottom, top) => ({ x, z, rot, hx, hz, bottom, top });
export const COLLIDERS = {
  obbs: [
    // Betonblöcke: Box s*1,7 × s × s*1,3 (halbe Ausdehnung + 1 cm Marge).
    ...BLOCK_SPOTS.map(([x, s, z, r]) => obb(x, z, r, s * 0.85 + 0.01, s * 0.65 + 0.01, 0, s)),
    // Betonsplitter je Block: Box s*0,8 × s*0,5 × s*0,7, versetzt wie im Mesh-Aufbau.
    ...BLOCK_SPOTS.map(([x, s, z, r]) => obb(x + s * 0.7, z + s * 0.5, r + 0.7, s * 0.4 + 0.01, s * 0.35 + 0.01, 0, s * 0.5)),
    // Stahlträger: 0,22 m breit, 3,2 m lang entlang lokaler Z-Achse, Oberkante 0,325 m.
    ...BEAM_DEFS.map(([x, z, rot]) => obb(x, z, rot, 0.12, 1.6, 0, 0.325)),
    // Warnabsperrung: Planke (Y 0,61–0,89) + zwei Pfosten (Y 0–0,9).
    obb(3.2, -0.6, -0.5, 1.1, 0.05, 0.61, 0.89),
    ...[-0.9, 0.9].map((dx) => obb(3.2 + dx * Math.cos(-0.5), -0.6 - dx * Math.sin(-0.5), -0.5, 0.06, 0.06, 0, 0.9)),
    // Tunnelwand mit Öffnung geschlossen (Schwelle/Pfeiler blockieren den Rumpf).
    obb(-1.9, -5.6, 0, 2.0, 0.35, 0, 3.3),
  ],
  // Trümmerstück: halbe Ausdehnung der Box 0,36 × 0,34 (+1 cm), Pose dynamisch.
  debris: { hx: 0.19, hz: 0.18 },
  // Tunnel-Grenzen für die Drohnen-Freihöhe (gleiche Wand wie oben).
  tunnel: { minX: -3.9, maxX: 0.1, minZ: -5.95, maxZ: -5.25, top: 3.3 },
};

function beam(mats) {
  const g = new THREE.Group();
  const top = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.05, 3.2), mats.steelBeam);
  top.position.y = 0.14;
  const bot = top.clone(); bot.position.y = -0.14;
  const web = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.24, 3.2), mats.steelBeam);
  g.add(top, bot, web);
  g.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  return g;
}

export function createEnvironment(mats) {
  const group = new THREE.Group();
  group.name = 'environment';

  const groundMat = new THREE.MeshStandardMaterial({ color: 0x2b2f34, roughness: 0.95, metalness: 0.05 });
  const ground = new THREE.Mesh(new THREE.CircleGeometry(24, 48), groundMat);
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  ground.name = 'ground';
  group.add(ground);

  const grid = new THREE.GridHelper(30, 30, 0xf7b500, 0x4a525c);
  grid.position.y = 0.012;
  grid.material.transparent = true;
  grid.material.opacity = 0.55;
  group.add(grid);

  // Missions-Zonenmarkierungen (werden von Missionen hervorgehoben)
  function zone(y, color) {
    const m = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.05, side: THREE.DoubleSide, depthWrite: false });
    const ring = new THREE.Mesh(new THREE.RingGeometry(1.25, 1.5, 40), m);
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = y;
    return ring;
  }
  const zones = {
    tunnel: zone(0.03, 0x35c4ff),
    warehouse: zone(0.03, 0xffb020),
    debris: zone(0.03, 0x2bff7a),
    survivor: zone(0.035, 0xff5a3c),
    failure: zone(0.03, 0xff2a2a),
  };
  zones.tunnel.position.set(TARGET_POS.x, 0.03, TARGET_POS.z);
  zones.warehouse.position.set(3.4, 0.03, 2.6);
  zones.debris.position.set(DEBRIS_HOME.x, 0.03, DEBRIS_HOME.z);
  zones.survivor.position.set(TARGET_POS.x, 0.035, TARGET_POS.z);
  zones.failure.position.set(0, 0.03, 0);
  for (const z of Object.values(zones)) group.add(z);

  // Gebrochene Betonblöcke (deterministisch platziert, nicht im Zentrum)
  const blockSpots = BLOCK_SPOTS;
  for (const [x, s, z, r] of blockSpots) {
    const b = new THREE.Mesh(new THREE.BoxGeometry(s * 1.7, s, s * 1.3), mats.concrete);
    b.position.set(x, s / 2, z);
    b.rotation.y = r;
    b.castShadow = true; b.receiveShadow = true;
    group.add(b);
    const chip = new THREE.Mesh(new THREE.BoxGeometry(s * 0.8, s * 0.5, s * 0.7), mats.concreteDark);
    chip.position.set(x + s * 0.7, s * 0.25, z + s * 0.5);
    chip.rotation.y = r + 0.7;
    chip.castShadow = true;
    group.add(chip);
  }

  // Stahlträger
  for (const [bx, bz, rot] of BEAM_DEFS) {
    const b = beam(mats); b.position.set(bx, 0.16, bz); b.rotation.y = rot; group.add(b);
  }

  // Tunnel-/Wandöffnung hinten links, dunkles Inneres
  const tunnel = new THREE.Group();
  tunnel.name = 'tunnel';
  tunnel.position.set(TARGET_POS.x, 0, -5.6);
  const pillarGeo = new THREE.BoxGeometry(0.9, 2.6, 0.7);
  const p1 = new THREE.Mesh(pillarGeo, mats.concreteDark); p1.position.set(-1.55, 1.3, 0);
  const p2 = new THREE.Mesh(pillarGeo, mats.concreteDark); p2.position.set(1.55, 1.3, 0);
  const lintel = new THREE.Mesh(new THREE.BoxGeometry(4.0, 0.85, 0.7), mats.concrete); lintel.position.set(0, 2.75, 0);
  const sill = new THREE.Mesh(new THREE.BoxGeometry(4.0, 0.3, 0.9), mats.concreteDark); sill.position.set(0, 0.15, 0);
  const darkIn = new THREE.Mesh(new THREE.BoxGeometry(2.3, 2.4, 0.2), new THREE.MeshBasicMaterial({ color: 0x05070a }));
  darkIn.position.set(0, 1.3, -0.55);
  const broken = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.5, 0.6), mats.concrete);
  broken.position.set(-1.1, 2.35, 0.1); broken.rotation.z = 0.4;
  tunnel.add(p1, p2, lintel, sill, darkIn, broken);
  tunnel.traverse((o) => { if (o.isMesh && o.material !== darkIn.material) { o.castShadow = true; o.receiveShadow = true; } });
  group.add(tunnel);

  // Warnabsperrung (gestreifte Planke) rechts
  const barrier = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.28, 0.08), mats.hazard);
  barrier.position.set(3.2, 0.75, -0.6);
  barrier.rotation.y = -0.5;
  barrier.castShadow = true;
  group.add(barrier);
  for (const dx of [-0.9, 0.9]) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.9, 0.1), mats.darkSteel);
    post.position.set(3.2 + dx * Math.cos(-0.5), 0.45, -0.6 - dx * Math.sin(-0.5));
    group.add(post);
  }

  // Greifbares Trümmerstück im Greifbereich des Arms
  const debris = new THREE.Group();
  debris.name = 'grabDebris';
  const dMain = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.3, 0.34), mats.concrete);
  dMain.castShadow = true;
  const dStripe = new THREE.Mesh(new THREE.BoxGeometry(0.37, 0.08, 0.35), mats.yellow);
  dStripe.position.y = 0.1;
  debris.add(dMain, dStripe);
  debris.position.copy(DEBRIS_HOME);
  group.add(debris);

  // Abstrakte Wärmeziel-Markierung (keine Figur): leuchtende Säule + Ring am Boden
  const targetGroup = new THREE.Group();
  targetGroup.name = 'survivorTarget';
  targetGroup.position.set(TARGET_POS.x, 0, TARGET_POS.z);
  const thermalMat = new THREE.MeshBasicMaterial({ color: 0xff6a2a, transparent: true, opacity: 0.0, depthWrite: false });
  const column = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.22, 1.25, 20, 1, true), thermalMat);
  column.position.y = 0.65;
  const tRingMat = new THREE.MeshBasicMaterial({ color: 0xff6a2a, transparent: true, opacity: 0.0, side: THREE.DoubleSide, depthWrite: false });
  const tRing = new THREE.Mesh(new THREE.RingGeometry(0.34, 0.5, 32), tRingMat);
  tRing.rotation.x = -Math.PI / 2; tRing.position.y = 0.04;
  targetGroup.add(column, tRing);
  group.add(targetGroup);

  // Dezente Staubpartikel
  const count = 260;
  const pos = new Float32Array(count * 3);
  let seed = 42;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  for (let i = 0; i < count; i++) {
    pos[i * 3] = (rnd() - 0.5) * 13;
    pos[i * 3 + 1] = rnd() * 1.7 + 0.08;
    pos[i * 3 + 2] = (rnd() - 0.5) * 13;
  }
  const dustGeo = new THREE.BufferGeometry();
  dustGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const dustMat = new THREE.PointsMaterial({ color: 0xcfd8e2, size: 0.022, transparent: true, opacity: 0.38, depthWrite: false });
  const dust = new THREE.Points(dustGeo, dustMat);
  dust.name = 'dust';
  group.add(dust);

  return {
    group, debris, targetGroup, zones,
    thermalMats: thermalMat,
    targetRingMat: tRingMat,
    setZoneHighlight(name) {
      for (const [k, z] of Object.entries(zones)) {
        const active = k === name;
        z.material.opacity = active ? 0.6 : 0.05;
        const s = active ? 1.25 : 1.0;
        z.scale.set(s, s, s);
      }
    },
    setTheme(light) {
      groundMat.color.set(light ? 0xb9c0c7 : 0x2b2f34);
      grid.material.color.set(light ? 0x8a5a00 : 0xf7b500);
      dustMat.color.set(light ? 0x5a6672 : 0xcfd8e2);
      dustMat.opacity = light ? 0.3 : 0.38;
    },
    update(t) {
      dust.rotation.y = t * 0.012;
      dust.position.y = Math.sin(t * 0.3) * 0.04;
    },
  };
}

export function createEnvironmentMaterials(std) {
  return {
    concrete: new THREE.MeshStandardMaterial({ color: 0x8d9299, roughness: 0.95, metalness: 0.02 }),
    concreteDark: new THREE.MeshStandardMaterial({ color: 0x6b7178, roughness: 0.95, metalness: 0.02 }),
    steelBeam: std.darkSteel,
    hazard: std.hazard,
    darkSteel: std.darkSteel,
    yellow: std.yellow,
  };
}
