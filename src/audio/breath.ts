/**
 * Real-Time Web Audio Breath Detector + Procedural Foley Sound Engine
 * - Microphone mode: Analyzes broadband turbulent air noise (300Hz - 4200Hz) + RMS level
 *   to distinguish actual blowing into the microphone from steady background room hum.
 * - Procedural foley: Synthesizes soft rushing breath airflow, crisp candle-puff/sizzle
 *   extinguish sound, warm match-ignition crackle, and a celebratory chime on USMA reveal.
 */

export interface BreathReading {
  level: number; // 0..1 normalized breath intensity
  bands: number[]; // 16 real-time normalized spectrum bars for the Industrial acoustic gauge
}

export class BreathAudioEngine {
  private ctx: AudioContext | null = null;
  private micStream: MediaStream | null = null;
  private analyser: AnalyserNode | null = null;
  private freqData: Uint8Array<ArrayBuffer> | null = null;
  private timeData: Uint8Array<ArrayBuffer> | null = null;

  private micActive = false;
  private noiseFloor = 0.04;
  private smoothedMicLevel = 0;

  // Continuous filtered wind noise for manual hold-to-blow feedback
  private windGain: GainNode | null = null;
  private windFilter: BiquadFilterNode | null = null;

  public isMicActive(): boolean {
    return this.micActive;
  }

