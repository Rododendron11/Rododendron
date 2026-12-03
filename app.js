import { BUILTIN_RINGTONES, PIANO_NOTES, audioEngine } from './audio.js';

const STORAGE_KEYS = {
  selectedId: 'shaketone_selected_id',
  activeTab: 'shaketone_active_tab',
  sensitivity: 'shaketone_sensitivity',
  volume: 'shaketone_volume',
};

const ALL_PIANO_BY_ID = new Map(PIANO_NOTES.map((n) => [n.id, n]));

// State
const state = {
  ringtones: [...BUILTIN_RINGTONES],
  selectedId: localStorage.getItem(STORAGE_KEYS.selectedId) || BUILTIN_RINGTONES[0].id,
  activeTab: localStorage.getItem(STORAGE_KEYS.activeTab) === 'piano' ? 'piano' : 'ringtones',
  activeOctave: 4,
  pianoScrolledOnce: false,
  sensitivity: Number(localStorage.getItem(STORAGE_KEYS.sensitivity) || 6), // 1 (hard shake) .. 10 (light shake)
  volume: Number(localStorage.getItem(STORAGE_KEYS.volume) || 85),
  motionEnabled: false,
  motionListening: false,
  permissionAsked: false,
  motionSupported: 'DeviceMotionEvent' in window,
  needsPermissionPrompt:
    typeof DeviceMotionEvent !== 'undefined' &&
    typeof DeviceMotionEvent.requestPermission === 'function',
  lastShakeAt: 0,
  shakeCooldownMs: 900,
  displayForce: 0,
  gravity: { x: 0, y: 0, z: 0, initialized: false },
};

// Ensure selectedId exists across ringtones and piano keys
if (!state.ringtones.some((r) => r.id === state.selectedId) && !ALL_PIANO_BY_ID.has(state.selectedId)) {
  state.selectedId = state.ringtones[0].id;
}
if (ALL_PIANO_BY_ID.has(state.selectedId)) {
  state.activeOctave = ALL_PIANO_BY_ID.get(state.selectedId).octave;
}

// DOM refs
const els = {
  httpsWarning: document.getElementById('httpsWarning'),
  sensorBadge: document.getElementById('sensorBadge'),
  sensorBadgeText: document.getElementById('sensorBadgeText'),
  shakeHub: document.getElementById('shakeHub'),
  phoneStage: document.getElementById('phoneStage'),
  selectedIcon: document.getElementById('selectedIcon'),
  selectedName: document.getElementById('selectedName'),
  selectedSubtitle: document.getElementById('selectedSubtitle'),
  shakeHint: document.getElementById('shakeHint'),
  shakeForceValue: document.getElementById('shakeForceValue'),
  meterFill: document.getElementById('meterFill'),
  meterThreshold: document.getElementById('meterThreshold'),
  enableMotionBtn: document.getElementById('enableMotionBtn'),
  playStopBtn: document.getElementById('playStopBtn'),
  playStopIcon: document.getElementById('playStopIcon'),
  playStopText: document.getElementById('playStopText'),
  testShakeBtn: document.getElementById('testShakeBtn'),
  sensitivityRange: document.getElementById('sensitivityRange'),
  sensitivityText: document.getElementById('sensitivityText'),
  volumeRange: document.getElementById('volumeRange'),
  volumeText: document.getElementById('volumeText'),
  ringtoneGrid: document.getElementById('ringtoneGrid'),
  customAudioInput: document.getElementById('customAudioInput'),
  tabRingtones: document.getElementById('tabRingtones'),
  tabPiano: document.getElementById('tabPiano'),
  panelRingtones: document.getElementById('panelRingtones'),
  panelPiano: document.getElementById('panelPiano'),
  pianoSelectedPill: document.getElementById('pianoSelectedPill'),
  octaveBar: document.getElementById('octaveBar'),
  pianoScroll: document.getElementById('pianoScroll'),
  pianoKeys: document.getElementById('pianoKeys'),
  toast: document.getElementById('toast'),
};

/* ---------------- Helpers ---------------- */

