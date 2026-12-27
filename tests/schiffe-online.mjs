// Run with the optional PHP WebAssembly packages documented in README.md.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {createRequire} from 'node:module';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const moduleURL = name => process.env.PHP_WASM_MODULES
  ? pathToFileURL(path.resolve(process.env.PHP_WASM_MODULES,name,'index.js')).href : name;
const {PHP,loadPHPRuntime} = await import(moduleURL('@php-wasm/universal'));
const {getPHPLoaderModule} = await import(moduleURL('@php-wasm/node-8-3'));
const php = new PHP(await loadPHPRuntime(await getPHPLoaderModule()));
const require=createRequire(import.meta.url);
const {randomFleet,fire,ocean}=require('../schiffe-versenken/engine.js');
const fleet=randomFleet(()=>0);
const scriptPath='/site/schiffe-versenken/api.php';
php.mkdirTree('/site/schiffe-versenken');
php.writeFile(scriptPath,fs.readFileSync(path.join(root,'schiffe-versenken/api.php')));
let tail=Promise.resolve();
function request(body,dir='/data'){
  const pending=tail.then(async()=>{
    const result=await php.run({scriptPath,relativeUri:scriptPath,method:'POST',
      headers:{'Content-Type':'application/json'},env:{SCHIFFE_DATA_DIR:dir},
      body:new TextEncoder().encode(JSON.stringify(body))});
    return {status:result.httpStatusCode,body:JSON.parse(result.text)};
  });
  tail=pending.catch(()=>{});
  return pending;
}
async function call(action,token,extra={},expected=200){
  const res=await request({action,token,...extra});
  assert.equal(res.status,expected,JSON.stringify(res.body));
  return res.body;
}
function age(seconds){
  const file='/data/room.php';
  const [guard,text]=php.readFileAsText(file).split('\n');
  const data=JSON.parse(text);
  for(const p of Object.values(data.players))p.seen-=seconds;
  for(const r of Object.values(data.rooms))r.expires-=seconds;
  php.writeFile(file,guard+'\n'+JSON.stringify(data));
}

test('Invitations reserve exactly two players, expire and release both seats',async()=>{
  await call('poll','invalid',{},410);
  const a=(await call('join',null,{name:'Eva'})).token;
  await call('join',null,{name:'Eva'},409);
  const b=(await call('join',null,{name:'Lars'})).token;
  const c=(await call('join',null,{name:'Emma'})).token;
  const roster=(await call('poll',c)).players;
  assert.equal(roster.length,2);
  assert.ok(!JSON.stringify(roster).includes(a));
  const to=roster[1].id;
  await call('poll',to,{},410);
  const {room}=await call('invite',a,{to});
  assert.equal((await call('poll',b)).incoming,true);
  assert.ok((await call('poll',c)).players.every(p=>p.busy));
  await call('invite',c,{to},409);
  await call('accept',a,{room},409);
  await call('accept',c,{room},409);
  await call('cancel',b,{room});
  assert.match((await call('poll',a)).notice,/abgelehnt/);
  const next=await call('invite',a,{to});
  await call('accept',b,{room},409);
  age(46);
  assert.equal((await call('poll',b)).phase,'lobby');
  await call('accept',b,{room:next.room},409);
  age(95);
  await call('poll',b,{},410);
});

