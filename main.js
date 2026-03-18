(() => {
  "use strict";

  // =========================
  // Configuration
  // =========================
  const GRID_SIZE = 25; // 25x25 grid
  const CELL_SIZE = 20; // pixels per cell (canvas is 500x500)

  const START_MOVE_MS = 140; // initial time between snake moves
  const SPEEDUP_PER_SCORE_MS = 3; // nice-to-have: increase speed as score grows
  const MIN_MOVE_MS = 60; // cap speed

  // Colors (use fixed hex so canvas rendering works consistently)
  const COLORS = {
    snake: "#37ff8b",
    snakeHead: "#b6ffd6",
    food: "#ff3b3b",
    grid: "rgba(255, 255, 255, 0.06)"
  };

  // =========================
  // DOM elements
  // =========================
  const canvas = document.getElementById("gameCanvas");
  const ctx = canvas.getContext("2d");

  const scoreEl = document.getElementById("score");

  const overlay = document.getElementById("overlay");
  const overlayTitle = document.getElementById("overlayTitle");
  const overlayMsg = document.getElementById("overlayMsg");

  // =========================
  // Game state
  // =========================
  let snake = [];
  let food = { x: 0, y: 0 };

  // Current direction the snake is moving
  let dir = { x: 1, y: 0 };
  // Desired direction from key presses (applied on the next movement step)
  let nextDir = { x: 1, y: 0 };

  let score = 0;
  let state = "playing"; // "playing" | "gameOver"

  // Timing for requestAnimationFrame + fixed-step movement
  let lastTime = 0;
  let accumulator = 0;

  // =========================
  // Utility helpers
  // =========================
  function posKey(x, y) {
    return `${x},${y}`;
  }

  function opposite(a, b) {
    return a.x === -b.x && a.y === -b.y;
  }

  function clampMoveSpeedMs() {
    // As score increases, move faster (lower ms per step)
    const ms = START_MOVE_MS - score * SPEEDUP_PER_SCORE_MS;
    return Math.max(MIN_MOVE_MS, ms);
  }

  // =========================
  // Initialization
  // =========================
  function initGame() {
    score = 0;
    state = "playing";
    scoreEl.textContent = "0";

    // Start the snake near the center, moving right
    const startX = Math.floor(GRID_SIZE / 2) - 2;
    const startY = Math.floor(GRID_SIZE / 2);

    snake = [
      { x: startX, y: startY },
      { x: startX + 1, y: startY },
      { x: startX + 2, y: startY }
    ];

    dir = { x: 1, y: 0 };
    nextDir = { x: 1, y: 0 };

    overlay.classList.remove("show");

    spawnFood(); // random food not on snake

    // Reset timing
    lastTime = 0;
    accumulator = 0;
  }

  // =========================
  // Food spawning
  // =========================
  function spawnFood() {
    const snakeSet = new Set(snake.map(s => posKey(s.x, s.y)));

    // Pick random cells until we find one that's not on the snake.
    // (Good enough for typical grid sizes.)
    let x = 0;
    let y = 0;
    do {
      x = Math.floor(Math.random() * GRID_SIZE);
      y = Math.floor(Math.random() * GRID_SIZE);
    } while (snakeSet.has(posKey(x, y)));

    food = { x, y };
  }

  // =========================
  // Collision detection
  // =========================
  function isWallCollision(head) {
    return head.x < 0 || head.x >= GRID_SIZE || head.y < 0 || head.y >= GRID_SIZE;
  }

  function isSelfCollision(head, willGrow) {
    // When we're NOT growing, the tail will be removed this tick (so moving into the current tail cell is allowed).
    if (!willGrow) {
      return snake.slice(1).some(seg => seg.x === head.x && seg.y === head.y); // ignore current tail (snake[0])
    }

    // When growing, the tail stays, so any overlap is a collision.
    return snake.some(seg => seg.x === head.x && seg.y === head.y);
  }

  // =========================
  // Sound effects (nice-to-have)
  // =========================
  let audioCtx = null;

  function beep({ frequency = 440, duration = 0.12, type = "square", volume = 0.06 }) {
    // Some browsers require a user interaction before creating AudioContext.
    try {
      if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();

      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();

      osc.type = type;
      osc.frequency.value = frequency;
      gain.gain.value = volume;

      osc.connect(gain);
      gain.connect(audioCtx.destination);

      const now = audioCtx.currentTime;
      osc.start(now);
      osc.stop(now + duration);
    } catch {
      // If audio isn't available, ignore silently.
    }
  }

  function playEatSound() {
    beep({ frequency: 660, duration: 0.10, type: "square", volume: 0.06 });
    setTimeout(() => beep({ frequency: 990, duration: 0.08, type: "square", volume: 0.05 }), 60);
  }

  function playGameOverSound() {
    beep({ frequency: 260, duration: 0.16, type: "sawtooth", volume: 0.05 });
    setTimeout(() => beep({ frequency: 140, duration: 0.22, type: "sawtooth", volume: 0.05 }), 90);
  }

  // =========================
  // Game over + restart
  // =========================
  function setGameOver() {
    state = "gameOver";

    overlayTitle.textContent = "Game Over - Press R to Restart";
    overlayMsg.textContent = "Press R to try again";
    overlay.classList.add("show");

    playGameOverSound();
  }

  function restart() {
    initGame();
    // The requestAnimationFrame loop keeps running; initGame flips state back to "playing".
  }

  // =========================
  // Movement update
  // =========================
  function update() {
    if (state !== "playing") return;

    // Apply input on step boundary and prevent reversing into yourself.
    if (!opposite(nextDir, dir)) {
      dir = nextDir;
    }

    const head = snake[snake.length - 1];
    const newHead = { x: head.x + dir.x, y: head.y + dir.y };
    const willGrow = newHead.x === food.x && newHead.y === food.y;

    // Collisions (wall and self)
    if (isWallCollision(newHead) || isSelfCollision(newHead, willGrow)) {
      setGameOver();
      return;
    }

    // Move snake: add new head
    snake.push(newHead);

    // If we ate food: score increases and snake grows (do not remove tail)
    if (willGrow) {
      score += 1;
      scoreEl.textContent = String(score);
      playEatSound();
      spawnFood();
    } else {
      // Normal move: remove tail
      snake.shift();
    }
  }

  // =========================
  // Rendering
  // =========================
  function drawCell(x, y, color, inset = 3) {
    const px = x * CELL_SIZE;
    const py = y * CELL_SIZE;

    // inset avoids ugly edges and makes it look "grid-snapped"
    ctx.fillStyle = color;
    ctx.fillRect(px + inset, py + inset, CELL_SIZE - inset * 2, CELL_SIZE - inset * 2);
  }

  function draw() {
    // Clear
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    // Subtle grid
    ctx.strokeStyle = COLORS.grid;
    ctx.lineWidth = 1;

    for (let i = 0; i <= GRID_SIZE; i++) {
      const p = i * CELL_SIZE;

      ctx.beginPath();
      ctx.moveTo(p, 0);
      ctx.lineTo(p, canvas.height);
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(0, p);
      ctx.lineTo(canvas.width, p);
      ctx.stroke();
    }

    // Food
    drawCell(food.x, food.y, COLORS.food, 2);

    // Snake (body then head for color distinction)
    for (let i = 0; i < snake.length; i++) {
      const seg = snake[i];
      const isHead = i === snake.length - 1;
      drawCell(seg.x, seg.y, isHead ? COLORS.snakeHead : COLORS.snake, 3);

      // Small highlight for a "glow" effect
      if (isHead) {
        ctx.fillStyle = "rgba(182, 255, 214, 0.18)";
        const px = seg.x * CELL_SIZE;
        const py = seg.y * CELL_SIZE;
        ctx.fillRect(px + 5, py + 5, CELL_SIZE - 10, CELL_SIZE - 10);
      }
    }
  }

  // =========================
  // Main loop (requestAnimationFrame + fixed step)
  // =========================
  function gameLoop(timestamp) {
    if (!lastTime) lastTime = timestamp;
    const delta = timestamp - lastTime;
    lastTime = timestamp;

    // Avoid huge jumps when tab was inactive
    accumulator = Math.min(1000, accumulator + delta);

    const moveMs = clampMoveSpeedMs();

    // Step as many times as needed to "catch up"
    if (state === "playing") {
      while (accumulator >= moveMs) {
        update();
        accumulator -= moveMs;
        if (state !== "playing") break; // stop moving when game over
      }
    }

    draw();

    // Always keep looping; state controls movement.
    requestAnimationFrame(gameLoop);
  }

  // =========================
  // Input handling
  // =========================
  function handleInput(e) {
    const key = e.key;
    let candidate = null;

    if (key === "ArrowUp") candidate = { x: 0, y: -1 };
    else if (key === "ArrowDown") candidate = { x: 0, y: 1 };
    else if (key === "ArrowLeft") candidate = { x: -1, y: 0 };
    else if (key === "ArrowRight") candidate = { x: 1, y: 0 };
    else if (key === "r" || key === "R") {
      e.preventDefault();
      restart();
      return;
    } else {
      return;
    }

    // Prevent reversing into yourself (e.g., can't go directly left when moving right).
    if (!opposite(candidate, dir)) {
      nextDir = candidate;
    }

    // Prevent arrow keys from scrolling the page.
    e.preventDefault();
  }

  function bindEvents() {
    document.addEventListener("keydown", handleInput, { passive: false });
  }

  // =========================
  // Start
  // =========================
  function start() {
    // Ensure canvas uses expected pixel dimensions.
    canvas.width = GRID_SIZE * CELL_SIZE;
    canvas.height = GRID_SIZE * CELL_SIZE;
    ctx.imageSmoothingEnabled = false;

    // Ensure arrow keys work without clicking.
    window.focus();
    canvas.focus({ preventScroll: true });

    bindEvents();
    initGame();

    // Kick off animation loop
    requestAnimationFrame(gameLoop);
  }

  start();
})();

