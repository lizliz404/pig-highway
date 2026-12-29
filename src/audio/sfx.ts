/**
 * 100% Procedural WebAudio SFX Engine (`src/audio/sfx.ts`).
 * Zero external audio files — synthesizes comedic pig oinks/squeals,
 * tailgate latch metallic clang, wet puddle splash, truck rumble,
 * oncoming air-horn Doppler whoosh, and milestone chimes.
 */
export class PigAudio {
  private ctx: AudioContext | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private masterGain: GainNode | null = null;
  private rumbleOsc: OscillatorNode | null = null;
  private rumbleGain: GainNode | null = null;
  private muted = false;

  unlock(): void {
    if (!this.ctx) {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : 0.72;
      this.masterGain.connect(this.ctx.destination);

      // Shared white noise buffer for splashes, rain hiss, latch spark burst
      const sr = this.ctx.sampleRate;
      this.noiseBuffer = this.ctx.createBuffer(1, sr * 1.5, sr);
      const data = this.noiseBuffer.getChannelData(0);
      for (let i = 0; i < data.length; i++) {
        data[i] = Math.random() * 2 - 1;
      }

      // Subtle continuous wet-highway / diesel rumble bed
      this.rumbleOsc = this.ctx.createOscillator();
      this.rumbleOsc.type = 'sawtooth';
      this.rumbleOsc.frequency.value = 54;
      const filt = this.ctx.createBiquadFilter();
      filt.type = 'lowpass';
      filt.frequency.value = 115;
      this.rumbleGain = this.ctx.createGain();
      this.rumbleGain.gain.value = 0.04;
      this.rumbleOsc.connect(filt);
      filt.connect(this.rumbleGain);
      this.rumbleGain.connect(this.masterGain);
      this.rumbleOsc.start();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
  }

  isMuted(): boolean {
    return this.muted;
  }

  toggleMute(): boolean {
    this.muted = !this.muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(this.muted ? 0 : 0.72, this.ctx.currentTime, 0.03);
    }
    return this.muted;
  }

  setRumble(level: number, pitchHz = 56): void {
    if (!this.ctx || !this.rumbleGain || !this.rumbleOsc) return;
    const t = this.ctx.currentTime;
    this.rumbleGain.gain.setTargetAtTime(Math.max(0, Math.min(0.14, level)), t, 0.08);
    this.rumbleOsc.frequency.setTargetAtTime(pitchHz, t, 0.12);
  }

  /** Playful pig grunt / oink */
  playOink(pitchScale = 1.0): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const lfo = this.ctx.createOscillator();
    const lfoGain = this.ctx.createGain();
    const filt = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();

    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(165 * pitchScale, t);
    osc.frequency.exponentialRampToValueAtTime(245 * pitchScale, t + 0.06);
    osc.frequency.exponentialRampToValueAtTime(140 * pitchScale, t + 0.19);

    lfo.frequency.value = 34;
    lfoGain.gain.value = 26 * pitchScale;
    lfo.connect(lfoGain);
    lfoGain.connect(osc.frequency);

    filt.type = 'bandpass';
    filt.frequency.setValueAtTime(620 * pitchScale, t);
    filt.Q.value = 3.2;

