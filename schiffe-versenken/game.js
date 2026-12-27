(() => {
  'use strict';
  const {lengths,cells,coordinate,line,randomFleet,relocate,Match}=SeaBattle;
  const $=id=>document.getElementById(id);
  const names={5:'Träger',4:'Kreuzer',3:'Fregatte',2:'Schnellboot'};
  const ai={
    easy:['Leicht','Die KI wählt zufällige freie Felder.'],
    medium:['Mittel','Nach einem Treffer prüft die KI die Nachbarfelder.'],
    hard:['Schwer','Die KI berechnet, wo die übrigen Schiffe Platz haben.']
  };
  const labels={miss:'Wasser',hit:'Treffer',sunk:'Versenkt',clear:'Sicheres Wasser'};
  let fleet=randomFleet(), selected=-1, vertical=false, drag=null, history=[];
  let match=null, timer=null, started=0, last={};
  let online=null;
  const lobby=onlineLobby(showOnline);
  const difficulty=()=>document.querySelector('[name=ai]:checked').value;
  const say=(text,error=false)=>{
    $('guidance').textContent=text;
    $('guidance').classList.toggle('error',error);
  };

  // A single hull spans the entire ship, with individual marks drawn above it.
  function vessel(n,down=false,sunk=false) {
    const w=40*n;
    const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
    svg.setAttribute('class','ship');
    svg.setAttribute('viewBox',down?'0 0 40 '+w:'0 0 '+w+' 40');
    svg.setAttribute('aria-hidden','true');
    const hull=sunk?'#ab422c':'#2f6179',edge=sunk?'#782618':'#14374d';
    const deck=sunk?'#c96644':'#8cb9c7';
    const shape='M5 8 Q5 5 10 5 H'+(w-27)+' Q'+(w-15)+' 5 '+(w-3)+' 20 Q'+(w-15)+' 35 '+(w-27)+' 35 H10 Q5 35 5 32Z';
    const parts=Array.from({length:n},(_,i)=>{
      const x=20+i*40;
      if(n===5) return '<path d="M'+(x-10)+' 21h20m-10-8v14" stroke="#fdf2d2" stroke-width="2.5"/>';
      if(i===Math.floor((n-1)/2)) return '<rect x="'+(x-11)+'" y="10" width="23" height="20" rx="4" fill="'+edge+'"/><rect x="'+(x-7)+'" y="13" width="14" height="14" rx="3" fill="#f3f5e9"/><rect x="'+(x-5)+'" y="16" width="10" height="3" fill="'+edge+'"/>';
      return '<circle cx="'+x+'" cy="20" r="7" fill="'+edge+'"/><path d="M'+x+' 20h10" stroke="#f1f3e7" stroke-width="3" stroke-linecap="round"/>';
    }).join('');
    svg.innerHTML='<g transform="'+(down?'translate(40 0) rotate(90)':'')+'">'+
      '<path d="'+shape+'" fill="'+hull+'" stroke="'+edge+'" stroke-width="2.5"/>'+
      '<path d="M10 10H'+(w-25)+'L'+(w-10)+' 20  '+(w-25)+' 30H10Z" fill="'+deck+'"/>'+
      (sunk?'':parts)+'</g>';
    return svg;
  }

  function drawShip(board,ship,sunk=false,chosen=false) {
    const down=ship[1]-ship[0]===10, p=ship[0];
    const svg=vessel(ship.length,down,sunk);
    Object.assign(svg.style,{
      left:(p%10)*10+'%', top:Math.floor(p/10)*10+'%',
      width:(down?1:ship.length)*10+'%', height:(down?ship.length:1)*10+'%'
    });
    if(chosen)svg.classList.add('selected');
    board.append(svg);
  }

  function makeGrid(id) {
    const board=$(id);
    for(let i=0;i<10;i++) {
      for(const col of [true,false]){
        const label=document.createElement('span');
        label.className=col?'axis col':'axis row';
        label.setAttribute('aria-hidden','true');
        label.textContent=col?'ABCDEFGHIJ'[i]:i+1;
        label.style[col?'left':'top']=(i*10+(col?0:5))+'%';
        board.append(label);
      }
    }
    const grid=cells.map(p=>{
      const cell=document.createElement(id==='own'?'div':'button');
      cell.className='cell';
      cell.dataset.p=p;
      cell.tabIndex=id!=='own'&&p===0?0:-1;
      board.append(cell);
      return cell;
    });
    if(id!=='own'){
      board.addEventListener('focusin',e=>{
        if(e.target.classList.contains('cell'))grid.forEach(c=>c.tabIndex=c===e.target?0:-1);
      });
      board.addEventListener('keydown',e=>{
        const p=Number(e.target.dataset.p);
        const delta={ArrowLeft:-1,ArrowRight:1,ArrowUp:-10,ArrowDown:10}[e.key];
        if(!delta)return;
        e.preventDefault();
        const q=p+delta;
        if(grid[q]&&Math.abs(q%10-p%10)<=1)grid[q].focus();
      });
    }
    return grid;
  }
  const dock=makeGrid('dock'), enemy=makeGrid('enemy'), own=makeGrid('own');
  const buttons=[];
  for(const n of [5,4,3,2]){
    const row=document.createElement('div'), label=document.createElement('span');
    row.className='fleet-row'; label.textContent=names[n]; row.append(label);
    lengths.forEach((size,i)=>{
      if(n!==size)return;
      const button=document.createElement('button');
      button.append(vessel(n));
      button.style.width=(n*31)+'px';
      button.addEventListener('click',()=>select(i));
      buttons.push(button); row.append(button);
    });
    $('fleet').append(row);
  }

  function renderDock() {
    $('dock').querySelectorAll('svg').forEach(svg=>svg.remove());
    const count=fleet.filter(s=>s.length).length;
    $('setup').querySelector('.tag').textContent=count+' / 10 Schiffe';
    $('start').disabled=count!==10;
    $('rotate').disabled=selected===-1;
    $('undo').disabled=!history.length;
    $('empty').disabled=!count;
    dock.forEach((cell,p)=>{
      const id=fleet.findIndex(s=>s.includes(p));
      cell.className='cell'+(id<0?'':' occupied'+(id===selected?' selected':''));
      cell.setAttribute('aria-label',coordinate(p)+(id<0?' frei':' '+names[lengths[id]]));
    });
    fleet.forEach((ship,i)=>{
      const button=buttons[i];
      if(ship.length) drawShip($('dock'),ship,false,i===selected);
      button.setAttribute('aria-pressed',String(i===selected));
      button.classList.toggle('unplaced',!ship.length);
      const text=names[lengths[i]]+' '+(i-lengths.indexOf(lengths[i])+1)+' · '+lengths[i]+' Felder · '+
        (ship.length?coordinate(ship[0])+' bis '+coordinate(ship.at(-1)):'nicht platziert');
      button.title=text;button.setAttribute('aria-label',text);
    });
    if(selected>=0) say(names[lengths[selected]]+' · '+lengths[selected]+' Felder · '+(vertical?'senkrecht':'waagerecht')+'. Wähle das Startfeld.');
    else say(count===10?'Die Flotte ist bereit. Zum Verschieben ein Schiff antippen oder ziehen.':'Wähle ein Schiff und dann sein Startfeld.');
  }

  function select(id) {
    selected=id;
    vertical=id>=0 && fleet[id][1]-fleet[id][0]===10;
    renderDock();
  }
  function change(next,id) {
    history.push(fleet);
    fleet=next;
    select(id);
  }
  function place(p) {
    const next=relocate(fleet,selected,p,vertical);
    if(!next){say('Kein Platz. Halte auch diagonal ein Feld Abstand.',true);return;}
    change(next,next.findIndex(s=>!s.length));
  }
  $('dock').addEventListener('click',e=>{
    if(!e.target.matches('.cell'))return;
    const p=Number(e.target.dataset.p), id=fleet.findIndex(s=>s.includes(p));
    if(id>=0 && id!==selected)select(id);
    else if(selected>=0)place(p);
    else say('Wähle zuerst ein Schiff.');
  });
  $('rotate').addEventListener('click',()=>{
    vertical=!vertical;
    const ship=fleet[selected];
    const next=ship.length && relocate(fleet,selected,ship[0],vertical);
    if(next)change(next,selected);
    else {renderDock();if(ship.length)say('Hier ist es zu eng. Wähle ein neues Startfeld für die '+(vertical?'senkrechte':'waagerechte')+' Lage.');}
  });
  $('shuffle').addEventListener('click',()=>change(randomFleet(),-1));
  $('empty').addEventListener('click',()=>change(lengths.map(()=>[]),0));
  $('undo').addEventListener('click',()=>{
    if(history.length){fleet=history.pop();select(fleet.findIndex(s=>!s.length));}
  });

  // Preserve the grabbed segment, including when dragging from the middle.
  function pointerCell(e) {
    const box=$('dock').getBoundingClientRect();
    const x=Math.floor((e.clientX-box.left)*10/box.width);
    const y=Math.floor((e.clientY-box.top)*10/box.height);
    return x>=0&&x<10&&y>=0&&y<10?y*10+x:-1;
  }
  $('dock').addEventListener('pointerdown',e=>{
    suppressClick=false;
    if(drag||!e.isPrimary||e.button!==0)return;
    const p=pointerCell(e), id=fleet.findIndex(s=>s.includes(p));
    if(id<0)return;
    drag={id,p,pointer:e.pointerId,offset:fleet[id].indexOf(p),moving:false};
    e.target.setPointerCapture(e.pointerId);
  });
  function dragTarget(p) {
    if(p<0||(!vertical && p%10<drag.offset))return -1;
    return p-drag.offset*(vertical?10:1);
  }
  $('dock').addEventListener('pointermove',e=>{
    if(drag?.pointer!==e.pointerId)return;
    const p=pointerCell(e);
    if(!drag.moving && p===drag.p)return;
    if(!drag.moving){
      if(selected!==drag.id)select(drag.id);
      drag.moving=true;
    }
    dock.forEach(c=>c.classList.remove('valid','invalid'));
    const start=dragTarget(p);
    const path=line(start,lengths[selected],vertical);
    if(path){
      const valid=relocate(fleet,selected,start,vertical);
      for(const q of path)dock[q].classList.add(valid?'valid':'invalid');
    }
  });
  let suppressClick=false;
  $('dock').addEventListener('click',e=>{
    if(suppressClick && e.detail){e.stopImmediatePropagation();suppressClick=false;}
  },true);
  $('dock').addEventListener('pointerup',e=>{
    if(drag?.pointer!==e.pointerId)return;
    if(drag.moving){
      const p=dragTarget(pointerCell(e));
      renderDock();
      if(p>=0)place(p);
      suppressClick=true;
    }
    drag=null;
  });
  function cancelDrag(){if(drag){drag=null;renderDock();}}
  $('dock').addEventListener('pointercancel',cancelDrag);
  $('dock').addEventListener('lostpointercapture',cancelDrag);
  window.addEventListener('blur',cancelDrag);
  function info(){$('ai-info').textContent=ai[difficulty()][1];}
  document.querySelectorAll('[name=ai]').forEach(input=>input.addEventListener('change',info));

  function renderOcean(id,grid,target,reveal) {
    $(id).querySelectorAll('svg').forEach(svg=>svg.remove());
    const lost=[];
    for (const ship of target.fleet){
      const sunk=target.marks[ship[0]]==='sunk';
      if(sunk)lost.push(ship.length);
      if(sunk||reveal)drawShip($(id),ship,sunk);
    }
    grid.forEach((cell,p)=>{
      const mark=target.marks[p];
      const occupied=reveal && target.fleet.some(s=>s.includes(p));
      cell.className='cell '+mark+(last[id]===p?' last':'');
      cell.setAttribute('aria-label',coordinate(p)+' · '+(labels[mark]||(occupied?'Schiff':id==='enemy'?'Unbekannt':'Wasser')));
      if(id==='enemy')cell.setAttribute('aria-disabled',String(Boolean(mark||match.winner||match.turn!=='player')));
    });
    $(id+'-count').textContent=target.remaining.length+' / 10 Schiffe';
    $(id+'-fleet').replaceChildren(...lengths.map(n=>{
      const bar=document.createElement('i');
      bar.style.flex=n;
      const i=lost.indexOf(n);
      if(i>=0){bar.className='lost';lost.splice(i,1);}
      return bar;
    }));
    $(id+'-fleet').setAttribute('aria-label','Verbleibende Schiffslängen '+target.remaining.join(', '));
  }

  function renderBattle() {
    renderOcean('enemy',enemy,match.computer,Boolean(match.winner));
    renderOcean('own',own,match.player,true);
    $('shots').textContent=match.computer.shots;
    $('unit').textContent=match.computer.shots===1?'Schuss':'Schüsse';
    $('again').hidden=!match.winner;
    $('new').hidden=Boolean(match.winner);
    $('battle').dataset.state=match.winner?'finished':match.turn;
    if(online){
      $('turn').textContent=match.winner?(match.winner==='player'?'Gewonnen!':'Verloren') :
        match.turn==='player'?'Du bist dran':online.opponent+' ist dran';
      return;
    }
    $('turn').textContent=(match.winner ? (match.winner==='player'?'Gewonnen!':'Die KI gewinnt') :
      (match.turn==='player'?'Du bist dran':'KI am Zug'))+' · '+ai[match.difficulty][0];
  }

  function showOnline(view,previous) {
    const {phase}=view;
    const battle=phase==='battle'||phase==='finished';
    online=phase==='solo'?null:view;
    if($('restart').open && phase!=='battle')$('restart').close('cancel');
    $('setup').hidden=!!online && phase!=='setup';
    $('setup').inert=phase==='setup' && !!view.fleet;
    $('setup').toggleAttribute('data-duel',phase==='setup');
    $('battle').hidden=!battle;
    $('opponent').textContent=battle?view.opponent:'Gegner';
    $('again').textContent=battle?'Zur Lobby':'Nochmal spielen';
    $('new').textContent=battle?'Partie verlassen':'Neue Runde';
    $('restart').querySelector('[value=restart]').textContent=battle?'Verlassen':'Neue Runde';
    if(!battle)match=null;
    if(phase==='solo'){
      $('start').textContent='Spiel starten →';
      setup();
    }else if(phase==='setup'){
      if(previous?.phase!=='setup'){
        fleet=randomFleet();
        history=[];
        select(-1);
        window.scrollTo(0,0);
      }
      if(view.fleet){
        fleet=view.fleet;
        select(-1);
        say('Aufstellung bestätigt.');
      }
      $('start').textContent=view.fleet?'Bereit ✓':'Bereit';
    }else if(battle){
      match={player:view.own,computer:view.enemy,turn:view.myTurn?'player':'computer',
        winner:view.won===null?null:view.won?'player':'computer'};
      last={enemy:view.enemy.last,own:view.own.last};
      renderBattle();
      let report=view.myTurn?'Wähle ein Feld beim Gegner.':'Warte auf den ersten Schuss.';
      if(view.lastByMe!==null){
        const board=view.lastByMe?view.enemy:view.own;
        report=(view.lastByMe?'Du':view.opponent)+' · '+coordinate(board.last)+' · '+labels[board.marks[board.last]];
      }
      if(match.winner)report=view.won?'Alle zehn gegnerischen Schiffe versenkt.':'Deine Flotte wurde versenkt.';
      $('report').textContent=report;
      if(previous?.phase!=='battle'){
        $('battle').scrollIntoView({block:'start'});
        enemy[0].focus({preventScroll:true});
      }
    }else if(phase==='lobby' && previous?.phase!=='lobby')window.scrollTo(0,0);
  }

  function shoot(side,p) {
    if(!match || $('restart').open)return;
    if(online){
      if(!match.winner && match.turn==='player' && match.computer.marks[p]==='')lobby.send('shoot',{p});
      return;
    }
    const shot=match.shoot(side,p);
    if(!shot)return;
    const id=side==='player'?'enemy':'own';
    last[id]=shot.p;
    $('report').textContent=(side==='player'?'Du':'KI')+' · '+coordinate(shot.p)+' · '+labels[shot.result]+
      (shot.result!=='miss'&&!match.winner?' · Noch ein Schuss!':'');
    renderBattle();
    if(match.winner){
      const time=Math.max(1,Date.now()-started);
      $('report').textContent=match.winner==='player'?'Alle zehn gegnerischen Schiffe versenkt.':'Die KI hat deine Flotte versenkt.';
      if(match.winner==='player') window.Highscore?.submit({game:'schiffe-versenken',level:match.difficulty,moves:match.computer.shots,time});
    }else if(match.turn==='computer')timer=setTimeout(()=>shoot('computer'),850);
  }
  $('enemy').addEventListener('click',e=>{
    if(e.target.matches('.cell'))shoot('player',Number(e.target.dataset.p));
  });
  $('start').addEventListener('click',()=>{
    if(fleet.some(s=>!s.length))return;
    if(online){
      if(online.phase==='setup'&&!online.fleet)lobby.send('ready',{fleet});
      return;
    }
    $('modes').hidden=true;
    match=new Match(fleet,difficulty());
    started=Date.now();last={};
    $('setup').hidden=true;$('battle').hidden=false;
    $('report').textContent='Wähle ein Feld beim Gegner.';
    renderBattle();
    $('battle').scrollIntoView({block:'start'});
    enemy[0].focus({preventScroll:true});
  });
  $('again').addEventListener('click',()=>online?lobby.send('back'):setup());
  $('new').addEventListener('click',()=>{
    clearTimeout(timer);
    if(match.winner)setup();
    else {$('restart').returnValue='cancel';$('restart').showModal();}
  });
  $('restart').addEventListener('close',()=>{
    if(online){
      if(online.phase==='battle' && $('restart').returnValue==='restart')lobby.send('quit');
      return;
    }
    if($('restart').returnValue==='restart')setup();
    else if(match?.turn==='computer')timer=setTimeout(()=>shoot('computer'),850);
  });
  function setup() {
    clearTimeout(timer);
    $('modes').hidden=$('online-rules').hidden;
    match=null;history=[];fleet=randomFleet();select(-1);
    $('battle').hidden=true;$('setup').hidden=false;
    window.scrollTo(0,0);
  }
  info();renderDock();lobby.start();
})();