let toastTimer = null;
function showToast(message) {
  els.toast.textContent = message;
  els.toast.classList.add('show');
  if (toastTimer) clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    els.toast.classList.remove('show');
  }, 2400);
}

function getSelectedRingtone() {
  return (
    state.ringtones.find((r) => r.id === state.selectedId) ||
    ALL_PIANO_BY_ID.get(state.selectedId) ||
    state.ringtones[0]
  );
}

/**
 * Converts sensitivity slider (1..10) into acceleration threshold (m/s^2).
 * 1 = needs strong shake (26 m/s^2), 10 = very sensitive (7 m/s^2)
 */
function getShakeThreshold() {
  return Math.round((28 - state.sensitivity * 2.1) * 10) / 10;
}

function getSensitivityLabel(val) {
  if (val <= 3) return 'Nízka (silné trasenie)';
  if (val <= 7) return 'Stredná';
  return 'Vysoká (jemné trasenie)';
}

/* ---------------- UI Rendering ---------------- */

function updateHubUI() {
  const active = getSelectedRingtone();
  els.shakeHub.style.setProperty('--active-color', active.color || '#38bdf8');
  els.selectedIcon.textContent = active.icon;
  els.selectedName.textContent = active.name;
  els.selectedSubtitle.textContent = active.subtitle;

  const isPlaying = audioEngine.isPlaying;
  els.shakeHub.classList.toggle('is-ringing', isPlaying);
  els.playStopIcon.textContent = isPlaying ? '⏹️' : '▶️';
  els.playStopText.textContent = isPlaying ? 'Zastaviť' : 'Prehrať';

  if (isPlaying) {
    els.shakeHint.textContent = 'Práve zvoní... ťukni Zastaviť alebo zatras znova!';
  } else if (state.motionEnabled) {
    els.shakeHint.textContent = 'Senzor aktívny — zatras mobilom a zazvoní!';
  } else if (state.needsPermissionPrompt) {
    els.shakeHint.textContent = 'Ťukni na „Aktivovať trasenie“ pre povolenie senzora na iPhone.';
  } else {
    els.shakeHint.textContent = 'Zatras mobilom alebo klikni na „Test trasenia“!';
  }
}

function updateSensitivityUI() {
  els.sensitivityRange.value = String(state.sensitivity);
  els.sensitivityText.textContent = getSensitivityLabel(state.sensitivity);
  const threshold = getShakeThreshold();
  const maxMeter = 32;
  const pct = Math.min(95, Math.max(10, (threshold / maxMeter) * 100));
  els.meterThreshold.style.left = `${pct}%`;
}

function updateVolumeUI() {
  els.volumeRange.value = String(state.volume);
  els.volumeText.textContent = `${state.volume} %`;
  audioEngine.setVolume(state.volume / 100);
}

function updateSensorBadge(status, text) {
  els.sensorBadge.classList.remove('status-idle', 'status-active', 'status-error');
  els.sensorBadge.classList.add(`status-${status}`);
  els.sensorBadgeText.textContent = text;

  if (status === 'active') {
    els.enableMotionBtn.classList.add('hidden');
  } else {
    els.enableMotionBtn.classList.remove('hidden');
  }
}

function renderRingtoneGrid() {
  els.ringtoneGrid.innerHTML = '';

  for (const rt of state.ringtones) {
    const isSelected = rt.id === state.selectedId;
    const isPlaying = audioEngine.isPlaying && audioEngine.currentId === rt.id;

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `ringtone-card${isSelected ? ' selected' : ''}${isPlaying ? ' playing' : ''}`;
    btn.style.setProperty('--card-color', rt.color || '#38bdf8');
    btn.setAttribute('role', 'listitem');
    btn.setAttribute('aria-pressed', String(isSelected));
    btn.dataset.id = rt.id;

    btn.innerHTML = `
      <div class="card-icon" aria-hidden="true">${rt.icon}</div>
      <div class="card-body">
        <div class="card-title-row">
          <span class="card-title">${escapeHtml(rt.name)}</span>
        </div>
        <div class="card-sub">${escapeHtml(rt.subtitle)}</div>
        <div class="card-meta">
          <span class="tag">${escapeHtml(rt.category)}</span>
          <span class="selected-pill">Zvolený</span>
        </div>
      </div>
      <div class="eq-bars" aria-hidden="true">
        <span></span><span></span><span></span>
      </div>
    `;

    btn.addEventListener('click', () => handleSelectRingtone(rt.id));
    els.ringtoneGrid.appendChild(btn);
  }
}

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/* ---------------- Full 88-Key Piano UI ---------------- */

