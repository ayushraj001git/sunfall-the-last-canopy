// Procedural Web Audio API Horror Music & Sound Effects (Zero external audio files)

export class SoundEngine {
  constructor() {
    this.ctx = null;
    this.masterGain = null;
    this.musicGain = null;
    this.sfxGain = null;

    this.musicEnabled = true;
    this.sfxEnabled = true;

    this.musicRunning = false;
    this.musicNodes = [];
    this.chimeTimer = null;
    this.droneFilter = null;
    this.noiseBuffer = null;
  }

  ensureContext() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return false;
      this.ctx = new AudioCtx();

      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = 0.85;
      this.masterGain.connect(this.ctx.destination);

      this.musicGain = this.ctx.createGain();
      this.musicGain.gain.value = this.musicEnabled ? 0.36 : 0;
      this.musicGain.connect(this.masterGain);

      this.sfxGain = this.ctx.createGain();
      this.sfxGain.gain.value = this.sfxEnabled ? 0.72 : 0;
      this.sfxGain.connect(this.masterGain);

      // Pre-generate 1.5s white noise buffer for roars, gunshots, and dashes
      const sampleRate = this.ctx.sampleRate;
      const length = Math.floor(sampleRate * 1.5);
      this.noiseBuffer = this.ctx.createBuffer(1, length, sampleRate);
      const data = this.noiseBuffer.getChannelData(0);
      for (let i = 0; i < length; i++) {
        data[i] = Math.random() * 2 - 1;
      }
    }

    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return true;
  }

  setMusicEnabled(enabled) {
    this.musicEnabled = !!enabled;
    if (this.musicGain && this.ctx) {
      this.musicGain.gain.setTargetAtTime(this.musicEnabled ? 0.36 : 0, this.ctx.currentTime, 0.08);
    }
    if (this.musicEnabled && !this.musicRunning && this.ctx) {
      this.startMusic();
    }
  }

  setSfxEnabled(enabled) {
    this.sfxEnabled = !!enabled;
    if (this.sfxGain && this.ctx) {
      this.sfxGain.gain.setTargetAtTime(this.sfxEnabled ? 0.72 : 0, this.ctx.currentTime, 0.05);
    }
  }

  startMusic() {
    if (!this.ensureContext() || this.musicRunning) return;
    this.musicRunning = true;

    const now = this.ctx.currentTime;

    // 1. Eerie Dread Drone (Detuned low oscillators + slow LFO lowpass)
    this.droneFilter = this.ctx.createBiquadFilter();
    this.droneFilter.type = 'lowpass';
    this.droneFilter.frequency.setValueAtTime(160, now);
    this.droneFilter.Q.value = 3.5;
    this.droneFilter.connect(this.musicGain);

    const droneFreqs = [36.71, 37.35, 55.0]; // D1 detuned + A1 fifth
    for (const f of droneFreqs) {
      const osc = this.ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(f, now);
      const g = this.ctx.createGain();
      g.gain.value = 0.14;
      osc.connect(g);
      g.connect(this.droneFilter);
      osc.start(now);
      this.musicNodes.push(osc, g);
    }

    // LFO modulating drone filter cutoff
    const lfo = this.ctx.createOscillator();
    lfo.type = 'sine';
    lfo.frequency.value = 0.09;
    const lfoGain = this.ctx.createGain();
    lfoGain.gain.value = 75;
    lfo.connect(lfoGain);
    lfoGain.connect(this.droneFilter.frequency);
    lfo.start(now);
    this.musicNodes.push(lfo, lfoGain);

    // 2. Tritone Horror Pad (D3, G#3, Eb4)
    const padFilter = this.ctx.createBiquadFilter();
    padFilter.type = 'bandpass';
    padFilter.frequency.value = 420;
    padFilter.Q.value = 0.9;
    padFilter.connect(this.musicGain);

    const padFreqs = [146.83, 207.65, 311.13];
    for (const f of padFreqs) {
      const osc = this.ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.value = f;
      const g = this.ctx.createGain();
      g.gain.value = 0.055;
      osc.connect(g);
      g.connect(padFilter);
      osc.start(now);
      this.musicNodes.push(osc, g);
    }

    // 3. Sparse Metallic Horror Chimes
    this.chimeTimer = setInterval(() => {
      if (!this.musicEnabled || !this.ctx || this.ctx.state !== 'running') return;
      this._triggerHorrorChime();
    }, 4200);
  }

  _triggerHorrorChime() {
    const t = this.ctx.currentTime;
    const notes = [587.33, 622.25, 830.61, 932.33, 1108.73]; // D5, Eb5, G#5, Bb5, C#6
    const base = notes[Math.floor(Math.random() * notes.length)];

    const carrier = this.ctx.createOscillator();
    const mod = this.ctx.createOscillator();
    const modGain = this.ctx.createGain();
    const env = this.ctx.createGain();

    carrier.type = 'sine';
    carrier.frequency.setValueAtTime(base, t);
    mod.type = 'sine';
    mod.frequency.setValueAtTime(base * 1.414, t); // metallic inharmonic ratio
    modGain.gain.setValueAtTime(140, t);
    modGain.gain.exponentialRampToValueAtTime(1, t + 2.4);

    env.gain.setValueAtTime(0.0001, t);
    env.gain.linearRampToValueAtTime(0.09, t + 0.03);
    env.gain.exponentialRampToValueAtTime(0.0001, t + 3.1);

    mod.connect(modGain);
    modGain.connect(carrier.frequency);
    carrier.connect(env);
    env.connect(this.musicGain);

    carrier.start(t);
    mod.start(t);
    carrier.stop(t + 3.2);
    mod.stop(t + 3.2);
  }

  setTension(corruption) {
    if (!this.droneFilter || !this.ctx) return;
    const cutoff = 140 + corruption * 240;
    this.droneFilter.frequency.setTargetAtTime(cutoff, this.ctx.currentTime, 0.3);
  }

  // ==================== SFX & VOICES ====================

  _canPlaySfx() {
    return this.sfxEnabled && this.ensureContext();
  }

  playGunshot(gunId = 'pistol') {
    if (!this._canPlaySfx()) return;
    const t = this.ctx.currentTime;

    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    if (gunId === 'scatter') {
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(190, t);
      osc.frequency.exponentialRampToValueAtTime(42, t + 0.22);
      gain.gain.setValueAtTime(0.35, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.24);
      this._playNoiseBurst(0.18, 900, 0.25);
    } else if (gunId === 'railgun') {
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(980, t);
      osc.frequency.exponentialRampToValueAtTime(110, t + 0.28);
      gain.gain.setValueAtTime(0.32, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.3);
      this._playNoiseBurst(0.12, 2400, 0.2);
    } else if (gunId === 'repeater') {
      osc.type = 'square';
      osc.frequency.setValueAtTime(520, t);
      osc.frequency.exponentialRampToValueAtTime(130, t + 0.09);
      gain.gain.setValueAtTime(0.16, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.1);
    } else {
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(420, t);
      osc.frequency.exponentialRampToValueAtTime(95, t + 0.14);
      gain.gain.setValueAtTime(0.22, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.15);
    }

    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(t);
    osc.stop(t + 0.32);
  }

  _playNoiseBurst(duration, cutoff, volume) {
    if (!this.noiseBuffer) return;
    const t = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(cutoff, t);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(volume, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + duration);
    src.connect(filter);
    filter.connect(g);
    g.connect(this.sfxGain);
    src.start(t);
    src.stop(t + duration);
  }

  playDash() {
    if (!this._canPlaySfx()) return;
    const t = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(320, t);
    filter.frequency.exponentialRampToValueAtTime(1800, t + 0.16);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.24, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
    src.connect(filter);
    filter.connect(g);
    g.connect(this.sfxGain);
    src.start(t);
    src.stop(t + 0.24);
  }

  playSolarBeam() {
    if (!this._canPlaySfx()) return;
    const t = this.ctx.currentTime;
    const freqs = [220, 330, 660];
    for (const f of freqs) {
      const osc = this.ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(f, t);
      osc.frequency.linearRampToValueAtTime(f * 1.15, t + 0.45);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(0.11, t + 0.05);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.55);
      osc.connect(g);
      g.connect(this.sfxGain);
      osc.start(t);
      osc.stop(t + 0.58);
    }
  }

  playSolarNova() {
    if (!this._canPlaySfx()) return;
    const t = this.ctx.currentTime;

    // Sub-bass explosion
    const sub = this.ctx.createOscillator();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(140, t);
    sub.frequency.exponentialRampToValueAtTime(32, t + 0.55);
    const subG = this.ctx.createGain();
    subG.gain.setValueAtTime(0.45, t);
    subG.gain.exponentialRampToValueAtTime(0.001, t + 0.6);
    sub.connect(subG);
    subG.connect(this.sfxGain);
    sub.start(t);
    sub.stop(t + 0.62);

    // Shimmering solar chord
    for (const f of [523.25, 659.25, 783.99, 1046.5]) {
      const o = this.ctx.createOscillator();
      o.type = 'triangle';
      o.frequency.setValueAtTime(f, t);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.1, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.75);
      o.connect(g);
      g.connect(this.sfxGain);
      o.start(t);
      o.stop(t + 0.78);
    }
  }

  playMonsterRoar() {
    if (!this._canPlaySfx()) return;
    const t = this.ctx.currentTime;

    const carrier = this.ctx.createOscillator();
    const mod = this.ctx.createOscillator();
    const modG = this.ctx.createGain();
    const filter = this.ctx.createBiquadFilter();
    const env = this.ctx.createGain();

    carrier.type = 'sawtooth';
    carrier.frequency.setValueAtTime(92, t);
    carrier.frequency.exponentialRampToValueAtTime(48, t + 0.95);

    mod.type = 'sine';
    mod.frequency.setValueAtTime(24, t);
    modG.gain.setValueAtTime(38, t);

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(640, t);
    filter.frequency.exponentialRampToValueAtTime(180, t + 0.95);

    env.gain.setValueAtTime(0.001, t);
    env.gain.linearRampToValueAtTime(0.38, t + 0.12);
    env.gain.exponentialRampToValueAtTime(0.001, t + 1.05);

    mod.connect(modG);
    modG.connect(carrier.frequency);
    carrier.connect(filter);
    filter.connect(env);
    env.connect(this.sfxGain);

    carrier.start(t);
    mod.start(t);
    carrier.stop(t + 1.08);
    mod.stop(t + 1.08);

    this._playNoiseBurst(0.75, 420, 0.22);
  }

  playHeroVoice(kind = 'battle') {
    if (!this._canPlaySfx()) return;
    const t = this.ctx.currentTime;

    // Stylized formant-filtered vocal call
    const osc = this.ctx.createOscillator();
    const formant = this.ctx.createBiquadFilter();
    const g = this.ctx.createGain();

    osc.type = 'sawtooth';
    formant.type = 'bandpass';
    formant.Q.value = 4.5;

    if (kind === 'lyra') {
      osc.frequency.setValueAtTime(340, t);
      osc.frequency.linearRampToValueAtTime(440, t + 0.22);
      formant.frequency.setValueAtTime(950, t);
    } else {
      osc.frequency.setValueAtTime(155, t);
      osc.frequency.linearRampToValueAtTime(215, t + 0.14);
      osc.frequency.linearRampToValueAtTime(175, t + 0.34);
      formant.frequency.setValueAtTime(720, t);
      formant.frequency.linearRampToValueAtTime(1120, t + 0.2);
    }

    g.gain.setValueAtTime(0.001, t);
    g.gain.linearRampToValueAtTime(0.18, t + 0.04);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.38);

    osc.connect(formant);
    formant.connect(g);
    g.connect(this.sfxGain);
    osc.start(t);
    osc.stop(t + 0.4);
  }

  playHeartbeat() {
    if (!this._canPlaySfx()) return;
    const t = this.ctx.currentTime;
    const beat = (offset, peak) => {
      const o = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      o.type = 'sine';
      o.frequency.setValueAtTime(62, t + offset);
      o.frequency.exponentialRampToValueAtTime(34, t + offset + 0.14);
      g.gain.setValueAtTime(peak, t + offset);
      g.gain.exponentialRampToValueAtTime(0.001, t + offset + 0.16);
      o.connect(g);
      g.connect(this.sfxGain);
      o.start(t + offset);
      o.stop(t + offset + 0.18);
    };
    beat(0, 0.38);
    beat(0.19, 0.24);
  }

  playPuzzleRotate() {
    if (!this._canPlaySfx()) return;
    this._playNoiseBurst(0.09, 650, 0.18);
  }

  playPuzzleSolved() {
    if (!this._canPlaySfx()) return;
    const t = this.ctx.currentTime;
    const notes = [392.0, 493.88, 587.33, 783.99];
    notes.forEach((f, i) => {
      const o = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      o.type = 'triangle';
      o.frequency.setValueAtTime(f, t + i * 0.09);
      g.gain.setValueAtTime(0.18, t + i * 0.09);
      g.gain.exponentialRampToValueAtTime(0.001, t + i * 0.09 + 0.5);
      o.connect(g);
      g.connect(this.sfxGain);
      o.start(t + i * 0.09);
      o.stop(t + i * 0.09 + 0.55);
    });
  }

  playCoin() {
    if (!this._canPlaySfx()) return;
    const t = this.ctx.currentTime;
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = 'sine';
    o.frequency.setValueAtTime(987.77, t);
    o.frequency.setValueAtTime(1318.51, t + 0.06);
    g.gain.setValueAtTime(0.16, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.25);
    o.connect(g);
    g.connect(this.sfxGain);
    o.start(t);
    o.stop(t + 0.27);
  }

  playHit() {
    if (!this._canPlaySfx()) return;
    this._playNoiseBurst(0.06, 1200, 0.14);
  }
}
