// Short PHP requests are serialized so a delayed poll cannot overwrite a newer turn.
function onlineLobby(show) {
  'use strict';
  const $=id=>document.getElementById(id);
  const key='schiffe-session:'+location.pathname.replace(/index\.html$/,'');
  let token='', state=null, timer, pending=false, generation=0, queue=Promise.resolve();
  function save(value){
    token=value;
    try {
      if(value) sessionStorage.setItem(key,value);
      else sessionStorage.removeItem(key);
    } catch { /* Continue without reload support. */ }
  }
  function message(text='',lost=false){
    $('connection').hidden=!text;
    $('connection').querySelector('span').textContent=text;
    $('disconnect').hidden=!lost;
  }
  function draw(view){
    const phase=view?.phase;
    const previous=state;
    state=view;
    $('network').hidden=phase==='solo';
    $('modes').hidden=!['solo','login','lobby'].includes(phase);
    $('solo').setAttribute('aria-pressed',String(phase==='solo'));
    $('online').setAttribute('aria-pressed',String(phase!=='solo'));
    $('login').hidden=phase!=='login';
    $('waiting').hidden=!['lobby','invite'].includes(phase);
    $('duel').hidden=phase!=='setup';
    document.querySelector('[data-player-profile]').hidden=phase!=='solo';
    if(phase==='lobby'||phase==='invite'){
      $('identity').textContent='Angemeldet als '+view.name;
      $('invitation').hidden=phase!=='invite';
      $('roster').hidden=phase!=='lobby';
      $('leave').hidden=phase==='invite';
      if(phase==='invite'){
        $('inviter').textContent=view.incoming ? view.opponent+' lädt dich ein.' : 'Einladung an '+view.opponent;
        $('countdown').textContent='Noch '+view.seconds+' Sekunden';
        $('accept').hidden=!view.incoming;
        $('decline').textContent=view.incoming?'Ablehnen':'Einladung zurückziehen';
      }else{
        $('notice').textContent=view.notice;
        const free=view.players.filter(p=>!p.busy).length;
        $('available').textContent=free+' frei';
        if(JSON.stringify(previous?.players)!==JSON.stringify(view.players)){
          $('players').replaceChildren(...view.players.map(user=>{
            const row=document.createElement('li'), name=document.createElement('span');
            name.textContent=user.name;
            const action=document.createElement(user.busy?'small':'button');
            if(user.busy){
              row.className='busy';
              action.textContent='Beschäftigt';
            }else{
              action.textContent='Einladen';
              action.className='primary';
              action.setAttribute('aria-label',user.name+' einladen');
              action.onclick=()=>send('invite',{to:user.id});
            }
            row.append(name,action);
            return row;
          }));
          if(!view.players.length){
            const hint=document.createElement('li');
            hint.textContent='Du bist zuerst hier. Sobald jemand beitritt, erscheint der Name automatisch.';
            $('players').append(hint);
          }
        }
      }
    }
    if(phase==='setup'){
      $('duel-title').textContent='Gegen '+view.opponent;
      $('ready-info').textContent=view.fleet?'Du bist bereit. Warte auf die andere Flotte …':
        view.otherReady?'Die andere Flotte ist bereit.':'Bestätige deine Aufstellung mit „Bereit“.';
    }
    if(JSON.stringify(previous)!==JSON.stringify(view))show(view,previous);
  }
  function reset(phase){
    clearTimeout(timer);
    generation++;
    pending=false;
    save('');
    message();
    draw({phase});
  }
  function send(action,extra={}){
    if(pending && action!=='poll')return;
    if(action!=='poll')pending=true;
    clearTimeout(timer);
    const epoch=generation;
    const data={action,token,room:state?.room,...extra};
    queue=queue.then(async()=>{
      if(epoch!==generation)return;
      const controller=new AbortController();
      const timeout=setTimeout(()=>controller.abort(),7000);
      let delay=1500;
      try{
        const res=await fetch('api.php',{method:'POST',headers:{'Content-Type':'application/json'},
          cache:'no-store',body:JSON.stringify(data),signal:controller.signal});
        const view=await res.json();
        if(epoch!==generation)return;
        if(!res.ok){
          if(res.status===410)reset('login');
          message(view.error||'Verbindung fehlgeschlagen.',res.status>=500 && !!token);
          if(res.status===409)delay=2400;
          return;
        }
        if(!view.phase)throw Error('Missing lobby');
        message();
        if(view.token){save(view.token);delete view.token;}
        if(view.phase==='left')reset('login');
        else draw(view);
      }catch{
        if(epoch!==generation)return;
        delay=3200;
        message(token?'Verbindung unterbrochen. Versuche erneut zu verbinden …':
          'Multiplayer benötigt einen erreichbaren PHP-Webspace. Gegen die KI kannst du weiter spielen.',!!token);
      }finally{
        clearTimeout(timeout);
        if(epoch===generation){
          if(action!=='poll')pending=false;
          if(token&&!pending)timer=setTimeout(()=>send('poll'),delay);
        }
      }
    });
  }
  function solo(){
    if(!state || state.phase==='solo')return;
    if(token)fetch('api.php',{method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify({action:'leave',token}),keepalive:true}).catch(()=>{});
    reset('solo');
  }
  function start(){
    if(location.hostname.endsWith('.github.io')||!/^https?:$/.test(location.protocol))return;
    $('modes').hidden=$('online-rules').hidden=false;
    $('online').onclick=()=>{
      if(token||pending)return;
      try{
        $('nickname').value=decodeURIComponent(document.cookie.split('; ').find(v=>v.startsWith('spielewelt_name='))?.split('=')[1]||'');
      }catch{}
      draw({phase:'login'});
      $('nickname').focus();
    };
    $('solo').onclick=$('disconnect').onclick=solo;
    $('join').onsubmit=e=>{e.preventDefault();send('join',{name:$('nickname').value.trim()});};
    $('leave').onclick=()=>send('leave');
    $('accept').onclick=()=>send('accept');
    $('decline').onclick=()=>send('cancel');
    $('quit').onclick=()=>send('quit');
    try{token=sessionStorage.getItem(key)||'';}catch{}
    if(token){
      draw({phase:'connecting'});
      message('Verbindung wird wiederhergestellt …');
      send('poll');
    }
  }
  return {start,send};
}
