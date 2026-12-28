/* ==========================================================================
   ENERGY QUEST: THE JOURNEY TO POWER CITY
   Main Application Controller & Classroom State Machine
   ========================================================================== */
(function (global) {
  'use strict';

  const EQ = global.EnergyQuest;

  // --- DOM Helpers ---
  function $(id) {
    return document.getElementById(id);
  }

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function createSvgEl(tag, attrs) {
    const el = document.createElementNS('http://www.w3.org/2000/svg', tag);
    Object.keys(attrs || {}).forEach(function (k) {
      el.setAttribute(k, attrs[k]);
    });
    return el;
  }

  // --- Application State ---
  const state = {
    screen: 'title', // 'title' | 'map' | 'game' | 'summary'
    paused: false,
    soundEnabled: true,
    includeCategories: true,
    worldLength: 6,

    // Active run
    runMode: 'world', // 'world' | 'category' | 'final'
    currentWorld: null,
    encounters: [],
    encounterIndex: 0,
    encounterStatus: [], // 'pending' | 'done' | 'skipped'
    attempts: 0,
    coalOilStage: 1,
    isAdvancing: false,
    encounterResolved: false,
    currentWorldTokens: 0,
    currentWorldRecognized: 0,
    currentWorldAccepted: 0,

    // Cumulative class session stats
    sessionEncounteredIds: new Set(),
    sessionEncounteredCount: 0,
    sessionRecognizedCount: 0,
    sessionTeacherAcceptCount: 0,
    sessionTokens: 0,
    exploredWorldIds: new Set(),

    // Classroom Teams
    teamCount: 0,
    teams: [
      { name: 'Team 1', score: 0 },
      { name: 'Team 2', score: 0 },
      { name: 'Team 3', score: 0 },
      { name: 'Team 4', score: 0 }
    ],
    activeTeamIndex: 0,

    // Asset status cache
    assetReport: null,
    micAutoTimer: null,
    repeatTimer: null
  };

  // --- Subsystems ---
  const sound = new EQ.SoundEngine();
  const canvas = $('gameCanvas');
  const engine = new EQ.AdventureEngine(canvas, sound);
  const speech = new EQ.SpeechController({
    onStateChange: handleSpeechStateChange,
    onInterim: handleSpeechInterim,
    onResult: handleSpeechResult,
    onError: handleSpeechError,
    onNoSpeech: handleSpeechNoSpeech
  });

  // Expose lightweight read-only inspection handle for verification in Chrome
  EQ.app = {
    state: state,
    engine: engine,
    speech: speech,
    sound: sound,
    simulateTranscript: function (transcripts) {
      if (state.screen !== 'game' || state.paused || state.isAdvancing || state.encounterResolved) {
        return null;
      }
      const vocab = getCurrentVocab();
      if (!vocab) return null;
      const stage = vocab.requiresSentenceFallback ? state.coalOilStage : 1;
      const outcome = EQ.matchSpeechTranscripts(vocab, Array.isArray(transcripts) ? transcripts : [transcripts], { stage: stage });
      outcome.alternatives = Array.isArray(transcripts) ? transcripts : [transcripts];
      outcome.vocabId = vocab.id;
      outcome.stage = stage;
      speech.stop();
      handleSpeechResult(outcome);
      return outcome;
    },
    presentEncounter: presentEncounter
  };

  // --- Screen Navigation ---
  function showScreen(name) {
    state.screen = name;
    const map = {
      title: $('screenTitle'),
      map: $('screenMap'),
      game: $('screenGame'),
      summary: $('screenSummary')
    };
    Object.keys(map).forEach(function (k) {
      map[k].classList.toggle('active', k === name);
    });

    if (name !== 'game') {
      clearTimers();
      speech.setLocked(true);
      sound.stopSpeaking();
      hideModal('modalPause');
      state.paused = false;
      engine.setPaused(false);
    }

    if (name === 'title') {
      engine.setAttractWorld(EQ.WORLDS[0]);
      updateTitleBadges();
    } else if (name === 'map') {
      engine.setAttractWorld(state.currentWorld || EQ.WORLDS[1]);
      renderWorldMap();
      updateMapHeader();
      updateAssetWarningBanners();
    } else if (name === 'summary') {
      renderSummaryScreen();
      engine.setAttractWorld(EQ.getWorldById('power-city') || EQ.WORLDS[0]);
    }
  }

  function showModal(id) {
    $(id).classList.remove('hidden');
  }

  function hideModal(id) {
    $(id).classList.add('hidden');
  }

  function clearTimers() {
    if (state.micAutoTimer) {
      clearTimeout(state.micAutoTimer);
      state.micAutoTimer = null;
    }
    if (state.repeatTimer) {
      clearTimeout(state.repeatTimer);
      state.repeatTimer = null;
    }
  }

  // --- Asset Check & Diagnostics ---
  function runAssetCheck() {
    return EQ.checkAllImages(function (report) {
      state.assetReport = report;
      updateTitleBadges();
      updateAssetWarningBanners();
    }).then(function (report) {
      state.assetReport = report;
      updateTitleBadges();
      updateAssetWarningBanners();
      if (!$('modalAssets').classList.contains('hidden')) {
        renderAssetsModal();
      }
      return report;
    });
  }

  function updateTitleBadges() {
    const micBadge = $('titleMicBadge');
    if (speech.isSupported()) {
      micBadge.textContent = '🎤 Voice Ready (' + speech.getDiagnostics().apiName + ')';
      micBadge.className = 'status-pill status-ok';
    } else {
      micBadge.textContent = '⚠ Voice Unavailable — Teacher Mode Ready';
      micBadge.className = 'status-pill status-warn';
    }

    const assetBtn = $('btnTitleAssets');
    const report = state.assetReport || EQ.getAssetReport();
    if (report.missingCount > 0) {
      assetBtn.textContent = '⚠ Images: ' + report.loaded + '/' + report.total + ' (' + report.missingCount + ' missing)';
      assetBtn.className = 'status-pill status-warn clickable-pill';
    } else if (report.loaded === report.total) {
      assetBtn.textContent = '✓ Images: ' + report.loaded + '/' + report.total + ' Ready';
      assetBtn.className = 'status-pill status-ok clickable-pill';
    } else {
      assetBtn.textContent = 'Checking images…';
      assetBtn.className = 'status-pill clickable-pill';
    }
  }

  function updateAssetWarningBanners() {
    const report = state.assetReport || EQ.getAssetReport();
    const banner = $('mapAssetWarning');
    const text = $('mapAssetWarningText');
    if (report.missingCount > 0) {
      banner.classList.remove('hidden');
      text.innerHTML = '<strong>Development Warning:</strong> ' + report.missingCount +
        ' of ' + report.total + ' vocabulary PNG files are missing in <code>images/</code>.';
    } else {
      banner.classList.add('hidden');
    }

    const hudBtn = $('btnHudAssets');
    const mapBtn = $('btnMapAssets');
    if (report.missingCount > 0) {
      hudBtn.textContent = '⚠ ' + report.missingCount + ' Missing';
      mapBtn.textContent = '⚠ Assets (' + report.loaded + '/' + report.total + ')';
    } else {
      hudBtn.textContent = '✓ Assets';
      mapBtn.textContent = '✓ Assets';
    }
  }

  function renderAssetsModal() {
    const report = state.assetReport || EQ.getAssetReport();
    const diag = speech.getDiagnostics();
    const summaryEl = $('diagnosticsSummary');
    const protoNote = diag.protocol === 'file:'
      ? ' Running via <code>file://</code> — if Chrome re-asks for mic permission, serve locally or allow mic.'
      : '';

    summaryEl.innerHTML =
      '<div><strong>Images:</strong> ' + report.loaded + ' / ' + report.total + ' loaded' +
      (report.missingCount > 0 ? ' — <span style="color:#b45309">' + report.missingCount + ' missing (check exact filenames &amp; capitalization)</span>' : ' — <span style="color:#047857">All files ready!</span>') +
      '</div>' +
      '<div><strong>Voice API:</strong> ' + (diag.supported ? 'Supported (' + escapeHtml(diag.apiName) + ')' : 'Not supported in this browser — use Google Chrome or Edge') +
      protoNote + '</div>';

    const grid = $('assetsTableWrap');
    grid.innerHTML = '';
    report.entries.forEach(function (entry) {
      const row = document.createElement('div');
      row.className = 'asset-row ' + (entry.status === 'loaded' ? 'loaded' : (entry.status === 'missing' ? 'missing' : ''));
      if (entry.status === 'loaded') {
        const img = document.createElement('img');
        img.className = 'asset-thumb';
        img.src = entry.path;
        img.alt = entry.term;
        row.appendChild(img);
      } else {
        const ph = document.createElement('div');
        ph.className = 'asset-thumb-ph';
        ph.textContent = entry.status === 'missing' ? '!' : '…';
        row.appendChild(ph);
      }
      const meta = document.createElement('div');
      meta.className = 'asset-meta';
      const statusText = entry.status === 'loaded'
        ? '✓ Loaded (' + entry.width + '×' + entry.height + ')'
        : (entry.status === 'missing' ? '✗ Missing from images/' : 'Checking…');
      meta.innerHTML =
        '<div class="asset-file">' + escapeHtml(entry.filename) + '</div>' +
        '<div class="asset-status">' + escapeHtml(entry.term) + ' · ' + escapeHtml(statusText) + '</div>';
      row.appendChild(meta);
      grid.appendChild(row);
    });
  }

  // --- Illustrated World Map Rendering ---
  function renderWorldMap() {
    const routesLayer = $('mapRoutesLayer');
    const pinsLayer = $('mapPinsLayer');
    routesLayer.innerHTML = '';
    pinsLayer.innerHTML = '';

    EQ.MAP_ROUTES.forEach(function (pair) {
      const a = EQ.getWorldById(pair[0]);
      const b = EQ.getWorldById(pair[1]);
      if (!a || !b) return;
      const line = createSvgEl('line', {
        x1: a.mapPos.x,
        y1: a.mapPos.y,
        x2: b.mapPos.x,
        y2: b.mapPos.y,
        stroke: 'rgba(255,255,255,0.82)',
        'stroke-width': 5,
        'stroke-dasharray': '10 10',
        'stroke-linecap': 'round'
      });
      routesLayer.appendChild(line);
    });

    EQ.WORLDS.forEach(function (world) {
      const explored = state.exploredWorldIds.has(world.id);
      const g = createSvgEl('g', {
        class: 'map-pin' + (explored ? ' map-pin-explored' : ''),
        role: 'button',
        tabindex: '0',
        'aria-label': world.name + ' (' + world.zh + ')'
      });

      const cx = world.mapPos.x;
      const cy = world.mapPos.y;

      // Halo ring
      g.appendChild(createSvgEl('circle', {
        cx: cx, cy: cy, r: 28,
        fill: world.badgeColor,
        opacity: '0.28'
      }));

      // Main pin medallion
      g.appendChild(createSvgEl('circle', {
        cx: cx, cy: cy, r: 20,
        fill: world.badgeColor,
        stroke: '#ffffff',
        'stroke-width': 4
      }));

      // Star checkmark when explored
      const iconText = createSvgEl('text', {
        x: cx, y: cy + 5,
        'text-anchor': 'middle',
        fill: '#ffffff',
        'font-size': explored ? '18' : '15',
        'font-weight': '900'
      });
      iconText.textContent = explored ? '★' : '▶';
      g.appendChild(iconText);

      // Name pill beneath pin
      const pillW = Math.max(132, world.name.length * 9 + 24);
      g.appendChild(createSvgEl('rect', {
        class: 'map-pin-label-bg',
        x: cx - pillW / 2,
        y: cy + 26,
        width: pillW,
        height: 40,
        rx: 12
      }));

      const title = createSvgEl('text', {
        class: 'map-pin-title',
        x: cx, y: cy + 43
      });
      title.textContent = world.name;
      g.appendChild(title);

      const zh = createSvgEl('text', {
        class: 'map-pin-zh',
        x: cx, y: cy + 59
      });
      zh.textContent = world.zh;
      g.appendChild(zh);

      const launch = function () {
        sound.playClick();
        startWorldRun(world.id);
      };
      g.addEventListener('click', launch);
      g.addEventListener('keydown', function (ev) {
        if (ev.key === 'Enter' || ev.key === ' ') {
          ev.preventDefault();
          launch();
        }
      });

      pinsLayer.appendChild(g);
    });
  }

  function updateMapHeader() {
    $('mapTokenBadge').textContent = '⚡ ' + state.sessionTokens;
    $('mapWorldsBadge').textContent = '🗺 ' + state.exploredWorldIds.size + ' / ' + EQ.WORLDS.length;
    $('btnMapSound').textContent = state.soundEnabled ? 'SFX ON' : 'SFX OFF';
    $('btnEditTeams').classList.toggle('hidden', state.teamCount === 0);
  }

  // --- Starting Worlds / Special Modes ---
  function startWorldRun(worldId) {
    const world = EQ.getWorldById(worldId) || EQ.WORLDS[0];
    state.runMode = 'world';
    state.currentWorld = world;
    state.encounters = EQ.generateWorldEncounters(world.id, state.worldLength, state.includeCategories);
    beginRun();
  }

  function startCategoryPractice() {
    state.runMode = 'category';
    state.currentWorld = EQ.getWorldById('power-city') || EQ.WORLDS[0];
    state.encounters = EQ.generateCategoryPractice();
    beginRun();
  }

  function startFinalChallenge() {
    hideModal('modalWorldComplete');
    state.runMode = 'final';
    state.currentWorld = EQ.getWorldById('power-city') || EQ.WORLDS[0];
    state.encounters = EQ.generateFinalChallenge(state.includeCategories);
    beginRun();
  }

  function beginRun() {
    clearTimers();
    state.encounterIndex = 0;
    state.encounterStatus = state.encounters.map(function () { return 'pending'; });
    state.attempts = 0;
    state.coalOilStage = 1;
    state.isAdvancing = false;
    state.encounterResolved = false;
    state.currentWorldTokens = 0;
    state.currentWorldRecognized = 0;
    state.currentWorldAccepted = 0;
    state.paused = false;

    showScreen('game');
    engine.resize();
    engine.setPaused(false);
    engine.setupLevel(state.currentWorld, state.encounters, {
      onTokenCollect: handleTokenCollect,
      onTravelComplete: handleTravelComplete,
      onFinishReached: handleFinishReached
    });

    updateGameHud();
    renderTeamStrip();
    presentEncounter(0);
  }

  function getCurrentVocab() {
    return state.encounters[state.encounterIndex] || null;
  }

  // --- Gameplay HUD & Team Strip ---
  function updateGameHud() {
    const isFinal = state.runMode === 'final';
    const isCat = state.runMode === 'category';
    $('hudWorldName').textContent = isFinal ? 'Power City Challenge' : (isCat ? 'Category Practice' : state.currentWorld.name);
    $('hudWorldZh').textContent = isFinal ? '終極挑戰' : (isCat ? '能源類別練習' : state.currentWorld.zh);
    $('hudModePill').classList.toggle('hidden', !isFinal);
    $('hudModePill').textContent = 'FINAL CHALLENGE';

    $('hudTokens').textContent = '⚡ ' + state.sessionTokens;
    $('btnHudSound').textContent = state.soundEnabled ? 'SFX ON' : 'SFX OFF';

    const dotsWrap = $('hudProgressDots');
    dotsWrap.innerHTML = '';
    state.encounters.forEach(function (_, idx) {
      const dot = document.createElement('span');
      let cls = 'progress-dot';
      if (state.encounterStatus[idx] === 'done') cls += ' done';
      else if (state.encounterStatus[idx] === 'skipped') cls += ' skipped';
      else if (idx === state.encounterIndex) cls += ' current';
      dot.className = cls;
      dotsWrap.appendChild(dot);
    });
    const shownIdx = Math.min(state.encounterIndex + 1, state.encounters.length);
    $('hudProgressText').textContent = shownIdx + ' / ' + state.encounters.length;
  }

  function renderTeamStrip() {
    const strip = $('teamStrip');
    if (state.teamCount <= 0) {
      strip.classList.add('hidden');
      return;
    }
    strip.classList.remove('hidden');
    strip.innerHTML = '';
    for (let i = 0; i < state.teamCount; i++) {
      const t = state.teams[i];
      const chip = document.createElement('button');
      chip.type = 'button';
      chip.className = 'team-chip' + (i === state.activeTeamIndex ? ' active' : '');
      chip.innerHTML =
        '<span>' + escapeHtml(t.name) + '</span>' +
        '<span class="team-score-badge">' + t.score + '</span>';
      chip.addEventListener('click', function () {
        sound.playClick();
        state.activeTeamIndex = i;
        renderTeamStrip();
      });
      strip.appendChild(chip);
    }
  }

  // --- Encounter Presentation & Voice Loop ---
  function presentEncounter(index) {
    clearTimers();
    const vocab = state.encounters[index];
    if (!vocab) return;

    state.encounterIndex = index;
    state.attempts = 0;
    state.coalOilStage = 1;
    state.isAdvancing = false;
    state.encounterResolved = false;

    $('successBanner').classList.add('hidden');
    $('encounterCard').classList.remove('card-hidden-travel');

    $('encounterQuestion').textContent = vocab.type === 'category'
      ? 'What energy category is this?'
      : 'What energy source is this?';
    $('encounterAttemptBadge').textContent = 'Attempt 1';
    $('sentencePromptBox').classList.add('hidden');
    $('hintBox').classList.add('hidden');
    $('micHeardPill').classList.add('hidden');
    $('clickGuardToast').classList.add('hidden');

    // Load exact provided PNG image (never substitute unrelated images/emojis)
    const imgEl = $('encounterImage');
    const missingBox = $('encounterImageMissing');
    const imgSrc = EQ.getImageSrc(vocab);
    $('missingImagePath').textContent = imgSrc;

    missingBox.classList.add('hidden');
    imgEl.classList.remove('hidden');
    imgEl.alt = 'Energy source encounter picture'; // Do NOT leak the answer in alt text!
    imgEl.onload = function () {
      imgEl.classList.remove('hidden');
      missingBox.classList.add('hidden');
    };
    imgEl.onerror = function () {
      imgEl.classList.add('hidden');
      missingBox.classList.remove('hidden');
      if (console && console.warn) {
        console.warn('[Energy Quest] Missing image during encounter: ' + imgSrc);
      }
    };
    imgEl.src = imgSrc;

    setEncounterControlsDisabled(false);
    updateGameHud();

    // Prompt microphone state cleanly
    if (speech.isSupported()) {
      setMicUi('ready', 'Ready to listen…', 'Press the Mic or start speaking!');
      speech.setLocked(false);
      // Slight beat so card transition settles cleanly before mic activates
      state.micAutoTimer = setTimeout(function () {
        if (state.screen === 'game' && !state.paused && !state.isAdvancing && !state.encounterResolved) {
          startListeningNow();
        }
      }, 380);
    } else {
      speech.setLocked(true);
      setMicUi('idle', 'Voice not supported', 'Use Google Chrome/Edge for mic, or press Teacher Accept.');
    }
  }

  function setEncounterControlsDisabled(disabled) {
    $('btnMic').disabled = disabled || !speech.isSupported();
    $('btnSkipEncounter').disabled = disabled;
    $('btnTeacherAccept').disabled = disabled;
    $('btnRepeatQuestion').disabled = disabled;
  }

  function startListeningNow() {
    if (state.micAutoTimer) {
      clearTimeout(state.micAutoTimer);
      state.micAutoTimer = null;
    }
    if (state.screen !== 'game' || state.paused || state.isAdvancing || state.encounterResolved) return;
    const vocab = getCurrentVocab();
    if (!vocab) return;
    if (!speech.isSupported()) {
      setMicUi('idle', 'Voice not supported', 'Please use Google Chrome or click Teacher Accept.');
      return;
    }

    const stage = vocab.requiresSentenceFallback ? state.coalOilStage : 1;
    sound.playMicStart();
    const ok = speech.start(vocab, { stage: stage });
    if (!ok) {
      setMicUi('idle', 'Tap Mic to speak', 'Click the blue microphone button when ready.');
    }
  }

  function setMicUi(mode, title, feedback, heard) {
    const micBtn = $('btnMic');
    const titleEl = $('micStatusTitle');
    const feedEl = $('micFeedbackText');
    const heardEl = $('micHeardPill');

    micBtn.classList.toggle('listening', mode === 'listening');
    titleEl.className = 'mic-status-title' +
      (mode === 'listening' ? ' is-listening' : (mode === 'retry' ? ' is-retry' : ''));
    titleEl.textContent = title;
    feedEl.textContent = feedback;

    if (heard) {
      heardEl.textContent = 'Heard: "' + heard + '"';
      heardEl.classList.remove('hidden');
    } else {
      heardEl.classList.add('hidden');
    }
  }

  // --- Speech Controller Callbacks ---
  function handleSpeechStateChange(newState) {
    if (state.screen !== 'game' || state.isAdvancing || state.encounterResolved) {
      $('btnMic').classList.remove('listening');
      return;
    }
    if (newState === 'listening') {
      const vocab = getCurrentVocab();
      const extra = (vocab && vocab.requiresSentenceFallback && state.coalOilStage >= 2)
        ? 'Say: "' + vocab.sentencePrompt + '"'
        : 'Speak the English energy source clearly!';
      setMicUi('listening', 'Listening…', extra);
    } else {
      $('btnMic').classList.remove('listening');
    }
  }

  function handleSpeechInterim(text) {
    if (state.screen !== 'game' || state.isAdvancing || state.encounterResolved) return;
    $('micHeardPill').textContent = 'Hearing: "' + text + '"';
    $('micHeardPill').classList.remove('hidden');
  }

  function handleSpeechResult(outcome) {
    if (state.micAutoTimer) {
      clearTimeout(state.micAutoTimer);
      state.micAutoTimer = null;
    }
    if (state.screen !== 'game' || state.paused || state.isAdvancing || state.encounterResolved) return;
    const vocab = getCurrentVocab();
    if (!vocab || outcome.vocabId !== vocab.id) return;

    if (outcome.matched) {
      completeEncounterSuccess(vocab, 'voice', outcome.matchedTranscript);
      return;
    }

    // Unsuccessful attempt — handle retry flow carefully!
    state.attempts += 1;
    sound.playRetry();
    $('encounterAttemptBadge').textContent = 'Attempt ' + (state.attempts + 1);

    // Special Two-Stage Handling for COAL and OIL
    if (vocab.requiresSentenceFallback) {
      if (state.coalOilStage === 1) {
        state.coalOilStage = 2;
        $('sentencePromptText').textContent = '"' + vocab.sentencePrompt + '"';
        $('sentencePromptBox').classList.remove('hidden');
        setMicUi(
          'retry',
          'Try saying it in a sentence!',
          'Say: "' + vocab.sentencePrompt + '" and tap the Mic!',
          outcome.bestHeard
        );
      } else {
        // Stage 2+: keep encouraging & never mark permanently incorrect!
        $('sentencePromptText').textContent = '"' + vocab.sentencePrompt + '"';
        $('sentencePromptBox').classList.remove('hidden');
        $('hintText').textContent = vocab.hint;
        $('hintBox').classList.remove('hidden');
        setMicUi(
          'retry',
          'I heard something close! Try again!',
          'Speak clearly: "' + vocab.sentencePrompt + '" — or ask your teacher.',
          outcome.bestHeard
        );
      }
      return;
    }

    // General Retry System for all other vocabulary items
    if (state.attempts === 1) {
      const msg = outcome.hintMessage || 'Tap the Mic and try again! You can do it!';
      setMicUi('retry', 'Try again!', msg, outcome.bestHeard);
    } else {
      $('hintText').textContent = vocab.hint;
      $('hintBox').classList.remove('hidden');
      const msg = outcome.hintMessage || 'Check the hint above and try again!';
      setMicUi('retry', 'Try again!', msg, outcome.bestHeard);
    }
  }

  function handleSpeechError(err) {
    if (state.screen !== 'game' || state.paused || state.isAdvancing || state.encounterResolved) return;
    if (state.attempts > 0) {
      // Preserve encouraging retry title already shown to students!
      const titleEl = $('micStatusTitle');
      const currentTitle = titleEl.textContent || 'Try again!';
      const heardText = $('micHeardPill').classList.contains('hidden')
        ? ''
        : $('micHeardPill').textContent.replace(/^Heard:\s*"|"$|^Hearing:\s*"/g, '');
      setMicUi('retry', currentTitle, err.message, heardText);
      return;
    }
    setMicUi('idle', err.code === 'no-speech' ? 'Tap Mic to try again' : 'Microphone Notice', err.message);
  }

  function handleSpeechNoSpeech() {
    if (state.screen !== 'game' || state.paused || state.isAdvancing || state.encounterResolved) return;
    const vocab = getCurrentVocab();
    if (vocab && vocab.requiresSentenceFallback && state.coalOilStage >= 2) {
      setMicUi('idle', 'Ready to try the sentence?', 'Tap the Mic and say: "' + vocab.sentencePrompt + '"');
    } else {
      setMicUi('idle', 'Ready to listen', 'Tap the Mic button and speak loudly for the class!');
    }
  }

  // --- Encounter Resolution & Character Movement Synchronization ---
  function completeEncounterSuccess(vocab, method, heardTranscript) {
    if (state.encounterResolved || state.isAdvancing) return;
    clearTimers();
    state.encounterResolved = true;
    state.isAdvancing = true;
    speech.setLocked(true);
    setEncounterControlsDisabled(true);

    state.encounterStatus[state.encounterIndex] = 'done';
    state.sessionEncounteredIds.add(vocab.id);
    state.sessionEncounteredCount += 1;

    if (method === 'voice') {
      state.currentWorldRecognized += 1;
      state.sessionRecognizedCount += 1;
    } else {
      state.currentWorldAccepted += 1;
      state.sessionTeacherAcceptCount += 1;
    }

    // Award team points when team scoring is active
    if (state.teamCount > 0) {
      state.teams[state.activeTeamIndex].score += 10;
      state.activeTeamIndex = (state.activeTeamIndex + 1) % state.teamCount;
      renderTeamStrip();
    }

    // Show celebratory English + Traditional Chinese banner
    const catBadge = $('successCategoryBadge');
    catBadge.textContent = vocab.categoryLabel + ' · ' + vocab.categoryZh;
    catBadge.className = 'cat-badge' + (vocab.category === 'non-renewable' ? ' cat-badge-nonrenewable' : '');

    const fossilBadge = $('successFossilBadge');
    if (vocab.notFossilFuelNote) {
      fossilBadge.textContent = 'NOT a fossil fuel!';
      fossilBadge.classList.remove('hidden');
    } else if (vocab.isFossilFuel && vocab.id !== 'fossil-fuels') {
      fossilBadge.textContent = 'Fossil Fuel';
      fossilBadge.classList.remove('hidden');
    } else if (vocab.isWindPower) {
      fossilBadge.textContent = vocab.windDetail;
      fossilBadge.classList.remove('hidden');
    } else {
      fossilBadge.classList.add('hidden');
    }

    $('successTerm').textContent = vocab.term;
    $('successZh').textContent = vocab.zh;
    $('successDetail').textContent = vocab.actionLabel +
      (method === 'teacher' ? ' (Teacher Accepted)' : (heardTranscript ? ' (Heard: "' + heardTranscript + '")' : ''));

    // Hide encounter card so full canvas movement is unobstructed!
    $('encounterCard').classList.add('card-hidden-travel');
    $('successBanner').classList.remove('hidden');

    updateGameHud();
    sound.playSuccess();
    engine.activateStationAndAdvance(state.encounterIndex);
  }

  function handleTokenCollect() {
    state.currentWorldTokens += 1;
    state.sessionTokens += 1;
    if (state.teamCount > 0) {
      // Bonus 2 points goes to the team that just unlocked this road!
      const prevTeam = (state.activeTeamIndex - 1 + state.teamCount) % state.teamCount;
      state.teams[prevTeam].score += 2;
      renderTeamStrip();
    }
    updateGameHud();
  }

  function handleTravelComplete(nextIndex) {
    if (state.screen !== 'game') return;
    presentEncounter(nextIndex);
  }

  function handleFinishReached() {
    if (state.screen !== 'game') return;
    clearTimers();
    speech.setLocked(true);
    state.isAdvancing = false;
    $('successBanner').classList.add('hidden');

    if (state.runMode === 'world' && state.currentWorld) {
      state.exploredWorldIds.add(state.currentWorld.id);
      $('wcTitle').textContent = state.currentWorld.name + ' Complete!';
      $('wcStats').innerHTML =
        '<div class="wc-stat-pill">🎤 Recognized: ' + state.currentWorldRecognized + ' / ' + state.encounters.length + '</div>' +
        '<div class="wc-stat-pill">✓ Teacher Accepted: ' + state.currentWorldAccepted + '</div>' +
        '<div class="wc-stat-pill">⚡ Tokens: +' + state.currentWorldTokens + '</div>';
      showModal('modalWorldComplete');
    } else if (state.runMode === 'final') {
      sound.playVictory();
      setTimeout(function () {
        if (state.screen === 'game') showScreen('summary');
      }, 950);
    } else {
      // Category practice finished -> back to map
      setTimeout(function () {
        if (state.screen === 'game') showScreen('map');
      }, 900);
    }
  }

  function handleSkipEncounter() {
    if (state.isAdvancing || state.encounterResolved) return;
    clearTimers();
    sound.playClick();
    speech.setLocked(true);
    const vocab = getCurrentVocab();
    if (vocab) state.sessionEncounteredIds.add(vocab.id);
    state.encounterStatus[state.encounterIndex] = 'skipped';
    const nextIdx = state.encounterIndex + 1;
    engine.skipToStation(nextIdx);
    if (nextIdx >= state.encounters.length) {
      handleFinishReached();
    } else {
      presentEncounter(nextIdx);
    }
  }

  function handleRepeatQuestion() {
    if (state.isAdvancing || state.encounterResolved || state.paused) return;
    const vocab = getCurrentVocab();
    if (!vocab) return;
    clearTimers();
    speech.stop();
    const prompt = vocab.requiresSentenceFallback && state.coalOilStage >= 2
      ? 'Try saying it in a sentence! ' + vocab.sentencePrompt
      : (vocab.type === 'category' ? 'What energy category is this?' : 'What energy source is this?');
    sound.speakPrompt(prompt);
    if (speech.isSupported()) {
      setMicUi('idle', 'Repeating question…', 'Listening starts right after the prompt.');
      state.repeatTimer = setTimeout(function () {
        if (state.screen === 'game' && !state.paused && !state.isAdvancing && !state.encounterResolved) {
          startListeningNow();
        }
      }, 1550);
    }
  }

  function togglePause() {
    if (state.screen !== 'game') return;
    state.paused = !state.paused;
    engine.setPaused(state.paused);
    if (state.paused) {
      clearTimers();
      speech.setLocked(true);
      sound.stopSpeaking();
      showModal('modalPause');
    } else {
      hideModal('modalPause');
      if (!state.isAdvancing && !state.encounterResolved && speech.isSupported()) {
        speech.setLocked(false);
        setMicUi('ready', 'Resumed!', 'Tap the Mic to continue speaking!');
      }
    }
  }

  // --- Summary & Educational Review Rendering ---
  function buildReviewCard(vocab, showWindDetail) {
    const report = state.assetReport || EQ.getAssetReport();
    const status = report.entries.find(function (e) { return e.id === vocab.id; });
    const imgSrc = EQ.getImageSrc(vocab);
    const card = document.createElement('div');
    card.className = 'review-item-card';

    const wrap = document.createElement('div');
    wrap.className = 'review-thumb-wrap';
    if (status && status.status === 'missing') {
      wrap.innerHTML = '<div class="review-thumb-missing">Missing:<br>' + escapeHtml(vocab.image) + '</div>';
    } else {
      const img = document.createElement('img');
      img.src = imgSrc;
      img.alt = vocab.term;
      img.onerror = function () {
        wrap.innerHTML = '<div class="review-thumb-missing">Missing:<br>' + escapeHtml(vocab.image) + '</div>';
      };
      wrap.appendChild(img);
    }
    card.appendChild(wrap);

    const en = document.createElement('div');
    en.className = 'review-item-en';
    en.textContent = vocab.term;
    card.appendChild(en);

    const zh = document.createElement('div');
    zh.className = 'review-item-zh';
    zh.textContent = vocab.zh;
    card.appendChild(zh);

    if (showWindDetail && vocab.windDetail) {
      const note = document.createElement('div');
      note.className = 'review-item-note';
      note.textContent = vocab.windDetail;
      card.appendChild(note);
    }
    return card;
  }

  function renderSummaryScreen() {
    $('statEncountered').textContent = state.sessionEncounteredCount;
    $('statRecognized').textContent = state.sessionRecognizedCount;
    $('statTokens').textContent = state.sessionTokens;
    $('statWorlds').textContent = state.exploredWorldIds.size;

    const exploredWrap = $('exploredWorldsRow');
    exploredWrap.innerHTML = '';
    if (state.exploredWorldIds.size === 0) {
      exploredWrap.innerHTML = '<span class="world-badge-pill">Ready to explore all 7 destinations!</span>';
    } else {
      state.exploredWorldIds.forEach(function (wid) {
        const w = EQ.getWorldById(wid);
        if (!w) return;
        const badge = document.createElement('span');
        badge.className = 'world-badge-pill';
        badge.textContent = '★ ' + w.name + ' · ' + w.zh;
        exploredWrap.appendChild(badge);
      });
    }

    const teamsRow = $('summaryTeamsRow');
    if (state.teamCount > 0) {
      teamsRow.classList.remove('hidden');
      teamsRow.innerHTML = '';
      const sorted = state.teams.slice(0, state.teamCount).sort(function (a, b) { return b.score - a.score; });
      sorted.forEach(function (t, i) {
        const badge = document.createElement('span');
        badge.className = 'world-badge-pill';
        badge.textContent = (i === 0 ? '🏆 ' : '') + t.name + ': ' + t.score + ' pts';
        teamsRow.appendChild(badge);
      });
    } else {
      teamsRow.classList.add('hidden');
    }

    // Populate educational review sections using exact vocabulary & images
    const renWrap = $('reviewRenewableList');
    const windWrap = $('reviewWindList');
    const fosWrap = $('reviewFossilList');
    const nucWrap = $('reviewNuclearList');
    const conceptWrap = $('reviewConceptList');
    renWrap.innerHTML = '';
    windWrap.innerHTML = '';
    fosWrap.innerHTML = '';
    nucWrap.innerHTML = '';
    conceptWrap.innerHTML = '';

    EQ.VOCABULARY_DB.forEach(function (v) {
      if (v.isWindPower) {
        windWrap.appendChild(buildReviewCard(v, true));
      } else if (v.category === 'renewable') {
        renWrap.appendChild(buildReviewCard(v, false));
      } else if (v.id === 'coal' || v.id === 'oil' || v.id === 'natural-gas') {
        fosWrap.appendChild(buildReviewCard(v, false));
      } else if (v.id === 'nuclear-energy') {
        nucWrap.appendChild(buildReviewCard(v, false));
      } else {
        conceptWrap.appendChild(buildReviewCard(v, false));
      }
    });
  }

  // --- Fullscreen & Sound ---
  function toggleFullscreen() {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen().catch(function () {});
    } else {
      document.exitFullscreen().catch(function () {});
    }
  }

  function toggleSound() {
    state.soundEnabled = !state.soundEnabled;
    sound.setEnabled(state.soundEnabled);
    $('btnMapSound').textContent = state.soundEnabled ? 'SFX ON' : 'SFX OFF';
    $('btnHudSound').textContent = state.soundEnabled ? 'SFX ON' : 'SFX OFF';
    if (state.soundEnabled) sound.playClick();
  }

  // --- Event Wiring ---
  function bindEvents() {
    // Title screen
    $('btnStartAdventure').addEventListener('click', function () {
      sound.playClick();
      showScreen('map');
    });
    $('btnTitleReview').addEventListener('click', function () {
      sound.playClick();
      showScreen('summary');
    });
    $('btnTitleAssets').addEventListener('click', function () {
      sound.playClick();
      renderAssetsModal();
      showModal('modalAssets');
    });
    $('btnTitleFullscreen').addEventListener('click', toggleFullscreen);

    // Map screen
    $('btnMapHome').addEventListener('click', function () {
      sound.playClick();
      showScreen('title');
    });
    $('btnMapAssets').addEventListener('click', function () {
      sound.playClick();
      renderAssetsModal();
      showModal('modalAssets');
    });
    $('btnMapWarningOpen').addEventListener('click', function () {
      renderAssetsModal();
      showModal('modalAssets');
    });
    $('btnMapSound').addEventListener('click', toggleSound);
    $('btnMapFullscreen').addEventListener('click', toggleFullscreen);

    $('selectWorldLength').addEventListener('change', function (e) {
      state.worldLength = parseInt(e.target.value, 10) || 6;
    });
    $('toggleCategories').addEventListener('change', function (e) {
      state.includeCategories = Boolean(e.target.checked);
    });
    $('selectTeamCount').addEventListener('change', function (e) {
      state.teamCount = parseInt(e.target.value, 10) || 0;
      state.activeTeamIndex = 0;
      $('btnEditTeams').classList.toggle('hidden', state.teamCount === 0);
    });
    $('btnEditTeams').addEventListener('click', function () {
      const wrap = $('teamInputsWrap');
      wrap.innerHTML = '';
      for (let i = 0; i < state.teamCount; i++) {
        const row = document.createElement('div');
        row.className = 'team-input-row';
        row.innerHTML =
          '<label for="teamNameInput' + i + '">Team ' + (i + 1) + '</label>' +
          '<input id="teamNameInput' + i + '" type="text" maxlength="20" value="' + escapeHtml(state.teams[i].name) + '" />';
        wrap.appendChild(row);
      }
      showModal('modalTeams');
    });
    $('btnTeamsCancel').addEventListener('click', function () { hideModal('modalTeams'); });
    $('btnTeamsSave').addEventListener('click', function () {
      for (let i = 0; i < state.teamCount; i++) {
        const input = $('teamNameInput' + i);
        if (input && input.value.trim()) {
          state.teams[i].name = input.value.trim();
        }
      }
      hideModal('modalTeams');
      if (state.screen === 'game') renderTeamStrip();
    });

    $('btnPracticeCategories').addEventListener('click', function () {
      sound.playClick();
      startCategoryPractice();
    });
    $('btnOpenReviewFromMap').addEventListener('click', function () {
      sound.playClick();
      showScreen('summary');
    });
    $('btnStartFinalChallenge').addEventListener('click', function () {
      sound.playClick();
      startFinalChallenge();
    });

    // Gameplay HUD & Controls
    $('btnGameMap').addEventListener('click', function () {
      sound.playClick();
      showScreen('map');
    });
    $('btnHudPause').addEventListener('click', togglePause);
    $('btnHudSound').addEventListener('click', toggleSound);
    $('btnHudAssets').addEventListener('click', function () {
      renderAssetsModal();
      showModal('modalAssets');
    });
    $('btnHudFullscreen').addEventListener('click', toggleFullscreen);

    // Strictly prevent accidental click-to-advance on the vocabulary image!
    $('encounterImageFrame').addEventListener('click', function () {
      const frame = $('encounterImageFrame');
      const toast = $('clickGuardToast');
      frame.classList.remove('shake');
      void frame.offsetWidth;
      frame.classList.add('shake');
      toast.classList.remove('hidden');
      setTimeout(function () { toast.classList.add('hidden'); }, 1500);
    });

    $('btnMic').addEventListener('click', function () {
      if (state.paused || state.isAdvancing || state.encounterResolved) return;
      if (speech.listening) {
        sound.playMicStop();
        speech.stop();
        setMicUi('idle', 'Paused listening', 'Tap the Mic button to speak again!');
      } else {
        startListeningNow();
      }
    });

    $('btnRepeatQuestion').addEventListener('click', handleRepeatQuestion);
    $('btnRestartWorld').addEventListener('click', function () {
      sound.playClick();
      if (state.runMode === 'final') startFinalChallenge();
      else if (state.runMode === 'category') startCategoryPractice();
      else if (state.currentWorld) startWorldRun(state.currentWorld.id);
    });
    $('btnSkipEncounter').addEventListener('click', handleSkipEncounter);
    $('btnTeacherAccept').addEventListener('click', function () {
      if (state.paused || state.isAdvancing || state.encounterResolved) return;
      const vocab = getCurrentVocab();
      if (vocab) completeEncounterSuccess(vocab, 'teacher', '');
    });

    // World Complete Modal
    $('btnWcFinalChallenge').addEventListener('click', function () {
      sound.playClick();
      startFinalChallenge();
    });
    $('btnWcChooseWorld').addEventListener('click', function () {
      hideModal('modalWorldComplete');
      showScreen('map');
    });
    $('btnWcReview').addEventListener('click', function () {
      hideModal('modalWorldComplete');
      showScreen('summary');
    });

    // Pause Modal
    $('btnPauseResume').addEventListener('click', togglePause);
    $('btnPauseRestart').addEventListener('click', function () {
      hideModal('modalPause');
      state.paused = false;
      engine.setPaused(false);
      if (state.runMode === 'final') startFinalChallenge();
      else if (state.runMode === 'category') startCategoryPractice();
      else if (state.currentWorld) startWorldRun(state.currentWorld.id);
    });
    $('btnPauseMap').addEventListener('click', function () {
      hideModal('modalPause');
      showScreen('map');
    });

    // Summary Screen
    $('btnSummaryMap').addEventListener('click', function () {
      sound.playClick();
      showScreen('map');
    });
    $('btnSummaryReplayFinal').addEventListener('click', function () {
      sound.playClick();
      startFinalChallenge();
    });
    $('btnSummaryResetSession').addEventListener('click', function () {
      sound.playClick();
      state.sessionEncounteredIds.clear();
      state.sessionEncounteredCount = 0;
      state.sessionRecognizedCount = 0;
      state.sessionTeacherAcceptCount = 0;
      state.sessionTokens = 0;
      state.exploredWorldIds.clear();
      state.teams.forEach(function (t) { t.score = 0; });
      state.activeTeamIndex = 0;
      showScreen('map');
    });

    // Assets Diagnostics Modal
    $('btnAssetsClose').addEventListener('click', function () { hideModal('modalAssets'); });
    $('btnAssetsDone').addEventListener('click', function () { hideModal('modalAssets'); });
    $('btnRecheckAssets').addEventListener('click', function () {
      runAssetCheck().then(renderAssetsModal);
    });

    // Safe Classroom Keyboard Shortcuts (no accidental Space progression!)
    document.addEventListener('keydown', function (ev) {
      if (ev.target && (ev.target.tagName === 'INPUT' || ev.target.tagName === 'SELECT')) return;
      if (state.screen !== 'game') return;
      const key = ev.key.toLowerCase();
      if (key === 'p') {
        ev.preventDefault();
        togglePause();
      } else if (key === 'm' && !state.paused && !state.isAdvancing && !state.encounterResolved) {
        ev.preventDefault();
        $('btnMic').click();
      } else if (key === 'r' && !state.paused && !state.isAdvancing && !state.encounterResolved) {
        ev.preventDefault();
        handleRepeatQuestion();
      } else if (key === 't' && !state.paused && !state.isAdvancing && !state.encounterResolved) {
        ev.preventDefault();
        const vocab = getCurrentVocab();
        if (vocab) completeEncounterSuccess(vocab, 'teacher', '');
      }
    });
  }

  // --- Boot ---
  bindEvents();
  updateTitleBadges();
  engine.setAttractWorld(EQ.WORLDS[0]);
  runAssetCheck();
})(window);
