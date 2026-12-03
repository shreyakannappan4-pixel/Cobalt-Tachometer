const canvas = document.querySelector("#game-canvas");
const startScreen = document.querySelector("#start-screen");
const gameScreen = document.querySelector("#game-screen");
const startButton = document.querySelector("#start-button");
const rpmDisplay = document.querySelector("#rpm-display");
const objectiveStatus = document.querySelector("#objective-status");
const safeDurationLabel = document.querySelector("#safe-duration-label");
const safeDurationProgress = document.querySelector("#safe-duration-progress");
const redlineWarning = document.querySelector("#redline-warning");
const oreTremorWarning = document.querySelector("#ore-tremor-warning");
const gameOverPanel = document.querySelector("#game-over-panel");
const gameOverKicker = document.querySelector("#game-over-kicker");
const gameOverTitle = document.querySelector("#game-over-title");
const gameOverReason = document.querySelector("#game-over-reason");
const gameOverReading = document.querySelector("#game-over-reading");
const restartButton = document.querySelector("#restart-button");
const continueButton = document.querySelector("#continue-button");
const levelNumberDisplay = document.querySelector("#level-number");
const levelNameDisplay = document.querySelector("#level-name");
const objectiveDescription = document.querySelector("#objective-description");
const controlsInstruction = document.querySelector(
  "#controls-instruction span",
);
const gaugeInstruction = document.querySelector("#gauge-instruction span");
const governorControls = document.querySelector("#governor-controls");
const selectedGovernorDisplay = document.querySelector("#selected-governor-display");
const decreaseTargetButton = document.querySelector("#decrease-target-button");
const increaseTargetButton = document.querySelector("#increase-target-button");

if (
  !canvas ||
  !startScreen ||
  !gameScreen ||
  !startButton ||
  !rpmDisplay ||
  !objectiveStatus ||
  !safeDurationLabel ||
  !safeDurationProgress ||
  !redlineWarning ||
  !oreTremorWarning ||
  !gameOverPanel ||
  !gameOverKicker ||
  !gameOverTitle ||
  !gameOverReason ||
  !gameOverReading ||
  !restartButton ||
  !continueButton ||
  !levelNumberDisplay ||
  !levelNameDisplay ||
  !objectiveDescription ||
  !controlsInstruction ||
  !gaugeInstruction ||
  !governorControls ||
  !selectedGovernorDisplay ||
  !decreaseTargetButton ||
  !increaseTargetButton
) {
  throw new Error("The game screen or canvas could not be found.");
}

const context = canvas.getContext("2d");

if (!context) {
  throw new Error("A 2D canvas context is not available in this browser.");
}

const LOGICAL_WIDTH = 960;
const LOGICAL_HEIGHT = 600;
const LEVEL_ONE_CONFIG = Object.freeze({
  number: 1,
  name: "GOVERNOR TRAINING",
  objectiveDescription:
    "Keep both coupled flywheels below their redline limits for 5 continuous seconds.",
  controlsInstruction:
    "Select Flywheel A or B with its button or Left/Right (A/D). Adjust the target by 10 RPM with -/+ or Up/Down (W/S).",
  gaugeInstruction:
    "Green is safe, amber is warning, and red is redline. A starts at its redline target: lower it, then keep both wheels safe for 5 seconds.",
  initialGovernorTargets: Object.freeze([240, 243]),
  safeDurationSeconds: 5,
  targetResponseRate: 1.3,
  shaftCouplingRate: 2.6,
  reboundRpmKickFactor: 0,
  maximumReboundRpmKick: 0,
  magneticOreTremorsEnabled: false,
  magneticOreTremor: null,
});
const LEVEL_TWO_CONFIG = Object.freeze({
  number: 2,
  name: "TRIAD CONTROL",
  objectiveDescription:
    "Keep all three coupled flywheels below their redline limits for 7 continuous seconds.",
  controlsInstruction:
    "Select Flywheel A, B, or C with its button or Left/Right (A/D). Adjust the target by 10 RPM with -/+ or Up/Down (W/S).",
  gaugeInstruction:
    "Green is safe, amber is warning, and red is redline. Lower outer targets A and C by 20 RPM each before coupled speeds reach redline; angled rebounds send speed pulses through the shaft network.",
  initialGovernorTargets: Object.freeze([250, 280, 250]),
  safeDurationSeconds: 7,
  targetResponseRate: 1.3,
  shaftCouplingRate: 2.6,
  reboundRpmKickFactor: 0.06,
  maximumReboundRpmKick: 5,
  magneticOreTremorsEnabled: true,
  magneticOreTremor: Object.freeze({
    firstAtSeconds: 4,
    intervalSeconds: 12,
    warningSeconds: 3,
    durationSeconds: 1.25,
    recoverySeconds: 1.5,
    impulseSpeed: 20,
    acceleration: 52,
    frequencyRadiansPerSecond: Math.PI * 3,
    rpmImpulse: 1,
    recoveryDampingPerSecond: 0.7,
    fieldLocations: Object.freeze([
      Object.freeze({ x: 340, y: 505 }),
      Object.freeze({ x: 620, y: 505 }),
    ]),
    directions: Object.freeze([
      Object.freeze({ x: -0.8, y: 0.6 }),
      Object.freeze({ x: 0.7, y: -0.7 }),
      Object.freeze({ x: 0.8, y: 0.6 }),
    ]),
  }),
});
const KEY_MAPPINGS = Object.freeze({
  ArrowLeft: "moveLeft",
  KeyA: "moveLeft",
  ArrowRight: "moveRight",
  KeyD: "moveRight",
  ArrowUp: "moveUp",
  KeyW: "moveUp",
  ArrowDown: "moveDown",
  KeyS: "moveDown",
  Space: "confirm",
  Enter: "confirm",
  Escape: "cancel",
});
const inputState = {
  keysDown: new Set(),
  actionsDown: new Set(),
  pointer: {
    x: 0,
    y: 0,
    isDown: false,
    clickCount: 0,
  },
};

class Governor {
  constructor({ targetRpm, warningRpm, redlineRpm, dialMaxRpm }) {
    this.targetRpm = targetRpm;
    this.warningRpm = warningRpm;
    this.redlineRpm = redlineRpm;
    this.dialMaxRpm = dialMaxRpm;
  }
}

class AngledBumper {
  constructor({ id, position, length, angle, thickness, visual }) {
    this.id = id;
    this.position = { ...position };
    this.length = length;
    this.angle = angle;
    this.thickness = thickness;
    this.visual = { ...visual };
  }

  get centerlineEndpoints() {
    const halfLength = this.length / 2;
    const halfX = Math.cos(this.angle) * halfLength;
    const halfY = Math.sin(this.angle) * halfLength;

    return {
      start: {
        x: this.position.x - halfX,
        y: this.position.y - halfY,
      },
      end: {
        x: this.position.x + halfX,
        y: this.position.y + halfY,
      },
    };
  }

  get collisionSurfaceEndpoints() {
    const { start, end } = this.centerlineEndpoints;
    const offsetX = Math.sin(this.angle) * this.thickness / 2;
    const offsetY = -Math.cos(this.angle) * this.thickness / 2;

    return {
      start: {
        x: start.x + offsetX,
        y: start.y + offsetY,
      },
      end: {
        x: end.x + offsetX,
        y: end.y + offsetY,
      },
    };
  }
}

class Flywheel {
  constructor({ id, position, velocity, radius, currentRpm, governor, visual }) {
    this.id = id;
    this.position = { ...position };
    this.velocity = { ...velocity };
    this.radius = radius;
    this.currentRpm = currentRpm;
    this.governor = governor;
    this.visual = { ...visual };
    this.activeBumperContacts = new Set();
    this.bumperCollisionCount = 0;
  }

  get targetRpm() {
    return this.governor.targetRpm;
  }

  set targetRpm(rpm) {
    const safeRpm = Number.isFinite(rpm) ? rpm : 0;
    this.governor.targetRpm = Math.max(
      0,
      Math.min(this.governor.redlineRpm, safeRpm),
    );
  }
}