const OCTAVE_ANCHORS = new Map(); // octave -> left offset in px

function buildPianoKeyboard() {
  els.pianoKeys.innerHTML = '';
  OCTAVE_ANCHORS.clear();

  let whiteIndex = 0;

  for (const note of PIANO_NOTES) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.dataset.id = note.id;
    btn.dataset.octave = String(note.octave);
    btn.setAttribute('aria-label', `${note.name} (${note.freq.toFixed(1)} Hz)`);

    if (!note.isSharp) {
      btn.className = `piano-key-white${note.noteName === 'C' ? ' is-c' : ''}`;
      btn.innerHTML = `
        <span class="key-note">${note.note}</span>
        <span class="key-freq">${Math.round(note.freq)}</span>
      `;
      if (!OCTAVE_ANCHORS.has(note.octave)) {
        OCTAVE_ANCHORS.set(note.octave, 4 + whiteIndex * 50);
      }
      whiteIndex += 1;
    } else {
      btn.className = 'piano-key-black';
      btn.style.left = `${whiteIndex * 50 - 13}px`;
      btn.innerHTML = `<span class="key-note">${note.note}</span>`;
    }

    btn.addEventListener('click', () => handleSelectPianoNote(note.id, btn));
    els.pianoKeys.appendChild(btn);
  }

  // Build octave jump pills (0..8)
  els.octaveBar.innerHTML = '';
  for (let oct = 0; oct <= 8; oct += 1) {
    const pill = document.createElement('button');
    pill.type = 'button';
    pill.className = 'octave-btn';
    pill.dataset.octave = String(oct);
    pill.textContent = oct === 4 ? 'Oktáva 4 (C4)' : `Oktáva ${oct}`;
    pill.addEventListener('click', () => {
      state.activeOctave = oct;
      updateOctaveBarUI();
      scrollPianoToOctave(oct, true);
    });
    els.octaveBar.appendChild(pill);
  }

  updatePianoSelectionUI();
  updateOctaveBarUI();
}

function updatePianoSelectionUI() {
  const active = getSelectedRingtone();
  const isPiano = Boolean(active && active.isPiano);

  if (isPiano) {
    els.pianoSelectedPill.textContent = `${active.note} • ${active.freq.toFixed(1)} Hz`;
  } else {
    els.pianoSelectedPill.textContent = 'Vyber kláves';
  }

  const keyButtons = els.pianoKeys.querySelectorAll('button[data-id]');
  for (const btn of keyButtons) {
    const selected = btn.dataset.id === state.selectedId;
    btn.classList.toggle('selected', selected);
    btn.setAttribute('aria-pressed', String(selected));
  }
}

function updateOctaveBarUI() {
  const buttons = els.octaveBar.querySelectorAll('.octave-btn');
  for (const btn of buttons) {
    btn.classList.toggle('active', Number(btn.dataset.octave) === state.activeOctave);
  }
}

function scrollPianoToOctave(octave, smooth = true) {
  const anchor = OCTAVE_ANCHORS.get(octave);
  if (typeof anchor !== 'number') return;
  const targetLeft = Math.max(0, anchor - 24);
  els.pianoScroll.scrollTo({
    left: targetLeft,
    behavior: smooth ? 'smooth' : 'auto',
  });
}

