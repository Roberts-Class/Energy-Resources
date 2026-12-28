/* ==========================================================================
   ENERGY QUEST: THE JOURNEY TO POWER CITY
   Procedural Web Audio API Sound Effects & Optional Question Narration
   Zero external audio files required — works offline in classrooms.
   ========================================================================== */
(function (global) {
  'use strict';

  class SoundEngine {
    constructor() {
      this.enabled = true;
      this.ctx = null;
      this.lastStepAt = 0;
    }

    ensureContext() {
      if (!this.enabled) return null;
      const AudioCtx = global.AudioContext || global.webkitAudioContext;
      if (!AudioCtx) return null;
      if (!this.ctx) {
        this.ctx = new AudioCtx();
      }
      if (this.ctx.state === 'suspended') {
        this.ctx.resume().catch(function () {});
      }
      return this.ctx;
    }

    setEnabled(val) {
      this.enabled = Boolean(val);
      if (!this.enabled && global.speechSynthesis) {
        try { global.speechSynthesis.cancel(); } catch (e) {}
      }
    }

    tone(freq, duration, opts) {
      const ctx = this.ensureContext();
      if (!ctx) return;
      const options = opts || {};
      const type = options.type || 'sine';
      const volume = options.volume !== undefined ? options.volume : 0.14;
      const delay = options.delay || 0;
      const endFreq = options.endFreq !== undefined ? options.endFreq : freq;

      const t0 = ctx.currentTime + delay;
      const t1 = t0 + duration;

      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, t0);
      if (endFreq !== freq) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), t1);
      }

      gain.gain.setValueAtTime(0.0001, t0);
      gain.gain.linearRampToValueAtTime(volume, t0 + Math.min(0.02, duration * 0.2));
      gain.gain.exponentialRampToValueAtTime(0.0001, t1);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t0);
      osc.stop(t1 + 0.02);
    }

    noiseBurst(duration, opts) {
      const ctx = this.ensureContext();
      if (!ctx) return;
      const options = opts || {};
      const volume = options.volume !== undefined ? options.volume : 0.07;
      const delay = options.delay || 0;
      const filterFreq = options.filterFreq || 800;

      const sampleCount = Math.max(1, Math.floor(ctx.sampleRate * duration));
      const buffer = ctx.createBuffer(1, sampleCount, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < sampleCount; i++) {
        data[i] = (Math.random() * 2 - 1) * (1 - i / sampleCount);
      }

      const source = ctx.createBufferSource();
      source.buffer = buffer;

      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = filterFreq;
      filter.Q.value = 1.2;

      const gain = ctx.createGain();
      const t0 = ctx.currentTime + delay;
      gain.gain.setValueAtTime(volume, t0);
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);

      source.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      source.start(t0);
    }

    playClick() {
      this.tone(540, 0.07, { type: 'triangle', volume: 0.09, endFreq: 720 });
    }

    playMicStart() {
      this.tone(440, 0.09, { type: 'sine', volume: 0.08, endFreq: 587 });
      this.tone(660, 0.11, { type: 'sine', volume: 0.08, delay: 0.08, endFreq: 784 });
    }

    playMicStop() {
      this.tone(420, 0.08, { type: 'sine', volume: 0.05, endFreq: 310 });
    }

    playStep() {
      const now = performance.now();
      if (now - this.lastStepAt < 170) return;
      this.lastStepAt = now;
      this.noiseBurst(0.045, { volume: 0.035, filterFreq: 320 });
      this.tone(115, 0.04, { type: 'triangle', volume: 0.035, endFreq: 75 });
    }

    playJump() {
      this.tone(240, 0.16, { type: 'triangle', volume: 0.1, endFreq: 540 });
    }

    playToken() {
      this.tone(880, 0.09, { type: 'sine', volume: 0.11 });
      this.tone(1320, 0.16, { type: 'triangle', volume: 0.11, delay: 0.06 });
    }

    playRetry() {
      this.tone(330, 0.14, { type: 'triangle', volume: 0.09, endFreq: 260 });
      this.tone(247, 0.18, { type: 'sine', volume: 0.08, delay: 0.12, endFreq: 220 });
    }

    playSuccess() {
      const notes = [523.25, 659.25, 783.99, 1046.5];
      notes.forEach((n, idx) => {
        this.tone(n, idx === 3 ? 0.34 : 0.14, {
          type: idx === 3 ? 'triangle' : 'sine',
          volume: 0.13,
          delay: idx * 0.085
        });
      });
    }

    playReaction(reactionType) {
      if (reactionType === 'water-bridge' || reactionType === 'boat-farm' || reactionType === 'boat-single') {
        this.noiseBurst(0.45, { volume: 0.06, filterFreq: 600, delay: 0.05 });
        this.tone(196, 0.32, { type: 'sine', volume: 0.07, delay: 0.08, endFreq: 294 });
      } else if (reactionType === 'wind-fan' || reactionType === 'cable-car') {
        this.noiseBurst(0.5, { volume: 0.075, filterFreq: 1100 });
        this.tone(280, 0.4, { type: 'triangle', volume: 0.06, endFreq: 520 });
      } else if (reactionType === 'mining-cart' || reactionType === 'gear-gate' || reactionType === 'vault-lock' || reactionType === 'fossil-gate') {
        this.tone(110, 0.25, { type: 'sawtooth', volume: 0.045, endFreq: 80 });
        this.noiseBurst(0.28, { volume: 0.055, filterFreq: 420, delay: 0.08 });
        this.tone(180, 0.2, { type: 'square', volume: 0.035, delay: 0.24, endFreq: 260 });
      } else if (reactionType === 'nuclear-station' || reactionType === 'gas-airlock' || reactionType === 'solar-gate' || reactionType === 'eco-portal') {
        this.tone(260, 0.38, { type: 'sine', volume: 0.08, endFreq: 780 });
        this.tone(520, 0.3, { type: 'triangle', volume: 0.06, delay: 0.14, endFreq: 1040 });
      } else {
        this.tone(220, 0.3, { type: 'triangle', volume: 0.07, endFreq: 440 });
      }
    }

    playWorldClear() {
      const melody = [523.25, 659.25, 783.99, 659.25, 1046.5];
      const delays = [0, 0.1, 0.2, 0.32, 0.44];
      melody.forEach((f, i) => {
        this.tone(f, i === melody.length - 1 ? 0.55 : 0.16, {
          type: 'triangle',
          volume: 0.14,
          delay: delays[i]
        });
      });
    }

    playVictory() {
      const chord = [523.25, 659.25, 783.99, 1046.5, 1318.5, 1567.98];
      chord.forEach((f, i) => {
        this.tone(f, 0.55, {
          type: i % 2 === 0 ? 'triangle' : 'sine',
          volume: 0.11,
          delay: i * 0.09
        });
      });
    }

    /**
     * Uses Web Speech Synthesis politely to read the classroom question aloud.
     */
    speakPrompt(text) {
      if (!this.enabled || !global.speechSynthesis || !text) return;
      try {
        global.speechSynthesis.cancel();
        const utter = new SpeechSynthesisUtterance(text);
        utter.lang = 'en-US';
        utter.rate = 0.92;
        utter.pitch = 1.04;
        utter.volume = 0.95;
        global.speechSynthesis.speak(utter);
      } catch (e) {
        // Silently ignore if speech synthesis is unavailable
      }
    }

    stopSpeaking() {
      if (!global.speechSynthesis) return;
      try { global.speechSynthesis.cancel(); } catch (e) {}
    }
  }

  global.EnergyQuest = global.EnergyQuest || {};
  global.EnergyQuest.SoundEngine = SoundEngine;
})(window);
