export class SoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private engineOsc: OscillatorNode | null = null;
  private engineFilter: BiquadFilterNode | null = null;
  private engineGain: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;

  private muted = false;
  private lastStretchStep = 0;

  constructor(initialMuted = false) {
    this.muted = initialMuted;
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(muted ? 0 : 0.42, this.ctx.currentTime, 0.03);
    }
    if (muted && this.engineGain && this.ctx) {
      this.engineGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.04);
    }
  }

  public unlock(): void {
    if (typeof window === 'undefined') return;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ??
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      try {
        this.ctx = new AudioCtx();
        this.masterGain = this.ctx.createGain();
        this.masterGain.gain.value = this.muted ? 0 : 0.42;
        this.masterGain.connect(this.ctx.destination);
        this.createNoiseBuffer();
        this.setupEngineNodes();
      } catch {
        this.ctx = null;
        return;
      }
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {
        // Navegador ainda aguardando gesto valido
      });
    }
  }

  private createNoiseBuffer(): void {
    if (!this.ctx) return;
    const sampleRate = this.ctx.sampleRate;
    const length = Math.floor(sampleRate * 0.45);
    const buffer = this.ctx.createBuffer(1, length, sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i += 1) {
      data[i] = Math.random() * 2 - 1;
    }
    this.noiseBuffer = buffer;
  }

  private setupEngineNodes(): void {
    if (!this.ctx || !this.masterGain) return;
    const osc = this.ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.value = 95;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 340;
    filter.Q.value = 2.2;

    const gain = this.ctx.createGain();
    gain.gain.value = 0;

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    osc.start();

    this.engineOsc = osc;
    this.engineFilter = filter;
    this.engineGain = gain;
  }

  private isReady(): boolean {
    return (
      !this.muted &&
      this.ctx !== null &&
      this.masterGain !== null &&
      this.ctx.state === 'running'
    );
  }

  private playTone(
    freqStart: number,
    freqEnd: number,
    duration: number,
    volume: number,
    type: OscillatorType = 'sine',
    delay = 0,
  ): void {
    if (!this.isReady() || !this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freqStart, now);
    if (freqEnd !== freqStart) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), now + duration);
    }

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(volume, now + Math.min(0.015, duration * 0.2));
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  public playStretchTick(tension01: number): void {
    const step = Math.floor(Math.max(0, Math.min(1, tension01)) * 10);
    if (step === this.lastStretchStep) return;
    const increased = step > this.lastStretchStep;
    this.lastStretchStep = step;
    if (!increased || step === 0) return;
    const freq = 140 + step * 34;
    this.playTone(freq, freq * 1.18, 0.055, 0.16, 'triangle');
  }

  public resetStretch(): void {
    this.lastStretchStep = 0;
  }

  public playLaunch(isPerfect: boolean): void {
    this.lastStretchStep = 0;
    this.playTone(130, 420, 0.18, 0.28, 'sawtooth');
    this.playTone(210, 95, 0.14, 0.24, 'triangle', 0.02);
    if (isPerfect) {
      this.playTone(523.25, 523.25, 0.16, 0.22, 'sine', 0.05);
      this.playTone(659.25, 659.25, 0.18, 0.22, 'sine', 0.11);
      this.playTone(783.99, 783.99, 0.28, 0.26, 'triangle', 0.17);
    }
  }

  public updateEngine(
    speedMs: number,
    isBoosting: boolean,
    grounded: boolean,
    active: boolean,
  ): void {
    if (!this.ctx || !this.engineOsc || !this.engineFilter || !this.engineGain) return;
    const now = this.ctx.currentTime;
    if (!active || this.muted || this.ctx.state !== 'running') {
      this.engineGain.gain.setTargetAtTime(0, now, 0.05);
      return;
    }

    const speedRatio = Math.min(1, Math.max(0, speedMs / 46));
    const targetFreq = 92 + speedRatio * 235 + (isBoosting ? 85 : 0) + (grounded ? 0 : 28);
    const targetCutoff = 320 + speedRatio * 1050 + (isBoosting ? 550 : 0);
    const targetVol = 0.035 + speedRatio * 0.085 + (isBoosting ? 0.045 : 0);

    this.engineOsc.frequency.setTargetAtTime(targetFreq, now, 0.05);
    this.engineFilter.frequency.setTargetAtTime(targetCutoff, now, 0.06);
    this.engineGain.gain.setTargetAtTime(targetVol, now, 0.06);
  }

  public playCoin(combo = 0): void {
    const pentatonic = [587.33, 659.25, 783.99, 880, 1046.5, 1174.66];
    const base = pentatonic[Math.min(pentatonic.length - 1, Math.max(0, combo))];
    this.playTone(base, base * 1.02, 0.09, 0.22, 'sine');
    this.playTone(base * 1.5, base * 1.5, 0.14, 0.16, 'triangle', 0.045);
  }

  public playTurboPortal(): void {
    this.playTone(220, 980, 0.32, 0.24, 'sawtooth');
    this.playTone(440, 1320, 0.28, 0.16, 'sine', 0.04);
    if (!this.isReady() || !this.ctx || !this.masterGain || !this.noiseBuffer) return;

    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(520, now);
    filter.frequency.exponentialRampToValueAtTime(2400, now + 0.32);
    filter.Q.value = 1.6;

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.24, now + 0.05);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.38);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    src.start(now);
    src.stop(now + 0.4);
  }

  public playImpact(intensity01: number): void {
    const clamped = Math.min(1, Math.max(0.15, intensity01));
    this.playTone(170 + clamped * 60, 62, 0.09, 0.24 * clamped, 'triangle');
    this.playTone(320, 140, 0.05, 0.1 * clamped, 'square');
  }

  public playUpgradeBuy(): void {
    this.playTone(523.25, 523.25, 0.11, 0.22, 'triangle', 0);
    this.playTone(659.25, 659.25, 0.12, 0.22, 'triangle', 0.07);
    this.playTone(1046.5, 1046.5, 0.26, 0.28, 'sine', 0.14);
  }

  public playFinishFanfare(): void {
    const notes = [523.25, 659.25, 783.99, 1046.5, 1318.51];
    notes.forEach((freq, idx) => {
      this.playTone(freq, freq, idx === notes.length - 1 ? 0.42 : 0.15, 0.24, 'triangle', idx * 0.085);
    });
  }

  public playUiClick(): void {
    this.playTone(640, 420, 0.045, 0.12, 'triangle');
  }

  public dispose(): void {
    try {
      this.engineOsc?.stop();
    } catch {
      // Ja encerrado
    }
    this.engineOsc = null;
    this.engineFilter = null;
    this.engineGain = null;
    this.masterGain = null;
    this.noiseBuffer = null;
    if (this.ctx) {
      void this.ctx.close().catch(() => {
        // Ignora erro ao fechar contexto
      });
      this.ctx = null;
    }
  }
}