function setActiveTab(tab) {
  state.activeTab = tab === 'piano' ? 'piano' : 'ringtones';
  localStorage.setItem(STORAGE_KEYS.activeTab, state.activeTab);

  const isPiano = state.activeTab === 'piano';
  els.tabRingtones.classList.toggle('active', !isPiano);
  els.tabRingtones.setAttribute('aria-selected', String(!isPiano));
  els.tabPiano.classList.toggle('active', isPiano);
  els.tabPiano.setAttribute('aria-selected', String(isPiano));

  els.panelRingtones.classList.toggle('hidden', isPiano);
  els.panelPiano.classList.toggle('hidden', !isPiano);

  if (isPiano && !state.pianoScrolledOnce) {
    state.pianoScrolledOnce = true;
    requestAnimationFrame(() => scrollPianoToOctave(state.activeOctave, false));
  }
}

async function handleSelectPianoNote(id, keyEl) {
  audioEngine.unlock();

  const note = ALL_PIANO_BY_ID.get(id);
  if (!note) return;

  state.selectedId = id;
  state.activeOctave = note.octave;
  localStorage.setItem(STORAGE_KEYS.selectedId, id);

  audioEngine.playRingtone(note, { overlap: true });

  if (keyEl) {
    keyEl.classList.add('pressed');
    setTimeout(() => keyEl.classList.remove('pressed'), 150);
  }

  updateHubUI();
  updatePianoSelectionUI();
  updateOctaveBarUI();
  renderRingtoneGrid();
  showToast(`🎹 ${note.note} (${note.freq.toFixed(1)} Hz) — zatras mobilom!`);

  if (!state.motionEnabled && state.motionSupported) {
    if (state.needsPermissionPrompt && !state.permissionAsked) {
      state.permissionAsked = true;
      await requestMotionAccess();
    } else if (!state.needsPermissionPrompt) {
      startMotionListener();
    }
  }
}

/* ---------------- Ringtone Playback & Shake Trigger ---------------- */

async function handleSelectRingtone(id) {
  audioEngine.unlock();

  const wasSameAndPlaying = state.selectedId === id && audioEngine.isPlaying && audioEngine.currentId === id;
  state.selectedId = id;
  localStorage.setItem(STORAGE_KEYS.selectedId, id);

  const selected = getSelectedRingtone();

  if (wasSameAndPlaying) {
    audioEngine.stop();
    showToast(`Zvolený: ${selected.name} — zatras mobilom!`);
  } else {
    audioEngine.playRingtone(selected);
    showToast(`Zvolený: ${selected.name} — zatras mobilom!`);
  }

  updateHubUI();
  updatePianoSelectionUI();
  renderRingtoneGrid();

  // Opportunistically activate motion sensor on first ringtone tap
  if (!state.motionEnabled && state.motionSupported) {
    if (state.needsPermissionPrompt && !state.permissionAsked) {
      state.permissionAsked = true;
      await requestMotionAccess();
    } else if (!state.needsPermissionPrompt) {
      startMotionListener();
    }
  }
}

function triggerShakePlayback(source = 'shake') {
  const now = Date.now();
  if (source === 'shake' && now - state.lastShakeAt < state.shakeCooldownMs) {
    return;
  }
  state.lastShakeAt = now;

  const selected = getSelectedRingtone();
  audioEngine.unlock();
  audioEngine.playRingtone(selected);

  // Haptic feedback on Android devices
  if (typeof navigator.vibrate === 'function') {
    navigator.vibrate([80, 40, 120]);
  }

  // Trigger visual shake animation pulse
  els.phoneStage.classList.remove('shake-anim');
  void els.phoneStage.offsetWidth;
  els.phoneStage.classList.add('shake-anim');
  setTimeout(() => els.phoneStage.classList.remove('shake-anim'), 900);

  if (source === 'shake') {
    showToast(`📳 Zatrasenie! Hrá: ${selected.name}`);
  } else {
    showToast(`📳 Test trasenia: ${selected.name}`);
  }
}

/* ---------------- DeviceMotion Shake Detection ---------------- */

