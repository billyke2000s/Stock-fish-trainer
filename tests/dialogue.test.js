'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const {Chess} = require('../app/src/main/assets/chess.js');
const insight = require('../app/src/main/assets/insight.js');
const source = fs.readFileSync(path.join(__dirname, '../app/src/main/assets/taunts.js'), 'utf8');
const taunts = vm.runInNewContext(source + '\ntaunts;');

// White plays Qxf7+?? (1.e4 d5 2.Qh5 e6 3.Qxf7+ Kxf7): the queen is lost.
const game = new Chess();
['e4', 'd5', 'Qh5', 'e6'].forEach(m => game.move(m));
const fen = game.fen();
const blunder = game.move('Qxf7+');
const facts = insight.analyse({Chess, fen, move:blunder, verdict:'big blunder',
    best:{move:'h5e5', score:0, pv:['h5e5']}, played:{move:'h5f7', score:-850, pv:['h5f7', 'e8f7']}});
const move = taunts.moveDetails(blunder);
const ctx = (extra = {}) => ({recent:[], offensive:false, event:'big blunder', move, facts, reply:{san:'Kxf7'},
    examples:['Free queen? Don’t mind if I do.'], ...extra});
// Real Gemma 270M outputs (text after the opening quote the prompt supplies).
const pick = (text, extra) => taunts.pick(text, ctx(extra));

test('a fitting line is chosen and the closing quote is cut off', () => {
    assert.equal(pick('Qxf7+ was a mistake." <end>'), 'Qxf7+ was a mistake.');
});

test('praise for a blunder is rejected, sarcasm is not', () => {
    assert.equal(pick('Ah, a clever move!"'), '');
    assert.equal(pick('Great, another free queen for me."'), 'Great, another free queen for me.');
});

test('copies of the examples and echoes of the prompt are rejected', () => {
    assert.equal(pick('Free queen? Don’t mind if I do."'), '');
    assert.equal(pick('I played queen takes pawn on f7."'), '');
});

test('lines about pieces or squares that were not involved are rejected', () => {
    assert.equal(pick('Your bishop is a beast!"'), '');
    assert.equal(pick('B3 is a waste of time, mate."'), '');
});

test('restating the move is not a reply', () => {
    assert.equal(pick('Queen takes pawn on f7."'), '');
});

test('clean mode never swears; offensive mode prefers lines that do', () => {
    assert.equal(pick('A free fucking queen, ta."'), '');
    assert.equal(pick('A free fucking queen, ta."', {offensive:true}), 'A free fucking queen, ta.');
});

test('recent lines are not repeated', () => {
    assert.equal(pick('Qxf7+ was a mistake."', {recent:['Qxf7+ was a mistake.']}), '');
});

test('a strong move is not insulted, an ordinary one may be teased', () => {
    const g = new Chess();
    const before = g.fen();
    const e4 = g.move('e4');
    const top = insight.analyse({Chess, fen:before, move:e4, verdict:'good move',
        best:{move:'e2e4', score:30, pv:['e2e4']}, played:{move:'e2e4', score:30, pv:['e2e4']}});
    const args = {event:'good move', move:taunts.moveDetails(e4), facts:top, reply:null, examples:[]};
    assert.equal(pick('You’re a total idiot!"', args), '');
    assert.equal(pick('Pawn to e4. Textbook and dull."', {...args, facts:{...top, topChoice:false}}), 'Pawn to e4. Textbook and dull.');
});

test('the prompt carries the facts and opens the reply with a quote', () => {
    const {text, examples} = taunts.prompt('viktor', 'big blunder', false, move, facts, insight.promptFacts(facts, {san:'Kxf7'}), 0);
    assert.match(text, /It left my queen hanging and you took it with Kxf7\./);
    assert.ok(text.endsWith('<start_of_turn>model\n"'));
    assert.ok(examples.length > 0);
});
