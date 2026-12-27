import * as THREE from 'three';
import { POSES, addLog } from './state.js';
import { advanceGrabDemo, startGrabDemo } from './robot/arm.js';
import { TARGET_POS, DEBRIS_HOME } from './environment.js';

// Missionen, Systemzustände und zeitbasierte Abläufe (Scan, Klettern, Fehler).

export function applyPose(state, pose) {
  state.body = { ...pose };
}

export function startSurvivorScan(state) {
  const s = state.sensors.scan;
  s.active = true;
  s.elapsed = 0;
  s.progress = 0;
  s.result = null;
  state.sensors.thermal = true;
  state.sensors.lidar = true;
  addLog(state, 'Survivor Scan gestartet – Umgebung wird durchsucht …');
}

export function startClimbDemo(state) {
  state.robot.climbT = 0;
  state.robot.locomotion = 'climb';
  state.robot.walking = true;
  addLog(state, 'Obstacle Climb Demo gestartet – hohe Schritte über Hindernisse');
}

// Greif-Demo sicher starten: Fortbewegung stoppen, Höhe/Neigung auf die stabile
// Lage setzen (Body-Yaw bleibt die ECHTE Rumpflage inkl. gekoppelter Drehung) und
// prüfen, ob das Stück am Greifpunkt DIESER Lage liegt. Das Stück wird niemals
// teleportiert: Außer Reichweite (oder Rumpf dreht noch) wird abgelehnt.
export function prepareGrab(state, debris, bodyGroup = null) {
  if (!state.powered) return false;
  state.robot.locomotion = 'idle';
  state.robot.walking = false;
  state.robot.climbT = -1;
  // Höhe/Pitch/Roll gelten sofort; der Yaw bleibt unangetastet (die gekoppelte
  // Drehung in robotBuilder führt ihn nach – ein sofortiges 0 vortäuschen war
  // der Teleport-Bug bei Body-Yaw 90/135/180°).
  state.body.height = POSES.stable.height;
  state.body.pitch = POSES.stable.pitch;
  state.body.roll = POSES.stable.roll;
  if (debris && !state.arm.grabbed) {
    const appliedYawRad = bodyGroup ? bodyGroup.rotation.y : state.body.yaw * Math.PI / 180;
    const appliedDeg = appliedYawRad / Math.PI * 180;
    const yawDiff = Math.abs(THREE.MathUtils.euclideanModulo(state.body.yaw - appliedDeg + 540, 360) - 180);
    if (yawDiff > 2) {
      addLog(state, 'Körper dreht noch – bitte warten, dann greifen', 'warn');
      return false;
    }
    const totalYaw = appliedYawRad + state.robot.heading * Math.PI / 180;
    const cos = Math.cos(totalYaw);
    const sin = Math.sin(totalYaw);
    const gx = state.robot.x + DEBRIS_HOME.x * cos + DEBRIS_HOME.z * sin;
    const gz = state.robot.z - DEBRIS_HOME.x * sin + DEBRIS_HOME.z * cos;
    const dist = Math.hypot(debris.position.x - gx, debris.position.z - gz);
    if (dist > 0.06) {
      addLog(state, 'Trümmerstück außer Reichweite – bitte näher heranfahren', 'warn');
      return false;
    }
  }
  return startGrabDemo(state);
}

export function emergencyShutdown(state, droneApi) {
  state.powered = false;
  state.robot.locomotion = 'idle';
  state.robot.walking = false;
  state.robot.climbT = -1;
  state.arm.grabDemo = -1;
  state.arm.grabbed = false;
  state.sensors.scan.active = false;
  if (droneApi && state.drone.status !== 'DOCKED') droneApi.recall(state);
  addLog(state, 'Emergency Shutdown – alle Systeme abgeschaltet', 'error');
}

export function rebootSystems(state) {
  state.powered = true;
  state.failure = false;
  state.failureTempBoost = 0;
  addLog(state, 'Reboot abgeschlossen – Systeme wieder bereit');
}

export function stabilize(state, ctx) {
  state.failure = false;
  state.failureTempBoost = 0;
  applyPose(state, POSES.stable);
  if (ctx && ctx.env) ctx.env.setZoneHighlight(null);
  addLog(state, 'Auto Stabilize abgeschlossen – Lage stabil, Temperaturniveau normal', 'ok');
}

