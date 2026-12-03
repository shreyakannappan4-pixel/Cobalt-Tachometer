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
let redrawFrame = null;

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
}

drawPlaceholderBackground();
window.addEventListener("resize", scheduleCanvasRedraw, { passive: true });
startButton.addEventListener("click", startGame);

if ("ResizeObserver" in window) {
  const canvasResizeObserver = new ResizeObserver(scheduleCanvasRedraw);
  canvasResizeObserver.observe(canvas);
}
