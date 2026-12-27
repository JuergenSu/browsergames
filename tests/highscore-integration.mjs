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
const games = JSON.parse(fs.readFileSync(path.join(root,'highscore/games.json')));
php.mkdirTree('/site/highscore');
php.mkdirTree('/scores');
for (const file of ['highscore/api.php','highscore/games.json']) {
  php.writeFile('/site/'+file,fs.readFileSync(path.join(root,file)));
}
for (const id of Object.keys(games)) {
  php.mkdirTree('/site/'+id);
  for (const file of ['index.html','titel.jpg','titel.svg']) {
    if (fs.existsSync(path.join(root,id,file))) php.writeFile('/site/'+id+'/'+file,'');
  }
}
async function request(query, body) {
  const scriptPath = '/site/highscore/api.php';
  const options = {scriptPath,relativeUri:scriptPath+'?'+query,method:'GET',env:{HIGHSCORE_DATA_DIR:'/scores'}};
  if (body) Object.assign(options,{method:'POST',headers:{'Content-Type':'application/json'},
    body:new TextEncoder().encode(JSON.stringify(body))});
  const response = await php.run(options);
  return {status:response.httpStatusCode,body:JSON.parse(response.text)};
}
const scores = [
  ...Array.from({length:10},(_,i) => ({game:'schlangenpfade',level:'75',name:'Alex',moves:i+75,time:71345,
    createdAt:'2026-04-04T10:00:00Z'})),
  {game:'wordle',level:'random',name:'Nina',moves:3,time:83000,createdAt:'2026-04-05T13:02:09Z'},
  {game:'akari',level:'8',name:'Mia',time:61234,createdAt:'2026-04-05T13:03:00Z'},
  {game:'tetris-puzzle',level:'random',name:'Tom',points:1250,time:120000,createdAt:'2026-04-05T13:02:09Z'},
  {game:'zip',level:'hard',name:'Julia',time:20000,createdAt:'2026-04-03T11:25:10Z'},
  {game:'schlangenpfade',level:'75',name:'Lena',moves:123,time:80200,createdAt:'2026-04-06T09:05:01Z'},
  {game:'schlangenpfade',level:'11',name:'Älter',moves:20,time:21000,createdAt:'2026-04-04T10:10:01Z'},
  {game:'akari',level:'7',name:'Oskar',time:85123,createdAt:'2026-04-05T13:03:00Z'},
  {game:'bridges',level:'1',name:'<b>Max</b>',moves:1,time:90,createdAt:'2026-03-19T13:02:00Z'},
  {game:'tetris-multiplayer',level:'random',name:'Ann',points:0,time:12000,createdAt:'2026-02-01T10:30:00Z'}
].map((row,i)=>({...row,submissionId:'test-submission-'+i}));
function seed(records=scores) {
  php.writeFile('/scores/highscores.json',JSON.stringify(records));
}

test('overview returns all installed games, including those with no entries', async () => {
  const {status,body} = await request('action=overview');
  assert.equal(status,200);
  assert.equal(body.length,Object.keys(games).length);
  assert.deepEqual(body.map(g=>g.id),(await request('action=games')).body.map(g=>g.id));
  for (const game of body) {
    assert.equal(game.latest,null);
    assert.ok(game.cover.startsWith(game.id+'/titel.'));
    assert.ok(fs.existsSync(path.join(root,game.cover)));
  }
  assert.equal((await request('action=overview',{})).status,405);
});

test('latest per game spans levels and ranks, breaking time ties by append order', async () => {
  seed();
  const {body} = await request('action=overview');
  assert.deepEqual(body.slice(0,7).map(g=>g.id),
    ['schlangenpfade','akari','tetris-puzzle','wordle','zip','bridges','tetris-multiplayer']);
  assert.deepEqual(body[0].latest,{name:'Lena',score:123,level:'75',createdAt:'2026-04-06T09:05:01Z'});
  assert.equal(body[1].latest.name,'Oskar');
  assert.equal(body[1].latest.score,85123);
  assert.equal(body[2].latest.score,1250);
  assert.equal(body[6].latest.score,0);
  assert.ok(body.slice(7).every(g=>g.latest===null));
  assert.equal(body[7].id,'futoshiki');
  const top = (await request('action=scores&game=schlangenpfade&level=75')).body;
  assert.equal(top.entries.length,10);
  assert.equal(top.entries[0].moves,75);
  assert.ok(!top.entries.some(row=>row.name==='Lena'));
});

test('new submissions update the overview, duplicate retries do not reorder games', async () => {
  seed([]);
  const row = {game:'wordle',level:'random',name:'Ali',moves:2,time:7654,submissionId:'test-submission-a'};
  assert.equal((await request('action=scores',row)).status,201);
  assert.equal((await request('action=overview')).body[0].latest.name,'Ali');
  assert.equal((await request('action=scores',{...row,game:'akari',level:'1',submissionId:'test-submission-b'})).status,201);
  assert.equal((await request('action=scores',row)).status,200);
  assert.equal((await request('action=overview')).body[0].id,'akari');
});

