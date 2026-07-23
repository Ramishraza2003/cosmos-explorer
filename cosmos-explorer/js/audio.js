/**
 * Spatial audio engine using Web Audio API.
 * Generates procedural ambient tones and positions them in 3D space.
 */
import * as THREE from 'three';

export class SpatialAudio {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.listener = null;
    this.active = false;
    this.sources = [];
    this.ambient = null;
    this.wind = null;
    this.boostFilter = null;
    this._initialized = false;
  }

  async init() {
    if (this._initialized) return;

    this.ctx = new (window.AudioContext || window.webkitAudioContext)();
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.7;
    this.master.connect(this.ctx.destination);

    // Ambient drone (always centered)
    this.ambient = this._createDrone(55, 0.12);
    this.ambient.gain.connect(this.master);

    // Wind / velocity layer
    this.wind = this.ctx.createGain();
    this.wind.gain.value = 0;
    const windOsc = this.ctx.createOscillator();
    windOsc.type = 'sawtooth';
    windOsc.frequency.value = 80;
    const windFilter = this.ctx.createBiquadFilter();
    windFilter.type = 'bandpass';
    windFilter.frequency.value = 200;
    windFilter.Q.value = 2;
    windOsc.connect(windFilter);
    windFilter.connect(this.wind);
    this.wind.connect(this.master);
    windOsc.start();
    this.windOsc = windOsc;
    this.windFilter = windFilter;

    this.boostFilter = this.ctx.createBiquadFilter();
    this.boostFilter.type = 'lowpass';
    this.boostFilter.frequency.value = 8000;
    this.boostFilter.connect(this.master);

    this._initialized = true;
    this.active = true;
  }

  _createDrone(freq, volume) {
    const gain = this.ctx.createGain();
    gain.gain.value = volume;

    const osc1 = this.ctx.createOscillator();
    osc1.type = 'sine';
    osc1.frequency.value = freq;

    const osc2 = this.ctx.createOscillator();
    osc2.type = 'sine';
    osc2.frequency.value = freq * 1.005;

    const lfo = this.ctx.createOscillator();
    lfo.type = 'sine';
    lfo.frequency.value = 0.08;
    const lfoGain = this.ctx.createGain();
    lfoGain.gain.value = volume * 0.4;
    lfo.connect(lfoGain);
    lfoGain.connect(gain.gain);
    lfo.start();

    osc1.connect(gain);
    osc2.connect(gain);
    osc1.start();
    osc2.start();

    return { gain, osc1, osc2, lfo };
  }

  /**
   * Create spatial audio sources for universe objects.
   */
  setupSources(audioSources) {
    this.clearSources();
    if (!this.ctx) return;

    for (const src of audioSources) {
      const panner = this.ctx.createPanner();
      panner.panningModel = 'HRTF';
      panner.distanceModel = 'inverse';
      panner.refDistance = 20;
      panner.maxDistance = 500;
      panner.rolloffFactor = 1.5;
      panner.coneInnerAngle = 360;
      panner.coneOuterAngle = 360;
      panner.positionX.value = src.position.x;
      panner.positionY.value = src.position.y;
      panner.positionZ.value = src.position.z;

      const gain = this.ctx.createGain();
      gain.gain.value = src.type === 'pulsar' ? 0.08 : 0.04 * src.intensity;

      const osc = this.ctx.createOscillator();
      osc.type = src.type === 'pulsar' ? 'square' : 'sine';
      osc.frequency.value = src.type === 'pulsar' ? 3 : Math.max(80, src.freq);

      if (src.type === 'pulsar') {
        // Amplitude modulation for pulsar
        const lfo = this.ctx.createOscillator();
        lfo.frequency.value = src.freq;
        const lfoGain = this.ctx.createGain();
        lfoGain.gain.value = 0.06;
        lfo.connect(lfoGain);
        lfoGain.connect(gain.gain);
        lfo.start();
        this.sources.push({ panner, gain, osc, lfo });
      } else {
        this.sources.push({ panner, gain, osc });
      }

      osc.connect(gain);
      gain.connect(panner);
      panner.connect(this.master);
      osc.start();
    }
  }

  /**
   * Update listener position/orientation and velocity effects.
   */
  update(camera, velocity) {
    if (!this.ctx || !this.active) return;

    const pos = camera.position;
    const forward = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion);
    const up = new THREE.Vector3(0, 1, 0).applyQuaternion(camera.quaternion);

    if (this.listener) {
      this.listener.positionX.value = pos.x;
      this.listener.positionY.value = pos.y;
      this.listener.positionZ.value = pos.z;
      this.listener.forwardX.value = forward.x;
      this.listener.forwardY.value = forward.y;
      this.listener.forwardZ.value = forward.z;
      this.listener.upX.value = up.x;
      this.listener.upY.value = up.y;
      this.listener.upZ.value = up.z;
    } else if (this.ctx.listener.positionX) {
      this.ctx.listener.positionX.value = pos.x;
      this.ctx.listener.positionY.value = pos.y;
      this.ctx.listener.positionZ.value = pos.z;
      this.ctx.listener.forwardX.value = forward.x;
      this.ctx.listener.forwardY.value = forward.y;
      this.ctx.listener.forwardZ.value = forward.z;
      this.ctx.listener.upX.value = up.x;
      this.ctx.listener.upY.value = up.y;
      this.ctx.listener.upZ.value = up.z;
    }

    const speed = velocity.length();
    if (this.wind) {
      this.wind.gain.value = Math.min(speed / 80, 0.15);
      this.windFilter.frequency.value = 150 + speed * 2;
    }
    if (this.ambient) {
      this.ambient.gain.gain.value = 0.12 - Math.min(speed / 400, 0.06);
    }
  }

  clearSources() {
    for (const s of this.sources) {
      try {
        s.osc.stop();
        s.lfo?.stop();
      } catch (_) { /* already stopped */ }
    }
    this.sources = [];
  }

  suspend() {
    this.active = false;
    if (this.master) this.master.gain.value = 0;
  }

  resume() {
    this.active = true;
    if (this.master) this.master.gain.value = 0.7;
    if (this.ctx?.state === 'suspended') this.ctx.resume();
  }

  destroy() {
    this.clearSources();
    if (this.ambient) {
      this.ambient.osc1.stop();
      this.ambient.osc2.stop();
      this.ambient.lfo.stop();
    }
    this.windOsc?.stop();
    this.ctx?.close();
    this._initialized = false;
  }
}
