(() => {
  const MAX_PLAYER_HEALTH = 10000;
  const MAX_BOSS_HEALTH = 500000;
  const PROJECTILE_DAMAGE = 1000;
  const PROJECTILE_INTERVAL = 1900;
  const PROJECTILE_FLIGHT = 2300;
  const weaponStats = {
    ar15: { label: "AR-15", damage: 6500, interval: 500 },
    smg: { label: "SMG", damage: 1700, interval: 130 }
  };

  const screen = document.getElementById("boss-screen");
  const stage = document.getElementById("boss-stage");
  const world = document.getElementById("boss-world");
  const video = document.getElementById("boss-video");
  const menuVideo = document.getElementById("boss-menu-video");
  const titan = document.getElementById("boss-titan");
  const projectileLayer = document.getElementById("boss-projectiles");
  const loadout = document.getElementById("boss-loadout");
  const endCard = document.getElementById("boss-end-card");
  const weaponDisplay = document.getElementById("boss-weapon");
  const damageFlash = document.getElementById("boss-damage-flash");
  const fireButton = document.getElementById("boss-fire-button");
  const soundButton = document.getElementById("boss-sound-toggle");
  const playerHealthFill = document.getElementById("player-health-fill");
  const bossHealthFill = document.getElementById("boss-health-fill");
  const keysDown = new Set();
  const firePointerIds = new Set();
  const projectiles = [];

  let hooks = null;
  let animationFrame = 0;
  let lastFrameAt = 0;
  let nextAttackAt = 0;
  let nextShotAt = 0;
  let lastSaveAt = 0;
  let playerX = 0;
  let playerDepth = 0;
  let keyboardFireHeld = false;
  let soundOn = true;
  let mediaErrorText = "";
  let audioHintText = "";

  function fight() {
    return hooks.getFight();
  }

  function isActive() {
    const currentFight = fight();
    return hooks && hooks.getPrestige() >= 8 && currentFight.started
      && currentFight.playerHealth > 0 && currentFight.bossHealth > 0;
  }

  function isFiring() {
    return keyboardFireHeld || firePointerIds.size > 0;
  }

  function clearInput() {
    keysDown.clear();
    firePointerIds.clear();
    keyboardFireHeld = false;
  }

  function releaseFirePointer(event) {
    if (event && Number.isInteger(event.pointerId)) firePointerIds.delete(event.pointerId);
  }

  function persist(force = false) {
    const now = Date.now();
    if (!force && now - lastSaveAt < 900) return;
    lastSaveAt = now;
    hooks.save();
  }

  function renderHealth() {
    const currentFight = fight();
    const playerHealth = Math.max(0, Math.min(MAX_PLAYER_HEALTH, currentFight.playerHealth));
    const bossHealth = Math.max(0, Math.min(MAX_BOSS_HEALTH, currentFight.bossHealth));
    playerHealthFill.style.width = `${playerHealth / MAX_PLAYER_HEALTH * 100}%`;
    bossHealthFill.style.width = `${bossHealth / MAX_BOSS_HEALTH * 100}%`;
    playerHealthFill.parentElement.setAttribute("aria-valuenow", String(playerHealth));
    bossHealthFill.parentElement.setAttribute("aria-valuenow", String(bossHealth));
    document.getElementById("player-health-value").textContent = `${playerHealth.toLocaleString()} / ${MAX_PLAYER_HEALTH.toLocaleString()}`;
    document.getElementById("boss-health-value").textContent = `${bossHealth.toLocaleString()} / ${MAX_BOSS_HEALTH.toLocaleString()}`;
  }

  function updateEndCard() {
    const currentFight = fight();
    const defeated = currentFight.bossHealth <= 0 || currentFight.defeated;
    const playerDown = currentFight.playerHealth <= 0;
    screen.classList.toggle("boss-menu", !currentFight.started || defeated || playerDown);
    endCard.hidden = !currentFight.started || (!defeated && !playerDown);
    if (!endCard.hidden) {
      if (defeated) currentFight.cleared = true;
      document.getElementById("boss-end-kicker").textContent = defeated ? "BOSS DEFEATED" : "ENCOUNTER OVER";
      document.getElementById("boss-end-title").textContent = defeated ? "Transmission cleared!" : "Brain Cell Titan got you";
      document.getElementById("boss-end-copy").textContent = defeated
        ? "You beat the Prestige 8 boss! Gorilla Parkour is unlocked: jump the course in first person, then decorate the finish wall."
        : "Your health reached zero. Choose retry to restore your health and face the boss again.";
      document.getElementById("boss-parkour").hidden = !currentFight.cleared;
      document.getElementById("boss-retry").textContent = defeated ? "FIGHT AGAIN" : "RETRY FIGHT";
      document.getElementById("boss-continue-prestige").hidden = !defeated;
    }
  }

  function updateHud() {
    const currentFight = fight();
    const selectedWeapon = weaponStats[currentFight.weapon];
    const activeFight = isActive();
    renderHealth();
    loadout.hidden = currentFight.started;
    updateEndCard();
    document.getElementById("boss-parkour").hidden = !currentFight.cleared || !window.GorillaParkour;
    weaponDisplay.classList.toggle("smg", currentFight.weapon === "smg");
    weaponDisplay.hidden = !activeFight;
    fireButton.hidden = !activeFight;
    document.querySelector(".boss-touch-pad").hidden = !activeFight;
    soundButton.textContent = `♫ SOUND: ${soundOn ? "ON" : "OFF"}`;
    const mobileLayout = window.matchMedia("(max-width: 600px), (hover: none) and (pointer: coarse)").matches;
    const controlsHint = mobileLayout
      ? `${selectedWeapon ? `${selectedWeapon.label} · ` : ""}D-pad: move · Hold FIRE to shoot`
      : selectedWeapon
        ? `${selectedWeapon.label} · WASD / arrows: move & dodge · Click / Space: fire`
        : "WASD / arrows: move & dodge · Click / Space: fire";
    const statusHint = mediaErrorText || audioHintText;
    document.getElementById("boss-controls-hint").textContent = statusHint
      ? `${controlsHint} · ${statusHint}`
      : controlsHint;
  }

  function render(options) {
    if (!hooks) return;
    const unlocked = options.prestige === 8;
    document.body.classList.toggle("boss-mode", unlocked);
    screen.hidden = !unlocked;
    screen.classList.toggle("boss-menu", unlocked && (!fight().started || fight().cleared || fight().defeated));
    soundOn = options.soundOn;
    if (!unlocked) {
      stopLoop();
      video.pause();
      video.muted = true;
      menuVideo.pause();
      return;
    }
    updateHud();
    if (isActive()) startLoop();
    else stopLoop();
    syncVideoSound();
  }

  function syncVideoSound() {
    const fightActive = isActive();
    const menuVisible = screen.classList.contains("boss-menu") || screen.classList.contains("parkour-active");
    menuVideo.muted = !soundOn || !menuVisible;
    if (menuVisible && menuVideo.paused) {
      const menuPlayback = menuVideo.play();
      if (menuPlayback) menuPlayback.catch(() => {
        menuVideo.muted = true;
        menuVideo.play().catch(() => {});
        if (soundOn) {
          audioHintText = "Tap SOUND to enable the menu video's audio.";
          updateHud();
        }
      });
    } else if (!menuVisible && !menuVideo.paused) menuVideo.pause();
    video.muted = !soundOn || !fightActive;
    if (fightActive && video.paused) {
      const playback = video.play();
      if (playback) {
        playback.catch((error) => {
          if (error.name === "AbortError") return;
          if (video.error) {
            showMediaError();
            return;
          }
          video.muted = true;
          video.play().catch(() => {});
          if (soundOn) audioHintText = "Tap SOUND to enable the boss video's audio.";
          updateHud();
        });
      }
    } else if (!fightActive && !video.paused) video.pause();
  }

  function setSoundOn(value) {
    soundOn = value;
    audioHintText = "";
    if (hooks && hooks.getPrestige() >= 8) syncVideoSound();
  }

  function showMediaError() {
    if (!video.error) return;
    mediaErrorText = video.error.code === 4
      ? "This browser could not decode the supplied MP4. Use a browser with H.264/AAC support."
      : "The boss video could not be loaded. Check the MP4 file and browser support.";
    updateHud();
  }

  function fitBossVideoFrame() {
    if (video.videoWidth && video.videoHeight) {
      titan.classList.toggle("portrait", video.videoHeight > video.videoWidth);
    }
  }

  function startLoop() {
    if (animationFrame || !isActive()) return;
    lastFrameAt = performance.now();
    nextAttackAt = lastFrameAt + 1400;
    const step = (now) => {
      if (!isActive()) {
        animationFrame = 0;
        return;
      }
      const elapsed = Math.min(0.05, Math.max(0, (now - lastFrameAt) / 1000));
      lastFrameAt = now;
      movePlayer(elapsed);
      if (isFiring()) fireShot(now);
      if (!isActive()) {
        animationFrame = 0;
        return;
      }
      updateProjectiles(now);
      if (!isActive()) {
        animationFrame = 0;
        return;
      }
      if (now >= nextAttackAt) {
        throwBrainCell(now);
        nextAttackAt = now + PROJECTILE_INTERVAL;
      }
      animationFrame = window.requestAnimationFrame(step);
    };
    animationFrame = window.requestAnimationFrame(step);
  }

  function stopLoop() {
    if (animationFrame) window.cancelAnimationFrame(animationFrame);
    animationFrame = 0;
    clearInput();
    projectiles.splice(0).forEach((projectile) => projectile.element.remove());
  }

  function movePlayer(elapsed) {
    const horizontal = Number(keysDown.has("d") || keysDown.has("arrowright"))
      - Number(keysDown.has("a") || keysDown.has("arrowleft"));
    const depth = Number(keysDown.has("s") || keysDown.has("arrowdown"))
      - Number(keysDown.has("w") || keysDown.has("arrowup"));
    playerX = Math.max(-320, Math.min(320, playerX + horizontal * 300 * elapsed));
    playerDepth = Math.max(-120, Math.min(120, playerDepth + depth * 230 * elapsed));
    world.style.transform = `translate3d(${-playerX * 0.18}px, ${playerDepth * 0.08}px, 0)`;
  }

  function throwBrainCell(now) {
    const element = document.createElement("div");
    element.className = "boss-brain-cell";
    element.textContent = "🧠";
    projectileLayer.append(element);
    projectiles.push({
      element,
      startedAt: now,
      startX: (Math.random() - 0.5) * 280,
      targetX: playerX + (Math.random() - 0.5) * 260,
      hit: false
    });
  }

  function updateProjectiles(now) {
    for (let index = projectiles.length - 1; index >= 0; index--) {
      const projectile = projectiles[index];
      const progress = Math.min(1, (now - projectile.startedAt) / PROJECTILE_FLIGHT);
      const x = projectile.startX + (projectile.targetX - projectile.startX) * progress;
      const y = -25 - Math.sin(progress * Math.PI) * 105 + progress * 50;
      const z = -920 + progress * 820;
      const scale = 0.45 + progress * 1.7;
      projectile.element.style.transform = `translate3d(${x}px, ${y}px, ${z}px) rotate(${progress * 250}deg) scale(${scale})`;
      if (progress < 1) continue;

      if (!projectile.hit && Math.abs(projectile.targetX - playerX) < 94 && Math.abs(playerDepth) < 110) {
        projectile.hit = true;
        const currentFight = fight();
        currentFight.playerHealth = Math.max(0, currentFight.playerHealth - PROJECTILE_DAMAGE);
        damageFlash.classList.remove("active");
        void damageFlash.offsetWidth;
        damageFlash.classList.add("active");
        renderHealth();
        persist(true);
        if (currentFight.playerHealth === 0) endFight();
      }
      projectile.element.remove();
      projectiles.splice(index, 1);
    }
  }

  function fireShot(now) {
    if (now < nextShotAt || !isActive()) return;
    const currentFight = fight();
    const stats = weaponStats[currentFight.weapon];
    if (!stats) return;
    nextShotAt = now + stats.interval;
    currentFight.bossHealth = Math.max(0, currentFight.bossHealth - stats.damage);
    currentFight.defeated = currentFight.bossHealth === 0;
    if (currentFight.defeated) currentFight.cleared = true;
    titan.classList.remove("hit");
    void titan.offsetWidth;
    titan.classList.add("hit");
    weaponDisplay.classList.remove("firing");
    void weaponDisplay.offsetWidth;
    weaponDisplay.classList.add("firing");
    renderHealth();
    updateEndCard();
    persist();
    if (currentFight.defeated) {
      persist(true);
      stopLoop();
      hooks.onClear();
    }
  }

  function endFight() {
    updateHud();
    syncVideoSound();
    persist(true);
    stopLoop();
  }

  function startFight(weapon) {
    if (!weaponStats[weapon]) return;
    const currentFight = fight();
    currentFight.weapon = weapon;
    currentFight.started = true;
    screen.classList.remove("boss-menu");
    if (!currentFight.defeated) currentFight.playerHealth = Math.max(1, currentFight.playerHealth);
    updateHud();
    syncVideoSound();
    persist(true);
    startLoop();
    stage.focus({ preventScroll: true });
  }

  function retryFight() {
    const currentFight = fight();
    currentFight.playerHealth = MAX_PLAYER_HEALTH;
    currentFight.bossHealth = MAX_BOSS_HEALTH;
    currentFight.defeated = false;
    currentFight.started = true;
    playerX = 0;
    playerDepth = 0;
    world.style.transform = "";
    updateHud();
    syncVideoSound();
    persist(true);
    startLoop();
    stage.focus({ preventScroll: true });
  }

  function handleKeyDown(event) {
    if (!isActive() || event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement) return;
    const key = event.key.toLowerCase();
    if (["w", "a", "s", "d", "arrowup", "arrowdown", "arrowleft", "arrowright", " "].includes(key)) {
      event.preventDefault();
      keysDown.add(key === " " ? "space" : key);
    }
    if (key === " " && !event.repeat) {
      keyboardFireHeld = true;
      fireShot(performance.now());
    }
  }

  function handleKeyUp(event) {
    const key = event.key.toLowerCase();
    keysDown.delete(key === " " ? "space" : key);
    if (key === " ") keyboardFireHeld = false;
  }

  function handlePointerDown(event) {
    if (!isActive() || event.button !== 0 || event.target.closest("button, .boss-loadout, .boss-end-card")) return;
    event.preventDefault();
    firePointerIds.add(event.pointerId);
    try { stage.setPointerCapture(event.pointerId); } catch {}
    fireShot(performance.now());
  }

  function handlePointerMove(event) {
    if (!isActive()) return;
    const bounds = stage.getBoundingClientRect();
    const crosshair = document.querySelector(".boss-crosshair");
    crosshair.style.left = `${event.clientX - bounds.left}px`;
    crosshair.style.top = `${event.clientY - bounds.top}px`;
  }

  function initialize(options) {
    hooks = options;
    soundOn = hooks.getSoundOn();
    video.addEventListener("loadedmetadata", fitBossVideoFrame);
    fitBossVideoFrame();
    video.addEventListener("error", () => {
      if (hooks.getPrestige() < 8) return;
      showMediaError();
    });
    document.querySelectorAll(".boss-choice").forEach((button) => {
      button.addEventListener("click", () => startFight(button.dataset.weapon));
    });
    document.getElementById("boss-retry").addEventListener("click", retryFight);
      document.getElementById("boss-continue-prestige").addEventListener("click", () => {
        hooks.onContinue();
      });
    menuVideo.addEventListener("error", () => {
      if (hooks && hooks.getPrestige() >= 8) {
        audioHintText = "The Prestige 8 menu video could not be loaded.";
        updateHud();
      }
    });
    fireButton.addEventListener("pointerdown", (event) => {
      if (!isActive()) return;
      event.preventDefault();
      firePointerIds.add(event.pointerId);
      try { fireButton.setPointerCapture(event.pointerId); } catch {}
      fireShot(performance.now());
    });
    fireButton.addEventListener("pointerup", releaseFirePointer);
    fireButton.addEventListener("pointercancel", releaseFirePointer);
    fireButton.addEventListener("lostpointercapture", releaseFirePointer);
    document.querySelectorAll(".boss-touch-pad button").forEach((button) => {
      const key = button.dataset.key;
      button.addEventListener("pointerdown", (event) => {
        if (!isActive()) return;
        event.preventDefault();
        button.setPointerCapture(event.pointerId);
        keysDown.add(key);
      });
      const release = () => keysDown.delete(key);
      button.addEventListener("pointerup", release);
      button.addEventListener("pointercancel", release);
      button.addEventListener("lostpointercapture", release);
    });
    window.addEventListener("pointerup", releaseFirePointer);
    window.addEventListener("pointercancel", releaseFirePointer);
    window.addEventListener("blur", clearInput);
    stage.addEventListener("pointerdown", handlePointerDown);
    stage.addEventListener("pointermove", handlePointerMove);
    soundButton.addEventListener("click", hooks.toggleSound);
    document.addEventListener("keydown", handleKeyDown);
    document.addEventListener("keyup", handleKeyUp);
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "hidden") {
        stopLoop();
        video.pause();
        menuVideo.pause();
        persist(true);
      } else {
        if (isActive()) startLoop();
        syncVideoSound();
      }
    });
    render({
      prestige: hooks.getPrestige(),
      fight: hooks.getFight(),
      soundOn: hooks.getSoundOn()
    });
  }

  window.PrestigeEightBoss = { initialize, render, setSoundOn };
})();
