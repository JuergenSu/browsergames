const {test} = require('node:test');
const assert = require('node:assert/strict');
const levels = require('../schlangenpfade/levels.js');
const { Game, move, adjacent, hint } = require('../schlangenpfade/engine.js');

test('75 distinct mazes and names', () => {
  assert.equal(levels.length, 75);
  for (const field of ['map','name']) assert.equal(new Set(levels.map(l => String(l[field]))).size, 75);
});

for (const [index, level] of levels.entries()) {
  test('Level ' + (index + 1) + ' has a valid layout and a complete playable hint path', () => {
    const { map, snakes, goals } = level;
    const w = map[0].length;
    assert.ok(map.every(row => row.length === w && /^[.#]+$/.test(row)));
    assert.ok(snakes.length >= 2 && snakes.length <= 5);
    assert.equal(goals.length, snakes.length);
    const cells = [...snakes.flat(), ...goals];
    assert.equal(new Set(cells).size, cells.length);
    for (const p of cells) assert.equal(map[Math.floor(p / w)][p % w], '.');
    for (const body of snakes) {
      assert.ok(body.length >= 3);
      body.slice(1).forEach((p,i) => assert.ok(adjacent(level, body[i], p)));
    }
    const game = new Game(level);
    for (const [id,path,tail=false] of level.route) {
      for (const target of path) {
        const before = game.snakes;
        assert.deepEqual(hint(level, before), {id, target, tail});
        assert.ok(game.step(id, target, tail));
        const body = game.snakes[id];
        if (tail) assert.deepEqual(body, [...before[id].slice(1), target]);
        else assert.deepEqual(body, target === goals[id] ? [] : [target, ...before[id].slice(0,-1)]);
        assert.equal(game.undo(), game.won ? null : id);
        if (!game.won) {
          assert.deepEqual(game.snakes, before);
          assert.ok(game.step(id, target, tail));
        }
      }
    }
    assert.ok(game.won);
    assert.equal(hint(level, game.snakes), null);
  });
}

test('walls, board edges, own and foreign bodies and wrong holes block movement', () => {
  const level = { map:['....','.#..','....'], snakes:[[2,1,0],[6,10,9]], goals:[8,3] };
  const game = new Game(level);
  for (const target of [1,6,3,-2,7,9]) assert.equal(game.step(0,target), false);
  assert.equal(game.step(1,5), false);
  assert.equal(game.moves,0);
  assert.equal(game.undo(),null);
  assert.equal(adjacent(level,3,4), false);
  assert.equal(move(level, [[],[6,10,9]], 0, 8), null);
  assert.ok(game.step(1,7));
  assert.ok(game.step(1,3));
  assert.ok(game.step(0,3));
  assert.equal(game.undo(),0);
  assert.equal(game.moves,4);
  assert.equal(game.undo(),1);
  assert.deepEqual(game.snakes[1],[7,6,10]);
});

test('tail follows corners backwards, keeps head identity and cannot enter any live hole', () => {
  const level = { map:['....','....','..#.'], snakes:[[0,1,5],[2,3,7]], goals:[9,4] };
  const game = new Game(level);
  for (const target of [0,1,2,4,9,10]) assert.equal(game.step(0,target,true),false);
  assert.ok(game.step(0,6,true));
  assert.deepEqual(game.snakes[0],[1,5,6]);
  for (const target of [2,5,7,10]) assert.equal(game.step(0,target,true),false);
  assert.equal(game.history.at(-1).tail,true);
  assert.equal(game.undo(),0);
  assert.deepEqual(game.snakes,level.snakes);
  assert.equal(game.moves,2);
  assert.ok(game.step(0,6,true));
  assert.ok(game.step(0,0));
  assert.deepEqual(game.snakes,level.snakes);
});

test('each hard level needs a tail move, even if a different solution is tried', () => {
  for (const level of levels.slice(25)) {
    assert.equal(level.snakes.length,5);
    const w = level.map[0].length;
    const queue = [level.snakes];
    const seen = new Set([level.snakes.join('/')]);
    for (const snakes of queue) {
      for (const [id,body] of snakes.entries()) {
        if (!body.length) continue;
        for (const delta of [-w, -1, 1, w]) {
          const next = move(level, snakes, id, body[0] + delta);
          if (!next) continue;
          assert.ok(next.some(s => s.length),level.name);
          const key = next.join('/');
          if (!seen.has(key)) {
            seen.add(key);
            queue.push(next);
          }
        }
      }
    }
  }
});

// A turn can include any number of steps with either end of the same snake.
// Charge one interruption only when it is left on the board to move another.
function solvableWithin(level, limit) {
  const w = level.map[0].length;
  const visited = new Map();

  function solve(snakes, remaining) {
    if (snakes.every(body => !body.length)) return true;
    const key = snakes.join('/');
    if (visited.get(key) >= remaining) return false;
    visited.set(key, remaining);
    const options = [];
    for (const [id,body] of snakes.entries()) {
      if (!body.length) continue;
      const queue = [snakes];
      const seen = new Set([body.join()]);
      for (const state of queue) {
        for (const tail of [false,true]) {
          const end = state[id].at(tail ? -1 : 0);
          for (const delta of [1,-1,w,-w]) {
            const next = move(level,state,id,end+delta,tail);
            if (!next) continue;
            // Taking a reachable exit immediately only frees more space.
            if (!next[id].length) return solve(next,remaining);
            const position = next[id].join();
            if (seen.has(position)) continue;
            seen.add(position);
            queue.push(next);
            if (remaining) options.push(next);
          }
        }
      }
    }
    return options.some(next => solve(next,remaining-1));
  }
  return solve(level.snakes, limit);
}

test('expert levels require at least seven interruptions and the finale at least ten', () => {
  for (const [i,level] of levels.entries()) {
    if (i < 25) continue;
    const turns = level.route.filter(([id],j) => id !== level.route[j-1]?.[0]).length;
    const interruptions = turns - level.snakes.length;
    if (i < 50) {
      assert.ok(interruptions <= 6,level.name);
    } else {
      assert.ok(interruptions >= (i === 74 ? 10 : 7),level.name);
      assert.equal(solvableWithin(level,interruptions-1),false,level.name);
    }
  }
});
