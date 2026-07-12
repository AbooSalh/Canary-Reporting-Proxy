const test = require('node:test');
const assert = require('node:assert');
const states = require('./states');
const engine = require('./engine');

test.beforeEach(() => {
  states.reset();
});

test('window caps at 20 entries', () => {
  for (let i = 0; i < 25; i++) engine.record('stable', 'success');
  assert.strictEqual(states.get('stable').length, 20);
});

test('errorRate is 0 with no failures', () => {
  engine.record('stable', 'success');
  engine.record('stable', 'success');
  assert.strictEqual(engine.errorRate('stable'), 0);
});

test('errorRate math is correct', () => {
  engine.record('canary', 'fail');
  engine.record('canary', 'fail');
  engine.record('canary', 'success');
  assert.strictEqual(engine.errorRate('canary'), 2 / 3);
});

test('shouldRevert is false with too few canary samples', () => {
  engine.record('canary', 'fail');
  engine.record('canary', 'fail');
  assert.strictEqual(engine.shouldRevert(), false);
});

test('shouldRevert is true when canary is clearly worse', () => {
  for (let i = 0; i < 10; i++) engine.record('stable', 'success');
  for (let i = 0; i < 10; i++) engine.record('canary', 'fail');
  assert.strictEqual(engine.shouldRevert(), true);
});

test('shouldRevert is false when both are equally healthy', () => {
  for (let i = 0; i < 10; i++) engine.record('stable', 'success');
  for (let i = 0; i < 10; i++) engine.record('canary', 'success');
  assert.strictEqual(engine.shouldRevert(), false);
});