const levelOneFlywheels = [
  new Flywheel({
    id: "flywheel-a",
    position: { x: 300, y: 340 },
    velocity: { x: 68, y: -18 },
    radius: 112,
    currentRpm: 0,
    governor: new Governor({
      targetRpm: LEVEL_ONE_CONFIG.initialGovernorTargets[0],
      warningRpm: 216,
      redlineRpm: 240,
      dialMaxRpm: 300,
    }),
    visual: {
      label: "FLYWHEEL A",
      face: "#10243a",
      rim: "#5ba9ed",
      innerRim: "#2d618f",
      spoke: "#426a8d",
      hub: "#244a6d",
      hubHighlight: "#9bd5ff",
      indicator: "#9fe1ff",
      indicatorAngle: -Math.PI / 3,
      glow: "rgba(70, 155, 225, 0.25)",
    },
  }),
  new Flywheel({
    id: "flywheel-b",
    position: { x: 660, y: 340 },
    velocity: { x: -68, y: 18 },
    radius: 112,
    currentRpm: 0,
    governor: new Governor({
      targetRpm: LEVEL_ONE_CONFIG.initialGovernorTargets[1],
      warningRpm: 243,
      redlineRpm: 270,
      dialMaxRpm: 300,
    }),
    visual: {
      label: "FLYWHEEL B",
      face: "#2a1c20",
      rim: "#e49a65",
      innerRim: "#8c583e",
      spoke: "#805846",
      hub: "#69442f",
      hubHighlight: "#ffd1a4",
      indicator: "#ffe0bb",
      indicatorAngle: Math.PI / 3,
      glow: "rgba(223, 132, 78, 0.22)",
    },
  }),
];
const levelOneInitialFlywheelStates = levelOneFlywheels.map((flywheel) => ({
  position: { ...flywheel.position },
  velocity: { ...flywheel.velocity },
  currentRpm: flywheel.currentRpm,
  targetRpm: flywheel.targetRpm,
  indicatorAngle: flywheel.visual.indicatorAngle,
}));
const levelOneBumpers = [
  new AngledBumper({
    id: "upper-deflector",
    position: { x: 480, y: 260 },
    length: 128,
    angle: -Math.PI / 6,
    thickness: 20,
    visual: {
      body: ["#b8c6d2", "#718496", "#344759"],
      outline: "#172a3b",
      highlight: "#e5eef5",
      collisionBoundary: "#f0c66c",
      fastener: "#d2dce4",
      shadow: "rgba(3, 10, 18, 0.55)",
    },
  }),
  new AngledBumper({
    id: "lower-deflector",
    position: { x: 480, y: 420 },
    length: 128,
    angle: Math.PI / 6,
    thickness: 20,
    visual: {
      body: ["#d0b38c", "#8d7559", "#493b32"],
      outline: "#2b211d",
      highlight: "#f1dfc5",
      collisionBoundary: "#f0c66c",
      fastener: "#ead6b8",
      shadow: "rgba(3, 10, 18, 0.55)",
    },
  }),
];
const levelTwoFlywheels = [
  new Flywheel({
    id: "flywheel-a",
    position: { x: 190, y: 340 },
    velocity: { x: 52, y: -26 },
    radius: 90,
    currentRpm: 0,
    governor: new Governor({
      targetRpm: LEVEL_TWO_CONFIG.initialGovernorTargets[0],
      warningRpm: 225,
      redlineRpm: 250,
      dialMaxRpm: 320,
    }),
    visual: {
      label: "FLYWHEEL A",
      face: "#10243a",
      rim: "#5ba9ed",
      innerRim: "#2d618f",
      spoke: "#426a8d",
      hub: "#244a6d",
      hubHighlight: "#9bd5ff",
      indicator: "#9fe1ff",
      indicatorAngle: -Math.PI / 3,
      glow: "rgba(70, 155, 225, 0.25)",
    },
  }),
  new Flywheel({
    id: "flywheel-b",
    position: { x: 480, y: 340 },
    velocity: { x: 0, y: 55 },
    radius: 90,
    currentRpm: 0,
    governor: new Governor({
      targetRpm: LEVEL_TWO_CONFIG.initialGovernorTargets[1],
      warningRpm: 265,
      redlineRpm: 300,
      dialMaxRpm: 360,
    }),
    visual: {
      label: "FLYWHEEL B",
      face: "#2a1c20",
      rim: "#e49a65",
      innerRim: "#8c583e",
      spoke: "#805846",
      hub: "#69442f",
      hubHighlight: "#ffd1a4",
      indicator: "#ffe0bb",
      indicatorAngle: Math.PI / 3,
      glow: "rgba(223, 132, 78, 0.22)",
    },
  }),
  new Flywheel({
    id: "flywheel-c",
    position: { x: 770, y: 340 },
    velocity: { x: -52, y: -26 },
    radius: 90,
    currentRpm: 0,
    governor: new Governor({
      targetRpm: LEVEL_TWO_CONFIG.initialGovernorTargets[2],
      warningRpm: 225,
      redlineRpm: 250,
      dialMaxRpm: 320,
    }),
    visual: {
      label: "FLYWHEEL C",
      face: "#172d2b",
      rim: "#71d0b1",
      innerRim: "#397d69",
      spoke: "#4b8d7a",
      hub: "#285b4c",
      hubHighlight: "#b1f1dc",
      indicator: "#bdffe8",
      indicatorAngle: -Math.PI / 3,
      glow: "rgba(89, 205, 164, 0.24)",
    },
  }),
];
function captureInitialFlywheelStates(wheels) {
  return wheels.map((flywheel) => ({
    position: { ...flywheel.position },
    velocity: { ...flywheel.velocity },
    currentRpm: flywheel.currentRpm,
    targetRpm: flywheel.targetRpm,
    indicatorAngle: flywheel.visual.indicatorAngle,
  }));
}

const levelTwoInitialFlywheelStates =
  captureInitialFlywheelStates(levelTwoFlywheels);
const levelTwoBumperVisual = {
  body: ["#b8c6d2", "#718496", "#344759"],
  outline: "#172a3b",
  highlight: "#e5eef5",
  collisionBoundary: "#f0c66c",
  fastener: "#d2dce4",
  shadow: "rgba(3, 10, 18, 0.55)",
};
const levelTwoBumpers = [
  new AngledBumper({
    id: "left-upper-deflector",
    position: { x: 340, y: 250 },
    length: 140,
    angle: -Math.PI / 6,
    thickness: 18,
    visual: levelTwoBumperVisual,
  }),
  new AngledBumper({
    id: "right-upper-deflector",
    position: { x: 620, y: 250 },
    length: 140,
    angle: Math.PI / 6,
    thickness: 18,
    visual: levelTwoBumperVisual,
  }),
  new AngledBumper({
    id: "center-lower-deflector",
    position: { x: 480, y: 515 },
    length: 160,
    angle: Math.PI / 6,
    thickness: 18,
    visual: levelTwoBumperVisual,
  }),
  new AngledBumper({
    id: "left-lower-return",
    position: { x: 165, y: 515 },
    length: 100,
    angle: -Math.PI / 6,
    thickness: 18,
    visual: levelTwoBumperVisual,
  }),
  new AngledBumper({
    id: "right-lower-return",
    position: { x: 795, y: 515 },
    length: 100,
    angle: Math.PI / 6,
    thickness: 18,
    visual: levelTwoBumperVisual,
  }),
];
const levelOneShaftConnections = [
  {
    start: levelOneFlywheels[0],
    end: levelOneFlywheels[1],
    thickness: 18,
    color: "#24394d",
    highlight: "#7291ac",
  },
];
const levelTwoShaftConnections = levelTwoFlywheels.slice(0, -1).map(
  (flywheel, index) => ({
    start: flywheel,
    end: levelTwoFlywheels[index + 1],
    thickness: 16,
    color: "#24394d",
    highlight: "#7291ac",
  }),
);
const LEVELS = [
  {
    config: LEVEL_ONE_CONFIG,
    flywheels: levelOneFlywheels,
    initialFlywheelStates: levelOneInitialFlywheelStates,
    angledBumpers: levelOneBumpers,
    shaftConnections: levelOneShaftConnections,
  },
  {
    config: LEVEL_TWO_CONFIG,
    flywheels: levelTwoFlywheels,
    initialFlywheelStates: levelTwoInitialFlywheelStates,
    angledBumpers: levelTwoBumpers,
    shaftConnections: levelTwoShaftConnections,
  },
];
const maximumFlywheelCount = Math.max(
  ...LEVELS.map((level) => level.flywheels.length),
);
const governorSelectButtons = Array.from(
  governorControls.querySelectorAll("[data-governor-select]"),
);
const governorTargetLabels = governorSelectButtons.map((button) =>
  button.querySelector(".governor-target-value"),
);
const governorThresholdLabels = governorSelectButtons.map((button) =>
  button.querySelector(".governor-thresholds"),
);
if (
  governorSelectButtons.length !== maximumFlywheelCount ||
  governorTargetLabels.some((label) => !label) ||
  governorThresholdLabels.some((label) => !label)
) {
  throw new Error("Governor controls do not match the available flywheels.");
}
let currentLevelIndex = 0;
let currentLevel = LEVELS[currentLevelIndex];
let flywheels = currentLevel.flywheels;
let initialFlywheelStates = currentLevel.initialFlywheelStates;
let angledBumpers = currentLevel.angledBumpers;
let shaftConnections = currentLevel.shaftConnections;
let levelTwoUnlocked = false;
const pressedActionsByCode = new Map();
const SIMULATION_CONFIG = {
  maximumRpm: 3000,
  governorStepRpm: 10,
};
const BUMPER_PHYSICS_CONFIG = {
  fixedTimeStep: 1 / 120,
  reboundFactor: 0.82,
  maximumLinearSpeed: 110,
  contactReleaseDistance: 2,
  separationSlop: 0.01,
  horizontalInset: 16,
  minimumCenterY: 320,
  bottomInset: 40,
};
let selectedGovernorIndex = 0;
let physicsAccumulator = 0;
let levelElapsedSeconds = 0;
let safeDurationElapsed = 0;
let lastMagneticOreTremorIndex = -1;
let gameOver = false;
let gameWon = false;
let redlineFailure = null;
let victoryResult = null;
let redrawFrame = null;
let gameLoopFrame = null;
let previousFrameTime = null;
let inputListenersRegistered = false;

