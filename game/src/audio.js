// Sunset Circuit GP — sound, synthesized, no audio files.
// A tiny WebAudio engine hum, countdown beeps, a scrape for drift and a
// little fanfare at the finish. Created on the first user gesture so the
// browser's autoplay rules are satisfied.

export class SoundEngine {
  constructor() {
    this.ctx = null;
    this.engineOsc = null;
    this.engineGain = null;
    this.muted = false;
    this.scrape = null;
  }

  ensure() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return;
    }
    const AudioContext = window.AudioContext || window.webkitAudioContext;
    if (!AudioContext) return;
    this.ctx = new AudioContext();
    // Engine: two detuned saws through a low-pass, pitch follows speed.
    this.engineOsc = this.ctx.createOscillator();
    this.engineOsc.type = 'sawtooth';
    this.engineOsc.frequency.value = 55;
    const second = this.ctx.createOscillator();
    second.type = 'sawtooth';
    second.frequency.value = 82;
    this.engineGain = this.ctx.createGain();
    this.engineGain.gain.value = 0;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 700;
    this.engineOsc.connect(filter);
    second.connect(filter);
    filter.connect(this.engineGain);
    this.engineGain.connect(this.ctx.destination);
    this.engineOsc.start();
    second.start();
    this.engineSecond = second;
    // Tyre scrape: looped noise, silent until a drift.
    const length = this.ctx.sampleRate * 0.5;
    const buffer = this.ctx.createBuffer(1, length, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) data[i] = Math.random() * 2 - 1;
    const noise = this.ctx.createBufferSource();
    noise.buffer = buffer;
    noise.loop = true;
    const noiseFilter = this.ctx.createBiquadFilter();
    noiseFilter.type = 'bandpass';
    noiseFilter.frequency.value = 900;
    this.scrapeGain = this.ctx.createGain();
    this.scrapeGain.gain.value = 0;
    noise.connect(noiseFilter);
    noiseFilter.connect(this.scrapeGain);
    this.scrapeGain.connect(this.ctx.destination);
    noise.start();
  }

  setEngine(speed, topSpeed, racing) {
    if (!this.ctx || this.muted) return;
    const ratio = Math.max(0, Math.abs(speed) / topSpeed);
    const freq = 55 + ratio * 165;
    const t = this.ctx.currentTime;
    this.engineOsc.frequency.setTargetAtTime(freq, t, 0.06);
    this.engineSecond.frequency.setTargetAtTime(freq * 1.5, t, 0.06);
    const level = racing ? 0.05 + ratio * 0.05 : 0;
    this.engineGain.gain.setTargetAtTime(level, t, 0.1);
  }

  setScrape(on) {
    if (!this.ctx || this.muted) return;
    this.scrapeGain.gain.setTargetAtTime(on ? 0.06 : 0, this.ctx.currentTime, 0.05);
  }

  beep(freq, duration, when = 0) {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime + when;
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.value = freq;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(0.22, t + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + duration);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(t);
    osc.stop(t + duration + 0.05);
  }

  countdownTick(final) {
    this.beep(final ? 880 : 440, final ? 0.5 : 0.16);
  }

  fanfare() {
    [523, 659, 784, 1047].forEach((f, i) => this.beep(f, 0.28, i * 0.13));
  }

  bump() {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(160, t);
    osc.frequency.exponentialRampToValueAtTime(60, t + 0.12);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.25, t);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.14);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(t);
    osc.stop(t + 0.16);
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.ctx) {
      this.engineGain.gain.value = 0;
      this.scrapeGain.gain.value = 0;
    }
    return this.muted;
  }
}
