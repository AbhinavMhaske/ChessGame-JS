/**
 * Educational Minimax Chess AI with Alpha-Beta Pruning, Iterative Deepening,
 * Quiescence Capture Search, MVV-LVA Move Ordering, and Piece-Square Tables.
 * Clearly distinct from the optional Stockfish UCI engine.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    const chessMod = require('../vendor/chess.umd.js');
    module.exports = factory(chessMod.Chess);
  } else {
    root.ChessPlatform = root.ChessPlatform || {};
    root.ChessPlatform.EducationalAI = factory(root.ChessJS.Chess);
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function (Chess) {
  'use strict';

  const PIECE_VALUES = {
    p: 100,
    n: 320,
    b: 330,
    r: 500,
    q: 900,
    k: 20000
  };

  const MATE_SCORE = 100000;

  // Piece-Square Tables from White's perspective (rank 8 at index 0 -> rank 1 at index 7).
  const PST = {
    p: [
      [0,  0,  0,  0,  0,  0,  0,  0],
      [50, 50, 50, 50, 50, 50, 50, 50],
      [10, 10, 20, 30, 30, 20, 10, 10],
      [5,  5, 10, 25, 25, 10,  5,  5],
      [0,  0,  0, 20, 20,  0,  0,  0],
      [5, -5,-10,  0,  0,-10, -5,  5],
      [5, 10, 10,-20,-20, 10, 10,  5],
      [0,  0,  0,  0,  0,  0,  0,  0]
    ],
    n: [
      [-50,-40,-30,-30,-30,-30,-40,-50],
      [-40,-20,  0,  0,  0,  0,-20,-40],
      [-30,  0, 10, 15, 15, 10,  0,-30],
      [-30,  5, 15, 20, 20, 15,  5,-30],
      [-30,  0, 15, 20, 20, 15,  0,-30],
      [-30,  5, 10, 15, 15, 10,  5,-30],
      [-40,-20,  0,  5,  5,  0,-20,-40],
      [-50,-40,-30,-30,-30,-30,-40,-50]
    ],
    b: [
      [-20,-10,-10,-10,-10,-10,-10,-20],
      [-10,  0,  0,  0,  0,  0,  0,-10],
      [-10,  0,  5, 10, 10,  5,  0,-10],
      [-10,  5,  5, 10, 10,  5,  5,-10],
      [-10,  0, 10, 10, 10, 10,  0,-10],
      [-10, 10, 10, 10, 10, 10, 10,-10],
      [-10,  5,  0,  0,  0,  0,  5,-10],
      [-20,-10,-10,-10,-10,-10,-10,-20]
    ],
    r: [
      [0,  0,  0,  0,  0,  0,  0,  0],
      [5, 10, 10, 10, 10, 10, 10,  5],
      [-5,  0,  0,  0,  0,  0,  0, -5],
      [-5,  0,  0,  0,  0,  0,  0, -5],
      [-5,  0,  0,  0,  0,  0,  0, -5],
      [-5,  0,  0,  0,  0,  0,  0, -5],
      [-5,  0,  0,  0,  0,  0,  0, -5],
      [0,  0,  0,  5,  5,  0,  0,  0]
    ],
    q: [
      [-20,-10,-10, -5, -5,-10,-10,-20],
      [-10,  0,  0,  0,  0,  0,  0,-10],
      [-10,  0,  5,  5,  5,  5,  0,-10],
      [-5,  0,  5,  5,  5,  5,  0, -5],
      [0,  0,  5,  5,  5,  5,  0, -5],
      [-10,  5,  5,  5,  5,  5,  0,-10],
      [-10,  0,  5,  0,  0,  0,  0,-10],
      [-20,-10,-10, -5, -5,-10,-10,-20]
    ],
    kMid: [
      [-30,-40,-40,-50,-50,-40,-40,-30],
      [-30,-40,-40,-50,-50,-40,-40,-30],
      [-30,-40,-40,-50,-50,-40,-40,-30],
      [-30,-40,-40,-50,-50,-40,-40,-30],
      [-20,-30,-30,-40,-40,-30,-30,-20],
      [-10,-20,-20,-20,-20,-20,-20,-10],
      [20, 20,  0,  0,  0,  0, 20, 20],
      [20, 30, 10,  0,  0, 10, 30, 20]
    ],
    kEnd: [
      [-50,-40,-30,-20,-20,-30,-40,-50],
      [-30,-20,-10,  0,  0,-10,-20,-30],
      [-30,-10, 20, 30, 30, 20,-10,-30],
      [-30,-10, 30, 40, 40, 30,-10,-30],
      [-30,-10, 30, 40, 40, 30,-10,-30],
      [-30,-10, 20, 30, 30, 20,-10,-30],
      [-30,-30,  0,  0,  0,  0,-30,-30],
      [-50,-30,-30,-30,-30,-30,-30,-50]
    ]
  };

  const DIFFICULTY_PRESETS = {
    beginner: {
      id: 'beginner',
      label: 'Beginner (Minimax Depth 1)',
      depth: 1,
      timeLimitMs: 400,
      quiescenceDepth: 0,
      randomnessCp: 65
    },
    casual: {
      id: 'casual',
      label: 'Casual (Minimax Depth 2)',
      depth: 2,
      timeLimitMs: 800,
      quiescenceDepth: 1,
      randomnessCp: 15
    },
    intermediate: {
      id: 'intermediate',
      label: 'Intermediate (Alpha-Beta Depth 3)',
      depth: 3,
      timeLimitMs: 1800,
      quiescenceDepth: 2,
      randomnessCp: 0
    },
    advanced: {
      id: 'advanced',
      label: 'Advanced (Alpha-Beta Depth 4)',
      depth: 4,
      timeLimitMs: 3000,
      quiescenceDepth: 2,
      randomnessCp: 0
    }
  };

  /**
   * Static board evaluation from White's perspective in centipawns (+ = White better).
   */
  function evaluateBoard(chess) {
    if (chess.isCheckmate()) {
      return chess.turn() === 'w' ? -MATE_SCORE : MATE_SCORE;
    }
    if (chess.isDraw() || chess.isStalemate() || chess.isInsufficientMaterial() || chess.isThreefoldRepetition()) {
      return 0;
    }

    const board = chess.board();
    let totalNonKingMaterial = 0;
    let whiteBishops = 0;
    let blackBishops = 0;
    let score = 0;

    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 8; c++) {
        const piece = board[r][c];
        if (!piece) continue;
        const val = PIECE_VALUES[piece.type];
        if (piece.type !== 'k') {
          totalNonKingMaterial += val;
        }
        if (piece.type === 'b') {
          if (piece.color === 'w') whiteBishops++;
          else blackBishops++;
        }
      }
    }

    const isEndgame = totalNonKingMaterial <= 2600;

    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 8; c++) {
        const piece = board[r][c];
        if (!piece) continue;

        const baseVal = PIECE_VALUES[piece.type];
        const tableRow = piece.color === 'w' ? r : 7 - r;
        let pstVal = 0;

        if (piece.type === 'k') {
          pstVal = (isEndgame ? PST.kEnd : PST.kMid)[tableRow][c];
        } else {
          pstVal = PST[piece.type][tableRow][c];
        }

        const signed = piece.color === 'w' ? 1 : -1;
        score += signed * (baseVal + pstVal);
      }
    }

    // Bishop pair bonus
    if (whiteBishops >= 2) score += 30;
    if (blackBishops >= 2) score -= 30;

    // Slight tempo bonus for side to move
    score += chess.turn() === 'w' ? 10 : -10;

    return score;
  }

  /**
   * Score move heuristically for Alpha-Beta move ordering (MVV-LVA, promotions, checks).
   */
  function scoreMoveForOrdering(mv, preferredSan) {
    if (preferredSan && mv.san === preferredSan) return 100000;
    let score = 0;
    if (mv.captured) {
      score += 10 * PIECE_VALUES[mv.captured] - PIECE_VALUES[mv.piece];
    }
    if (mv.promotion) {
      score += PIECE_VALUES[mv.promotion] + 500;
    }
    if (mv.san && mv.san.indexOf('+') !== -1) {
      score += 45;
    }
    if (mv.flags && (mv.flags.indexOf('k') !== -1 || mv.flags.indexOf('q') !== -1)) {
      score += 40;
    }
    return score;
  }

  function orderMoves(moves, preferredSan) {
    return moves.slice().sort(function (a, b) {
      return scoreMoveForOrdering(b, preferredSan) - scoreMoveForOrdering(a, preferredSan);
    });
  }

  /**
   * Quiescence search over captures to reduce horizon effect.
   */
  function quiescence(chess, alpha, beta, maximizing, qDepth, state) {
    state.nodes++;
    if ((state.nodes & 255) === 0 && Date.now() >= state.deadline) {
      state.aborted = true;
      return evaluateBoard(chess);
    }

    const standPat = evaluateBoard(chess);
    if (qDepth <= 0 || chess.isGameOver()) {
      return standPat;
    }

    if (maximizing) {
      let best = standPat;
      if (best >= beta) return best;
      if (best > alpha) alpha = best;

      const captures = orderMoves(
        chess.moves({ verbose: true }).filter(function (m) {
          return Boolean(m.captured || m.promotion);
        })
      );

      for (let i = 0; i < captures.length; i++) {
        chess.move(captures[i]);
        const score = quiescence(chess, alpha, beta, false, qDepth - 1, state);
        chess.undo();
        if (state.aborted) return best;
        if (score > best) best = score;
        if (score > alpha) alpha = score;
        if (alpha >= beta) return best;
      }
      return best;
    } else {
      let best = standPat;
      if (best <= alpha) return best;
      if (best < beta) beta = best;

      const captures = orderMoves(
        chess.moves({ verbose: true }).filter(function (m) {
          return Boolean(m.captured || m.promotion);
        })
      );

      for (let i = 0; i < captures.length; i++) {
        chess.move(captures[i]);
        const score = quiescence(chess, alpha, beta, true, qDepth - 1, state);
        chess.undo();
        if (state.aborted) return best;
        if (score < best) best = score;
        if (score < beta) beta = score;
        if (beta <= alpha) return best;
      }
      return best;
    }
  }

  /**
   * Minimax with Alpha-Beta pruning and terminal mate-distance bonus.
   */
  function alphabeta(chess, depth, plyFromRoot, alpha, beta, maximizing, qDepth, state) {
    state.nodes++;
    if ((state.nodes & 255) === 0 && Date.now() >= state.deadline) {
      state.aborted = true;
      return 0;
    }

    if (chess.isCheckmate()) {
      return maximizing ? -(MATE_SCORE - plyFromRoot) : (MATE_SCORE - plyFromRoot);
    }
    if (chess.isDraw() || chess.isStalemate() || chess.isInsufficientMaterial() || chess.isThreefoldRepetition()) {
      return 0;
    }
    if (depth <= 0) {
      return qDepth > 0
        ? quiescence(chess, alpha, beta, maximizing, qDepth, state)
        : evaluateBoard(chess);
    }

    const moves = orderMoves(chess.moves({ verbose: true }));
    if (moves.length === 0) return evaluateBoard(chess);

    if (maximizing) {
      let maxEval = -Infinity;
      for (let i = 0; i < moves.length; i++) {
        chess.move(moves[i]);
        const val = alphabeta(chess, depth - 1, plyFromRoot + 1, alpha, beta, false, qDepth, state);
        chess.undo();
        if (state.aborted) return maxEval;
        if (val > maxEval) maxEval = val;
        if (val > alpha) alpha = val;
        if (beta <= alpha) break;
      }
      return maxEval;
    } else {
      let minEval = Infinity;
      for (let i = 0; i < moves.length; i++) {
        chess.move(moves[i]);
        const val = alphabeta(chess, depth - 1, plyFromRoot + 1, alpha, beta, true, qDepth, state);
        chess.undo();
        if (state.aborted) return minEval;
        if (val < minEval) minEval = val;
        if (val < beta) beta = val;
        if (beta <= alpha) break;
      }
      return minEval;
    }
  }

  /**
   * Compute the best move for the given FEN using Iterative Deepening Minimax + Alpha-Beta.
   * Returns { move, scoreCp, depthReached, nodes, elapsedMs, timedOut, source }.
   */
  function chooseBestMove(fen, options) {
    const opts = options || {};
    const preset = DIFFICULTY_PRESETS[opts.difficulty] || DIFFICULTY_PRESETS.casual;
    const maxDepth = Math.max(1, Math.min(6, opts.depth || preset.depth));
    const timeLimitMs = Math.max(100, opts.timeLimitMs || preset.timeLimitMs);
    const qDepth = opts.quiescenceDepth !== undefined ? opts.quiescenceDepth : preset.quiescenceDepth;
    const randomnessCp = opts.randomnessCp !== undefined ? opts.randomnessCp : preset.randomnessCp;

    const chess = new Chess(fen);
    const legalMoves = chess.moves({ verbose: true });
    if (legalMoves.length === 0) {
      return {
        move: null,
        scoreCp: evaluateBoard(chess),
        depthReached: 0,
        nodes: 1,
        elapsedMs: 0,
        timedOut: false,
        source: 'educational'
      };
    }

    const startTime = Date.now();
    const state = {
      nodes: 0,
      deadline: startTime + timeLimitMs,
      aborted: false
    };

    const maximizing = chess.turn() === 'w';
    let bestMove = legalMoves[0];
    let bestScore = maximizing ? -Infinity : Infinity;
    let depthReached = 0;
    let preferredSan = null;
    let rootEvaluations = [];

    for (let depth = 1; depth <= maxDepth; depth++) {
      const ordered = orderMoves(legalMoves, preferredSan);
      let iterBestMove = ordered[0];
      let iterBestScore = maximizing ? -Infinity : Infinity;
      const iterScores = [];

      let alpha = -Infinity;
      let beta = Infinity;

      for (let i = 0; i < ordered.length; i++) {
        const mv = ordered[i];
        chess.move(mv);
        const val = alphabeta(chess, depth - 1, 1, alpha, beta, !maximizing, qDepth, state);
        chess.undo();

        if (state.aborted) break;

        iterScores.push({ move: mv, score: val });
        if (maximizing) {
          if (val > iterBestScore) {
            iterBestScore = val;
            iterBestMove = mv;
          }
          if (val > alpha) alpha = val;
        } else {
          if (val < iterBestScore) {
            iterBestScore = val;
            iterBestMove = mv;
          }
          if (val < beta) beta = val;
        }
      }

      if (!state.aborted) {
        bestMove = iterBestMove;
        bestScore = iterBestScore;
        preferredSan = iterBestMove.san;
        depthReached = depth;
        rootEvaluations = iterScores;
      } else {
        break;
      }
    }

    // Optional beginner/casual controlled randomness within threshold (never skip forced mate)
    if (randomnessCp > 0 && Math.abs(bestScore) < MATE_SCORE - 100 && rootEvaluations.length > 1) {
      const nearBest = rootEvaluations.filter(function (entry) {
        return Math.abs(entry.score - bestScore) <= randomnessCp;
      });
      if (nearBest.length > 1) {
        const pick = nearBest[Math.floor(Math.random() * nearBest.length)];
        bestMove = pick.move;
        bestScore = pick.score;
      }
    }

    return {
      move: {
        from: bestMove.from,
        to: bestMove.to,
        promotion: bestMove.promotion || undefined,
        san: bestMove.san,
        lan: bestMove.lan
      },
      scoreCp: bestScore,
      depthReached: depthReached,
      nodes: state.nodes,
      elapsedMs: Date.now() - startTime,
      timedOut: state.aborted,
      source: 'educational'
    };
  }

  /**
   * Synchronous quick position evaluation for evaluation bar & educational fallback.
   */
  function evaluatePosition(fen, depth) {
    const searchDepth = Math.max(1, Math.min(3, depth || 2));
    const res = chooseBestMove(fen, {
      depth: searchDepth,
      timeLimitMs: 350,
      quiescenceDepth: 1,
      randomnessCp: 0
    });
    return {
      cp: res.scoreCp,
      bestMove: res.move,
      depth: res.depthReached,
      nodes: res.nodes,
      source: 'educational'
    };
  }

  return {
    DIFFICULTY_PRESETS: DIFFICULTY_PRESETS,
    PIECE_VALUES: PIECE_VALUES,
    MATE_SCORE: MATE_SCORE,
    evaluateBoard: evaluateBoard,
    evaluatePosition: evaluatePosition,
    chooseBestMove: chooseBestMove
  };
});
