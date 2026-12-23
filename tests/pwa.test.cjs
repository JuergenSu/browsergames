const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const root=path.resolve(__dirname,'..');
const manifest=JSON.parse(fs.readFileSync(path.join(root,'manifest.webmanifest'),'utf8'));
test('Manifest installs the same app at the domain root and in a subdirectory',()=>{
 for(const prefix of ['/','/browsergames/','/games/']){
  const base='https://example.test'+prefix;
  assert.equal(new URL(manifest.start_url,base+'manifest.webmanifest').pathname,prefix+'start.html');
  assert.equal(new URL(manifest.scope,base).pathname,prefix);assert.equal(new URL(manifest.id,base).pathname,prefix);
  for(const icon of manifest.icons){assert.ok(fs.existsSync(path.join(root,icon.src)));assert.ok(new URL(icon.src,base).pathname.startsWith(prefix+'icons/'));}
 }
 assert.equal(manifest.display,'standalone');assert.equal(manifest.lang,'de');
 assert.ok(manifest.icons.some(i=>i.sizes==='192x192'&&i.purpose==='any'));
 assert.ok(manifest.icons.some(i=>i.sizes==='512x512'&&i.purpose==='maskable'));
});
test('PNG icons have the declared dimensions and opaque backgrounds',()=>{
 for(const [name,size] of [['icon-192.png',192],['icon-512.png',512],['icon-maskable-512.png',512],['apple-touch-icon.png',180]]){
  const bytes=fs.readFileSync(path.join(root,'icons',name));assert.equal(bytes.subarray(1,4).toString(),'PNG');
  assert.equal(bytes.readUInt32BE(16),size);assert.equal(bytes.readUInt32BE(20),size);assert.equal(bytes[25],2,'RGB without alpha');
 }
});
test('Every game and both home pages link to the shared manifest and app icons',()=>{
 const games=fs.readdirSync(root,{withFileTypes:true}).filter(d=>d.isDirectory()&&fs.existsSync(path.join(root,d.name,'index.html'))).map(d=>d.name+'/index.html');
 assert.equal(games.length,21);
 for(const page of ['start.html','index.php','highscores.html',...games]){
  const html=fs.readFileSync(path.join(root,page),'utf8'),base=new URL(page,'https://example.test/games/');
  for(const [rel,target] of [['manifest','manifest.webmanifest'],['apple-touch-icon','icons/apple-touch-icon.png']]){
   const href=html.match(new RegExp('<link rel="'+rel+'" href="([^"]+)"'))?.[1];assert.ok(href,page+': '+rel);assert.equal(new URL(href,base).pathname,'/games/'+target);
  }
  const script=html.match(/<script defer src="([^"]*pwa\/install.js)"/);assert.ok(script,page);assert.equal(new URL(script[1],base).pathname,'/games/pwa/install.js');
 }
 const start=fs.readFileSync(path.join(root,'start.html'),'utf8');const cards=[...start.matchAll(/class="game-card" href="([^"]+)"/g)].map(m=>m[1]);
 assert.deepEqual(cards.sort(),games.sort());assert.match(start,/21 Spiele/);
});
function install({ios=false,ipad=false,standalone=false,legacyStandalone=false,secure=true,mount=true,rejectWorker=false}={}){
 const events={},clicks={},calls=[],media={matches:standalone,addEventListener:(name,fn)=>{media.change=fn;}};
 const button={hidden:true,disabled:false,textContent:'',addEventListener:(name,fn)=>{clicks[name]=fn;}};
 const summary={focus(){summary.focused=true;}},help={open:false,hidden:false,querySelector:()=>summary},status={textContent:''},instructions={textContent:''};
 const panel={hidden:false,querySelector:selector=>({'[data-install-button]':button,'[data-install-help]':help,'[data-install-status]':status,'[data-install-instructions]':instructions})[selector]};
 const c={URL,document:{currentScript:{src:'https://example.test/games/pwa/install.js'},querySelector:()=>mount?panel:null},navigator:{userAgent:ios?'iPhone':'Desktop',platform:ipad?'MacIntel':'Linux',maxTouchPoints:ipad?5:0,standalone:legacyStandalone,serviceWorker:{register:(...args)=>{calls.push(args);return rejectWorker?Promise.reject(Error('blocked')):Promise.resolve();}}},location:{protocol:secure?'https:':'http:'},isSecureContext:secure,matchMedia:()=>media,addEventListener:(name,fn)=>{events[name]=fn;}};
 c.window=c;vm.runInNewContext(fs.readFileSync(path.join(root,'pwa/install.js'),'utf8'),c);
 return {events,clicks,calls,button,summary,help,status,instructions,panel,media};
}
function prompt(outcome='accepted',error=false){let prevented=false,count=0;return {preventDefault(){prevented=true;},prompt:async()=>{count++;if(error)throw Error('blocked');},userChoice:Promise.resolve({outcome}),get prevented(){return prevented;},get count(){return count;}};}
test('Install uses a real deferred prompt only after a click and consumes it once',async()=>{
 const h=install(),event=prompt();h.events.beforeinstallprompt(event);assert.equal(event.prevented,true);assert.equal(event.count,0);assert.equal(h.button.textContent,'App installieren');
 await h.clicks.click();assert.equal(event.count,1);assert.match(h.status.textContent,/Installation angefragt/);assert.equal(h.button.disabled,false);
 await h.clicks.click();assert.equal(event.count,1);assert.equal(h.help.open,true);assert.equal(h.summary.focused,true);
});
test('Dismissed or failed prompts keep the app usable and show manual help',async()=>{
 const h=install(),event=prompt('dismissed');h.events.beforeinstallprompt(event);await h.clicks.click();assert.match(h.status.textContent,/abgebrochen/);assert.equal(h.button.disabled,false);
 const fail=prompt('accepted',true);h.events.beforeinstallprompt(fail);await h.clicks.click();assert.equal(h.help.open,true);assert.match(h.status.textContent,/Browsermenü/);
});
test('App-installed event confirms installation; standalone windows hide the panel',()=>{
 const h=install();h.events.appinstalled();assert.equal(h.button.hidden,true);assert.equal(h.help.hidden,true);assert.match(h.status.textContent,/wurde installiert/);
 assert.equal(install({standalone:true}).panel.hidden,true);assert.equal(install({legacyStandalone:true}).panel.hidden,true);
 const changed=install();changed.media.matches=true;changed.media.change();assert.equal(changed.panel.hidden,true);
});
test('Safari instructions cover iPhone and desktop-mode iPad',async()=>{
 for(const options of [{ios:true},{ipad:true}]){const h=install(options);await h.clicks.click();assert.match(h.instructions.textContent,/Safari/);assert.match(h.instructions.textContent,/Zum Home-Bildschirm/);assert.equal(h.help.open,true);}
});
test('Worker registration stays in the project directory and requires a secure context',async()=>{
 const h=install();assert.equal(h.calls[0][0],'https://example.test/games/sw.js');assert.equal(h.calls[0][1].scope,'/games/');assert.equal(h.calls[0][1].updateViaCache,'none');
 const insecure=install({secure:false});assert.equal(insecure.calls.length,0);assert.match(insecure.instructions.textContent,/HTTPS/);
 install({rejectWorker:true});await new Promise(r=>setImmediate(r));
});
test('Game pages preserve native install prompts instead of suppressing them',()=>{
 const h=install({mount:false}),event=prompt();h.events.beforeinstallprompt(event);assert.equal(event.prevented,false);assert.equal(h.calls.length,1);
});
function worker({offline=false,cached=true}={}){
 const events={},added=[],deleted=[],fetched=[],notice=new Response('offline'),network=new Response('live');
 const c={URL,Response,self:{registration:{scope:'https://example.test/games/'},location:{origin:'https://example.test'},addEventListener:(name,fn)=>{events[name]=fn;}},caches:{open:async()=>({add:async url=>added.push(url)}),keys:async()=>['another-app','spielewelt-install-%2Fanother%2F-v0','spielewelt-install-%2Fgames%2F-v0','spielewelt-install-%2Fgames%2F-v1'],delete:async key=>deleted.push(key),match:async()=>cached?notice:undefined},fetch:async request=>{fetched.push(request);if(offline)throw Error('offline');return network;}};
 vm.runInNewContext(fs.readFileSync(path.join(root,'sw.js'),'utf8'),c);return {events,added,deleted,fetched,notice,network};
}
test('Service worker stores only the offline notice and deletes only its old caches',async()=>{
 const h=worker();let pending;h.events.install({waitUntil:p=>{pending=p;}});await pending;assert.deepEqual(h.added,['https://example.test/games/offline.html']);
 h.events.activate({waitUntil:p=>{pending=p;}});await pending;assert.deepEqual(h.deleted,['spielewelt-install-%2Fgames%2F-v0']);
});
test('Scores, multiplayer polling, PHP fetches, assets and foreign origins pass through',()=>{
 const h=worker();
 for(const request of [
  {method:'POST',mode:'cors',url:'https://example.test/games/tetris-multiplayer/api.php'},
  {method:'GET',mode:'cors',url:'https://example.test/games/highscore/api.php?action=scores'},
  {method:'GET',mode:'cors',url:'https://example.test/games/tetris-multiplayer/room.js'},
  {method:'GET',mode:'navigate',url:'https://another.test/'}
 ]){let intercepted=false;h.events.fetch({request,respondWith(){intercepted=true;}});assert.equal(intercepted,false);}
});
test('Navigation is fresh online; network failures receive the offline notice',async()=>{
 const request={method:'GET',mode:'navigate',url:'https://example.test/games/index.php'};
 const live=worker();let response;live.events.fetch({request,respondWith:p=>{response=p;}});assert.equal(await response,live.network);
 const dead=worker({offline:true});dead.events.fetch({request,respondWith:p=>{response=p;}});assert.equal(await response,dead.notice);
 const empty=worker({offline:true,cached:false});empty.events.fetch({request,respondWith:p=>{response=p;}});assert.equal((await response).status,503);
});