canvas.width = LOGICAL_WIDTH;
canvas.height = LOGICAL_HEIGHT;

function drawBackground() {
  const background = context.createLinearGradient(
    0,
    0,
    0,
    LOGICAL_HEIGHT,
  );
  background.addColorStop(0, "#183a61");
  background.addColorStop(1, "#101c2b");
  context.fillStyle = background;
  context.fillRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);
}

function drawShaftConnections() {
  for (const shaft of shaftConnections) {
    context.save();
    context.lineCap = "round";
    context.strokeStyle = shaft.color;
    context.lineWidth = shaft.thickness;
    context.beginPath();
    context.moveTo(shaft.start.position.x, shaft.start.position.y);
    context.lineTo(shaft.end.position.x, shaft.end.position.y);
    context.stroke();

    context.strokeStyle = shaft.highlight;
    context.lineWidth = 2;
    context.beginPath();
    context.moveTo(shaft.start.position.x, shaft.start.position.y);
    context.lineTo(shaft.end.position.x, shaft.end.position.y);
    context.stroke();
    context.restore();
  }
}

function drawAngledBumper(bumper) {
  const { length, thickness, visual } = bumper;
  const halfLength = length / 2;
  const halfThickness = thickness / 2;

  context.save();
  context.translate(bumper.position.x, bumper.position.y);
  context.rotate(bumper.angle);
  const bodyGradient = context.createLinearGradient(
    0,
    -halfThickness,
    0,
    halfThickness,
  );
  bodyGradient.addColorStop(0, visual.body[0]);
  bodyGradient.addColorStop(0.48, visual.body[1]);
  bodyGradient.addColorStop(1, visual.body[2]);
  context.lineJoin = "round";
  context.shadowColor = visual.shadow;
  context.shadowBlur = 12;
  context.fillStyle = bodyGradient;
  context.strokeStyle = visual.outline;
  context.lineWidth = 3;
  context.fillRect(-halfLength, -halfThickness, length, thickness);
  context.strokeRect(-halfLength, -halfThickness, length, thickness);
  context.shadowBlur = 0;

  context.strokeStyle = visual.collisionBoundary;
  context.lineWidth = 4;
  context.beginPath();
  context.moveTo(-halfLength + 3, -halfThickness + 1);
  context.lineTo(halfLength - 3, -halfThickness + 1);
  context.stroke();

  context.strokeStyle = visual.highlight;
  context.lineWidth = 1;
  context.beginPath();
  context.moveTo(-halfLength + 8, -halfThickness / 2);
  context.lineTo(halfLength - 8, -halfThickness / 2);
  context.stroke();

  context.strokeStyle = visual.outline;
  context.lineWidth = 2;
  context.beginPath();
  context.moveTo(-halfLength + 3, halfThickness - 1);
  context.lineTo(halfLength - 3, halfThickness - 1);
  context.stroke();

  for (const fastenerX of [-halfLength + 11, halfLength - 11]) {
    context.fillStyle = visual.fastener;
    context.beginPath();
    context.arc(fastenerX, 0, 3.5, 0, Math.PI * 2);
    context.fill();
    context.strokeStyle = visual.outline;
    context.lineWidth = 1;
    context.stroke();
  }
  context.restore();
}

function drawAngledBumpers() {
  for (const bumper of angledBumpers) {
    drawAngledBumper(bumper);
  }
}

function drawOreTremorEffects() {
  if (gameScreen.hidden || gameOver || gameWon) {
    return;
  }

  const tremor = currentLevel.config.magneticOreTremor;
  const status = getOreTremorStatus(levelElapsedSeconds);
  if (!tremor || status.phase === "inactive" || status.phase === "disabled") {
    return;
  }

  const pulse = 0.55 + 0.45 * Math.sin(levelElapsedSeconds * 8);
  const active = status.phase === "active";
  const recovering = status.phase === "recovery";
  const color = active
    ? "#df82ff"
    : recovering
      ? "#8cc9ff"
      : "#65ddf2";
  for (const field of tremor.fieldLocations) {
    context.save();
    context.globalAlpha = active
      ? 0.65 + pulse * 0.25
      : recovering
        ? 0.2 + pulse * 0.25
        : 0.4 + pulse * 0.35;
    context.shadowColor = color;
    context.shadowBlur = active ? 28 : recovering ? 9 : 18;
    context.strokeStyle = color;
    context.lineWidth = active ? 3 : 2;
    context.setLineDash(active ? [] : recovering ? [2, 6] : [6, 5]);
    context.beginPath();
    context.arc(
      field.x,
      field.y,
      20 + pulse * (active ? 15 : recovering ? 4 : 8),
      0,
      Math.PI * 2,
    );
    context.stroke();
    context.setLineDash([]);

    if (active) {
      context.globalAlpha = 0.3 + pulse * 0.25;
      context.lineWidth = 2;
      context.beginPath();
      context.arc(field.x, field.y, 37 + pulse * 9, 0, Math.PI * 2);
      context.stroke();
    }

    const oreGradient = context.createLinearGradient(
      field.x - 9,
      field.y - 16,
      field.x + 9,
      field.y + 16,
    );
    oreGradient.addColorStop(0, "#fff0a8");
    oreGradient.addColorStop(0.45, color);
    oreGradient.addColorStop(
      1,
      active ? "#8f48c8" : recovering ? "#477e9e" : "#277b98",
    );
    context.fillStyle = oreGradient;
    context.beginPath();
    context.moveTo(field.x, field.y - 16);
    context.lineTo(field.x + 10, field.y - 2);
    context.lineTo(field.x + 6, field.y + 12);
    context.lineTo(field.x, field.y + 16);
    context.lineTo(field.x - 8, field.y + 5);
    context.lineTo(field.x - 10, field.y - 6);
    context.closePath();
    context.fill();
    context.restore();
  }

  const bannerText = active
    ? "ORE TREMOR ACTIVE - MOVEMENT UNSTABLE"
    : recovering
      ? "TREMOR RECOVERY - FLYWHEELS SETTLING"
      : `ORE WARNING - TREMOR IN ${Math.ceil(status.secondsUntil)}s`;
  context.save();
  context.fillStyle = active
    ? "rgba(56, 27, 73, 0.97)"
    : recovering
      ? "rgba(31, 57, 75, 0.94)"
      : "rgba(19, 57, 70, 0.96)";
  context.strokeStyle = color;
  context.lineWidth = active ? 3 : 2;
  context.shadowColor = color;
  context.shadowBlur = active ? 14 : 8;
  context.fillRect(300, 202, 360, 36);
  context.strokeRect(300, 202, 360, 36);
  context.shadowBlur = 0;
  context.fillStyle = "#fff3d4";
  context.font = '800 14px "Segoe UI", Arial, sans-serif';
  context.textAlign = "center";
  context.textBaseline = "middle";
  context.fillText(bannerText, LOGICAL_WIDTH / 2, 220, 340);
  context.restore();
}

function getFlywheelRpmStatus(flywheel) {
  if (flywheel.currentRpm >= flywheel.governor.redlineRpm) {
    return { level: "redline", color: "#ff5964" };
  }
  if (flywheel.currentRpm >= flywheel.governor.warningRpm) {
    return { level: "warning", color: "#ffd166" };
  }
  return { level: "normal", color: "#65d994" };
}

