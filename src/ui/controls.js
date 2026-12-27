import { LEG_IDS, POSES, LEG_DEFAULTS, addLog, zeroPose } from '../state.js';
import { applyMission, applyPose, startSurvivorScan, startClimbDemo, emergencyShutdown, rebootSystems, stabilize, prepareGrab } from '../missions.js';

// Bindet alle 8 Steuersektionen an den zentralen Zustand und hält Slider,
// Toggles und Aktiv-Zustände bidirektional synchron.
export function bindControls(state, refs) {
  const $ = (id) => document.getElementById(id);
  const els = {};
  for (const id of [
    'btn-reset', 'btn-zero', 'btn-emergency', 'btn-reboot', 'btn-stabilize',
    'tgl-auto', 'tgl-debug', 'tgl-wireframe', 'tgl-cones',
    'in-body-height', 'in-body-yaw', 'in-body-pitch', 'in-body-roll',
    'btn-pose-low', 'btn-pose-high', 'btn-pose-stable',
    'btn-walk-start', 'btn-walk-stop', 'btn-crawl', 'btn-rotate', 'btn-climb',
    'in-walk-speed', 'in-step-height',
    'sel-leg', 'in-leg-hip', 'in-leg-knee', 'in-leg-ankle',
    'btn-leg-lift', 'btn-leg-plant', 'btn-leg-reset',
    'in-arm-shoulder', 'in-arm-elbow', 'in-arm-wrist',
    'btn-claw-open', 'btn-claw-close', 'btn-grab', 'btn-release',
    'in-head-yaw', 'in-head-pitch', 'in-mast',
    'tgl-lidar', 'tgl-thermal', 'tgl-light', 'btn-scan', 'btn-mark',
    'btn-drone-launch', 'btn-drone-recall', 'tgl-drone-feed', 'in-drone-radius',
    'quick-walk', 'quick-scan', 'quick-grab', 'quick-drone', 'quick-failure',
  ]) els[id] = $(id);
  const missionBtns = [...document.querySelectorAll('.mission-btn')];
  const out = (id) => $(`out-${id.replace('in-', '')}`);

  function fmtBody() {
    out('in-body-height').textContent = `${state.body.height.toFixed(2)} m`;
    out('in-body-yaw').textContent = `${Math.round(state.body.yaw)}°`;
    out('in-body-pitch').textContent = `${Math.round(state.body.pitch)}°`;
    out('in-body-roll').textContent = `${Math.round(state.body.roll)}°`;
  }
  function syncBodySliders() {
    els['in-body-height'].value = state.body.height;
    els['in-body-yaw'].value = state.body.yaw;
    els['in-body-pitch'].value = state.body.pitch;
    els['in-body-roll'].value = state.body.roll;
    fmtBody();
  }
  function syncLegSliders() {
    const leg = state.legs[state.selectedLeg];
    els['sel-leg'].value = state.selectedLeg;
    els['in-leg-hip'].value = leg.hip;
    els['in-leg-knee'].value = leg.knee;
    els['in-leg-ankle'].value = leg.ankle;
    out('in-leg-hip').textContent = `${Math.round(leg.hip)}°`;
    out('in-leg-knee').textContent = `${Math.round(leg.knee)}°`;
    out('in-leg-ankle').textContent = `${Math.round(leg.ankle)}°`;
  }
  function syncArmSliders() {
    const a = state.arm;
    els['in-arm-shoulder'].value = a.shoulder;
    els['in-arm-elbow'].value = a.elbow;
    els['in-arm-wrist'].value = a.wrist;
    out('in-arm-shoulder').textContent = `${Math.round(a.shoulder)}°`;
    out('in-arm-elbow').textContent = `${Math.round(a.elbow)}°`;
    out('in-arm-wrist').textContent = `${Math.round(a.wrist)}°`;
    els['btn-claw-open'].setAttribute('aria-pressed', String(a.clawTarget > 0.5));
    els['btn-claw-close'].setAttribute('aria-pressed', String(a.clawTarget <= 0.5));
  }
  function syncButtons() {
    const loco = state.robot.locomotion;
    els['btn-walk-start'].setAttribute('aria-pressed', String(loco === 'walk'));
    els['btn-crawl'].setAttribute('aria-pressed', String(loco === 'crawl'));
    els['btn-rotate'].setAttribute('aria-pressed', String(loco === 'rotate'));
    els['btn-climb'].setAttribute('aria-pressed', String(loco === 'climb'));
    els['btn-stabilize'].disabled = !state.failure;
    els['btn-mark'].setAttribute('aria-pressed', String(state.sensors.targetMarked));
    const poseMatch = (p) => Math.abs(state.body.height - p.height) < 0.02 && Math.abs(state.body.yaw - p.yaw) < 1 && Math.abs(state.body.pitch - p.pitch) < 1 && Math.abs(state.body.roll - p.roll) < 1;
    for (const [id, pose] of [['btn-pose-low', POSES.low], ['btn-pose-high', POSES.high], ['btn-pose-stable', POSES.stable]]) {
      els[id].classList.toggle('active', poseMatch(pose));
    }
    for (const b of missionBtns) b.classList.toggle('active', b.dataset.mission === state.mission);
  }
  // Kopf/Mast-Regler einzeln synchronisieren (Autonomous dreht den Kopf laufend;
  // die Anzeige muss dem wirklichen Zustand folgen, nicht dem alten Daumenstand).
  function syncHeadSliders() {
    els['in-head-yaw'].value = state.sensors.headYaw;
    els['in-head-pitch'].value = state.sensors.headPitch;
    els['in-mast'].value = state.sensors.mastHeight;
    out('in-head-yaw').textContent = `${Math.round(state.sensors.headYaw)}°`;
    out('in-head-pitch').textContent = `${Math.round(state.sensors.headPitch)}°`;
    out('in-mast').textContent = `${state.sensors.mastHeight.toFixed(2)} m`;
  }
  function syncAll() {
    syncBodySliders();
    syncLegSliders();
    syncArmSliders();
    syncButtons();
    syncHeadSliders();
    els['tgl-auto'].checked = state.autonomous;
    els['tgl-debug'].checked = state.showDebug;
    els['tgl-wireframe'].checked = state.showWireframe;
    els['tgl-cones'].checked = state.showSensorCones;
    els['tgl-lidar'].checked = state.sensors.lidar;
    els['tgl-thermal'].checked = state.sensors.thermal;
    els['tgl-light'].checked = state.sensors.searchLight;
    els['tgl-drone-feed'].checked = state.drone.cameraFeed;
    els['in-walk-speed'].value = Math.round(state.robot.walkSpeed * 100);
    els['in-step-height'].value = Math.round(state.robot.stepHeight * 100);
    out('in-walk-speed').textContent = `${Math.round(state.robot.walkSpeed * 100)}%`;
    out('in-step-height').textContent = `${Math.round(state.robot.stepHeight * 100)}%`;
    els['in-drone-radius'].value = state.drone.orbitRadius;
    out('in-drone-radius').textContent = `${state.drone.orbitRadius.toFixed(1)} m`;
  }

  function on(id, event, fn) { els[id].addEventListener(event, fn); }
  // Mechanische Eingaben sind bei abgeschaltetem System gesperrt: Das System
  // meldet „abgeschaltet“ und die Regler werden auf den Zustand zurückgesetzt,
  // statt Körper/Beine/Arm/Kopf trotz Not-Aus zu bewegen.
  const live = (what) => {
    if (state.powered) return true;
    addLog(state, `System abgeschaltet – ${what} nicht möglich`, 'warn');
    syncAll();
    return false;
  };
  const slider = (id, fn, guarded = false) => on(id, 'input', (e) => {
    if (guarded && !live('Verstellung')) return;
    fn(parseFloat(e.target.value));
    syncAll();
  });
  const toggle = (id, fn, guarded = false) => on(id, 'change', (e) => {
    if (guarded && !live('Schalter')) return;
    fn(e.target.checked);
    syncAll();
  });

  // Sektion 1
  on('btn-reset', 'click', () => { refs.onReset(); syncAll(); });
  on('btn-zero', 'click', () => { if (!live('Zero Pose')) return; zeroPose(state); addLog(state, 'Zero Pose – Körperlage neutral, Beine zurückgesetzt'); syncAll(); });
  on('btn-emergency', 'click', () => { emergencyShutdown(state, refs.drone); syncAll(); });
  on('btn-reboot', 'click', () => { rebootSystems(state); syncAll(); });
  on('btn-stabilize', 'click', () => { if (!live('Auto Stabilize')) return; stabilize(state, { env: refs.env }); syncAll(); });
  toggle('tgl-auto', (v) => { state.autonomous = v; addLog(state, v ? 'Autonomous Mode aktiviert – Roboter läuft selbstständig' : 'Autonomous Mode deaktiviert'); }, true);
  toggle('tgl-debug', (v) => { state.showDebug = v; addLog(state, v ? 'Debug Frames sichtbar' : 'Debug Frames ausgeblendet'); });
  toggle('tgl-wireframe', (v) => { state.showWireframe = v; refs.materials.setWireframe(v); addLog(state, v ? 'Wireframe aktiviert' : 'Wireframe deaktiviert'); });
  toggle('tgl-cones', (v) => { state.showSensorCones = v; });

  // Sektion 2
  slider('in-body-height', (v) => { state.body.height = v; }, true);
  slider('in-body-yaw', (v) => { state.body.yaw = v; }, true);
  slider('in-body-pitch', (v) => { state.body.pitch = v; }, true);
  slider('in-body-roll', (v) => { state.body.roll = v; }, true);
  for (const [id, pose, label] of [
    ['btn-pose-low', POSES.low, 'Low Crawl Pose'],
    ['btn-pose-high', POSES.high, 'High Clearance Pose'],
    ['btn-pose-stable', POSES.stable, 'Stable Rescue Pose'],
  ]) {
    on(id, 'click', () => { if (!live(label)) return; applyPose(state, pose); addLog(state, `${label} aktiv`); syncAll(); });
  }

  // Sektion 3
  const setLoco = (loco, label) => () => {
    if (loco !== 'idle' && !live('Fortbewegung')) return;
    state.robot.locomotion = loco;
    state.robot.walking = loco !== 'idle';
    if (loco !== 'climb') state.robot.climbT = -1;
    addLog(state, label);
    syncAll();
  };
  on('btn-walk-start', 'click', setLoco('walk', 'Walk Cycle gestartet – Tripod-Gang aktiv'));
  on('btn-walk-stop', 'click', setLoco('idle', 'Walk Cycle gestoppt'));
  on('btn-crawl', 'click', () => { if (!live('Crawl Forward')) return; applyPose(state, POSES.low); setLoco('crawl', 'Crawl Forward – Kriechen in niedriger Pose')(); });
  on('btn-rotate', 'click', setLoco('rotate', 'Rotate In Place – Drehung auf der Stelle'));
  on('btn-climb', 'click', () => { if (!live('Obstacle Climb Demo')) return; startClimbDemo(state); syncAll(); });
  // Tempo- und Schritthöhen-Regler (waren ohne Verdrahtung: Thumb bewegte sich,
  // an der Simulation änderte sich nichts). Prozent → Anteil 0..1.
  slider('in-walk-speed', (v) => { state.robot.walkSpeed = v / 100; }, true);
  slider('in-step-height', (v) => { state.robot.stepHeight = v / 100; }, true);

  // Sektion 4
  on('sel-leg', 'change', (e) => {
    state.selectedLeg = e.target.value;
    addLog(state, `Bein ${state.selectedLeg} ausgewählt`);
    syncLegSliders();
  });
  for (const [id, key] of [['in-leg-hip', 'hip'], ['in-leg-knee', 'knee'], ['in-leg-ankle', 'ankle']]) {
    slider(id, (v) => {
      const leg = state.legs[state.selectedLeg];
      leg.manual = true;
      leg[key] = v;
    }, true);
  }
  on('btn-leg-lift', 'click', () => {
    if (!live('Lift Foot')) return;
    const leg = state.legs[state.selectedLeg];
    leg.lifted = true; leg.manual = false;
    addLog(state, `Bein ${state.selectedLeg}: Fuß angehoben`);
    syncAll();
  });
  on('btn-leg-plant', 'click', () => {
    if (!live('Plant Foot')) return;
    const leg = state.legs[state.selectedLeg];
    leg.lifted = false; leg.manual = false;
    addLog(state, `Bein ${state.selectedLeg}: Fuß gepflanzt`);
    syncAll();
  });
  on('btn-leg-reset', 'click', () => {
    if (!live('Reset Leg')) return;
    const leg = state.legs[state.selectedLeg];
    leg.manual = false; leg.lifted = false;
    Object.assign(leg, LEG_DEFAULTS);
    addLog(state, `Bein ${state.selectedLeg} zurückgesetzt`);
    syncAll();
  });

  // Sektion 5
  slider('in-arm-shoulder', (v) => { state.arm.shoulder = v; }, true);
  slider('in-arm-elbow', (v) => { state.arm.elbow = v; }, true);
  slider('in-arm-wrist', (v) => { state.arm.wrist = v; }, true);
  on('btn-claw-open', 'click', () => { if (!live('Klaue')) return; state.arm.clawTarget = 1; addLog(state, 'Klaue geöffnet'); syncArmSliders(); });
  on('btn-claw-close', 'click', () => { if (!live('Klaue')) return; state.arm.clawTarget = 0; if (state.arm.grabbed) { /* hält das Stück bis Release */ } addLog(state, 'Klaue geschlossen'); syncArmSliders(); });
  on('btn-grab', 'click', () => { if (prepareGrab(state, refs.debris, refs.body)) addLog(state, 'Grab Debris Demo gestartet'); else if (!state.powered) addLog(state, 'Grab Debris Demo gesperrt – System ist abgeschaltet', 'warn'); syncArmSliders(); });
  on('btn-release', 'click', () => {
    if (!live('Release Debris')) return;
    if (state.arm.grabbed || state.arm.grabDemo >= 0) {
      state.arm.grabbed = false;
      state.arm.grabDemo = -1;
      state.arm.clawTarget = 1;
      // Höhe nicht anfassen: das Stück fällt in main.js unter Schwerkraft zu Boden.
      addLog(state, 'Trümmerstück losgelassen');
    } else {
      state.arm.clawTarget = 1;
      addLog(state, 'Klaue geöffnet (nichts gegriffen)');
    }
    syncArmSliders();
  });

  // Sektion 6
  slider('in-head-yaw', (v) => { state.sensors.headYaw = v; }, true);
  slider('in-head-pitch', (v) => { state.sensors.headPitch = v; }, true);
  slider('in-mast', (v) => { state.sensors.mastHeight = v; }, true);
  toggle('tgl-lidar', (v) => { state.sensors.lidar = v; addLog(state, v ? 'Lidar sweep started' : 'Lidar deaktiviert'); }, true);
  toggle('tgl-thermal', (v) => { state.sensors.thermal = v; addLog(state, v ? 'Thermal Scan aktiv – Wärmezeichen werden gesucht' : 'Thermal Scan deaktiviert'); }, true);
  toggle('tgl-light', (v) => { state.sensors.searchLight = v; addLog(state, v ? 'Search Light eingeschaltet' : 'Search Light ausgeschaltet'); }, true);
  on('btn-scan', 'click', () => { if (!live('Survivor Scan')) return; startSurvivorScan(state); syncAll(); });
  on('btn-mark', 'click', () => {
    if (!live('Mark Target')) return;
    state.sensors.targetMarked = !state.sensors.targetMarked;
    addLog(state, state.sensors.targetMarked ? 'Target marked – Wärmeziel markiert' : 'Zielmarkierung entfernt');
    syncAll();
  });

  // Sektion 7
  on('btn-drone-launch', 'click', () => {
    if (refs.drone && refs.drone.launch(state)) addLog(state, 'Drone launched');
    else addLog(state, 'Drohne kann nicht starten (nicht angedockt oder System aus)', 'warn');
  });
  on('btn-drone-recall', 'click', () => {
    if (refs.drone && refs.drone.recall(state)) addLog(state, 'Drone recall – Rückkehr zum Dock');
    else addLog(state, 'Drohne ist bereits angedockt');
  });
  toggle('tgl-drone-feed', (v) => { state.drone.cameraFeed = v; addLog(state, v ? 'Drone Camera Feed aktiv' : 'Drone Camera Feed deaktiviert'); }, true);
  slider('in-drone-radius', (v) => { state.drone.orbitRadius = v; }, true);

  // Sektion 8
  for (const b of missionBtns) {
    b.addEventListener('click', () => {
      if (!live(`Mission ${b.dataset.mission}`)) return;
      applyMission(state, b.dataset.mission, { env: refs.env, debris: refs.debris, body: refs.body });
      syncAll();
    });
  }

  // Schnell-Demos in der Top-Bar (dieselben 5 Wow-Momente, ohne Suchen)
  on('quick-walk', 'click', () => { setLoco('walk', 'Tripod Walk gestartet')(); });
  on('quick-scan', 'click', () => {
    if (!live('Lidar/Thermal Scan')) return;
    state.sensors.lidar = true; state.sensors.thermal = true; state.sensors.searchLight = true;
    addLog(state, 'Lidar / Thermal Scan – Sensoren aktiv');
    syncAll();
  });
  on('quick-grab', 'click', () => { if (prepareGrab(state, refs.debris, refs.body)) addLog(state, 'Grab Debris Demo gestartet'); else if (!state.powered) addLog(state, 'Grab Debris Demo gesperrt – System ist abgeschaltet', 'warn'); syncArmSliders(); });
  on('quick-drone', 'click', () => {
    if (refs.drone && refs.drone.launch(state)) addLog(state, 'Drone launched');
    else addLog(state, 'Drohne ist bereits unterwegs oder angedockt', 'warn');
  });
  on('quick-failure', 'click', () => { if (!live('Failure Test')) return; applyMission(state, 'System Failure Test', { env: refs.env }); syncAll(); });

  syncAll();
  return { syncAll, syncArmSliders, syncButtons, syncLegSliders, syncHeadSliders };
}
