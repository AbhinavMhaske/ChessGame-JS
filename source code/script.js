/**
 * ChessGame-JS Pro — Application Controller
 * Coordinates Rules Engine, Minimax AI, Stockfish Adapter, Openings, Puzzles,
 * Chess Clock, Web Audio, LocalStorage, and DOM UI.
 */
(function () {
  'use strict';

  const CP = window.ChessPlatform;
  const RulesMod = CP.Rules;
  const EduAI = CP.EducationalAI;
  const SFMod = CP.StockfishAdapter;
  const OpeningsMod = CP.Openings;
  const PuzzlesMod = CP.Puzzles;
  const SoundMod = CP.Sound;
  const ClockMod = CP.Clock;
  const StorageMod = CP.Storage;
  const UIMod = CP.UI;

  const STOCKFISH_PRESETS = {
    beginner: { skillLevel: 2, depth: 5, movetime: 250 },
    casual: { skillLevel: 7, depth: 8, movetime: 450 },
    intermediate: { skillLevel: 13, depth: 11, movetime: 800 },
    advanced: { skillLevel: 20, depth: 14, movetime: 1300 }
  };

  class ChessApplication {
    constructor() {
      this.storage = new StorageMod.PlatformStorage();
      this.prefs = this.storage.getPreferences();
      this.rules = new RulesMod.ChessRulesEngine();
      this.sound = new SoundMod.SoundManager(this.prefs.soundEnabled);
      this.sfClient = new SFMod.StockfishEngineClient();

      this.selectedSquare = null;
      this.hintMove = null;
      this.pendingPromotion = null;
      this.flipped = false;
      this.humanColor = this.prefs.playerColor === 'b' ? 'b' : 'w';
      this.isAiThinking = false;
      this.aiToken = 0;
      this.evalToken = 0;
      this.resultRecorded = false;
      this.reviewData = null;
      this.initialCustomFen = null;

      // Puzzle state
      this.puzzleState = {
        active: false,
        puzzle: null,
        ply: 0,
        dailyDateKey: null,
        solved: false
      };

      this.clock = new ClockMod.ChessClock({
        onTick: (state) => this.ui.renderClocks(state, this.flipped),
        onFlag: (flaggedColor) => this.handleClockFlag(flaggedColor)
      });

      this.ui = new UIMod.ChessUI({
        onSquareClick: (sq) => this.handleSquareClick(sq),
        onSquareDragStart: (sq) => this.canInteractWithSquare(sq),
        onSquareDrop: (fromSq, toSq) => this.handleDropMove(fromSq, toSq)
      });

      this._applyThemePreferences();
      this._bindControls();
      this._populatePuzzles();
      this._restoreOrStart();
      this._initStockfish();
    }

    async _initStockfish() {
      const status = await this.sfClient.init(4500);
      this.ui.renderEngineStatus(status);
      this._updateEvalAsync();
    }

    _applyThemePreferences() {
      document.documentElement.setAttribute('data-ui-mode', this.prefs.uiMode || 'dark');
      document.documentElement.setAttribute('data-board-theme', this.prefs.theme || 'classic');
      const uiBtn = document.getElementById('btn-ui-mode');
      if (uiBtn) uiBtn.textContent = this.prefs.uiMode === 'light' ? '🌙' : '☀️';
      const soundBtn = document.getElementById('btn-sound');
      if (soundBtn) soundBtn.textContent = this.prefs.soundEnabled ? '🔊' : '🔇';
    }

    _syncControlInputs() {
      const setVal = (id, val) => {
        const el = document.getElementById(id);
        if (el) el.value = val;
      };
      const setChk = (id, val) => {
        const el = document.getElementById(id);
        if (el) el.checked = Boolean(val);
      };

      setVal('select-mode', this.prefs.mode);
      setVal('select-time-control', this.prefs.timeControl);
      setVal('select-ai-engine', this.prefs.aiEngine);
      setVal('select-ai-difficulty', this.prefs.aiDifficulty);
      setVal('select-player-color', this.prefs.playerColor);
      setVal('select-board-theme', this.prefs.theme);
      setChk('chk-coordinates', this.prefs.showCoordinates);
      setChk('chk-legal-highlights', this.prefs.showLegalMoves);
      setChk('chk-autoflip', this.prefs.autoFlipPvp);

      const aiGroup = document.getElementById('ai-settings-group');
      if (aiGroup) {
        aiGroup.querySelectorAll('#select-ai-engine, #select-ai-difficulty, #select-player-color').forEach((el) => {
          el.disabled = this.prefs.mode !== 'pvc';
        });
      }
    }

    _bindControls() {
      const on = (id, evt, fn) => {
        const el = document.getElementById(id);
        if (el) el.addEventListener(evt, fn);
      };

      // Top bar
      on('btn-new-game', 'click', () => this.startNewGame());
      on('btn-restart', 'click', () => this.restartCurrentGame());
      on('btn-flip', 'click', () => this.flipBoard());
      on('btn-sound', 'click', () => this.toggleSound());
      on('btn-ui-mode', 'click', () => this.toggleUiMode());
      on('btn-shortcuts', 'click', () => this.toggleShortcutsModal(true));
      on('btn-close-shortcuts', 'click', () => this.toggleShortcutsModal(false));

      const shortcutsModal = document.getElementById('shortcuts-modal');
      if (shortcutsModal) {
        shortcutsModal.addEventListener('click', (e) => {
          if (e.target === shortcutsModal) this.toggleShortcutsModal(false);
        });
      }

      // Board quick controls
      on('btn-undo', 'click', () => this.handleUndo());
      on('btn-redo', 'click', () => this.handleRedo());
      on('btn-hint', 'click', () => this.showBestMoveHint());
      on('btn-clock-pause', 'click', () => this.toggleClockPause());
      on('btn-draw', 'click', () => this.handleAgreeDraw());
      on('btn-resign', 'click', () => this.handleResign());

      // Overlays
      on('btn-promo-cancel', 'click', () => {
        this.pendingPromotion = null;
        this.ui.hidePromotionDialog();
      });
      on('btn-result-new', 'click', () => this.startNewGame());
      on('btn-result-rematch', 'click', () => this.swapAndRematch());
      on('btn-result-review', 'click', () => {
        this.ui.hideResultDialog();
        this.switchTab('analysis');
        this.runGameReview();
      });
      on('btn-result-close', 'click', () => this.ui.hideResultDialog());

      // Sidebar tabs
      document.querySelectorAll('.tab-btn').forEach((btn) => {
        btn.addEventListener('click', () => this.switchTab(btn.dataset.tab));
      });

      // Match settings
      on('select-mode', 'change', (e) => {
        this.prefs = this.storage.updatePreferences({ mode: e.target.value });
        this.startNewGame();
      });
      on('select-time-control', 'change', (e) => {
        this.prefs = this.storage.updatePreferences({ timeControl: e.target.value });
        this.clock.configure(this.prefs.timeControl);
        this.renderAll();
      });
      on('select-ai-engine', 'change', (e) => {
        this.prefs = this.storage.updatePreferences({ aiEngine: e.target.value });
        if (e.target.value === 'stockfish' && !this.sfClient.getStatus().available) {
          this.ui.setToast('Stockfish is unavailable in this mode; Educational Minimax will be used.', 'error');
        }
        this.renderAll();
      });
      on('select-ai-difficulty', 'change', (e) => {
        this.prefs = this.storage.updatePreferences({ aiDifficulty: e.target.value });
        this.renderAll();
      });
      on('select-player-color', 'change', (e) => {
        this.prefs = this.storage.updatePreferences({ playerColor: e.target.value });
        this.startNewGame();
      });
      on('select-board-theme', 'change', (e) => {
        this.prefs = this.storage.updatePreferences({ theme: e.target.value });
        this._applyThemePreferences();
      });
      on('chk-coordinates', 'change', (e) => {
        this.prefs = this.storage.updatePreferences({ showCoordinates: e.target.checked });
        this.renderAll();
      });
      on('chk-legal-highlights', 'change', (e) => {
        this.prefs = this.storage.updatePreferences({ showLegalMoves: e.target.checked });
        this.renderAll();
      });
      on('chk-autoflip', 'change', (e) => {
        this.prefs = this.storage.updatePreferences({ autoFlipPvp: e.target.checked });
      });

      // Analysis & FEN / PGN
      on('btn-analyze-pos', 'click', () => this.analyzeCurrentPosition(false));
      on('btn-best-move', 'click', () => this.showBestMoveHint());
      on('btn-game-review', 'click', () => this.runGameReview());
      on('btn-load-fen', 'click', () => this.handleLoadFen());
      on('btn-copy-fen', 'click', () => this.copyText(this.rules.getFen(), 'FEN copied to clipboard'));
      on('btn-import-pgn', 'click', () => this.handleImportPgn());
      on('btn-copy-pgn', 'click', () => this.copyText(this.rules.exportPgn(this._pgnHeaders()), 'PGN copied to clipboard'));
      on('btn-download-pgn', 'click', () => this.downloadPgn());

      // Puzzles
      on('btn-start-daily', 'click', () => this.startDailyPuzzle());
      on('btn-puzzle-start', 'click', () => {
        const sel = document.getElementById('select-puzzle');
        if (sel) this.startPuzzle(sel.value, null);
      });
      on('btn-puzzle-hint', 'click', () => this.showPuzzleHint());
      on('btn-puzzle-retry', 'click', () => {
        if (this.puzzleState.puzzle) {
          this.startPuzzle(this.puzzleState.puzzle.id, this.puzzleState.dailyDateKey);
        }
      });
      on('btn-puzzle-next', 'click', () => this.nextPuzzle());

      // Profile & Saved Games
      on('btn-save-profile', 'click', () => {
        const input = document.getElementById('input-player-name');
        const name = input ? input.value.trim() : 'Player';
        this.storage.updateProfile({ name: name || 'Player' });
        this.renderAll();
        this.ui.setToast('Player profile updated.', 'success');
      });
      on('btn-reset-stats', 'click', () => {
        this.storage.resetStats();
        this.renderAll();
        this.ui.setToast('Local statistics reset.');
      });
      on('btn-save-game', 'click', () => this.saveCurrentGame());

      // Keyboard shortcuts
      document.addEventListener('keydown', (e) => this._handleGlobalKeydown(e));
    }

    _handleGlobalKeydown(e) {
      const tag = (e.target && e.target.tagName) ? e.target.tagName.toLowerCase() : '';
      if (tag === 'input' || tag === 'textarea' || tag === 'select') return;

      if (e.key === 'Escape') {
        this.selectedSquare = null;
        this.pendingPromotion = null;
        this.ui.hidePromotionDialog();
        this.toggleShortcutsModal(false);
        this.renderBoardOnly();
        return;
      }
      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        this.handleUndo();
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        this.handleRedo();
      } else if (e.key === 'f' || e.key === 'F') {
        this.flipBoard();
      } else if (e.key === 'n' || e.key === 'N') {
        this.startNewGame();
      } else if (e.key === 'h' || e.key === 'H') {
        this.showBestMoveHint();
      } else if (e.key === 'm' || e.key === 'M') {
        this.toggleSound();
      } else if (e.key === '?') {
        const modal = document.getElementById('shortcuts-modal');
        const isHidden = modal ? modal.classList.contains('hidden') : true;
        this.toggleShortcutsModal(isHidden);
      }
    }

    _populatePuzzles() {
      const sel = document.getElementById('select-puzzle');
      const all = PuzzlesMod.getAllPuzzles();
      if (sel) {
        sel.innerHTML = all.map((p) =>
          '<option value="' + p.id + '">' + p.title + ' (' + p.rating + ') — ' + p.theme + '</option>'
        ).join('');
      }
      const daily = PuzzlesMod.getDailyPuzzle();
      const dDate = document.getElementById('daily-date-label');
      const dTitle = document.getElementById('daily-puzzle-title');
      const dTheme = document.getElementById('daily-puzzle-theme');
      if (dDate) dDate.textContent = daily.dateKey;
      if (dTitle) dTitle.textContent = daily.puzzle.title + ' (' + daily.puzzle.rating + ')';
      if (dTheme) dTheme.textContent = daily.puzzle.theme;
    }

    _restoreOrStart() {
      const snap = this.storage.getActiveSnapshot();
      if (snap && snap.pgn && !snap.isPuzzle) {
        const loaded = this.rules.loadPgn(snap.pgn);
        if (loaded.ok) {
          this.humanColor = snap.humanColor || 'w';
          this.flipped = this.prefs.mode === 'pvc' ? this.humanColor === 'b' : false;
          this.clock.configure(this.prefs.timeControl);
          this.renderAll();
          return;
        }
      }
      this.startNewGame();
    }

    switchTab(tabName) {
      document.querySelectorAll('.tab-btn').forEach((btn) => {
        const active = btn.dataset.tab === tabName;
        btn.classList.toggle('active', active);
        btn.setAttribute('aria-selected', active ? 'true' : 'false');
      });
      document.querySelectorAll('.tab-panel').forEach((panel) => {
        panel.classList.toggle('active', panel.id === 'tab-' + tabName);
      });
    }

    startNewGame() {
      this.aiToken++;
      this.isAiThinking = false;
      this.puzzleState.active = false;
      this.puzzleState.puzzle = null;
      this.initialCustomFen = null;
      this.selectedSquare = null;
      this.hintMove = null;
      this.pendingPromotion = null;
      this.reviewData = null;
      this.resultRecorded = false;

      if (this.prefs.playerColor === 'random') {
        this.humanColor = Math.random() < 0.5 ? 'w' : 'b';
      } else {
        this.humanColor = this.prefs.playerColor === 'b' ? 'b' : 'w';
      }

      this.flipped = this.prefs.mode === 'pvc' && this.humanColor === 'b';
      this.rules.reset();
      this.clock.configure(this.prefs.timeControl);
      this.ui.hideResultDialog();
      this.ui.hidePromotionDialog();
      this._hideReviewSummary();
      this.storage.saveActiveSnapshot(null);
      this.ui.setToast(this.prefs.mode === 'pvc'
        ? ('New game started — You play as ' + (this.humanColor === 'w' ? 'White' : 'Black') + '.')
        : 'New local two-player game started.');

      this.renderAll();
      this._maybeTriggerAiMove();
    }

    restartCurrentGame() {
      if (this.puzzleState.active && this.puzzleState.puzzle) {
        this.startPuzzle(this.puzzleState.puzzle.id, this.puzzleState.dailyDateKey);
        return;
      }
      this.aiToken++;
      this.isAiThinking = false;
      this.selectedSquare = null;
      this.hintMove = null;
      this.pendingPromotion = null;
      this.reviewData = null;
      this.resultRecorded = false;

      if (this.initialCustomFen) {
        this.rules.loadFen(this.initialCustomFen);
      } else {
        this.rules.reset();
      }
      this.clock.configure(this.prefs.timeControl);
      this.ui.hideResultDialog();
      this.ui.hidePromotionDialog();
      this._hideReviewSummary();
      this.renderAll();
      this._maybeTriggerAiMove();
    }

    swapAndRematch() {
      const nextColor = this.humanColor === 'w' ? 'b' : 'w';
      this.prefs = this.storage.updatePreferences({ playerColor: nextColor });
      this.startNewGame();
    }

    flipBoard() {
      this.flipped = !this.flipped;
      this.renderAll();
    }

    toggleSound() {
      const next = !this.prefs.soundEnabled;
      this.prefs = this.storage.updatePreferences({ soundEnabled: next });
      this.sound.setEnabled(next);
      this._applyThemePreferences();
    }

    toggleUiMode() {
      const next = this.prefs.uiMode === 'light' ? 'dark' : 'light';
      this.prefs = this.storage.updatePreferences({ uiMode: next });
      this._applyThemePreferences();
    }

    toggleShortcutsModal(show) {
      const modal = document.getElementById('shortcuts-modal');
      if (modal) modal.classList.toggle('hidden', !show);
    }

    canInteractWithSquare(square) {
      if (this.isAiThinking || this.pendingPromotion) return false;
      const status = this.rules.getStatus();
      if (status.isGameOver) return false;
      if (this.puzzleState.active && this.puzzleState.solved) return false;
      if (this.prefs.mode === 'pvc' && !this.puzzleState.active && status.turn !== this.humanColor) {
        return false;
      }
      const piece = this.rules.getPiece(square);
      return Boolean(piece && piece.color === status.turn);
    }

    handleSquareClick(square) {
      if (this.isAiThinking || this.pendingPromotion) return;
      const status = this.rules.getStatus();
      if (status.isGameOver) return;
      if (this.puzzleState.active && this.puzzleState.solved) return;
      if (this.prefs.mode === 'pvc' && !this.puzzleState.active && status.turn !== this.humanColor) {
        return;
      }

      const clickedPiece = this.rules.getPiece(square);

      // Deselect if clicking the same square
      if (this.selectedSquare === square) {
        this.selectedSquare = null;
        this.renderBoardOnly();
        return;
      }

      // Attempt move if a square is already selected
      if (this.selectedSquare) {
        if (this.rules.isMoveLegal(this.selectedSquare, square, 'q')) {
          this.attemptPlayerMove(this.selectedSquare, square);
          return;
        }
        // Switch selection if clicking another friendly piece
        if (clickedPiece && clickedPiece.color === status.turn) {
          this.selectedSquare = square;
          this.renderBoardOnly();
          return;
        }
        // Clicking an invalid square deselects
        this.selectedSquare = null;
        this.renderBoardOnly();
        return;
      }

      if (clickedPiece && clickedPiece.color === status.turn) {
        this.selectedSquare = square;
        this.renderBoardOnly();
      }
    }

    handleDropMove(fromSq, toSq) {
      if (fromSq === toSq) return;
      if (!this.canInteractWithSquare(fromSq)) return;
      if (!this.rules.isMoveLegal(fromSq, toSq, 'q')) {
        this.sound.playIllegal();
        return;
      }
      this.attemptPlayerMove(fromSq, toSq);
    }

    attemptPlayerMove(from, to) {
      if (this.rules.needsPromotion(from, to)) {
        const turn = this.rules.getTurn();
        this.pendingPromotion = { from: from, to: to };
        this.ui.showPromotionDialog(turn, (promoPiece) => {
          const pending = this.pendingPromotion;
          this.pendingPromotion = null;
          if (pending) {
            this.executeMove({ from: pending.from, to: pending.to, promotion: promoPiece });
          }
        });
        return;
      }
      this.executeMove({ from: from, to: to });
    }

    executeMove(moveInput, isEngineMove) {
      if (this.puzzleState.active) {
        return this._executePuzzleMove(moveInput);
      }

      const res = this.rules.makeMove(moveInput);
      if (!res.ok) {
        this.sound.playIllegal();
        this.ui.setToast(res.error || 'Illegal move', 'error');
        return false;
      }

      this.selectedSquare = null;
      this.hintMove = null;
      this.reviewData = null;
      this._hideReviewSummary();

      const status = this.rules.getStatus();
      this.sound.playMove(res.move, status);

      // Manage chess clock
      if (this.clock.isEnabled()) {
        if (status.isGameOver) {
          this.clock.stop();
        } else if (this.rules.getHistory().length === 1) {
          this.clock.start(status.turn);
        } else {
          this.clock.switchTurn(status.turn, true);
        }
      }

      // Optional auto-flip in local PvP
      if (this.prefs.mode === 'pvp' && this.prefs.autoFlipPvp && !status.isGameOver) {
        this.flipped = status.turn === 'b';
      }

      this._persistSnapshot();
      this.renderAll();

      if (status.isGameOver) {
        this._handleGameOver(status);
      } else if (!isEngineMove) {
        this._maybeTriggerAiMove();
      }

      return true;
    }

    _maybeTriggerAiMove() {
      if (this.puzzleState.active) return;
      if (this.prefs.mode !== 'pvc') return;
      const status = this.rules.getStatus();
      if (status.isGameOver || status.turn === this.humanColor) return;

      const token = ++this.aiToken;
      this.isAiThinking = true;
      this.ui.setToast('Computer is thinking...');
      this.renderBoardOnly();

      setTimeout(async () => {
        if (token !== this.aiToken) return;
        const fen = this.rules.getFen();
        const useStockfish = this.prefs.aiEngine === 'stockfish' && this.sfClient.getStatus().available;
        let chosen = null;
        let infoLabel = '';

        if (useStockfish) {
          const sfPreset = STOCKFISH_PRESETS[this.prefs.aiDifficulty] || STOCKFISH_PRESETS.casual;
          const sfRes = await this.sfClient.analyzePosition(fen, sfPreset);
          if (token !== this.aiToken) return;
          if (sfRes && sfRes.bestMoveUci) {
            chosen = {
              from: sfRes.bestMoveUci.slice(0, 2),
              to: sfRes.bestMoveUci.slice(2, 4),
              promotion: sfRes.bestMoveUci[4] || undefined
            };
            infoLabel = 'Stockfish (depth ' + sfRes.depth + ') played ' + sfRes.bestMoveUci;
          }
        }

        if (!chosen) {
          const aiRes = EduAI.chooseBestMove(fen, { difficulty: this.prefs.aiDifficulty });
          if (token !== this.aiToken) return;
          if (aiRes && aiRes.move) {
            chosen = {
              from: aiRes.move.from,
              to: aiRes.move.to,
              promotion: aiRes.move.promotion
            };
            infoLabel = 'Minimax AI (depth ' + aiRes.depthReached + ', ' + aiRes.nodes + ' nodes in ' + aiRes.elapsedMs + 'ms) played ' + aiRes.move.san;
          }
        }

        this.isAiThinking = false;
        if (chosen) {
          this.executeMove(chosen, true);
          if (!this.rules.getStatus().isGameOver) {
            this.ui.setToast(infoLabel);
          }
        } else {
          this.renderAll();
        }
      }, 60);
    }

    handleUndo() {
      if (this.puzzleState.active || this.isAiThinking) return;
      if (!this.rules.canUndo()) return;
      this.aiToken++;
      this.ui.hideResultDialog();

      let plies = 1;
      if (this.prefs.mode === 'pvc') {
        const turn = this.rules.getTurn();
        if (turn === this.humanColor && this.rules.getHistory().length >= 2) {
          plies = 2;
        }
      }

      this.rules.undo(plies);
      this.selectedSquare = null;
      this.hintMove = null;
      this.reviewData = null;
      this.resultRecorded = false;
      this._hideReviewSummary();
      this._persistSnapshot();
      this.renderAll();
    }

    handleRedo() {
      if (this.puzzleState.active || this.isAiThinking) return;
      if (!this.rules.canRedo()) return;

      const plies = (this.prefs.mode === 'pvc') ? 2 : 1;
      this.rules.redo(plies);
      this.selectedSquare = null;
      this.hintMove = null;
      this._persistSnapshot();
      this.renderAll();
      this._maybeTriggerAiMove();
    }

    toggleClockPause() {
      if (!this.clock.isEnabled()) {
        this.ui.setToast('Select a timed control to use the chess clock.');
        return;
      }
      const btn = document.getElementById('btn-clock-pause');
      const state = this.clock.getTimes();
      if (state.running) {
        this.clock.pause();
        if (btn) btn.textContent = '▶ Resume';
        this.ui.setToast('Clock paused.');
      } else if (state.activeColor) {
        this.clock.resume();
        if (btn) btn.textContent = '⏸ Pause';
        this.ui.setToast('Clock resumed.');
      }
    }

    handleClockFlag(flaggedColor) {
      const winner = flaggedColor === 'w' ? 'b' : 'w';
      this.rules.setExternalResult('timeout', winner);
      const status = this.rules.getStatus();
      this.sound.playGameOver(true);
      this.renderAll();
      this._handleGameOver(status);
    }

    handleAgreeDraw() {
      if (this.puzzleState.active) return;
      const status = this.rules.getStatus();
      if (status.isGameOver) return;
      this.clock.stop();
      this.rules.setExternalResult('agreement', null);
      const updated = this.rules.getStatus();
      this.sound.playGameOver(false);
      this.renderAll();
      this._handleGameOver(updated);
    }

    handleResign() {
      if (this.puzzleState.active) return;
      const status = this.rules.getStatus();
      if (status.isGameOver) return;
      this.aiToken++;
      this.isAiThinking = false;
      this.clock.stop();

      const loser = this.prefs.mode === 'pvc' ? this.humanColor : status.turn;
      const winner = loser === 'w' ? 'b' : 'w';
      this.rules.setExternalResult('resignation', winner);
      const updated = this.rules.getStatus();
      this.sound.playGameOver(true);
      this.renderAll();
      this._handleGameOver(updated);
    }

    _handleGameOver(status) {
      this.clock.stop();
      this.storage.saveActiveSnapshot(null);

      if (!this.resultRecorded && !this.puzzleState.active) {
        this.resultRecorded = true;
        if (this.prefs.mode === 'pvc') {
          const outcome = status.winner === null
            ? 'draw'
            : (status.winner === this.humanColor ? 'win' : 'loss');
          this.storage.recordGameResult(outcome, true);
        } else {
          const outcome = status.winner === null ? 'draw' : 'win';
          this.storage.recordGameResult(outcome, false);
        }
        this.ui.renderStatsAndProfile(this.storage.getProfile(), this.storage.getStats());
      }

      const opening = OpeningsMod.identifyOpening(this.rules.getHistory().map((m) => m.san));
      const meta = opening.name + ' · ' + this.rules.getHistory().length + ' plies';
      this.ui.showResultDialog(status, meta);
    }

    // --- Analysis, Hints, FEN, PGN, Review ---

    _getTerminalEval(fen, source) {
      const probe = new RulesMod.Chess(fen);
      if (probe.isCheckmate()) {
        const whiteMated = probe.turn() === 'w';
        return {
          cp: whiteMated ? -10000 : 10000,
          mate: whiteMated ? -1 : 1,
          bestMoveUci: null,
          depth: 0,
          pv: '',
          source: source
        };
      }
      if (probe.isDraw()) {
        return { cp: 0, mate: null, bestMoveUci: null, depth: 0, pv: '', source: source };
      }
      return null;
    }

    async _updateEvalAsync() {
      if (this.puzzleState.active) return;
      const token = ++this.evalToken;
      const fen = this.rules.getFen();
      const useSf = this.sfClient.getStatus().available;

      const terminal = this._getTerminalEval(fen, useSf ? 'stockfish' : 'educational');
      if (terminal) {
        this.ui.renderEvaluationBar(terminal);
        return;
      }

      if (useSf) {
        const sfRes = await this.sfClient.analyzePosition(fen, { depth: 10 });
        if (token !== this.evalToken || !sfRes) return;
        this.ui.renderEvaluationBar(sfRes);
        return;
      }

      const eduEval = EduAI.evaluatePosition(fen, 2);
      if (token !== this.evalToken) return;
      this.ui.renderEvaluationBar({
        cp: eduEval.cp,
        mate: null,
        source: 'educational'
      });
    }

    async analyzeCurrentPosition(showArrow) {
      const outEl = document.getElementById('analysis-output');
      if (outEl) outEl.textContent = 'Analyzing current position...';

      const fen = this.rules.getFen();
      let result = null;

      if (this.sfClient.getStatus().available) {
        const sf = await this.sfClient.analyzePosition(fen, { depth: 13 });
        if (sf && sf.bestMoveUci) {
          result = {
            from: sf.bestMoveUci.slice(0, 2),
            to: sf.bestMoveUci.slice(2, 4),
            cp: sf.cp,
            mate: sf.mate,
            depth: sf.depth,
            pv: sf.pv,
            source: 'Stockfish UCI'
          };
        }
      }

      if (!result) {
        const edu = EduAI.chooseBestMove(fen, { difficulty: 'intermediate' });
        if (edu && edu.move) {
          result = {
            from: edu.move.from,
            to: edu.move.to,
            cp: edu.scoreCp,
            mate: null,
            depth: edu.depthReached,
            pv: edu.move.san,
            source: 'Educational Minimax (Stockfish unavailable)'
          };
        }
      }

      if (!result) {
        if (outEl) outEl.textContent = 'No legal moves available in this position.';
        return;
      }

      this.ui.renderEvaluationBar({
        cp: result.cp,
        mate: result.mate,
        source: result.source.indexOf('Stockfish') === 0 ? 'stockfish' : 'educational'
      });

      if (showArrow) {
        this.hintMove = { from: result.from, to: result.to };
        this.renderBoardOnly();
      }

      if (outEl) {
        const evalStr = SFMod.formatEvalLabel({ cp: result.cp, mate: result.mate });
        outEl.innerHTML =
          '<div><strong>Engine:</strong> ' + result.source + ' (Depth ' + result.depth + ')</div>' +
          '<div><strong>Evaluation:</strong> ' + evalStr + ' &nbsp;|&nbsp; <strong>Best Move:</strong> ' + result.from + ' → ' + result.to + '</div>' +
          '<div><strong>Line:</strong> <code>' + (result.pv || (result.from + result.to)) + '</code></div>';
      }
    }

    async showBestMoveHint() {
      await this.analyzeCurrentPosition(true);
      if (this.hintMove) {
        this.ui.setToast('Hint: consider ' + this.hintMove.from + ' → ' + this.hintMove.to, 'success');
      }
    }

    async runGameReview() {
      const history = this.rules.getHistory();
      const outEl = document.getElementById('analysis-output');
      if (history.length === 0) {
        this.ui.setToast('Play or import moves before running Game Review.', 'error');
        return;
      }

      const useSf = this.sfClient.getStatus().available;
      if (outEl) {
        outEl.textContent = 'Running ' + (useSf ? 'Stockfish' : 'Educational Depth-2') + ' move-by-move review (0/' + history.length + ')...';
      }

      const evaluator = async (fen) => {
        const terminal = this._getTerminalEval(fen, useSf ? 'stockfish' : 'educational');
        if (terminal) return terminal;
        if (useSf) {
          const sf = await this.sfClient.analyzePosition(fen, { depth: 9 });
          if (sf) return sf;
        }
        const edu = EduAI.evaluatePosition(fen, 2);
        return {
          cp: edu.cp,
          mate: null,
          bestMoveUci: edu.bestMove ? (edu.bestMove.from + edu.bestMove.to) : null,
          source: 'educational'
        };
      };

      const review = await SFMod.analyzeGameMoves(history, evaluator, (done, total) => {
        if (outEl) {
          outEl.textContent = 'Analyzing game moves (' + done + '/' + total + ')...';
        }
      });

      this.reviewData = review;
      this.ui.renderMoveHistory(history, this.reviewData);

      const summarySection = document.getElementById('review-summary-section');
      const summaryContent = document.getElementById('review-summary-content');
      if (summarySection && summaryContent) {
        summarySection.classList.remove('hidden');
        summaryContent.innerHTML =
          this._renderSideReview('White', review.whiteAccuracy, review.summary.w) +
          this._renderSideReview('Black', review.blackAccuracy, review.summary.b);
      }

      if (outEl) {
        outEl.innerHTML = '<strong>Game Review Complete</strong> (' +
          (useSf ? 'Stockfish UCI' : 'Educational Minimax Fallback') +
          '). Move badges (★, ?!, ?, ??) added to Move History.';
      }
    }

    _renderSideReview(label, accuracy, counts) {
      return '<div class="review-side-box">' +
        '<div><strong>' + label + '</strong> · ' + accuracy + '% Accuracy</div>' +
        '<div>★ Best: ' + counts.best + ' · ✓ Good: ' + (counts.excellent + counts.good) + '</div>' +
        '<div>?! Inacc: ' + counts.inaccuracy + ' · ? Mistake: ' + counts.mistake + ' · ?? Blunder: ' + counts.blunder + '</div>' +
      '</div>';
    }

    _hideReviewSummary() {
      const sec = document.getElementById('review-summary-section');
      if (sec) sec.classList.add('hidden');
    }

    handleLoadFen() {
      const input = document.getElementById('input-fen');
      const fen = input ? input.value.trim() : '';
      const res = this.rules.loadFen(fen);
      if (!res.ok) {
        this.ui.setToast('Invalid FEN: ' + res.error, 'error');
        return;
      }
      this.aiToken++;
      this.isAiThinking = false;
      this.puzzleState.active = false;
      this.initialCustomFen = fen;
      this.selectedSquare = null;
      this.hintMove = null;
      this.reviewData = null;
      this.resultRecorded = false;
      this.clock.configure(this.prefs.timeControl);
      this.ui.hideResultDialog();
      this._hideReviewSummary();
      this.renderAll();
      this.ui.setToast('Custom FEN position loaded.', 'success');
      this._maybeTriggerAiMove();
    }

    handleImportPgn() {
      const ta = document.getElementById('input-pgn');
      const pgn = ta ? ta.value.trim() : '';
      const res = this.rules.loadPgn(pgn);
      if (!res.ok) {
        this.ui.setToast('PGN import failed: ' + res.error, 'error');
        return;
      }
      this.aiToken++;
      this.isAiThinking = false;
      this.puzzleState.active = false;
      this.initialCustomFen = null;
      this.selectedSquare = null;
      this.hintMove = null;
      this.reviewData = null;
      this.resultRecorded = false;
      this.clock.configure(this.prefs.timeControl);
      this.ui.hideResultDialog();
      this._hideReviewSummary();
      this.renderAll();
      this.ui.setToast('PGN imported (' + this.rules.getHistory().length + ' plies).', 'success');
    }

    _pgnHeaders() {
      const profile = this.storage.getProfile();
      const status = this.rules.getStatus();
      let result = '*';
      if (status.isGameOver) {
        result = status.winner === 'w' ? '1-0' : (status.winner === 'b' ? '0-1' : '1/2-1/2');
      }
      return {
        Event: 'ChessGame-JS Pro Match',
        Date: new Date().toISOString().slice(0, 10),
        White: this.prefs.mode === 'pvc' && this.humanColor === 'b' ? 'Computer' : profile.name,
        Black: this.prefs.mode === 'pvc' && this.humanColor === 'w' ? 'Computer' : (this.prefs.mode === 'pvc' ? profile.name : 'Player 2'),
        Result: result
      };
    }

    downloadPgn() {
      const pgn = this.rules.exportPgn(this._pgnHeaders());
      const blob = new Blob([pgn], { type: 'application/x-chess-pgn' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'chessgame-' + new Date().toISOString().slice(0, 10) + '.pgn';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      this.ui.setToast('PGN downloaded.', 'success');
    }

    async copyText(text, msg) {
      try {
        if (navigator.clipboard && navigator.clipboard.writeText) {
          await navigator.clipboard.writeText(text);
          this.ui.setToast(msg, 'success');
          return;
        }
      } catch (_) {}
      this.ui.setToast('Copy ready in input box.');
    }

    // --- Puzzles & Daily Challenge ---

    startDailyPuzzle() {
      const daily = PuzzlesMod.getDailyPuzzle();
      const sel = document.getElementById('select-puzzle');
      if (sel) sel.value = daily.puzzle.id;
      this.startPuzzle(daily.puzzle.id, daily.dateKey);
    }

    startPuzzle(puzzleId, dailyDateKey) {
      const puzzle = PuzzlesMod.getPuzzleById(puzzleId);
      if (!puzzle) return;

      this.aiToken++;
      this.isAiThinking = false;
      this.clock.stop();
      this.selectedSquare = null;
      this.hintMove = null;
      this.reviewData = null;
      this.ui.hideResultDialog();

      this.rules.loadFen(puzzle.fen);
      this.puzzleState = {
        active: true,
        puzzle: puzzle,
        ply: 0,
        dailyDateKey: dailyDateKey || null,
        solved: false
      };

      const side = this.rules.getTurn();
      this.flipped = side === 'b';
      this.renderAll();
      this._updatePuzzleBox(
        '<strong>' + puzzle.title + '</strong> (' + puzzle.theme + ') — ' +
        (side === 'w' ? 'White' : 'Black') + ' to move.'
      );
      this.ui.setToast('Puzzle loaded: ' + puzzle.title);
    }

    _executePuzzleMove(moveInput) {
      const pz = this.puzzleState.puzzle;
      const expectedUci = pz.solution[this.puzzleState.ply];
      const playedUci = moveInput.from + moveInput.to + (moveInput.promotion || '');

      // Check legality first
      if (!this.rules.isMoveLegal(moveInput.from, moveInput.to, moveInput.promotion || 'q')) {
        this.sound.playIllegal();
        return false;
      }

      // Check if it matches solution (or delivers immediate checkmate on final move!)
      const res = this.rules.makeMove(moveInput);
      if (!res.ok) return false;

      const statusAfter = this.rules.getStatus();
      const matchesSolution = playedUci === expectedUci || statusAfter.isCheckmate;

      if (!matchesSolution) {
        this.rules.undo(1);
        this.selectedSquare = null;
        this.sound.playIllegal();
        this.renderBoardOnly();
        this._updatePuzzleBox('Not the strongest move. Try again or use <strong>Puzzle Hint</strong>.');
        return false;
      }

      this.selectedSquare = null;
      this.hintMove = null;
      this.sound.playMove(res.move, statusAfter);
      this.puzzleState.ply++;
      this.renderAll();

      if (this.puzzleState.ply >= pz.solution.length || statusAfter.isCheckmate) {
        this.puzzleState.solved = true;
        this.storage.recordPuzzleSolved(pz.id, this.puzzleState.dailyDateKey);
        this.ui.renderStatsAndProfile(this.storage.getProfile(), this.storage.getStats());
        this.sound.playGameOver(true);
        this._updatePuzzleBox('<strong>Solved!</strong> Well played — ' + pz.title + ' completed.');
        this.ui.setToast('Puzzle solved!', 'success');
        return true;
      }

      // Play forced opponent response
      const replyUci = pz.solution[this.puzzleState.ply];
      setTimeout(() => {
        if (!this.puzzleState.active) return;
        const replyMove = {
          from: replyUci.slice(0, 2),
          to: replyUci.slice(2, 4),
          promotion: replyUci[4] || undefined
        };
        const rRes = this.rules.makeMove(replyMove);
        if (rRes.ok) {
          this.puzzleState.ply++;
          this.sound.playMove(rRes.move, this.rules.getStatus());
          this.renderAll();
        }
      }, 320);

      return true;
    }

    showPuzzleHint() {
      if (!this.puzzleState.active || !this.puzzleState.puzzle) {
        this.ui.setToast('Load a puzzle first to see a puzzle hint.');
        return;
      }
      const uci = this.puzzleState.puzzle.solution[this.puzzleState.ply];
      if (uci) {
        this.hintMove = { from: uci.slice(0, 2), to: uci.slice(2, 4) };
        this.renderBoardOnly();
      }
      this._updatePuzzleBox('<strong>Hint:</strong> ' + this.puzzleState.puzzle.hint);
    }

    nextPuzzle() {
      const all = PuzzlesMod.getAllPuzzles();
      const curId = this.puzzleState.puzzle ? this.puzzleState.puzzle.id : null;
      const idx = all.findIndex((p) => p.id === curId);
      const next = all[(idx + 1) % all.length];
      const sel = document.getElementById('select-puzzle');
      if (sel) sel.value = next.id;
      this.startPuzzle(next.id, null);
    }

    _updatePuzzleBox(html) {
      const box = document.getElementById('puzzle-status-box');
      if (box) box.innerHTML = html;
    }

    // --- Saved Games & Snapshots ---

    saveCurrentGame() {
      const history = this.rules.getHistory();
      const opening = OpeningsMod.identifyOpening(history.map((m) => m.san));
      const status = this.rules.getStatus();
      const result = status.isGameOver
        ? (status.winner === 'w' ? '1-0' : (status.winner === 'b' ? '0-1' : '1/2-1/2'))
        : '*';

      this.storage.saveGame({
        title: opening.name,
        pgn: this.rules.exportPgn(this._pgnHeaders()),
        fen: this.rules.getFen(),
        opening: opening.eco + ' · ' + opening.name,
        result: result,
        mode: this.prefs.mode,
        moveCount: Math.ceil(history.length / 2)
      });

      this.renderLibrary();
      this.ui.setToast('Game saved to local library.', 'success');
    }

    loadSavedGame(id) {
      const found = this.storage.getSavedGames().find((g) => g.id === id);
      if (!found) return;

      const res = found.pgn ? this.rules.loadPgn(found.pgn) : this.rules.loadFen(found.fen);
      if (!res.ok) {
        this.ui.setToast('Failed to load saved game.', 'error');
        return;
      }
      this.puzzleState.active = false;
      this.selectedSquare = null;
      this.hintMove = null;
      this.reviewData = null;
      this.clock.configure(this.prefs.timeControl);
      this.renderAll();
      this.switchTab('game');
      this.ui.setToast('Loaded saved game: ' + found.title, 'success');
    }

    _persistSnapshot() {
      if (this.puzzleState.active) return;
      this.storage.saveActiveSnapshot({
        pgn: this.rules.exportPgn(this._pgnHeaders()),
        humanColor: this.humanColor,
        isPuzzle: false
      });
    }

    // --- Render Coordination ---

    renderBoardOnly() {
      const status = this.rules.getStatus();
      const legalMoves = this.selectedSquare ? this.rules.getLegalMoves(this.selectedSquare) : [];

      this.ui.renderBoard({
        matrix: this.rules.getBoardMatrix(),
        flipped: this.flipped,
        showCoordinates: this.prefs.showCoordinates,
        showLegalMoves: this.prefs.showLegalMoves,
        selectedSquare: this.selectedSquare,
        legalMoves: legalMoves,
        lastMove: this.rules.getLastMove(),
        checkedKingSquare: status.checkedKingSquare,
        hintMove: this.hintMove,
        interactive: !this.isAiThinking && !status.isGameOver,
        turn: status.turn
      });
    }

    renderLibrary() {
      this.ui.renderStatsAndProfile(this.storage.getProfile(), this.storage.getStats());
      this.ui.renderSavedGames(
        this.storage.getSavedGames(),
        (id) => this.loadSavedGame(id),
        (id) => {
          this.storage.deleteSavedGame(id);
          this.renderLibrary();
        }
      );
    }

    renderAll() {
      this._syncControlInputs();
      this.renderBoardOnly();

      const status = this.rules.getStatus();
      const history = this.rules.getHistory();
      const material = this.rules.getCapturedAndMaterial();
      const opening = OpeningsMod.identifyOpening(history.map((m) => m.san));
      const profile = this.storage.getProfile();

      const puzzleBanner = this.puzzleState.active
        ? ('Puzzle: ' + this.puzzleState.puzzle.title + ' (' + (status.turn === 'w' ? 'White' : 'Black') + ' to move)')
        : null;
      this.ui.renderTurnBanner(status, puzzleBanner);

      let whiteLabel = profile.name + ' (White)';
      let blackLabel = 'Player 2 (Black)';
      if (this.prefs.mode === 'pvc' && !this.puzzleState.active) {
        const aiLabel = this.prefs.aiEngine === 'stockfish' && this.sfClient.getStatus().available
          ? 'Stockfish'
          : 'Minimax AI';
        whiteLabel = this.humanColor === 'w' ? (profile.name + ' (White)') : (aiLabel + ' (White)');
        blackLabel = this.humanColor === 'b' ? (profile.name + ' (Black)') : (aiLabel + ' (Black)');
      }

      this.ui.renderPlayerCards({
        flipped: this.flipped,
        turn: status.turn,
        isGameOver: status.isGameOver,
        whiteLabel: whiteLabel,
        blackLabel: blackLabel,
        material: material
      });

      this.ui.renderClocks(this.clock.getTimes(), this.flipped);
      this.ui.renderMoveHistory(history, this.reviewData);
      this.ui.renderOpening(opening);

      const fenInput = document.getElementById('input-fen');
      if (fenInput) fenInput.value = this.rules.getFen();

      const pgnInput = document.getElementById('input-pgn');
      if (pgnInput) pgnInput.value = this.rules.exportPgn(this._pgnHeaders());

      const undoBtn = document.getElementById('btn-undo');
      const redoBtn = document.getElementById('btn-redo');
      if (undoBtn) undoBtn.disabled = this.puzzleState.active || !this.rules.canUndo();
      if (redoBtn) redoBtn.disabled = this.puzzleState.active || !this.rules.canRedo();

      this.renderLibrary();
      this._updateEvalAsync();
    }
  }

  document.addEventListener('DOMContentLoaded', function () {
    window.chessApp = new ChessApplication();
  });
})();
