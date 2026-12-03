const canvas = document.querySelector("#game-canvas");

if (!canvas) {
  throw new Error("The game canvas could not be found.");
}

const context = canvas.getContext("2d");

if (!context) {
  throw new Error("A 2D canvas context is not available in this browser.");
}

function drawPlaceholderBackground() {
  const background = context.createLinearGradient(0, 0, 0, canvas.height);
  background.addColorStop(0, "#183a61");
  background.addColorStop(1, "#101c2b");
  context.fillStyle = background;
  context.fillRect(0, 0, canvas.width, canvas.height);
}

drawPlaceholderBackground();
