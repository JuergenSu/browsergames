const {test} = require('node:test');
const assert = require('node:assert/strict');
const levels = require('../schlangenpfade/levels.js');
const { Game, move, adjacent, hint } = require('../schlangenpfade/engine.js');

test('25 distinct mazes and names', () => {
  assert.equal(levels.length, 25);
  for (const field of ['map','name']) assert.equal(new Set(levels.map(l => String(l[field]))).size, 25);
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
    for (const [id,path] of level.route) {
      for (const target of path) {
        const before = game.snakes;
        assert.deepEqual(hint(level, before), {id, target});
        assert.ok(game.step(id, target));
        const body = game.snakes[id];
        assert.deepEqual(body, target === goals[id] ? [] : [target, ...before[id].slice(0,-1)]);
        assert.equal(game.undo(), game.won ? null : id);
        if (!game.won) {
          assert.deepEqual(game.snakes, before);
          assert.ok(game.step(id, target));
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
