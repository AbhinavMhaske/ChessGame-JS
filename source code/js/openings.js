/**
 * Curated ECO Opening Database & Longest-Prefix Matcher.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ChessPlatform = root.ChessPlatform || {};
    root.ChessPlatform.Openings = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const OPENING_BOOK = [
    { eco: 'A00', name: 'Starting Position', moves: [] },
    { eco: 'C20', name: "King's Pawn Game", moves: ['e4', 'e5'] },
    { eco: 'C40', name: "King's Knight Opening", moves: ['e4', 'e5', 'Nf3'] },
    { eco: 'C44', name: "King's Knight Opening: Normal", moves: ['e4', 'e5', 'Nf3', 'Nc6'] },
    { eco: 'C50', name: 'Italian Game', moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4'] },
    { eco: 'C53', name: 'Italian Game: Classical Variation', moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Bc5'] },
    { eco: 'C55', name: 'Italian Game: Two Knights Defense', moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Nf6'] },
    { eco: 'C60', name: 'Ruy Lopez (Spanish Opening)', moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bb5'] },
    { eco: 'C65', name: 'Ruy Lopez: Berlin Defense', moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bb5', 'Nf6'] },
    { eco: 'C70', name: 'Ruy Lopez: Morphy Defense', moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bb5', 'a6'] },
    { eco: 'C45', name: 'Scotch Game', moves: ['e4', 'e5', 'Nf3', 'Nc6', 'd4'] },
    { eco: 'C42', name: 'Petrov Defense', moves: ['e4', 'e5', 'Nf3', 'Nf6'] },
    { eco: 'C30', name: "King's Gambit", moves: ['e4', 'e5', 'f4'] },
    { eco: 'C23', name: "Bishop's Opening", moves: ['e4', 'e5', 'Bc4'] },
    { eco: 'C25', name: 'Vienna Game', moves: ['e4', 'e5', 'Nc3'] },
    { eco: 'B20', name: 'Sicilian Defense', moves: ['e4', 'c5'] },
    { eco: 'B23', name: 'Sicilian Defense: Closed', moves: ['e4', 'c5', 'Nc3'] },
    { eco: 'B27', name: 'Sicilian Defense: Open', moves: ['e4', 'c5', 'Nf3'] },
    { eco: 'B50', name: 'Sicilian Defense: Modern Variations', moves: ['e4', 'c5', 'Nf3', 'd6'] },
    { eco: 'B70', name: 'Sicilian Defense: Dragon Variation', moves: ['e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3', 'g6'] },
    { eco: 'B90', name: 'Sicilian Defense: Najdorf Variation', moves: ['e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3', 'a6'] },
    { eco: 'C00', name: 'French Defense', moves: ['e4', 'e6'] },
    { eco: 'C02', name: 'French Defense: Advance Variation', moves: ['e4', 'e6', 'd4', 'd5', 'e5'] },
    { eco: 'C11', name: 'French Defense: Classical', moves: ['e4', 'e6', 'd4', 'd5', 'Nc3', 'Nf6'] },
    { eco: 'B10', name: 'Caro-Kann Defense', moves: ['e4', 'c6'] },
    { eco: 'B12', name: 'Caro-Kann Defense: Advance', moves: ['e4', 'c6', 'd4', 'd5', 'e5'] },
    { eco: 'B01', name: 'Scandinavian Defense', moves: ['e4', 'd5'] },
    { eco: 'B06', name: 'Modern Defense', moves: ['e4', 'g6'] },
    { eco: 'B07', name: 'Pirc Defense', moves: ['e4', 'd6', 'd4', 'Nf6', 'Nc3'] },
    { eco: 'B02', name: "Alekhine's Defense", moves: ['e4', 'Nf6'] },
    { eco: 'D00', name: "Queen's Pawn Game", moves: ['d4', 'd5'] },
    { eco: 'D02', name: 'London System', moves: ['d4', 'd5', 'Nf3', 'Nf6', 'Bf4'] },
    { eco: 'D06', name: "Queen's Gambit", moves: ['d4', 'd5', 'c4'] },
    { eco: 'D20', name: "Queen's Gambit Accepted", moves: ['d4', 'd5', 'c4', 'dxc4'] },
    { eco: 'D30', name: "Queen's Gambit Declined", moves: ['d4', 'd5', 'c4', 'e6'] },
    { eco: 'D10', name: 'Slav Defense', moves: ['d4', 'd5', 'c4', 'c6'] },
    { eco: 'E00', name: 'Indian Defense', moves: ['d4', 'Nf6'] },
    { eco: 'E20', name: 'Nimzo-Indian Defense', moves: ['d4', 'Nf6', 'c4', 'e6', 'Nc3', 'Bb4'] },
    { eco: 'E60', name: "King's Indian Defense", moves: ['d4', 'Nf6', 'c4', 'g6'] },
    { eco: 'D80', name: 'Grünfeld Defense', moves: ['d4', 'Nf6', 'c4', 'g6', 'Nc3', 'd5'] },
    { eco: 'A57', name: 'Benko / Benoni System', moves: ['d4', 'Nf6', 'c4', 'c5'] },
    { eco: 'A80', name: 'Dutch Defense', moves: ['d4', 'f5'] },
    { eco: 'A10', name: 'English Opening', moves: ['c4'] },
    { eco: 'A04', name: 'Réti Opening', moves: ['Nf3', 'd5'] },
    { eco: 'A06', name: 'Réti Opening: King\'s Indian Attack', moves: ['Nf3', 'd5', 'g3'] },
    { eco: 'A02', name: "Bird's Opening", moves: ['f4'] }
  ];

  /**
   * Identify the deepest matching ECO opening from an array of SAN strings.
   */
  function identifyOpening(sanHistory) {
    if (!Array.isArray(sanHistory) || sanHistory.length === 0) {
      return { eco: 'A00', name: 'Starting Position', matchedPlies: 0 };
    }

    let bestMatch = { eco: 'A00', name: 'Unclassified Opening', matchedPlies: 0 };
    if (sanHistory[0] === 'e4') {
      bestMatch = { eco: 'B00', name: "King's Pawn Opening", matchedPlies: 1 };
    } else if (sanHistory[0] === 'd4') {
      bestMatch = { eco: 'A40', name: "Queen's Pawn Opening", matchedPlies: 1 };
    }

    for (let i = 0; i < OPENING_BOOK.length; i++) {
      const entry = OPENING_BOOK[i];
      if (entry.moves.length === 0 || entry.moves.length > sanHistory.length) continue;
      let matches = true;
      for (let j = 0; j < entry.moves.length; j++) {
        if (sanHistory[j] !== entry.moves[j]) {
          matches = false;
          break;
        }
      }
      if (matches && entry.moves.length >= bestMatch.matchedPlies) {
        bestMatch = {
          eco: entry.eco,
          name: entry.name,
          matchedPlies: entry.moves.length
        };
      }
    }

    return bestMatch;
  }

  return {
    OPENING_BOOK: OPENING_BOOK,
    identifyOpening: identifyOpening
  };
});