function drawFlywheel(flywheel) {
  const { x, y } = flywheel.position;
  const { radius, visual } = flywheel;
  const isSelected = flywheels[selectedGovernorIndex] === flywheel;
  const rpmStatus = getFlywheelRpmStatus(flywheel);

  context.save();
  context.shadowColor = visual.glow;
  context.shadowBlur = 18;
  context.fillStyle = visual.face;
  context.beginPath();
  context.arc(x, y, radius, 0, Math.PI * 2);
  context.fill();

  context.shadowBlur = 0;
  context.strokeStyle = visual.rim;
  context.lineWidth = 10;
  context.stroke();

  const pulseFrequency = rpmStatus.level === "redline" ? 9 : 3.5;
  const statePulse =
    0.5 + 0.5 * Math.sin(levelElapsedSeconds * pulseFrequency);
  context.globalAlpha = rpmStatus.level === "normal"
    ? 0.68
    : 0.55 + statePulse * 0.45;
  context.shadowColor = rpmStatus.color;
  context.shadowBlur = rpmStatus.level === "normal"
    ? 5
    : rpmStatus.level === "redline"
      ? 20
      : 12;
  context.strokeStyle = rpmStatus.color;
  context.lineWidth = rpmStatus.level === "normal"
    ? 2
    : rpmStatus.level === "redline"
      ? 4
      : 3;
  const stateRingRadius = radius + 14 + (
    rpmStatus.level === "redline"
      ? statePulse * 3
      : rpmStatus.level === "warning"
        ? statePulse
        : 0
  );
  context.beginPath();
  context.arc(x, y, stateRingRadius, 0, Math.PI * 2);
  context.stroke();
  context.globalAlpha = 1;
  context.shadowBlur = 0;

  if (isSelected) {
    context.shadowColor = "rgba(111, 218, 255, 0.72)";
    context.shadowBlur = 14;
    context.strokeStyle = "#8bdcff";
    context.lineWidth = 3;
    context.beginPath();
    context.arc(x, y, radius + 8, 0, Math.PI * 2);
    context.stroke();
    context.shadowBlur = 0;
  }

  context.strokeStyle = visual.innerRim;
  context.lineWidth = 3;
  context.beginPath();
  context.arc(x, y, radius * 0.82, 0, Math.PI * 2);
  context.stroke();

  context.strokeStyle = visual.spoke;
  context.lineWidth = 7;
  context.lineCap = "round";
  for (let spoke = 0; spoke < 6; spoke += 1) {
    const angle = spoke * Math.PI / 3;
    context.beginPath();
    context.moveTo(
      x + Math.cos(angle) * radius * 0.27,
      y + Math.sin(angle) * radius * 0.27,
    );
    context.lineTo(
      x + Math.cos(angle) * radius * 0.72,
      y + Math.sin(angle) * radius * 0.72,
    );
    context.stroke();
  }

  const indicatorX =
    x + Math.cos(visual.indicatorAngle) * radius * 0.68;
  const indicatorY =
    y + Math.sin(visual.indicatorAngle) * radius * 0.68;
  context.strokeStyle = visual.indicator;
  context.lineWidth = 5;
  context.beginPath();
  context.moveTo(x, y);
  context.lineTo(indicatorX, indicatorY);
  context.stroke();
  context.fillStyle = visual.indicator;
  context.beginPath();
  context.arc(indicatorX, indicatorY, 8, 0, Math.PI * 2);
  context.fill();

  context.fillStyle = visual.hub;
  context.beginPath();
  context.arc(x, y, radius * 0.24, 0, Math.PI * 2);
  context.fill();
  context.strokeStyle = visual.hubHighlight;
  context.lineWidth = 3;
  context.stroke();
  context.fillStyle = visual.hubHighlight;
  context.beginPath();
  context.arc(x, y, radius * 0.07, 0, Math.PI * 2);
  context.fill();

  context.fillStyle = "#d6e5f2";
  context.font = '700 15px "Segoe UI", Arial, sans-serif';
  context.textAlign = "center";
  context.textBaseline = "top";
  context.fillText(visual.label, x, y + radius + 24);
  context.restore();
}

function drawTachometer(flywheel) {
  const { x } = flywheel.position;
  const centerY = 95;
  const radius = 70;
  const startAngle = Math.PI * 3 / 4;
  const sweepAngle = Math.PI * 3 / 2;
  const { governor, currentRpm, visual } = flywheel;
  const scaleMaximum = governor.dialMaxRpm;
  const warningRatio = Math.min(1, governor.warningRpm / scaleMaximum);
  const redlineRatio = Math.min(1, governor.redlineRpm / scaleMaximum);
  const currentRatio = Math.max(
    0,
    Math.min(1, currentRpm / scaleMaximum),
  );
  const endAngle = startAngle + sweepAngle;
  const warningAngle = startAngle + warningRatio * sweepAngle;
  const redlineAngle = startAngle + redlineRatio * sweepAngle;
  const needleAngle = startAngle + currentRatio * sweepAngle;
  const isSelected = flywheels[selectedGovernorIndex] === flywheel;
  const rpmStatus = getFlywheelRpmStatus(flywheel);
  const isAtRedline = rpmStatus.level === "redline";
  const isApproachingRedline = rpmStatus.level === "warning";
  const rpmStatusColor = rpmStatus.color;
  const selectedColor = "#8bdcff";
  const dialOutlineColor = rpmStatus.level !== "normal"
    ? rpmStatusColor
    : isSelected
      ? selectedColor
      : visual.innerRim;
  const dialOutlineGlow = isAtRedline
    ? "rgba(255, 89, 100, 0.82)"
    : isApproachingRedline
      ? "rgba(255, 209, 102, 0.78)"
      : isSelected
        ? "rgba(111, 218, 255, 0.62)"
        : "transparent";
  const statusPulse = 0.65 + 0.35 * Math.sin(
    levelElapsedSeconds * (isAtRedline ? 9 : 3.5),
  );

  context.save();
  context.fillStyle = "rgba(8, 18, 30, 0.96)";
  context.beginPath();
  context.arc(x, centerY, radius, 0, Math.PI * 2);
  context.fill();

  context.strokeStyle = dialOutlineColor;
  context.lineWidth = isSelected ? 4 : 2;
  context.shadowColor = dialOutlineGlow;
  context.shadowBlur =
    isAtRedline || isApproachingRedline || isSelected ? 10 : 0;
  context.globalAlpha = isAtRedline || isApproachingRedline
    ? statusPulse
    : 1;
  context.stroke();
  context.globalAlpha = 1;
  context.shadowBlur = 0;

  context.lineCap = "round";
  context.strokeStyle = "#52677b";
  context.lineWidth = 7;
  context.beginPath();
  context.arc(x, centerY, radius - 8, startAngle, endAngle);
  context.stroke();

  context.strokeStyle = "#4da878";
  context.beginPath();
  context.arc(x, centerY, radius - 8, startAngle, warningAngle);
  context.stroke();

  context.strokeStyle = "#e9a43e";
  context.beginPath();
  context.arc(x, centerY, radius - 8, warningAngle, redlineAngle);
  context.stroke();

  context.strokeStyle = "#e95e5e";
  context.beginPath();
  context.arc(x, centerY, radius - 8, redlineAngle, endAngle);
  context.stroke();

  for (const threshold of [
    { angle: warningAngle, color: "#ffd166" },
    { angle: redlineAngle, color: "#ff5964" },
  ]) {
    context.strokeStyle = threshold.color;
    context.lineWidth = 3;
    context.beginPath();
    context.moveTo(
      x + Math.cos(threshold.angle) * (radius - 19),
      centerY + Math.sin(threshold.angle) * (radius - 19),
    );
    context.lineTo(
      x + Math.cos(threshold.angle) * (radius - 2),
      centerY + Math.sin(threshold.angle) * (radius - 2),
    );
    context.stroke();
  }

  for (let tick = 0; tick <= 10; tick += 1) {
    const ratio = tick / 10;
    const angle = startAngle + ratio * sweepAngle;
    const innerRadius = radius - (tick % 2 === 0 ? 17 : 13);
    const outerRadius = radius - 5;
    context.strokeStyle = ratio >= redlineRatio
      ? "#ff7770"
      : ratio >= warningRatio
        ? "#ffb84d"
        : "#c2d4e5";
    context.lineWidth = tick % 2 === 0 ? 2 : 1;
    context.beginPath();
    context.moveTo(
      x + Math.cos(angle) * innerRadius,
      centerY + Math.sin(angle) * innerRadius,
    );
    context.lineTo(
      x + Math.cos(angle) * outerRadius,
      centerY + Math.sin(angle) * outerRadius,
    );
    context.stroke();
  }

  const needleLength = radius - 23;
  context.strokeStyle = rpmStatusColor;
  context.lineWidth = isAtRedline ? 4 : 3;
  context.shadowColor = isAtRedline || isApproachingRedline
    ? dialOutlineGlow
    : "transparent";
  context.shadowBlur = isAtRedline ? 9 : isApproachingRedline ? 5 : 0;
  context.beginPath();
  context.moveTo(x, centerY);
  context.lineTo(
    x + Math.cos(needleAngle) * needleLength,
    centerY + Math.sin(needleAngle) * needleLength,
  );
  context.stroke();
  context.shadowBlur = 0;

  context.fillStyle = visual.hubHighlight;
  context.beginPath();
  context.arc(x, centerY, 4, 0, Math.PI * 2);
  context.fill();

  context.textAlign = "center";
  context.textBaseline = "middle";
  context.fillStyle = "#d6e5f2";
  context.font = '700 10px "Segoe UI", Arial, sans-serif';
  context.fillText(visual.label, x, centerY - radius - 10);
  context.fillStyle = rpmStatusColor;
  context.font = '700 26px "Segoe UI", Arial, sans-serif';
  context.fillText(
    Math.round(currentRpm).toString().padStart(3, "0"),
    x,
    centerY + 13,
  );
  context.fillStyle = "#91a9c2";
  context.font = '700 12px "Segoe UI", Arial, sans-serif';
  context.fillText("RPM", x, centerY + 29);
  context.fillStyle = "#ff7770";
  context.font = '700 11px "Segoe UI", Arial, sans-serif';
  context.fillText(
    `REDLINE ${governor.redlineRpm}`,
    x,
    centerY + radius + 6,
  );
  context.fillStyle = "#ffb84d";
  context.fillText(
    `WARN ${governor.warningRpm}`,
    x,
    centerY + radius + 19,
  );
  context.fillStyle = isSelected ? "#ffdf97" : "#b7c8dc";
  context.font = '700 12px "Segoe UI", Arial, sans-serif';
  context.fillText(
    `TARGET ${governor.targetRpm} RPM`,
    x,
    centerY + radius + 33,
  );
  context.restore();
}

