/**
 * Stockfish UCI Web Worker Adapter & Post-Game Move Analyzer.
 * Optional engine integration: degrades gracefully when Web Workers are unavailable
 * (e.g. file:// protocol) and clearly reports availability status.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ChessPlatform = root.ChessPlatform || {};
    root.ChessPlatform.StockfishAdapter = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const CLASSIFICATION_THRESHOLDS = {
    best: 10,
    excellent: 30,
    good: 75,
    inaccuracy: 150,
    mistake: 300
  };

  /**
   * Classify a move based on centipawn loss (CPL >= 0).
   */
  function classifyCentipawnLoss(cpl) {
    const loss = Math.max(0, cpl);
    if (loss <= CLASSIFICATION_THRESHOLDS.best) return { label: 'Best', key: 'best', symbol: '★' };
    if (loss <= CLASSIFICATION_THRESHOLDS.excellent) return { label: 'Excellent', key: 'excellent', symbol: '!' };
    if (loss <= CLASSIFICATION_THRESHOLDS.good) return { label: 'Good', key: 'good', symbol: '✓' };
    if (loss <= CLASSIFICATION_THRESHOLDS.inaccuracy) return { label: 'Inaccuracy', key: 'inaccuracy', symbol: '?!' };
    if (loss <= CLASSIFICATION_THRESHOLDS.mistake) return { label: 'Mistake', key: 'mistake', symbol: '?' };
    return { label: 'Blunder', key: 'blunder', symbol: '??' };
  }

  /**
   * Convert a mate or centipawn evaluation (from White's perspective) into a comparable scalar.
   */
  function evalToNumericCp(evalObj) {
    if (!evalObj) return 0;
    if (typeof evalObj.mate === 'number' && evalObj.mate !== 0) {
      return evalObj.mate > 0 ? 10000 - evalObj.mate * 10 : -10000 - evalObj.mate * 10;
    }
    return typeof evalObj.cp === 'number' ? evalObj.cp : 0;
  }

  /**
   * Format evaluation from White's perspective for display (e.g. '+1.45', 'M3', '0.00').
   */
  function formatEvalLabel(evalObj) {
    if (!evalObj) return '0.00';
    if (typeof evalObj.mate === 'number' && evalObj.mate !== 0) {
      return (evalObj.mate > 0 ? '+M' : '-M') + Math.abs(evalObj.mate);
    }
    const pawns = (evalObj.cp || 0) / 100;
    const sign = pawns > 0.02 ? '+' : '';
    return sign + pawns.toFixed(2);
  }

  class StockfishEngineClient {
    constructor(options) {
      const opts = options || {};
      this._wasmPath = opts.wasmPath || './vendor/stockfish/stockfish.wasm.js';
      this._jsPath = opts.jsPath || './vendor/stockfish/stockfish.js';
      this._worker = null;
      this._ready = false;
      this._available = false;
      this._mode = 'unavailable';
      this._reason = 'Not initialized';
      this._listeners = [];
      this._queue = Promise.resolve();
    }

    getStatus() {
      return {
        available: this._available,
        ready: this._ready,
        mode: this._mode,
        reason: this._reason
      };
    }

    async init(timeoutMs) {
      if (this._ready && this._worker) {
        return this.getStatus();
      }
      if (typeof Worker === 'undefined') {
        this._reason = 'Web Workers are not supported in this environment.';
        return this.getStatus();
      }
      if (typeof location !== 'undefined' && location.protocol === 'file:') {
        this._reason = 'Stockfish Web Worker requires serving over HTTP (e.g. npx serve or python -m http.server).';
        return this.getStatus();
      }

      const wasmSupported = typeof WebAssembly === 'object' &&
        typeof WebAssembly.validate === 'function' &&
        WebAssembly.validate(Uint8Array.of(0x0, 0x61, 0x73, 0x6d, 0x01, 0x00, 0x00, 0x00));

      const candidates = wasmSupported
        ? [{ path: this._wasmPath, mode: 'wasm' }, { path: this._jsPath, mode: 'js' }]
        : [{ path: this._jsPath, mode: 'js' }];

      for (let i = 0; i < candidates.length; i++) {
        const candidate = candidates[i];
        const ok = await this._tryBootWorker(candidate.path, candidate.mode, timeoutMs || 5000);
        if (ok) {
          return this.getStatus();
        }
      }

      return this.getStatus();
    }

    _tryBootWorker(workerPath, mode, timeoutMs) {
      return new Promise((resolve) => {
        let settled = false;
        let worker = null;

        const finish = (success, reason) => {
          if (settled) return;
          settled = true;
          clearTimeout(timer);
          if (!success && worker) {
            try { worker.terminate(); } catch (_) {}
          }
          if (success) {
            this._worker = worker;
            this._available = true;
            this._ready = true;
            this._mode = mode;
            this._reason = 'Stockfish (' + mode.toUpperCase() + ') ready';
          } else {
            this._available = false;
            this._ready = false;
            this._mode = 'unavailable';
            this._reason = reason || 'Failed to initialize Stockfish worker';
          }
          resolve(success);
        };

        const timer = setTimeout(() => {
          finish(false, 'Stockfish worker initialization timed out');
        }, timeoutMs);

        try {
          worker = new Worker(workerPath);
        } catch (err) {
          finish(false, err && err.message ? err.message : 'Unable to construct Stockfish Worker');
          return;
        }

        let uciOk = false;

        worker.onerror = (err) => {
          finish(false, (err && err.message) || 'Stockfish worker load error');
        };

        worker.onmessage = (event) => {
          const line = typeof event.data === 'string' ? event.data : String(event.data || '');
          if (!settled) {
            if (line === 'uciok') {
              uciOk = true;
              worker.postMessage('isready');
            } else if (line === 'readyok' && uciOk) {
              finish(true);
            }
            return;
          }
          this._listeners.slice().forEach((fn) => fn(line));
        };

        worker.postMessage('uci');
      });
    }

    terminate() {
      if (this._worker) {
        try { this._worker.terminate(); } catch (_) {}
      }
      this._worker = null;
      this._ready = false;
      this._available = false;
      this._mode = 'unavailable';
      this._reason = 'Terminated';
    }

    /**
     * Analyze a FEN position via Stockfish UCI (serialized through internal command queue).
     * Returns evaluation normalized to White's perspective.
     */
    analyzePosition(fen, options) {
      const opts = options || {};
      this._queue = this._queue.then(() => this._runSearch(fen, opts)).catch(() => null);
      return this._queue;
    }

    async _runSearch(fen, opts) {
      if (!this._ready || !this._worker) {
        return null;
      }

      const depth = opts.depth || 12;
      const movetime = opts.movetime || 0;
      const skillLevel = typeof opts.skillLevel === 'number' ? opts.skillLevel : 20;
      const turn = (fen.split(' ')[1] === 'b') ? 'b' : 'w';

      return new Promise((resolve) => {
        let bestMoveUci = null;
        let ponderUci = null;
        let latestEval = { cp: 0, mate: null, depth: 0, pv: '', nodes: 0 };
        let finished = false;

        const cleanup = () => {
          const idx = this._listeners.indexOf(onLine);
          if (idx !== -1) this._listeners.splice(idx, 1);
          clearTimeout(safetyTimer);
        };

        const done = () => {
          if (finished) return;
          finished = true;
          cleanup();
          resolve({
            bestMoveUci: bestMoveUci,
            ponderUci: ponderUci,
            cp: latestEval.cp,
            mate: latestEval.mate,
            depth: latestEval.depth,
            pv: latestEval.pv,
            nodes: latestEval.nodes,
            source: 'stockfish'
          });
        };

        const onLine = (line) => {
          if (line.indexOf('info ') === 0) {
            const parsed = this._parseInfoLine(line, turn);
            if (parsed) {
              latestEval = parsed;
            }
          } else if (line.indexOf('bestmove ') === 0) {
            const parts = line.split(/\s+/);
            if (parts[1] && parts[1] !== '(none)') {
              bestMoveUci = parts[1];
            }
            if (parts[3] && parts[3] !== '(none)') {
              ponderUci = parts[3];
            }
            done();
          }
        };

        const safetyTimer = setTimeout(() => {
          try { this._worker.postMessage('stop'); } catch (_) {}
          setTimeout(done, 250);
        }, Math.max(4000, (movetime || 1500) + 4000));

        this._listeners.push(onLine);
        this._worker.postMessage('setoption name Skill Level value ' + Math.max(0, Math.min(20, skillLevel)));
        this._worker.postMessage('position fen ' + fen);
        if (movetime > 0) {
          this._worker.postMessage('go movetime ' + movetime);
        } else {
          this._worker.postMessage('go depth ' + depth);
        }
      });
    }

    _parseInfoLine(line, turn) {
      if (line.indexOf(' score ') === -1) return null;
      const depthMatch = line.match(/\bdepth\s+(\d+)/);
      const nodesMatch = line.match(/\bnodes\s+(\d+)/);
      const cpMatch = line.match(/\bscore\s+cp\s+(-?\d+)/);
      const mateMatch = line.match(/\bscore\s+mate\s+(-?\d+)/);
      const pvMatch = line.match(/\bpv\s+(.+)$/);

      const sign = turn === 'w' ? 1 : -1;
      let cp = null;
      let mate = null;

      if (mateMatch) {
        mate = parseInt(mateMatch[1], 10) * sign;
      } else if (cpMatch) {
        cp = parseInt(cpMatch[1], 10) * sign;
      } else {
        return null;
      }

      return {
        depth: depthMatch ? parseInt(depthMatch[1], 10) : 0,
        nodes: nodesMatch ? parseInt(nodesMatch[1], 10) : 0,
        cp: cp,
        mate: mate,
        pv: pvMatch ? pvMatch[1].trim() : ''
      };
    }

    stop() {
      if (this._worker) {
        try { this._worker.postMessage('stop'); } catch (_) {}
      }
    }
  }

  /**
   * Run move-by-move game review using any async evaluator(fen) -> { cp, mate, bestMoveUci, source }.
   * Computes CPL, move classifications, and per-side accuracy.
   */
  async function analyzeGameMoves(history, evaluatorFn, onProgress) {
    if (!Array.isArray(history) || history.length === 0) {
      return { moves: [], whiteAccuracy: 100, blackAccuracy: 100, summary: { w: {}, b: {} } };
    }

    const evaluations = [];
    // Evaluate initial position + each resulting position
    evaluations.push(await evaluatorFn(history[0].before));
    for (let i = 0; i < history.length; i++) {
      evaluations.push(await evaluatorFn(history[i].after));
      if (typeof onProgress === 'function') {
        onProgress(i + 1, history.length);
      }
    }

    const analyzed = [];
    const counts = {
      w: { best: 0, excellent: 0, good: 0, inaccuracy: 0, mistake: 0, blunder: 0, totalCpl: 0, moves: 0 },
      b: { best: 0, excellent: 0, good: 0, inaccuracy: 0, mistake: 0, blunder: 0, totalCpl: 0, moves: 0 }
    };

    for (let i = 0; i < history.length; i++) {
      const mv = history[i];
      const beforeEval = evaluations[i];
      const afterEval = evaluations[i + 1];
      const beforeNum = evalToNumericCp(beforeEval);
      const afterNum = evalToNumericCp(afterEval);

      // Centipawn loss from the mover's perspective
      const rawDelta = mv.color === 'w' ? (beforeNum - afterNum) : (afterNum - beforeNum);
      const cpl = Math.max(0, Math.round(rawDelta));
      const cls = classifyCentipawnLoss(cpl);

      counts[mv.color][cls.key]++;
      counts[mv.color].totalCpl += cpl;
      counts[mv.color].moves++;

      analyzed.push({
        ply: i + 1,
        san: mv.san,
        lan: mv.lan,
        color: mv.color,
        beforeEval: beforeEval,
        afterEval: afterEval,
        cpl: cpl,
        classification: cls,
        bestMoveUci: beforeEval ? beforeEval.bestMoveUci : null
      });
    }

    const calcAccuracy = function (sideStats) {
      if (sideStats.moves === 0) return 100;
      const avgCpl = sideStats.totalCpl / sideStats.moves;
      return Math.max(0, Math.min(100, Math.round(103.1668 * Math.exp(-0.004354 * avgCpl) - 3.1669)));
    };

    return {
      moves: analyzed,
      whiteAccuracy: calcAccuracy(counts.w),
      blackAccuracy: calcAccuracy(counts.b),
      summary: counts
    };
  }

  return {
    StockfishEngineClient: StockfishEngineClient,
    classifyCentipawnLoss: classifyCentipawnLoss,
    evalToNumericCp: evalToNumericCp,
    formatEvalLabel: formatEvalLabel,
    analyzeGameMoves: analyzeGameMoves
  };
});