test('PHP enforces fleets, turns and hidden information until each player sees the final result',async()=>{
  const a=(await call('join',null,{name:'Anna'})).token;
  const b=(await call('join',null,{name:'Bob'})).token;
  const to=(await call('poll',a)).players[0].id;
  const {room}=await call('invite',a,{to});
  await call('accept',b,{room});
  for(const first of [[0,1,2,3],[8,9,10,11,12],[0,1,2,3,5],[0,1,2,3,4.5],[1,2,3,4,5]]){
    await call('ready',a,{room,fleet:[first,...fleet.slice(1)]},409);
  }
  await call('ready',a,{room,fleet});
  await call('ready',a,{room,fleet},409);
  const waiting=await call('poll',b);
  assert.equal(waiting.fleet,null);
  assert.equal(waiting.otherReady,true);
  const view=await call('ready',b,{room,fleet});
  assert.deepEqual(view.enemy.fleet,[]);
  assert.deepEqual(view.own.fleet,fleet);
  const [first,second]=view.myTurn?[b,a]:[a,b];
  await call('shoot',second,{room,p:3},409);
  await call('shoot',first,{room,p:100},409);
  const miss=await call('shoot',first,{room,p:99});
  assert.equal(miss.myTurn,false);
  await call('shoot',first,{room,p:0},409);
  const board=ocean(fleet);
  let result;
  for(const p of fleet.flat()){
    fire(board,p);
    result=await call('shoot',second,{room,p});
    assert.deepEqual(result.enemy.marks,board.marks);
    assert.deepEqual(result.enemy.remaining,board.remaining);
    assert.deepEqual(result.enemy.fleet,fleet.filter(ship=>board.marks[ship[0]]==='sunk'));
    if(p===0){
      await call('shoot',second,{room,p},409);
      await call('shoot',second,{room,p:11},409);
    }
  }
  assert.equal(result.phase,'finished');
  assert.equal(result.won,true);
  assert.equal((await call('back',second)).phase,'lobby');
  const lost=await call('poll',first);
  assert.equal(lost.won,false);
  assert.deepEqual(lost.enemy.fleet,fleet);
  await call('back',first);
  const again=await call('invite',a,{to});
  await call('accept',b,{room:again.room});
  await call('quit',a,{room:again.room});
  assert.match((await call('poll',b)).notice,/beendet/);
  await call('leave',a);
  assert.equal((await call('poll',b)).players.length,0);
});

test('Two browsers can select, decline, accept, resume, play to a win, then return to the lobby',
  {skip:!process.env.CHROMIUM},async()=>{
    const {chromium}=require('playwright');
    const browser=await chromium.launch({executablePath:process.env.CHROMIUM});
    const errors=[];
    async function player(name,width){
      const page=await browser.newPage({viewport:{width,height:800},hasTouch:true,serviceWorkers:'block'});
      page.on('pageerror',e=>errors.push(e.message));
      page.setDefaultTimeout(12000);
      await page.addInitScript(()=>{
        Math.random=()=>0;
        const wait=window.setTimeout;
        window.setTimeout=(fn,ms,...args)=>wait(fn,ms===1500?300:ms,...args);
      });
      await page.route('**/*',async r=>{
        const url=new URL(r.request().url());
        if(url.pathname==='/schiffe-versenken/api.php'){
          const {status,body}=await request(r.request().postDataJSON(),'/browser');
          return r.fulfill({status,json:body});
        }
        const file=path.resolve(root,'.'+url.pathname);
        if(!file.startsWith(root+path.sep)||!fs.existsSync(file))return r.abort();
        return r.fulfill({path:file});
      });
      await page.goto('https://game.test/schiffe-versenken/index.html');
      await page.tap('#online');
      await page.fill('#nickname',name);
      await page.tap('#join button');
      await page.waitForSelector('#waiting');
      return page;
    }
    const widthOK=async p=>assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    try{
      const a=await player('Lina',360),b=await player('Chris',1230);
      await a.getByText('Chris',{exact:true}).waitFor();
      await widthOK(a);
      await a.tap('#players button');
      await b.click('#decline');
      await a.getByText(/abgelehnt/).waitFor();
      await b.click('#players button');
      await a.tap('#accept');
      await a.waitForSelector('#duel');
      await widthOK(a);
      await a.tap('#start');
      await a.waitForSelector('#setup[inert]');
      await b.getByText('Die andere Flotte ist bereit.').waitFor();
      await b.click('#start');
      for(const p of [a,b])await p.waitForSelector('#battle');
      await a.reload();
      await a.waitForSelector('#battle');
      await widthOK(a);
      const [first,second]=await a.locator('#battle').getAttribute('data-state')==='player'?[a,b]:[b,a];
      assert.equal(await first.locator('#enemy .ship').count(),0);
      await first.tap('#enemy [data-p="99"]');
      await second.waitForSelector('#own .miss');
      for(const p of fleet.flat()){
        await second.locator('#enemy [data-p="'+p+'"]').click();
        await second.waitForSelector('#enemy .cell[data-p="'+p+'"]:is(.hit,.sunk)');
      }
      await second.getByText('Gewonnen!').waitFor();
      await second.click('#again');
      await first.getByText('Verloren',{exact:true}).waitFor();
      await first.click('#again');
      await a.waitForSelector('#players button');
      await a.tap('#leave');
      await b.getByText(/Du bist zuerst/).waitFor();
      await a.tap('#solo');
      await a.waitForSelector('#setup');
      assert.equal(await a.locator('#setup fieldset').isVisible(),true);
      assert.deepEqual(errors,[]);
    }finally{await browser.close();}
  });
