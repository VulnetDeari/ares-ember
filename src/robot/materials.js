import * as THREE from 'three';

function hazardTexture() {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 64;
  const g = c.getContext('2d');
  g.fillStyle = '#15171a'; g.fillRect(0, 0, 256, 64);
  g.fillStyle = '#f7b500';
  for (let x = -64; x < 300; x += 48) {
    g.beginPath();
    g.moveTo(x, 64); g.lineTo(x + 24, 0); g.lineTo(x + 48, 0); g.lineTo(x + 24, 64);
    g.closePath(); g.fill();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function labelTexture() {
  const c = document.createElement('canvas');
  c.width = 512; c.height = 160;
  const g = c.getContext('2d');
  g.fillStyle = '#262b33'; g.fillRect(0, 0, 512, 160);
  g.fillStyle = '#f7b500'; g.fillRect(0, 0, 512, 18); g.fillRect(0, 142, 512, 18);
  g.fillStyle = '#f2f5f8';
  g.font = 'bold 64px Arial, sans-serif';
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText('ARES EMBER', 256, 72);
  g.font = '24px monospace'; g.fillStyle = '#ffc21c';
  g.fillText('RESCUE • HEXAPOD • UNIT 01', 256, 118);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

export function createMaterials() {
  const armor = new THREE.MeshStandardMaterial({ color: 0x4d5764, metalness: 0.65, roughness: 0.42 });
  const armorDark = new THREE.MeshStandardMaterial({ color: 0x272c34, metalness: 0.6, roughness: 0.5 });
  const steel = new THREE.MeshStandardMaterial({ color: 0xa7b2be, metalness: 1.0, roughness: 0.28 });
  const darkSteel = new THREE.MeshStandardMaterial({ color: 0x565f6a, metalness: 0.9, roughness: 0.38 });
  const yellow = new THREE.MeshStandardMaterial({ color: 0xf7b500, metalness: 0.25, roughness: 0.5 });
  const rubber = new THREE.MeshStandardMaterial({ color: 0x17191c, metalness: 0.1, roughness: 0.9 });
  const hazard = new THREE.MeshStandardMaterial({ map: hazardTexture(), metalness: 0.2, roughness: 0.6 });
  const label = new THREE.MeshStandardMaterial({ map: labelTexture(), metalness: 0.3, roughness: 0.55 });
  const lens = new THREE.MeshStandardMaterial({ color: 0x0d1620, metalness: 0.4, roughness: 0.15, emissive: 0x1b4a66, emissiveIntensity: 0.7 });
  const ledGreen = new THREE.MeshStandardMaterial({ color: 0x0c2b18, emissive: 0x2bff7a, emissiveIntensity: 1.6, roughness: 0.4 });
  const ledAmber = new THREE.MeshStandardMaterial({ color: 0x2b1d05, emissive: 0xffb020, emissiveIntensity: 0.4, roughness: 0.4 });
  const ledRed = new THREE.MeshStandardMaterial({ color: 0x2b0808, emissive: 0xff2a2a, emissiveIntensity: 0.15, roughness: 0.4 });
  const all = [armor, armorDark, steel, darkSteel, yellow, rubber, hazard, label, lens, ledGreen, ledAmber, ledRed];
  return {
    armor, armorDark, steel, darkSteel, yellow, rubber, hazard, label, lens,
    ledGreen, ledAmber, ledRed,
    setWireframe(enabled) {
      for (const m of all) m.wireframe = enabled;
    },
  };
}
