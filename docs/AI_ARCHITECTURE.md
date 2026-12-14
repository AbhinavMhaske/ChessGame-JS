# AI & Engine Integration Architecture

ChessGame-JS Pro intentionally separates its **built-in educational AI** from the **optional Stockfish UCI engine** so users and reviewers can compare classical game-tree search against an industrial WebAssembly engine.

---

## 1. Built-in Educational AI (`source code/js/ai-engine.js`)

Runs 100% locally in the main JS thread (with time-budgeted iterative deepening) and works in every environment, including `file://` offline usage.

### Key Algorithms

1. **Iterative Deepening**:
   Searches depths `1 .. maxDepth` sequentially. Each completed iteration stores the Principal Variation (PV) best move as `preferredSan` for root move ordering in the next depth, maximizing Alpha-Beta cutoffs and ensuring a valid best move is always available if the time budget expires.

2. **Minimax with Alpha-Beta Pruning**:
   Evaluates game trees from White's perspective (`+` favors White, `-` favors Black), pruning branches where `beta <= alpha`. Terminal checkmates are scored as `±(100000 - plyFromRoot)` so the engine prefers faster mates and delays losses.

3. **Fail-Soft Quiescence Search**:
   At leaf nodes (`depth === 0`), searches capture and promotion sequences up to `quiescenceDepth` to mitigate the horizon effect (avoiding blunders caused by stopping search mid-capture).

4. **MVV-LVA Move Ordering**:
   Orders captures using Most Valuable Victim – Least Valuable Attacker (`10 * victimValue - attackerValue`), followed by promotions, checks, and castling moves.

5. **Static Position Evaluation (`evaluateBoard`)**:
   - **Material**: `P=100, N=320, B=330, R=500, Q=900, K=20000`
   - **Piece-Square Tables (PST)**: Separate middlegame (`kMid`) and endgame (`kEnd`, triggered when non-king material ≤ 2600 cp) king tables, plus positional tables for pawns, knights, bishops, rooks, and queens.
   - **Bishop Pair Bonus**: `+30 cp` for retaining both bishops.

### Difficulty Presets

| Preset | Search Depth | Quiescence Depth | Time Budget | Controlled Randomness |
| :--- | :---: | :---: | :---: | :---: |
| **Beginner** | 1 | 0 | 400 ms | ±65 cp (disabled on forced mate) |
| **Casual** | 2 | 1 | 800 ms | ±15 cp (disabled on forced mate) |
| **Intermediate** | 3 | 2 | 1800 ms | 0 cp |
| **Advanced** | 4 | 2 | 3000 ms | 0 cp |

---

## 2. Optional Stockfish UCI Integration (`source code/js/stockfish-adapter.js`)

- Uses `stockfish.js` v10.0.2 (`stockfish.wasm.js` + `stockfish.wasm`, with `stockfish.js` JS fallback) inside an isolated **Web Worker**.
- Communicates over standard **UCI** (`uci`, `isready`, `setoption name Skill Level`, `position fen ...`, `go depth / movetime`).
- Normalizes Stockfish's side-to-move centipawn and mate scores to **White's perspective** (`turn === 'w' ? score : -score`).
- **Graceful Degradation**:
  - When opened over `file://` (where browsers block Web Workers) or if Worker initialization fails, `StockfishEngineClient` reports `available: false` with an explicit explanation in the UI.
  - All core gameplay, AI opponent, position evaluation bar, hints, and move-by-move review remain functional via the Educational Minimax engine, clearly badged `MM` vs `SF`.

---

## 3. Move-by-Move Game Review & Blunder Detection

`StockfishAdapter.analyzeGameMoves(history, evaluatorFn)` evaluates each position before and after every ply and computes **Centipawn Loss (CPL)**:

- `≤ 10 cp`: **Best** (`★`)
- `11–30 cp`: **Excellent** (`!`)
- `31–75 cp`: **Good** (`✓`)
- `76–150 cp`: **Inaccuracy** (`?!`)
- `151–300 cp`: **Mistake** (`?`)
- `> 300 cp`: **Blunder** (`??`)

Per-side **Accuracy %** is calculated from average centipawn loss using `103.1668 * exp(-0.004354 * avgCpl) - 3.1669`, clamped to `[0, 100]`.
