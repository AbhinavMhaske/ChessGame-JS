/**
 * ChessRulesEngine: Complete FIDE rules wrapper powered by chess.js.
 * Separates game state, legal move validation, undo/redo, PGN/FEN, and draw detection
 * from the DOM rendering and UI controller layers.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    const chessMod = require('../vendor/chess.umd.js');
    module.exports = factory(chessMod.Chess, chessMod.validateFen);
  } else {
    root.ChessPlatform = root.ChessPlatform || {};
    root.ChessPlatform.Rules = factory(root.ChessJS.Chess, root.ChessJS.validateFen);
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function (Chess, validateFen) {
  'use strict';

  const PIECE_VALUES = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
  const STARTING_COUNTS = { p: 8, n: 2, b: 2, r: 2, q: 1, k: 1 };
  const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];

  /**
   * Convert algebraic square (e.g. 'e2') to legacy 'x_y' id (e.g. '5_2').
   */
  function algebraicToGridId(square) {
    if (!square || square.length !== 2) return '';
    const fileIdx = FILES.indexOf(square[0].toLowerCase()) + 1;
    const rank = parseInt(square[1], 10);
    if (fileIdx < 1 || fileIdx > 8 || Number.isNaN(rank) || rank < 1 || rank > 8) return '';
    return fileIdx + '_' + rank;
  }

  /**
   * Convert legacy 'x_y' id (e.g. '5_2') to algebraic square (e.g. 'e2').
   */
  function gridIdToAlgebraic(gridId) {
    if (!gridId || typeof gridId !== 'string') return '';
    const parts = gridId.split('_');
    if (parts.length !== 2) return '';
    const x = parseInt(parts[0], 10);
    const y = parseInt(parts[1], 10);
    if (x < 1 || x > 8 || y < 1 || y > 8) return '';
    return FILES[x - 1] + String(y);
  }

  class ChessRulesEngine {
    constructor(fen) {
      this._chess = new Chess();
      this._redoStack = [];
      this._externalResult = null;
      this._initialFen = this._chess.fen();
      if (fen) {
        this.loadFen(fen);
      }
    }

    /** Reset to standard starting position. */
    reset() {
      this._chess.reset();
      this._redoStack = [];
      this._externalResult = null;
      this._initialFen = this._chess.fen();
    }

    /** Load a FEN string; returns { ok, error }. */
    loadFen(fen) {
      const check = validateFen(fen);
      if (!check.ok) {
        return { ok: false, error: check.error || 'Invalid FEN string' };
      }
      try {
        this._chess.load(fen);
        this._redoStack = [];
        this._externalResult = null;
        this._initialFen = this._chess.fen();
        return { ok: true };
      } catch (err) {
        return { ok: false, error: err && err.message ? err.message : 'Failed to load FEN' };
      }
    }

    /** Validate a FEN string without mutating active state. */
    validateFen(fen) {
      return validateFen(fen);
    }

    /** Load a PGN string; returns { ok, error }. */
    loadPgn(pgn) {
      if (!pgn || typeof pgn !== 'string' || !pgn.trim()) {
        return { ok: false, error: 'PGN input is empty' };
      }
      const probe = new Chess();
      try {
        probe.loadPgn(pgn);
      } catch (err) {
        return { ok: false, error: err && err.message ? err.message : 'Invalid PGN format' };
      }
      this._chess = probe;
      this._redoStack = [];
      this._externalResult = null;
      this._initialFen = new Chess().fen();
      return { ok: true };
    }

    /** Export current game as PGN with optional metadata headers. */
    exportPgn(headers) {
      if (headers && typeof headers === 'object') {
        Object.keys(headers).forEach((key) => {
          if (headers[key] !== undefined && headers[key] !== null) {
            this._chess.setHeader(key, String(headers[key]));
          }
        });
      }
      return this._chess.pgn();
    }

    getFen() {
      return this._chess.fen();
    }

    getTurn() {
      return this._chess.turn();
    }

    getPiece(square) {
      return this._chess.get(square) || null;
    }

    /** Return 8x8 board matrix (rank 8 down to rank 1, file a to h). */
    getBoardMatrix() {
      return this._chess.board();
    }

    /** Return verbose legal moves for a given square or all squares. */
    getLegalMoves(square) {
      if (this._externalResult) return [];
      const opts = square ? { square: square, verbose: true } : { verbose: true };
      return this._chess.moves(opts);
    }

    /** Check whether moving from -> to requires a pawn promotion choice. */
    needsPromotion(from, to) {
      const legal = this.getLegalMoves(from);
      return legal.some((m) => m.to === to && typeof m.promotion === 'string');
    }

    /** Check if a specific move is legal. */
    isMoveLegal(from, to, promotion) {
      const legal = this.getLegalMoves(from);
      return legal.some((m) => {
        if (m.to !== to) return false;
        if (!m.promotion) return true;
        return m.promotion === (promotion || 'q');
      });
    }

    /** Execute a move; returns { ok, move, error }. */
    makeMove(moveInput) {
      if (this._externalResult) {
        return { ok: false, error: 'Game has already ended' };
      }
      try {
        const moveObj = this._chess.move(moveInput);
        if (!moveObj) {
          return { ok: false, error: 'Illegal move' };
        }
        this._redoStack = [];
        return { ok: true, move: this._enrichMove(moveObj) };
      } catch (err) {
        return { ok: false, error: err && err.message ? err.message : 'Illegal move' };
      }
    }

    /** Undo last ply (or N plies); returns array of undone moves. */
    undo(plies) {
      const count = typeof plies === 'number' && plies > 0 ? plies : 1;
      const undone = [];
      for (let i = 0; i < count; i++) {
        const mv = this._chess.undo();
        if (!mv) break;
        this._externalResult = null;
        this._redoStack.push({
          from: mv.from,
          to: mv.to,
          promotion: mv.promotion
        });
        undone.push(this._enrichMove(mv));
      }
      return undone;
    }

    /** Redo previously undone ply (or N plies); returns array of re-applied moves. */
    redo(plies) {
      const count = typeof plies === 'number' && plies > 0 ? plies : 1;
      const redone = [];
      for (let i = 0; i < count; i++) {
        if (this._redoStack.length === 0) break;
        const next = this._redoStack.pop();
        const mv = this._chess.move(next);
        if (!mv) break;
        redone.push(this._enrichMove(mv));
      }
      return redone;
    }

    canUndo() {
      return this._chess.history().length > 0;
    }

    canRedo() {
      return this._redoStack.length > 0;
    }

    /** End the game externally (resignation, timeout, agreed draw). */
    setExternalResult(type, winner) {
      this._externalResult = {
        type: type,
        winner: winner || null
      };
    }

    /** Return enriched move history from start of game. */
    getHistory() {
      return this._chess.history({ verbose: true }).map((m, idx) => this._enrichMove(m, idx + 1));
    }

    /** Return the last move played, or null. */
    getLastMove() {
      const hist = this._chess.history({ verbose: true });
      if (hist.length === 0) return null;
      return this._enrichMove(hist[hist.length - 1], hist.length);
    }

    /** Locate king square for given color ('w' or 'b'). */
    findKingSquare(color) {
      const squares = this._chess.findPiece({ type: 'k', color: color });
      return squares.length > 0 ? squares[0] : null;
    }

    /** Compute captured pieces and material advantage from current board state. */
    getCapturedAndMaterial() {
      const history = this._chess.history({ verbose: true });
      const capturedByWhite = [];
      const capturedByBlack = [];

      if (history.length > 0 && this._initialFen === new Chess().fen()) {
        history.forEach((mv) => {
          if (!mv.captured) return;
          if (mv.color === 'w') {
            capturedByWhite.push(mv.captured);
          } else {
            capturedByBlack.push(mv.captured);
          }
        });
      } else {
        const counts = { w: { p: 0, n: 0, b: 0, r: 0, q: 0, k: 0 }, b: { p: 0, n: 0, b: 0, r: 0, q: 0, k: 0 } };
        const board = this._chess.board();
        for (let r = 0; r < 8; r++) {
          for (let c = 0; c < 8; c++) {
            const sq = board[r][c];
            if (sq) counts[sq.color][sq.type]++;
          }
        }
        ['q', 'r', 'b', 'n', 'p'].forEach((type) => {
          const missingBlack = Math.max(0, STARTING_COUNTS[type] - counts.b[type]);
          const missingWhite = Math.max(0, STARTING_COUNTS[type] - counts.w[type]);
          for (let i = 0; i < missingBlack; i++) capturedByWhite.push(type);
          for (let i = 0; i < missingWhite; i++) capturedByBlack.push(type);
        });
      }

      const sortOrder = { q: 1, r: 2, b: 3, n: 4, p: 5 };
      capturedByWhite.sort((a, b) => sortOrder[a] - sortOrder[b]);
      capturedByBlack.sort((a, b) => sortOrder[a] - sortOrder[b]);

      let whiteMat = 0;
      let blackMat = 0;
      const board = this._chess.board();
      for (let r = 0; r < 8; r++) {
        for (let c = 0; c < 8; c++) {
          const sq = board[r][c];
          if (!sq) continue;
          if (sq.color === 'w') whiteMat += PIECE_VALUES[sq.type];
          else blackMat += PIECE_VALUES[sq.type];
        }
      }

      return {
        capturedByWhite: capturedByWhite,
        capturedByBlack: capturedByBlack,
        whiteMaterial: whiteMat,
        blackMaterial: blackMat,
        advantage: whiteMat - blackMat
      };
    }

    /** Comprehensive game status snapshot. */
    getStatus() {
      const turn = this._chess.turn();
      const isCheck = this._chess.isCheck();
      const isCheckmate = this._chess.isCheckmate();
      const isStalemate = this._chess.isStalemate();
      const isInsufficient = this._chess.isInsufficientMaterial();
      const isThreefold = this._chess.isThreefoldRepetition();
      const isFiftyMove = this._chess.isDrawByFiftyMoves();
      const isDraw = !isCheckmate && (isStalemate || isInsufficient || isThreefold || isFiftyMove || this._chess.isDraw());

      let drawReason = null;
      if (isStalemate) drawReason = 'stalemate';
      else if (isInsufficient) drawReason = 'insufficient_material';
      else if (isThreefold) drawReason = 'threefold_repetition';
      else if (isFiftyMove) drawReason = 'fifty_move_rule';
      else if (isDraw) drawReason = 'draw';

      let winner = null;
      let termination = null;
      let isGameOver = this._chess.isGameOver();

      if (isCheckmate) {
        winner = turn === 'w' ? 'b' : 'w';
        termination = 'checkmate';
      } else if (isDraw) {
        termination = drawReason;
      }

      if (this._externalResult) {
        isGameOver = true;
        termination = this._externalResult.type;
        winner = this._externalResult.winner;
        if (termination === 'agreement') {
          drawReason = 'agreement';
        }
      }

      const fenParts = this._chess.fen().split(' ');

      return {
        turn: turn,
        isCheck: isCheck,
        isCheckmate: isCheckmate,
        isStalemate: isStalemate,
        isInsufficientMaterial: isInsufficient,
        isThreefoldRepetition: isThreefold,
        isFiftyMoveRule: isFiftyMove,
        isDraw: isDraw || (this._externalResult && this._externalResult.type === 'agreement'),
        drawReason: drawReason,
        isGameOver: isGameOver,
        winner: winner,
        termination: termination,
        checkedKingSquare: isCheck ? this.findKingSquare(turn) : null,
        halfMoveClock: parseInt(fenParts[4], 10) || 0,
        fullMoveNumber: parseInt(fenParts[5], 10) || 1,
        castlingRights: fenParts[2] || '-',
        epSquare: fenParts[3] || '-'
      };
    }

    /** Create an isolated chess.js instance from current FEN for AI / analysis. */
    cloneChess() {
      return new Chess(this._chess.fen());
    }

    /** Run perft node count for verification tests. */
    perft(depth) {
      return this._chess.perft(depth);
    }

    _enrichMove(mv, ply) {
      return {
        ply: ply || null,
        color: mv.color,
        from: mv.from,
        to: mv.to,
        piece: mv.piece,
        captured: mv.captured || null,
        promotion: mv.promotion || null,
        san: mv.san,
        lan: mv.lan,
        before: mv.before,
        after: mv.after,
        isCapture: typeof mv.isCapture === 'function' ? mv.isCapture() : Boolean(mv.captured),
        isPromotion: typeof mv.isPromotion === 'function' ? mv.isPromotion() : Boolean(mv.promotion),
        isEnPassant: typeof mv.isEnPassant === 'function' ? mv.isEnPassant() : (mv.flags && mv.flags.indexOf('e') !== -1),
        isKingsideCastle: typeof mv.isKingsideCastle === 'function' ? mv.isKingsideCastle() : (mv.flags && mv.flags.indexOf('k') !== -1),
        isQueensideCastle: typeof mv.isQueensideCastle === 'function' ? mv.isQueensideCastle() : (mv.flags && mv.flags.indexOf('q') !== -1)
      };
    }
  }

  return {
    ChessRulesEngine: ChessRulesEngine,
    Chess: Chess,
    validateFen: validateFen,
    algebraicToGridId: algebraicToGridId,
    gridIdToAlgebraic: gridIdToAlgebraic,
    PIECE_VALUES: PIECE_VALUES
  };
});
