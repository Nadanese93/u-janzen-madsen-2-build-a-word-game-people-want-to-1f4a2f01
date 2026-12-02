// render.js — draws the Word Tactics board and panels from game state.
// Pure DOM: every letter is a real element, so screenshots stay sharp.
import { SIZE, OWNER_YOU, OWNER_RIVAL, territory } from "./board.js";

let els = null;
let boardCells = [];

/** Build the static page skeleton once. Returns the element handles. */
export function buildPage() {
  const app = document.getElementById("app");
  app.innerHTML =
    '<header><h1>WORD <span class="vs">TACTICS</span></h1>' +
    '<span class="tagline">Claim letters. Flip your rival&rsquo;s words. Own the board.</span></header>' +
    '<div id="layout">' +
    '<div id="board-wrap"><div id="board" role="grid" aria-label="Letter board"></div></div>' +
    '<div id="side">' +
    '<div class="scoreboard">' +
    '<div class="score-card you"><div class="who">YOU</div><div class="points" id="score-you">0</div>' +
    '<div class="tiles"><b id="tiles-you">0</b> tiles claimed</div></div>' +
    '<div class="score-card rival"><div class="who">RIVAL &mdash; VIX</div><div class="points" id="score-rival">0</div>' +
    '<div class="tiles"><b id="tiles-rival">0</b> tiles claimed</div></div>' +
    '</div>' +
    '<div id="round-line">Round 1 of 10</div>' +
    '<div id="message" class="info" role="status"></div>' +
    '<div id="preview"></div>' +
    '<div id="rack-label">YOUR RACK &mdash; TYPE LETTERS TO PLAY THEM</div>' +
    '<div id="rack"></div>' +
    '<div id="controls">' +
    '<button id="btn-play">Play word (Enter)</button>' +
    '<button id="btn-dir" class="ghost-btn">Direction: Across &rarr;</button>' +
    '<button id="btn-hint" class="ghost-btn">Hint</button>' +
    '<button id="btn-pass" class="ghost-btn">Pass</button>' +
    '<button id="btn-how" class="ghost-btn">How to play</button>' +
    '<button id="btn-sound" class="ghost-btn">Sound: on</button>' +
    '</div>' +
    '<div id="last-moves"></div>' +
    '</div></div>' +
    '<div class="overlay" id="how-overlay"><div class="sheet" role="dialog" aria-label="How to play">' +
    '<h2>WORD TACTICS</h2>' +
    '<p class="big">A crossword duel for territory. You spell words. ' +
    'Every word you play <span class="you-t">claims its tiles</span> &mdash; ' +
    'and a word that crosses your rival&rsquo;s tiles <span class="rival-t">FLIPS them to yours</span>.</p>' +
    '<h3>The twist: capture</h3>' +
    '<p>Tiles you claim are gold. Tiles VIX claims are red. Play a word across a red tile and it turns gold &mdash; ' +
    'worth 3 points each. Long words earn bonuses. Most territory after 10 rounds wins.</p>' +
    '<h3>How to play</h3>' +
    '<ul><li>Click a board square to set your start, then <b>type letters</b> &mdash; they appear on the board.</li>' +
    '<li>Your word must be a real word, connect to the board, and use letters from your rack.</li>' +
    '<li>Press <b>Enter</b> to play it, <b>Esc</b> to clear it, <b>Tab</b> to switch across / down.</li>' +
    '<li>Then VIX plays a word back. 10 rounds, then the board is scored.</li></ul>' +
    '<div class="keys"><code>Click</code> pick a start square &nbsp; <code>A&ndash;Z</code> type your word &nbsp; ' +
    '<code>Enter</code> play it &nbsp; <code>Esc</code> clear &nbsp; <code>Tab</code> direction</div>' +
    '<button class="cta" id="btn-start">Start playing</button>' +
    '</div></div>' +
    '<div class="overlay hidden" id="end-overlay"><div class="sheet" role="dialog" aria-label="Game over">' +
    '<h2 id="end-title">GAME OVER</h2>' +
    '<p class="big" id="end-line"></p>' +
    '<div class="end-scores">' +
    '<div class="score-card you"><div class="who">YOU</div><div class="points" id="end-you-points">0</div>' +
    '<div class="tiles"><b id="end-you-tiles">0</b> tiles claimed</div></div>' +
    '<div class="score-card rival"><div class="who">RIVAL &mdash; VIX</div><div class="points" id="end-rival-points">0</div>' +
    '<div class="tiles"><b id="end-rival-tiles">0</b> tiles claimed</div></div>' +
    '</div>' +
    '<p id="end-detail"></p>' +
    '<button class="cta" id="btn-again">Play again</button>' +
    '</div></div>' +
    '<p id="status" role="status" aria-live="polite"></p>';

  const board = document.getElementById("board");
  boardCells = [];
  for (let r = 0; r < SIZE; r += 1) {
    for (let c = 0; c < SIZE; c += 1) {
      const cell = document.createElement("div");
      cell.className = "cell empty";
      cell.dataset.row = String(r);
      cell.dataset.col = String(c);
      cell.setAttribute("role", "gridcell");
      board.appendChild(cell);
      boardCells.push(cell);
    }
  }
  els = {
    scoreYou: document.getElementById("score-you"),
    scoreRival: document.getElementById("score-rival"),
    tilesYou: document.getElementById("tiles-you"),
    tilesRival: document.getElementById("tiles-rival"),
    roundLine: document.getElementById("round-line"),
    message: document.getElementById("message"),
    preview: document.getElementById("preview"),
    rack: document.getElementById("rack"),
    lastMoves: document.getElementById("last-moves"),
    howOverlay: document.getElementById("how-overlay"),
    endOverlay: document.getElementById("end-overlay"),
    endTitle: document.getElementById("end-title"),
    endLine: document.getElementById("end-line"),
    endYouPoints: document.getElementById("end-you-points"),
    endRivalPoints: document.getElementById("end-rival-points"),
    endYouTiles: document.getElementById("end-you-tiles"),
    endRivalTiles: document.getElementById("end-rival-tiles"),
    endDetail: document.getElementById("end-detail"),
    status: document.getElementById("status"),
    btnDir: document.getElementById("btn-dir"),
    btnSound: document.getElementById("btn-sound"),
    btnPlay: document.getElementById("btn-play"),
  };
  return els;
}

