# Testing Documentation

## 1. Automated Test Suite (`tests/`)

Run the Node.js unit and position test suite from the project root:

```bash
npm test
# or directly:
node --test tests/*.test.js
```

### Coverage Summary

#### `tests/rules.test.js` — FIDE Rules & State Management
- **Perft Move Generation**: Verifies `perft(1) = 20`, `perft(2) = 400`, and `perft(3) = 8902` from the standard starting position.
- **Blocked Paths & Illegal Moves**: Verifies rook blocking, knight jumping, turn enforcement, and pinned piece movement restrictions.
- **Captures & Checkmate**: Plays Scholar's Mate (`1. e4 e5 2. Bc4 Nc6 3. Qh5 Nf6 4. Qxf7#`) and verifies capture flags, check, checkmate, winner, and termination reason.
- **Stalemate**: Tests classic `K+Q vs K` stalemate (`7k/5Q2/6K1/8/8/8/8/8 b - - 0 1`).
- **Castling & Restrictions**: Tests both kingside (`O-O`) and queenside (`O-O-O`) castling, prohibiting castling out of check or through attacked squares.
- **En Passant**: Verifies immediate 1-ply availability, captured pawn removal, 1-ply expiration, and the horizontal 5th-rank pin edge case (`8/8/8/K2pP2r/8/8/8/4k3 w - d6 0 1`).
- **Pawn Promotion**: Tests promotion to Queen, Rook, Bishop, and Knight (`q`, `r`, `b`, `n`) and undo restoration.
- **Draw Conditions**: Tests insufficient material (`K vs K`, `K+B vs K`), threefold repetition (`Nf3/Nf6/Ng1/Ng8` cycle), and the fifty-move rule (`halfMoveClock = 100`).
- **Undo / Redo / Reset / PGN & FEN Roundtrip**: Confirms state restoration and PGN serialization/re-import fidelity.

#### `tests/ai_and_features.test.js` — AI, Analysis, Openings, Puzzles, Clock, Storage
- **Minimax + Alpha-Beta AI**: Verifies legal move generation across presets (`beginner`, `casual`, `intermediate`), immediate Mate-in-1 detection (`Rd8#`), capture of a hanging queen, and clean `null` move handling in terminal positions.
- **Game Review & Blunder Classification**: Tests `classifyCentipawnLoss` thresholds and verifies Fool's Mate (`1. f3 e5 2. g4 Qh4#`) flags `2. g4` as a blunder and produces higher accuracy for Black.
- **ECO Opening Database**: Tests identification of `Starting Position`, `Italian Game` (`C50`), `Ruy Lopez` (`C60`), `Sicilian Najdorf` (`B90`), and `Queen's Gambit Declined` (`D30`).
- **Curated Puzzles & Daily Challenge**: Validates every puzzle FEN with `validateFen`, replays every puzzle's UCI solution sequence through `chess.js`, and verifies deterministic daily selection for a given date.
- **Clock & Storage**: Tests `PlatformStorage` profile/stats/saved-game CRUD and `ChessClock` time formatting.

---

## 2. Browser End-to-End Verification

Verified in live browser testing against `http://127.0.0.1:8765/index.html`:

- **Initial Load**: `0` console errors, 64 board squares, 32 SVG pieces, evaluation bar, clocks, and 4 sidebar tabs rendered cleanly.
- **Gameplay & AI Loop**: Selected `e2` (confirmed quiet `.legal-dot` markers on `e3`/`e4`), played `e2 → e4`, verified Black Minimax AI replied automatically (`e5`), Move History updated (`1. e4 e5`), and Opening updated (`C20 · King's Pawn Game`).
- **Stockfish Engine & Analysis**: Confirmed `Stockfish UCI Engine Ready (WASM)`, ran `Analyze Position` (`Depth 13`, PV line, `+1.05` evaluation), and verified `#btn-hint` drew the blue best-move SVG arrow (`g1 → f3`) on the board.
- **Puzzles & Daily Challenge**: Loaded the Daily Challenge (`Opera House Finale`) on the board and verified puzzle prompt updates.
- **Board Flip & Responsive Viewports**: Verified coordinate/card flipping (`#btn-flip`) and zero horizontal overflow across Desktop (`1366×860`), Tablet (`768×1024`), and Mobile (`375×812`).
