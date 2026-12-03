/**
 * ShakeTone Audio Engine
 * Synthesizes crisp, recognizable ringtones with Web Audio API
 * and supports custom user-uploaded audio files.
 */

export const BUILTIN_RINGTONES = [
  {
    id: 'classic-bell',
    name: 'Klasický telefón',
    subtitle: 'Retro dvojitý zvonček',
    category: 'Klasika',
    icon: '☎️',
    color: '#38bdf8',
    durationMs: 2600,
    play: playClassicBell,
  },
  {
    id: 'marimba',
    name: 'Marimba Vibe',
    subtitle: 'Moderná mobilná melódia',
    category: 'Melódia',
    icon: '🎵',
    color: '#a78bfa',
    durationMs: 2400,
    play: playMarimba,
  },
  {
    id: 'retro-chip',
    name: 'Retro 8-bit',
    subtitle: 'Klasická mobilná chiptune',
    category: 'Retro',
    icon: '📱',
    color: '#34d399',
    durationMs: 2500,
    play: playRetroChip,
  },
  {
    id: 'airhorn',
    name: 'DJ Airhorn',
    subtitle: 'Párty trúbka (pew-pew-peeeew)',
    category: 'Zábava',
    icon: '📣',
    color: '#fb7185',
    durationMs: 2100,
    play: playAirhorn,
  },
  {
    id: 'radar',
    name: 'Radar Alarm',
    subtitle: 'Rytmický elektronický pulz',
    category: 'Alarm',
    icon: '📡',
    color: '#fbbf24',
    durationMs: 2200,
    play: playRadar,
  },
  {
    id: 'siren',
    name: 'Siréna',
    subtitle: 'Dramatický pohotovostný tón',
    category: 'Efekt',
    icon: '🚨',
    color: '#f87171',
    durationMs: 2400,
    play: playSiren,
  },
  {
    id: 'harp',
    name: 'Ranná harfa',
    subtitle: 'Jemné akordy a arpeggio',
    category: 'Pokojné',
    icon: '✨',
    color: '#60a5fa',
    durationMs: 2600,
    play: playMorningHarp,
  },
  {
    id: 'arcade',
    name: 'Arcade Level Up',
    subtitle: 'Herná víťazná fanfára',
    category: 'Hry',
    icon: '🕹️',
    color: '#c084fc',
    durationMs: 1800,
    play: playArcadeWin,
  },
  {
    id: 'laser',
    name: 'Vesmírny laser',
    subtitle: 'Sci-fi syntetický impulz',
    category: 'Sci-Fi',
    icon: '🛸',
    color: '#2dd4bf',
    durationMs: 1700,
    play: playLaser,
  },
  {
    id: 'doorbell',
    name: 'Zvonček Ding-Dong',
    subtitle: 'Kovový dvoj-tónový gong',
    category: 'Klasika',
    icon: '🔔',
    color: '#f59e0b',
    durationMs: 2000,
    play: playDoorbell,
  },
];

class AudioEngine {
  constructor() {
    this.ctx = null;
    this.masterGain = null;
    this.volume = 0.85;
    this.activeNodes = [];
    this.activeAudioEl = null;
    this.stopTimer = null;
    this.isPlaying = false;
    this.currentId = null;
    this.onStateChange = null;
  }

  ensureContext() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.volume;
      this.masterGain.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  /**
   * Unlocks Web Audio on iOS Safari by playing a 1-sample silent buffer
   * inside a direct user gesture.
   */
  unlock() {
    try {
      const ctx = this.ensureContext();
      const buffer = ctx.createBuffer(1, 1, 22050);
      const source = ctx.createBufferSource();
      source.buffer = buffer;
      source.connect(ctx.destination);
      source.start(0);
    } catch {
      // Ignore unlock errors on unsupported browsers
    }
  }

