// Zentrale Zustandsquelle (Single Source of Truth) für ARES EMBER.
// UI, 3D-Szene, Missionen, Telemetrie und Minimap lesen alle dieselben Werte.

export const LEG_IDS = ['FL', 'ML', 'RL', 'FR', 'MR', 'RR'];
export const TRIPOD_A = ['FL', 'MR', 'RL'];
export const TRIPOD_B = ['FR', 'ML', 'RR'];

export const POSES = {
  low: { height: 0.34, yaw: 0, pitch: 0, roll: 0 },
  high: { height: 1.02, yaw: 0, pitch: 0, roll: 0 },
  stable: { height: 0.65, yaw: 0, pitch: 0, roll: 0 },
};

// Sektion-4-Winkel: hip = Hüft-Yaw-Offset zur natürlichen Beinachse (0°),
// hipPitch/knee/ankle werden im IK-Betrieb laufend aus der aktuellen Pose
// zurückgeschrieben, damit der Wechsel auf manuelle Steuerung nahtlos ist.
export const LEG_DEFAULTS = { hip: 0, hipPitch: 96, knee: -106, ankle: 10 };

function freshLegs() {
  const legs = {};
  for (const id of LEG_IDS) {
    legs[id] = {
      ...LEG_DEFAULTS,
      manual: false,
      lifted: false,
      status: 'grounded',
      footLift: 0,
      footWorld: null,
    };
  }
  return legs;
}

export function createState() {
  return {
    powered: true,
    autonomous: false,
    showDebug: false,
    showWireframe: false,
    showSensorCones: true,
    body: { height: 0.65, yaw: 0, pitch: 0, roll: 0 },
    robot: {
      heading: 0,
      x: 0,
      z: 0,
      gaitPhase: 0,
      walking: false,
      locomotion: 'idle', // idle | walk | crawl | rotate | climb
      walkSpeed: 0.55,
      stepHeight: 0.35,
      climbT: -1,
    },
    selectedLeg: 'ML',
    legs: freshLegs(),
    arm: {
      shoulder: 52,
      elbow: 38,
      wrist: -28,
      clawOpen: 0.7, // 0 = geschlossen, 1 = offen
      yawSwing: 0,
      clawTarget: 0.7,
      grabbed: false,
      grabDemo: -1, // Sekunden seit Demo-Start, -1 = inaktiv
      grabPhase: '',
    },
    sensors: {
      headYaw: 0,
      headPitch: 0,
      mastHeight: 0.9,
      lidar: false,
      thermal: false,
      searchLight: false,
      targetMarked: false,
      scan: { active: false, progress: 0, result: null, elapsed: 0 },
    },
    drone: {
      status: 'DOCKED', // DOCKED LAUNCHING HOVERING ORBITING RECALLING
      orbitRadius: 2.4,
      cameraFeed: false,
      angle: 0,
      t: 0,
    },
    mission: 'Standby',
    failure: false,
    failureTempBoost: 0,
    elapsed: 0,
    command: 'Bereit',
    telemetry: {
      power: 96,
      motorTemp: 41,
      hydraulic: 184,
      cpu: 33,
      signal: 89,
      damage: 0,
      survivorProb: 0,
      distToTarget: 0,
      obstacleDensity: 32,
    },
    log: [],
  };
}

export function clockString(state) {
  const s = Math.floor(state.elapsed);
  const mm = String(Math.floor(s / 60)).padStart(2, '0');
  const ss = String(s % 60).padStart(2, '0');
  return `${mm}:${ss}`;
}

export function addLog(state, message, level = 'info') {
  state.log.push({ t: clockString(state), message, level });
  if (state.log.length > 90) state.log.splice(0, state.log.length - 90);
  state.command = message;
}

export function setCommand(state, message) {
  state.command = message;
}

export function resetState(state) {
  const fresh = createState();
  for (const key of Object.keys(fresh)) state[key] = fresh[key];
  return state;
}

export function zeroPose(state) {
  state.body = { ...POSES.stable };
  for (const id of LEG_IDS) {
    state.legs[id].manual = false;
    state.legs[id].lifted = false;
    Object.assign(state.legs[id], LEG_DEFAULTS);
  }
  state.robot.locomotion = 'idle';
  state.robot.walking = false;
  state.robot.climbT = -1;
}