  private ensureContext(): AudioContext {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new AudioCtx();
      this.setupWindSynth(this.ctx);
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  private setupWindSynth(ctx: AudioContext): void {
    const bufferSize = ctx.sampleRate * 2;
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let last = 0;
    for (let i = 0; i < bufferSize; i++) {
      const white = Math.random() * 2 - 1;
      // Soft pink-ish breath noise
      last = (last + 0.04 * white) / 1.04;
      data[i] = last * 3.2;
    }

    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.loop = true;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 620;
    filter.Q.value = 0.9;

    const gain = ctx.createGain();
    gain.gain.value = 0;

    src.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    src.start();

    this.windFilter = filter;
    this.windGain = gain;
  }

  public async toggleMicrophone(): Promise<{ active: boolean; error?: string }> {
    if (this.micActive) {
      this.stopMicrophone();
      return { active: false };
    }

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      return { active: false, error: 'Micro non pris en charge par ce navigateur' };
    }

    try {
      const ctx = this.ensureContext();
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: false,
          noiseSuppression: false, // crucial! Noise suppression filters out breath blowing!
          autoGainControl: false,
        },
      });

      const source = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 512;
      analyser.smoothingTimeConstant = 0.65;
      source.connect(analyser);

      this.micStream = stream;
      this.analyser = analyser;
      this.freqData = new Uint8Array(new ArrayBuffer(analyser.frequencyBinCount));
      this.timeData = new Uint8Array(new ArrayBuffer(analyser.fftSize));
      this.micActive = true;
      this.noiseFloor = 0.035;
      this.smoothedMicLevel = 0;
      return { active: true };
    } catch {
      return { active: false, error: 'Accès au micro refusé' };
    }
  }

  public stopMicrophone(): void {
    if (this.micStream) {
      this.micStream.getTracks().forEach((t) => t.stop());
      this.micStream = null;
    }
    this.analyser = null;
    this.micActive = false;
    this.smoothedMicLevel = 0;
  }

  public sampleBreath(manualBlowStrength: number): BreathReading {
    const bands = new Array<number>(16).fill(0);
    let micLevel = 0;

    if (this.micActive && this.analyser && this.freqData && this.timeData) {
      this.analyser.getByteFrequencyData(this.freqData);
      this.analyser.getByteTimeDomainData(this.timeData);

      // Compute RMS amplitude from time-domain waveform
      let sumSq = 0;
      for (let i = 0; i < this.timeData.length; i++) {
        const v = (this.timeData[i] - 128) / 128;
        sumSq += v * v;
      }
      const rms = Math.sqrt(sumSq / this.timeData.length);

      // Blowing produces strong broadband air energy across low-mid & high-mid bins
      const binCount = this.freqData.length;
      let breathBandSum = 0;
      const startBin = 2;
      const endBin = Math.min(binCount, 84);
      for (let i = startBin; i < endBin; i++) {
        breathBandSum += this.freqData[i] / 255;
      }
      const breathBandAvg = breathBandSum / Math.max(1, endBin - startBin);

      const combined = rms * 1.45 + breathBandAvg * 0.95;

      // Adaptive slow noise floor tracking when quiet
      if (combined < this.noiseFloor + 0.045) {
        this.noiseFloor = this.noiseFloor * 0.985 + combined * 0.015;
      }

      // Tuned for both smartphone & laptop microphones so blowing feels responsive from 20-35cm
      const raw = Math.max(0, (combined - this.noiseFloor - 0.032) * 3.4);
      const clamped = Math.min(1, raw);
      this.smoothedMicLevel = this.smoothedMicLevel * 0.68 + clamped * 0.32;
      micLevel = this.smoothedMicLevel;

      // Populate 16 real frequency bands for the live Industrial breath bar meter
      const step = Math.max(1, Math.floor(64 / 16));
      for (let b = 0; b < 16; b++) {
        let acc = 0;
        for (let k = 0; k < step; k++) {
          acc += (this.freqData[2 + b * step + k] ?? 0) / 255;
        }
        bands[b] = Math.min(1, (acc / step) * 1.25);
      }
    }

    const level = Math.max(micLevel, manualBlowStrength);

    // If blowing manually (button or spacebar), drive real harmonic airflow bars & tactile wind foley
    if (manualBlowStrength > 0.01 && manualBlowStrength >= micLevel) {
      const now = performance.now() * 0.014;
      for (let b = 0; b < 16; b++) {
        const bell = Math.sin(((b + 0.5) / 16) * Math.PI);
        const ripple = 0.72 + 0.28 * Math.sin(now + b * 0.95) * Math.cos(now * 0.6 - b * 0.5);
        bands[b] = Math.min(1, manualBlowStrength * (0.45 + 0.55 * bell) * ripple);
      }
    }

    // Modulate procedural wind audio smoothly during manual hold-to-blow (muted while using mic to prevent feedback!)
    if (this.ctx && this.windGain && this.windFilter) {
      const t = this.ctx.currentTime;
      const targetVol = this.micActive ? 0 : manualBlowStrength * 0.14;
      this.windGain.gain.setTargetAtTime(targetVol, t, 0.05);
      this.windFilter.frequency.setTargetAtTime(420 + manualBlowStrength * 680, t, 0.06);
    }

    return { level, bands };
  }

  public unlockAudio(): void {
    this.ensureContext();
  }

  /**
   * Subtle realistic candle-extinguish puff & wick sizzle
   */
  public playCandlePuff(): void {
    try {
      const ctx = this.ensureContext();
      const now = ctx.currentTime;
      const dur = 0.22;
      const buf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * dur), ctx.sampleRate);
      const ch = buf.getChannelData(0);
      for (let i = 0; i < ch.length; i++) {
        const env = Math.pow(1 - i / ch.length, 2.2);
        ch[i] = (Math.random() * 2 - 1) * env;
      }
      const src = ctx.createBufferSource();
      src.buffer = buf;

      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(1400, now);
      bp.frequency.exponentialRampToValueAtTime(340, now + dur);
      bp.Q.value = 1.4;

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.18, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + dur);

      src.connect(bp);
      bp.connect(gain);
      gain.connect(ctx.destination);
      src.start(now);
    } catch {
      // Ignore if audio locked
    }
  }

  /**
   * Crisp mechanical wall light-switch click when turning off/on the room lights
   */
  public playLightSwitchClick(): void {
    try {
      const ctx = this.ensureContext();
      const now = ctx.currentTime;
      const dur = 0.045;
      const buf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * dur), ctx.sampleRate);
      const ch = buf.getChannelData(0);
      for (let i = 0; i < ch.length; i++) {
        const t = i / ch.length;
        // Double transient snap like a real tactile rocker switch
        const clickA = Math.exp(-t * 36);
        const clickB = t > 0.32 ? Math.exp(-(t - 0.32) * 45) * 0.65 : 0;
        ch[i] = (Math.random() * 2 - 1) * (clickA + clickB);
      }
      const src = ctx.createBufferSource();
      src.buffer = buf;

      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(2200, now);
      bp.Q.value = 1.6;

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.24, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + dur);

      src.connect(bp);
      bp.connect(gain);
      gain.connect(ctx.destination);
      src.start(now);
    } catch {
      // Ignore
    }
  }

  /**
   * Warm subtle match strike / relight spark
   */
  public playRelightSpark(): void {
    try {
      const ctx = this.ensureContext();
      const now = ctx.currentTime;
      const dur = 0.16;
      const buf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * dur), ctx.sampleRate);
      const ch = buf.getChannelData(0);
      for (let i = 0; i < ch.length; i++) {
        const t = i / ch.length;
        const env = Math.sin(t * Math.PI) * Math.pow(1 - t, 1.3);
        ch[i] = (Math.random() * 2 - 1) * env;
      }
      const src = ctx.createBufferSource();
      src.buffer = buf;

      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.setValueAtTime(1800, now);

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.11, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + dur);

      src.connect(hp);
      hp.connect(gain);
      gain.connect(ctx.destination);
      src.start(now);
    } catch {
      // Ignore
    }
  }

  /**
   * Crisp two-tone stadium horn/bell swell right before the USMA song modal opens
   */
  public playCelebrationCue(): void {
    try {
      const ctx = this.ensureContext();
      const now = ctx.currentTime;
      const freqs = [220, 329.63, 440, 554.37];
      freqs.forEach((f, idx) => {
        const osc = ctx.createOscillator();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(f, now + idx * 0.06);

        const gain = ctx.createGain();
        gain.gain.setValueAtTime(0.0001, now + idx * 0.06);
        gain.gain.linearRampToValueAtTime(0.055, now + idx * 0.06 + 0.04);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.06 + 0.9);

        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + idx * 0.06);
        osc.stop(now + idx * 0.06 + 0.95);
      });
    } catch {
      // Ignore
    }
  }
}