  setVolume(val) {
    this.volume = Math.max(0, Math.min(1, val));
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(this.volume, this.ctx.currentTime, 0.02);
    }
    if (this.activeAudioEl) {
      this.activeAudioEl.volume = this.volume;
    }
  }

  stop() {
    if (this.stopTimer) {
      clearTimeout(this.stopTimer);
      this.stopTimer = null;
    }

    for (const node of this.activeNodes) {
      try {
        if (typeof node.stop === 'function') node.stop();
      } catch {
        // Node may already be stopped
      }
      try {
        if (typeof node.disconnect === 'function') node.disconnect();
      } catch {
        // Ignore
      }
    }
    this.activeNodes = [];

    if (this.activeAudioEl) {
      try {
        this.activeAudioEl.pause();
        this.activeAudioEl.currentTime = 0;
      } catch {
        // Ignore
      }
      this.activeAudioEl = null;
    }

    const wasPlaying = this.isPlaying;
    this.isPlaying = false;
    this.currentId = null;
    if (wasPlaying && this.onStateChange) {
      this.onStateChange({ isPlaying: false, currentId: null });
    }
  }

  playRingtone(ringtone) {
    if (!ringtone) return;
    this.stop();

    const ctx = this.ensureContext();
    this.isPlaying = true;
    this.currentId = ringtone.id;
    if (this.onStateChange) {
      this.onStateChange({ isPlaying: true, currentId: ringtone.id });
    }

    if (ringtone.customBuffer) {
      const src = ctx.createBufferSource();
      src.buffer = ringtone.customBuffer;
      src.connect(this.masterGain);
      this.activeNodes.push(src);
      src.onended = () => {
        if (this.currentId === ringtone.id) {
          this.stop();
        }
      };
      src.start(0);
      return;
    }

    if (ringtone.customUrl) {
      const audio = new Audio(ringtone.customUrl);
      audio.volume = this.volume;
      this.activeAudioEl = audio;
      audio.onended = () => {
        if (this.currentId === ringtone.id) {
          this.stop();
        }
      };
      audio.play().catch(() => {
        this.stop();
      });
      return;
    }

    const trackNode = (node) => {
      this.activeNodes.push(node);
      return node;
    };

    ringtone.play(ctx, this.masterGain, trackNode);

    this.stopTimer = setTimeout(() => {
      if (this.currentId === ringtone.id) {
        this.stop();
      }
    }, ringtone.durationMs + 120);
  }

  async decodeCustomFile(file) {
    const ctx = this.ensureContext();
    const arrayBuffer = await file.arrayBuffer();
    return ctx.decodeAudioData(arrayBuffer.slice(0));
  }
}

export const audioEngine = new AudioEngine();

/* ---------------- Synthesized Ringtone Generators ---------------- */

function playNote(ctx, dest, track, { freq, start, duration, type = 'sine', gain = 0.35, attack = 0.01, release = 0.08 }) {
  const osc = track(ctx.createOscillator());
  const amp = track(ctx.createGain());
  osc.type = type;
  osc.frequency.setValueAtTime(freq, start);

  amp.gain.setValueAtTime(0.0001, start);
  amp.gain.linearRampToValueAtTime(gain, start + attack);
  amp.gain.exponentialRampToValueAtTime(0.0001, start + Math.max(duration, attack + 0.02) + release);

  osc.connect(amp);
  amp.connect(dest);

  osc.start(start);
  osc.stop(start + duration + release + 0.03);
}

// 1. Classic dual-tone telephone bell
function playClassicBell(ctx, dest, track) {
  const now = ctx.currentTime + 0.02;
  const bursts = [
    { start: now, dur: 0.42 },
    { start: now + 0.54, dur: 0.42 },
    { start: now + 1.4, dur: 0.42 },
    { start: now + 1.94, dur: 0.42 },
  ];

  for (const b of bursts) {
    const osc1 = track(ctx.createOscillator());
    const osc2 = track(ctx.createOscillator());
    const lfo = track(ctx.createOscillator());
    const lfoGain = track(ctx.createGain());
    const env = track(ctx.createGain());

    osc1.type = 'triangle';
    osc2.type = 'sine';
    osc1.frequency.setValueAtTime(440, b.start);
    osc2.frequency.setValueAtTime(480, b.start);

    // Classic 20Hz bell hammer modulation
    lfo.type = 'sine';
    lfo.frequency.setValueAtTime(20, b.start);
    lfoGain.gain.setValueAtTime(0.22, b.start);

    env.gain.setValueAtTime(0.0001, b.start);
    env.gain.linearRampToValueAtTime(0.32, b.start + 0.02);
    env.gain.setValueAtTime(0.32, b.start + b.dur - 0.03);
    env.gain.exponentialRampToValueAtTime(0.0001, b.start + b.dur);

    lfo.connect(lfoGain);
    lfoGain.connect(env.gain);

    osc1.connect(env);
    osc2.connect(env);
    env.connect(dest);

    osc1.start(b.start);
    osc2.start(b.start);
    lfo.start(b.start);
    osc1.stop(b.start + b.dur + 0.02);
    osc2.stop(b.start + b.dur + 0.02);
    lfo.stop(b.start + b.dur + 0.02);
  }
}