function drawGameScene() {
  drawBackground();
  drawShaftConnections();
  if (!gameScreen.hidden) {
    drawAngledBumpers();
  }
  drawOreTremorEffects();
  for (const flywheel of flywheels) {
    drawFlywheel(flywheel);
    drawTachometer(flywheel);
  }
  renderHudReadings();
}

function renderHudReadings() {
  const averageRpm =
    flywheels.reduce((total, flywheel) => total + flywheel.currentRpm, 0) /
    flywheels.length;
  rpmDisplay.textContent = String(Math.round(averageRpm)).padStart(3, "0");
}

function renderLevelPresentation() {
  const { config } = currentLevel;
  levelNumberDisplay.textContent = `LEVEL ${config.number}`;
  levelNameDisplay.textContent = config.name;
  objectiveDescription.textContent = config.objectiveDescription;
  controlsInstruction.textContent = config.controlsInstruction;
  gaugeInstruction.textContent = config.gaugeInstruction;
  objectiveStatus.setAttribute(
    "aria-label",
    `Level ${config.number} objective`,
  );
  safeDurationProgress.setAttribute(
    "aria-label",
    `Continuous time all ${flywheels.length} flywheels have stayed below redline`,
  );
}

function getOreTremorStatus(elapsedSeconds) {
  const tremor = currentLevel.config.magneticOreTremor;
  if (!currentLevel.config.magneticOreTremorsEnabled || !tremor) {
    return { phase: "disabled" };
  }

  const cycleIndex = Math.max(
    0,
    Math.floor(
      (elapsedSeconds - tremor.firstAtSeconds) /
        tremor.intervalSeconds,
    ),
  );
  const startAt =
    tremor.firstAtSeconds + cycleIndex * tremor.intervalSeconds;
  const endAt = startAt + tremor.durationSeconds;
  const recoveryEndAt = endAt + tremor.recoverySeconds;
  if (elapsedSeconds >= startAt && elapsedSeconds < endAt) {
    return {
      phase: "active",
      cycleIndex,
      startAt,
      endAt,
      recoveryEndAt,
      activeSeconds: elapsedSeconds - startAt,
    };
  }
  if (elapsedSeconds >= endAt && elapsedSeconds < recoveryEndAt) {
    return {
      phase: "recovery",
      cycleIndex,
      startAt,
      endAt,
      recoveryEndAt,
      recoverySecondsRemaining: recoveryEndAt - elapsedSeconds,
    };
  }

  const nextStartAt = elapsedSeconds < startAt
    ? startAt
    : startAt + tremor.intervalSeconds;
  const secondsUntil = nextStartAt - elapsedSeconds;
  if (secondsUntil <= tremor.warningSeconds) {
    return {
      phase: "warning",
      cycleIndex: elapsedSeconds < startAt ? cycleIndex : cycleIndex + 1,
      startAt: nextStartAt,
      endAt: nextStartAt + tremor.durationSeconds,
      secondsUntil,
    };
  }

  return { phase: "inactive" };
}

function renderOreTremorWarning(status) {
  if (
    gameScreen.hidden ||
    gameOver ||
    gameWon ||
    status.phase === "disabled" ||
    status.phase === "inactive"
  ) {
    oreTremorWarning.hidden = true;
    oreTremorWarning.textContent = "";
    delete oreTremorWarning.dataset.phase;
    return;
  }

  oreTremorWarning.dataset.phase = status.phase;
  const warningText = status.phase === "active"
    ? "MAGNETIC ORE TREMOR ACTIVE: Flywheel movement is unstable. Rebalance governors and watch for rebounds."
    : status.phase === "recovery"
      ? "MAGNETIC ORE RECOVERY: The field is calming; flywheel movement is stabilizing."
      : `MAGNETIC ORE WARNING: Tremor in ${Math.ceil(status.secondsUntil)}s. ` +
        "Prepare to correct flywheel movement and RPM.";
  if (oreTremorWarning.textContent !== warningText) {
    oreTremorWarning.textContent = warningText;
  }
  oreTremorWarning.hidden = false;
}

function applyMagneticOreTremor(previousTime, currentTime) {
  const tremor = currentLevel.config.magneticOreTremor;
  if (!currentLevel.config.magneticOreTremorsEnabled || !tremor) {
    return;
  }

  const status = getOreTremorStatus(currentTime);
  if (status.phase !== "active" && status.phase !== "recovery") {
    return;
  }

  if (lastMagneticOreTremorIndex !== status.cycleIndex) {
    for (let index = 0; index < flywheels.length; index += 1) {
      const flywheel = flywheels[index];
      const direction = tremor.directions[index];
      flywheel.velocity.x += direction.x * tremor.impulseSpeed;
      flywheel.velocity.y += direction.y * tremor.impulseSpeed;
      flywheel.currentRpm = clampRpm(
        flywheel.currentRpm + tremor.rpmImpulse,
      );
    }
    lastMagneticOreTremorIndex = status.cycleIndex;
  }

  const activeStart = Math.max(previousTime, status.startAt);
  const activeEnd = Math.min(currentTime, status.endAt);
  const activeDelta = Math.max(0, activeEnd - activeStart);
  if (activeDelta > 0) {
    const angularFrequency = tremor.frequencyRadiansPerSecond;
    for (let index = 0; index < flywheels.length; index += 1) {
      const phaseOffset = index * Math.PI * 2 / flywheels.length;
      const startPhase =
        angularFrequency * (activeStart - status.startAt) + phaseOffset;
      const endPhase =
        angularFrequency * (activeEnd - status.startAt) + phaseOffset;
      const flywheel = flywheels[index];
      flywheel.velocity.x += tremor.acceleration / angularFrequency *
        (Math.cos(startPhase) - Math.cos(endPhase));
      flywheel.velocity.y += tremor.acceleration / angularFrequency *
        (Math.sin(endPhase) - Math.sin(startPhase));
    }
  }

  if (status.phase === "recovery") {
    const recoveryStart = Math.max(previousTime, status.endAt);
    const recoveryEnd = Math.min(currentTime, status.recoveryEndAt);
    const recoveryDelta = Math.max(0, recoveryEnd - recoveryStart);
    if (recoveryDelta > 0) {
      const damping = Math.exp(
        -tremor.recoveryDampingPerSecond * recoveryDelta,
      );
      for (const flywheel of flywheels) {
        flywheel.velocity.x *= damping;
        flywheel.velocity.y *= damping;
      }
    }
  }
}

function clampRpm(rpm) {
  if (!Number.isFinite(rpm)) {
    return 0;
  }

  return Math.max(0, Math.min(SIMULATION_CONFIG.maximumRpm, rpm));
}

function updateRedlineWarning() {
  const warningFlywheels = flywheels.filter(
    (flywheel) =>
      flywheel.currentRpm >= flywheel.governor.warningRpm &&
      flywheel.currentRpm < flywheel.governor.redlineRpm,
  );
  if (warningFlywheels.length === 0) {
    redlineWarning.hidden = true;
    redlineWarning.textContent = "";
    return;
  }

  const warnings = warningFlywheels
    .map(
      (flywheel) =>
        `${governorLabel(flywheel)} warning at ` +
        `${flywheel.governor.warningRpm} RPM; redline ` +
        `${flywheel.governor.redlineRpm}. Lower its target`,
    )
    .join(" | ");
  const warningText = `REDLINE WARNING: ${warnings}.`;
  if (redlineWarning.textContent !== warningText) {
    redlineWarning.textContent = warningText;
  }
  redlineWarning.hidden = false;
}

function renderObjectiveStatus(allFlywheelsSafe) {
  const requiredDuration = currentLevel.config.safeDurationSeconds;
  safeDurationProgress.max = requiredDuration;
  safeDurationProgress.value = Math.min(
    safeDurationElapsed,
    requiredDuration,
  );

  if (gameWon) {
    safeDurationLabel.textContent =
      `OBJECTIVE COMPLETE: ${requiredDuration.toFixed(1)} SECONDS SAFE`;
    objectiveStatus.dataset.state = "complete";
  } else if (allFlywheelsSafe) {
    safeDurationLabel.textContent =
      `CONTINUOUS SAFE TIME: ${safeDurationElapsed.toFixed(1)} / ` +
      `${requiredDuration.toFixed(1)} SECONDS`;
    objectiveStatus.dataset.state =
      safeDurationElapsed > 0 ? "progress" : "ready";
  } else {
    safeDurationLabel.textContent =
      "PROGRESS RESET: KEEP ALL FLYWHEELS BELOW REDLINE";
    objectiveStatus.dataset.state = "unsafe";
  }
}