export function getEls() { return els; }

/** Redraw the whole board + panels from `state` and the current `draft`. */
export function render(state, draft) {
  const t = territory(state);
  els.scoreYou.textContent = String(state.scoreYou);
  els.scoreRival.textContent = String(state.scoreRival);
  els.tilesYou.textContent = String(t.you);
  els.tilesRival.textContent = String(t.rival);
  els.roundLine.textContent = state.over
    ? "Game over — " + TOTAL_ROUNDS_LABEL
    : "Round " + Math.min(state.round, 10) + " of 10  ·  " + state.bag.length + " tiles left in the bag";
  setMessage(state.message, state.messageKind);

  const last = state.lastWord;
  const ghost = new Map();
  if (draft) {
    for (const put of draft.letters) ghost.set(put.row + "," + put.col, put.letter);
  }
  for (let r = 0; r < SIZE; r += 1) {
    for (let c = 0; c < SIZE; c += 1) {
      const cell = boardCells[r * SIZE + c];
      const slot = state.board[r][c];
      const key = r + "," + c;
      const isLast = last && last.word && cellIsInWord(last, r, c);
      if (ghost.has(key)) {
        cell.className = "cell ghost" + (isLast ? " last" : "");
        cell.textContent = ghost.get(key);
      } else if (slot) {
        cell.className = "cell filled owned-" + slot.owner + (isLast ? " last" : "");
        cell.textContent = slot.letter;
      } else {
        cell.className = "cell empty" + (draft && draft.row === r && draft.col === c ? " anchor" : "");
        cell.textContent = "";
      }
    }
  }

  // Rack, with the letters the draft already uses dimmed.
  const used = {};
  if (draft) for (const put of draft.letters) used[put.letter] = (used[put.letter] || 0) + 1;
  const rackSeen = {};
  els.rack.innerHTML = "";
  for (const letter of state.rackYou) {
    const tile = document.createElement("div");
    rackSeen[letter] = (rackSeen[letter] || 0) + 1;
    const spent = (used[letter] || 0) >= rackSeen[letter];
    tile.className = "rack-tile" + (spent ? " used" : "");
    tile.textContent = letter;
    els.rack.appendChild(tile);
  }

  // Recent moves, newest first.
  const moves = state.log.slice(-4).reverse();
  els.lastMoves.innerHTML = moves.length === 0
    ? "The board starts with <b>WORD</b> in the middle. Cross it to claim your first tiles."
    : moves.map((m) => {
        const who = m.owner === OWNER_YOU ? "You" : "VIX";
        const flip = m.flips > 0 ? " — captured " + m.flips + (m.flips === 1 ? " tile!" : " tiles!") : "";
        return who + " played <b>" + m.word + "</b> (+" + m.points + ")" + flip;
      }).join("<br>");
}

