'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const snake = require('./game');

function start() {
  const game = snake.create();
  snake.toggle(game);
  return game;
}

test('three moves to the first rose, then one new segment and a faster clock', () => {
  const game = start();
  const pace = snake.duration(game);
  snake.advance(game, 3 * pace, () => 0);
  assert.equal(game.score, 1);
  assert.equal(game.body.length, 4);
  assert.equal(game.rose, 0);
  assert.ok(!game.body.includes(game.rose));
  assert.ok(snake.duration(game) < pace);
});

test('time partition does not affect movement; pauses do not queue catch-up ticks', () => {
  const a = start(), b = start();
  for (let i = 0; i < 80; i++) snake.advance(a, 20, () => 0.5);
  snake.advance(b, 1600, () => 0.5);
  assert.deepEqual(a, b);
  snake.toggle(a);
  snake.advance(a, 9999);
  snake.turn(a, 'up');
  snake.toggle(a);
  assert.deepEqual(a, b);
});

test('reject reversals even across queued turns and consume one turn per tick', () => {
  const game = start();
  for (const key of ['left', 'up', 'down', 'left', 'down']) snake.turn(game, key);
  assert.deepEqual(game.turns, ['up', 'left']);
  snake.step(game);
  assert.equal(game.direction, 'up');
  snake.step(game);
  assert.equal(game.direction, 'left');
  assert.equal(game.body[0], 48);
});

test('hitting an edge ends a round without wrapping; play starts a clean game', () => {
  const game = start();
  for (let i = 0; i < 6; i++) snake.step(game, () => 0);
  assert.equal(game.phase, 'lost');
  assert.equal(game.reason, 'wall');
  assert.equal(game.body[0], 65);
  assert.equal(game.score, 1);
  snake.toggle(game);
  assert.deepEqual(game, start());
});

test('a departing tail cell is legal, but an occupied segment is not', () => {
  const game = start();
  game.body = [60, 59, 48, 49];
  snake.turn(game, 'up');
  snake.step(game);
  assert.deepEqual(game.body, [49, 60, 59, 48]);
  game.body = [60, 59, 48, 49, 50];
  snake.step(game);
  assert.equal(game.phase, 'lost');
  assert.equal(game.reason, 'tail');
});

test('assistance finds the rose behind the tail and permanently marks the round', () => {
  const game = start();
  game.rose = 56;
  snake.assist(game);
  for (let i = 0; i < 8 && !game.score; i++) snake.step(game, () => 0);
  assert.equal(game.score, 1);
  snake.assist(game);
  assert.equal(game.autopilot, false);
  assert.equal(game.assisted, true);
});

test('a full board wins without searching indefinitely for an empty cell', () => {
  const game = start();
  // A serpentine path that fills the whole board except cell 0.
  game.body = [];
  for (let row = 0; row < snake.size; row++) {
    for (let i = 0; i < snake.size; i++) {
      const col = row % 2 ? snake.size - i - 1 : i;
      if (row || col) game.body.push(row * snake.size + col);
    }
  }
  game.direction = 'left';
  game.rose = 0;
  game.score = game.body.length - 3;
  snake.step(game, () => { throw new Error('no free cell exists'); });
  assert.equal(game.phase, 'won');
  assert.equal(game.rose, null);
  assert.equal(game.body.length, 121);
  assert.equal(game.score, 118);
});

test('resuming keeps the board, not stale turns, elapsed time or a trusted score', () => {
  const game = start();
  snake.advance(game, 1200, () => 0);
  snake.turn(game, 'up');
  snake.assist(game);
  snake.assist(game);
  snake.turn(game, 'down');
  snake.toggle(game);
  const data = JSON.parse(snake.snapshot(game));
  const saved = snake.restore(JSON.stringify({ ...data, score: 117, phase: 'running' }));
  assert.equal(saved.phase, 'paused');
  assert.equal(saved.score, 1);
  assert.equal(saved.assisted, true);
  assert.equal(saved.autopilot, false);
  assert.equal(saved.elapsed, 0);
  assert.deepEqual(saved.turns, []);
  assert.deepEqual(saved.body, game.body);
  assert.equal(saved.rose, game.rose);
  snake.toggle(saved);
  snake.step(saved);
  assert.equal(saved.body[0], 64);
});

test('corrupt checkpoints, disconnected segments, row wrap and occupied roses are ignored', () => {
  const data = JSON.parse(snake.snapshot(start()));
  for (const invalid of ['not JSON', 'null', 'false', '{}']) assert.equal(snake.restore(invalid), null);
  for (const change of [
    { body: [60, 59, 60] }, { body: [60, 59, 55] }, { body: [11, 10, 9] },
    { body: [1, 0, -1] }, { body: [1, 0] }, { rose: 60 }, { rose: 121 },
    { direction: 'left' }, { direction: null }, { autopilot: true, assisted: false },
  ]) assert.equal(snake.restore(JSON.stringify({ ...data, ...change })), null);
});
