/**
 * Chess Clock with Configurable Time Controls and Fischer Increment.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ChessPlatform = root.ChessPlatform || {};
    root.ChessPlatform.Clock = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const TIME_CONTROLS = {
    untimed: { id: 'untimed', label: 'Untimed', baseMs: 0, incrementMs: 0 },
    bullet1: { id: 'bullet1', label: 'Bullet 1+0', baseMs: 60 * 1000, incrementMs: 0 },
    blitz3_2: { id: 'blitz3_2', label: 'Blitz 3+2', baseMs: 3 * 60 * 1000, incrementMs: 2 * 1000 },
    blitz5: { id: 'blitz5', label: 'Blitz 5+0', baseMs: 5 * 60 * 1000, incrementMs: 0 },
    rapid10: { id: 'rapid10', label: 'Rapid 10+0', baseMs: 10 * 60 * 1000, incrementMs: 0 },
    rapid15_10: { id: 'rapid15_10', label: 'Rapid 15+10', baseMs: 15 * 60 * 1000, incrementMs: 10 * 1000 },
    classical30: { id: 'classical30', label: 'Classical 30+0', baseMs: 30 * 60 * 1000, incrementMs: 0 }
  };

  function formatMs(ms) {
    const clamped = Math.max(0, Math.ceil(ms));
    const totalSec = Math.floor(clamped / 1000);
    const mins = Math.floor(totalSec / 60);
    const secs = totalSec % 60;
    if (clamped < 10000 && clamped > 0) {
      const tenths = Math.floor((clamped % 1000) / 100);
      return String(mins).padStart(2, '0') + ':' + String(secs).padStart(2, '0') + '.' + tenths;
    }
    return String(mins).padStart(2, '0') + ':' + String(secs).padStart(2, '0');
  }

  class ChessClock {
    constructor(callbacks) {
      const cb = callbacks || {};
      this._onTick = cb.onTick || function () {};
      this._onFlag = cb.onFlag || function () {};
      this._preset = TIME_CONTROLS.rapid10;
      this._times = { w: this._preset.baseMs, b: this._preset.baseMs };
      this._activeColor = null;
      this._running = false;
      this._lastTimestamp = 0;
      this._intervalId = null;
    }

    configure(presetId, customMinutes, customIncrementSec) {
      this.stop();
      if (presetId === 'custom') {
        const mins = Math.max(1, Math.min(180, Number(customMinutes) || 10));
        const inc = Math.max(0, Math.min(120, Number(customIncrementSec) || 0));
        this._preset = {
          id: 'custom',
          label: 'Custom ' + mins + '+' + inc,
          baseMs: mins * 60 * 1000,
          incrementMs: inc * 1000
        };
      } else {
        this._preset = TIME_CONTROLS[presetId] || TIME_CONTROLS.untimed;
      }
      this._times = { w: this._preset.baseMs, b: this._preset.baseMs };
      this._activeColor = null;
      this._emitTick();
    }

    isEnabled() {
      return this._preset.baseMs > 0;
    }

    getPreset() {
      return this._preset;
    }

    getTimes() {
      this._syncElapsed();
      return {
        w: this._times.w,
        b: this._times.b,
        activeColor: this._activeColor,
        running: this._running,
        enabled: this.isEnabled()
      };
    }

    start(activeColor) {
      if (!this.isEnabled()) return;
      this._activeColor = activeColor === 'b' ? 'b' : 'w';
      this._running = true;
      this._lastTimestamp = Date.now();
      this._startInterval();
      this._emitTick();
    }

    switchTurn(nextColor, applyIncrementToPrev) {
      if (!this.isEnabled()) return;
      this._syncElapsed();
      const prevColor = this._activeColor;
      if (applyIncrementToPrev && prevColor && this._times[prevColor] > 0) {
        this._times[prevColor] += this._preset.incrementMs;
      }
      this._activeColor = nextColor === 'b' ? 'b' : 'w';
      if (!this._running) {
        this._running = true;
        this._startInterval();
      }
      this._lastTimestamp = Date.now();
      this._emitTick();
    }

    pause() {
      if (!this._running) return;
      this._syncElapsed();
      this._running = false;
      this._clearInterval();
      this._emitTick();
    }

    resume() {
      if (!this.isEnabled() || this._running || !this._activeColor) return;
      this._running = true;
      this._lastTimestamp = Date.now();
      this._startInterval();
      this._emitTick();
    }

    stop() {
      this._running = false;
      this._clearInterval();
    }

    _startInterval() {
      this._clearInterval();
      this._intervalId = setInterval(() => {
        this._syncElapsed();
        this._emitTick();
      }, 100);
    }

    _clearInterval() {
      if (this._intervalId) {
        clearInterval(this._intervalId);
        this._intervalId = null;
      }
    }

    _syncElapsed() {
      if (!this._running || !this._activeColor || !this.isEnabled()) return;
      const now = Date.now();
      const delta = Math.max(0, now - this._lastTimestamp);
      this._lastTimestamp = now;
      this._times[this._activeColor] = Math.max(0, this._times[this._activeColor] - delta);

      if (this._times[this._activeColor] === 0) {
        const flagged = this._activeColor;
        this.stop();
        this._onFlag(flagged);
      }
    }

    _emitTick() {
      this._onTick({
        w: this._times.w,
        b: this._times.b,
        activeColor: this._activeColor,
        running: this._running,
        enabled: this.isEnabled()
      });
    }
  }

  return {
    TIME_CONTROLS: TIME_CONTROLS,
    ChessClock: ChessClock,
    formatMs: formatMs
  };
});
