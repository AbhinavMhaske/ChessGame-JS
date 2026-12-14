const test = require('node:test');
const assert = require('node:assert/strict');
const { ChessRulesEngine, algebraicToGridId, gridIdToAlgebraic } = require('../source code/js/rules.js');

test('Standard initial position & Perft(1..3) move generation accuracy', () => {
  const engine = new ChessRulesEngine();
  assert.equal(engine.getLegalMoves().length, 20);
  assert.equal(engine.perft(1), 20);
  assert.equal(engine.perft(2), 400);
  assert.equal(engine.perft(3), 8902);
  assert.equal(algebraicToGridId('e2'), '5_2');
  assert.equal(gridIdToAlgebraic('5_2'), 'e2');
});

test('Blocked paths and illegal move prevention (wrong turn, pinned piece, off-path)', () => {
  const engine = new ChessRulesEngine();
  // Rook cannot jump over pawn on a2
  assert.equal(engine.getLegalMoves('a1').length, 0);
  // Black cannot move on White turn
  const wrongTurn = engine.makeMove({ from: 'e7', to: 'e5' });
  assert.equal(wrongTurn.ok, false);
  // Knight can jump over pawns
  const knightTargets = engine.getLegalMoves('g1').map((m) => m.to).sort();
  assert.deepEqual(knightTargets, ['f3', 'h3']);

  // Pinned piece: White bishop on e2 pinned by Black rook on e8 against White king on e1
  engine.loadFen('4r1k1/8/8/8/8/8/4B3/4K3 w - - 0 1');
  const pinnedMoves = engine.getLegalMoves('e2');
  assert.equal(pinnedMoves.length, 0, 'Pinned bishop cannot leave e-file');
  assert.equal(engine.makeMove({ from: 'e2', to: 'd3' }).ok, false);
});

test('Captures, material balance, and check / checkmate detection (Scholar\'s Mate)', () => {
  const engine = new ChessRulesEngine();
  assert.equal(engine.makeMove('e4').ok, true);
  assert.equal(engine.makeMove('e5').ok, true);
  assert.equal(engine.makeMove('Bc4').ok, true);
  assert.equal(engine.makeMove('Nc6').ok, true);
  assert.equal(engine.makeMove('Qh5').ok, true);
  assert.equal(engine.makeMove('Nf6').ok, true);
  const mateMove = engine.makeMove('Qxf7#');
  assert.equal(mateMove.ok, true);
  assert.equal(mateMove.move.isCapture, true);

  const status = engine.getStatus();
  assert.equal(status.isCheck, true);
  assert.equal(status.isCheckmate, true);
  assert.equal(status.isGameOver, true);
  assert.equal(status.winner, 'w');
  assert.equal(status.termination, 'checkmate');
});

test('Stalemate detection', () => {
  const engine = new ChessRulesEngine('7k/5Q2/6K1/8/8/8/8/8 b - - 0 1');
  const status = engine.getStatus();
  assert.equal(status.isCheck, false);
  assert.equal(status.isStalemate, true);
  assert.equal(status.isDraw, true);
  assert.equal(status.isGameOver, true);
  assert.equal(status.termination, 'stalemate');
  assert.equal(status.winner, null);
});

test('Castling on both sides and castling restrictions (through check, in check, moved)', () => {
  // Both sides legal
  const engine = new ChessRulesEngine('r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1');
  const kingMoves = engine.getLegalMoves('e1').map((m) => m.to);
  assert.ok(kingMoves.includes('g1'), 'Kingside castle should be legal');
  assert.ok(kingMoves.includes('c1'), 'Queenside castle should be legal');

  assert.equal(engine.makeMove('O-O-O').ok, true);
  assert.equal(engine.getPiece('c1').type, 'k');
  assert.equal(engine.getPiece('d1').type, 'r');

  // Cannot castle through attacked f1 square (Black rook on f8)
  assert.equal(engine.loadFen('k4r2/8/8/8/8/8/8/R3K2R w KQ - 0 1').ok, true);
  const restricted = engine.getLegalMoves('e1').map((m) => m.to);
  assert.equal(restricted.includes('g1'), false, 'Cannot castle kingside through check on f1');
  assert.equal(restricted.includes('c1'), true, 'Queenside castle remains legal');

  // Cannot castle out of check
  assert.equal(engine.loadFen('k3r3/8/8/8/8/8/8/R3K2R w KQ - 0 1').ok, true);
  const inCheckMoves = engine.getLegalMoves('e1').map((m) => m.to);
  assert.equal(inCheckMoves.includes('g1'), false);
  assert.equal(inCheckMoves.includes('c1'), false);
});

