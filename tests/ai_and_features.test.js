const test = require('node:test');
const assert = require('node:assert/strict');
const { Chess, validateFen } = require('../source code/vendor/chess.umd.js');
const EduAI = require('../source code/js/ai-engine.js');
const StockfishAdapter = require('../source code/js/stockfish-adapter.js');
const Openings = require('../source code/js/openings.js');
const Puzzles = require('../source code/js/puzzles.js');
const { ChessClock, formatMs } = require('../source code/js/clock.js');
const { PlatformStorage } = require('../source code/js/storage.js');

test('Educational Minimax AI generates legal moves across presets and finds Mate in 1', () => {
  const startFen = new Chess().fen();
  for (const diff of ['beginner', 'casual', 'intermediate']) {
    const res = EduAI.chooseBestMove(startFen, { difficulty: diff });
    assert.ok(res.move, 'AI must return a move');
    const probe = new Chess(startFen);
    assert.ok(probe.move(res.move), 'AI move must be legal: ' + res.move.san);
    assert.equal(res.source, 'educational');
  }

  // Mate in 1 position: Rd8#
  const mateFen = '6k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 1';
  const mateRes = EduAI.chooseBestMove(mateFen, { difficulty: 'casual' });
  assert.equal(mateRes.move.from, 'd1');
  assert.equal(mateRes.move.to, 'd8');
});

test('Educational Minimax AI captures hanging queen and handles terminal positions cleanly', () => {
  const hangingQ = '4k3/8/8/3q4/8/8/3R4/4K3 w - - 0 1';
  const res = EduAI.chooseBestMove(hangingQ, { difficulty: 'casual' });
  assert.equal(res.move.from, 'd2');
  assert.equal(res.move.to, 'd5');

  const checkmatedFen = 'r1bqkb1r/pppp1Qpp/2n2n2/4p3/2B1P3/8/PPPP1PPP/RNB1K1NR b KQkq - 0 4';
  const terminal = EduAI.chooseBestMove(checkmatedFen, { difficulty: 'beginner' });
  assert.equal(terminal.move, null);
});

test('Move classification & Game Review detect blunders accurately', async () => {
  assert.equal(StockfishAdapter.classifyCentipawnLoss(5).key, 'best');
  assert.equal(StockfishAdapter.classifyCentipawnLoss(25).key, 'excellent');
  assert.equal(StockfishAdapter.classifyCentipawnLoss(60).key, 'good');
  assert.equal(StockfishAdapter.classifyCentipawnLoss(120).key, 'inaccuracy');
  assert.equal(StockfishAdapter.classifyCentipawnLoss(220).key, 'mistake');
  assert.equal(StockfishAdapter.classifyCentipawnLoss(450).key, 'blunder');

  // Simulate Fool's Mate: 1. f3 e5 2. g4 Qh4#
  const chess = new Chess();
  chess.move('f3');
  chess.move('e5');
  chess.move('g4');
  chess.move('Qh4#');
  const history = chess.history({ verbose: true });

  const review = await StockfishAdapter.analyzeGameMoves(history, async (fen) => {
    const e = EduAI.evaluatePosition(fen, 1);
    return { cp: e.cp, mate: null, bestMoveUci: e.bestMove ? e.bestMove.from + e.bestMove.to : null, source: 'educational' };
  });

  assert.equal(review.moves.length, 4);
  // White's 2. g4 allows Qh4# so it must be flagged as a blunder
  assert.equal(review.moves[2].classification.key, 'blunder');
  assert.ok(review.blackAccuracy > review.whiteAccuracy);
});

test('Opening ECO identification matches standard lines', () => {
  assert.equal(Openings.identifyOpening([]).eco, 'A00');
  assert.equal(Openings.identifyOpening(['e4', 'e5', 'Nf3', 'Nc6', 'Bc4']).name, 'Italian Game');
  assert.equal(Openings.identifyOpening(['e4', 'e5', 'Nf3', 'Nc6', 'Bb5']).eco, 'C60');
  assert.equal(Openings.identifyOpening(['e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3', 'a6']).eco, 'B90');
  assert.equal(Openings.identifyOpening(['d4', 'd5', 'c4', 'e6']).eco, 'D30');
});

test('All curated puzzles have valid FENs and legal solution sequences; Daily Challenge is deterministic', () => {
  const all = Puzzles.getAllPuzzles();
  assert.ok(all.length >= 10);
  for (const pz of all) {
    assert.equal(validateFen(pz.fen).ok, true, pz.id + ' invalid FEN');
    const c = new Chess(pz.fen);
    for (const uci of pz.solution) {
      const mv = c.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });
      assert.ok(mv, pz.id + ' illegal solution move: ' + uci);
    }
  }

  const d1 = Puzzles.getDailyPuzzle(new Date(2026, 11, 14));
  const d2 = Puzzles.getDailyPuzzle(new Date(2026, 11, 14));
  assert.equal(d1.dateKey, '2026-12-14');
  assert.equal(d1.puzzle.id, d2.puzzle.id);
});

test('PlatformStorage & ChessClock handle preferences, stats, saved games, and formatting', () => {
  const storage = new PlatformStorage();
  storage.updateProfile({ name: 'Abhinav' });
  assert.equal(storage.getProfile().name, 'Abhinav');

  storage.recordGameResult('win', true);
  storage.recordGameResult('draw', false);
  const stats = storage.getStats();
  assert.equal(stats.gamesPlayed, 2);
  assert.equal(stats.wins, 1);
  assert.equal(stats.draws, 1);
  assert.equal(stats.aiWins, 1);

  const saved = storage.saveGame({ title: 'Test Game', pgn: '1. e4 e5 *', result: '*', moveCount: 1 });
  assert.equal(storage.getSavedGames().length, 1);
  storage.deleteSavedGame(saved.id);
  assert.equal(storage.getSavedGames().length, 0);

  const clock = new ChessClock();
  clock.configure('blitz3_2');
  assert.equal(clock.isEnabled(), true);
  assert.equal(formatMs(180000), '03:00');
  assert.equal(formatMs(5400), '00:05.4');
});
