// shots.js — scripted screenshot scenes for ?shot=howto|play|capture|end.
// Each scene plays the REAL game forward from a fresh board, through the
// same validatePlacement / applyPlacement the player uses, with racks set
// to hold the letters the scene needs — so every frame is what a real
// game really looks like, and the same seed always gives the same frame.
import {
  OWNER_YOU, OWNER_RIVAL, validatePlacement, applyPlacement,
  placeWordDirect, finishGame,
} from "./board.js";

/** Play one scripted move through the real rules. Throws if it is illegal. */
function scriptedMove(state, word, row, col, dir, who, rack) {
  if (who === "you") state.rackYou = rack.slice();
  else state.rackRival = rack.slice();
  const check = validatePlacement(state, word, row, col, dir, who);
  if (!check.ok) throw new Error("shot move illegal: " + word + " — " + check.reason);
  return applyPlacement(state, check, who);
}

/**
 * Stage the named scene on a fresh `state` and leave its message, round
 * and score ready for render.js. Any other name is the how-to scene.
 */
export function stageShot(name, state) {
  if (name === "play") {
    // You cross the seed WORD with GRAPE; VIX answers with PEAR.
    scriptedMove(state, "GRAPE", 3, 5, "V", OWNER_YOU, ["G", "A", "P", "E", "T", "O", "N"]);
    scriptedMove(state, "PEAR", 6, 5, "H", OWNER_RIVAL, ["E", "A", "R", "S", "T", "O", "N"]);
    state.round = 2;
    state.message = "VIX played PEAR (+9) and flipped 1 of your tiles! Your move — cross a red tile to flip it back!";
    state.messageKind = "info";
    return { screen: "play" };
  }
  if (name === "capture") {
    // VIX claims ROSE down the middle; you answer with SEAL and flip two
    // of VIX's red tiles gold. The capture twist, on screen.
    scriptedMove(state, "ROSE", 3, 4, "V", OWNER_RIVAL, ["R", "S", "E", "O", "N", "T", "A"]);
    scriptedMove(state, "SEAL", 5, 4, "V", OWNER_YOU, ["A", "L", "T", "O", "N", "E", "R"]);
    state.round = 2;
    state.message = "SEAL captured 2 tiles! +10 points. Cross red tiles to flip them gold.";
    state.messageKind = "good";
    return { screen: "play" };
  }
  if (name === "end") {
    // A full 10-round board, built word by word with the real placer,
    // ending in a win for you. Scores and territory come from the board.
    const moves = [
      ["GRAPE", 3, 5, "V", OWNER_YOU],
      ["PEAR", 6, 5, "H", OWNER_RIVAL],
      ["ROSE", 3, 4, "V", OWNER_RIVAL],
      ["SEAL", 5, 4, "V", OWNER_YOU],
      ["DREAM", 4, 6, "V", OWNER_RIVAL],
      ["LAMP", 8, 4, "H", OWNER_YOU],
      ["EAST", 7, 5, "H", OWNER_YOU],
    ];
    for (const [word, row, col, dir, who] of moves) placeWordDirect(state, word, row, col, dir, who);
    state.round = 11;
    finishGame(state);
    state.message = state.winner === "you"
      ? "You win on territory! Play again to beat VIX by more."
      : "VIX wins on territory. Play again to take the board back.";
    state.messageKind = state.winner === "you" ? "good" : "bad";
    return { screen: "end" };
  }
  // howto (and anything else): the fresh board with the seed WORD.
  state.message = "Click a square, then type your word. Cross WORD to claim tiles!";
  state.messageKind = "info";
  return { screen: "howto" };
}