export function applyMission(state, name, ctx = {}) {
  const env = ctx.env;
  state.mission = name;
  switch (name) {
    case 'Tunnel Inspection': {
      applyPose(state, POSES.low);
      state.sensors.lidar = true;
      state.sensors.searchLight = true;
      state.sensors.thermal = false;
      state.sensors.mastHeight = 0.7;
      state.sensors.headYaw = 0;
      state.robot.locomotion = 'idle';
      if (env) env.setZoneHighlight('tunnel');
      addLog(state, 'Mission Tunnel Inspection – Kriechpose, Lidar und Suchlicht aktiv');
      break;
    }
    case 'Collapsed Warehouse': {
      applyPose(state, POSES.high);
      state.sensors.thermal = true;
      state.sensors.lidar = true;
      state.sensors.searchLight = false;
      state.sensors.mastHeight = 1.3;
      if (env) env.setZoneHighlight('warehouse');
      addLog(state, 'Mission Collapsed Warehouse – hohe Pose, Thermal und Lidar aktiv');
      break;
    }
    case 'Survivor Search': {
      applyPose(state, POSES.stable);
      state.sensors.mastHeight = 1.4;
      state.sensors.headPitch = 8;
      if (env) env.setZoneHighlight('survivor');
      addLog(state, 'Mission Survivor Search – Suche nach Wärmezeichen läuft');
      startSurvivorScan(state);
      break;
    }
    case 'Debris Removal': {
      applyPose(state, POSES.stable);
      state.arm.clawOpen = 1;
      if (env) env.setZoneHighlight('debris');
      if (prepareGrab(state, ctx.debris, ctx.body || null)) {
        addLog(state, 'Mission Debris Removal – Greifarm fährt zum Trümmerstück');
      } else {
        if (!state.powered) addLog(state, 'Mission Debris Removal gesperrt – System ist abgeschaltet', 'warn');
      }
      break;
    }
    case 'System Failure Test': {
      state.failure = true;
      state.failureTempBoost = 0;
      state.failLogT = 0;
      state.sensors.lidar = true;
      if (env) env.setZoneHighlight('failure');
      addLog(state, 'System Failure Test – Warnung: Drehmomentspitze am linken mittleren Bein', 'error');
      addLog(state, 'Motortemperatur steigt – Auto Stabilize ist verfügbar', 'warn');
      break;
    }
    default: {
      if (env) env.setZoneHighlight(null);
      addLog(state, `Mission: ${name}`);
    }
  }
}

export function updateTimed(state, dt, ctx = {}) {
  // Greifarm-Demo
  advanceGrabDemo(state, dt);
  if (state.arm.justGrabbed) {
    state.arm.justGrabbed = false;
    addLog(state, 'Klaue geschlossen – Trümmerstück gegriffen');
    if (ctx.syncUi) ctx.syncUi();
  }
  if (state.arm.justReleased) {
    state.arm.justReleased = false;
    addLog(state, 'Trümmerstück abgelegt – Greif-Demo abgeschlossen', 'ok');
    if (ctx.syncUi) ctx.syncUi();
  }
  if (state.arm.grabDemo >= 0 && ctx.syncUi) ctx.syncUi();

  // Survivor Scan (3 Sekunden)
  const scan = state.sensors.scan;
  if (scan.active && state.powered) {
    scan.elapsed += dt;
    scan.progress = Math.min(1, scan.elapsed / 3);
    state.telemetry.survivorProb = Math.round(scan.progress * 84);
    if (scan.progress >= 1) {
      scan.active = false;
      scan.result = 84;
      const dx = state.robot.x - TARGET_POS.x;
      const dz = state.robot.z - TARGET_POS.z;
      state.telemetry.distToTarget = Math.hypot(dx, dz);
      addLog(state, `Survivor Scan Ergebnis: Wärmezeichen, Überlebenswahrscheinlichkeit 84 % (Entfernung ${state.telemetry.distToTarget.toFixed(1)} m)`, 'ok');
      addLog(state, 'Possible survivor located – Ziel markiert');
      state.sensors.targetMarked = true;
      if (ctx.syncUi) ctx.syncUi();
    }
  }

  // Hindernis-Kletter-Demo (7 Sekunden)
  if (state.robot.climbT >= 0) {
    state.robot.climbT += dt;
    if (state.robot.climbT > 7) {
      state.robot.climbT = -1;
      state.robot.locomotion = 'idle';
      state.robot.walking = false;
      addLog(state, 'Obstacle Climb Demo abgeschlossen');
      if (ctx.syncUi) ctx.syncUi();
    }
  }

  // Fehlerdynamik: Temperatur steigt, regelmäßige Warnungen
  if (state.failure && state.powered) {
    state.failureTempBoost = Math.min(48, state.failureTempBoost + dt * 4.2);
    state.failLogT = (state.failLogT || 0) + dt;
    if (state.failLogT > 4) {
      state.failLogT = 0;
      addLog(state, 'Warning: left middle leg torque spike – Temperatur über Sollwert', 'warn');
    }
  } else if (state.failureTempBoost > 0) {
    state.failureTempBoost = Math.max(0, state.failureTempBoost - dt * 14);
  }

  // Autonomer Modus: Kopf sucht periodisch die Umgebung ab
  if (state.autonomous && state.powered && !scan.active) {
    state.sensors.headYaw = Math.sin(state.elapsed * 0.5) * 55;
  }
}
