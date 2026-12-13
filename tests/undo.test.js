'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const {undoPlies} = require('../app/src/main/assets/undo.js');

test('pass and play undoes one half-move', () => {
    assert.equal(undoPlies({plies: 3, turn: 'b', human: 'w', mode: 'local'}), 1);
    assert.equal(undoPlies({plies: 0, turn: 'w', human: 'w', mode: 'local'}), 0);
});

test('on your turn against the computer, undo removes its reply and your move', () => {
    assert.equal(undoPlies({plies: 2, turn: 'w', human: 'w', mode: 'cpu'}), 2);
    assert.equal(undoPlies({plies: 7, turn: 'b', human: 'b', mode: 'train', openingPlies: 2}), 2);
});

test('while the computer is thinking, or after your move ended the game, undo removes only your move', () => {
    assert.equal(undoPlies({plies: 1, turn: 'b', human: 'w', mode: 'cpu'}), 1);
    assert.equal(undoPlies({plies: 5, turn: 'w', human: 'b', mode: 'train', openingPlies: 2}), 1);
});

test('the preset Train opening is never undone', () => {
    assert.equal(undoPlies({plies: 2, turn: 'w', human: 'w', mode: 'train', openingPlies: 2}), 0);
    // Playing Black: only the computer's first move follows the opening.
    assert.equal(undoPlies({plies: 3, turn: 'b', human: 'b', mode: 'train', openingPlies: 2}), 0);
});

test('nothing to undo at the start', () => {
    assert.equal(undoPlies({plies: 0, turn: 'w', human: 'w', mode: 'cpu'}), 0);
});
