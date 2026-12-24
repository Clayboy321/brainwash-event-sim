(() => {
  const COURSE_LENGTH = 1200;
  const COURSE_SPEED = 190;
  const JUMP_DURATION = 900;
  const JUMP_HEIGHT = 105;
  const WALL_DISTANCE = 1060;
  const OBSTACLES = [230, 430, 630, 820];

  const screen = document.getElementById("parkour-screen");
  const bossStage = document.getElementById("boss-stage");
  const world = document.getElementById("parkour-world");
  const obstacleElements = document.querySelectorAll(".parkour-obstacle");
  const splats = document.getElementById("parkour-splats");
  const smearButtons = document.querySelectorAll(".parkour-smear-action");
  const progressFill = document.getElementById("parkour-progress-fill");
  const progressMeter = document.getElementById("parkour-progress");
  const status = document.getElementById("parkour-status");
  const keysDown = new Set();
  let hooks = null;
  let animationFrame = 0;
  let lastFrameAt = 0;
  let playerX = 0;
  let playerProgress = 0;
  let jumpElapsed = JUMP_DURATION;
  let yaw = 0;
  let lookPointer = null;
  let lastPointerX = 0;
  let splatCount = 0;

  function isUnlocked() {
    return Boolean(hooks && hooks.isUnlocked());
  }

  function renderProgress(jumpHeight) {
    const progress = Math.round(playerProgress / COURSE_LENGTH * 100);
    progressFill.style.width = `${progress}%`;
    progressMeter.setAttribute("aria-valuenow", String(progress));
    smearButtons.forEach((button) => { button.disabled = playerProgress < WALL_DISTANCE; });
    obstacleElements.forEach((obstacle, index) => {
      obstacle.hidden = playerProgress > OBSTACLES[index] + 80;
    });
    screen.style.setProperty("--jump-height", `${jumpHeight}px`);
    screen.style.setProperty("--player-progress", `${playerProgress}px`);
    world.style.transform = `translate3d(${-playerX}px, ${jumpHeight}px, 0) rotateY(${yaw}deg)`;
  }

  function stopLoop() {
    if (animationFrame) window.cancelAnimationFrame(animationFrame);
    animationFrame = 0;
    keysDown.clear();
  }

  function startLoop() {
    if (animationFrame || screen.hidden) return;
    lastFrameAt = performance.now();
    const step = (now) => {
      if (screen.hidden || !isUnlocked()) {
        stopLoop();
        return;
      }
      const elapsed = Math.min(0.05, Math.max(0, (now - lastFrameAt) / 1000));
      lastFrameAt = now;
      const oldProgress = playerProgress;
      const forward = Number(keysDown.has("w") || keysDown.has("arrowup"))
        - Number(keysDown.has("s") || keysDown.has("arrowdown"));
      const sideways = Number(keysDown.has("d") || keysDown.has("arrowright"))
        - Number(keysDown.has("a") || keysDown.has("arrowleft"));
      playerProgress = Math.max(0, Math.min(COURSE_LENGTH, playerProgress + forward * COURSE_SPEED * elapsed));
      playerX = Math.max(-300, Math.min(300, playerX + sideways * 260 * elapsed));

      jumpElapsed = Math.min(JUMP_DURATION, jumpElapsed + elapsed * 1000);
      const jumpProgress = Math.min(1, jumpElapsed / JUMP_DURATION);
      const jumpHeight = jumpProgress < 1 ? Math.sin(jumpProgress * Math.PI) * JUMP_HEIGHT : 0;
      const obstacle = OBSTACLES.find((distance) => oldProgress < distance && playerProgress >= distance);
      if (obstacle !== undefined) {
        if (jumpProgress >= 0.08 && jumpProgress <= 0.94) {
          status.textContent = "Nice jump! Keep moving toward the finish wall.";
        } else {
          playerProgress = Math.max(0, obstacle - 90);
          status.textContent = "Bonk! Jump over the barrier and try that section again.";
        }
      }
      if (playerProgress >= COURSE_LENGTH) {
        status.textContent = window.matchMedia("(max-width: 600px), (hover: none) and (pointer: coarse)").matches
          ? "Course cleared! Tap SPLAT WALL to decorate the finish."
          : "Course cleared! Walk up to the wall and press E or SPLAT WALL.";
      }
      renderProgress(jumpHeight);
      animationFrame = window.requestAnimationFrame(step);
    };
    animationFrame = window.requestAnimationFrame(step);
  }

  function resetCourse() {
    stopLoop();
    playerX = 0;
    playerProgress = 0;
    jumpElapsed = JUMP_DURATION;
    yaw = 0;
    splatCount = 0;
    splats.replaceChildren();
    status.textContent = window.matchMedia("(max-width: 600px), (hover: none) and (pointer: coarse)").matches
      ? "Use arrows to move · tap JUMP over barriers · reach the wall to splat"
      : "WASD / arrows to move · Space to jump · E to splat the wall";
    renderProgress(0);
  }

  function enter() {
    if (!isUnlocked()) return;
    resetCourse();
    document.getElementById("boss-screen").classList.add("parkour-active");
    bossStage.hidden = true;
    screen.hidden = false;
    screen.focus({ preventScroll: true });
    startLoop();
  }

  function exit() {
    stopLoop();
    screen.hidden = true;
    document.getElementById("boss-screen").classList.remove("parkour-active");
    bossStage.hidden = false;
    document.getElementById("boss-parkour").focus({ preventScroll: true });
  }

  function jump() {
    if (screen.hidden || !isUnlocked()) return;
    if (jumpElapsed >= JUMP_DURATION) jumpElapsed = 0;
  }

  function splatWall() {
    if (screen.hidden || !isUnlocked()) return;
    if (playerProgress < WALL_DISTANCE) {
      status.textContent = "Get to the finish wall first!";
      return;
    }
    const mark = document.createElement("span");
    mark.className = "parkour-splat";
    mark.setAttribute("aria-hidden", "true");
    mark.style.left = `${18 + Math.random() * 64}%`;
    mark.style.top = `${18 + Math.random() * 64}%`;
    mark.style.setProperty("--splat-rotation", `${Math.round(Math.random() * 70 - 35)}deg`);
    splats.append(mark);
    splatCount++;
    status.textContent = `Cartoon wall splat ${splatCount}! Keep decorating the finish wall.`;
  }

  function handleKeyDown(event) {
    if (screen.hidden || !isUnlocked() || event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement) return;
    const key = event.key.toLowerCase();
    if (["w", "a", "s", "d", "arrowup", "arrowdown", "arrowleft", "arrowright", " "].includes(key)) {
      event.preventDefault();
      keysDown.add(key === " " ? "space" : key);
    }
    if (key === " " && !event.repeat) jump();
    if (key === "e" && !event.repeat) splatWall();
  }

  function handleKeyUp(event) {
    const key = event.key.toLowerCase();
    keysDown.delete(key === " " ? "space" : key);
  }

  function render(options) {
    if (!options.unlocked) {
      if (!screen.hidden) exit();
      document.getElementById("boss-parkour").hidden = true;
      return;
    }
    document.getElementById("boss-parkour").hidden = false;
  }

  function initialize(options) {
    hooks = options;
    document.getElementById("boss-parkour").addEventListener("click", enter);
    document.getElementById("parkour-exit").addEventListener("click", exit);
    document.getElementById("parkour-restart").addEventListener("click", () => {
      if (screen.hidden || !isUnlocked()) return;
      resetCourse();
      startLoop();
      screen.focus({ preventScroll: true });
    });
    document.getElementById("parkour-jump").addEventListener("click", jump);
    smearButtons.forEach((button) => button.addEventListener("click", splatWall));
    screen.addEventListener("pointerdown", (event) => {
      if (screen.hidden || event.target.closest("button")) return;
      lookPointer = event.pointerId;
      lastPointerX = event.clientX;
      screen.classList.add("dragging");
      screen.setPointerCapture(event.pointerId);
    });
    screen.addEventListener("pointermove", (event) => {
      if (event.pointerId !== lookPointer) return;
      yaw = Math.max(-24, Math.min(24, yaw + (event.clientX - lastPointerX) * 0.12));
      lastPointerX = event.clientX;
      renderProgress(0);
    });
    const stopLooking = (event) => {
      if (event.pointerId !== lookPointer) return;
      lookPointer = null;
      screen.classList.remove("dragging");
    };
    screen.addEventListener("pointerup", stopLooking);
    screen.addEventListener("pointercancel", stopLooking);
    document.querySelectorAll("[data-parkour-hold]").forEach((button) => {
      const key = button.dataset.parkourHold;
      button.addEventListener("pointerdown", (event) => {
        event.preventDefault();
        keysDown.add(key);
        button.setPointerCapture(event.pointerId);
      });
      const release = () => keysDown.delete(key);
      button.addEventListener("pointerup", release);
      button.addEventListener("pointercancel", release);
      button.addEventListener("lostpointercapture", release);
    });
    document.addEventListener("keydown", handleKeyDown);
    document.addEventListener("keyup", handleKeyUp);
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "hidden") keysDown.clear();
    });
  }

  window.GorillaParkour = { initialize, render };
})();