test('En passant capture and immediate expiration + horizontal pin rule', () => {
  const engine = new ChessRulesEngine();
  engine.makeMove('e4');
  engine.makeMove('a6');
  engine.makeMove('e5');
  engine.makeMove('d5');

  const epTargets = engine.getLegalMoves('e5').map((m) => m.to);
  assert.ok(epTargets.includes('d6'), 'En passant d6 should be legal immediately');

  const epRes = engine.makeMove({ from: 'e5', to: 'd6' });
  assert.equal(epRes.ok, true);
  assert.equal(epRes.move.isEnPassant, true);
  assert.equal(engine.getPiece('d5'), null, 'Captured pawn on d5 must be removed');

  // En passant expires if not played immediately
  engine.loadFen('rnbqkbnr/ppp1pppp/8/3pP3/8/8/PPPP1PPP/RNBQKBNR w KQkq d6 0 3');
  engine.makeMove('Nf3');
  engine.makeMove('Nc6');
  assert.equal(engine.getLegalMoves('e5').some((m) => m.to === 'd6'), false);

  // En passant horizontal pin edge case: White King a5, White Pawn d5, Black Pawn e5, Black Rook h5
  engine.loadFen('8/8/8/K2pP2r/8/8/8/4k3 w - d6 0 1');
  assert.equal(engine.getLegalMoves('e5').some((m) => m.to === 'd6'), false, 'En passant exposing king on 5th rank is illegal');
});

test('Pawn promotion with all piece selections (Q, R, B, N)', () => {
  const engine = new ChessRulesEngine('4k3/P7/8/8/8/8/8/4K3 w - - 0 1');
  assert.equal(engine.needsPromotion('a7', 'a8'), true);

  for (const promo of ['q', 'r', 'b', 'n']) {
    const res = engine.makeMove({ from: 'a7', to: 'a8', promotion: promo });
    assert.equal(res.ok, true);
    assert.equal(res.move.isPromotion, true);
    assert.equal(engine.getPiece('a8').type, promo);
    engine.undo(1);
  }
});

test('Draw conditions: Insufficient material, Threefold repetition, Fifty-move rule', () => {
  // Insufficient material: K vs K, K+B vs K, K+N vs K
  const kVsK = new ChessRulesEngine('4k3/8/8/8/8/8/8/4K3 w - - 0 1');
  assert.equal(kVsK.getStatus().isInsufficientMaterial, true);
  assert.equal(kVsK.getStatus().termination, 'insufficient_material');

  const kbVsK = new ChessRulesEngine('4k3/8/8/8/8/8/2B5/4K3 w - - 0 1');
  assert.equal(kbVsK.getStatus().isInsufficientMaterial, true);

  // Threefold repetition
  const rep = new ChessRulesEngine();
  const seq = ['Nf3', 'Nf6', 'Ng1', 'Ng8', 'Nf3', 'Nf6', 'Ng1', 'Ng8'];
  seq.forEach((m) => assert.equal(rep.makeMove(m).ok, true));
  assert.equal(rep.getStatus().isThreefoldRepetition, true);
  assert.equal(rep.getStatus().isDraw, true);
  assert.equal(rep.getStatus().termination, 'threefold_repetition');

  // Fifty-move rule (halfMoveClock = 100)
  const fifty = new ChessRulesEngine('4k3/8/8/8/8/8/R7/4K2r w - - 100 60');
  assert.equal(fifty.getStatus().isFiftyMoveRule, true);
  assert.equal(fifty.getStatus().termination, 'fifty_move_rule');
});

test('Undo, Redo, Reset, FEN and PGN roundtrip', () => {
  const engine = new ChessRulesEngine();
  engine.makeMove('e4');
  engine.makeMove('c5');
  assert.equal(engine.getHistory().length, 2);

  engine.undo(1);
  assert.equal(engine.getHistory().length, 1);
  assert.equal(engine.canRedo(), true);

  engine.redo(1);
  assert.equal(engine.getHistory().length, 2);
  assert.equal(engine.canRedo(), false);

  const pgn = engine.exportPgn({ Event: 'Unit Test' });
  const reloaded = new ChessRulesEngine();
  assert.equal(reloaded.loadPgn(pgn).ok, true);
  assert.equal(reloaded.getHistory().length, 2);
  assert.equal(reloaded.getFen(), engine.getFen());

  engine.reset();
  assert.equal(engine.getHistory().length, 0);
  assert.equal(engine.getTurn(), 'w');
});
