import type { Beep, BeepKind } from '../hardware/Diagnostics';

/**
 * Audio 100 % procedural. Nada de samples externos: ruido filtrado, osciladores
 * y envolventes. Se inicializa en el primer gesto del usuario (PointerLock).
 */
export class SoundSynth {
  private context: AudioContext | null = null;
  private master: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private fanGain: GainNode | null = null;
  private fanOsc: OscillatorNode | null = null;
  private fanNoise: AudioBufferSourceNode | null = null;
  private fanFilter: BiquadFilterNode | null = null;
  private ambienceGain: GainNode | null = null;
  private muted = false;
  private fanRunning = false;
  private lastRatchet = 0;
  private initialized = false;

  get isInitialized(): boolean {
    return this.initialized;
  }

  get isMuted(): boolean {
    return this.muted;
  }

  init(): void {
    if (this.initialized) {
      void this.context?.resume();
      return;
    }
    const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return;
    try {
      this.context = new Ctor();
      this.master = this.context.createGain();
      this.master.gain.value = 0.55;
      this.master.connect(this.context.destination);
      this.noiseBuffer = this.createNoise(2.4);
      this.startAmbience();
      this.initialized = true;
    } catch (error) {
      console.warn('[benchcraft] audio no disponible', error);
    }
  }

  private createNoise(seconds: number): AudioBuffer {
    if (!this.context) throw new Error('AudioContext no inicializado');
    const length = Math.floor(this.context.sampleRate * seconds);
    const buffer = this.context.createBuffer(1, length, this.context.sampleRate);
    const data = buffer.getChannelData(0);
    let last = 0;
    for (let i = 0; i < length; i += 1) {
      const white = Math.random() * 2 - 1;
      last = last * 0.72 + white * 0.28;
      data[i] = last;
    }
    return buffer;
  }

  private noiseSource(): AudioBufferSourceNode | null {
    if (!this.context || !this.noiseBuffer) return null;
    const source = this.context.createBufferSource();
    source.buffer = this.noiseBuffer;
    source.loop = true;
    source.loopStart = Math.random() * 0.4;
    return source;
  }