// 2. Warm modern Marimba melody
function playMarimba(ctx, dest, track) {
  const now = ctx.currentTime + 0.02;
  const notes = [
    [523.25, 0.0],   // C5
    [659.25, 0.16],  // E5
    [783.99, 0.32],  // G5
    [1046.5, 0.48],  // C6
    [783.99, 0.72],  // G5
    [880.0, 0.88],   // A5
    [659.25, 1.04],  // E5
    [523.25, 1.32],  // C5
    [659.25, 1.48],  // E5
    [783.99, 1.64],  // G5
    [987.77, 1.80],  // B5
    [1046.5, 1.98],  // C6
  ];

  for (const [freq, offset] of notes) {
    const t = now + offset;
    // Fundamental
    playNote(ctx, dest, track, { freq, start: t, duration: 0.12, type: 'sine', gain: 0.36, attack: 0.004, release: 0.22 });
    // Woody overtone (4x harmonic, very short decay)
    playNote(ctx, dest, track, { freq: freq * 4, start: t, duration: 0.02, type: 'sine', gain: 0.08, attack: 0.002, release: 0.04 });
  }
}

// 3. Retro 8-bit classic phone melody
function playRetroChip(ctx, dest, track) {
  const now = ctx.currentTime + 0.02;
  const seq = [
    [1318.5, 0.00, 0.13], // E6
    [1174.7, 0.14, 0.13], // D6
    [739.99, 0.28, 0.25], // F#5
    [830.61, 0.55, 0.25], // G#5
    [1108.7, 0.82, 0.13], // C#6
    [987.77, 0.96, 0.13], // B5
    [587.33, 1.10, 0.25], // D5
    [659.25, 1.37, 0.25], // E5
    [987.77, 1.64, 0.13], // B5
    [880.00, 1.78, 0.13], // A5
    [554.37, 1.92, 0.22], // C#5
    [659.25, 2.16, 0.28], // E5
  ];

  for (const [freq, off, dur] of seq) {
    playNote(ctx, dest, track, {
      freq,
      start: now + off,
      duration: dur,
      type: 'square',
      gain: 0.16,
      attack: 0.005,
      release: 0.03,
    });
  }
}

// 4. Party DJ Airhorn
function playAirhorn(ctx, dest, track) {
  const now = ctx.currentTime + 0.02;
  const hits = [
    { start: now, dur: 0.18 },
    { start: now + 0.24, dur: 0.18 },
    { start: now + 0.48, dur: 1.35 },
  ];

  for (const hit of hits) {
    const filter = track(ctx.createBiquadFilter());
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(1150, hit.start);
    filter.Q.setValueAtTime(1.4, hit.start);

    const env = track(ctx.createGain());
    env.gain.setValueAtTime(0.001, hit.start);
    env.gain.linearRampToValueAtTime(0.32, hit.start + 0.015);
    env.gain.setValueAtTime(0.28, hit.start + hit.dur - 0.08);
    env.gain.exponentialRampToValueAtTime(0.0001, hit.start + hit.dur);

    filter.connect(env);
    env.connect(dest);

    const freqs = [392, 493.88, 587.33, 783.99];
    for (const f of freqs) {
      const osc = track(ctx.createOscillator());
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(f * 0.96, hit.start);
      osc.frequency.exponentialRampToValueAtTime(f, hit.start + 0.04);
      osc.connect(filter);
      osc.start(hit.start);
      osc.stop(hit.start + hit.dur + 0.03);
    }
  }
}

// 5. Crisp Radar Alarm
function playRadar(ctx, dest, track) {
  const now = ctx.currentTime + 0.02;
  const pattern = [0, 0.18, 0.36, 0.72, 0.9, 1.08, 1.44, 1.62, 1.8];
  for (const off of pattern) {
    const t = now + off;
    playNote(ctx, dest, track, { freq: 1760, start: t, duration: 0.09, type: 'sine', gain: 0.28, attack: 0.005, release: 0.04 });
    playNote(ctx, dest, track, { freq: 2637, start: t, duration: 0.07, type: 'triangle', gain: 0.12, attack: 0.005, release: 0.03 });
  }
}

