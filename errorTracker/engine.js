const states = require('./states');

const MinReq = 10;
const threshold = 0.15;

function record(backend, outcome) {
  states.push(backend, outcome);
}

function errorRate(backend) {
  const arr = states.get(backend);

  if (arr.length === 0) return 0;

  const fails = arr.filter((r) => r === 'fail').length;
  return fails / arr.length;
}

function shouldRevert() {
  if (states.get('canary').length < MinReq) return false;
  const canaryRate = errorRate('canary');
  const stableRate = errorRate('stable');
  return canaryRate - stableRate > threshold;
}

let FlagRevert = false;

function evaluate() {
  const decision = shouldRevert();

  if (decision && !FlagRevert) {
    console.log(
      `REVERT: canary=${errorRate('canary').toFixed(2)} stable=${errorRate('stable').toFixed(2)}`
    );
  }
  FlagRevert = decision;
  return FlagRevert;
}

module.exports = { record, evaluate, errorRate, shouldRevert };
