(() => {
  "use strict";

  const STORAGE_KEY = "charades_prefs_v1";
  const HIGHSCORES_KEY = "charades_highscores_v1";
  const PLAYER_STATS_KEY = "charades_player_stats_v1";
  const SEEN_CARDS_KEY = "charades_seen_v1";
  const DECKS = Array.isArray(window.CHARADES_DECKS) ? window.CHARADES_DECKS : [];

  const PLAYERS = {
    timmy: { name: "Timmy", avatar: "./timmy.png", themeColor: "#0d1c2b" },
    merky: { name: "Merky", avatar: "./merky.png", themeColor: "#1b1426" }
  };

  // ---- DOM Elements ----
  const screens = {
    setup: document.getElementById("screen-setup"),
    ready: document.getElementById("screen-ready"),
    play: document.getElementById("screen-play"),
    summary: document.getElementById("screen-summary")
  };

  const els = {
    themeMeta: document.querySelector('meta[name="theme-color"]'),
    btnResetStats: document.getElementById("btn-reset-stats"),
    btnMute: document.getElementById("btn-mute"),
    muteIcon: document.getElementById("mute-icon"),
    playerButtons: document.querySelectorAll("[data-player]"),
    statTimmy: document.getElementById("stat-timmy"),
    statMerky: document.getElementById("stat-merky"),
    modeButtons: document.querySelectorAll("[data-mode]"),
    sliderDuration: document.getElementById("slider-duration"),
    durationValue: document.getElementById("duration-value"),
    deckGrid: document.getElementById("deck-grid"),
    btnFloatingPlayer: document.getElementById("btn-floating-player"),
    floatingPlayerAvatar: document.getElementById("floating-player-avatar"),
    floatingPlayerName: document.getElementById("floating-player-name"),
    btnStart: document.getElementById("btn-start"),

    readyAvatar: document.getElementById("ready-avatar"),
    readyHint: document.getElementById("ready-hint"),
    readyNumber: document.getElementById("ready-number"),
    btnCancelReady: document.getElementById("btn-cancel-ready"),

    timerBar: document.getElementById("timer-bar"),
    timerText: document.getElementById("timer-text"),
    playAvatar: document.getElementById("play-avatar"),
    scoreText: document.getElementById("score-text"),
    btnEndRound: document.getElementById("btn-end-round"),
    feedbackBadge: document.getElementById("feedback-badge"),
    wordDeckTag: document.getElementById("word-deck-tag"),
    wordText: document.getElementById("word-text"),
    controlsClassic: document.getElementById("controls-classic"),
    btnSkip: document.getElementById("btn-skip"),
    btnCorrect: document.getElementById("btn-correct"),
    foreheadZones: document.getElementById("forehead-zones"),
    zoneSkip: document.getElementById("zone-skip"),
    zoneCorrect: document.getElementById("zone-correct"),

    summaryAvatar: document.getElementById("summary-avatar"),
    summaryEyebrow: document.getElementById("summary-eyebrow"),
    summaryScore: document.getElementById("summary-score"),
    summaryBestBadge: document.getElementById("summary-best-badge"),
    summaryMeta: document.getElementById("summary-meta"),
    summaryList: document.getElementById("summary-list"),
    btnHome: document.getElementById("btn-home"),
    btnPlayTimmy: document.getElementById("btn-play-timmy"),
    btnPlayMerky: document.getElementById("btn-play-merky")
  };

  // ---- Preferences & Persistent State ----
  const state = {
    player: "timmy", // "timmy" | "merky"
    mode: "classic", // "classic" | "forehead"
    duration: 60,
    deckId: "all",
    muted: false,

    // Per-deck non-repeating queues: { [queueKey]: Array<{ word, deckId, deckName }> }
    queues: {},
    // Permanently seen cards per deck: { [deckId]: Set<string> }
    seenByDeck: {},
    // Per-deck best words/min: { [deckId]: number }
    highScores: {},
    // Global guesses won per player
    playerTotals: { timmy: 0, merky: 0 },

    // Active round state
    phase: "setup", // "setup" | "ready" | "play" | "summary"
    roundEndTime: 0,
    timerInterval: null,
    readyTimeout: null,
    lastWholeSecond: null,
    currentCard: null,
    history: [], // Array<{ word, deckName, result: "correct" | "skip" }>
    score: 0,
    actionLockedUntil: 0,
    feedbackTimeout: null,

    // Tilt sensor state
    tiltListening: false,
    tiltArmed: false,
    tiltFilteredZ: null,
    tiltCooldownUntil: 0,
    tiltNeutralSince: 0,
    tiltTriggerDir: null,
    tiltTriggerSince: 0,
    wakeLock: null
  };

  function loadPrefs() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      const saved = JSON.parse(raw);
      if (saved.player === "timmy" || saved.player === "merky") state.player = saved.player;
      if (saved.mode === "classic" || saved.mode === "forehead") state.mode = saved.mode;
      if (typeof saved.duration === "number" && saved.duration >= 10 && saved.duration <= 180) {
        state.duration = saved.duration;
      }
      if (typeof saved.deckId === "string") state.deckId = saved.deckId;
      if (typeof saved.muted === "boolean") state.muted = saved.muted;
    } catch {
      // Ignore storage errors in private mode
    }
  }

  function savePrefs() {
    try {
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({
          player: state.player,
          mode: state.mode,
          duration: state.duration,
          deckId: state.deckId,
          muted: state.muted
        })
      );
    } catch {
      // Ignore storage errors
    }
  }

  function loadHighScores() {
    try {
      const raw = localStorage.getItem(HIGHSCORES_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === "object") {
        state.highScores = parsed;
      }
    } catch {
      // Ignore storage errors
    }
  }

  function saveHighScores() {
    try {
      localStorage.setItem(HIGHSCORES_KEY, JSON.stringify(state.highScores));
    } catch {
      // Ignore storage errors
    }
  }

  function loadPlayerStats() {
    try {
      const raw = localStorage.getItem(PLAYER_STATS_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === "object") {
        if (typeof parsed.timmy === "number" && parsed.timmy >= 0) state.playerTotals.timmy = parsed.timmy;
        if (typeof parsed.merky === "number" && parsed.merky >= 0) state.playerTotals.merky = parsed.merky;
      }
    } catch {
      // Ignore storage errors
    }
  }

  function savePlayerStats() {
    try {
      localStorage.setItem(PLAYER_STATS_KEY, JSON.stringify(state.playerTotals));
    } catch {
      // Ignore storage errors
    }
  }

  function loadSeenCards() {
    try {
      const raw = localStorage.getItem(SEEN_CARDS_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === "object") {
        const next = {};
        for (const [deckId, words] of Object.entries(parsed)) {
          if (Array.isArray(words)) {
            next[deckId] = new Set(words.filter((w) => typeof w === "string"));
          }
        }
        state.seenByDeck = next;
      }
    } catch {
      // Ignore storage errors
    }
  }

  function saveSeenCards() {
    try {
      const serialized = {};
      for (const [deckId, set] of Object.entries(state.seenByDeck)) {
        if (set && set.size > 0) {
          serialized[deckId] = Array.from(set);
        }
      }
      localStorage.setItem(SEEN_CARDS_KEY, JSON.stringify(serialized));
    } catch {
      // Ignore storage errors
    }
  }

  function isCardSeen(deckId, word) {
    const set = state.seenByDeck[deckId];
    return Boolean(set && set.has(word));
  }

  function markCardSeen(deckId, word) {
    if (!deckId || !word) return;
    if (!state.seenByDeck[deckId]) {
      state.seenByDeck[deckId] = new Set();
    }
    if (!state.seenByDeck[deckId].has(word)) {
      state.seenByDeck[deckId].add(word);
      saveSeenCards();
    }
  }

  function resetAllStats() {
    const confirmed = window.confirm(
      "Reset all stats? This will clear Timmy & Merky's total guesses, all deck high scores, and restore all seen cards."
    );
    if (!confirmed) return;

    state.highScores = {};
    state.playerTotals = { timmy: 0, merky: 0 };
    state.seenByDeck = {};
    state.queues = {};
    saveHighScores();
    savePlayerStats();
    saveSeenCards();
    renderDecks();
    syncSetupUI();
  }

  function formatGuesses(n) {
    return n === 1 ? "1 guess" : `${n} guesses`;
  }

  function applyPlayerTheme() {
    const info = PLAYERS[state.player] || PLAYERS.timmy;
    document.body.classList.toggle("theme-timmy", state.player === "timmy");
    document.body.classList.toggle("theme-merky", state.player === "merky");
    if (els.themeMeta) {
      els.themeMeta.setAttribute("content", info.themeColor);
    }
    els.readyAvatar.src = info.avatar;
    els.readyAvatar.alt = info.name;
    els.playAvatar.src = info.avatar;
    els.playAvatar.alt = info.name;
    els.summaryAvatar.src = info.avatar;
    els.summaryAvatar.alt = info.name;
    els.floatingPlayerAvatar.src = info.avatar;
    els.floatingPlayerAvatar.alt = info.name;
    els.floatingPlayerName.textContent = info.name;
    els.btnFloatingPlayer.setAttribute("aria-label", `Playing as ${info.name}. Tap to switch player.`);
  }

  function formatRate(rate) {
    const rounded = Math.round(rate * 10) / 10;
    return Number.isInteger(rounded) ? `${rounded}/min` : `${rounded.toFixed(1)}/min`;
  }

  // ---- Simple Web Audio Synth (no external sound files) ----
  let audioCtx = null;

  function ensureAudio() {
    if (state.muted) return null;
    if (!audioCtx) {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (Ctx) audioCtx = new Ctx();
    }
    if (audioCtx && audioCtx.state === "suspended") {
      audioCtx.resume().catch(() => {});
    }
    return audioCtx;
  }

  function playTone(freq, durationSec, type = "sine", volume = 0.16, delaySec = 0) {
    const ctx = ensureAudio();
    if (!ctx) return;
    const now = ctx.currentTime + delaySec;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(volume, now + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + durationSec + 0.02);
  }

  const sfx = {
    tick() {
      playTone(660, 0.07, "sine", 0.12);
    },
    go() {
      playTone(880, 0.16, "triangle", 0.18);
    },
    correct() {
      playTone(587.33, 0.1, "triangle", 0.18, 0);
      playTone(880, 0.16, "triangle", 0.18, 0.08);
    },
    skip() {
      playTone(300, 0.12, "sawtooth", 0.09, 0);
      playTone(230, 0.14, "sawtooth", 0.09, 0.08);
    },
    end() {
      playTone(523.25, 0.14, "triangle", 0.18, 0);
      playTone(392.0, 0.14, "triangle", 0.18, 0.14);
      playTone(329.63, 0.3, "triangle", 0.18, 0.28);
    }
  };

  function vibrate(pattern) {
    if (navigator.vibrate) {
      try {
        navigator.vibrate(pattern);
      } catch {
        // Ignore if unsupported
      }
    }
  }

  // ---- Screen Wake Lock ----
  async function acquireWakeLock() {
    if (!("wakeLock" in navigator)) return;
    try {
      state.wakeLock = await navigator.wakeLock.request("screen");
    } catch {
      // Ignore if battery saver or browser denies wake lock
    }
  }

  function releaseWakeLock() {
    if (state.wakeLock) {
      state.wakeLock.release().catch(() => {});
      state.wakeLock = null;
    }
  }

  // ---- Deck Queue (shuffle without repeats) ----
  function shuffle(list) {
    const arr = list.slice();
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
  }

  function isDeckValidForMode(deck, mode) {
    if (!Array.isArray(deck.modes)) return true;
    return deck.modes.includes(mode);
  }

  function getDecksForCurrentMode() {
    return DECKS.filter((d) => isDeckValidForMode(d, state.mode));
  }

  function buildCardsForDeck(deckId) {
    const validDecks = getDecksForCurrentMode();
    if (deckId === "all") {
      const all = [];
      for (const deck of validDecks) {
        if (deck.excludeFromAll) continue;
        for (const word of deck.words) {
          if (!isCardSeen(deck.id, word)) {
            all.push({ word, deckId: deck.id, deckName: deck.name });
          }
        }
      }
      return all;
    }
    const found = validDecks.find((d) => d.id === deckId) || validDecks[0];
    if (!found) return [];
    return found.words
      .filter((word) => !isCardSeen(found.id, word))
      .map((word) => ({ word, deckId: found.id, deckName: found.name }));
  }

  function getUnseenCount(deckId) {
    return buildCardsForDeck(deckId).length;
  }

  function nextCard() {
    const queueKey = state.deckId === "all" ? `all:${state.mode}` : state.deckId;
    let queue = state.queues[queueKey];
    if (!queue || queue.length === 0) {
      queue = shuffle(buildCardsForDeck(state.deckId));
      state.queues[queueKey] = queue;
    }
    while (queue.length > 0) {
      const card = queue.pop();
      if (!isCardSeen(card.deckId, card.word)) {
        return card;
      }
    }
    // Check once more in case queue was stale, without ever reusing seen cards
    const fresh = shuffle(buildCardsForDeck(state.deckId));
    state.queues[queueKey] = fresh;
    return fresh.pop() || null;
  }

  // ---- Screen Switching ----
  function showScreen(name) {
    state.phase = name;
    for (const [key, el] of Object.entries(screens)) {
      el.classList.toggle("active", key === name);
    }
  }

  // ---- Setup UI Rendering ----
  function renderDecks() {
    const visibleDecks = getDecksForCurrentMode();
    const totalWords = visibleDecks.reduce(
      (sum, d) => sum + (d.excludeFromAll ? 0 : d.words.length),
      0
    );
    const totalUnseen = getUnseenCount("all");
    const items = [
      { id: "all", name: "All Decks", count: totalWords, unseen: totalUnseen },
      ...visibleDecks.map((d) => ({
        id: d.id,
        name: d.name,
        count: d.words.length,
        unseen: getUnseenCount(d.id)
      }))
    ];

    if (!items.some((d) => d.id === state.deckId)) {
      state.deckId = "all";
      savePrefs();
    }

    els.deckGrid.innerHTML = "";
    for (const item of items) {
      const btn = document.createElement("button");
      btn.type = "button";
      const isExhausted = item.unseen === 0;
      btn.className =
        "deck-card" +
        (item.id === state.deckId ? " active" : "") +
        (isExhausted ? " exhausted" : "");
      btn.dataset.deckId = item.id;
      btn.setAttribute("aria-pressed", String(item.id === state.deckId));
      btn.innerHTML = `<span class="deck-name"></span><span class="deck-count"></span><span class="deck-best"></span>`;
      btn.querySelector(".deck-name").textContent = item.name;
      const countEl = btn.querySelector(".deck-count");
      if (isExhausted) {
        countEl.textContent = "0 left (all seen)";
      } else if (item.unseen < item.count) {
        countEl.textContent = `${item.unseen} / ${item.count} left`;
      } else {
        countEl.textContent = `${item.count} words`;
      }
      const bestEl = btn.querySelector(".deck-best");
      const best = state.highScores[item.id];
      if (typeof best === "number" && best > 0) {
        bestEl.textContent = `Best: ${formatRate(best)}`;
      } else {
        bestEl.classList.add("hidden");
      }
      btn.addEventListener("click", () => {
        state.deckId = item.id;
        savePrefs();
        syncSetupUI();
      });
      els.deckGrid.appendChild(btn);
    }
  }

  function formatDuration(seconds) {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    if (mins === 0) return `${secs}s`;
    if (secs === 0) return `${mins}m`;
    return `${mins}m ${secs}s`;
  }

  function syncSetupUI() {
    applyPlayerTheme();

    els.muteIcon.textContent = state.muted ? "🔇" : "🔊";
    els.btnMute.setAttribute("aria-pressed", String(state.muted));

    els.playerButtons.forEach((btn) => {
      const active = btn.dataset.player === state.player;
      btn.classList.toggle("active", active);
      btn.setAttribute("aria-pressed", String(active));
    });

    els.statTimmy.textContent = formatGuesses(state.playerTotals.timmy);
    els.statMerky.textContent = formatGuesses(state.playerTotals.merky);

    els.modeButtons.forEach((btn) => {
      const active = btn.dataset.mode === state.mode;
      btn.classList.toggle("active", active);
      btn.setAttribute("aria-pressed", String(active));
    });

    els.sliderDuration.value = String(state.duration);
    els.durationValue.textContent = formatDuration(state.duration);

    els.deckGrid.querySelectorAll(".deck-card").forEach((btn) => {
      const active = btn.dataset.deckId === state.deckId;
      btn.classList.toggle("active", active);
      btn.setAttribute("aria-pressed", String(active));
    });

    const hasUnseen = getUnseenCount(state.deckId) > 0;
    els.btnStart.disabled = !hasUnseen;
    els.btnStart.textContent = hasUnseen ? "Start Round" : "Deck Complete — Pick Another";
  }

  // ---- Tilt Controls (Forehead Mode) ----
  // Uses low-pass filtered gravity along the Z axis (perpendicular to the screen):
  // - Upright on forehead (portrait OR landscape): z ≈ 0
  // - Tilted down toward floor (Got It): z < -7.4 m/s² (~49°)
  // - Tilted up toward ceiling (Skip):   z > +7.4 m/s² (~49°)
  // Requires a post-tilt cooldown + steady upright hold before re-arming so
  // head-snap overshoot or vibration never triggers consecutive answers.
  const TILT_ALPHA = 0.2; // Low-pass smoothing factor (strips out sudden motion spikes)
  const TILT_TRIGGER = 7.4;
  const TILT_NEUTRAL = 2.8;
  const TILT_COOLDOWN_MS = 900;
  const TILT_NEUTRAL_HOLD_MS = 250;
  const TILT_TRIGGER_HOLD_MS = 100;

  function resetTiltState(cooldownMs = 0) {
    state.tiltArmed = false;
    state.tiltFilteredZ = null;
    state.tiltCooldownUntil = cooldownMs > 0 ? Date.now() + cooldownMs : 0;
    state.tiltNeutralSince = 0;
    state.tiltTriggerDir = null;
    state.tiltTriggerSince = 0;
  }

  function onDeviceMotion(event) {
    if (state.phase !== "play" || state.mode !== "forehead") return;
    const acc = event.accelerationIncludingGravity;
    if (!acc || typeof acc.z !== "number") return;

    const now = Date.now();
    const rawZ = acc.z;

    // Exponential moving average to isolate gravity from sudden linear acceleration
    state.tiltFilteredZ =
      state.tiltFilteredZ === null
        ? rawZ
        : state.tiltFilteredZ * (1 - TILT_ALPHA) + rawZ * TILT_ALPHA;

    const z = state.tiltFilteredZ;

    // Wait out post-trigger cooldown before even checking for neutral
    if (now < state.tiltCooldownUntil) {
      state.tiltNeutralSince = 0;
      state.tiltTriggerDir = null;
      state.tiltTriggerSince = 0;
      return;
    }

    if (!state.tiltArmed) {
      if (Math.abs(z) < TILT_NEUTRAL) {
        if (state.tiltNeutralSince === 0) {
          state.tiltNeutralSince = now;
        } else if (now - state.tiltNeutralSince >= TILT_NEUTRAL_HOLD_MS) {
          state.tiltArmed = true;
          state.tiltNeutralSince = 0;
        }
      } else {
        state.tiltNeutralSince = 0;
      }
      return;
    }

    if (now < state.actionLockedUntil) return;

    let dir = null;
    if (z < -TILT_TRIGGER) dir = "correct";
    else if (z > TILT_TRIGGER) dir = "skip";

    if (!dir) {
      state.tiltTriggerDir = null;
      state.tiltTriggerSince = 0;
      return;
    }

    if (state.tiltTriggerDir !== dir) {
      state.tiltTriggerDir = dir;
      state.tiltTriggerSince = now;
      return;
    }

    if (now - state.tiltTriggerSince >= TILT_TRIGGER_HOLD_MS) {
      state.tiltArmed = false;
      state.tiltCooldownUntil = now + TILT_COOLDOWN_MS;
      state.tiltNeutralSince = 0;
      state.tiltTriggerDir = null;
      state.tiltTriggerSince = 0;
      recordResult(dir);
    }
  }

  async function enableTiltSensor() {
    if (state.mode !== "forehead") return;
    if (typeof DeviceMotionEvent === "undefined") return;

    // Handle iOS 13+ permission API gracefully just in case
    if (typeof DeviceMotionEvent.requestPermission === "function") {
      try {
        const res = await DeviceMotionEvent.requestPermission();
        if (res !== "granted") return;
      } catch {
        return;
      }
    }

    if (!state.tiltListening) {
      window.addEventListener("devicemotion", onDeviceMotion, { passive: true });
      state.tiltListening = true;
    }
    resetTiltState();
  }

  function disableTiltSensor() {
    if (state.tiltListening) {
      window.removeEventListener("devicemotion", onDeviceMotion);
      state.tiltListening = false;
    }
    resetTiltState();
  }

  // ---- Round Lifecycle ----
  function startReadyCountdown() {
    if (getUnseenCount(state.deckId) === 0) {
      syncSetupUI();
      showScreen("setup");
      return;
    }

    ensureAudio();
    enableTiltSensor();
    acquireWakeLock();

    const isForehead = state.mode === "forehead";
    const playerName = (PLAYERS[state.player] || PLAYERS.timmy).name;
    applyPlayerTheme();
    els.readyHint.textContent = isForehead
      ? `${playerName}, place phone on your forehead!`
      : `${playerName}, get ready to act!`;

    showScreen("ready");

    let remaining = 3;
    els.readyNumber.textContent = String(remaining);
    sfx.tick();

    const step = () => {
      remaining -= 1;
      if (remaining > 0) {
        els.readyNumber.textContent = String(remaining);
        sfx.tick();
        state.readyTimeout = setTimeout(step, 1000);
      } else {
        sfx.go();
        beginRound();
      }
    };

    state.readyTimeout = setTimeout(step, 1000);
  }

  function cancelReadyCountdown() {
    clearTimeout(state.readyTimeout);
    disableTiltSensor();
    releaseWakeLock();
    showScreen("setup");
  }

  function beginRound() {
    state.history = [];
    state.score = 0;
    state.lastWholeSecond = state.duration;
    state.actionLockedUntil = 0;
    state.roundEndTime = Date.now() + state.duration * 1000;
    resetTiltState();

    const isForehead = state.mode === "forehead";
    screens.play.classList.toggle("forehead-mode", isForehead);
    screens.play.classList.remove("flash-correct", "flash-skip");
    els.controlsClassic.classList.toggle("hidden", isForehead);
    els.foreheadZones.classList.toggle("hidden", !isForehead);

    els.scoreText.textContent = "0";
    els.feedbackBadge.className = "feedback-badge";
    els.feedbackBadge.textContent = "";

    if (!showNextCard()) {
      endRound(false, true);
      return;
    }
    updateTimerDisplay();
    showScreen("play");

    clearInterval(state.timerInterval);
    state.timerInterval = setInterval(updateTimerDisplay, 100);
  }

  function showNextCard() {
    const card = nextCard();
    if (!card) {
      state.currentCard = null;
      return false;
    }
    state.currentCard = card;
    markCardSeen(card.deckId, card.word);
    els.wordText.textContent = card.word;
    els.wordDeckTag.textContent = state.deckId === "all" ? card.deckName : "";
    return true;
  }

  function updateTimerDisplay() {
    const msLeft = Math.max(0, state.roundEndTime - Date.now());
    const secLeft = Math.ceil(msLeft / 1000);
    const pct = (msLeft / (state.duration * 1000)) * 100;

    els.timerText.textContent = String(secLeft);
    els.timerBar.style.width = `${pct}%`;

    const isLow = secLeft <= 5 && secLeft > 0;
    els.timerText.classList.toggle("low", isLow);
    els.timerBar.classList.toggle("low", isLow);

    if (secLeft !== state.lastWholeSecond) {
      state.lastWholeSecond = secLeft;
      if (isLow) sfx.tick();
    }

    if (msLeft <= 0) {
      endRound(true);
    }
  }

  function flashFeedback(result) {
    clearTimeout(state.feedbackTimeout);
    screens.play.classList.remove("flash-correct", "flash-skip");
    els.feedbackBadge.className = "feedback-badge";

    if (result === "correct") {
      screens.play.classList.add("flash-correct");
      els.feedbackBadge.textContent = "Got It!";
      els.feedbackBadge.classList.add("show-correct");
    } else {
      screens.play.classList.add("flash-skip");
      els.feedbackBadge.textContent = "Skipped";
      els.feedbackBadge.classList.add("show-skip");
    }

    const flashDuration = state.mode === "forehead" ? 600 : 360;
    state.feedbackTimeout = setTimeout(() => {
      screens.play.classList.remove("flash-correct", "flash-skip");
      els.feedbackBadge.className = "feedback-badge";
    }, flashDuration);
  }

  function recordResult(result) {
    if (state.phase !== "play") return;
    if (Date.now() < state.actionLockedUntil) return;
    state.actionLockedUntil = Date.now() + 260;

    if (state.currentCard) {
      state.history.push({
        word: state.currentCard.word,
        deckName: state.currentCard.deckName,
        result
      });
    }

    if (result === "correct") {
      state.score += 1;
      els.scoreText.textContent = String(state.score);
      sfx.correct();
      vibrate(40);
    } else {
      sfx.skip();
      vibrate([25, 40, 25]);
    }

    flashFeedback(result);
    if (!showNextCard()) {
      endRound(false, true);
    }
  }

  function endRound(completedNaturally = true, deckExhausted = false) {
    clearInterval(state.timerInterval);
    clearTimeout(state.feedbackTimeout);
    disableTiltSensor();
    releaseWakeLock();

    if (completedNaturally || deckExhausted) {
      sfx.end();
      vibrate([120, 60, 120]);
    }

    if (state.score > 0) {
      state.playerTotals[state.player] = (state.playerTotals[state.player] || 0) + state.score;
      savePlayerStats();
    }

    const rate = state.score > 0 ? Math.round(((state.score / state.duration) * 60) * 10) / 10 : 0;
    const prevBest = state.highScores[state.deckId] || 0;
    let isNewBest = false;

    if (completedNaturally && rate > prevBest) {
      state.highScores[state.deckId] = rate;
      saveHighScores();
      isNewBest = true;
    }

    renderDecks();
    syncSetupUI();
    renderSummary(rate, isNewBest, completedNaturally, deckExhausted);
    showScreen("summary");
  }

  function renderSummary(rate, isNewBest, completedNaturally, deckExhausted = false) {
    const playerName = (PLAYERS[state.player] || PLAYERS.timmy).name;
    els.summaryEyebrow.textContent = deckExhausted
      ? `${playerName}'s Round · Deck Complete!`
      : `${playerName}'s Round`;
    els.summaryScore.textContent = String(state.score);
    els.summaryBestBadge.classList.toggle("hidden", !isNewBest);

    const hasMoreCards = getUnseenCount(state.deckId) > 0;
    els.btnPlayTimmy.disabled = !hasMoreCards;
    els.btnPlayMerky.disabled = !hasMoreCards;

    // Highlight the player who did NOT just play to make alternating effortless
    const nextPlayer = state.player === "timmy" ? "merky" : "timmy";
    els.btnPlayTimmy.classList.toggle("up-next", hasMoreCards && nextPlayer === "timmy");
    els.btnPlayMerky.classList.toggle("up-next", hasMoreCards && nextPlayer === "merky");

    const skippedCount = state.history.filter((h) => h.result === "skip").length;
    const total = state.history.length;
    const best = state.highScores[state.deckId] || 0;

    if (total === 0) {
      els.summaryMeta.textContent =
        best > 0
          ? `No words played · Deck best: ${formatRate(best)}`
          : "No words played this round.";
    } else {
      const parts = [`${state.score} got it`, `${skippedCount} skipped`];
      if (completedNaturally) {
        parts.push(formatRate(rate));
      }
      if (best > 0 && !isNewBest) {
        parts.push(`Best: ${formatRate(best)}`);
      }
      els.summaryMeta.textContent = parts.join(" · ");
    }

    els.summaryList.innerHTML = "";
    if (total === 0) {
      const li = document.createElement("li");
      li.className = "summary-empty";
      li.textContent = "Start another round to play!";
      els.summaryList.appendChild(li);
      return;
    }

    for (const item of state.history) {
      const li = document.createElement("li");
      li.className = `summary-item ${item.result}`;
      li.innerHTML = `<span class="summary-word"></span><span class="summary-tag"></span>`;
      li.querySelector(".summary-word").textContent = item.word;
      li.querySelector(".summary-tag").textContent =
        item.result === "correct" ? "Got It" : "Skipped";
      els.summaryList.appendChild(li);
    }
  }

  // ---- Event Listeners ----
  els.btnResetStats.addEventListener("click", resetAllStats);

  els.btnMute.addEventListener("click", () => {
    state.muted = !state.muted;
    savePrefs();
    syncSetupUI();
    if (!state.muted) sfx.tick();
  });

  els.playerButtons.forEach((btn) => {
    btn.addEventListener("click", () => {
      state.player = btn.dataset.player;
      savePrefs();
      syncSetupUI();
    });
  });

  els.btnFloatingPlayer.addEventListener("click", () => {
    state.player = state.player === "timmy" ? "merky" : "timmy";
    savePrefs();
    syncSetupUI();
  });

  els.modeButtons.forEach((btn) => {
    btn.addEventListener("click", () => {
      state.mode = btn.dataset.mode;
      savePrefs();
      renderDecks();
      syncSetupUI();
    });
  });

  els.sliderDuration.addEventListener("input", () => {
    state.duration = Number(els.sliderDuration.value);
    els.durationValue.textContent = formatDuration(state.duration);
    savePrefs();
  });

  els.btnStart.addEventListener("click", startReadyCountdown);
  els.btnCancelReady.addEventListener("click", cancelReadyCountdown);
  els.btnEndRound.addEventListener("click", () => endRound(false));

  els.btnSkip.addEventListener("click", () => recordResult("skip"));
  els.btnCorrect.addEventListener("click", () => recordResult("correct"));
  els.zoneSkip.addEventListener("click", () => recordResult("skip"));
  els.zoneCorrect.addEventListener("click", () => recordResult("correct"));

  function playAgainAs(player) {
    state.player = player;
    savePrefs();
    syncSetupUI();
    startReadyCountdown();
  }

  els.btnPlayTimmy.addEventListener("click", () => playAgainAs("timmy"));
  els.btnPlayMerky.addEventListener("click", () => playAgainAs("merky"));
  els.btnHome.addEventListener("click", () => showScreen("setup"));

  // Keyboard shortcuts for desktop testing
  window.addEventListener("keydown", (e) => {
    if (state.phase !== "play") return;
    if (e.key === "ArrowRight" || e.key === " " || e.key === "Enter") {
      e.preventDefault();
      recordResult("correct");
    } else if (e.key === "ArrowLeft" || e.key === "Backspace") {
      e.preventDefault();
      recordResult("skip");
    } else if (e.key === "Escape") {
      endRound(false);
    }
  });

  // Release wake lock cleanly when app goes to background
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) {
      releaseWakeLock();
    } else if (state.phase === "play") {
      acquireWakeLock();
    }
  });

  // ---- Service Worker Registration (Offline Support) ----
  if ("serviceWorker" in navigator) {
    window.addEventListener("load", () => {
      navigator.serviceWorker.register("./sw.js").catch(() => {
        // Fails quietly on file:// or non-HTTPS LAN URLs
      });
    });
  }

  // ---- Init ----
  loadPrefs();
  loadHighScores();
  loadPlayerStats();
  loadSeenCards();
  renderDecks();
  syncSetupUI();
})();
