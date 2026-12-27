const assert = require('node:assert/strict');
const {chromium} = require('playwright');
const path = require('node:path');
const fs = require('node:fs');
const {randomFleet} = require('../schiffe-versenken/engine.js');
const root=path.resolve(__dirname,'..');
const fleet=randomFleet(()=>0);

(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM || undefined});
  try {
    const page=await browser.newPage({serviceWorkers:'block',hasTouch:true,viewport:{width:1250,height:940}});
    const errors=[],scores=[];
    page.setDefaultTimeout(8000);
    page.on('pageerror',e=>errors.push(e.message));
    await page.route('**/*',route=>{
      const url=new URL(route.request().url());
      if(url.pathname==='/highscore/api.php'){
        scores.push(route.request().postDataJSON());
        return route.fulfill({status:201,json:{ok:true}});
      }
      const file=path.resolve(root,'.'+url.pathname);
      if(!file.startsWith(root+path.sep)||!fs.existsSync(file))return route.abort();
      return route.fulfill({path:file});
    });
    await page.addInitScript(()=>{
      // Reproducible fleets and fast computer turns in the final game.
      Math.random=()=>0;
      const delay=window.setTimeout;
      window.setTimeout=(fn,ms,...args)=>delay(fn,ms===850 && window.fast ? 5 : ms,...args);
    });
    const checkWidth=async()=>assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    const cell=(grid,p)=>page.locator('#'+grid+' [data-p="'+p+'"]');
    const play=async()=>page.evaluate(positions=>{
      for(const p of positions)document.querySelector('#enemy [data-p="'+p+'"]').click();
    },fleet.flat());
    await page.goto('https://games.test/schiffe-versenken/index.html');
    await checkWidth();
    assert.equal(await page.locator('#dock .occupied').count(),30);
    assert.ok(await page.evaluate(()=>{
      const ids=[...document.querySelectorAll('[id]')].map(e=>e.id);
      return new Set(ids).size===ids.length;
    }));
    await page.click('#empty');
    assert.ok(await page.isDisabled('#start'));
    await cell('dock',0).click();
    await cell('dock',15).click();
    assert.equal(await page.locator('#dock .occupied').count(),5);
    assert.match(await page.textContent('#guidance'),/Kein Platz/);
    await cell('dock',0).click();
    await page.click('#rotate');
    assert.match(await cell('dock',40).getAttribute('aria-label'),/Träger/);
    await page.click('#undo');
    assert.match(await cell('dock',4).getAttribute('aria-label'),/Träger/);
    await page.setViewportSize({width:360,height:740});
    await checkWidth();
    await page.evaluate(()=>window.scrollTo(0,0));
    const session=await page.context().newCDPSession(page);
    const touch=async(type,p)=>{
      const box=await cell('dock',p).boundingBox();
      const touchPoints=type==='touchEnd'?[]:[{x:box.x+box.width/2,y:box.y+box.height/2}];
      await session.send('Input.dispatchTouchEvent',{type,touchPoints});
    };
    await touch('touchStart',2);
    await touch('touchMove',24);
    await touch('touchEnd',24);
    assert.match(await cell('dock',22).getAttribute('aria-label'),/Träger/);
    assert.match(await cell('dock',0).getAttribute('aria-label'),/frei/);
    await page.tap('#empty');
    await page.waitForSelector("#dock .occupied",{state:"detached"});
    await page.evaluate(()=>window.scrollTo(0,0));
    for(const ship of fleet){
      if(ship[1]-ship[0]===10)await page.tap('#rotate');
      await cell('dock',ship[0]).tap();
      await cell('dock',ship.at(-1)).and(page.locator('.occupied')).waitFor();
    }
    assert.ok(await page.isEnabled('#start'));
    await page.tap('#empty');
    await page.tap('#shuffle');
    assert.ok(await page.isEnabled('#start'));
    await page.fill('input[name=player]','Lena');
    await page.click('.highscore-profile form button');
    await page.tap('[value=hard]');
    await page.tap('#start');
    await checkWidth();
    assert.equal(await page.locator('#enemy .ship').count(),0);
    assert.equal(await page.locator('#enemy [aria-label*="Unbekannt"]').count(),100);
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('Space');
    assert.equal(await cell('enemy',1).getAttribute('aria-label'),'B1 · Treffer');
    await cell('enemy',1).tap({force:true});
    assert.equal(await page.textContent('#shots'),'1');
    await play();
    await page.getByText('Gewonnen!',{exact:false}).waitFor();
    await page.getByText('Dein Ergebnis wurde',{exact:false}).waitFor();
    await checkWidth();
    assert.equal(await page.locator('#enemy .ship').count(),10);
    assert.equal(await page.textContent('#shots'),'30');
    assert.equal(scores.length,1);
    assert.equal(scores[0].level,'hard');
    assert.equal(scores[0].moves,30);
    assert.equal(scores[0].game,'schiffe-versenken');
    assert.ok(scores[0].time>0);
    await page.tap('#again');
    await page.setViewportSize({width:1250,height:940});
    await page.click('[value=easy]');
    await page.click('#start');
    await cell('enemy',99).click();
    await page.click('#new');
    await page.click('[value=cancel]');
    await page.locator('#own .hit').first().waitFor();
    await page.click('#new');
    await page.click('[value=restart]');
    await page.click('#start');
    await page.waitForTimeout(950);
    assert.equal(await page.locator('#own .hit').count(),0);
    await page.evaluate(()=>window.fast=true);
    await cell('enemy',99).click();
    await page.getByText('Die KI gewinnt',{exact:false}).waitFor();
    assert.equal(await page.locator('#own .sunk').count(),30);
    assert.equal(await page.locator('#enemy .ship').count(),10);
    assert.equal(scores.length,1);
    await page.goto('https://example.github.io/schiffe-versenken/index.html');
    assert.equal(await page.locator('[data-game-highscores]').count(),0);
    assert.ok(await page.isHidden('#online'));
    await page.click('#start');
    await play();
    assert.match(await page.textContent('#turn'),/Gewonnen/);
    assert.equal(scores.length,1);
    assert.deepEqual(errors,[]);
    console.log('OK: placement, touch, keyboard, scoring, restart, AI win and static mode');
  } finally {await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
