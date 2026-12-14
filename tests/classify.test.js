'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

// taunts.js is a browser script that defines a global `taunts`.
const source = fs.readFileSync(path.join(__dirname, '../app/src/main/assets/taunts.js'), 'utf8');
const {classify} = vm.runInNewContext(source + '\ntaunts;');

test('classifies moves by how much evaluation they give up', () => {
    assert.equal(classify({score: 50}, {score: 40}), 'good move');
    assert.equal(classify({score: 50}, {score: 0}), 'move');
    assert.equal(classify({score: 50}, {score: -60}), 'blunder');
    assert.equal(classify({score: 50}, {score: -300}), 'big blunder');
});

test('walking into a forced mate is a big blunder unless it was already lost', () => {
    assert.equal(classify({score: 0}, {score: -29997, mate: -3}), 'big blunder');
    assert.equal(classify({score: -29997, mate: -3}, {score: -29998, mate: -2}), 'forced loss');
});

test('an only move is never criticised', () => {
    assert.equal(classify({score: 0}, {score: -500}, true), 'forced move');
});

test('missing scores fall back to a neutral comment', () => {
    assert.equal(classify({}, {score: 10}), 'move');
});
