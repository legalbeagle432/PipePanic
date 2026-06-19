const canvas = document.getElementById("game");
const ctx = canvas.getContext("2d");
const levelEl = document.getElementById("level");
const flowEl = document.getElementById("flow");
const scoreEl = document.getElementById("score");
const overlay = document.getElementById("overlay");
const overlayTitle = document.getElementById("overlay-title");
const overlayCopy = document.getElementById("overlay-copy");
const startBtn = document.getElementById("start-btn");
const leftBtn = document.getElementById("rotate-left");
const rightBtn = document.getElementById("rotate-right");
const restartBtn = document.getElementById("restart");

const size = 6;
const cell = canvas.width / size;
const start = { x: 0, y: 2 };
const end = { x: 5, y: 3 };
const dirs = {
  n: { x: 0, y: -1, opposite: "s" },
  e: { x: 1, y: 0, opposite: "w" },
  s: { x: 0, y: 1, opposite: "n" },
  w: { x: -1, y: 0, opposite: "e" }
};

let board = [];
let selected = { x: 0, y: 0 };
let level = 1;
let score = 0;
let pressure = 0;
let running = false;
let solved = false;
let lastTick = 0;
let animationId = 0;

const pipeTypes = [
  ["n", "s"],
  ["e", "w"],
  ["n", "e"],
  ["e", "s"],
  ["s", "w"],
  ["w", "n"],
  ["n", "e", "s"],
  ["e", "s", "w"]
];

const solution = [
  { x: 0, y: 2, type: ["e", "s"] },
  { x: 0, y: 3, type: ["n", "e"] },
  { x: 1, y: 3, type: ["e", "w"] },
  { x: 2, y: 3, type: ["e", "w"] },
  { x: 3, y: 3, type: ["n", "w"] },
  { x: 3, y: 2, type: ["e", "s"] },
  { x: 4, y: 2, type: ["s", "w"] },
  { x: 4, y: 3, type: ["n", "e"] },
  { x: 5, y: 3, type: ["e", "w"] }
];

function cloneType(type) {
  return [...type];
}

function rotateOpenings(openings, turns) {
  const order = ["n", "e", "s", "w"];
  return openings.map((dir) => order[(order.indexOf(dir) + turns + 4) % 4]);
}

function hasOpening(tile, dir) {
  return tile.openings.includes(dir);
}

function makeBoard() {
  const tiles = Array.from({ length: size }, (_, y) =>
    Array.from({ length: size }, (_, x) => ({
      x,
      y,
      openings: cloneType(pipeTypes[(x * 7 + y * 3 + level) % pipeTypes.length]),
      locked: false,
      wet: false
    }))
  );

  solution.forEach((part, index) => {
    const turns = (index + level) % 4;
    tiles[part.y][part.x].openings = rotateOpenings(part.type, turns);
  });

  tiles[start.y][start.x].locked = true;
  tiles[end.y][end.x].locked = true;
  tiles[start.y][start.x].openings = ["e", "s"];
  tiles[end.y][end.x].openings = ["e", "w"];
  return tiles;
}

function resetGame(nextLevel = 1) {
  cancelAnimationFrame(animationId);
  level = nextLevel;
  board = makeBoard();
  selected = { x: start.x, y: start.y };
  pressure = 0;
  solved = false;
  running = true;
  lastTick = performance.now();
  overlay.classList.add("hidden");
  updateStats();
  draw();
  animationId = requestAnimationFrame(tick);
}

function updateStats() {
  levelEl.textContent = String(level);
  flowEl.textContent = `${Math.min(100, Math.floor(pressure))}%`;
  scoreEl.textContent = String(score);
}

function connectedPath() {
  const visited = new Set();
  const queue = [start];

  while (queue.length) {
    const point = queue.shift();
    const key = `${point.x},${point.y}`;
    if (visited.has(key)) continue;
    visited.add(key);

    const tile = board[point.y][point.x];
    for (const dir of tile.openings) {
      const next = { x: point.x + dirs[dir].x, y: point.y + dirs[dir].y };
      if (next.x < 0 || next.y < 0 || next.x >= size || next.y >= size) continue;
      const neighbor = board[next.y][next.x];
      if (hasOpening(neighbor, dirs[dir].opposite)) queue.push(next);
    }
  }

  return visited;
}

