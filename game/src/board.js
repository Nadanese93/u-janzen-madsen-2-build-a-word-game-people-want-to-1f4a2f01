// board.js — Word Tactics board state: the letter bag, the rack, placement
// rules, capture scoring and territory. No DOM here: render.js draws it.
import { isWord } from "./words.js";

export const SIZE = 9;
export const RACK_SIZE = 7;
export const TOTAL_ROUNDS = 10;
export const OWNER_NONE = "none";
export const OWNER_YOU = "you";
export const OWNER_RIVAL = "rival";

// Scrabble-style letter frequencies for the bag.
const BAG_LETTERS = "AAAAAAAAABBCCDDDDEEEEEEEEEEEEFFGGGHHIIIIIIIIIJKLLLLMMNNNNNNOOOOOOOOPPQRRRRRRSSSSTTTTTTUUUUVVWWXYYZ";
const SEED_WORD = "WORD";
const SEED_ROW = 4;
const SEED_COL = 3;

/** Deterministic PRNG (mulberry32) so a seed always deals the same game. */
export function makeRng(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function shuffleBag(rng) {
  const bag = BAG_LETTERS.split("");
  for (let i = bag.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = bag[i]; bag[i] = bag[j]; bag[j] = tmp;
  }
  return bag;
}

/** A fresh game state. `seed` drives the bag only; the seed word is fixed. */
export function newGame(seed) {
  const rng = makeRng(seed);
  const bag = shuffleBag(rng);
  const state = {
    seed,
    board: [], // board[r][c] = { letter, owner } | null
    bag,
    rackYou: [],
    rackRival: [],
    round: 1,
    scoreYou: 0,
    scoreRival: 0,
    lastWord: null, // { word, owner, points, flips, row, col, dir }
    message: "",
    messageKind: "info",
    over: false,
    winner: null,
    log: [],
  };
  for (let r = 0; r < SIZE; r += 1) {
    const row = [];
    for (let c = 0; c < SIZE; c += 1) row.push(null);
    state.board.push(row);
  }
  for (let i = 0; i < SEED_WORD.length; i += 1) {
    state.board[SEED_ROW][SEED_COL + i] = { letter: SEED_WORD[i], owner: OWNER_NONE };
  }
  drawTiles(state, "you");
  drawTiles(state, "rival");
  return state;
}

export function drawTiles(state, who) {
  const rack = who === "you" ? state.rackYou : state.rackRival;
  while (rack.length < RACK_SIZE && state.bag.length > 0) rack.push(state.bag.pop());
}

export function rackOf(state, who) { return who === "you" ? state.rackYou : state.rackRival; }

/** Letters on the board along a line, from (row, col) stepping (dr, dc). */
export function wordAt(state, row, col, dr, dc) {
  let r = row; let c = col;
  while (r - dr >= 0 && c - dc >= 0 && r - dr < SIZE && c - dc < SIZE && state.board[r - dr][c - dc]) { r -= dr; c -= dc; }
  let text = "";
  const cells = [];
  while (r >= 0 && c >= 0 && r < SIZE && c < SIZE && state.board[r][c]) {
    text += state.board[r][c].letter;
    cells.push({ row: r, col: c });
    r += dr; c += dc;
  }
  return { text, cells, row: r - dr * text.length, col: c - dc * text.length };
}

/** Territory counts: how many tiles each side owns. */
export function territory(state) {
  let you = 0; let rival = 0; let neutral = 0;
  for (let r = 0; r < SIZE; r += 1) {
    for (let c = 0; c < SIZE; c += 1) {
      const cell = state.board[r][c];
      if (!cell) continue;
      if (cell.owner === OWNER_YOU) you += 1;
      else if (cell.owner === OWNER_RIVAL) rival += 1;
      else neutral += 1;
    }
  }
  return { you, rival, neutral };
}

/**
 * Validate a placement of `word` starting at (row, col) in direction
 * `dir` ("H" or "V") for `who`, using their rack. Returns
 * { ok, reason } or { ok, word, cells, needed, flips, points, crossWords }.
 * `cells` are the board cells the word covers, in order.
 */
export function validatePlacement(state, word, row, col, dir, who) {
  const text = word.toUpperCase();
  const dr = dir === "V" ? 1 : 0;
  const dc = dir === "H" ? 1 : 0;
  if (text.length < 2) return { ok: false, reason: "A word needs at least 2 letters." };
  if (!isWord(text)) return { ok: false, reason: text + " is not in the word list." };
  const endR = row + dr * (text.length - 1);
  const endC = col + dc * (text.length - 1);
  if (row < 0 || col < 0 || endR >= SIZE || endC >= SIZE) return { ok: false, reason: "That word runs off the board." };

  const rack = rackOf(state, who).slice();
  const cells = [];
  const needed = [];
  let flips = 0;
  let touches = false;
  for (let i = 0; i < text.length; i += 1) {
    const r = row + dr * i; const c = col + dc * i;
    const cell = state.board[r][c];
    cells.push({ row: r, col: c });
    if (cell) {
      if (cell.letter !== text[i]) return { ok: false, reason: "The board already has " + cell.letter + " there." };
      touches = true;
      // Only the opponent's tiles count as flips: neutral seed tiles
      // are claimed, not captured.
      if (cell.owner !== who && cell.owner !== OWNER_NONE) flips += 1;
    } else {
      const at = rack.indexOf(text[i]);
      if (at < 0) return { ok: false, reason: "Your rack has no " + text[i] + " tile." };
      rack.splice(at, 1);
      needed.push({ row: r, col: c, letter: text[i] });
      // Adjacent to any filled tile counts as connecting.
      const neighbours = [[r - 1, c], [r + 1, c], [r, c - 1], [r, c + 1]];
      for (const [nr, nc] of neighbours) {
        if (nr >= 0 && nc >= 0 && nr < SIZE && nc < SIZE && state.board[nr][nc]) touches = true;
      }
    }
  }
  if (needed.length === 0) return { ok: false, reason: "Play at least one new tile." };
  if (!touches) return { ok: false, reason: "Words must connect to the board." };

  // Every cross word the placement creates must also be a real word.
  const crossWords = [];
  const crossDr = dir === "H" ? 1 : 0;
  const crossDc = dir === "H" ? 0 : 1;
  for (const put of needed) {
    const cross = wordAtWith(state, put.row, put.col, crossDr, crossDc, text, row, col, dr, dc);
    if (cross.text.length > 1) {
      if (!isWord(cross.text)) return { ok: false, reason: "That also makes " + cross.text + ", which is not a word." };
      crossWords.push(cross.text);
    }
  }
  const points = scoreMove(text.length, needed.length, flips);
  return { ok: true, word: text, cells, needed, flips, points, crossWords };
}

/** wordAt, but with the not-yet-placed letters of a candidate word filled in. */
function wordAtWith(state, row, col, dr, dc, text, startRow, startCol, mainDr, mainDc) {
  const letterAt = (r, c) => {
    const cell = state.board[r][c];
    if (cell) return cell.letter;
    // Is (r, c) on the candidate word's line?
    const along = mainDr === 1 ? r - startRow : c - startCol;
    const across = mainDr === 1 ? c - startCol : r - startRow;
    if (across === 0 && along >= 0 && along < text.length) return text[along];
    return null;
  };
  let r = row; let c = col;
  while (r - dr >= 0 && c - dc >= 0 && r - dr < SIZE && c - dc < SIZE && letterAt(r - dr, c - dc)) { r -= dr; c -= dc; }
  let out = "";
  while (r >= 0 && c >= 0 && r < SIZE && c < SIZE && letterAt(r, c)) { out += letterAt(r, c); r += dr; c += dc; }
  return { text: out };
}

/** Points: 2 per new tile, 3 per flipped tile, bonus for long words. */
export function scoreMove(wordLen, newTiles, flips) {
  let points = newTiles * 2 + flips * 3;
  if (wordLen >= 7) points += 10;
  else if (wordLen === 6) points += 6;
  else if (wordLen === 5) points += 4;
  return points;
}

/**
 * Apply a validated placement: claim/flip tiles, spend rack tiles, draw
 * replacements, record the move. Returns the move record.
 */
export function applyPlacement(state, check, who) {
  for (const cell of check.cells) {
    const slot = state.board[cell.row][cell.col];
    if (slot) slot.owner = who;
    else state.board[cell.row][cell.col] = { letter: check.word[cellIndex(check, cell)], owner: who };
  }
  const rack = rackOf(state, who);
  for (const put of check.needed) {
    const at = rack.indexOf(put.letter);
    if (at >= 0) rack.splice(at, 1);
  }
  drawTiles(state, who);
  const move = {
    word: check.word, owner: who, points: check.points, flips: check.flips,
    row: check.cells[0].row, col: check.cells[0].col,
    dir: check.cells.length > 1 && check.cells[1].row !== check.cells[0].row ? "V" : "H",
  };
  if (who === "you") state.scoreYou += check.points; else state.scoreRival += check.points;
  state.lastWord = move;
  state.log.push(move);
  return move;
}

function cellIndex(check, cell) {
  for (let i = 0; i < check.cells.length; i += 1) {
    if (check.cells[i].row === cell.row && check.cells[i].col === cell.col) return i;
  }
  return 0;
}

/** Place a word without rack rules (screenshot scenes use the real board). */
export function placeWordDirect(state, word, row, col, dir, who) {
  const text = word.toUpperCase();
  const dr = dir === "V" ? 1 : 0;
  const dc = dir === "H" ? 1 : 0;
  let flips = 0;
  let newTiles = 0;
  for (let i = 0; i < text.length; i += 1) {
    const r = row + dr * i; const c = col + dc * i;
    const slot = state.board[r][c];
    if (slot) {
      if (slot.owner !== who && slot.owner !== OWNER_NONE) flips += 1;
      slot.owner = who;
    } else {
      newTiles += 1;
      state.board[r][c] = { letter: text[i], owner: who };
    }
  }
  const move = { word: text, owner: who, points: scoreMove(text.length, newTiles, flips), flips, row, col, dir };
  if (who === "you") state.scoreYou += move.points; else state.scoreRival += move.points;
  state.lastWord = move;
  state.log.push(move);
  return move;
}

/** Finish the game: most territory wins, ties go to points. */
export function finishGame(state) {
  state.over = true;
  const t = territory(state);
  if (t.you > t.rival) state.winner = "you";
  else if (t.rival > t.you) state.winner = "rival";
  else state.winner = state.scoreYou >= state.scoreRival ? "you" : "rival";
  return state.winner;
}
