# Chess Rules Implementation

## 1. Architecture Separation

ChessGame-JS Pro strictly separates **rules validation and state** from **DOM rendering and user interaction**:

- **`source code/vendor/chess.umd.js`**: Browser-compatible UMD build of `chess.js` v1.4.0.
- **`source code/js/rules.js` (`ChessRulesEngine`)**: Single source of truth for board state, legal move generation, undo/redo stacks, PGN/FEN import/export, captured piece tracking, and game termination status.
- **`source code/js/ui.js` (`ChessUI`)**: Pure DOM renderer for the 8×8 grid, SVG Staunton pieces, coordinate labels, legal move indicators, SVG hint arrows, overlays, and move history.
- **`source code/script.js` (`ChessApplication`)**: Coordinates user actions, AI turns, puzzles, clock, audio, and local persistence.

## 2. Implemented FIDE Rules

| Rule | Implementation Details |
| :--- | :--- |
| **Legal Piece Movement** | Full legal move generation via `ChessRulesEngine.getLegalMoves(square)` for King, Queen, Rook, Bishop, Knight, and Pawn. |
| **King Safety & Pins** | Pseudo-legal moves leaving the side-to-move's King in check are filtered out automatically; pinned pieces cannot move off the pin ray. |
| **Check & Checkmate** | `getStatus()` exposes `isCheck`, `isCheckmate`, `checkedKingSquare` (highlighted with a red radial indicator), and `winner`. |
| **Stalemate** | Detected when the side to move has zero legal moves and is not in check (`termination: 'stalemate'`). |
| **Castling (Kingside & Queenside)** | Supports both `O-O` and `O-O-O`. Enforces castling rights, unblocked paths, and prohibits castling out of, through, or into check. |
| **En Passant** | Tracks the ephemeral en passant target square for 1 ply after a two-square pawn advance, including horizontal 5th-rank pin validation. |
| **Pawn Promotion** | `needsPromotion(from, to)` intercepts moves reaching the 8th/1st rank and presents an interactive selection overlay (`q`, `r`, `b`, `n`). |
| **Insufficient Material** | Detects `K vs K`, `K+B vs K`, `K+N vs K`, and same-colored bishop draws (`termination: 'insufficient_material'`). |
| **Threefold Repetition** | Tracks Zobrist/FEN repetition counts across the game history (`termination: 'threefold_repetition'`). |
| **Fifty-Move Rule** | Tracks the half-move clock since the last pawn move or capture (`halfMoveClock >= 100`, `termination: 'fifty_move_rule'`). |
| **PGN & FEN** | Full import/export in standard PGN (with Seven Tag Roster metadata) and FEN validation before loading positions. |

## 3. Bugs Fixed from Legacy `script.js`

1. **Unvalidated Empty-Square Moves**: The original `move()` handler did not check `highlighted.indexOf(target.id) != -1` on empty squares, allowing pieces to move to any empty square. Replaced completely by `ChessRulesEngine.isMoveLegal()`.
2. **Assignment Operators in Conditions**: Replaced `=` with `===` in turn switching (`main.variables.turn = 'b'`) and castling checks (`selectedpiece.name = 'w_king'`).
3. **Missing Queenside Castling & Check Restrictions**: Added full `O-O-O` and check-ray validation.
4. **Missing Selection Toggle & Deselection**: Clicking the currently selected square now deselects cleanly, and `Esc` clears selection.