function triggerRedlineFailure(flywheel) {
  if (gameOver || gameWon) {
    return;
  }

  gameOver = true;
  safeDurationElapsed = 0;
  continueButton.hidden = true;
  restartButton.textContent = `Restart Level ${currentLevel.config.number}`;
  redlineFailure = {
    flywheelId: flywheel.id,
    flywheelLabel: governorLabel(flywheel),
    currentRpm: flywheel.currentRpm,
    redlineRpm: flywheel.governor.redlineRpm,
  };
  gameOverPanel.classList.remove("is-victory");
  gameOverKicker.textContent = "SAFETY SHUTDOWN";
  gameOverTitle.textContent = "Redline Exceeded";
  redlineWarning.hidden = true;
  redlineWarning.textContent = "";
  oreTremorWarning.hidden = true;
  oreTremorWarning.textContent = "";
  delete oreTremorWarning.dataset.phase;
  renderObjectiveStatus(false);
  const recordedRpm = Number(redlineFailure.currentRpm.toPrecision(8));
  gameOverReason.textContent =
    `${redlineFailure.flywheelLabel} exceeded its redline.`;
  gameOverReading.textContent =
    `Recorded RPM: ${recordedRpm} RPM ` +
    `(redline ${redlineFailure.redlineRpm} RPM).`;
  gameOverPanel.hidden = false;
  restartButton.focus({ preventScroll: true });
}

function triggerVictory() {
  if (gameOver || gameWon) {
    return;
  }

  gameWon = true;
  const completedLevelNumber = currentLevel.config.number;
  if (currentLevelIndex === 0) {
    levelTwoUnlocked = true;
    continueButton.hidden = false;
  }
  restartButton.textContent = `Replay Level ${completedLevelNumber}`;
  victoryResult = {
    safeDurationSeconds: safeDurationElapsed,
  };
  redlineWarning.hidden = true;
  redlineWarning.textContent = "";
  oreTremorWarning.hidden = true;
  oreTremorWarning.textContent = "";
  delete oreTremorWarning.dataset.phase;
  gameOverPanel.classList.add("is-victory");
  gameOverKicker.textContent = "OBJECTIVE COMPLETE";
  gameOverTitle.textContent = `Level ${completedLevelNumber} Complete!`;
  gameOverReason.textContent =
    currentLevelIndex === 0
      ? "Both coupled flywheels stayed below their redlines. Level 2 is unlocked."
      : "All three coupled flywheels stayed below their redlines.";
  gameOverReading.textContent =
    `Safe operation maintained for ` +
    `${victoryResult.safeDurationSeconds.toFixed(1)} continuous seconds.`;
  gameOverPanel.hidden = false;
  renderObjectiveStatus(true);
  (continueButton.hidden ? restartButton : continueButton).focus({
    preventScroll: true,
  });
}

function checkRedlineSafety() {
  const failedFlywheel = flywheels.find(
    (flywheel) => flywheel.currentRpm > flywheel.governor.redlineRpm,
  );
  if (failedFlywheel) {
    triggerRedlineFailure(failedFlywheel);
    return true;
  }

  updateRedlineWarning();
  return false;
}

function updateSafetyObjective(deltaTime) {
  const allFlywheelsSafe = flywheels.every(
    (flywheel) => flywheel.currentRpm < flywheel.governor.redlineRpm,
  );
  if (allFlywheelsSafe) {
    safeDurationElapsed = Math.min(
      currentLevel.config.safeDurationSeconds,
      safeDurationElapsed + deltaTime,
    );
  } else {
    safeDurationElapsed = 0;
  }

  renderObjectiveStatus(allFlywheelsSafe);
  if (safeDurationElapsed >= currentLevel.config.safeDurationSeconds) {
    triggerVictory();
    return true;
  }

  return false;
}

function findBumperContact(flywheel, bumper, contactDistance) {
  const cosine = Math.cos(bumper.angle);
  const sine = Math.sin(bumper.angle);
  const relativeX = flywheel.position.x - bumper.position.x;
  const relativeY = flywheel.position.y - bumper.position.y;
  const localX = relativeX * cosine + relativeY * sine;
  const localY = -relativeX * sine + relativeY * cosine;
  const halfLength = bumper.length / 2;
  const halfThickness = bumper.thickness / 2;
  const closestX = Math.max(-halfLength, Math.min(halfLength, localX));
  const closestY = Math.max(-halfThickness, Math.min(halfThickness, localY));
  const separationX = localX - closestX;
  const separationY = localY - closestY;
  const distance = Math.hypot(separationX, separationY);
  let normalX;
  let normalY;
  let penetration;

  if (distance > 1e-8) {
    if (distance >= contactDistance) {
      return null;
    }

    normalX = separationX / distance;
    normalY = separationY / distance;
    penetration = contactDistance - distance;
  } else {
    const distanceToEnd = halfLength - Math.abs(localX);
    const distanceToSide = halfThickness - Math.abs(localY);
    if (distanceToEnd < distanceToSide) {
      normalX = localX >= 0 ? 1 : -1;
      normalY = 0;
      penetration = contactDistance + distanceToEnd;
    } else {
      normalX = 0;
      normalY = localY >= 0 ? 1 : -1;
      penetration = contactDistance + distanceToSide;
    }
  }

  return {
    normal: {
      x: normalX * cosine - normalY * sine,
      y: normalX * sine + normalY * cosine,
    },
    penetration,
  };
}

function resolveBumperCollision(flywheel, bumper) {
  const wasInContact = flywheel.activeBumperContacts.has(bumper.id);
  const contactDistance = flywheel.radius +
    (wasInContact ? BUMPER_PHYSICS_CONFIG.contactReleaseDistance : 0);
  const contact = findBumperContact(flywheel, bumper, contactDistance);

  if (!contact) {
    flywheel.activeBumperContacts.delete(bumper.id);
    return;
  }

  if (contact.penetration > 0) {
    const correctionDistance =
      contact.penetration + BUMPER_PHYSICS_CONFIG.separationSlop;
    flywheel.position.x += contact.normal.x * correctionDistance;
    flywheel.position.y += contact.normal.y * correctionDistance;
  }

  const normalSpeed =
    flywheel.velocity.x * contact.normal.x +
    flywheel.velocity.y * contact.normal.y;
  if (!wasInContact && normalSpeed < 0) {
    const impulse =
      (1 + BUMPER_PHYSICS_CONFIG.reboundFactor) * normalSpeed;
    flywheel.velocity.x -= impulse * contact.normal.x;
    flywheel.velocity.y -= impulse * contact.normal.y;
    flywheel.bumperCollisionCount += 1;
    // Level 2 transfers an RPM pulse from each impact; Level 1 disables it.
    const reboundRpmKick = Math.min(
      currentLevel.config.maximumReboundRpmKick,
      -normalSpeed * currentLevel.config.reboundRpmKickFactor,
    );
    flywheel.currentRpm = clampRpm(flywheel.currentRpm + reboundRpmKick);
  }

  flywheel.activeBumperContacts.add(bumper.id);
}

function resolveFlywheelBounds(flywheel) {
  const { radius, position, velocity } = flywheel;
  const minimumX = radius + BUMPER_PHYSICS_CONFIG.horizontalInset;
  const maximumX =
    LOGICAL_WIDTH - radius - BUMPER_PHYSICS_CONFIG.horizontalInset;
  const minimumY = BUMPER_PHYSICS_CONFIG.minimumCenterY;
  const maximumY = LOGICAL_HEIGHT - radius - BUMPER_PHYSICS_CONFIG.bottomInset;
  const reboundFactor = BUMPER_PHYSICS_CONFIG.reboundFactor;

  if (position.x < minimumX) {
    position.x = minimumX;
    if (velocity.x < 0) {
      velocity.x = -velocity.x * reboundFactor;
    }
  } else if (position.x > maximumX) {
    position.x = maximumX;
    if (velocity.x > 0) {
      velocity.x = -velocity.x * reboundFactor;
    }
  }

  if (position.y < minimumY) {
    position.y = minimumY;
    if (velocity.y < 0) {
      velocity.y = -velocity.y * reboundFactor;
    }
  } else if (position.y > maximumY) {
    position.y = maximumY;
    if (velocity.y > 0) {
      velocity.y = -velocity.y * reboundFactor;
    }
  }
}

function clampFlywheelVelocity(flywheel) {
  const speed = Math.hypot(flywheel.velocity.x, flywheel.velocity.y);
  if (!Number.isFinite(speed)) {
    flywheel.velocity.x = 0;
    flywheel.velocity.y = 0;
    return;
  }

  if (speed > BUMPER_PHYSICS_CONFIG.maximumLinearSpeed) {
    const scale = BUMPER_PHYSICS_CONFIG.maximumLinearSpeed / speed;
    flywheel.velocity.x *= scale;
    flywheel.velocity.y *= scale;
  }
}

