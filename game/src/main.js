// main.js — Word Tactics flow: typing a word, playing it, the rival's
// reply, rounds, and the end screen. Wires the board, the rival and the
// renderer together; the rules themselves live in board.js.
import {
  SIZE, TOTAL_ROUNDS, OWNER_YOU, OWNER_RIVAL,
  newGame, validatePlacement, applyPlacement, finishGame, territory,
} from "./board.js";
import { findRivalMove, findHint } from "./rival.js";
import {
  buildPage, getEls, render, renderPreview, setDirectionLabel,
  setSoundLabel, showHow, showEnd, hideEnd, cellElement, setMessage,
} from "./render.js";
import {
  soundPlace, soundValid, soundCapture, soundInvalid,
  soundWin, soundLose, soundClick, toggleMute, isMuted,
} from "./sound.js";
import { stageShot } from "./shots.js";

const SEED = 7;
const RIVAL_DELAY_MS = 650;

let state = null;
let draft = null; // { row, col, dir, letters: [{ row, col, letter }] }
let busy = false; // true while the rival is thinking
let started = false;

const els = buildPage();

/** Start a fresh game (same seed every time, so the opening is fair). */
function startGame() {
  state = newGame(SEED);
  draft = null;
  busy = false;
  started = true;
  state.message = "Click a square, then type your word. Cross WORD to claim tiles!";
  state.messageKind = "info";
  hideEnd();
  showHow(false);
  setDirectionLabel("H");
  render(state, draft);
  renderPreview("", null);
}

/** The draft word's letters, in board order, including crossed letters. */
function draftWord() {
  if (!draft) return "";
  const dr = draft.dir === "V" ? 1 : 0;
  const dc = draft.dir === "H" ? 1 : 0;
  let text = "";
  let r = draft.row; let c = draft.col;
  const typed = new Map(draft.letters.map((p) => [p.row + "," + p.col, p.letter]));
  while (r >= 0 && c >= 0 && r < SIZE && c < SIZE) {
    const slot = state.board[r][c];
    const key = r + "," + c;
    if (typed.has(key)) text += typed.get(key);
    else if (slot) text += slot.letter;
    else break;
    r += dr; c += dc;
  }
  return text;
}

/** Validate the draft as it stands; null when there is nothing typed. */
function draftCheck() {
  if (!draft || draft.letters.length === 0) return null;
  return validatePlacement(state, draftWord(), draft.row, draft.col, draft.dir, "you");
}

function refresh() {
  render(state, draft);
  const word = draftWord();
  renderPreview(word, word ? draftCheck() : null);
}

/** Begin a draft at (row, col), or move the anchor there. */
function anchorAt(row, col) {
  if (busy || state.over || !started) return;
  if (draft && draft.row === row && draft.col === col) {
    draft.dir = draft.dir === "H" ? "V" : "H";
    setDirectionLabel(draft.dir);
    draft.letters = [];
  } else {
    draft = { row, col, dir: draft ? draft.dir : "H", letters: [] };
  }
  soundClick();
  refresh();
}

/** Type one letter into the draft, advancing past filled squares. */
function typeLetter(letter) {
  if (busy || state.over || !started) return;
  if (!draft) draft = { row: 4, col: 3, dir: "H", letters: [] };
  const dr = draft.dir === "V" ? 1 : 0;
  const dc = draft.dir === "H" ? 1 : 0;
  // Find the next empty square from the anchor, skipping filled ones.
  let r = draft.row; let c = draft.col;
  const typed = new Set(draft.letters.map((p) => p.row + "," + p.col));
  while (r >= 0 && c >= 0 && r < SIZE && c < SIZE) {
    const key = r + "," + c;
    if (!state.board[r][c] && !typed.has(key)) break;
    r += dr; c += dc;
  }
  if (r < 0 || c < 0 || r >= SIZE || c >= SIZE) return;
  draft.letters.push({ row: r, col: c, letter });
  soundPlace();
  refresh();
}

function backspace() {
  if (!draft || draft.letters.length === 0) return;
  draft.letters.pop();
  refresh();
}

function clearDraft() {
  if (!draft) return;
  draft.letters = [];
  refresh();
}

