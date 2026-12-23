const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const W=require('../wordle/engine.js'),words=require('../wordle/words.js');
test('Word lists contain unique sorted ASCII words, with every answer accepted',()=>{
 assert.equal(words.allowed.length,8068);assert.equal(words.answers.length,1031);
 for(const [name,list] of Object.entries(words)){
  assert.ok(list.every(w=>/^[A-Z]{5}$/.test(w)));assert.equal(new Set(list).size,list.length);assert.deepEqual([...list].sort(),list);
  assert.deepEqual(fs.readFileSync(path.join(__dirname,'../wordle/words',name+'.txt'),'utf8').trim().split('\n'),list);
 }
 const allowed=new Set(words.allowed);assert.ok(words.answers.every(w=>allowed.has(w)));
 for(const word of ['BLUME','WOLKE','AMPEL','KISTE','APFEL','KASSE','MOTOR','WELLE'])assert.ok(allowed.has(word),word);
});
test('Unicode is rejected before case conversion instead of transliterated',()=>{
 assert.equal(W.normalize('blume'),'BLUME');
 for(const word of ['maße','MAẞE','ÄHREN','grüße','heiße','ölend','AB CD','abc12','ＡＢＣＤＥ'])assert.equal(W.normalize(word),null,word);
});
test('Correct letters take priority and repeated guesses never invent letters',()=>{
 assert.deepEqual(W.evaluate('WELLE','LALLE'),['absent','absent','correct','correct','correct']);
 assert.deepEqual(W.evaluate('EBENE','EEEEE'),['correct','absent','correct','absent','correct']);
 assert.deepEqual(W.evaluate('MOTOR','TROTT'),['present','present','present','absent','absent']);
 assert.deepEqual(W.evaluate('BLUME','blume'),Array(5).fill('correct'));
 assert.throws(()=>W.evaluate('maße','MASSE'),TypeError);
});
test('All 59,049 combinations over three letters obey letter-count conservation',()=>{
 const samples=[];
 for(let n=0;n<243;n++){let code=n,s='';for(let i=0;i<5;i++){s+='ABC'[code%3];code=Math.floor(code/3);}samples.push(s);}
 for(const answer of samples)for(const guess of samples){
  const marks=W.evaluate(answer,guess);
  for(let i=0;i<5;i++)assert.equal(marks[i]==='correct',answer[i]===guess[i]);
  for(const letter of 'ABC'){
   const colored=marks.filter((m,i)=>m!=='absent'&&guess[i]===letter).length;
   assert.equal(colored,Math.min([...answer].filter(c=>c===letter).length,[...guess].filter(c=>c===letter).length));
  }
 }
});
test('Unknown or incomplete words never consume attempts',()=>{
 const r=new W.Round('BLUME',words.allowed);
 assert.equal(r.submit('BLU').error,'length');assert.equal(r.submit('XYZZZ').error,'unknown');assert.equal(r.submit('maße').error,'length');assert.equal(r.guesses.length,0);
 const result=r.submit('wolke');assert.equal(result.attempt,1);assert.equal(r.guesses[0].word,'WOLKE');assert.equal(result.over,false);
});
test('Six misses end the round; winning can also happen on the sixth guess',()=>{
 const r=new W.Round('BLUME',words.allowed);
 for(let i=0;i<6;i++)r.submit('WOLKE');assert.equal(r.over,true);assert.equal(r.won,false);assert.equal(r.submit('BLUME').error,'finished');assert.equal(r.guesses.length,6);
 const win=new W.Round('BLUME',words.allowed);for(let i=0;i<5;i++)win.submit('WOLKE');assert.equal(win.submit('BLUME').won,true);assert.equal(win.guesses.length,6);
});
test('Keyboard knowledge only improves; a gray duplicate does not erase green',()=>{
 const states=W.keyStates([{word:'LALLE',marks:W.evaluate('WELLE','LALLE')},{word:'MOTOR',marks:['absent','absent','absent','absent','absent']}]);
 assert.equal(states.L,'correct');assert.equal(states.E,'correct');assert.equal(states.A,'absent');
});
test('Random selection excludes the previous answer without a daily seed',()=>{
 const pool=['BLUME','LAMPE','WOLKE'];
 for(const previous of pool){const found=new Set();for(let i=0;i<100;i++){const choice=W.chooseWord(pool,previous,()=>i/100);assert.notEqual(choice,previous);found.add(choice);}assert.equal(found.size,2);}
 assert.equal(W.chooseWord(['BLUME'],'BLUME',()=>0),'BLUME');assert.throws(()=>W.chooseWord([],''),TypeError);assert.throws(()=>W.chooseWord(pool,'',()=>1),RangeError);
});
test('Statistics count completed rounds and wins once without mutating prior values',()=>{
 const before=W.emptyStats(),won=W.record(before,true,3),lost=W.record(won,false,6);
 assert.equal(before.played,0);assert.equal(won.played,1);assert.equal(won.distribution[2],1);assert.equal(won.streak,1);
 assert.equal(lost.played,2);assert.equal(lost.won,1);assert.equal(lost.streak,0);assert.equal(lost.bestStreak,1);assert.deepEqual(W.readStats(JSON.stringify(lost)),lost);
 for(const bad of ['{','null','[]',JSON.stringify({played:-1}),JSON.stringify({...won,won:100})])assert.deepEqual(W.readStats(bad),W.emptyStats());
});