// 6. Emergency Siren
function playSiren(ctx, dest, track) {
  const now = ctx.currentTime + 0.02;
  const osc = track(ctx.createOscillator());
  const osc2 = track(ctx.createOscillator());
  const env = track(ctx.createGain());

  osc.type = 'sawtooth';
  osc2.type = 'triangle';

  const filter = track(ctx.createBiquadFilter());
  filter.type = 'lowpass';
  filter.frequency.setValueAtTime(1800, now);

  const sweep = (o) => {
    o.frequency.setValueAtTime(520, now);
    o.frequency.linearRampToValueAtTime(1080, now + 0.55);
    o.frequency.linearRampToValueAtTime(520, now + 1.1);
    o.frequency.linearRampToValueAtTime(1080, now + 1.65);
    o.frequency.linearRampToValueAtTime(520, now + 2.2);
  };
  sweep(osc);
  sweep(osc2);
  osc2.detune.setValueAtTime(12, now);

  env.gain.setValueAtTime(0.001, now);
  env.gain.linearRampToValueAtTime(0.22, now + 0.05);
  env.gain.setValueAtTime(0.22, now + 2.1);
  env.gain.exponentialRampToValueAtTime(0.0001, now + 2.3);

  osc.connect(filter);
  osc2.connect(filter);
  filter.connect(env);
  env.connect(dest);

  osc.start(now);
  osc2.start(now);
  osc.stop(now + 2.32);
  osc2.stop(now + 2.32);
}

// 7. Gentle Morning Harp
function playMorningHarp(ctx, dest, track) {
  const now = ctx.currentTime + 0.02;
  // Cmaj9 -> Fmaj7 ascending arpeggio
  const notes = [
    [261.63, 0.00], [329.63, 0.12], [392.00, 0.24], [493.88, 0.36],
    [587.33, 0.48], [783.99, 0.60], [1046.5, 0.72],
    [349.23, 1.15], [440.00, 1.27], [523.25, 1.39], [659.25, 1.51],
    [783.99, 1.63], [1046.5, 1.75],
  ];
  for (const [freq, off] of notes) {
    playNote(ctx, dest, track, {
      freq,
      start: now + off,
      duration: 0.16,
      type: 'triangle',
      gain: 0.24,
      attack: 0.008,
      release: 0.55,
    });
  }
}

// 8. Arcade Level Up Fanfare
function playArcadeWin(ctx, dest, track) {
  const now = ctx.currentTime + 0.02;
  const seq = [
    [523.25, 0.00, 0.10], // C5
    [659.25, 0.11, 0.10], // E5
    [783.99, 0.22, 0.10], // G5
    [1046.5, 0.33, 0.18], // C6
    [783.99, 0.54, 0.10], // G5
    [1046.5, 0.66, 0.55], // C6 hold
  ];
  for (const [freq, off, dur] of seq) {
    playNote(ctx, dest, track, { freq, start: now + off, duration: dur, type: 'square', gain: 0.15, attack: 0.004, release: 0.05 });
    playNote(ctx, dest, track, { freq: freq / 2, start: now + off, duration: dur, type: 'triangle', gain: 0.18, attack: 0.004, release: 0.05 });
  }
}

// 9. Sci-Fi Laser Pulse
function playLaser(ctx, dest, track) {
  const now = ctx.currentTime + 0.02;
  const bursts = [0, 0.42, 0.84];
  for (const off of bursts) {
    const t = now + off;
    const osc = track(ctx.createOscillator());
    const env = track(ctx.createGain());
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(1900, t);
    osc.frequency.exponentialRampToValueAtTime(170, t + 0.34);

    env.gain.setValueAtTime(0.001, t);
    env.gain.linearRampToValueAtTime(0.28, t + 0.01);
    env.gain.exponentialRampToValueAtTime(0.0001, t + 0.36);

    osc.connect(env);
    env.connect(dest);
    osc.start(t);
    osc.stop(t + 0.38);
  }
}

// 10. Realistic Ding-Dong Doorbell
function playDoorbell(ctx, dest, track) {
  const now = ctx.currentTime + 0.02;
  const tones = [
    { freq: 659.25, start: now, decay: 0.9 },       // E5
    { freq: 523.25, start: now + 0.55, decay: 1.2 }, // C5
  ];
  for (const tone of tones) {
    playNote(ctx, dest, track, { freq: tone.freq, start: tone.start, duration: 0.08, type: 'sine', gain: 0.36, attack: 0.004, release: tone.decay });
    playNote(ctx, dest, track, { freq: tone.freq * 2, start: tone.start, duration: 0.04, type: 'sine', gain: 0.14, attack: 0.003, release: tone.decay * 0.55 });
    playNote(ctx, dest, track, { freq: tone.freq * 3, start: tone.start, duration: 0.02, type: 'triangle', gain: 0.06, attack: 0.002, release: tone.decay * 0.3 });
  }
}
