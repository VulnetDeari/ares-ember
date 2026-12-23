import { BLOCK_SPOTS, TARGET_POS } from '../environment.js';

const RANGE = 7.5;

// 2D-Top-Down-Minimap: Roboter + Blickrichtung, Betonblöcke, Trümmerstück,
// Wärmeziel und Drohne. Farben folgen dem aktuellen Theme über CSS-Variablen.
export function createMinimap(canvas) {
  const ctx = canvas.getContext('2d');
  const W = canvas.width;
  const H = canvas.height;
  const px = (x) => ((x + RANGE) / (2 * RANGE)) * W;
  const py = (z) => ((z + RANGE) / (2 * RANGE)) * H;

  function cssVar(name) {
    return getComputedStyle(document.documentElement).getPropertyValue(name).trim() || '#888';
  }

  return {
    draw(state, refs) {
      const text = cssVar('--text');
      const muted = cssVar('--muted');
      const accent = cssVar('--accent');
      ctx.clearRect(0, 0, W, H);

      ctx.strokeStyle = muted;
      ctx.globalAlpha = 0.35;
      ctx.lineWidth = 1;
      for (let g = -6; g <= 6; g += 2) {
        ctx.beginPath(); ctx.moveTo(px(g), 0); ctx.lineTo(px(g), H); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(0, py(g)); ctx.lineTo(W, py(g)); ctx.stroke();
      }
      ctx.globalAlpha = 1;

      // Tunnel
      ctx.fillStyle = muted;
      ctx.fillRect(px(TARGET_POS.x - 2), py(-6.2), px(TARGET_POS.x + 2) - px(TARGET_POS.x - 2), 8);

      // Betonblöcke
      ctx.save();
      for (const [x, s, z, r] of BLOCK_SPOTS) {
        ctx.save();
        ctx.translate(px(x), py(z));
        ctx.rotate(r);
        ctx.fillStyle = muted;
        const w = (s * 1.7 / (2 * RANGE)) * W;
        const h = (s * 1.3 / (2 * RANGE)) * H;
        ctx.fillRect(-w / 2, -h / 2, w, h);
        ctx.restore();
      }
      ctx.restore();

      // Wärmeziel
      const pulse = 1 + Math.sin(state.elapsed * 4) * 0.25;
      ctx.beginPath();
      ctx.arc(px(TARGET_POS.x), py(TARGET_POS.z), 6 * pulse, 0, Math.PI * 2);
      ctx.fillStyle = '#ff6a2a';
      ctx.fill();

      // Trümmerstück (live)
      if (refs.debris) {
        ctx.fillStyle = '#2ee57a';
        ctx.fillRect(px(refs.debris.position.x) - 4, py(refs.debris.position.z) - 4, 8, 8);
      }

      // Drohne (wenn nicht angedockt)
      if (refs.dronePos && state.drone.status !== 'DOCKED') {
        ctx.beginPath();
        ctx.arc(px(refs.dronePos.x), py(refs.dronePos.z), 5, 0, Math.PI * 2);
        ctx.fillStyle = '#22d3ee';
        ctx.fill();
      }

      // Roboter mit Blickrichtung (Body-Yaw + Heading; vorn ist -Z)
      const totalYaw = ((state.body.yaw + state.robot.heading) * Math.PI) / 180;
      const fx = -Math.sin(totalYaw);
      const fz = -Math.cos(totalYaw);
      const rx = px(state.robot.x);
      const ry = py(state.robot.z);
      ctx.save();
      ctx.translate(rx, ry);
      ctx.rotate(Math.atan2(fz, fx));
      ctx.beginPath();
      ctx.moveTo(11, 0); ctx.lineTo(-7, -7); ctx.lineTo(-4, 0); ctx.lineTo(-7, 7); ctx.closePath();
      ctx.fillStyle = accent;
      ctx.fill();
      ctx.restore();
      ctx.beginPath();
      ctx.arc(rx, ry, 3.2, 0, Math.PI * 2);
      ctx.fillStyle = text;
      ctx.fill();

      ctx.fillStyle = muted;
      ctx.font = '10px monospace';
      ctx.fillText('N', 6, 13);
    },
  };
}
