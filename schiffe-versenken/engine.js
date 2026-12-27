const SeaBattle = (() => {
  'use strict';
  const lengths = [5,4,4,3,3,3,2,2,2,2];
  const cells = Array.from({length:100}, (_,i) => i);
  const x = p => p % 10, y = p => Math.floor(p / 10);
  const coordinate = p => 'ABCDEFGHIJ'[x(p)] + (y(p)+1);
  const near = (a,b) => Math.abs(x(a)-x(b))<=1 && Math.abs(y(a)-y(b))<=1;
  const pick = (list,rng) => list[Math.floor(rng()*list.length)];

  function line(start, length, vertical) {
    if (!Number.isInteger(length) || length<1 || !Number.isInteger(start) || start<0 || start>=100 ||
        (vertical ? y(start) : x(start)) + length > 10) return null;
    return Array.from({length}, (_,i) => start + i*(vertical ? 10 : 1));
  }

  const paths = {};
  for (const n of new Set(lengths)) {
    paths[n] = cells.flatMap(p => [line(p,n,false),line(p,n,true)]).filter(Boolean);
  }

  // Build one ship at a time. Backtrack if the remaining space is too small.
  function randomFleet(rng=Math.random) {
    const fleet = [];
    function add(blocked) {
      if (fleet.length === lengths.length) return true;
      const options = paths[lengths[fleet.length]].filter(ship=>ship.every(p=>!blocked.has(p)));
      while (options.length) {
        const [ship] = options.splice(Math.floor(rng()*options.length),1);
        fleet.push(ship.slice());
        const next = new Set(blocked);
        for (const p of cells) if (ship.some(q=>near(p,q))) next.add(p);
        if (add(next)) return true;
        fleet.pop();
      }
      return false;
    }
    if (!add(new Set())) throw Error('Keine gültige Aufstellung');
    return fleet;
  }

  function relocate(fleet,id,start,vertical) {
    const ship = line(start,lengths[id],vertical);
    if (!ship || fleet.some((other,i)=>i!==id && other.some(p=>ship.some(q=>near(p,q))))) return null;
    return fleet.map((other,i)=>i===id ? ship : other);
  }

  function ocean(fleet) {
    return {fleet, marks:cells.map(()=>''), remaining:lengths.slice(), shots:0};
  }

  function fire(target,p) {
    const {fleet,marks,remaining} = target;
    if (!Number.isInteger(p) || marks[p]!=='') return null;
    target.shots++;
    const ship = fleet.find(s=>s.includes(p));
    if (!ship) return marks[p]='miss';
    marks[p]='hit';
    const sunk = ship.every(q=>marks[q]==='hit');
    if (sunk) {
      remaining.splice(remaining.indexOf(ship.length),1);
      for (const q of ship) marks[q]='sunk';
    }
    // A diagonal neighbour of a hit, and all neighbours of a wreck, are water.
    for (const q of cells) {
      if (marks[q]) continue;
      if (sunk ? ship.some(r=>near(q,r)) : near(p,q) && x(p)!==x(q) && y(p)!==y(q)) {
        marks[q]='clear';
      }
    }
    return marks[p];
  }

  // The computer receives only public observations, never ship positions.
  function aim(marks,remaining,difficulty,rng=Math.random) {
    const open = cells.filter(p=>marks[p]==='');
    if (!open.length) return null;
    if (difficulty==='easy') return pick(open,rng);
    const hits = cells.filter(p=>marks[p]==='hit');
    const next = open.filter(p=>hits.some(q=>near(p,q) && (x(p)===x(q)||y(p)===y(q))));
    if (difficulty==='medium') return pick(next.length ? next : open,rng);

    // Score all legal lines, preferring extensions of the longest known hits.
    const scores = cells.map(()=>0);
    for (const n of remaining) {
      for (const path of paths[n]) {
        if (path.some(p=>marks[p] && marks[p]!=='hit')) continue;
        if (hits.some(h=>!path.includes(h) && path.some(p=>near(p,h)))) continue;
        const count = path.filter(p=>marks[p]==='hit').length;
        if (hits.length && !count) continue;
        for (const p of path) scores[p]+=10**count;
      }
    }
    // Every remaining ship occupies at least one square of each checkerboard colour.
    const parity = open.filter(p=>(x(p)+y(p))%2===0);
    const pool = next.length ? next : parity.length ? parity : open;
    const max = Math.max(...pool.map(p=>scores[p]));
    return pick(pool.filter(p=>scores[p]===max),rng);
  }

  class Match {
    constructor(player, difficulty, rng=Math.random) {
      this.player=ocean(player);
      this.computer=ocean(randomFleet(rng));
      this.difficulty=difficulty;
      this.rng=rng;
      this.turn='player';
      this.winner=null;
    }
    shoot(side,p) {
      if (this.winner || this.turn!==side) return null;
      const target = side==='player' ? this.computer : this.player;
      if (side==='computer') p=aim(target.marks.slice(),target.remaining.slice(),this.difficulty,this.rng);
      const result = fire(target,p);
      if (!result) return null;
      if (!target.remaining.length) this.winner=side;
      else if (result==='miss') this.turn=side==='player' ? 'computer' : 'player';
      return {side,p,result};
    }
  }
  return {lengths,cells,coordinate,line,randomFleet,relocate,fire,ocean,aim,Match};
})();
if (typeof module!=='undefined') module.exports=SeaBattle;
