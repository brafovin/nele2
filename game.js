(function () {
  "use strict";

  const game = document.getElementById("game");
  const overlay = document.getElementById("overlay");
  const startBtn = document.getElementById("startBtn");
  const scoreEl = document.getElementById("score");
  const livesEl = document.getElementById("lives");
  const timeEl = document.getElementById("time");
  const bestEl = document.getElementById("best");

  // Fruit types (emoji, points, weight for random pick)
  const FRUITS = [
    { emoji: "\uD83C\uDF49", points: 5, weight: 1, name: "Wassermelone" },
    { emoji: "\uD83C\uDF4D", points: 4, weight: 1, name: "Ananas" },
    { emoji: "\uD83C\uDF4B", points: 3, weight: 2, name: "Zitrone" },
    { emoji: "\uD83C\uDF4A", points: 3, weight: 2, name: "Orange" },
    { emoji: "\uD83C\uDF53", points: 2, weight: 3, name: "Erdbeere" },
    { emoji: "\uD83C\uDF52", points: 2, weight: 3, name: "Kirsche" },
    { emoji: "\uD83C\uDF47", points: 2, weight: 3, name: "Weintraube" },
    { emoji: "\uD83C\uDF4E", points: 1, weight: 4, name: "Apfel" },
    { emoji: "\uD83C\uDF4C", points: 3, weight: 2, name: "Banane" },
    { emoji: "\uD83E\uDD6D", points: 3, weight: 2, name: "Mango" },
  ];

  const BAD = { emoji: "\uD83E\uDEB8", name: "Qualle" }; // jellyfish
  const SUN_POWER = { emoji: "\u2600\uFE0F", name: "Sonne" };

  // Weighted fruit picker
  const fruitPool = [];
  FRUITS.forEach((f) => {
    for (let i = 0; i < f.weight; i++) fruitPool.push(f);
  });

  // State
  let state = {
    running: false,
    score: 0,
    lives: 3,
    time: 60,
    entities: [], // { el, x, y, vy, type, data, size, rotate }
    basketX: 0,
    basketW: 110,
    targetX: null,
    spawnTimer: 0,
    spawnInterval: 900,
    difficulty: 1,
    lastFrame: 0,
    timerAccum: 0,
  };

  // Basket DOM
  const basket = document.createElement("div");
  basket.className = "basket";
  basket.innerHTML =
    '<div class="handle"></div><div class="rim"></div><div class="bowl"></div>';
  game.appendChild(basket);

  function getGameRect() {
    return game.getBoundingClientRect();
  }

  function setBasketPos(x) {
    const rect = getGameRect();
    const half = state.basketW / 2;
    state.basketX = Math.max(half, Math.min(rect.width - half, x));
    basket.style.left = state.basketX + "px";
    basket.style.transform = "translateX(-50%)";
  }

  function pickFruit() {
    return fruitPool[Math.floor(Math.random() * fruitPool.length)];
  }

  function spawnEntity() {
    const rect = getGameRect();
    const el = document.createElement("div");
    el.className = "entity";

    // decide type: 10% sun, 15% jellyfish, else fruit
    const r = Math.random();
    let type, data, size;
    if (r < 0.08) {
      type = "sun";
      data = SUN_POWER;
      size = 52;
    } else if (r < 0.22) {
      type = "bad";
      data = BAD;
      size = 46;
      el.classList.add("spin");
    } else {
      type = "fruit";
      data = pickFruit();
      size = 44 + Math.floor(Math.random() * 10);
    }

    el.textContent = data.emoji;
    el.style.fontSize = size + "px";

    const x = 20 + Math.random() * (rect.width - 40);
    const y = -60;
    el.style.left = x + "px";
    el.style.top = y + "px";
    game.appendChild(el);

    const vy =
      (120 + Math.random() * 80 + state.difficulty * 40) / 1000; // px per ms
    const vx = (Math.random() - 0.5) * 0.04;

    state.entities.push({
      el,
      x,
      y,
      vx,
      vy,
      type,
      data,
      size,
    });
  }

  function removeEntity(i) {
    const e = state.entities[i];
    if (e && e.el && e.el.parentNode) e.el.parentNode.removeChild(e.el);
    state.entities.splice(i, 1);
  }

  function popup(text, x, y, cls) {
    const p = document.createElement("div");
    p.className = "popup " + (cls || "");
    p.textContent = text;
    p.style.left = x + "px";
    p.style.top = y + "px";
    game.appendChild(p);
    setTimeout(() => {
      if (p.parentNode) p.parentNode.removeChild(p);
    }, 800);
  }

  function splash(x, y, color) {
    for (let i = 0; i < 10; i++) {
      const s = document.createElement("div");
      s.className = "splash";
      s.style.left = x + "px";
      s.style.top = y + "px";
      s.style.background = color;
      const angle = (Math.PI * 2 * i) / 10;
      const dist = 30 + Math.random() * 20;
      s.style.setProperty("--dx", Math.cos(angle) * dist + "px");
      s.style.setProperty("--dy", Math.sin(angle) * dist + "px");
      game.appendChild(s);
      setTimeout(() => {
        if (s.parentNode) s.parentNode.removeChild(s);
      }, 600);
    }
  }

  function catchEntity(e, i) {
    const px = e.x;
    const py = e.y;
    if (e.type === "fruit") {
      state.score += e.data.points;
      popup("+" + e.data.points, px, py, "good");
      splash(px, py, "#ffeb3b");
    } else if (e.type === "sun") {
      state.time += 5;
      popup("+5s", px, py, "time");
      splash(px, py, "#fff59d");
    } else if (e.type === "bad") {
      state.lives--;
      popup("AU!", px, py, "bad");
      splash(px, py, "#e91e63");
      basket.classList.add("hit");
      setTimeout(() => basket.classList.remove("hit"), 300);
    }
    removeEntity(i);
    updateHud();
    if (state.lives <= 0) endGame();
  }

  function updateHud() {
    scoreEl.textContent = state.score;
    livesEl.textContent = "\u2764".repeat(Math.max(0, state.lives)) || "\u2014";
    timeEl.textContent = Math.max(0, Math.ceil(state.time));
  }

  function loop(ts) {
    if (!state.running) return;
    const dt = Math.min(50, ts - state.lastFrame || 16);
    state.lastFrame = ts;

    // smoothly follow target (mouse/touch)
    if (state.targetX !== null) {
      const diff = state.targetX - state.basketX;
      setBasketPos(state.basketX + diff * Math.min(1, dt / 120));
    }

    // Timer
    state.timerAccum += dt;
    if (state.timerAccum >= 1000) {
      state.time -= Math.floor(state.timerAccum / 1000);
      state.timerAccum %= 1000;
      updateHud();
      if (state.time <= 0) {
        endGame();
        return;
      }
    }

    // Difficulty ramp
    state.difficulty = 1 + (60 - state.time) / 30;

    // Spawn
    state.spawnTimer += dt;
    const interval = Math.max(300, state.spawnInterval - state.difficulty * 80);
    if (state.spawnTimer >= interval) {
      state.spawnTimer = 0;
      spawnEntity();
    }

    const rect = getGameRect();
    const basketTop = rect.height - rect.height * 0.04 - 70;
    const basketLeft = state.basketX - state.basketW / 2 + 8;
    const basketRight = state.basketX + state.basketW / 2 - 8;

    // Update entities
    for (let i = state.entities.length - 1; i >= 0; i--) {
      const e = state.entities[i];
      e.y += e.vy * dt;
      e.x += e.vx * dt;
      if (e.x < 10 || e.x > rect.width - 10) e.vx *= -1;
      e.el.style.top = e.y + "px";
      e.el.style.left = e.x + "px";

      // Collision with basket bowl (rough circle vs rect)
      const cx = e.x;
      const cy = e.y + e.size / 2;
      if (
        cy >= basketTop &&
        cy <= basketTop + 60 &&
        cx >= basketLeft &&
        cx <= basketRight
      ) {
        catchEntity(e, i);
        continue;
      }

      // Off screen
      if (e.y > rect.height + 60) {
        if (e.type === "fruit") {
          // Missed fruit is okay, but heavier penalty for high value? Keep gentle.
        }
        removeEntity(i);
      }
    }

    requestAnimationFrame(loop);
  }

  function startGame() {
    // Clear any leftover entities
    while (state.entities.length) removeEntity(0);

    state.running = true;
    state.score = 0;
    state.lives = 3;
    state.time = 60;
    state.spawnTimer = 0;
    state.spawnInterval = 900;
    state.difficulty = 1;
    state.lastFrame = performance.now();
    state.timerAccum = 0;

    updateHud();
    overlay.classList.add("hidden");

    const rect = getGameRect();
    setBasketPos(rect.width / 2);
    state.targetX = null;

    requestAnimationFrame(loop);
  }

  function endGame() {
    state.running = false;
    // Clear entities
    while (state.entities.length) removeEntity(0);

    const best = Math.max(
      parseInt(localStorage.getItem("nele2_best") || "0", 10),
      state.score
    );
    localStorage.setItem("nele2_best", best);
    bestEl.textContent = best;

    const panel = overlay.querySelector(".panel");
    panel.innerHTML =
      '<h1>\u{1F3D6}\uFE0F Urlaub vorbei!</h1>' +
      '<p class="subtitle">Wie war dein Sommer am Strand?</p>' +
      '<div class="result">Du hast <strong>' +
      state.score +
      "</strong> Punkte gesammelt.<br>" +
      (state.score >= best && state.score > 0
        ? "\u{1F3C6} Neuer Rekord!"
        : "Bestleistung: " + best) +
      "</div>" +
      '<button id="startBtn" class="start-btn">Noch mal spielen!</button>';
    document.getElementById("startBtn").addEventListener("click", resetPanel);
    overlay.classList.remove("hidden");
  }

  function resetPanel() {
    startGame();
  }

  // Input handlers
  function onMouseMove(ev) {
    if (!state.running) return;
    const rect = getGameRect();
    state.targetX = ev.clientX - rect.left;
  }
  function onTouchMove(ev) {
    if (!state.running) return;
    if (ev.touches && ev.touches[0]) {
      const rect = getGameRect();
      state.targetX = ev.touches[0].clientX - rect.left;
      ev.preventDefault();
    }
  }
  function onKeyDown(ev) {
    if (!state.running) return;
    const step = 40;
    if (ev.key === "ArrowLeft" || ev.key === "a") {
      state.targetX = null;
      setBasketPos(state.basketX - step);
    } else if (ev.key === "ArrowRight" || ev.key === "d") {
      state.targetX = null;
      setBasketPos(state.basketX + step);
    }
  }

  window.addEventListener("mousemove", onMouseMove);
  window.addEventListener("touchmove", onTouchMove, { passive: false });
  window.addEventListener("keydown", onKeyDown);
  window.addEventListener("resize", () => {
    setBasketPos(state.basketX);
  });

  startBtn.addEventListener("click", startGame);

  // Init HUD with stored best
  bestEl.textContent = localStorage.getItem("nele2_best") || "0";
  const initRect = getGameRect();
  setBasketPos(initRect.width / 2);
})();
