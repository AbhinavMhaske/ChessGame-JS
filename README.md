<div align="center">

# ♟️ ChessGame-JS Pro

**A full-featured browser-based Chess Platform with complete FIDE rules, an Educational Minimax Alpha-Beta AI, Stockfish WASM Analysis & Game Review, Tactical Puzzles, and a Fischer Chess Clock.**

[![HTML5](https://img.shields.io/badge/HTML5-E34F26?style=for-the-badge&logo=html5&logoColor=white)](https://developer.mozilla.org/en-US/docs/Web/HTML)
[![CSS3](https://img.shields.io/badge/CSS3-1572B6?style=for-the-badge&logo=css3&logoColor=white)](https://developer.mozilla.org/en-US/docs/Web/CSS)
[![JavaScript](https://img.shields.io/badge/JavaScript-F7DF1E?style=for-the-badge&logo=javascript&logoColor=black)](https://developer.mozilla.org/en-US/docs/Web/JavaScript)
[![chess.js](https://img.shields.io/badge/Rules-chess.js_v1.4-4B5563?style=for-the-badge)](https://github.com/jhlywa/chess.js)
[![Stockfish](https://img.shields.io/badge/Engine-Stockfish_WASM-10B981?style=for-the-badge)](https://stockfishchess.org/)
[![Tests](https://img.shields.io/badge/Tests-15%2F15_Passing-22C55E?style=for-the-badge)](tests/rules.test.js)

<br/>

<img src="docs/screenshots/desktop-play.png" alt="ChessGame-JS Pro Desktop Gameplay" width="900"/>

</div>

---

## ✨ Highlights

- **Complete FIDE Chess Rules**: Legal move validation, king safety & pins, check/checkmate/stalemate detection, kingside & queenside castling with attack-path checks, en passant (including horizontal 5th-rank pin edge cases), interactive pawn promotion (`Q / R / B / N`), insufficient material, threefold repetition, and 50-move rule draws.
- **Dual AI Architecture**:
  - **Built-in Educational AI**: Iterative deepening **Minimax + Alpha-Beta Pruning**, fail-soft quiescence search, MVV-LVA move ordering, and middlegame/endgame piece-square tables across 4 difficulty presets (`Beginner` to `Advanced`). Runs 100% offline.
  - **Stockfish UCI Engine (WASM / JS Worker)**: Optional Web Worker integration for strong engine play, real-time evaluation bar, best-move SVG arrows, PV lines, and **post-game move-by-move review** with accuracy % and `★ / ! / ✓ / ?! / ? / ??` blunder classification.
- **Analysis, Learning & Training**:
  - Live **ECO Opening Identification** (45+ curated openings).
  - Full **FEN** validation/loading and **PGN** import, clipboard export, and `.pgn` file download.
  - **10 Verified Tactical Puzzles** + a deterministic **Daily Chess Challenge**.
- **Full Gameplay & UX Polish**:
  - **Player vs Computer**, **Player vs Player (Local Pass & Play)** with optional auto-flip, **Undo / Redo**, **Resign / Draw**, **Chess Clock** (`Untimed`, `Bullet 1+0`, `Blitz 3+2`, `Blitz 5+0`, `Rapid 10+0`, `Rapid 15+10`, `Classical 30+0`), **Web Audio** synthesized sound effects, **Dark / Light UI modes**, **4 Board Themes** (`Classic Wood`, `Slate Blue`, `Emerald Tournament`, `Midnight Dark`), and `localStorage` player profile, W/L/D stats, and saved game library.

---

## 📸 Screenshots

<table>
  <tr>
    <td width="50%" align="center">
      <strong>Dark Mode · Classic Wood · Hint Arrow</strong><br/><br/>
      <img src="docs/screenshots/desktop-play.png" alt="Dark Mode Gameplay and Hint Arrow" width="100%"/>
    </td>
    <td width="50%" align="center">
      <strong>Checkmate Highlight · Blunder &amp; Accuracy Badges</strong><br/><br/>
      <img src="docs/screenshots/analysis-review.png" alt="Checkmate and Move Review Badges" width="100%"/>
    </td>
  </tr>
  <tr>
    <td width="50%" align="center">
      <strong>Light Mode · Emerald Board · Daily Puzzle</strong><br/><br/>
      <img src="docs/screenshots/puzzles-light.png" alt="Light Mode Daily Puzzle" width="100%"/>
    </td>
    <td width="50%" align="center">
      <strong>Responsive Mobile Layout (375px)</strong><br/><br/>
      <img src="docs/screenshots/mobile-view.png" alt="Responsive Mobile View" width="260"/>
    </td>
  </tr>
</table>

---

## 🧠 Educational AI vs Stockfish UCI

| Capability | Educational Minimax AI (`ai-engine.js`) | Stockfish UCI (`stockfish-adapter.js`) |
| :--- | :--- | :--- |
| **Algorithm** | Iterative Deepening Minimax + Alpha-Beta + Quiescence | Stockfish 10 WASM / JS Emscripten Engine |
| **Evaluation** | Material + Middlegame/Endgame PST + Bishop Pair | Deep Alpha-Beta + Tapered Eval + Pruning |
| **Execution** | Main-thread time-budgeted JS (works on `file://` too) | Isolated Web Worker (`http://` / `https://`) |
| **UI Badge** | `MM` (Educational Minimax) | `SF` (Stockfish UCI) |
| **Fallback Behavior** | Always available offline | Gracefully degrades to `MM` when `file://` blocks Workers |

---

## ⌨️ Keyboard Shortcuts

| Key | Action |
| :---: | :--- |
| `←` | Undo last move |
| `→` | Redo undone move |
| `F` | Flip chessboard orientation |
| `N` | Start a new game |
| `H` | Show best-move hint arrow |
| `M` | Toggle sound mute |
| `?` | Open keyboard shortcuts modal |
| `Esc` | Deselect square / close active modal |

---

## 🚀 Installation & Running Locally

No backend or build step is required.

### Option 1: Local Static Server (Recommended — Enables Stockfish WASM Worker)

```bash
# Clone the repository
git clone https://github.com/AbhinavMhaske/ChessGame-JS.git
cd ChessGame-JS

# Serve with Python 3
python -m http.server 8080 --directory "source code"

# Or serve with Node.js
npx serve "source code"
```

Open `http://localhost:8080` in your browser.

### Option 2: Direct Browser Open (`file://`)

Open `source code/index.html` directly in any modern browser. All chess rules, local two-player mode, Educational Minimax AI, puzzles, chess clock, audio, and local storage work offline. *(Browsers restrict Web Workers on `file://`, so Stockfish WASM requires Option 1.)*

---

## 🧪 Running Tests

Requires **Node.js 18+**:

```bash
npm install
npm test
```

The test suite (`node --test tests/*.test.js`) validates `perft(1..3)`, FIDE special/draw rules, Minimax AI tactics and Mate-in-1 detection, Game Review blunder classification, ECO opening matching, puzzle FEN/solution integrity, chess clock formatting, and local storage persistence.

---

## 📁 Project Structure

```text
ChessGame-JS/
├── package.json
├── README.md
├── docs/
│   ├── AI_ARCHITECTURE.md        # Search algorithms, PST, UCI & CPL classification
│   ├── CHESS_RULES.md            # FIDE rules mapping & legacy bug fixes
│   ├── TESTING.md                # Automated & browser verification report
│   └── screenshots/
│       ├── desktop-play.png
│       ├── analysis-review.png
│       ├── puzzles-light.png
│       └── mobile-view.png
├── source code/
│   ├── index.html                # Semantic HTML5 layout
│   ├── style.css                 # Responsive CSS3 themes & board styling
│   ├── script.js                 # Main ChessApplication controller
│   ├── js/
│   │   ├── rules.js              # ChessRulesEngine wrapper (FIDE rules, undo/redo, PGN/FEN)
│   │   ├── ai-engine.js          # Built-in Educational Minimax + Alpha-Beta AI
│   │   ├── stockfish-adapter.js  # Optional Stockfish UCI Web Worker & Game Review analyzer
│   │   ├── openings.js           # ECO opening database & prefix matcher
│   │   ├── puzzles.js            # Verified tactical puzzles & Daily Challenge
│   │   ├── clock.js              # ChessClock with Fischer increment
│   │   ├── sound.js              # Web Audio API sound synthesizer
│   │   ├── storage.js            # LocalStorage persistence (prefs, stats, saved games)
│   │   ├── pieces.js             # Inline SVG Staunton pieces
│   │   └── ui.js                 # Decoupled DOM board & sidebar renderer
│   └── vendor/
│       ├── chess.umd.js          # Vendored chess.js v1.4.0 UMD bundle
│       └── stockfish/            # Vendored stockfish.js v10.0.2 (WASM + JS worker)
└── tests/
    ├── rules.test.js             # Perft, legal moves, special rules, draw & PGN/FEN tests
    └── ai_and_features.test.js   # AI search, blunder review, openings, puzzles, clock, storage
```

---

## 🗺️ Known Limitations & Future Roadmap

- **Online Real-Time Multiplayer**: Local Pass & Play is active; online multiplayer is scoped as a separate backend phase requiring WebSockets/WebRTC, matchmaking rooms, and server-authoritative clocks.
- **Stockfish Origin Requirement**: Web Workers require `http://` or `https://` rather than `file://`.
- **Worker-Isolated Minimax**: Moving the Educational Minimax search (`Depth 4`) into its own Web Worker is a clean next optimization.

---

## 👤 Author

**Abhinav Mhaske** — [GitHub Profile](https://github.com/AbhinavMhaske)
