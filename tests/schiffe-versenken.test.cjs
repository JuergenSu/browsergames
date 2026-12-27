const test = require('node:test');
const assert = require('node:assert/strict');
const {lengths, cells, coordinate, line, randomFleet, relocate, ocean, fire, aim, Match} =
  require('../schiffe-versenken/engine.js');

function random(seed) {
  return () => (seed = (1664525*seed + 1013904223) >>> 0) / 2**32;
}

test('Random fleets are straight, complete, on the grid and separated in every direction',()=>{
  assert.deepEqual(lengths,[5,4,4,3,3,3,2,2,2,2]);
  assert.equal(coordinate(0),'A1');
  assert.equal(coordinate(99),'J10');
  const rng = random(17);
  for(let i=0;i<200;i++){
    const fleet = randomFleet(rng);
    assert.deepEqual(fleet.map(s=>s.length),lengths);
    const previous=[];
    for(const ship of fleet){
      const step=ship[1]-ship[0];
      assert.ok(step===1 || step===10);
      for(const [j,p] of ship.entries()){
        assert.ok(p>=0 && p<100);
        assert.equal(p,ship[0]+step*j);
        if(step===1)assert.equal(Math.floor(p/10),Math.floor(ship[0]/10));
        for(const q of previous){
          assert.ok(Math.abs(p%10-q%10)>1 || Math.abs(Math.floor(p/10)-Math.floor(q/10))>1);
        }
      }
      previous.push(...ship);
    }
  }
});

test('Moving and rotating ships preserves the previous setup and rejects illegal moves',()=>{
  const empty=lengths.map(()=>[]);
  const fleet=relocate(empty,0,0,false);
  assert.deepEqual(empty[0],[]);
  assert.deepEqual(relocate(fleet,0,0,true)[0],[0,10,20,30,40]);
  for(const p of [0,5,10,15,19,-1,100])assert.equal(relocate(fleet,1,p,false),null);
  assert.deepEqual(relocate(fleet,1,16,false)[1],[16,17,18,19]);
  assert.equal(line(61,5,true),null);
  assert.equal(line(9,2,false),null);
  assert.equal(relocate(fleet,-1,1,true),null);
});

test('Hits mark only diagonal water, wrecks mark all surrounding water and shots count once',()=>{
  const board=ocean(randomFleet(()=>0));
  assert.equal(fire(board,0),'hit');
  assert.equal(board.marks[11],'clear');
  assert.equal(board.marks[10],'');
  for(const p of [11,0,100,-1,1.5])assert.equal(fire(board,p),null);
  for(const p of [1,2,3])assert.equal(fire(board,p),'hit');
  assert.equal(fire(board,4),'sunk');
  assert.ok(board.marks.slice(0,5).every(m=>m==='sunk'));
  assert.equal(board.marks[5],'clear');
  assert.equal(board.marks[10],'clear');
  assert.equal(board.remaining.length,9);
  assert.equal(board.shots,5);
});

test('Both sides retain the turn on hits, including sinking a ship, and pass on misses',()=>{
  const match=new Match(randomFleet(()=>0),'easy',()=>0);
  assert.equal(match.shoot('computer'),null);
  assert.equal(match.shoot('player',99).result,'miss');
  assert.equal(match.shoot('player',0),null);
  for(let i=0;i<5;i++){
    assert.equal(match.shoot('computer').result,i===4?'sunk':'hit');
    assert.equal(match.turn,'computer');
  }
  match.rng=()=>0.999;
  assert.equal(match.shoot('computer').result,'miss');
  assert.equal(match.shoot('player',99),null);
  for(const p of match.computer.fleet.flat()){
    assert.ok(match.shoot('player',p));
    assert.equal(match.turn,'player');
  }
  assert.equal(match.winner,'player');
  assert.equal(match.computer.shots,31);
  assert.equal(match.shoot('player',98),null);
  assert.equal(match.shoot('computer'),null);
});

test('AI uses public evidence, from random shots to targeting and line extension',()=>{
  const marks=cells.map(()=>'');
  marks[44]='hit';
  assert.equal(aim(marks,lengths,'easy',()=>0),0);
  assert.equal(aim(marks,lengths,'medium',()=>0),34);
  marks[45]='hit';
  marks[43]='miss';
  assert.equal(aim(marks,lengths,'hard',()=>0),46);
  const a=new Match(randomFleet(random(5)),'hard',random(9));
  const b=new Match(randomFleet(random(6)),'hard',random(9));
  assert.notDeepEqual(a.player.fleet,b.player.fleet);
  for(const m of [a,b])m.turn='computer';
  assert.equal(a.shoot('computer').p,b.shoot('computer').p);
});

test('All AI levels can finish games without repeating shots or skipping occupied cells',()=>{
  for(const level of ['easy','medium','hard']){
    const rng=random(2026);
    for(let i=0;i<40;i++){
      const m=new Match(randomFleet(rng),level,rng);
      const water=cells.filter(p=>!m.computer.fleet.flat().includes(p));
      const shots=new Set();
      while(!m.winner){
        if(m.turn==='player')assert.equal(m.shoot('player',water.pop()).result,'miss');
        const shot=m.shoot('computer');
        assert.ok(shot);
        assert.ok(!shots.has(shot.p));
        shots.add(shot.p);
        assert.ok(shots.size<=100);
      }
      assert.equal(m.winner,'computer');
      assert.equal(m.player.shots,shots.size);
      assert.equal(m.player.marks.filter(m=>m==='sunk').length,30);
    }
  }
});