  private startAmbience(): void {
    if (!this.context || !this.master) return;
    const noise = this.noiseSource();
    if (!noise) return;
    const filter = this.context.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 420;
    filter.Q.value = 0.4;
    const gain = this.context.createGain();
    gain.gain.value = 0.018;
    noise.connect(filter).connect(gain).connect(this.master);
    noise.start();
    this.ambienceGain = gain;
    // Zumbido del transformador de la lámpara.
    const hum = this.context.createOscillator();
    hum.type = 'sine';
    hum.frequency.value = 50;
    const humGain = this.context.createGain();
    humGain.gain.value = 0.006;
    hum.connect(humGain).connect(this.master);
    hum.start();
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.master) this.master.gain.setTargetAtTime(muted ? 0 : 0.55, this.context?.currentTime ?? 0, 0.02);
  }

  toggleMuted(): boolean {
    this.setMuted(!this.muted);
    return this.muted;
  }

  private envelope(
    node: AudioNode,
    peak: number,
    attack: number,
    decay: number,
    when = 0,
  ): GainNode | null {
    if (!this.context || !this.master) return null;
    const gain = this.context.createGain();
    const t0 = this.context.currentTime + when;
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), t0 + attack);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + attack + decay);
    node.connect(gain).connect(this.master);
    return gain;
  }

  click(): void {
    if (!this.context || !this.master) return;
    const osc = this.context.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(980, this.context.currentTime);
    osc.frequency.exponentialRampToValueAtTime(380, this.context.currentTime + 0.025);
    this.envelope(osc, 0.12, 0.002, 0.035);
    osc.start();
    osc.stop(this.context.currentTime + 0.06);
  }

  ratchet(progress: number): void {
    if (!this.context || !this.master) return;
    const now = performance.now();
    if (now - this.lastRatchet < 85) return;
    this.lastRatchet = now;
    const noise = this.noiseSource();
    if (!noise) return;
    const filter = this.context.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 1500 + Math.sin(progress * 20) * 500;
    filter.Q.value = 5;
    noise.connect(filter);
    const gain = this.envelope(filter, 0.05, 0.002, 0.025);
    if (!gain) return;
    noise.start();
    noise.stop(this.context.currentTime + 0.04);
  }

  torque(): void {
    if (!this.context) return;
    const osc = this.context.createOscillator();
    osc.type = 'square';
    osc.frequency.value = 118;
    this.envelope(osc, 0.07, 0.001, 0.05);
    osc.start();
    osc.stop(this.context.currentTime + 0.06);
    this.latch();
  }

  latch(): void {
    if (!this.context) return;
    const osc = this.context.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(240, this.context.currentTime);
    osc.frequency.exponentialRampToValueAtTime(90, this.context.currentTime + 0.035);
    this.envelope(osc, 0.1, 0.001, 0.05);
    osc.start();
    osc.stop(this.context.currentTime + 0.07);
  }

  plug(): void {
    if (!this.context) return;
    const noise = this.noiseSource();
    if (!noise) return;
    const filter = this.context.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(2400, this.context.currentTime);
    filter.frequency.exponentialRampToValueAtTime(500, this.context.currentTime + 0.06);
    noise.connect(filter);
    this.envelope(filter, 0.12, 0.001, 0.06);
    noise.start();
    noise.stop(this.context.currentTime + 0.08);
    this.click();
  }

  power(): void {
    if (!this.context) return;
    // Relé.
    const thump = this.context.createOscillator();
    thump.type = 'sine';
    thump.frequency.setValueAtTime(80, this.context.currentTime);
    thump.frequency.exponentialRampToValueAtTime(40, this.context.currentTime + 0.12);
    this.envelope(thump, 0.22, 0.002, 0.16);
    thump.start();
    thump.stop(this.context.currentTime + 0.2);
    // Chispa.
    const noise = this.noiseSource();
    if (noise) {
      const hp = this.context.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.value = 1800;
      noise.connect(hp);
      this.envelope(hp, 0.04, 0.001, 0.05);
      noise.start();
      noise.stop(this.context.currentTime + 0.07);
    }
  }

  paste(): void {
    if (!this.context) return;
    const noise = this.noiseSource();
    if (!noise) return;
    const filter = this.context.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 650;
    noise.connect(filter);
    this.envelope(filter, 0.05, 0.02, 0.18);
    noise.start();
    noise.stop(this.context.currentTime + 0.22);
  }

  beep(kind: BeepKind, count: number, when = 0): void {
    if (!this.context || !this.master) return;
    const duration = kind === 'short' ? 0.08 : 0.24;
    const gap = kind === 'short' ? 0.11 : 0.3;
    for (let i = 0; i < count; i += 1) {
      const osc = this.context.createOscillator();
      osc.type = 'square';
      osc.frequency.value = 1760;
      const t = when + i * gap;
      const gain = this.context.createGain();
      gain.gain.setValueAtTime(0.0001, this.context.currentTime + t);
      gain.gain.exponentialRampToValueAtTime(0.06, this.context.currentTime + t + 0.004);
      gain.gain.setValueAtTime(0.06, this.context.currentTime + t + duration);
      gain.gain.exponentialRampToValueAtTime(0.0001, this.context.currentTime + t + duration + 0.02);
      osc.connect(gain).connect(this.master);
      osc.start(this.context.currentTime + t);
      osc.stop(this.context.currentTime + t + duration + 0.04);
    }
  }

  beepPattern(beeps: readonly Beep[], when = 0): void {
    let offset = when;
    for (const beep of beeps) {
      this.beep(beep.kind, beep.count, offset);
      offset += beep.count * (beep.kind === 'short' ? 0.11 : 0.3) + 0.15;
    }
  }

  fanStart(): void {
    if (!this.context || !this.master || this.fanRunning) return;
    const noise = this.noiseSource();
    if (!noise) return;
    const filter = this.context.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 320;
    filter.Q.value = 1.2;
    const gain = this.context.createGain();
    gain.gain.value = 0;
    noise.connect(filter).connect(gain).connect(this.master);
    noise.start();
    const osc = this.context.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.value = 52;
    const oscGain = this.context.createGain();
    oscGain.gain.value = 0.012;
    osc.connect(oscGain).connect(gain);
    osc.start();
    this.fanGain = gain;
    this.fanNoise = noise;
    this.fanOsc = osc;
    this.fanFilter = filter;
    this.fanRunning = true;
    gain.gain.setTargetAtTime(0.09, this.context.currentTime, 0.8);
  }

  setFanRpm(rpm: number): void {
    if (!this.context || !this.fanGain || !this.fanFilter) return;
    const normalized = Math.min(1, Math.max(0, rpm / 1900));
    this.fanGain.gain.setTargetAtTime(0.045 + normalized * 0.1, this.context.currentTime, 0.3);
    this.fanFilter.frequency.setTargetAtTime(220 + normalized * 420, this.context.currentTime, 0.3);
    if (this.fanOsc) this.fanOsc.frequency.setTargetAtTime(42 + normalized * 26, this.context.currentTime, 0.3);
  }

  fanStop(): void {
    if (!this.fanRunning || !this.context) return;
    if (this.fanGain) this.fanGain.gain.setTargetAtTime(0, this.context.currentTime, 0.35);
    const stopAt = this.context.currentTime + 1;
    try {
      this.fanNoise?.stop(stopAt);
      this.fanOsc?.stop(stopAt);
    } catch {
      // Ya detenidos.
    }
    this.fanRunning = false;
    this.fanGain = null;
    this.fanNoise = null;
    this.fanOsc = null;
    this.fanFilter = null;
  }

  delivery(): void {
    if (!this.context) return;
    for (let i = 0; i < 3; i += 1) {
      const osc = this.context.createOscillator();
      osc.type = 'sine';
      osc.frequency.value = 520 + i * 180;
      this.envelope(osc, 0.05, 0.01, 0.12, i * 0.09);
      osc.start(this.context.currentTime + i * 0.09);
      osc.stop(this.context.currentTime + i * 0.09 + 0.16);
    }
  }

  success(): void {
    if (!this.context) return;
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((freq, index) => {
      const osc = this.context?.createOscillator();
      if (!osc || !this.context) return;
      osc.type = 'triangle';
      osc.frequency.value = freq;
      this.envelope(osc, 0.06, 0.01, 0.25, index * 0.12);
      osc.start(this.context.currentTime + index * 0.12);
      osc.stop(this.context.currentTime + index * 0.12 + 0.3);
    });
  }

  error(): void {
    if (!this.context) return;
    const osc = this.context.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(110, this.context.currentTime);
    osc.frequency.linearRampToValueAtTime(70, this.context.currentTime + 0.3);
    this.envelope(osc, 0.04, 0.01, 0.32);
    osc.start();
    osc.stop(this.context.currentTime + 0.36);
  }

  dispose(): void {
    this.fanStop();
    this.ambienceGain?.disconnect();
    void this.context?.close();
    this.context = null;
    this.initialized = false;
  }
}
