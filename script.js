const canvas = document.querySelector("#game-canvas");
const startScreen = document.querySelector("#start-screen");
const gameScreen = document.querySelector("#game-screen");
const startButton = document.querySelector("#start-button");
const rpmDisplay = document.querySelector("#rpm-display");
const objectiveStatus = document.querySelector("#objective-status");
const safeDurationLabel = document.querySelector("#safe-duration-label");
const safeDurationProgress = document.querySelector("#safe-duration-progress");
const redlineWarning = document.querySelector("#redline-warning");
const gameOverPanel = document.querySelector("#game-over-panel");
const gameOverKicker = document.querySelector("#game-over-kicker");
const gameOverTitle = document.querySelector("#game-over-title");
const gameOverReason = document.querySelector("#game-over-reason");
const gameOverReading = document.querySelector("#game-over-reading");
const restartButton = document.querySelector("#restart-button");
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
  !gameOverPanel ||
  !gameOverKicker ||
  !gameOverTitle ||
  !gameOverReason ||
  !gameOverReading ||
  !restartButton ||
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
  initialGovernorTargets: Object.freeze([240, 243]),
  safeDurationSeconds: 5,
  magneticOreTremorsEnabled: false,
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

const flywheels = [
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
const initialFlywheelStates = flywheels.map((flywheel) => ({
  position: { ...flywheel.position },
  velocity: { ...flywheel.velocity },
  currentRpm: flywheel.currentRpm,
  targetRpm: flywheel.targetRpm,
  indicatorAngle: flywheel.visual.indicatorAngle,
}));
const angledBumpers = [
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
  governorSelectButtons.length !== flywheels.length ||
  governorTargetLabels.some((label) => !label) ||
  governorThresholdLabels.some((label) => !label)
) {
  throw new Error("Governor controls do not match the available flywheels.");
}

const shaftConnections = [
  {
    start: flywheels[0],
    end: flywheels[1],
    thickness: 18,
    color: "#24394d",
    highlight: "#7291ac",
  },
];
const pressedActionsByCode = new Map();
const SIMULATION_CONFIG = {
  targetResponseRate: 1.3,
  shaftCouplingRate: 2.6,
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
let safeDurationElapsed = 0;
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

function drawFlywheel(flywheel) {
  const { x, y } = flywheel.position;
  const { radius, visual } = flywheel;
  const isSelected = flywheels[selectedGovernorIndex] === flywheel;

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

  if (isSelected) {
    context.shadowColor = "rgba(240, 198, 108, 0.7)";
    context.shadowBlur = 14;
    context.strokeStyle = "#ffdf97";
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
  const isAtRedline = currentRpm >= governor.redlineRpm;
  const isApproachingRedline =
    currentRpm >= governor.warningRpm && !isAtRedline;
  const rpmStatusColor = isAtRedline
    ? "#ff625e"
    : isApproachingRedline
      ? "#ffb84d"
      : "#7edba2";
  const dialOutlineColor = isAtRedline || isApproachingRedline
    ? rpmStatusColor
    : isSelected
      ? "#f0c66c"
      : visual.innerRim;
  const dialOutlineGlow = isAtRedline
    ? "rgba(255, 98, 94, 0.75)"
    : isApproachingRedline
      ? "rgba(255, 184, 77, 0.7)"
      : isSelected
        ? "rgba(240, 198, 108, 0.5)"
        : "transparent";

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
  context.stroke();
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
  context.lineWidth = 3;
  context.beginPath();
  context.moveTo(x, centerY);
  context.lineTo(
    x + Math.cos(needleAngle) * needleLength,
    centerY + Math.sin(needleAngle) * needleLength,
  );
  context.stroke();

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

function renderObjectiveStatus(bothFlywheelsSafe) {
  const requiredDuration = LEVEL_ONE_CONFIG.safeDurationSeconds;
  safeDurationProgress.max = requiredDuration;
  safeDurationProgress.value = Math.min(
    safeDurationElapsed,
    requiredDuration,
  );

  if (gameWon) {
    safeDurationLabel.textContent =
      `OBJECTIVE COMPLETE: ${requiredDuration.toFixed(1)} SECONDS SAFE`;
    objectiveStatus.dataset.state = "complete";
  } else if (bothFlywheelsSafe) {
    safeDurationLabel.textContent =
      `CONTINUOUS SAFE TIME: ${safeDurationElapsed.toFixed(1)} / ` +
      `${requiredDuration.toFixed(1)} SECONDS`;
    objectiveStatus.dataset.state =
      safeDurationElapsed > 0 ? "progress" : "ready";
  } else {
    safeDurationLabel.textContent =
      "PROGRESS RESET: KEEP BOTH FLYWHEELS BELOW REDLINE";
    objectiveStatus.dataset.state = "unsafe";
  }
}

function triggerRedlineFailure(flywheel) {
  if (gameOver || gameWon) {
    return;
  }

  gameOver = true;
  safeDurationElapsed = 0;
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
  victoryResult = {
    safeDurationSeconds: safeDurationElapsed,
  };
  redlineWarning.hidden = true;
  redlineWarning.textContent = "";
  gameOverPanel.classList.add("is-victory");
  gameOverKicker.textContent = "OBJECTIVE COMPLETE";
  gameOverTitle.textContent = "Challenge Complete!";
  gameOverReason.textContent =
    "Both coupled flywheels stayed below their redlines.";
  gameOverReading.textContent =
    `Safe operation maintained for ` +
    `${victoryResult.safeDurationSeconds.toFixed(1)} continuous seconds.`;
  gameOverPanel.hidden = false;
  renderObjectiveStatus(true);
  restartButton.focus({ preventScroll: true });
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
  const bothFlywheelsSafe = flywheels.every(
    (flywheel) => flywheel.currentRpm < flywheel.governor.redlineRpm,
  );
  if (bothFlywheelsSafe) {
    safeDurationElapsed = Math.min(
      LEVEL_ONE_CONFIG.safeDurationSeconds,
      safeDurationElapsed + deltaTime,
    );
  } else {
    safeDurationElapsed = 0;
  }

  renderObjectiveStatus(bothFlywheelsSafe);
  if (safeDurationElapsed >= LEVEL_ONE_CONFIG.safeDurationSeconds) {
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
  for (let index = 0; index < flywheels.length; index += 1) {
    const flywheel = flywheels[index];
    const selected = index === selectedGovernorIndex;
    const targetRpm = Math.round(flywheel.targetRpm);
    governorSelectButtons[index].setAttribute("aria-pressed", String(selected));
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

  const responseRate = SIMULATION_CONFIG.targetResponseRate;
  const couplingRate = SIMULATION_CONFIG.shaftCouplingRate;
  const differenceRate = responseRate + 2 * couplingRate;
  const meanDecay = Math.exp(-responseRate * deltaTime);
  const differenceDecay = Math.exp(-differenceRate * deltaTime);
  const meanBlend = (1 - meanDecay) / responseRate;
  const differenceBlend = (1 - differenceDecay) / differenceRate;

  for (const flywheel of flywheels) {
    flywheel.currentRpm = clampRpm(flywheel.currentRpm);
    flywheel.targetRpm = clampRpm(flywheel.targetRpm);
  }

  for (const shaft of shaftConnections) {
    const { start, end } = shaft;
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
  }

  if (checkRedlineSafety()) {
    return;
  }

  if (updateSafetyObjective(deltaTime)) {
    return;
  }

  advanceBumperPhysics(deltaTime);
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
  safeDurationElapsed = 0;
  selectedGovernorIndex = 0;
  redlineWarning.hidden = true;
  redlineWarning.textContent = "";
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

function startGame() {
  startScreen.hidden = true;
  gameScreen.hidden = false;
  resetGameState();
  previousFrameTime = null;
  scheduleCanvasRedraw();
  canvas.focus({ preventScroll: true });
  if (gameLoopFrame === null) {
    gameLoopFrame = window.requestAnimationFrame(gameLoop);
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
    event.preventDefault();
    restartButton.focus({ preventScroll: true });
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
renderGovernorControls();
window.addEventListener("resize", scheduleCanvasRedraw, { passive: true });
startButton.addEventListener("click", startGame);
registerInputListeners();
restartButton.addEventListener("click", startGame);

if ("ResizeObserver" in window) {
  const canvasResizeObserver = new ResizeObserver(scheduleCanvasRedraw);
  canvasResizeObserver.observe(canvas);
}
