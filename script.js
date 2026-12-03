const canvas = document.querySelector("#game-canvas");
const startScreen = document.querySelector("#start-screen");
const gameScreen = document.querySelector("#game-screen");
const startButton = document.querySelector("#start-button");

if (!canvas || !startScreen || !gameScreen || !startButton) {
  throw new Error("The game screen or canvas could not be found.");
}

const context = canvas.getContext("2d");

if (!context) {
  throw new Error("A 2D canvas context is not available in this browser.");
}

const LOGICAL_WIDTH = 960;
const LOGICAL_HEIGHT = 600;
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
const pressedActionsByCode = new Map();
let redrawFrame = null;
let inputListenersRegistered = false;

canvas.width = LOGICAL_WIDTH;
canvas.height = LOGICAL_HEIGHT;

function drawPlaceholderBackground() {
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

function scheduleCanvasRedraw() {
  if (redrawFrame !== null) {
    return;
  }

  redrawFrame = window.requestAnimationFrame(() => {
    redrawFrame = null;
    drawPlaceholderBackground();
  });
}

function startGame() {
  startScreen.hidden = true;
  gameScreen.hidden = false;
  scheduleCanvasRedraw();
  canvas.focus({ preventScroll: true });
}

function isInteractiveTarget(target) {
  return target instanceof Element &&
    target.closest("button, a[href], input, select, textarea, [contenteditable='true']");
}

function handleKeyDown(event) {
  const action = KEY_MAPPINGS[event.code];
  if (!action) {
    return;
  }

  const isInteractive = isInteractiveTarget(event.target);
  if (!gameScreen.hidden && !isInteractive) {
    event.preventDefault();
  }

  if (
    isInteractive ||
    event.repeat ||
    inputState.keysDown.has(event.code)
  ) {
    return;
  }

  inputState.keysDown.add(event.code);
  inputState.actionsDown.add(action);
  pressedActionsByCode.set(event.code, action);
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

function handleCanvasClick(event) {
  updatePointerPosition(event);
  inputState.pointer.clickCount += 1;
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
  canvas.addEventListener("click", handleCanvasClick);
  inputListenersRegistered = true;
}

drawPlaceholderBackground();
window.addEventListener("resize", scheduleCanvasRedraw, { passive: true });
startButton.addEventListener("click", startGame);
registerInputListeners();

if ("ResizeObserver" in window) {
  const canvasResizeObserver = new ResizeObserver(scheduleCanvasRedraw);
  canvasResizeObserver.observe(canvas);
}