function cellIsInWord(move, r, c) {
  const dr = move.dir === "V" ? 1 : 0;
  const dc = move.dir === "H" ? 1 : 0;
  for (let i = 0; i < move.word.length; i += 1) {
    if (move.row + dr * i === r && move.col + dc * i === c) return true;
  }
  return false;
}

const TOTAL_ROUNDS_LABEL = "10 rounds played";

export function setMessage(text, kind) {
  els.message.textContent = text;
  els.message.className = kind || "info";
  els.status.textContent = text;
}

/** The live preview line under the message: the word being typed + points. */
export function renderPreview(draftWord, check) {
  if (!draftWord) { els.preview.innerHTML = ""; return; }
  if (check && check.ok) {
    const flip = check.flips > 0 ? " · captures " + check.flips + (check.flips === 1 ? " tile" : " tiles") : "";
    els.preview.innerHTML = '<span class="word">' + draftWord + '</span> &nbsp;<span class="pts">+' + check.points + " pts" + flip + "</span>";
  } else {
    els.preview.innerHTML = '<span class="word">' + draftWord + "</span>";
  }
}

export function setDirectionLabel(dir) {
  els.btnDir.textContent = dir === "H" ? "Direction: Across →" : "Direction: Down ↓";
}

export function setSoundLabel(muted) {
  els.btnSound.textContent = muted ? "Sound: off" : "Sound: on";
}

export function showHow(show) { els.howOverlay.classList.toggle("hidden", !show); }

export function showEnd(state) {
  const t = territory(state);
  const won = state.winner === "you";
  els.endTitle.textContent = won ? "YOU WIN!" : "VIX WINS";
  els.endTitle.className = won ? "win" : "lose";
  els.endLine.textContent = won
    ? "You own the board — " + t.you + " tiles to VIX's " + t.rival + "."
    : "VIX owns the board — " + t.rival + " tiles to your " + t.you + ".";
  els.endYouPoints.textContent = String(state.scoreYou);
  els.endRivalPoints.textContent = String(state.scoreRival);
  els.endYouTiles.textContent = String(t.you);
  els.endRivalTiles.textContent = String(t.rival);
  const best = state.log.filter((m) => m.owner === "you").sort((a, b) => b.points - a.points)[0];
  els.endDetail.textContent = best
    ? "Your best word was " + best.word + " (+" + best.points + "). " + state.log.length + " words were played in 10 rounds."
    : state.log.length + " words were played in 10 rounds.";
  els.endOverlay.classList.remove("hidden");
}

export function hideEnd() { els.endOverlay.classList.add("hidden"); }

/** Board cell element at (row, col), for click wiring in main.js. */
export function cellElement(row, col) { return boardCells[row * SIZE + col]; }
