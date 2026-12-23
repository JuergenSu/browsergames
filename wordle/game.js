(() => {
  'use strict';
  const W=window.Wordle,words=window.WordleWords,$=id=>document.getElementById(id);
  const statsKey='spielewelt-wordle-stats-v1',lastKey='spielewelt-wordle-last-v1';
  let stats=W.emptyStats(),previous='',round=null,draft='',started=0;
  try{stats=W.readStats(localStorage.getItem(statsKey));previous=W.normalize(localStorage.getItem(lastKey))||'';}catch{}
  const allowed=new Set(words.allowed),tiles=[],rows=[],keys=new Map();
  const meanings={correct:'richtige Stelle',present:'andere Stelle',absent:'nicht enthalten oder zu oft geraten'};
  const defaultMessage='Tippe fünf Buchstaben und bestätige mit Enter.';
  function message(text,kind=''){$('status').textContent=text;$('status').className='status '+kind;}
  for(let r=0;r<W.ATTEMPTS;r++){
    const row=document.createElement('div');row.className='guess-row';row.setAttribute('role','group');rows.push(row);
    for(let c=0;c<W.LENGTH;c++){const tile=document.createElement('span');tile.className='tile';tile.setAttribute('aria-hidden','true');tiles.push(tile);row.append(tile);}
    $('board').append(row);
  }
  for(const letters of ['QWERTZUIOP','ASDFGHJKL',['ENTER',...'YXCVBNM','BACKSPACE']]){
    const row=document.createElement('div');row.className='keyboard-row';
    for(const key of letters){
      const button=document.createElement('button');button.type='button';button.className='key'+(key.length>1?' wide':'');button.dataset.wordleKey=key;
      button.textContent=key==='ENTER'?'Enter':key==='BACKSPACE'?'⌫':key;button.setAttribute('aria-label',key==='ENTER'?'Wort prüfen':key==='BACKSPACE'?'Letzten Buchstaben löschen':key);
      button.addEventListener('click',()=>input(key));keys.set(key,button);row.append(button);
    }
    $('keyboard').append(row);
  }
  function render(){
    for(let r=0;r<W.ATTEMPTS;r++){
      const guess=round.guesses[r],text=guess?.word||(r===round.guesses.length&&!round.over?draft:'');
      rows[r].setAttribute('aria-label','Versuch '+(r+1)+': '+(guess?guess.word+', '+guess.marks.map((mark,c)=>guess.word[c]+': '+meanings[mark]).join(', '):text||'leer'));
      for(let c=0;c<W.LENGTH;c++){
        const tile=tiles[r*W.LENGTH+c];tile.textContent=text[c]||'';tile.className='tile'+(guess?' '+guess.marks[c]:text[c]?' typed':'');
      }
    }
    const states=W.keyStates(round.guesses);
    for(const [key,button] of keys){
      button.className='key'+(key.length>1?' wide':'')+(states[key]?' '+states[key]:'');button.disabled=round.over;
      if(key.length===1)button.setAttribute('aria-label',key+(states[key]?', '+meanings[states[key]]:''));
    }
    $('attempt').textContent=Math.min(W.ATTEMPTS,round.guesses.length+(round.over?0:1))+' / '+W.ATTEMPTS;
  }
  function renderStats(){
    $('played').textContent=stats.played;$('win-rate').textContent=(stats.played?Math.round(stats.won/stats.played*100):0)+' %';$('streak').textContent=stats.streak;$('best-streak').textContent=stats.bestStreak;
    const max=Math.max(1,...stats.distribution),frag=document.createDocumentFragment();
    stats.distribution.forEach((count,i)=>{
      const row=document.createElement('div');row.className='distribution-row';row.setAttribute('aria-label','Versuch '+(i+1)+': '+count+' Siege');
      const label=document.createElement('span');label.textContent=i+1;const bar=document.createElement('b');bar.className='distribution-bar'+(count?' has-wins':'');bar.style.width=Math.max(9,count/max*87)+'%';bar.textContent=count;row.append(label,bar);frag.append(row);
    });$('distribution').replaceChildren(frag);
  }
  function finish(){
    stats=W.record(stats,round.won,round.guesses.length);try{localStorage.setItem(statsKey,JSON.stringify(stats));}catch{}
    renderStats();$('result').hidden=false;
    $('result-title').textContent=round.won?'Wort gefunden!':'Das nächste Wort wartet schon.';
    $('result-text').textContent=round.won?'„'+round.answer+'“ in '+round.guesses.length+' von sechs Versuchen.':'Gesucht war „'+round.answer+'“. Versuch es mit einem neuen Wort!';
    message(round.won?'Geschafft! Das Wort ist '+round.answer+'.':'Runde beendet. Das Wort war '+round.answer+'.',round.won?'good':'');
    if(round.won)window.Highscore?.submit({game:'wordle',level:'random',moves:round.guesses.length,time:Math.max(0,Math.round(performance.now()-started))});
    $('next').focus({preventScroll:true});
  }
  function input(key){
    if(round.over)return;
    if(key==='BACKSPACE'){draft=draft.slice(0,-1);message(defaultMessage);render();return;}
    if(key==='ENTER'){
      const result=round.submit(draft);
      if(result.error){message(result.error==='unknown'?'Dieses Wort steht nicht in der Wortliste. Dein Versuch bleibt frei.':'Bitte gib genau fünf Buchstaben ein.','error');return;}
      draft='';render();
      if(round.over)finish();else message(result.word+': '+result.marks.map((mark,i)=>result.word[i]+' '+meanings[mark]).join(' · '));
      return;
    }
    if(/^[A-Z]$/.test(key)&&draft.length<W.LENGTH){draft+=key;message(defaultMessage);render();}
  }
  function newRound(){
    const answer=W.chooseWord(words.answers,round?.answer||previous);round=new W.Round(answer,allowed);previous=answer;
    try{localStorage.setItem(lastKey,answer);}catch{}
    draft='';started=performance.now();$('result').hidden=true;message(defaultMessage);render();
  }
  for(const id of ['new-round','next'])$(id).addEventListener('click',()=>{newRound();$('board').focus({preventScroll:true});});
  document.addEventListener('keydown',event=>{
    if(event.ctrlKey||event.metaKey||event.altKey||event.target.closest('input,textarea,select,a,[contenteditable]')||event.target.closest('button:not([data-wordle-key])'))return;
    if(event.key==='Enter'||event.key==='Backspace'){event.preventDefault();input(event.key==='Enter'?'ENTER':'BACKSPACE');}
    else if(/^[A-Za-z]$/.test(event.key)){event.preventDefault();input(event.key.toUpperCase());}
    else if(/[äöüßÄÖÜẞ]/.test(event.key)){event.preventDefault();if(!round.over)message('Nur A–Z: Umlaute und ß sind nicht erlaubt.','error');}
  });
  $('word-count').textContent=words.allowed.length.toLocaleString('de-DE')+' erlaubte Eingaben · '+words.answers.length.toLocaleString('de-DE')+' ausgewählte Lösungswörter. Keine Wortliste kann alle deutschen Wörter und Formen abdecken.';
  $('board').tabIndex=0;renderStats();newRound();
})();