function advanceBumperPhysics(deltaTime) {
  physicsAccumulator += deltaTime;
  const fixedTimeStep = BUMPER_PHYSICS_CONFIG.fixedTimeStep;

  while (physicsAccumulator + 1e-12 >= fixedTimeStep) {
    for (const flywheel of flywheels) {
      flywheel.position.x += flywheel.velocity.x * fixedTimeStep;
      flywheel.position.y += flywheel.velocity.y * fixedTimeStep;

      for (const bumper of angledBumpers) {
        resolveBumperCollision(flywheel, bumper);
      }

      resolveFlywheelBounds(flywheel);
      clampFlywheelVelocity(flywheel);
    }

    physicsAccumulator = Math.max(0, physicsAccumulator - fixedTimeStep);
  }
}

function governorLabel(flywheel) {
  return flywheel.visual.label.replace("FLYWHEEL ", "Flywheel ");
}

function renderGovernorControls(feedback = null) {
  governorControls.dataset.flywheelCount = String(flywheels.length);
  for (let index = 0; index < governorSelectButtons.length; index += 1) {
    const flywheel = flywheels[index];
    const selectButton = governorSelectButtons[index];
    if (!flywheel) {
      selectButton.hidden = true;
      selectButton.setAttribute("aria-pressed", "false");
      continue;
    }

    selectButton.hidden = false;
    const selected = index === selectedGovernorIndex;
    const targetRpm = Math.round(flywheel.targetRpm);
    selectButton.setAttribute("aria-pressed", String(selected));
    governorTargetLabels[index].textContent = String(targetRpm);
    governorThresholdLabels[index].textContent =
      `Warn ${flywheel.governor.warningRpm} · ` +
      `Redline ${flywheel.governor.redlineRpm} RPM`;
  }

  const selectedFlywheel = flywheels[selectedGovernorIndex];
  const targetRpm = Math.round(selectedFlywheel.targetRpm);
  selectedGovernorDisplay.textContent = feedback
    ? feedback.message
    : `Selected governor: ${governorLabel(selectedFlywheel)}; ` +
      `target ${targetRpm} RPM.`;
  selectedGovernorDisplay.dataset.state = feedback
    ? feedback.state
    : "selected";
  decreaseTargetButton.disabled = targetRpm <= 0;
  increaseTargetButton.disabled =
    targetRpm >= selectedFlywheel.governor.redlineRpm;
}

function selectGovernor(index) {
  if (
    gameScreen.hidden ||
    gameOver ||
    gameWon ||
    !Number.isInteger(index) ||
    index < 0 ||
    index >= flywheels.length
  ) {
    return;
  }

  selectedGovernorIndex = index;
  renderGovernorControls();
  scheduleCanvasRedraw();
}

function adjustSelectedGovernorTarget(deltaRpm) {
  if (gameScreen.hidden || gameOver || gameWon || !Number.isFinite(deltaRpm)) {
    return;
  }

  const selectedFlywheel = flywheels[selectedGovernorIndex];
  const previousTarget = selectedFlywheel.targetRpm;
  selectedFlywheel.targetRpm =
    selectedFlywheel.targetRpm + deltaRpm;
  const targetChange = selectedFlywheel.targetRpm - previousTarget;
  const feedback = targetChange === 0
    ? {
      message: `${governorLabel(selectedFlywheel)} target is already at its ` +
        `${deltaRpm > 0 ? "maximum" : "minimum"} setting.`,
      state: "limit",
    }
    : {
      message: `${governorLabel(selectedFlywheel)} target ` +
        `${targetChange < 0 ? "lowered" : "raised"} to ` +
        `${Math.round(selectedFlywheel.targetRpm)} RPM.`,
      state: targetChange < 0 ? "decreased" : "increased",
    };
  renderGovernorControls(feedback);
  scheduleCanvasRedraw();
}

function handleGameplayAction(action) {
  if (gameScreen.hidden || gameOver || gameWon) {
    return;
  }

  if (action === "moveLeft") {
    selectGovernor(
      (selectedGovernorIndex - 1 + flywheels.length) % flywheels.length,
    );
  } else if (action === "moveRight") {
    selectGovernor((selectedGovernorIndex + 1) % flywheels.length);
  } else if (action === "moveUp") {
    adjustSelectedGovernorTarget(SIMULATION_CONFIG.governorStepRpm);
  } else if (action === "moveDown") {
    adjustSelectedGovernorTarget(-SIMULATION_CONFIG.governorStepRpm);
  }
}

function advanceFlywheelIndicator(flywheel, rpmSeconds) {
  const fullTurn = Math.PI * 2;
  const nextAngle =
    flywheel.visual.indicatorAngle + rpmSeconds * fullTurn / 60;
  flywheel.visual.indicatorAngle = ((nextAngle % fullTurn) + fullTurn) % fullTurn;
}

function updateFlywheelNetwork(deltaTime, responseRate, couplingRate) {
  const maximumSubstep = 1 / 120;
  const substepCount = Math.max(1, Math.ceil(deltaTime / maximumSubstep));
  const substep = deltaTime / substepCount;

  for (let step = 0; step < substepCount; step += 1) {
    const accelerations = flywheels.map(
      (flywheel) =>
        responseRate * (flywheel.targetRpm - flywheel.currentRpm),
    );

    for (const shaft of shaftConnections) {
      const startIndex = flywheels.indexOf(shaft.start);
      const endIndex = flywheels.indexOf(shaft.end);
      const coupling =
        couplingRate * (shaft.end.currentRpm - shaft.start.currentRpm);
      accelerations[startIndex] += coupling;
      accelerations[endIndex] -= coupling;
    }

    for (let index = 0; index < flywheels.length; index += 1) {
      const flywheel = flywheels[index];
      const previousRpm = flywheel.currentRpm;
      flywheel.currentRpm = clampRpm(
        previousRpm + accelerations[index] * substep,
      );
      advanceFlywheelIndicator(
        flywheel,
        ((previousRpm + flywheel.currentRpm) / 2) * substep,
      );
    }
  }
}

function updateSimulation(deltaTime) {
  if (
    gameScreen.hidden ||
    gameOver ||
    gameWon ||
    !Number.isFinite(deltaTime) ||
    deltaTime <= 0
  ) {
    return;
  }

  const previousLevelElapsedSeconds = levelElapsedSeconds;
  levelElapsedSeconds += deltaTime;
  const oreTremorStatus = getOreTremorStatus(levelElapsedSeconds);
  renderOreTremorWarning(oreTremorStatus);

  const responseRate = currentLevel.config.targetResponseRate;
  const couplingRate = currentLevel.config.shaftCouplingRate;

  for (const flywheel of flywheels) {
    flywheel.currentRpm = clampRpm(flywheel.currentRpm);
    flywheel.targetRpm = clampRpm(flywheel.targetRpm);
  }

  if (flywheels.length === 2 && shaftConnections.length === 1) {
    const { start, end } = shaftConnections[0];
    const differenceRate = responseRate + 2 * couplingRate;
    const meanDecay = Math.exp(-responseRate * deltaTime);
    const differenceDecay = Math.exp(-differenceRate * deltaTime);
    const meanBlend = (1 - meanDecay) / responseRate;
    const differenceBlend = (1 - differenceDecay) / differenceRate;
    const meanSpeed = (start.currentRpm + end.currentRpm) / 2;
    const speedDifference = (start.currentRpm - end.currentRpm) / 2;
    const meanTarget = (start.targetRpm + end.targetRpm) / 2;
    const targetDifference = (start.targetRpm - end.targetRpm) / 2;
    const coupledDifferenceTarget =
      targetDifference * responseRate / differenceRate;
    const nextMeanSpeed =
      meanTarget + (meanSpeed - meanTarget) * meanDecay;
    const nextSpeedDifference =
      coupledDifferenceTarget +
      (speedDifference - coupledDifferenceTarget) * differenceDecay;
    const meanRpmSeconds =
      meanTarget * deltaTime + (meanSpeed - meanTarget) * meanBlend;
    const differenceRpmSeconds =
      coupledDifferenceTarget * deltaTime +
      (speedDifference - coupledDifferenceTarget) * differenceBlend;

    start.currentRpm = clampRpm(nextMeanSpeed + nextSpeedDifference);
    end.currentRpm = clampRpm(nextMeanSpeed - nextSpeedDifference);
    advanceFlywheelIndicator(
      start,
      meanRpmSeconds + differenceRpmSeconds,
    );
    advanceFlywheelIndicator(
      end,
      meanRpmSeconds - differenceRpmSeconds,
    );
  } else {
    updateFlywheelNetwork(deltaTime, responseRate, couplingRate);
  }

  applyMagneticOreTremor(
    previousLevelElapsedSeconds,
    levelElapsedSeconds,
  );
  advanceBumperPhysics(deltaTime);

  if (checkRedlineSafety()) {
    return;
  }

  if (updateSafetyObjective(deltaTime)) {
    return;
  }

}

