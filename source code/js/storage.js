/**
 * LocalStorage Persistence for Preferences, Player Profile, Statistics, Saved Games, and Puzzles.
 * Includes in-memory fallback when localStorage is unavailable (e.g. Node tests or restricted iframes).
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ChessPlatform = root.ChessPlatform || {};
    root.ChessPlatform.Storage = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const STORAGE_KEY = 'chessgame_js_platform_v2';

  const DEFAULT_STATE = {
    preferences: {
      theme: 'classic',
      uiMode: 'dark',
      showCoordinates: true,
      soundEnabled: true,
      autoFlipPvp: false,
      showLegalMoves: true,
      mode: 'pvc',
      aiEngine: 'minimax',
      aiDifficulty: 'casual',
      playerColor: 'w',
      timeControl: 'rapid10'
    },
    profile: {
      name: 'Player',
      rating: 1200,
      createdAt: null
    },
    stats: {
      gamesPlayed: 0,
      wins: 0,
      losses: 0,
      draws: 0,
      aiWins: 0,
      aiLosses: 0,
      aiDraws: 0,
      puzzlesSolved: 0,
      solvedPuzzleIds: [],
      completedDailyDates: []
    },
    savedGames: [],
    activeSnapshot: null
  };

  function createMemoryStore() {
    const map = {};
    return {
      getItem: function (k) { return Object.prototype.hasOwnProperty.call(map, k) ? map[k] : null; },
      setItem: function (k, v) { map[k] = String(v); },
      removeItem: function (k) { delete map[k]; }
    };
  }

  function clone(obj) {
    return JSON.parse(JSON.stringify(obj));
  }

  class PlatformStorage {
    constructor(backend) {
      if (backend) {
        this._backend = backend;
      } else if (typeof window !== 'undefined' && window.localStorage) {
        this._backend = window.localStorage;
      } else {
        this._backend = createMemoryStore();
      }
      this._state = this._load();
    }

    _load() {
      try {
        const raw = this._backend.getItem(STORAGE_KEY);
        if (!raw) {
          const init = clone(DEFAULT_STATE);
          init.profile.createdAt = new Date().toISOString();
          return init;
        }
        const parsed = JSON.parse(raw);
        return {
          preferences: Object.assign({}, DEFAULT_STATE.preferences, parsed.preferences || {}),
          profile: Object.assign({}, DEFAULT_STATE.profile, parsed.profile || {}),
          stats: Object.assign({}, DEFAULT_STATE.stats, parsed.stats || {}),
          savedGames: Array.isArray(parsed.savedGames) ? parsed.savedGames : [],
          activeSnapshot: parsed.activeSnapshot || null
        };
      } catch (_) {
        const init = clone(DEFAULT_STATE);
        init.profile.createdAt = new Date().toISOString();
        return init;
      }
    }

    _persist() {
      try {
        this._backend.setItem(STORAGE_KEY, JSON.stringify(this._state));
      } catch (_) {
        // Ignore quota errors cleanly
      }
    }

    getPreferences() {
      return Object.assign({}, this._state.preferences);
    }

    updatePreferences(patch) {
      this._state.preferences = Object.assign({}, this._state.preferences, patch || {});
      this._persist();
      return this.getPreferences();
    }

    getProfile() {
      return Object.assign({}, this._state.profile);
    }

    updateProfile(patch) {
      this._state.profile = Object.assign({}, this._state.profile, patch || {});
      this._persist();
      return this.getProfile();
    }

    getStats() {
      return clone(this._state.stats);
    }

    recordGameResult(outcome, vsAi) {
      const s = this._state.stats;
      s.gamesPlayed++;
      if (outcome === 'win') {
        s.wins++;
        if (vsAi) s.aiWins++;
        this._state.profile.rating = Math.min(2800, (this._state.profile.rating || 1200) + 12);
      } else if (outcome === 'loss') {
        s.losses++;
        if (vsAi) s.aiLosses++;
        this._state.profile.rating = Math.max(400, (this._state.profile.rating || 1200) - 10);
      } else {
        s.draws++;
        if (vsAi) s.aiDraws++;
      }
      this._persist();
      return this.getStats();
    }

    recordPuzzleSolved(puzzleId, dailyDateKey) {
      const s = this._state.stats;
      if (puzzleId && s.solvedPuzzleIds.indexOf(puzzleId) === -1) {
        s.solvedPuzzleIds.push(puzzleId);
        s.puzzlesSolved = s.solvedPuzzleIds.length;
      }
      if (dailyDateKey && s.completedDailyDates.indexOf(dailyDateKey) === -1) {
        s.completedDailyDates.push(dailyDateKey);
      }
      this._persist();
      return this.getStats();
    }

    saveGame(entry) {
      const record = {
        id: 'gm-' + Date.now() + '-' + Math.floor(Math.random() * 1000),
        title: entry.title || 'Chess Game',
        pgn: entry.pgn || '',
        fen: entry.fen || '',
        opening: entry.opening || '',
        result: entry.result || '*',
        mode: entry.mode || 'pvp',
        moveCount: entry.moveCount || 0,
        savedAt: new Date().toISOString()
      };
      this._state.savedGames.unshift(record);
      if (this._state.savedGames.length > 30) {
        this._state.savedGames.length = 30;
      }
      this._persist();
      return record;
    }

    getSavedGames() {
      return clone(this._state.savedGames);
    }

    deleteSavedGame(id) {
      this._state.savedGames = this._state.savedGames.filter(function (g) {
        return g.id !== id;
      });
      this._persist();
    }

    saveActiveSnapshot(snapshot) {
      this._state.activeSnapshot = snapshot || null;
      this._persist();
    }

    getActiveSnapshot() {
      return this._state.activeSnapshot ? clone(this._state.activeSnapshot) : null;
    }

    resetStats() {
      this._state.stats = clone(DEFAULT_STATE.stats);
      this._state.profile.rating = 1200;
      this._persist();
    }
  }

  return {
    PlatformStorage: PlatformStorage,
    DEFAULT_STATE: DEFAULT_STATE
  };
});
