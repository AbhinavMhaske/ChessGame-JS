/**
 * Curated Tactical Puzzles & Deterministic Daily Chess Challenge.
 * Solution moves are specified in UCI coordinates (e.g. 'd1d8', 'e7d8q').
 * Even indices (0, 2, ...) are player moves; odd indices (1, 3, ...) are forced opponent replies.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ChessPlatform = root.ChessPlatform || {};
    root.ChessPlatform.Puzzles = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const PUZZLES = [
    {
      id: 'pz-01-backrank',
      title: 'Back Rank Strike',
      theme: 'Back Rank Mate in 1',
      rating: 850,
      fen: '6k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 1',
      solution: ['d1d8'],
      hint: 'Black has no escape square on the 7th rank.'
    },
    {
      id: 'pz-02-scholars',
      title: 'Weak f7 Target',
      theme: 'Queen Mate in 1',
      rating: 800,
      fen: 'r1bqkb1r/pppp1ppp/2n2n2/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR w KQkq - 4 4',
      solution: ['h5f7'],
      hint: 'The bishop on c4 supports a decisive queen strike on f7.'
    },
    {
      id: 'pz-03-arabian',
      title: 'Arabian Mate',
      theme: 'Rook & Knight Mate in 1',
      rating: 1000,
      fen: '7k/8/5N2/8/8/8/8/6KR w - - 0 1',
      solution: ['h1h7'],
      hint: 'The knight on f6 covers g8 while supporting the rook on h7.'
    },
    {
      id: 'pz-04-smothered',
      title: 'Smothered Finish',
      theme: 'Smothered Mate in 1',
      rating: 1050,
      fen: '6rk/6pp/8/4N3/8/8/8/6K1 w - - 0 1',
      solution: ['e5f7'],
      hint: 'The black king is boxed in by its own rook and pawns.'
    },
    {
      id: 'pz-05-promotion',
      title: 'Promotion Strike',
      theme: 'Pawn Promotion Mate in 1',
      rating: 950,
      fen: '3r2k1/4Pppp/8/8/8/8/5PPP/6K1 w - - 0 1',
      solution: ['e7d8q'],
      hint: 'Capture the rook and promote on the back rank.'
    },
    {
      id: 'pz-06-royal-fork',
      title: 'Royal Knight Fork',
      theme: 'Knight Fork (Tactic)',
      rating: 1000,
      fen: '4k3/5q2/8/8/4N3/8/8/4K3 w - - 0 1',
      solution: ['e4d6', 'e8e7', 'd6f7'],
      hint: 'Jump to d6 to attack both the king and the queen.'
    },
    {
      id: 'pz-07-opera',
      title: 'Opera House Finale',
      theme: 'Queen Sacrifice Mate in 2',
      rating: 1200,
      fen: '4kb1r/p2n1ppp/4q3/4p1B1/4P3/1Q6/PPP2PPP/2KR4 w k - 0 1',
      solution: ['b3b8', 'd7b8', 'd1d8'],
      hint: 'Sacrifice the queen on b8 to deflect the knight away from d8.'
    },
    {
      id: 'pz-08-black-mate2',
      title: 'Back Rank Exchange Mate',
      theme: 'Black to Move: Mate in 2',
      rating: 1150,
      fen: '4r1k1/5ppp/8/8/8/4q3/5PPP/1Q2R1K1 b - - 0 1',
      solution: ['e3e1', 'b1e1', 'e8e1'],
      hint: 'Sacrifice the queen on e1 to overload the back rank.'
    },
    {
      id: 'pz-09-anastasia',
      title: "Anastasia's Mate",
      theme: 'Queen Sacrifice & Rook Mate in 2',
      rating: 1300,
      fen: '6rk/4N1pp/8/7Q/8/R7/8/6K1 w - - 0 1',
      solution: ['h5h7', 'h8h7', 'a3h3'],
      hint: 'Sacrifice the queen on h7 to draw the king onto the open h-file.'
    },
    {
      id: 'pz-10-skewer',
      title: 'Long Diagonal Skewer',
      theme: 'Bishop Skewer (Tactic)',
      rating: 1100,
      fen: '6k1/8/8/3r4/8/8/8/1B4K1 w - - 0 1',
      solution: ['b1a2', 'g8f7', 'a2d5'],
      hint: 'Align the bishop on the a2-g8 diagonal to skewer the rook and king.'
    }
  ];

  /**
   * Return all curated tactical puzzles.
   */
  function getAllPuzzles() {
    return PUZZLES.slice();
  }

  /**
   * Deterministic Daily Challenge based on local YYYY-MM-DD date string.
   */
  function getDailyPuzzle(dateInput) {
    const d = dateInput instanceof Date ? dateInput : new Date();
    const yyyy = d.getFullYear();
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const dd = String(d.getDate()).padStart(2, '0');
    const dateKey = yyyy + '-' + mm + '-' + dd;

    let hash = 0;
    for (let i = 0; i < dateKey.length; i++) {
      hash = ((hash << 5) - hash) + dateKey.charCodeAt(i);
      hash |= 0;
    }
    const index = Math.abs(hash) % PUZZLES.length;
    return {
      dateKey: dateKey,
      puzzle: PUZZLES[index]
    };
  }

  function getPuzzleById(id) {
    for (let i = 0; i < PUZZLES.length; i++) {
      if (PUZZLES[i].id === id) return PUZZLES[i];
    }
    return PUZZLES[0];
  }

  return {
    PUZZLES: PUZZLES,
    getAllPuzzles: getAllPuzzles,
    getDailyPuzzle: getDailyPuzzle,
    getPuzzleById: getPuzzleById
  };
});
