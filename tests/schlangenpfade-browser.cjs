// Run separately with Playwright and Chromium installed.
const {chromium} = require('playwright');
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const levels = require('../schlangenpfade/levels.js');
const root = path.resolve(__dirname, '..');

async function run() {
  const browser = await chromium.launch({executablePath:process.env.CHROMIUM || undefined});
  const errors = [];
  try {
    const page = await browser.newPage({viewport:{width:375,height:720},hasTouch:true,serviceWorkers:'block'});
    page.on('pageerror', e => errors.push(e.message));
    const submissions = [];
    await page.route('**/*', route => {
      const url = new URL(route.request().url());
      if (url.pathname === '/highscore/api.php') {
        submissions.push(route.request().postDataJSON());
        return route.fulfill({json:{ok:true}});
      }
      const file = path.resolve(root, '.' + url.pathname);
      return file.startsWith(root + path.sep) && fs.existsSync(file) && fs.statSync(file).isFile()
        ? route.fulfill({path:file}) : route.fulfill({status:404});
    });
    await page.context().addCookies([{url:'https://games.test', name:'spielewelt_name', value:'Test'}]);
    await page.goto('https://games.test/schlangenpfade/index.html');
    const board = page.locator('canvas');
    const moves = () => page.locator('#moves').textContent();
    const cdp = await page.context().newCDPSession(page);
    const touch = (type, point) => cdp.send('Input.dispatchTouchEvent', {type,touchPoints:point?[point]:[]});
    const {x,y,width} = await board.boundingBox();
    const pos = n => ({x:x+(74+n%7*100)*width/748,y:y+(74+Math.floor(n/7)*100)*width/748});
    // Pull purple by the tail around a corner, then switch to the head.
    await touch('touchStart',pos(2));
    await touch('touchMove',pos(3));
    await touch('touchMove',pos(10));
    await touch('touchEnd');
    assert.equal(await moves(),'2');
    assert.match(await page.textContent('#status'),/Schwanz/);
    await page.click('#undo');
    assert.match(await page.textContent('#status'),/Schwanz/);
    await page.keyboard.press('s');
    await page.keyboard.press('ArrowRight');
    assert.equal(await moves(),'4');
    await page.keyboard.press('s');
    await page.keyboard.press('ArrowRight');
    assert.equal(await moves(),'5');
    await page.click('#reset');
    await touch('touchStart',pos(45));
    await touch('touchMove',pos(48));
    await touch('touchEnd');
    assert.equal(await moves(),'3');
    await page.click('#undo');
    assert.equal(await moves(),'4');
    assert.equal(await page.textContent('#home'),'0 / 3');
    await page.click('#reset');
    await touch('touchStart',pos(16));
    await touch('touchMove',pos(2)); // through a wall
    await touch('touchCancel');
    assert.equal(await moves(),'0');
    await page.click('#hint');
    assert.match(await page.textContent('#status'),/Gelb/);
    await page.keyboard.press('ArrowRight');
    assert.equal(await moves(),'1');
    await page.click('#reset');
    for (const [id, route] of levels[0].route) {
      await touch('touchStart',pos(levels[0].snakes[id][0]));
      for (const target of route) await touch('touchMove',pos(target));
      await touch('touchEnd');
    }
    await page.locator('#win').waitFor({timeout:2000});
    assert.equal(submissions.length,1);
    assert.equal(submissions[0].moves,13);
    assert.equal(submissions[0].level,'1');
    assert.equal(submissions[0].game,'schlangenpfade');
    await page.click('#next');
    await page.reload();
    assert.equal(await page.textContent('#level'),'Level 2 / 75');
    assert.equal(await page.textContent('#progress'),'1 / 75 gelöst');
    await page.click('#hard');
    assert.equal(await page.locator('#levels button:visible').count(),25);
    await page.locator('#levels button').nth(25).click();
    await page.click('#hint');
    assert.match(await page.textContent('#status'),/Schwanz/);
    const hard = await board.boundingBox();
    const at = n => ({x:hard.x+(74+n%9*100)*hard.width/948,y:hard.y+(74+Math.floor(n/9)*100)*hard.width/948});
    await touch('touchStart',at(60));
    await touch('touchMove',at(51));
    await touch('touchMove',at(52));
    await touch('touchEnd');
    assert.equal(await moves(),'2');
    await page.click('#hint');
    assert.match(await page.textContent('#status'),/Kopf/);
    await page.setViewportSize({width:320,height:640});
    await page.click('#expert');
    assert.equal(await page.locator('#levels button:visible').count(),25);
    await page.locator('#levels button:visible').first().click();
    assert.equal(await page.textContent('#level'),'Level 51 / 75 · Sehr schwer');
    await page.click('#hint');
    assert.match(await page.textContent('#status'),/Kopf|Schwanz/);
    const expert = await board.boundingBox();
    const cell = n => ({x:expert.x+(74+n%9*100)*expert.width/948,y:expert.y+(74+Math.floor(n/9)*100)*expert.width/948});
    const [snake, firstPath, tail] = levels[50].route[0];
    await touch('touchStart',cell(levels[50].snakes[snake].at(tail ? -1 : 0)));
    for (const p of firstPath) await touch('touchMove',cell(p));
    await touch('touchEnd');
    assert.equal(Number(await moves()),firstPath.length);
    for (let i=0; i<levels.length; i++) {
      await page.locator('#levels button').nth(i).evaluate(b=>b.click());
      assert.equal(await page.textContent('#name'),levels[i].name);
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    }
    await page.setViewportSize({width:1240,height:850});
    await page.click('#original');
    await page.locator('#levels button').first().click();
    const box = await board.boundingBox();
    const center = n => [box.x+(74+n%7*100)*box.width/748,box.y+(74+Math.floor(n/7)*100)*box.width/748];
    await page.mouse.move(...center(2));
    await page.mouse.down();
    await page.mouse.move(...center(5));
    await page.mouse.up();
    assert.equal(await moves(),'3');
    await page.click('#reset');
    await page.mouse.move(...center(16));
    await page.mouse.down();
    for (const n of [17,3,6]) await page.mouse.move(...center(n));
    await page.mouse.up();
    assert.equal(await page.textContent('#home'),'1 / 3');
    assert.equal(await moves(),'6');
    await page.goto('https://games.github.io/schlangenpfade/index.html');
    assert.equal(await page.locator('[data-game-highscores]').count(),0);
    assert.equal(await page.locator('#levels button').count(),75);
    await page.emulateMedia({reducedMotion:'reduce'});
    // Replay the complete campaign via actual board taps and the next-level button.
    await page.evaluate(() => {
      for (const [i,level] of snakeLevels.entries()) {
        const current = document.querySelector('#levels [aria-current]');
        if (current.hidden || Number(current.textContent) !== i+1) throw Error('Wrong group at level ' + (i+1));
        const canvas = document.querySelector('canvas');
        const board = new SnakeBoard.Board(document.createElement('canvas'), level);
        const tap = p => {
          const [x,y] = board.point(p);
          const box = canvas.getBoundingClientRect();
          canvas.dispatchEvent(new PointerEvent('pointerdown', {
            isPrimary:true, pointerId:1, clientX:box.left+x*box.width*2/canvas.width,
            clientY:box.top+y*box.height*2/canvas.height
          }));
        };
        for (const [id, route] of level.route) {
          for (const p of route) {
            document.querySelector('#hint').click();
            tap(p);
          }
        }
        if (document.querySelector('#win').hidden) throw Error('Level ' + (i+1));
        if (i<snakeLevels.length-1) document.querySelector('#next').click();
      }
    });
    assert.equal(await page.textContent('#progress'),'75 / 75 gelöst');
    assert.equal(await page.textContent('#success'),'Alle 75 gelöst!');
    for (const [solved,group] of [[25,'hard'],[50,'expert']]) {
      await page.evaluate(count => {
        const best = Object.fromEntries(Array.from({length:count},(_, i)=>[i,100]));
        localStorage.setItem('spielewelt-schlangenpfade-v1',JSON.stringify(best));
      },solved);
      await page.reload();
      assert.equal(await page.textContent('#name'),levels[solved].name);
      assert.equal(await page.textContent('#progress'),solved + ' / 75 gelöst');
      assert.equal(await page.getAttribute('#'+group,'aria-pressed'),'true');
    }
    assert.deepEqual(errors,[]);
    console.log('Touch, mouse, keyboard, all level layouts, highscore, progress and static mode OK');
  } finally { await browser.close(); }
}

run().catch(error => { console.error(error); process.exitCode = 1; });