function handleDeviceMotion(event) {
  let linearMag = 0;

  const acc = event.acceleration;
  const accG = event.accelerationIncludingGravity;

  if (acc && isFiniteNumber(acc.x) && isFiniteNumber(acc.y) && isFiniteNumber(acc.z)) {
    linearMag = Math.sqrt(acc.x * acc.x + acc.y * acc.y + acc.z * acc.z);
  } else if (accG && isFiniteNumber(accG.x) && isFiniteNumber(accG.y) && isFiniteNumber(accG.z)) {
    // High-pass filter to remove constant 9.81 m/s^2 gravity vector regardless of orientation
    const alpha = 0.8;
    if (!state.gravity.initialized) {
      state.gravity.x = accG.x;
      state.gravity.y = accG.y;
      state.gravity.z = accG.z;
      state.gravity.initialized = true;
    } else {
      state.gravity.x = alpha * state.gravity.x + (1 - alpha) * accG.x;
      state.gravity.y = alpha * state.gravity.y + (1 - alpha) * accG.y;
      state.gravity.z = alpha * state.gravity.z + (1 - alpha) * accG.z;
    }
    const lx = accG.x - state.gravity.x;
    const ly = accG.y - state.gravity.y;
    const lz = accG.z - state.gravity.z;
    linearMag = Math.sqrt(lx * lx + ly * ly + lz * lz);
  } else {
    return;
  }

  // Mark sensor genuinely active once real motion data arrives
  if (!state.motionEnabled) {
    state.motionEnabled = true;
    updateSensorBadge('active', 'Trasenie aktívne');
    updateHubUI();
  }

  // Peak-hold visual meter
  state.displayForce = Math.max(linearMag, state.displayForce * 0.85);

  const threshold = getShakeThreshold();
  if (linearMag >= threshold) {
    triggerShakePlayback('shake');
  }
}

function isFiniteNumber(n) {
  return typeof n === 'number' && Number.isFinite(n);
}

function startMotionListener() {
  if (state.motionListening) return;
  window.addEventListener('devicemotion', handleDeviceMotion, { passive: true });
  state.motionListening = true;
  state.motionEnabled = true;
  updateSensorBadge('active', 'Trasenie aktívne');
  updateHubUI();
}

async function requestMotionAccess() {
  audioEngine.unlock();

  if (!state.motionSupported) {
    updateSensorBadge('error', 'Bez senzora (použi Test)');
    showToast('Toto zariadenie nemá senzor trasenia — použi Test trasenia.');
    return;
  }

  if (state.needsPermissionPrompt) {
    try {
      const res = await DeviceMotionEvent.requestPermission();
      if (res === 'granted') {
        startMotionListener();
        showToast('✅ Senzor povolený! Teraz zatras mobilom.');
      } else {
        updateSensorBadge('error', 'Senzor zamietnutý');
        showToast('Prístup k senzoru bol zamietnutý. Povoľ ho v nastaveniach Safari.');
      }
    } catch (err) {
      updateSensorBadge('error', 'Chyba povolenia');
      showToast('Nepodarilo sa požiadať o senzor. Skontroluj HTTPS pripojenie.');
      console.error(err);
    }
  } else {
    startMotionListener();
    showToast('✅ Senzor trasenia aktivovaný! Zatras mobilom.');
  }
}

/* ---------------- Meter Animation Loop ---------------- */

function tickMeter() {
  state.displayForce *= 0.9;
  if (state.displayForce < 0.05) state.displayForce = 0;

  const maxMeter = 32;
  const pct = Math.min(100, (state.displayForce / maxMeter) * 100);
  els.meterFill.style.width = `${pct.toFixed(1)}%`;
  els.shakeForceValue.textContent = `${state.displayForce.toFixed(1)} m/s²`;

  requestAnimationFrame(tickMeter);
}

/* ---------------- Custom Audio Upload ---------------- */

