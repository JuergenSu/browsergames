(() => {
  'use strict';
  const $ = selector => document.querySelector(selector);
  const game = $('#game'), level = $('#level'), message = $('#message');
  const metrics = { time:'Zeit', moves:'Züge', points:'Punkte' };
  const labels = { easy:'Leicht', medium:'Mittel', hard:'Schwer', expert:'Experte', random:'Zufallsrätsel' };
  const endless = ['tetris-puzzle','tetris-multiplayer','wordle'];
  const date = new Intl.DateTimeFormat('de-DE', {dateStyle:'short',timeStyle:'short'});
  let generation = 0;
  let catalog = [];

  function duration(ms) {
    const seconds = Math.floor(ms / 1000);
    const pad = n => String(n).padStart(2,'0');
    return pad(Math.floor(seconds / 60)) + ':' + pad(seconds % 60) + '.' + String(ms % 1000).padStart(3,'0');
  }

  function result(id, metric, value) {
    if (metric === 'time') return duration(value);
    const unit = id === 'schiffe-versenken' ? (value === 1 ? 'Schuss' : 'Schüsse') :
      metric === 'points' ? (value === 1 ? 'Punkt' : 'Punkte') : (value === 1 ? 'Zug' : 'Züge');
    return value.toLocaleString('de-DE') + ' ' + unit;
  }

  function label(id, value) {
    if (endless.includes(id)) return 'Endlosmodus';
    return labels[value] || 'Level ' + value;
  }

  function levelsFor(id, recorded) {
    if (endless.includes(id)) return ['random'];
    if (['patches','queens','schiffe-versenken','zip'].includes(id)) {
      return [...new Set(['easy','medium','hard',...recorded])];
    }
    const count = { hitori:124, schlangenpfade:75 }[id] || 24;
    const values = Array.from({length:count}, (_,i) => String(i+1));
    if (id !== 'schlangenpfade') values.push('random');
    return [...new Set([...values, ...recorded])];
  }

  function detailUrl(id, value) {
    const query = new URLSearchParams({game:id});
    if (value) query.set('level', value);
    return 'highscores.html?' + query;
  }

  function card({id,name,metric,cover,latest}) {
    const link = $('#card').content.firstElementChild.cloneNode(true);
    link.href = detailUrl(id, latest?.level);
    const image = link.querySelector('img');
    image.addEventListener('error', () => { image.hidden = true; });
    image.src = cover || 'icons/icon.svg';
    link.querySelector('h2').textContent = name;
    if (latest) {
      link.querySelector('.player').textContent = latest.name;
      link.querySelector('strong').textContent = result(id,metric,latest.score);
      link.querySelector('.meta span').textContent = label(id, latest.level);
      const when = link.querySelector('time');
      when.dateTime = latest.createdAt;
      when.textContent = date.format(new Date(latest.createdAt));
    } else {
      link.querySelector('.result').textContent = 'Noch kein Ergebnis';
      link.querySelector('.meta').remove();
    }
    return link;
  }

  async function request(params) {
    const response = await fetch('highscore/api.php?' + new URLSearchParams(params), {cache:'no-store'});
    if (!response.ok) throw new Error('HTTP ' + response.status);
    return response.json();
  }

  function showGallery() {
    $('#gallery').replaceChildren(...catalog.map(card));
    $('#gallery').hidden = false;
    message.textContent = catalog.length ? '' : 'Noch keine Spiele verfügbar.';
  }

  function renderTable(data) {
    const {metric,order,entries} = data;
    const title = data.game === 'schiffe-versenken' ? 'Schüsse' : metrics[metric];
    $('#metric').textContent = title + (order === 'desc' ? ' ↓ mehr ist besser' : ' ↑ weniger ist besser');
    const rows = entries.map((entry,i) => {
      const row = document.createElement('tr');
      const score = metric === 'time' ? duration(entry.time) :
        result(data.game,metric,entry[metric]) + ' · ' + duration(entry.time);
      const fields = [i+1,entry.name,score,date.format(new Date(entry.createdAt))];
      for (const value of fields) {
        const cell = document.createElement('td');
        cell.textContent = value;
        row.append(cell);
      }
      return row;
    });
    $('#scores').replaceChildren(...rows);
    $('#detail').hidden = !rows.length;
    message.textContent = rows.length ? 'Top ' + rows.length + ' · ' + label(game.value,level.value) :
      'Hier gibt es noch keine Ergebnisse. Spiele die erste Runde!';
  }

  async function showDetail(selected, requested, token) {
    const {id,name,latest} = selected;
    const value = requested || latest?.level || levelsFor(id,[])[0];
    $('#back').href = 'highscores.html';
    $('#back').textContent = '← Alle Highscores';
    $('#play').href = encodeURIComponent(id) + '/index.html';
    $('#play').hidden = false;
    $('h1').textContent = name;
    document.title = name + ' · Highscores';
    $('#intro').textContent = latest ?
      'Letzter Eintrag · ' + latest.name + ' · ' + result(id,selected.metric,latest.score) + ' · ' +
        label(id,latest.level) + ' · ' + date.format(new Date(latest.createdAt)) : 'Noch kein Ergebnis';
    game.value = id;
    $('.filters').hidden = false;
    history.replaceState(null,'',detailUrl(id,value));
    level.disabled = true;
    level.replaceChildren(new Option(label(id,value),value));
    const data = await request({action:'scores',game:id,level:value});
    if (token !== generation) return;
    const values = levelsFor(id,data.levels);
    level.replaceChildren(...values.map(v => new Option(label(id,v),v)));
    level.disabled = false;
    if (!values.includes(value)) return load(id,values[0]);
    level.value = value;
    renderTable(data);
  }

  async function load(id, value, refresh = false) {
    const token = ++generation;
    message.textContent = 'Highscores werden geladen …';
    $('#detail').hidden = true;
    try {
      if (refresh || !catalog.length) {
        const data = await request({action:'overview'});
        if (token !== generation) return;
        catalog = data;
        const sorted = [...catalog].sort((a,b) => a.name.localeCompare(b.name,'de'));
        game.replaceChildren(...sorted.map(g => new Option(g.name,g.id)));
      }
      const selected = catalog.find(g => g.id === id);
      if (selected) {
        await showDetail(selected,value,token);
      } else {
        showGallery();
      }
    } catch {
      if (token === generation) message.textContent = 'Highscores sind gerade nicht erreichbar. Bitte erneut aktualisieren.';
    }
  }

  game.addEventListener('change', () => load(game.value));
  level.addEventListener('change', () => load(game.value,level.value));
  function refresh() {
    const query = new URLSearchParams(location.search);
    load(query.get('game'),query.get('level'),true);
  }
  $('#refresh').addEventListener('click', refresh);
  refresh();
})();
