import { LEG_IDS, clockString } from '../state.js';
import { TARGET_POS, DEBRIS_HOME } from '../environment.js';

function esc(s) {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

// Telemetrie-Simulator mit gedrosselter DOM-Aktualisierung (~10 Hz).
// Alle Knoten werden einmalig gecacht; im Render-Loop läuft keine DOM-Abfrage.
export function createTelemetry(state, refs) {
  const $ = (id) => document.getElementById(id);
  const el = {
    power: $('tel-power'), temp: $('tel-temp'), hydraulic: $('tel-hydraulic'),
    cpu: $('tel-cpu'), signal: $('tel-signal'), damage: $('tel-damage'), mode: $('tel-mode'),
    lidar: $('tel-lidar'), thermal: $('tel-thermal'), light: $('tel-light'),
    survivor: $('tel-survivor'), dist: $('tel-dist'), obstacle: $('tel-obstacle'),
    log: $('mission-log'), command: $('command-text'), bottomLog: $('bottom-log'),
    clock: $('bottom-clock'), modeLabel: $('mode-label'),
    legStatus: {}, scanOverlay: $('scan-overlay'), scanFill: $('scan-bar-fill'), scanPct: $('scan-pct'),
    droneStatus: $('drone-status-text'), legText: $('leg-status-text'), armPhase: $('arm-phase-text'),
  };
  for (const id of LEG_IDS) {
    el.legStatus[id] = document.querySelector(`#leg-status-list li[data-leg="${id}"]`);
  }

  let acc = 0;
  let lastLogCount = -1;

  function modeText() {
    if (!state.powered) return 'Emergency Shutdown';
    if (state.failure) return 'System Failure';
    if (state.autonomous) return 'Autonomous';
    if (state.mission && state.mission !== 'Standby') return state.mission;
    if (state.robot.locomotion === 'walk') return 'Walking';
    if (state.robot.locomotion === 'crawl') return 'Crawling';
    if (state.robot.locomotion === 'rotate') return 'Rotating';
    if (state.robot.locomotion === 'climb') return 'Climbing';
    return 'Standby';
  }

  function update(dt) {
    acc += dt;
    if (acc < 0.1) return;
    acc = 0;
    const t = state.elapsed;
    const tel = state.telemetry;
    const active = state._gaitActive ? 1 : 0;

    tel.power = state.powered ? Math.max(14, 95 - active * 4 - Math.sin(t * 0.4) * 1.5) : 0;
    tel.motorTemp = Math.round((state.powered ? 39 + active * 8 + state.robot.walkSpeed * 5 + Math.sin(t * 0.8) * 1.6 : 24) + state.failureTempBoost);
    tel.hydraulic = Math.round(state.powered ? 168 + state.body.height * 26 + active * Math.sin(t * 5) * 7 - (state.failure ? 22 : 0) : 3);
    tel.cpu = Math.round(state.powered ? 31 + active * 16 + (state.sensors.scan.active ? 24 : 0) + (state.sensors.lidar ? 6 : 0) + Math.sin(t * 1.3) * 3 : 2);
    tel.signal = Math.round(state.powered ? 88 + Math.sin(t * 0.3) * 5 - (state.failure ? 17 : 0) : 0);
    const damageTarget = state.failure ? 16 + state.failureTempBoost * 0.3 : 0;
    tel.damage += (damageTarget - tel.damage) * 0.25;
    const dx = state.robot.x - TARGET_POS.x;
    const dz = state.robot.z - TARGET_POS.z;
    tel.distToTarget = Math.hypot(dx, dz);
    const debrisPos = refs.debris ? refs.debris.position : DEBRIS_HOME;
    const dDebris = Math.hypot(state.robot.x - debrisPos.x, state.robot.z - debrisPos.z);
    tel.obstacleDensity = Math.round(Math.max(9, Math.min(68, 58 - Math.min(tel.distToTarget, dDebris + 2) * 6)));

    el.power.textContent = `${Math.round(tel.power)}%`;
    el.temp.textContent = `${tel.motorTemp}°C`;
    el.temp.className = tel.motorTemp > 75 ? 'bad' : '';
    el.hydraulic.textContent = `${tel.hydraulic} bar`;
    el.cpu.textContent = `${tel.cpu}%`;
    el.signal.textContent = `${tel.signal}%`;
    el.damage.textContent = `${Math.round(tel.damage)}%`;
    el.damage.className = tel.damage > 8 ? 'bad' : '';
    const mode = modeText();
    el.mode.textContent = mode;
    el.modeLabel.textContent = mode;
    el.modeLabel.classList.toggle('failure', state.failure || !state.powered);

    el.lidar.textContent = state.powered && state.sensors.lidar ? 'active' : 'inactive';
    el.thermal.textContent = state.powered && state.sensors.thermal ? 'active' : 'inactive';
    el.light.textContent = state.powered && state.sensors.searchLight ? 'active' : 'inactive';
    el.survivor.textContent = `${tel.survivorProb}%`;
    el.dist.textContent = `${tel.distToTarget.toFixed(1)} m`;
    el.obstacle.textContent = `${tel.obstacleDensity}%`;

    for (const id of LEG_IDS) {
      const st = state.legs[id].status;
      const li = el.legStatus[id];
      if (li) {
        li.textContent = `${id} — ${st}`;
        li.dataset.status = st;
      }
    }
    if (el.legText) el.legText.textContent = `${state.selectedLeg}: ${state.legs[state.selectedLeg].status}`;
    if (el.droneStatus) el.droneStatus.textContent = `Drone: ${state.drone.status}`;
    if (el.armPhase) {
      el.armPhase.textContent = state.arm.grabDemo >= 0
        ? `Grab-Demo: ${state.arm.grabPhase || '…'}`
        : state.arm.grabbed ? 'Trümmerstück gegriffen'
          : `Klaue ${state.arm.clawOpen > 0.5 ? 'offen' : 'geschlossen'}`;
    }

    const scan = state.sensors.scan;
    el.scanOverlay.hidden = !scan.active;
    if (scan.active) {
      const pct = Math.round(scan.progress * 100);
      el.scanFill.style.width = `${pct}%`;
      el.scanPct.textContent = `${pct}%`;
    }

    if (state.log.length !== lastLogCount) {
      lastLogCount = state.log.length;
      const items = state.log.slice(-16).map((e) => `<li data-level="${esc(e.level)}"><span class="log-time">${esc(e.t)}</span>${esc(e.message)}</li>`).join('');
      el.log.innerHTML = items;
      el.log.scrollTop = el.log.scrollHeight;
    }
    el.command.textContent = state.command;
    el.bottomLog.textContent = state.log.length ? state.log[state.log.length - 1].message : '—';
    el.clock.textContent = clockString(state);

    if (refs.minimap) refs.minimap.draw(state, refs);
    if (refs.onTick) refs.onTick();
  }

  return { update, modeText };
}
