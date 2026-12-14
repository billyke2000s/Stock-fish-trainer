'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const {Chess} = require('../app/src/main/assets/chess.js');
const insight = require('../app/src/main/assets/insight.js');

// Plays the SAN moves, then analyses `san` with the given engine results.
function analyse(moves, san, best, played, verdict = 'big blunder') {
    const game = new Chess();
    moves.forEach(m => game.move(m));
    const fen = game.fen();
    const move = game.move(san);
    return insight.analyse({Chess, fen, move, verdict, best, played});
}

test('a hanging queen is named, with the capture that wins it', () => {
    const f = analyse(['e4', 'e5', 'Nf3', 'Nc6', 'Bb5'], 'Qg5',
        {move:'g8f6', score:-20, pv:['g8f6']},
        {move:'d8g5', score:-900, pv:['d8g5', 'f3g5', 'a7a6']});
    assert.equal(f.loses.piece, 'queen');
    assert.equal(f.loses.san, 'Nxg5');
    assert.equal(f.bestSan, 'Nf6');
    assert.equal(insight.coachText(f), 'Qg5 leaves your queen hanging: Nxg5 takes it. Better was Nf6.');
});

test('the dialogue facts say whether the opponent actually took the piece', () => {
    const f = analyse(['e4', 'e5', 'Nf3', 'Nc6', 'Bb5'], 'Qg5',
        {move:'g8f6', score:-20, pv:['g8f6']},
        {move:'d8g5', score:-900, pv:['d8g5', 'f3g5']});
    assert.match(insight.promptFacts(f, {san:'Nxg5'}), /you took it with Nxg5/);
    assert.match(insight.promptFacts(f, {san:'a3'}), /but you missed it/);
});

test('winning a free queen is reported, but a queen trade is not', () => {
    const free = analyse(['e4', 'e5', 'Nf3', 'Qh4'], 'Nxh4',
        {move:'f3h4', score:900, pv:['f3h4']},
        {move:'f3h4', score:900, pv:['f3h4', 'f8e7', 'h4f3']}, 'good move');
    assert.equal(free.wins.piece, 'queen');
    const traded = analyse(['d4', 'd5', 'c4', 'e6', 'Qa4+', 'Qd7'], 'Qxd7+',
        {move:'a4d7', score:0, pv:['a4d7']},
        {move:'a4d7', score:0, pv:['a4d7', 'b8d7']}, 'good move');
    assert.equal(traded.wins, null);
    assert.equal(traded.loses, null);
});

test('mates are reported before material', () => {
    const f = analyse(['f3', 'e5'], 'g4',
        {move:'e2e4', score:-50, pv:['e2e4']},
        {move:'g2g4', score:-29999, mate:-1, pv:['g2g4', 'd8h4']});
    assert.equal(f.mateIn, 1);
    assert.equal(insight.coachText(f), 'g4 allows checkmate in 1 move. Better was e4.');
    assert.match(insight.promptFacts(f), /checkmate me in 1 move/);
});

test('missing a mate is reported', () => {
    const f = analyse(['e4', 'e5', 'Bc4', 'Nc6', 'Qh5', 'Nf6'], 'Qe2',
        {move:'h5f7', score:29999, mate:1, pv:['h5f7']},
        {move:'h5e2', score:30, pv:['h5e2']}, 'big blunder');
    assert.equal(f.missedMateIn, 1);
    assert.equal(f.bestSan, 'Qxf7#');
});

test('the best move is credited as the top choice', () => {
    const f = analyse([], 'e4', {move:'e2e4', score:30, pv:['e2e4']}, {move:'e2e4', score:30, pv:['e2e4']}, 'good move');
    assert.equal(f.topChoice, true);
    assert.match(insight.promptFacts(f), /best move on the board/);
});

test('once the opponent has replied, the coach describes the real reply', () => {
    const f = analyse(['e4', 'e5', 'Nf3', 'Nc6', 'Bb5'], 'Qg5',
        {move:'g8f6', score:-20, pv:['g8f6']},
        {move:'d8g5', score:-900, pv:['d8g5', 'f3g5']});
    assert.equal(insight.coachText(f, {to:'g5', san:'Nxg5', captured:'q'}),
        'Qg5 left your queen hanging, and Nxg5 took it. Better was Nf6.');
    assert.equal(insight.coachText(f, {to:'a3', san:'a3'}),
        'Qg5 left your queen hanging to Nxg5, but your opponent missed it. Better was Nf6.');
});