function scheduleCanvasRedraw() {
  if (redrawFrame !== null) {
    return;
  }

  redrawFrame = window.requestAnimationFrame(() => {
    redrawFrame = null;
    drawGameScene();
  });
}

function resetGameState() {
  gameOver = false;
  gameWon = false;
  redlineFailure = null;
  victoryResult = null;
  physicsAccumulator = 0;
  levelElapsedSeconds = 0;
  safeDurationElapsed = 0;
  lastMagneticOreTremorIndex = -1;
  selectedGovernorIndex = 0;
  continueButton.hidden = true;
  redlineWarning.hidden = true;
  redlineWarning.textContent = "";
  oreTremorWarning.hidden = true;
  oreTremorWarning.textContent = "";
  delete oreTremorWarning.dataset.phase;
  gameOverPanel.hidden = true;
  gameOverPanel.classList.remove("is-victory");
  gameOverKicker.textContent = "SAFETY SHUTDOWN";
  gameOverTitle.textContent = "Redline Exceeded";
  gameOverReason.textContent = "";
  gameOverReading.textContent = "";

  for (let index = 0; index < flywheels.length; index += 1) {
    const flywheel = flywheels[index];
    const initialState = initialFlywheelStates[index];
    flywheel.position = { ...initialState.position };
    flywheel.velocity = { ...initialState.velocity };
    flywheel.currentRpm = initialState.currentRpm;
    flywheel.targetRpm = initialState.targetRpm;
    flywheel.visual.indicatorAngle = initialState.indicatorAngle;
    flywheel.activeBumperContacts.clear();
    flywheel.bumperCollisionCount = 0;
  }

  renderGovernorControls();
  renderObjectiveStatus(true);
}

function startLevel(levelIndex) {
  if (
    !Number.isInteger(levelIndex) ||
    levelIndex < 0 ||
    levelIndex >= LEVELS.length ||
    (levelIndex === 1 && !levelTwoUnlocked)
  ) {
    return;
  }

  currentLevelIndex = levelIndex;
  currentLevel = LEVELS[currentLevelIndex];
  flywheels = currentLevel.flywheels;
  initialFlywheelStates = currentLevel.initialFlywheelStates;
  angledBumpers = currentLevel.angledBumpers;
  shaftConnections = currentLevel.shaftConnections;
  startScreen.hidden = true;
  gameScreen.hidden = false;
  renderLevelPresentation();
  resetGameState();
  previousFrameTime = null;
  scheduleCanvasRedraw();
  canvas.focus({ preventScroll: true });
  if (gameLoopFrame === null) {
    gameLoopFrame = window.requestAnimationFrame(gameLoop);
  }
}

function startGame() {
  startLevel(0);
}

function restartCurrentLevel() {
  startLevel(currentLevelIndex);
}

function continueToLevelTwo() {
  if (levelTwoUnlocked) {
    startLevel(1);
  }
}

function gameLoop(frameTime) {
  gameLoopFrame = null;
  if (gameScreen.hidden || gameOver || gameWon) {
    previousFrameTime = null;
    physicsAccumulator = 0;
    return;
  }

  const deltaTime = previousFrameTime === null
    ? 0
    : Math.max(0, (frameTime - previousFrameTime) / 1000);
  previousFrameTime = frameTime;
  updateSimulation(deltaTime);
  drawGameScene();
  if (!gameOver && !gameWon) {
    gameLoopFrame = window.requestAnimationFrame(gameLoop);
  }
}

function isInteractiveTarget(target) {
  return target instanceof Element &&
    target.closest("button, a[href], input, select, textarea, [contenteditable='true']");
}

function handleKeyDown(event) {
  if ((gameOver || gameWon) && event.code === "Tab") {
    const resultActions = Array.from(
      gameOverPanel.querySelectorAll("button:not([hidden]):not(:disabled)"),
    );
    if (resultActions.length === 0) {
      return;
    }

    const currentActionIndex = resultActions.indexOf(document.activeElement);
    const direction = event.shiftKey ? -1 : 1;
    const nextActionIndex = currentActionIndex === -1
      ? 0
      : (currentActionIndex + direction + resultActions.length) %
        resultActions.length;
    event.preventDefault();
    resultActions[nextActionIndex].focus({ preventScroll: true });
    return;
  }

  const action = KEY_MAPPINGS[event.code];
  if (!action) {
    return;
  }

  const isInteractive = isInteractiveTarget(event.target);
  const isGovernorControl = event.target instanceof Element &&
    Boolean(event.target.closest("#governor-controls"));
  const isMovementAction =
    action === "moveLeft" ||
    action === "moveRight" ||
    action === "moveUp" ||
    action === "moveDown";
  const handleGovernorControlKey = isGovernorControl && isMovementAction;
  if (!gameScreen.hidden && (!isInteractive || handleGovernorControlKey)) {
    event.preventDefault();
  }

  if (
    (isInteractive && !handleGovernorControlKey) ||
    event.repeat ||
    inputState.keysDown.has(event.code)
  ) {
    return;
  }

  inputState.keysDown.add(event.code);
  inputState.actionsDown.add(action);
  pressedActionsByCode.set(event.code, action);
  handleGameplayAction(action);
}

function handleKeyUp(event) {
  const action = pressedActionsByCode.get(event.code);
  if (!action) {
    return;
  }

  pressedActionsByCode.delete(event.code);
  inputState.keysDown.delete(event.code);
  if (![...pressedActionsByCode.values()].includes(action)) {
    inputState.actionsDown.delete(action);
  }
}

function clearInputState() {
  inputState.keysDown.clear();
  inputState.actionsDown.clear();
  pressedActionsByCode.clear();
  inputState.pointer.isDown = false;
}

function updatePointerPosition(event) {
  if (gameScreen.hidden || canvas.clientWidth === 0 || canvas.clientHeight === 0) {
    return;
  }

  const bounds = canvas.getBoundingClientRect();
  inputState.pointer.x = Math.max(
    0,
    Math.min(
      LOGICAL_WIDTH,
      (event.clientX - bounds.left - canvas.clientLeft) *
        LOGICAL_WIDTH / canvas.clientWidth,
    ),
  );
  inputState.pointer.y = Math.max(
    0,
    Math.min(
      LOGICAL_HEIGHT,
      (event.clientY - bounds.top - canvas.clientTop) *
        LOGICAL_HEIGHT / canvas.clientHeight,
    ),
  );
}

function handleCanvasPointerMove(event) {
  updatePointerPosition(event);
}

function handleCanvasPointerDown(event) {
  if (event.button !== 0) {
    return;
  }

  updatePointerPosition(event);
  inputState.pointer.isDown = true;
}

function handlePointerUp() {
  inputState.pointer.isDown = false;
}

function handleGameScreenClick(event) {
  if (gameScreen.hidden || !(event.target instanceof Element)) {
    return;
  }

  const selectorButton = event.target.closest("[data-governor-select]");
  if (selectorButton && governorControls.contains(selectorButton)) {
    selectGovernor(Number(selectorButton.dataset.governorSelect));
    return;
  }

  const adjustmentButton = event.target.closest("[data-governor-adjust]");
  if (adjustmentButton && governorControls.contains(adjustmentButton)) {
    adjustSelectedGovernorTarget(Number(adjustmentButton.dataset.governorAdjust));
    return;
  }

  if (event.target !== canvas) {
    return;
  }

  updatePointerPosition(event);
  inputState.pointer.clickCount += 1;
  const selectedIndex = flywheels.findIndex((flywheel) => {
    const dialDistance = Math.hypot(
      inputState.pointer.x - flywheel.position.x,
      inputState.pointer.y - 95,
    );
    const wheelDistance = Math.hypot(
      inputState.pointer.x - flywheel.position.x,
      inputState.pointer.y - flywheel.position.y,
    );
    return dialDistance <= 70 || wheelDistance <= flywheel.radius;
  });
  if (selectedIndex !== -1) {
    selectGovernor(selectedIndex);
  }
}

function registerInputListeners() {
  if (inputListenersRegistered) {
    return;
  }

  window.addEventListener("keydown", handleKeyDown);
  window.addEventListener("keyup", handleKeyUp);
  window.addEventListener("blur", clearInputState);
  window.addEventListener("pointerup", handlePointerUp);
  window.addEventListener("pointercancel", handlePointerUp);
  canvas.addEventListener("pointermove", handleCanvasPointerMove);
  canvas.addEventListener("pointerdown", handleCanvasPointerDown);
  gameScreen.addEventListener("click", handleGameScreenClick);
  inputListenersRegistered = true;
}

drawGameScene();
renderLevelPresentation();
renderGovernorControls();
window.addEventListener("resize", scheduleCanvasRedraw, { passive: true });
startButton.addEventListener("click", startGame);
registerInputListeners();
restartButton.addEventListener("click", restartCurrentLevel);
continueButton.addEventListener("click", continueToLevelTwo);

if ("ResizeObserver" in window) {
  const canvasResizeObserver = new ResizeObserver(scheduleCanvasRedraw);
  canvasResizeObserver.observe(canvas);
}
