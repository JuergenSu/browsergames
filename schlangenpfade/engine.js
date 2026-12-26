const SnakePaths = (() => {
  'use strict';

  function adjacent(level, a, b) {
    const w = level.map[0].length;
    return Number.isInteger(b) && level.map[Math.floor(b / w)]?.[b % w] === '.' &&
      Math.abs(a % w - b % w) + Math.abs(Math.floor(a / w) - Math.floor(b / w)) === 1;
  }

  // A finished snake takes its hole with it, leaving a free square.
  function move(level, snakes, id, target, tail = false) {
    const snake = snakes[id];
    if (!snake?.length || !adjacent(level, snake.at(tail ? -1 : 0), target)) return null;
    if (snakes.some(body => body.includes(target))) return null;
    const goal = level.goals.indexOf(target);
    if (goal !== -1 && snakes[goal].length && (tail || goal !== id)) return null;
    const next = snakes.slice();
    if (tail) next[id] = [...snake.slice(1), target];
    else next[id] = goal === id ? [] : [target, ...snake.slice(0, -1)];
    return next;
  }

  // Keep the last visit to each position, including the end to pull.
  const walkthroughs = new WeakMap();
  function walkthrough(level) {
    const steps = [];
    let state = level.snakes;
    for (const [id, path, tail = false] of level.route) {
      for (const target of path) {
        steps.push({ position:state.map(body => body.join()), tip:{ id, target, tail } });
        state = move(level, state, id, target, tail);
      }
    }
    steps.reverse();
    walkthroughs.set(level, steps);
    return steps;
  }

  function hint(level, snakes) {
    const steps = walkthroughs.get(level) || walkthrough(level);
    const current = snakes.map(body => body.join());
    let partial = null;
    for (const { position, tip } of steps) {
      // Snakes already at home can be skipped, regardless of their arrival order.
      if (current[tip.id] && current.every((body, i) => !body || body === position[i])) {
        partial ??= tip;
        if (current.every((body, i) => body === position[i])) return tip;
      }
    }
    return partial;
  }

  class Game {
    constructor(level) {
      this.level = level;
      this.snakes = level.snakes;
      this.history = [];
      this.moves = 0;
    }
    get won() { return this.snakes.every(body => !body.length); }
    step(id, target, tail = false) {
      const next = move(this.level, this.snakes, id, target, tail);
      if (!next) return false;
      this.history.push({ snakes: this.snakes, id, tail });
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
