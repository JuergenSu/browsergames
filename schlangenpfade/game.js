(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const canvas = document.querySelector('canvas');
  const storage = 'spielewelt-schlangenpfade-v1';
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  let index, game, board, active, tip, drag, animation, started, best = {};
  try {
    const saved = JSON.parse(localStorage.getItem(storage));
    snakeLevels.forEach((_, i) => {
      if (Number.isSafeInteger(saved?.[i]) && saved[i] > 0) best[i] = saved[i];
    });
  } catch { /* Storage is optional. */ }

  const levelButtons = snakeLevels.map(({ name }, i) => {
    const button = document.createElement('button');
    button.textContent = i + 1;
    button.addEventListener('click', () => {
      start(i);
      canvas.focus({preventScroll:true});
      canvas.scrollIntoView({ block: 'center' });
    });
    $('levels').append(button);
    return button;
  });

  function progress() {
    const count = Object.keys(best).length;
    $('progress').textContent = count + ' / ' + snakeLevels.length + ' gelöst';
    document.querySelector('progress').value = count;
    levelButtons.forEach((button, i) => {
      button.classList.toggle('done', !!best[i]);
      button.title = snakeLevels[i].name + (best[i] ? ' · Bestwert ' + best[i] + ' Züge' : '');
      button.setAttribute('aria-label', 'Level ' + (i + 1) + ' · ' + button.title);
      if (i === index) button.setAttribute('aria-current','step');
      else button.removeAttribute('aria-current');
    });
  }

  function draw(frame) {
    board.draw(game, active, tip, frame);
  }

  function redraw() {
    cancelAnimationFrame(animation);
    draw();
  }

  function animate(id, body, target) {
    cancelAnimationFrame(animation);
    const exit = !game.snakes[id].length;
    const duration = exit ? 320 : 85;
    const begin = performance.now();
    function tick(now) {
      const t = Math.max(0, (now - begin) / duration);
      if (reduced.matches || t >= 1) {
        draw();
        if (game.won) $('win').hidden = false;
        return;
      }
      draw({ id, body, target:board.point(target), t, exit });
      animation = requestAnimationFrame(tick);
    }
    tick(begin);
  }

  function update(message) {
    $('moves').textContent = game.moves;
    $('home').textContent = game.snakes.filter(body => !body.length).length + ' / ' + game.snakes.length;
    $('undo').disabled = game.won || !game.history.length;
    $('hint').disabled = game.won;
    $('status').textContent = message;
  }

  function endDrag() {
    if (!drag) return;
    if (canvas.hasPointerCapture(drag.id)) canvas.releasePointerCapture(drag.id);
    drag = null;
  }

  function start(i) {
    endDrag();
    index = i;
    game = new SnakePaths.Game(snakeLevels[i]);
    board = new SnakeBoard.Board(canvas, game.level);
    started = tip = drag = null;
    active = -1;
    $('win').hidden = true;
    $('level').textContent = 'Level ' + (index + 1) + ' / ' + snakeLevels.length;
    $('name').textContent = game.level.name;
    progress();
    update('Zieh die Schlangen am Kopf zum passenden Loch.');
    redraw();
  }

  function finish() {
    const time = Math.max(1, Math.round(performance.now() - started));
    best[index] = Math.min(best[index] || Infinity, game.moves);
    try { localStorage.setItem(storage, JSON.stringify(best)); } catch {}
    progress();
    const complete = Object.keys(best).length === snakeLevels.length;
    $('success').textContent = complete ? 'Alle 25 gelöst!' : 'Alle im Ziel!';
    $('result').textContent = game.moves + ' Züge · ' + (time / 1000).toFixed(1).replace('.', ',') + ' s';
    $('next').textContent = index < snakeLevels.length - 1 ? 'Nächstes Level →' :
      complete ? 'Zurück zu Level 1' : 'Zum ersten offenen Level →';
    update('Level ' + (index + 1) + ' geschafft! Bestwert ' + best[index] + ' Züge.');
    window.Highscore?.submit({ game:'schlangenpfade', level:index+1, moves:game.moves, time });
  }

  function select(id) {
    if (tip?.id !== id) tip = null;
    active = id;
    update(SnakeBoard.names[id] + ' ausgewählt');
    redraw();
  }

  function step(target) {
    const id = active;
    const body = game.snakes[id];
    if (!game.step(id, target)) return false;
    started ??= performance.now();
    tip = null;
    if (!game.snakes[id].length) {
      endDrag();
      active = game.snakes.findIndex(body => body.length > 0);
      update(SnakeBoard.names[id] + ' ist im Ziel!');
    } else {
      update('Zieh weiter oder wähle einen anderen Kopf.');
    }
    animate(id, body, target);
    if (game.won) finish();
    return true;
  }

  const width = () => game.level.map[0].length;
  function cell([x,y]) {
    if (x < 0 || x >= width() || y < 0 || y >= game.level.map.length) return -1;
    return Math.floor(y) * width() + Math.floor(x);
  }

  canvas.addEventListener('pointerdown', e => {
    if (drag || game.won || e.button !== 0 || !e.isPrimary) return;
    const pos = board.position(e);
    const p = cell(pos);
    const id = game.snakes.findIndex(body => body[0] === p);
    if (id < 0) {
      if (active < 0 || !step(p)) update('Starte am Kopf und folge den freien Feldern.');
      return;
    }
    select(id);
    canvas.focus({preventScroll:true});
    canvas.setPointerCapture(e.pointerId);
    drag = { id:e.pointerId, pos };
  });

  // Sample the pointer segment so a fast swipe cannot skip tiles or cross walls.
  function follow(e) {
    if (drag?.id !== e.pointerId) return;
    const [x,y] = drag.pos;
    const pos = board.position(e);
    const dx = pos[0] - x, dy = pos[1] - y;
    const count = Math.ceil(Math.hypot(dx,dy) * 5);
    for (let i=1; i<=count && drag; i++) {
      const p = cell([x+dx*i/count, y+dy*i/count]);
      if (SnakePaths.adjacent(game.level, game.snakes[active][0], p)) step(p);
    }
    if (drag) drag.pos = pos;
  }
  canvas.addEventListener('pointermove', e => {
    if (!drag) return;
    for (const sample of e.getCoalescedEvents?.() || []) follow(sample);
    follow(e);
  });
  canvas.addEventListener('pointerup', e => {
    if (e.pointerId === drag?.id) { follow(e); endDrag(); }
  });
  for (const type of ['pointercancel','lostpointercapture']) {
    canvas.addEventListener(type, e => { if (drag?.id === e.pointerId) endDrag(); });
  }
  window.addEventListener('blur', endDrag);

  function undo() {
    endDrag();
    const id = game.undo();
    tip = null;
    if (id !== null) select(id);
  }

  $('hint').addEventListener('click', () => {
    endDrag();
    tip = SnakePaths.hint(game.level, game.snakes);
    if (tip) {
      active = tip.id;
      const delta = tip.target - game.snakes[active][0];
      const dir = delta === 1 ? 'rechts' : delta === -1 ? 'links' : delta > 0 ? 'unten' : 'oben';
      update('Zieh ' + SnakeBoard.names[active] + ' ein Feld nach ' + dir + '.');
    } else {
      const previous = game.history.findLastIndex(entry => SnakePaths.hint(game.level, entry.snakes));
      const steps = game.history.length - previous;
      update('Für den nächsten Tipp ' + steps + (steps === 1 ? ' Schritt' : ' Schritte') + ' zurückgehen.');
    }
    redraw();
  });
  $('undo').addEventListener('click', undo);
  $('reset').addEventListener('click', () => start(index));
  $('next').addEventListener('click', () => {
    const first = snakeLevels.findIndex((_, i) => !best[i]);
    start(index + 1 < snakeLevels.length ? index + 1 : Math.max(0, first));
    canvas.focus({preventScroll:true});
  });
  window.addEventListener('keydown', e => {
    if (game.won || drag || e.ctrlKey || e.metaKey || e.altKey ||
        e.target.closest('input,textarea,select,[contenteditable]')) return;
    if (e.key === ' ' && !e.target.closest('button,a')) {
      e.preventDefault();
      do { active = (active + 1) % game.snakes.length; } while (!game.snakes[active].length);
      select(active);
    } else if (e.key.toLowerCase() === 'z') {
      undo();
    } else if (['ArrowLeft','ArrowUp','ArrowDown','ArrowRight'].includes(e.key)) {
      e.preventDefault();
      canvas.focus({preventScroll:true});
      if (active < 0) select(0);
      const delta = {ArrowLeft:-1, ArrowUp:-width(), ArrowDown:width(), ArrowRight:1};
      if (!step(game.snakes[active][0] + delta[e.key])) update('Dieser Weg ist blockiert.');
    }
  });
  const first = snakeLevels.findIndex((_, i) => !best[i]);
  start(Math.max(0, first));
})();
