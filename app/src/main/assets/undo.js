'use strict';
// How many half-moves Undo should take back.
// Pass and play: one half-move. Against a computer opponent, Undo returns you to your
// previous turn, so it removes the opponent's reply and your own move together. If the
// opponent is still thinking, or your move ended the game, only your move is removed.
// The preset opening moves in Train are never removed. Returns 0 when Undo is unavailable.
function undoPlies({plies, turn, human, mode, openingPlies = 0}) {
    const available = Math.max(0, plies - openingPlies);
    if (mode === 'local') return available ? 1 : 0;
    const wanted = turn === human ? 2 : 1;
    return available >= wanted ? wanted : 0;
}
if (typeof module !== 'undefined') module.exports = {undoPlies};