/** Play the drafted word. Returns true when a word was played. */
function playDraft() {
  if (busy || state.over || !started) return false;
  const check = draftCheck();
  if (!check) { setMessage("Type a word first — click a square, then type letters.", "bad"); return false; }
  if (!check.ok) {
    state.message = check.reason;
    state.messageKind = "bad";
    soundInvalid();
    render(state, draft);
    return false;
  }
  const move = applyPlacement(state, check, "you");
  draft = null;
  if (move.flips > 0) {
    state.message = move.word + " captured " + move.flips + (move.flips === 1 ? " tile" : " tiles") + "! +" + move.points + " points.";
    soundCapture();
  } else {
    state.message = move.word + " played for +" + move.points + " points.";
    soundValid();
  }
  state.messageKind = "good";
  refresh();
  rivalTurn();
  return true;
}

/** The rival answers, then the round advances (or the game ends). */
function rivalTurn() {
  busy = true;
  setTimeout(() => {
    const move = findRivalMove(state);
    if (move) {
      const played = applyPlacement(state, move.check, "rival");
      state.message = "VIX played " + played.word + " (+" + played.points + ")" +
        (played.flips > 0 ? " and flipped " + played.flips + " of your tiles!" : ". Your move!");
      state.messageKind = played.flips > 0 ? "bad" : "info";
      if (played.flips > 0) soundInvalid(); else soundPlace();
    } else {
      state.message = "VIX could not find a word and passed. Your move!";
      state.messageKind = "info";
    }
    state.round += 1;
    busy = false;
    if (state.round > TOTAL_ROUNDS) endGame();
    else refresh();
  }, RIVAL_DELAY_MS);
}

function endGame() {
  finishGame(state);
  const won = state.winner === "you";
  const t = territory(state);
  state.message = won
    ? "You win " + t.you + "–" + t.rival + " on territory!"
    : "VIX wins " + t.rival + "–" + t.you + " on territory.";
  state.messageKind = won ? "good" : "bad";
  if (won) soundWin(); else soundLose();
  render(state, null);
  showEnd(state);
}

function passTurn() {
  if (busy || state.over || !started) return;
  draft = null;
  state.message = "You passed. VIX plays.";
  state.messageKind = "info";
  refresh();
  rivalTurn();
}

function showHint() {
  if (busy || state.over || !started) return;
  const hint = findHint(state);
  if (!hint) { setMessage("No word fits your rack right now — pass or play short.", "bad"); return; }
  draft = { row: hint.row, col: hint.col, dir: hint.dir, letters: hint.check.needed };
  setDirectionLabel(draft.dir);
  state.message = "Hint: " + hint.word + " is worth +" + hint.check.points + ". Press Enter to play it.";
  state.messageKind = "info";
  soundClick();
  refresh();
}

// ---- wiring ----
for (let r = 0; r < SIZE; r += 1) {
  for (let c = 0; c < SIZE; c += 1) {
    cellElement(r, c).addEventListener("click", () => anchorAt(r, c));
  }
}
document.addEventListener("keydown", (event) => {
  if (!started || state.over) {
    if (event.key === "Enter" && state && state.over) startGame();
    return;
  }
  if (event.key === "Tab") { event.preventDefault(); if (draft) { draft.dir = draft.dir === "H" ? "V" : "H"; setDirectionLabel(draft.dir); draft.letters = []; refresh(); } }
  else if (event.key === "Enter") playDraft();
  else if (event.key === "Escape") clearDraft();
  else if (event.key === "Backspace") { event.preventDefault(); backspace(); }
  else if (/^[a-zA-Z]$/.test(event.key)) typeLetter(event.key.toUpperCase());
});
getEls().btnPlay.addEventListener("click", playDraft);
getEls().btnDir.addEventListener("click", () => {
  if (!draft) draft = { row: 4, col: 3, dir: "H", letters: [] };
  draft.dir = draft.dir === "H" ? "V" : "H";
  draft.letters = [];
  setDirectionLabel(draft.dir);
  soundClick();
  refresh();
});
document.getElementById("btn-hint").addEventListener("click", showHint);
document.getElementById("btn-pass").addEventListener("click", passTurn);
document.getElementById("btn-how").addEventListener("click", () => showHow(true));
document.getElementById("btn-start").addEventListener("click", () => { soundClick(); showHow(false); });
document.getElementById("btn-again").addEventListener("click", startGame);
getEls().btnSound.addEventListener("click", () => {
  setSoundLabel(toggleMute());
  if (!isMuted()) soundClick();
});

// ---- start: a screenshot scene, or the how-to-play screen ----
const params = new URLSearchParams(window.location.search);
const shot = params.get("shot");
if (shot) {
  state = newGame(SEED);
  started = true;
  stageShot(shot, state);
  showHow(shot === "howto");
  if (state.over) showEnd(state);
  render(state, null);
  renderPreview("", null);
  document.title = "Word Tactics — " + shot;
} else {
  startGame();
  showHow(true);
}
