// Actual UI event handlers with a minimal DOM. Native layout needs a browser.
const {test}=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs'),path=require('node:path');
const W=require('../wordle/engine.js'),words=require('../wordle/words.js');
function setup({storage=new Map(),blocked=false}={}){
 let doc;const buttons=[],submissions=[];
 class Element{
  constructor(tag='div'){this.tag=tag;this.children=[];this.events={};this.attributes={};this.dataset={};this.style={};this.textContent='';this.hidden=false;this.disabled=false;}
  addEventListener(name,fn){(this.events[name]??=[]).push(fn);}
  send(name,extra={}){const event={target:this,preventDefault(){},...extra};for(const fn of this.events[name]||[])fn(event);}
  click(){if(!this.disabled)this.send('click');}
  setAttribute(name,value){this.attributes[name]=String(value);}
  append(...items){for(const item of items){if(item.tag==='fragment')this.children.push(...item.children);else this.children.push(item);}}
  replaceChildren(...items){this.children=[];this.append(...items);}
  closest(selector){if(this.tag==='button')return selector.startsWith('button:not')&&!this.dataset.wordleKey?this:null;if(['input','textarea','select','a'].includes(this.tag)&&selector.split(',').includes(this.tag))return this;return null;}
  focus(){doc.activeElement=this;}
 }
 const ids={};for(const id of ['board','keyboard','status','attempt','result','result-title','result-text','next','new-round','word-count','played','win-rate','streak','best-streak','distribution'])ids[id]=new Element(['next','new-round'].includes(id)?'button':'div');
 doc=new Element('document');doc.getElementById=id=>ids[id];doc.createElement=tag=>{const el=new Element(tag);if(tag==='button')buttons.push(el);return el;};doc.createDocumentFragment=()=>new Element('fragment');
 const c={window:{Wordle:{...W,chooseWord:(list,previous)=>W.chooseWord(list,previous,()=>0)},WordleWords:{allowed:words.allowed,answers:['BLUME','WOLKE','KISTE']},Highscore:{submit:r=>submissions.push(r)}},document:doc,performance:{now:()=>1000},localStorage:{getItem:key=>{if(blocked)throw Error('blocked');return storage.get(key)??null;},setItem:(key,value)=>{if(blocked)throw Error('blocked');storage.set(key,value);}}};
 vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../wordle/game.js'),'utf8'),c);
 const key=value=>doc.send('keydown',{key:value,target:ids.board});const type=word=>{for(const letter of word)key(letter);};
 return {ids,doc,buttons,submissions,storage,key,type};
}
test('Page opening creates an empty six-by-five board and all 26 keyboard letters',()=>{
 const h=setup();assert.equal(h.ids.board.children.length,6);assert.ok(h.ids.board.children.every(r=>r.children.length===5));assert.equal(h.buttons.filter(b=>b.dataset.wordleKey.length===1).length,26);assert.equal(h.ids.attempt.textContent,'1 / 6');assert.equal(h.ids.result.hidden,true);
});
test('Physical keyboard, backspace and validation retain attempts on bad inputs',()=>{
 const h=setup();h.type('BLU');h.key('Enter');assert.match(h.ids.status.textContent,/fünf/);assert.equal(h.ids.attempt.textContent,'1 / 6');
 for(let i=0;i<3;i++)h.key('Backspace');h.type('XYZZZ');h.key('Enter');assert.match(h.ids.status.textContent,/nicht in der Wortliste/);assert.equal(h.ids.attempt.textContent,'1 / 6');
 h.key('ß');assert.match(h.ids.status.textContent,/nicht erlaubt/);assert.equal(h.ids.board.children[0].children.map(t=>t.textContent).join(''),'XYZZZ');
});
test('Touch keyboard wins, reveals word, stores stats and submits exactly once',()=>{
 const h=setup();for(const letter of 'BLUME')h.buttons.find(b=>b.dataset.wordleKey===letter).click();h.buttons.find(b=>b.dataset.wordleKey==='ENTER').click();
 assert.equal(h.ids.result.hidden,false);assert.equal(h.ids.attempt.textContent,'1 / 6');assert.match(h.ids['result-text'].textContent,/BLUME/);assert.equal(h.submissions.length,1);assert.equal(h.submissions[0].game,'wordle');assert.equal(h.submissions[0].level,'random');assert.equal(h.submissions[0].moves,1);
 h.key('Enter');assert.equal(h.submissions.length,1);assert.equal(h.ids.played.textContent,1);assert.equal(h.ids['win-rate'].textContent,'100 %');assert.ok(h.buttons.every(b=>b.disabled));
});
test('Six misses reveal the answer but do not submit a winning highscore',()=>{
 const h=setup();for(let i=0;i<6;i++){h.type('WOLKE');h.key('Enter');}assert.match(h.ids['result-text'].textContent,/BLUME/);assert.equal(h.ids.played.textContent,1);assert.equal(h.ids['win-rate'].textContent,'0 %');assert.equal(h.submissions.length,0);
 h.key('Enter');assert.equal(h.ids.played.textContent,1);
});
test('New round and reload choose a fresh word, preserve statistics and clear guesses',()=>{
 const h=setup();h.type('BLUME');h.key('Enter');h.ids.next.click();assert.equal(h.ids.result.hidden,true);assert.ok(h.ids.board.children.every(r=>r.children.every(t=>!t.textContent)));assert.equal(h.ids.played.textContent,1);
 assert.equal(h.storage.get('spielewelt-wordle-last-v1'),'WOLKE');
 const reloaded=setup({storage:h.storage});assert.equal(reloaded.storage.get('spielewelt-wordle-last-v1'),'BLUME');assert.equal(reloaded.ids.played.textContent,1);assert.equal(reloaded.ids.attempt.textContent,'1 / 6');
});
test('No-storage and malformed saved stats still allow a complete round',()=>{
 for(const options of [{blocked:true},{storage:new Map([['spielewelt-wordle-stats-v1','{broken']])}]){const h=setup(options);h.type('BLUME');h.key('Enter');assert.equal(h.ids.result.hidden,false);assert.equal(h.submissions.length,1);h.ids.next.click();assert.equal(h.ids.result.hidden,true);}
});
test('External inputs and controls retain their keyboard behavior',()=>{
 const h=setup();for(const tag of ['input','textarea','select','a'])h.doc.send('keydown',{key:'B',target:{closest:s=>s.split(',').includes(tag)?{}:null}});
 assert.equal(h.ids.board.children[0].children.map(t=>t.textContent).join(''),'');
});
test('Feedback updates keyboard knowledge and adds readable position descriptions',()=>{
 const h=setup();h.type('WOLKE');h.key('Enter');assert.equal(h.ids.attempt.textContent,'2 / 6');assert.match(h.ids.board.children[0].attributes['aria-label'],/richtige Stelle/);
 assert.match(h.buttons.find(b=>b.dataset.wordleKey==='E').className,/correct/);h.type('BLUME');h.key('Enter');assert.match(h.buttons.find(b=>b.dataset.wordleKey==='L').className,/correct/);
});