function checkSolved() {
  const path = connectedPath();
  board.flat().forEach((tile) => {
    tile.wet = path.has(`${tile.x},${tile.y}`);
  });
  return path.has(`${end.x},${end.y}`) && hasOpening(board[end.y][end.x], "e");
}

function finish(won) {
  running = false;
  solved = won;
  cancelAnimationFrame(animationId);
  overlayTitle.textContent = won ? "Pressure Stable" : "Pipe Burst";
  overlayCopy.textContent = won
    ? "The line is connected. Start the next Pipe Panic level."
    : "The pressure hit the limit before the pipe reached the drain.";
  startBtn.textContent = won ? "Next Level" : "Try Again";
  overlay.classList.remove("hidden");
  draw();
}

function tick(now) {
  if (!running) return;
  const elapsed = now - lastTick;
  lastTick = now;
  pressure += elapsed * (0.0045 + level * 0.00035);

  if (checkSolved()) {
    score += Math.max(100, Math.floor((100 - pressure) * 12));
    updateStats();
    finish(true);
    return;
  }

  if (pressure >= 100) {
    updateStats();
    finish(false);
    return;
  }

  updateStats();
  draw();
  animationId = requestAnimationFrame(tick);
}

function rotateSelected(turns) {
  if (!running) return;
  const tile = board[selected.y][selected.x];
  if (tile.locked) return;
  tile.openings = rotateOpenings(tile.openings, turns);
  checkSolved();
  draw();
}

function selectCell(clientX, clientY) {
  const rect = canvas.getBoundingClientRect();
  const scale = canvas.width / rect.width;
  selected = {
    x: Math.max(0, Math.min(size - 1, Math.floor((clientX - rect.left) * scale / cell))),
    y: Math.max(0, Math.min(size - 1, Math.floor((clientY - rect.top) * scale / cell)))
  };
  draw();
}

function drawPipe(tile, cx, cy) {
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.lineWidth = cell * 0.22;
  ctx.strokeStyle = tile.wet ? "#54c7d8" : "#c8b26a";

  tile.openings.forEach((dir) => {
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + dirs[dir].x * cell * 0.38, cy + dirs[dir].y * cell * 0.38);
    ctx.stroke();
  });

  ctx.beginPath();
  ctx.fillStyle = tile.wet ? "#b7f6ff" : "#f2df96";
  ctx.arc(cx, cy, cell * 0.14, 0, Math.PI * 2);
  ctx.fill();
}

function draw() {
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = "#12181a";
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const tile = board[y][x];
      const px = x * cell;
      const py = y * cell;
      const cx = px + cell / 2;
      const cy = py + cell / 2;

      ctx.fillStyle = tile.locked ? "#26363a" : "#20282b";
      ctx.fillRect(px + 4, py + 4, cell - 8, cell - 8);
      ctx.strokeStyle = "rgba(255,255,255,.08)";
      ctx.strokeRect(px + 4, py + 4, cell - 8, cell - 8);
      drawPipe(tile, cx, cy);
    }
  }

  ctx.strokeStyle = solved ? "#7bd879" : "#ee6d56";
  ctx.lineWidth = 6;
  ctx.strokeRect(selected.x * cell + 10, selected.y * cell + 10, cell - 20, cell - 20);

  ctx.fillStyle = "#54c7d8";
  ctx.fillRect(0, 0, canvas.width * Math.min(1, pressure / 100), 8);
}

canvas.addEventListener("pointerdown", (event) => {
  event.preventDefault();
  selectCell(event.clientX, event.clientY);
  if (running) rotateSelected(1);
});

window.addEventListener("keydown", (event) => {
  if (event.key === "ArrowLeft") rotateSelected(-1);
  if (event.key === "ArrowRight" || event.key === " ") rotateSelected(1);
});

leftBtn.addEventListener("click", () => rotateSelected(-1));
rightBtn.addEventListener("click", () => rotateSelected(1));
restartBtn.addEventListener("click", () => resetGame(level));
startBtn.addEventListener("click", () => {
  resetGame(solved ? level + 1 : 1);
});

board = makeBoard();
checkSolved();
draw();
