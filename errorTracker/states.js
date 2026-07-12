const requestsNum = 20;

const history = {
  stable: [],
  canary: [],
};

function push(backend, outcome) {
  history[backend].push(outcome);
  if (history[backend].length > requestsNum) {
    history[backend].shift();
  }
}

function get(backend) {
  return history[backend];
}

function reset() {
  history.stable = [];
  history.canary = [];
}

module.exports = {
  push,
  get,
  reset,
  requestsNum,
};
