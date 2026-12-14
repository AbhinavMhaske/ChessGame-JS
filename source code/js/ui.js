/**
 * ChessUI: Pure DOM rendering & board interaction layer.
 * Keeps board coordinates, highlights, SVG arrows, captured pieces,
 * move list, and overlays completely decoupled from chess rules.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(
      require('./pieces.js'),
      require('./clock.js')
    );
  } else {
    root.ChessPlatform = root.ChessPlatform || {};
    root.ChessPlatform.UI = factory(
      root.ChessPlatform.Pieces,
      root.ChessPlatform.Clock
    );
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function (Pieces, ClockMod) {
  'use strict';

  const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  class ChessUI {
    constructor(handlers) {
      this._handlers = handlers || {};
      this._squareEls = {};
      this._flipped = false;
      this._buildBoardGrid();
      this._bindBoardEvents();
    }

    _buildBoardGrid() {
      const boardEl = document.getElementById('chessboard');
      if (!boardEl) return;
      boardEl.innerHTML = '';
      this._squareEls = {};

      for (let r = 0; r < 8; r++) {
        for (let c = 0; c < 8; c++) {
          const sqEl = document.createElement('div');
          sqEl.className = 'square';
          sqEl.setAttribute('role', 'gridcell');
          sqEl.setAttribute('tabindex', '0');
          sqEl.dataset.gridIndex = String(r * 8 + c);
          boardEl.appendChild(sqEl);
        }
      }
    }

    _bindBoardEvents() {
      const boardEl = document.getElementById('chessboard');
      if (!boardEl) return;

      boardEl.addEventListener('click', (e) => {
        const sqEl = e.target.closest('.square');
        if (!sqEl || !sqEl.dataset.square) return;
        if (typeof this._handlers.onSquareClick === 'function') {
          this._handlers.onSquareClick(sqEl.dataset.square);
        }
      });

      boardEl.addEventListener('keydown', (e) => {
        const sqEl = e.target.closest('.square');
        if (!sqEl || !sqEl.dataset.square) return;
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          if (typeof this._handlers.onSquareClick === 'function') {
            this._handlers.onSquareClick(sqEl.dataset.square);
          }
        }
      });

      // HTML5 drag-and-drop support
      boardEl.addEventListener('dragstart', (e) => {
        const sqEl = e.target.closest('.square');
        if (!sqEl || !sqEl.dataset.square) return;
        if (typeof this._handlers.onSquareDragStart === 'function') {
          const allowed = this._handlers.onSquareDragStart(sqEl.dataset.square);
          if (!allowed) {
            e.preventDefault();
            return;
          }
        }
        e.dataTransfer.setData('text/plain', sqEl.dataset.square);
        e.dataTransfer.effectAllowed = 'move';
      });

      boardEl.addEventListener('dragover', (e) => {
        const sqEl = e.target.closest('.square');
        if (!sqEl) return;
        e.preventDefault();
        e.dataTransfer.dropEffect = 'move';
      });

      boardEl.addEventListener('drop', (e) => {
        e.preventDefault();
        const sqEl = e.target.closest('.square');
        if (!sqEl || !sqEl.dataset.square) return;
        const fromSq = e.dataTransfer.getData('text/plain');
        if (fromSq && typeof this._handlers.onSquareDrop === 'function') {
          this._handlers.onSquareDrop(fromSq, sqEl.dataset.square);
        }
      });
    }

    renderBoard(boardState) {
      const boardEl = document.getElementById('chessboard');
      if (!boardEl) return;

      const flipped = Boolean(boardState.flipped);
      this._flipped = flipped;
      boardEl.classList.toggle('hide-coords', !boardState.showCoordinates);

      const matrix = boardState.matrix; // [0..7] rank 8..1, [0..7] file a..h
      const legalTargets = new Map();
      (boardState.legalMoves || []).forEach((mv) => {
        const isEp = typeof mv.isEnPassant === 'function' ? mv.isEnPassant() : Boolean(mv.isEnPassant);
        const isCap = typeof mv.isCapture === 'function' ? mv.isCapture() : Boolean(mv.captured || isEp);
        legalTargets.set(mv.to, Boolean(isCap));
      });

      const cells = boardEl.children;
      this._squareEls = {};

      for (let gridRow = 0; gridRow < 8; gridRow++) {
        for (let gridCol = 0; gridCol < 8; gridCol++) {
          const cell = cells[gridRow * 8 + gridCol];
          const boardRow = flipped ? 7 - gridRow : gridRow;
          const boardCol = flipped ? 7 - gridCol : gridCol;

          const fileChar = FILES[boardCol];
          const rankNum = 8 - boardRow;
          const square = fileChar + String(rankNum);
          const isLight = (boardRow + boardCol) % 2 === 0;
          const piece = matrix[boardRow][boardCol];

          cell.dataset.square = square;
          this._squareEls[square] = cell;

          const classes = ['square', isLight ? 'sq-light' : 'sq-dark'];
          if (boardState.selectedSquare === square) classes.push('sq-selected');
          if (boardState.lastMove && (boardState.lastMove.from === square || boardState.lastMove.to === square)) {
            classes.push('sq-last-move');
          }
          if (boardState.checkedKingSquare === square) classes.push('sq-check');
          if (boardState.hintMove && (boardState.hintMove.from === square || boardState.hintMove.to === square)) {
            classes.push('sq-hint');
          }
          cell.className = classes.join(' ');

          const ariaPiece = piece ? Pieces.getPieceLabel(piece.color, piece.type) : 'Empty';
          cell.setAttribute('aria-label', square + ' ' + ariaPiece);

          let html = '';
          if (gridCol === 0) {
            html += '<span class="coord-rank">' + rankNum + '</span>';
          }
          if (gridRow === 7) {
            html += '<span class="coord-file">' + fileChar + '</span>';
          }

          if (piece) {
            const canDrag = boardState.interactive && piece.color === boardState.turn;
            html += '<div class="piece-wrap" draggable="' + (canDrag ? 'true' : 'false') + '">' +
              Pieces.getPieceSvg(piece.color, piece.type) +
              '</div>';
          }

          if (boardState.showLegalMoves && legalTargets.has(square)) {
            const isCapture = legalTargets.get(square);
            html += isCapture ? '<span class="legal-capture-ring"></span>' : '<span class="legal-dot"></span>';
          }

          cell.innerHTML = html;
        }
      }

      this.renderArrow(boardState.hintMove);
    }

    renderArrow(hintMove) {
      const svg = document.getElementById('board-arrows');
      if (!svg) return;
      if (!hintMove || !hintMove.from || !hintMove.to) {
        svg.innerHTML = '';
        return;
      }

      const toCoords = (sq) => {
        const fileIdx = FILES.indexOf(sq[0]);
        const rankIdx = 8 - parseInt(sq[1], 10); // 0 at rank 8, 7 at rank 1
        const gx = this._flipped ? 7 - fileIdx : fileIdx;
        const gy = this._flipped ? 7 - rankIdx : rankIdx;
        return { x: gx * 100 + 50, y: gy * 100 + 50 };
      };

      const p1 = toCoords(hintMove.from);
      const p2 = toCoords(hintMove.to);
      const dx = p2.x - p1.x;
      const dy = p2.y - p1.y;
      const len = Math.hypot(dx, dy) || 1;
      const ux = dx / len;
      const uy = dy / len;
      const endX = p2.x - ux * 18;
      const endY = p2.y - uy * 18;

      svg.innerHTML =
        '<defs>' +
          '<marker id="hint-arrowhead" markerWidth="6" markerHeight="6" refX="4.5" refY="3" orient="auto">' +
            '<polygon points="0 0, 6 3, 0 6" fill="rgba(14, 165, 233, 0.88)" />' +
          '</marker>' +
        '</defs>' +
        '<line x1="' + p1.x + '" y1="' + p1.y + '" x2="' + endX + '" y2="' + endY + '" ' +
          'stroke="rgba(14, 165, 233, 0.85)" stroke-width="14" stroke-linecap="round" marker-end="url(#hint-arrowhead)" />';
    }

    renderTurnBanner(status, customText) {
      const el = document.getElementById('turn');
      if (!el) return;
      el.classList.remove('is-check', 'is-gameover');

      if (customText) {
        el.textContent = customText;
        return;
      }

      if (status.isGameOver) {
        el.classList.add('is-gameover');
        if (status.isCheckmate) {
          el.textContent = 'Checkmate — ' + (status.winner === 'w' ? 'White' : 'Black') + ' Wins!';
        } else if (status.termination === 'resignation') {
          el.textContent = (status.winner === 'w' ? 'White' : 'Black') + ' Wins by Resignation';
        } else if (status.termination === 'timeout') {
          el.textContent = (status.winner === 'w' ? 'White' : 'Black') + ' Wins on Time';
        } else {
          el.textContent = 'Draw (' + this.formatTermination(status.termination) + ')';
        }
        return;
      }

      const sideName = status.turn === 'w' ? "White's Turn" : "Black's Turn";
      if (status.isCheck) {
        el.classList.add('is-check');
        el.textContent = sideName + ' — Check!';
      } else {
        el.textContent = sideName;
      }
    }

    formatTermination(term) {
      const map = {
        checkmate: 'Checkmate',
        stalemate: 'Stalemate',
        insufficient_material: 'Insufficient Material',
        threefold_repetition: 'Threefold Repetition',
        fifty_move_rule: 'Fifty-Move Rule',
        agreement: 'Mutual Agreement',
        resignation: 'Resignation',
        timeout: 'Time Out'
      };
      return map[term] || 'Game Over';
    }

    renderPlayerCards(config) {
      const topColor = config.flipped ? 'w' : 'b';
      const bottomColor = config.flipped ? 'b' : 'w';

      this._renderSinglePlayerCard('top', topColor, config);
      this._renderSinglePlayerCard('bottom', bottomColor, config);
    }

    _renderSinglePlayerCard(slot, color, config) {
      const card = document.getElementById('player-card-' + slot);
      const dot = document.getElementById('player-' + slot + '-dot');
      const nameEl = document.getElementById('player-' + slot + '-name');
      const capEl = document.getElementById('captured-' + slot);
      const matEl = document.getElementById('material-' + slot);

      if (card) {
        card.classList.toggle('active-turn', !config.isGameOver && config.turn === color);
      }
      if (dot) {
        dot.className = 'color-dot ' + (color === 'w' ? 'color-dot-white' : 'color-dot-black');
      }
      if (nameEl) {
        nameEl.textContent = color === 'w' ? config.whiteLabel : config.blackLabel;
      }

      if (capEl && config.material) {
        const list = color === 'w' ? config.material.capturedByWhite : config.material.capturedByBlack;
        const capturedPieceColor = color === 'w' ? 'b' : 'w';
        capEl.innerHTML = list.map((type) => Pieces.getPieceSvg(capturedPieceColor, type)).join('');
      }

      if (matEl && config.material) {
        const adv = color === 'w' ? config.material.advantage : -config.material.advantage;
        matEl.textContent = adv > 0 ? '+' + adv : '';
      }
    }

    renderClocks(clockState, flipped) {
      const topColor = flipped ? 'w' : 'b';
      const bottomColor = flipped ? 'b' : 'w';

      const updateOne = (slot, color) => {
        const el = document.getElementById('clock-' + slot);
        if (!el) return;
        if (!clockState || !clockState.enabled) {
          el.textContent = '∞';
          el.classList.remove('clock-active', 'clock-low');
          return;
        }
        const ms = clockState[color];
        el.textContent = ClockMod.formatMs(ms);
        el.classList.toggle('clock-active', clockState.running && clockState.activeColor === color);
        el.classList.toggle('clock-low', ms > 0 && ms <= 20000);
      };

      updateOne('top', topColor);
      updateOne('bottom', bottomColor);
    }

    renderEvaluationBar(evalInfo) {
      const fillEl = document.getElementById('eval-fill');
      const scoreEl = document.getElementById('eval-score');
      const badgeEl = document.getElementById('eval-source-badge');
      if (!fillEl || !scoreEl || !badgeEl) return;

      let pct = 50;
      let label = '0.0';

      if (evalInfo) {
        if (typeof evalInfo.mate === 'number' && evalInfo.mate !== 0) {
          pct = evalInfo.mate > 0 ? 100 : 0;
          label = (evalInfo.mate > 0 ? '+M' : '-M') + Math.abs(evalInfo.mate);
        } else if (typeof evalInfo.cp === 'number') {
          // Logistic mapping so +/- 800cp fills nicely without saturating too early
          const clamped = Math.max(-1500, Math.min(1500, evalInfo.cp));
          pct = 50 + 50 * (2 / (1 + Math.exp(-0.004 * clamped)) - 1);
          const pawns = evalInfo.cp / 100;
          label = (pawns > 0.05 ? '+' : '') + pawns.toFixed(1);
        }
        const isSf = evalInfo.source === 'stockfish';
        badgeEl.textContent = isSf ? 'SF' : 'MM';
        badgeEl.classList.toggle('is-stockfish', isSf);
        badgeEl.title = isSf ? 'Stockfish UCI Engine' : 'Built-in Educational Minimax Evaluator';
      }

      fillEl.style.height = Math.max(2, Math.min(98, pct)).toFixed(1) + '%';
      scoreEl.textContent = label;
    }

    renderMoveHistory(history, reviewData) {
      const container = document.getElementById('move-history-list');
      const countEl = document.getElementById('move-count-badge');
      if (!container) return;

      if (countEl) {
        const fullMoves = Math.ceil(history.length / 2);
        countEl.textContent = history.length + ' plies (' + fullMoves + ' moves)';
      }

      if (!history || history.length === 0) {
        container.innerHTML = '<div class="empty-state">Make a move to begin the game.</div>';
        return;
      }

      const reviewByPly = {};
      if (reviewData && Array.isArray(reviewData.moves)) {
        reviewData.moves.forEach((m) => { reviewByPly[m.ply] = m; });
      }

      let html = '';
      for (let i = 0; i < history.length; i += 2) {
        const moveNum = Math.floor(i / 2) + 1;
        const wMove = history[i];
        const bMove = history[i + 1];

        const renderCell = (mv, ply) => {
          if (!mv) return '<div class="move-cell"></div>';
          const isLatest = ply === history.length;
          const rev = reviewByPly[ply];
          const badgeHtml = rev
            ? '<span class="move-badge badge-' + rev.classification.key + '" title="' +
                escapeHtml(rev.classification.label + ' (CPL ' + rev.cpl + ')') + '">' +
                escapeHtml(rev.classification.symbol) + '</span>'
            : '';
          return '<div class="move-cell' + (isLatest ? ' is-latest' : '') + '">' +
            '<span>' + escapeHtml(mv.san) + '</span>' + badgeHtml +
          '</div>';
        };

        html += '<div class="move-row">' +
          '<span class="move-num">' + moveNum + '.</span>' +
          renderCell(wMove, i + 1) +
          renderCell(bMove, i + 2) +
        '</div>';
      }

      container.innerHTML = html;
      container.scrollTop = container.scrollHeight;
    }

    renderOpening(opening) {
      const ecoEl = document.getElementById('opening-eco');
      const nameEl = document.getElementById('opening-name');
      if (ecoEl) ecoEl.textContent = opening ? opening.eco : 'A00';
      if (nameEl) nameEl.textContent = opening ? opening.name : 'Starting Position';
    }

    showPromotionDialog(color, onPick) {
      const overlay = document.getElementById('promotion-overlay');
      const choicesEl = document.getElementById('promotion-choices');
      if (!overlay || !choicesEl) return;

      const options = [
        { type: 'q', label: 'Queen' },
        { type: 'r', label: 'Rook' },
        { type: 'b', label: 'Bishop' },
        { type: 'n', label: 'Knight' }
      ];

      choicesEl.innerHTML = options.map((opt) => {
        return '<button class="promo-btn" data-promo="' + opt.type + '">' +
          Pieces.getPieceSvg(color, opt.type) +
          '<span>' + opt.label + '</span>' +
        '</button>';
      }).join('');

      choicesEl.querySelectorAll('.promo-btn').forEach((btn) => {
        btn.addEventListener('click', () => {
          overlay.classList.add('hidden');
          onPick(btn.dataset.promo);
        });
      });

      overlay.classList.remove('hidden');
    }

    hidePromotionDialog() {
      const overlay = document.getElementById('promotion-overlay');
      if (overlay) overlay.classList.add('hidden');
    }

    showResultDialog(status, metaText) {
      const overlay = document.getElementById('result-overlay');
      const iconEl = document.getElementById('result-icon');
      const titleEl = document.getElementById('result-title');
      const subEl = document.getElementById('result-subtitle');
      const metaEl = document.getElementById('result-meta');
      if (!overlay) return;

      if (status.winner === 'w') {
        iconEl.textContent = '♔';
        titleEl.textContent = 'White Wins';
        subEl.textContent = 'Victory by ' + this.formatTermination(status.termination);
      } else if (status.winner === 'b') {
        iconEl.textContent = '♚';
        titleEl.textContent = 'Black Wins';
        subEl.textContent = 'Victory by ' + this.formatTermination(status.termination);
      } else {
        iconEl.textContent = '½';
        titleEl.textContent = 'Game Drawn';
        subEl.textContent = 'Draw by ' + this.formatTermination(status.termination);
      }

      if (metaEl) metaEl.textContent = metaText || '';
      overlay.classList.remove('hidden');
    }

    hideResultDialog() {
      const overlay = document.getElementById('result-overlay');
      if (overlay) overlay.classList.add('hidden');
    }

    renderEngineStatus(status) {
      const dot = document.getElementById('engine-status-dot');
      const title = document.getElementById('engine-status-title');
      const detail = document.getElementById('engine-status-detail');
      if (!dot || !title || !detail) return;

      dot.classList.toggle('is-ready', Boolean(status && status.available));
      if (status && status.available) {
        title.textContent = 'Stockfish UCI Engine Ready (' + status.mode.toUpperCase() + ')';
        detail.textContent = 'Stockfish powers strong AI, best-move hints, and move-by-move review. Educational Minimax AI remains selectable separately.';
      } else {
        title.textContent = 'Stockfish Engine Unavailable — Educational Minimax Active';
        detail.textContent = (status && status.reason)
          ? status.reason
          : 'Serve over HTTP to enable Stockfish Web Worker. Educational Minimax AI and local evaluation work fully offline.';
      }
    }

    renderStatsAndProfile(profile, stats) {
      const nameInput = document.getElementById('input-player-name');
      const grid = document.getElementById('stats-grid');
      if (nameInput && profile) {
        nameInput.value = profile.name || 'Player';
      }
      if (!grid || !stats) return;

      const items = [
        { label: 'Rating', value: profile ? profile.rating : 1200 },
        { label: 'Games', value: stats.gamesPlayed },
        { label: 'Wins', value: stats.wins },
        { label: 'Losses', value: stats.losses },
        { label: 'Draws', value: stats.draws },
        { label: 'Puzzles', value: stats.puzzlesSolved }
      ];

      grid.innerHTML = items.map((item) =>
        '<div class="stat-card">' +
          '<div class="stat-value">' + escapeHtml(item.value) + '</div>' +
          '<div class="stat-label">' + escapeHtml(item.label) + '</div>' +
        '</div>'
      ).join('');
    }

    renderSavedGames(games, onLoad, onDelete) {
      const container = document.getElementById('saved-games-list');
      if (!container) return;

      if (!games || games.length === 0) {
        container.innerHTML = '<div class="empty-state">No saved games yet.</div>';
        return;
      }

      container.innerHTML = games.map((g) => {
        const dateStr = g.savedAt ? new Date(g.savedAt).toLocaleDateString() : '';
        return '<div class="saved-game-item">' +
          '<div>' +
            '<div><strong>' + escapeHtml(g.title) + '</strong> (' + escapeHtml(g.result) + ')</div>' +
            '<div class="saved-game-meta">' + escapeHtml(g.opening || 'Game') + ' · ' + g.moveCount + ' moves · ' + escapeHtml(dateStr) + '</div>' +
          '</div>' +
          '<div class="btn-row">' +
            '<button class="btn btn-secondary btn-sm btn-load-saved" data-id="' + escapeHtml(g.id) + '">Load</button>' +
            '<button class="btn btn-ghost btn-sm btn-del-saved" data-id="' + escapeHtml(g.id) + '" aria-label="Delete">✕</button>' +
          '</div>' +
        '</div>';
      }).join('');

      container.querySelectorAll('.btn-load-saved').forEach((btn) => {
        btn.addEventListener('click', () => onLoad(btn.dataset.id));
      });
      container.querySelectorAll('.btn-del-saved').forEach((btn) => {
        btn.addEventListener('click', () => onDelete(btn.dataset.id));
      });
    }

    setToast(message, type) {
      const el = document.getElementById('status-toast');
      if (!el) return;
      el.className = 'status-toast' + (type ? ' is-' + type : '');
      el.textContent = message || '';
    }
  }

  return { ChessUI: ChessUI };
});
