const SnakePaths = (() => {
  'use strict';

  function adjacent(level, a, b) {
    const w = level.map[0].length;
    return Number.isInteger(b) && level.map[Math.floor(b / w)]?.[b % w] === '.' &&
      Math.abs(a % w - b % w) + Math.abs(Math.floor(a / w) - Math.floor(b / w)) === 1;
  }

  // A finished snake takes its hole with it, leaving a free square.
  function move(level, snakes, id, target) {
    const snake = snakes[id];
    if (!snake?.length || !adjacent(level, snake[0], target)) return null;
    if (snakes.some(body => body.includes(target))) return null;
    const goal = level.goals.indexOf(target);
    if (goal !== -1 && goal !== id && snakes[goal].length) return null;
    const next = snakes.slice();
    next[id] = goal === id ? [] : [target, ...snake.slice(0, -1)];
    return next;
  }

  // Only recommend a step if the remainder of the route still solves the board.
  // Snakes already at home can be skipped, regardless of their arrival order.
  function hint(level, snakes) {
    let state = level.snakes, exact = null, partial = null;
    for (const [id, path] of level.route) {
      for (const target of path) {
        if (snakes[id].length && snakes.every((body, i) =>
          !body.length || body.join() === state[i].join())) {
          partial = { id, target };
          if (snakes.every((body, i) => body.length === state[i].length)) exact = partial;
        }
        state = move(level, state, id, target);
      }
    }
    return exact || partial;
  }

  class Game {
    constructor(level) {
      this.level = level;
      this.snakes = level.snakes;
      this.history = [];
      this.moves = 0;
    }
    get won() { return this.snakes.every(body => !body.length); }
    step(id, target) {
      const next = move(this.level, this.snakes, id, target);
      if (!next) return false;
      this.history.push({ snakes: this.snakes, id });
      this.snakes = next;
      this.moves++;
      return true;
    }
    undo() {
      if (this.won || !this.history.length) return null;
      const { snakes, id } = this.history.pop();
      this.snakes = snakes;
      this.moves++;
      return id;
    }
  }

  return { Game, adjacent, move, hint };
})();
if (typeof module !== 'undefined') module.exports = SnakePaths;