async function handleCustomAudioUpload(event) {
  const file = event.target.files?.[0];
  if (!file) return;

  audioEngine.unlock();
  const cleanName = file.name.replace(/\.[^/.]+$/, '').slice(0, 26) || 'Vlastný zvuk';
  const id = `custom-${Date.now()}`;

  try {
    let customBuffer = null;
    let customUrl = null;
    try {
      customBuffer = await audioEngine.decodeCustomFile(file);
    } catch {
      customUrl = URL.createObjectURL(file);
    }

    const customRingtone = {
      id,
      name: cleanName,
      subtitle: 'Tvoj vlastný audio súbor',
      category: 'Vlastný',
      icon: '🎧',
      color: '#ec4899',
      durationMs: customBuffer ? Math.round(customBuffer.duration * 1000) : 4000,
      customBuffer,
      customUrl,
    };

    state.ringtones.unshift(customRingtone);
    state.selectedId = id;
    audioEngine.playRingtone(customRingtone);
    updateHubUI();
    updatePianoSelectionUI();
    renderRingtoneGrid();
    showToast(`🎧 Pridaný: ${cleanName} — zatras mobilom!`);
  } catch (err) {
    console.error(err);
    showToast('Nepodarilo sa načítať audio súbor.');
  } finally {
    event.target.value = '';
  }
}

/* ---------------- Initialization ---------------- */

function checkSecureContext() {
  const isLocalhost =
    location.hostname === 'localhost' ||
    location.hostname === '127.0.0.1' ||
    location.hostname === '[::1]';
  if (!window.isSecureContext && !isLocalhost) {
    els.httpsWarning.classList.remove('hidden');
  }
}

function registerServiceWorker() {
  if ('serviceWorker' in navigator && window.isSecureContext) {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  }
}

function init() {
  checkSecureContext();
  registerServiceWorker();

  audioEngine.onStateChange = () => {
    updateHubUI();
    renderRingtoneGrid();
  };

  updateSensitivityUI();
  updateVolumeUI();
  updateHubUI();
  renderRingtoneGrid();
  buildPianoKeyboard();
  setActiveTab(state.activeTab);

  // Tab switchers
  els.tabRingtones.addEventListener('click', () => setActiveTab('ringtones'));
  els.tabPiano.addEventListener('click', () => setActiveTab('piano'));

  // Wire controls
  els.enableMotionBtn.addEventListener('click', requestMotionAccess);
  els.sensorBadge.addEventListener('click', () => {
    if (state.motionEnabled) {
      showToast('✅ Senzor trasenia je aktívny — stačí zatriasť mobilom!');
    } else {
      requestMotionAccess();
    }
  });

  els.playStopBtn.addEventListener('click', () => {
    audioEngine.unlock();
    if (audioEngine.isPlaying) {
      audioEngine.stop();
    } else {
      audioEngine.playRingtone(getSelectedRingtone());
    }
  });

  els.testShakeBtn.addEventListener('click', () => {
    state.displayForce = Math.max(getShakeThreshold() + 6, 22);
    triggerShakePlayback('test');
  });

  els.sensitivityRange.addEventListener('input', (e) => {
    state.sensitivity = Number(e.target.value);
    localStorage.setItem(STORAGE_KEYS.sensitivity, String(state.sensitivity));
    updateSensitivityUI();
  });

  els.volumeRange.addEventListener('input', (e) => {
    state.volume = Number(e.target.value);
    localStorage.setItem(STORAGE_KEYS.volume, String(state.volume));
    updateVolumeUI();
  });

  els.customAudioInput.addEventListener('change', handleCustomAudioUpload);

  // Keyboard shortcut on desktop: press S to simulate a shake
  window.addEventListener('keydown', (e) => {
    if (e.target && ['INPUT', 'TEXTAREA'].includes(e.target.tagName)) return;
    if (e.key.toLowerCase() === 's') {
      state.displayForce = Math.max(getShakeThreshold() + 6, 22);
      triggerShakePlayback('test');
    }
  });

  // On Android / non-iOS browsers that don't require explicit permission, attach automatically
  if (state.motionSupported && !state.needsPermissionPrompt) {
    // Wait for first user gesture to unlock audio, but listen to motion immediately
    window.addEventListener('devicemotion', handleDeviceMotion, { passive: true });
    state.motionListening = true;
    updateSensorBadge('idle', 'Ťukni a zatras');
  } else if (!state.motionSupported) {
    updateSensorBadge('error', 'Režim simulácie');
  } else {
    updateSensorBadge('idle', 'Povoliť senzor');
  }

  requestAnimationFrame(tickMeter);
}

init();
