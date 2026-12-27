// Run separately with Playwright and Chromium installed.
const {chromium} = require('playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');

async function run() {
  const browser = await chromium.launch({executablePath:process.env.CHROMIUM || undefined});
  const errors = [], scores = [];
  try {
    const page = await browser.newPage({viewport:{width:375,height:812},hasTouch:true,serviceWorkers:'block'});
    page.setDefaultTimeout(5000);
    page.on('pageerror',error => errors.push(error.message));
    await page.route('**/*',route => {
      const url = new URL(route.request().url());
      if (url.pathname === '/highscore/api.php') {
        scores.push(route.request().postDataJSON());
        return route.fulfill({json:{ok:true}});
      }
      const file = path.resolve(root,'.'+url.pathname);
      return file.startsWith(root+path.sep) && fs.existsSync(file) && fs.statSync(file).isFile()
        ? route.fulfill({path:file}) : route.fulfill({status:404});
    });
    const cats = page.getByRole('button',{name:'Mewdoku'});
    const crowns = page.getByRole('button',{name:'Queens'});
    const cells = page.locator('#board .cell');
    const message = () => page.textContent('#message');
    const state = () => cells.evaluateAll(all=>all.map(cell=>[cell.className,cell.style.cssText,cell.textContent]));
    await page.context().addCookies([{url:'https://test.invalid',name:'spielewelt_name',value:'Test'}]);
    await page.goto('https://test.invalid/queens/index.html');
    assert.equal(await crowns.getAttribute('aria-pressed'),'true');
    await cells.nth(0).tap();
    await cells.nth(0).tap();
    await cells.nth(2).tap();
    await page.check('#autox');
    assert.ok(await page.locator('.auto').count()>0);
    await page.waitForFunction(()=>document.querySelector('#time').textContent!=='00:00');
    const before = await state();
    await cats.tap();
    assert.deepEqual(await state(),before);
    assert.notEqual(await page.textContent('#time'),'00:00');
    assert.equal(await page.textContent('#piece-count'),'Katzen');
    assert.equal(await page.getAttribute('.cell.queen use','href'),'#cat');
    assert.match(await cells.first().getAttribute('aria-label'),/Katze/);
    assert.doesNotMatch(await page.innerText('body'),/Krone|👑|♛/);
    await page.click('#undo');
    assert.equal(await page.textContent('#crosses'),'0');
    await cells.nth(1).click({button:'right'});
    assert.equal(await page.locator('.conflict').count(),2);
    assert.match(await message(),/Katzen/);
    await crowns.tap();
    assert.match(await message(),/Kronen/);
    assert.equal(await page.getAttribute('.cell.queen use','href'),'#crown');
    await page.click('#hint');
    await cats.tap();
    assert.match(await message(),/Katze/);
    assert.equal(await page.locator('.hint').count(),1);
    await page.reload();
    assert.equal(await cats.getAttribute('aria-pressed'),'true');
    await page.selectOption('#level','hard');
    assert.equal(await cells.count(),64);
    await page.focus('#board');
    await page.keyboard.press('q');
    assert.equal(await page.getAttribute('.cell.queen use','href'),'#cat');
    await page.click('#reset');
    await page.click('#hint');
    const answer = await page.evaluate(()=>window.queensTest.createPuzzle('hard',1).solution);
    const submission = page.waitForResponse('**/highscore/api.php?action=scores');
    for (const [row,col] of answer.entries()) await cells.nth(row*8+col).click({button:'right'});
    await submission;
    assert.equal(await page.isVisible('#win'),true);
    assert.match(await page.textContent('#win-detail'),/8 Katzen .*1 Hinweis/);
    await crowns.click();
    assert.match(await page.textContent('#win-detail'),/8 Kronen .*1 Hinweis/);
    assert.equal(await page.getAttribute('.win-icon use','href'),'#crown');
    await cats.click();
    assert.equal(scores.length,1);
    assert.equal(scores[0].game,'queens');
    assert.equal(scores[0].level,'hard');
    await page.click('#again');
    assert.equal(await page.textContent('#edition'),'Rätsel 02');
    assert.equal(await page.textContent('#piece-count'),'Katzen');
    for (const width of [320,375,390,768,1024,1366]) {
      await page.setViewportSize({width,height:820});
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'layout '+width);
    }
    await page.addInitScript(()=>Object.defineProperty(window,'localStorage',{get(){throw Error('blocked');}}));
    await page.goto('https://test.github.io/queens/index.html');
    assert.equal(await page.locator('[data-game-highscores]').count(),0);
    await cats.click();
    await cells.first().click({button:'right'});
    assert.equal(await page.getAttribute('.cell.queen use','href'),'#cat');
    assert.deepEqual(errors,[]);
    console.log('Queens and Mewdoku switching, input, state, win, scoring, layout and storage OK');
  } finally { await browser.close(); }
}
run().catch(error=>{console.error(error);process.exitCode=1;});
