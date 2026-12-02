// rival.js — the rival player: finds its best word on the board.
// It reuses the same validator as the player, so it can never cheat:
// every rival word is a real word, fits its rack and connects.
// It prefers moves that flip your tiles, then long words, then points.
import { SIZE, validatePlacement } from "./board.js";
import { WORDS } from "./words.js";

// Words grouped by the letters they contain, so the search only tries
// words that can cross a letter already on the board.
const BY_LETTER = new Map();
for (const word of WORDS) {
  for (const letter of new Set(word.split(""))) {
    if (!BY_LETTER.has(letter)) BY_LETTER.set(letter, []);
    BY_LETTER.get(letter).push(word);
  }
}

/**
 * Find the rival's best move. Returns { word, row, col, dir, check } or
 * null when no word fits (the rival passes instead).
 */
export function findRivalMove(state) {
  const rack = state.rackRival;
  let best = null;
  const seen = new Set();
  for (let r = 0; r < SIZE; r += 1) {
    for (let c = 0; c < SIZE; c += 1) {
      const cell = state.board[r][c];
      if (!cell) continue;
      const candidates = BY_LETTER.get(cell.letter) || [];
      for (const word of candidates) {
        for (let at = 0; at < word.length; at += 1) {
          if (word[at] !== cell.letter) continue;
          for (const dir of ["H", "V"]) {
            const row = dir === "H" ? r : r - at;
            const col = dir === "H" ? c - at : c;
            const key = word + "|" + row + "," + col + dir;
            if (seen.has(key)) continue;
            seen.add(key);
            const check = validatePlacement(state, word, row, col, dir, "rival");
            if (!check.ok) continue;
            // Flips matter most: stealing territory is the game's twist.
            const value = check.flips * 10 + check.points + check.word.length;
            if (!best || value > best.value) best = { word, row, col, dir, check, value };
          }
        }
      }
    }
  }
  // Rack check: validatePlacement already enforces it, so `best` is legal.
  void rack;
  return best;
}

/** A hint for the player: the best word their own rack can play right now. */
export function findHint(state) {
  const rack = state.rackYou;
  let best = null;
  const seen = new Set();
  for (let r = 0; r < SIZE; r += 1) {
    for (let c = 0; c < SIZE; c += 1) {
      const cell = state.board[r][c];
      if (!cell) continue;
      const candidates = BY_LETTER.get(cell.letter) || [];
      for (const word of candidates) {
        for (let at = 0; at < word.length; at += 1) {
          if (word[at] !== cell.letter) continue;
          for (const dir of ["H", "V"]) {
            const row = dir === "H" ? r : r - at;
            const col = dir === "H" ? c - at : c;
            const key = word + "|" + row + "," + col + dir;
            if (seen.has(key)) continue;
            seen.add(key);
            const check = validatePlacement(state, word, row, col, dir, "you");
            if (!check.ok) continue;
            const value = check.flips * 10 + check.points + check.word.length;
            if (!best || value > best.value) best = { word, row, col, dir, check, value };
          }
        }
      }
    }
  }
  void rack;
  return best;
}