    gain.gain.setValueAtTime(0.001, t);
    gain.gain.linearRampToValueAtTime(0.32, t + 0.025);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.21);

    osc.connect(filt);
    filt.connect(gain);
    gain.connect(this.masterGain);
    osc.start(t);
    lfo.start(t);
    osc.stop(t + 0.23);
    lfo.stop(t + 0.23);
  }

  /** Comedic high-pitched pig squeal during truck tumble or crash */
  playSqueal(duration = 0.52): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const filt = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();

    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(480, t);
    osc.frequency.exponentialRampToValueAtTime(920, t + duration * 0.28);
    osc.frequency.exponentialRampToValueAtTime(610, t + duration);

    filt.type = 'bandpass';
    filt.frequency.setValueAtTime(1650, t);
    filt.Q.value = 2.6;

    gain.gain.setValueAtTime(0.001, t);
    gain.gain.linearRampToValueAtTime(0.22, t + 0.03);
    gain.gain.exponentialRampToValueAtTime(0.001, t + duration);

    osc.connect(filt);
    filt.connect(gain);
    gain.connect(this.masterGain);
    osc.start(t);
    osc.stop(t + duration + 0.03);
  }

  /** Metallic tailgate latch snap + clang */
  playLatchClang(): void {
    if (!this.ctx || !this.masterGain || !this.noiseBuffer || this.muted) return;
    const t = this.ctx.currentTime;

    // Two detuned metallic partials
    for (const freq of [640, 1485, 2120]) {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'square';
      osc.frequency.setValueAtTime(freq, t);
      osc.frequency.exponentialRampToValueAtTime(freq * 0.72, t + 0.22);
      gain.gain.setValueAtTime(0.11, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.25);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(t);
      osc.stop(t + 0.27);
    }

    // Crisp metal snap transient
    const noise = this.ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;
    const hp = this.ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 1800;
    const ng = this.ctx.createGain();
    ng.gain.setValueAtTime(0.32, t);
    ng.gain.exponentialRampToValueAtTime(0.001, t + 0.14);
    noise.connect(hp);
    hp.connect(ng);
    ng.connect(this.masterGain);
    noise.start(t);
    noise.stop(t + 0.16);
  }

  /** Big wet asphalt puddle splash */
  playSplash(intensity = 1.0): void {
    if (!this.ctx || !this.masterGain || !this.noiseBuffer || this.muted) return;
    const t = this.ctx.currentTime;
    const noise = this.ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;

    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(1400, t);
    bp.frequency.exponentialRampToValueAtTime(420, t + 0.36);
    bp.Q.value = 1.2;

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.001, t);
    gain.gain.linearRampToValueAtTime(0.42 * intensity, t + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.42 * intensity);

    noise.connect(bp);
    bp.connect(gain);
    gain.connect(this.masterGain);
    noise.start(t);
    noise.stop(t + 0.48 * intensity);
  }

  /** Oncoming truck dual-tone air-horn + Doppler drop on close-call! */
  playCloseCallHorn(isSemi = false): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const t = this.ctx.currentTime;
    const base = isSemi ? 172 : 340;
    const freqs = isSemi ? [base, base * 1.25] : [base, base * 1.2];
    for (const f of freqs) {
      const osc = this.ctx.createOscillator();
      const filt = this.ctx.createBiquadFilter();
      const gain = this.ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(f * 1.12, t);
      osc.frequency.exponentialRampToValueAtTime(f * 0.78, t + 0.38);
      filt.type = 'lowpass';
      filt.frequency.value = isSemi ? 880 : 1400;
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(isSemi ? 0.14 : 0.08, t + 0.04);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.40);
      osc.connect(filt);
      filt.connect(gain);
      gain.connect(this.masterGain);
      osc.start(t);
      osc.stop(t + 0.42);
    }
  }

  playJump(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(190, t);
    osc.frequency.exponentialRampToValueAtTime(380, t + 0.12);
    gain.gain.setValueAtTime(0.18, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(t);
    osc.stop(t + 0.18);
  }

  playSlide(): void {
    if (!this.ctx || !this.masterGain || !this.noiseBuffer || this.muted) return;
    const t = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(1900, t);
    bp.frequency.exponentialRampToValueAtTime(750, t + 0.4);
    bp.Q.value = 1.6;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.22, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.42);
    src.connect(bp);
    bp.connect(g);
    g.connect(this.masterGain);
    src.start(t);
    src.stop(t + 0.45);
  }

  playWeightMilestone(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const t = this.ctx.currentTime;
    const notes = [523.25, 659.25, 783.99];
    notes.forEach((n, idx) => {
      const osc = this.ctx!.createOscillator();
      const gain = this.ctx!.createGain();
      osc.type = 'triangle';
      const st = t + idx * 0.055;
      osc.frequency.setValueAtTime(n, st);
      gain.gain.setValueAtTime(0.14, st);
      gain.gain.exponentialRampToValueAtTime(0.001, st + 0.24);
      osc.connect(gain);
      gain.connect(this.masterGain!);
      osc.start(st);
      osc.stop(st + 0.26);
    });
  }

  playCrash(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(135, t);
    osc.frequency.exponentialRampToValueAtTime(34, t + 0.34);
    gain.gain.setValueAtTime(0.45, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.38);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(t);
    osc.stop(t + 0.4);
    this.playSplash(0.9);
    this.playSqueal(0.68);
  }
}
