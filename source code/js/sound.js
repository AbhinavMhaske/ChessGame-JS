/**
 * Web Audio API Sound Synthesizer for Chess Events.
 * Generates clean tactile wood/chime sounds without external audio assets.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ChessPlatform = root.ChessPlatform || {};
    root.ChessPlatform.Sound = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  class SoundManager {
    constructor(enabled) {
      this._enabled = enabled !== false;
      this._ctx = null;
    }

    setEnabled(enabled) {
      this._enabled = Boolean(enabled);
    }

    isEnabled() {
      return this._enabled;
    }

    _ensureContext() {
      if (!this._enabled || typeof window === 'undefined') return null;
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return null;
      if (!this._ctx) {
        try {
          this._ctx = new AudioCtx();
        } catch (_) {
          return null;
        }
      }
      if (this._ctx.state === 'suspended') {
        try { this._ctx.resume(); } catch (_) {}
      }
      return this._ctx;
    }

    _tone(freqStart, freqEnd, durationSec, type, gainPeak, delaySec) {
      const ctx = this._ensureContext();
      if (!ctx) return;

      const now = ctx.currentTime + (delaySec || 0);
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();

      osc.type = type || 'triangle';
      osc.frequency.setValueAtTime(freqStart, now);
      if (freqEnd && freqEnd !== freqStart) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), now + durationSec);
      }

      gain.gain.setValueAtTime(0.001, now);
      gain.gain.exponentialRampToValueAtTime(gainPeak || 0.16, now + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + durationSec + 0.02);
    }

    playMove(move, status) {
      if (!this._enabled) return;
      if (status && (status.isCheckmate || status.isGameOver)) {
        this.playGameOver(status.isCheckmate);
        return;
      }
      if (status && status.isCheck) {
        this._tone(620, 420, 0.16, 'sawtooth', 0.14, 0);
        this._tone(880, 660, 0.14, 'triangle', 0.10, 0.06);
        return;
      }
      if (move && (move.isKingsideCastle || move.isQueensideCastle)) {
        this._tone(240, 150, 0.07, 'triangle', 0.16, 0);
        this._tone(280, 180, 0.08, 'triangle', 0.15, 0.09);
        return;
      }
      if (move && move.isPromotion) {
        this._tone(440, 880, 0.18, 'sine', 0.15, 0);
        return;
      }
      if (move && move.isCapture) {
        this._tone(310, 110, 0.09, 'square', 0.12, 0);
        return;
      }
      this._tone(230, 130, 0.065, 'triangle', 0.15, 0);
    }

    playIllegal() {
      if (!this._enabled) return;
      this._tone(160, 110, 0.12, 'sawtooth', 0.09, 0);
    }

    playGameOver(isDecisive) {
      if (!this._enabled) return;
      if (isDecisive) {
        this._tone(523.25, 523.25, 0.16, 'triangle', 0.14, 0);
        this._tone(659.25, 659.25, 0.16, 'triangle', 0.14, 0.12);
        this._tone(783.99, 783.99, 0.28, 'triangle', 0.16, 0.24);
      } else {
        this._tone(440, 440, 0.16, 'sine', 0.12, 0);
        this._tone(392, 392, 0.24, 'sine', 0.12, 0.14);
      }
    }
  }

  return { SoundManager: SoundManager };
});