test('mobile and desktop gallery, image links, detail views, refresh and previous links',
  {skip:!process.env.CHROMIUM},async () => {
    seed();
    const {chromium} = createRequire(import.meta.url)('playwright');
    const browser = await chromium.launch({executablePath:process.env.CHROMIUM});
    try {
      const page = await browser.newPage({viewport:{width:1250,height:910},serviceWorkers:'block',timezoneId:'Europe/Berlin'});
      const errors = [];
      page.on('pageerror',e=>errors.push(e.message));
      let calls=0, offline=false;
      const base = 'https://test.invalid/games/';
      await page.route('**/*',async route=>{
        const url = new URL(route.request().url());
        if (!url.href.startsWith(base)) return route.abort();
        const file = path.resolve(root,url.pathname.slice('/games/'.length));
        if (file === path.join(root,'highscore/api.php')) {
          calls++;
          if (offline) return route.fulfill({status:503});
          const {status,body} = await request(url.search.slice(1));
          return route.fulfill({status,json:body});
        }
        if (!file.startsWith(root+path.sep) || !fs.existsSync(file)) return route.fulfill({status:404});
        return route.fulfill({path:file});
      });
      page.setDefaultTimeout(8000);
      const cards = page.locator('.game-card');
      const first = cards.first();
      const names = page.locator('#scores td:nth-child(2)');
      async function checkHeader() {
        const icons = await page.locator('header svg').evaluateAll(nodes => nodes.map(node => {
          const {width,height} = node.getBoundingClientRect();
          const {fill,stroke,color} = getComputedStyle(node.querySelector('path'));
          return {width,height,fill,outlined:stroke===color};
        }));
        assert.deepEqual(icons,Array(2).fill({width:18,height:18,fill:'none',outlined:true}));
      }
      await page.goto(base+'highscores.html');
      await first.waitFor();
      await checkHeader();
      const sheet = page.locator('link[href*="highscore/page.css"]');
      // The icons must remain small outlines even if the page styles fail to load.
      await sheet.evaluate(link=>{link.disabled=true;});
      await checkHeader();
      await sheet.evaluate(link=>{link.disabled=false;});
      await page.waitForFunction(()=>getComputedStyle(document.querySelector('#refresh')).display==='flex');
      assert.ok((await page.locator('#refresh').boundingBox()).height <= 48);
      assert.equal(calls,1);
      assert.equal(await cards.count(),Object.keys(games).length);
      assert.match(await first.textContent(),/Lena.*123 Züge/);
      assert.match(await cards.nth(1).textContent(),/01:25.123/);
      assert.match(await cards.nth(2).textContent(),/1.250 Punkte/);
      assert.equal(await cards.nth(5).locator('.player').textContent(),'<b>Max</b>');
      assert.equal(await cards.nth(5).locator('.player b').count(),0);
      assert.match(await cards.last().textContent(),/Noch kein Ergebnis/);
      await page.locator('.cover img').evaluateAll(imgs=>Promise.all(imgs.map(img=>{
        img.loading='eager';
        return img.decode();
      })));
      await first.locator('img').click();
      await names.first().waitFor();
      assert.equal(await names.count(),10);
      assert.equal(await page.inputValue('#level'),'75');
      assert.equal(await page.inputValue('#game'),'schlangenpfade');
      assert.match(page.url(),/game=schlangenpfade&level=75/);
      assert.match(await page.textContent('#intro'),/Lena/);
      await page.setViewportSize({width:360,height:780});
      await checkHeader();
      assert.ok((await page.locator('#refresh').boundingBox()).height <= 48);
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
      await page.selectOption('#level','11');
      await page.getByRole('cell',{name:'Älter'}).waitFor();
      await page.reload();
      await page.getByRole('cell',{name:'Älter'}).waitFor();
      await page.click('#back');
      await first.waitFor();
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
      await cards.last().click();
      await page.getByText('Hier gibt es noch keine Ergebnisse.',{exact:false}).waitFor();
      await page.selectOption('#game','hitori');
      await page.waitForFunction(()=>!document.querySelector('#level').disabled);
      assert.equal(await page.locator('#level option').count(),125);
      await page.goto(base+'highscores.html?game=zip');
      await names.first().waitFor();
      assert.equal(await page.inputValue('#level'),'hard');
      await page.click('#back');
      await first.waitFor();
      offline=true;
      await page.click('#refresh');
      await page.getByText('Highscores sind gerade nicht erreichbar.',{exact:false}).waitFor();
      assert.equal(await cards.count(),Object.keys(games).length);
      offline=false;
      seed([...scores,{...scores.at(-1),createdAt:'2026-05-01T09:05:01Z'}]);
      await page.click('#refresh');
      await first.getByText('Tetris Multiplayer').waitFor();
      const win = {game:'schiffe-versenken',level:'hard',name:'Jana',moves:45,time:62780,submissionId:'ship-submission-1'};
      assert.equal((await request('action=scores',win)).status,201);
      await page.goto(base+'highscores.html');
      const ships = page.locator('.game-card[href*="schiffe-versenken"]');
      await ships.getByText('45 Schüsse').waitFor();
      await ships.locator('img').click();
      await names.first().waitFor();
      assert.equal(await page.inputValue('#level'),'hard');
      assert.deepEqual(await page.locator('#level option').allTextContents(),['Leicht','Mittel','Schwer']);
      assert.match(await page.textContent('#scores'),/Jana.*45 Schüsse/);
      assert.match(await page.textContent('#metric'),/Schüsse/);
      assert.deepEqual(errors,[]);
    } finally { await browser.close(); }
  });
