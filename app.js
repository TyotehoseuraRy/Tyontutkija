'use strict';
const $=s=>document.querySelector(s), app=$('#app'),modal=$('#modal'),key='tts.tyontutkija.v1';
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const icon=n=>n?'<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">'+icons[n]+'</svg>':'';
const btn=(a,t,i='',cl='',x='')=>'<button type="button" class="'+cl+'" data-act="'+a+'" '+x+'>'+icon(i)+t+'</button>';
const id=()=>crypto.randomUUID?.()||Date.now().toString(36)+Math.random().toString(36).slice(2);
const type=m=>m.obs?'Havainnointitutkimus':'Jatkuva ajankäyttötutkimus';
const state={run:'Käynnissä',paused:'Kesken',done:'Valmis',new:'Luonnos'};
const pad=n=>String(n).padStart(2,'0');
function time(sec){sec=Math.max(0,Math.floor(sec));return [Math.floor(sec/3600),Math.floor(sec/60)%60,sec%60].map(pad).join(':')}
const date=t=>{let d=new Date(t);return [pad(d.getDate()),pad(d.getMonth()+1),d.getFullYear()].join('.')};
const clock=t=>{let d=new Date(t);return [d.getHours(),d.getMinutes(),d.getSeconds()].map(pad).join(':')};
const stamp=t=>date(t)+' '+clock(t);
const elapsed=(m,t=Date.now())=>m.ms+(m.status==='run'?Math.max(0,t-m.since):0);
const duration=m=>Number(m.minutes)*60000;
const running=()=>db.items.find(m=>m.status==='run');
const current=()=>db.items.find(m=>m.id===chosen);
const due=m=>m.obs&&m.started&&elapsed(m)>=m.next;
const expired=m=>duration(m)>0&&elapsed(m)>=duration(m);
const sum=a=>a.reduce((s,n)=>s+n,0);
const pct=x=>(x*100).toLocaleString('fi-FI',{minimumFractionDigits:1,maximumFractionDigits:1})+' %';
let db,chosen='',person=0,installEvent,wake,audioCtx,dirty=false,toastTimer,alarmKey='',durationKey='',dueKey='',working=false;
function toast(msg){const e=$('#toast');e.textContent=msg;e.hidden=false;clearTimeout(toastTimer);toastTimer=setTimeout(()=>e.hidden=true,3700)}
function read(){return JSON.parse(localStorage.getItem(key)||'{"rev":0,"items":[]}')}
function save(){
 try{
  if(read().rev!==db.rev){reload();toast('Mittaus päivittyi toisessa ikkunassa. Tarkista kirjaus.');return false}
  const out={rev:db.rev+1,items:db.items};
  localStorage.setItem(key,JSON.stringify(out));db.rev=out.rev;dirty=false;$('#storage')?.remove();return true
 }catch(e){dirty=true;if(!$('#storage'))$('header').insertAdjacentHTML('afterend','<div id="storage" class="notice">Tallennus epäonnistui. Lataa varmuuskopio ennen sulkemista. '+btn('backup','Varmuuskopio','Download')+'</div>');return false}
}
function reload(){if(dirty)return;db=read();modal.close();if(!current())chosen='';person=Math.max(0,current()?.partial?.indexOf(null)??0);draw()}
window.addEventListener('storage',e=>{if(e.key===key)reload()});
window.addEventListener('beforeunload',e=>{if(dirty){e.preventDefault();e.returnValue=true}});
function unlock(){
 try{audioCtx ||=new (window.AudioContext||window.webkitAudioContext)();audioCtx.resume().catch(()=>{});let o=audioCtx.createOscillator(),g=audioCtx.createGain();g.gain.value=0;o.connect(g).connect(audioCtx.destination);o.start();o.stop(audioCtx.currentTime+.02)}catch{}
}
function signal(n){
 try{navigator.vibrate?.(n===1?150:[180,100,180]);if(!audioCtx)return;
 for(let i=0;i<n;i++){let o=audioCtx.createOscillator(),g=audioCtx.createGain(),t=audioCtx.currentTime+i*.24;o.frequency.value=740+i*110;g.gain.setValueAtTime(.001,t);g.gain.exponentialRampToValueAtTime(.3,t+.012);g.gain.exponentialRampToValueAtTime(.001,t+.19);o.connect(g).connect(audioCtx.destination);o.start(t);o.stop(t+.2)}
 }catch{}
}
async function awake(){
 if(!running()){wake?.release().catch(()=>{});wake=null;return}
 if(!wake&&!document.hidden&&navigator.wakeLock)try{wake=await navigator.wakeLock.request('screen');wake.onrelease=()=>{wake=null}}catch{}
}
document.addEventListener('pointerdown',()=>{if(running()&&audioCtx?.state!=='running')unlock()});
document.addEventListener('visibilitychange',()=>{if(!document.hidden){awake();tick()}});
window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();installEvent=e;if($('#install'))$('#install').hidden=false});
window.addEventListener('appinstalled',()=>{installEvent=null;if($('#install'))$('#install').hidden=true});
function art(obs){
 let dashes=Array.from({length:60},(_,i)=>'<path d="M75 17v'+(i%5?4:9)+'" stroke-width="'+(i%5?1.3:2.6)+'" transform="rotate('+(i*6)+' 75 75)" />').join('');
 return '<svg class="art" viewBox="0 0 150 150" fill="none" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="75" cy="75" r="67" fill="#ffffff0a"/><g stroke="#ffffff70">'+dashes+'</g>'+(obs?
 '<g stroke="#fff" stroke-width="3.7"><path d="M36 75Q75 25 114 75Q75 125 36 75Z"/><circle cx="75" cy="75" r="15"/></g><circle cx="75" cy="75" r="7" fill="#95fbe3"/><g stroke="#95fbe3" stroke-width="3"><path d="M44 55v-9h9m44 0h9v9m0 40v9h-9m-44 0h-9v-9"/></g>':
 '<path d="M75 79V42a37 37 0 0 1 32 55Z" fill="#52dcca" opacity=".38"/><g stroke="#fff" stroke-width="3.8"><circle cx="75" cy="79" r="37"/><path d="M68 33h14m-7 0v9m26 10 5-6m-3-3 6 6"/></g><path stroke="#78f8dc" stroke-width="4" d="M75 79l21-17"/><circle cx="75" cy="79" r="5" fill="#78f8dc"/>')+'</svg>'
}
function home(){
 let list=db.items.slice().sort((a,b)=>['run','paused','new','done'].indexOf(a.status)-['run','paused','new','done'].indexOf(b.status)||b.created-a.created);
 return '<h1>Uusi mittaus</h1><div class="tiles">'+[true,false].map(o=>btn('new:'+Number(o),art(o)+'<span class="plus">'+icon('Plus')+'</span><b>'+(o?'Havainnointitutkimus':'Jatkuva<br>ajankäyttötutkimus')+'</b>','','tile')).join('')+'</div><div class="spread group"><h2>Mittaukset</h2><span class="small">'+list.length+' kpl</span></div><div class="stack">'+(list.map(m=>btn('open:'+m.id,'<i>'+icon(m.obs?'Eye':'Timer')+'</i><span class="grow">'+esc(m.name||type(m))+'<small>'+esc(m.target||'')+(m.target?' · ':'')+date(m.started||m.created)+'</small></span><span class="tag '+m.status+'">'+state[m.status]+'</span>','','record')).join('')||'<div class="empty">Ei mittauksia</div>')+'</div><div class="tools">'+btn('backups','Varmuuskopiot','DatabaseBackup','plain')+btn('install','Asenna','Smartphone','text','id="install" '+(installEvent?'':'hidden'))+'</div>'
}
function go(cid=''){chosen=cid;person=Math.max(0,current()?.partial?.indexOf(null)??0);draw();window.scrollTo(0,0)}
function head(t){return '<div class="row pagehead">'+btn('home','','ArrowLeft','close','aria-label="Etusivulle"')+'<h1 class="grow">'+esc(t)+'</h1></div>'}
function field(key,title,v,n=false){return '<label>'+title+'<input autocomplete="off" name="'+key+'" value="'+esc(v)+'" '+(n?'type="number" inputmode="numeric" min="0" max="999999" step="1"':'type="text" maxlength="80"')+'></label>'}
function section(m,p){
 const people=p==='people',arr=m[p],label=people?'Henkilöt':'Työvaiheet';
 return '<div class="panel"><div class="spread"><h2>'+label+'</h2><small>'+arr.length+(people?' / 5':'')+'</small></div><div>'+arr.map((v,i)=>'<div class="chip">'+btn('edit:'+p+':'+i,esc(v),'Pencil','text')+btn('remove:'+p+':'+i,'','X','close','aria-label="Poista '+esc(v)+'"')+'</div>').join('')+(people&&arr.length===5?'':btn('add:'+p,people?'Lisää henkilö':'Lisää työvaihe',people?'UserRoundPlus':'Plus','wide text'))+'</div></div>'
}
function form(m){
 return '<div class="form">'+head(type(m))+'<div class="panel">'+field('name','Nimi',m.name)+field('target','Kohde',m.target)+(m.obs?field('minutes','Kesto (min)',m.minutes,true)+'<div class="pair">'+field('interval','Havaintoväli (s)',m.interval,true)+field('alert','Ennakkohälytys (s)',m.alert,true)+'</div>':'')+'</div>'+(m.obs?section(m,'people'):'')+section(m,'phases')+(!m.obs&&m.phases.length?'<div class="panel"><label>Ensimmäinen työvaihe<select name="first">'+m.phases.map((p,i)=>'<option value="'+i+'" '+(i===m.first?'selected':'')+'>'+esc(p)+'</option>').join('')+'</select></label></div>':'')+btn('start','Aloita','Play','primary wide')+btn('delete','Poista luonnos','Trash2','plain wide')+'</div>'
}
app.addEventListener('input',e=>{let m=current(),k=e.target.name;if(m?.status==='new'&&['name','target','minutes','interval','alert','first'].includes(k)){m[k]=k==='first'?Number(e.target.value):e.target.value;save()}});
function timer(m){
 return '<div class="clock" id="clock"><div class="spread"><div><small id="caption"></small><div class="time" id="timer"></div></div><div class="meta"><div id="wall"></div><small id="spent"></small></div></div><div class="spread" style="margin-top:8px"><span class="phase" id="active"></span><small id="count"></small></div></div><div id="expired" role="status" class="notice" hidden>Kesto täynnä · Mittaus jatkuu</div>'
}
function work(m){
 const ready=due(m),paused=m.status==='paused';
 
 let last=m.rows.at(-1),canUndo=m.obs?(m.order.length||last):last&&last[1]===m.from&&last[0]>=m.since;
 return '<div class="work">'+head(m.name)+(paused?'<div class="spread" style="margin-bottom:14px"><span class="tag paused">Kesken</span><span>'+esc(m.target)+'</span></div>':'')+'<div class="fixedTop">'+timer(m)+
 (paused?'</div><div class="controls">'+btn('resume','Jatka','Play','primary')+btn('stop','Lopeta','Square','danger')+'</div>'+summary(m)+btn('delete','Poista mittaus','Trash2','plain wide'):
 (m.obs?'<div class="people">'+m.people.map((p,i)=>btn('person:'+i,esc(p),m.partial[i]!=null?'Check':'',person===i?'selected':m.partial[i]!=null?'ok':'','aria-pressed="'+(person===i)+'"')).join('')+'</div>':'')+
 '</div><div class="spread group"><h2>Työvaiheet</h2>'+btn('add:phases','Lisää työvaihe','Plus','text')+'</div><div class="grid">'+m.phases.map((p,i)=>btn('phase:'+i,esc(p),!m.obs&&m.phase===i?'Check':'',!m.obs&&m.phase===i?'selected':'',m.obs&&!ready?'disabled':'')).join('')+'</div>'+
 '<div class="controls">'+btn('pause','Keskeytä','Pause')+btn('stop','Lopeta','Square','danger')+'</div>'+
 (canUndo?btn('undo','Kumoa viimeisin','Undo2','plain wide'):'')+
 (last?'<div class="details"><small>Viimeisin · '+clock(last[0])+'</small><p>'+esc(m.obs?last[1].map((x,i)=>m.people[i]+' – '+m.phases[x]).join(' · '):m.phases[last[2]]+' · '+time((last[1]-last[0])/1000))+'</p></div>':''))+'</div>'
}
function tick(){
 let m=running(),t=Date.now();
 if(m){
 let k=m.id+'-'+m.rows.length+'-'+m.next,remaining=m.next-elapsed(m,t);
 if(expired(m)&&durationKey!==m.id){durationKey=m.id;signal(3)}
 if(m.obs&&remaining<=0&&dueKey!==k){dueKey=k;signal(2);if(m===current()&&$('#clock')){app.querySelectorAll('.grid button').forEach(b=>b.disabled=false);$('#active').setAttribute('role','status')}}
 else if(m.obs&&remaining>0&&+m.alert&&remaining<=m.alert*1000&&alarmKey!==k){alarmKey=k;signal(1)}
 }
 m=current();if(!m||!$('#clock'))return;
 const paused=m.status==='paused',e=elapsed(m,t),left=m.next-e,ready=due(m),soon=left<=m.alert*1000;
 const set=(s,v)=>{if($(s).textContent!==v)$(s).textContent=v};
 $('#expired').hidden=!expired(m)||paused;
 $('#clock').className='clock'+(paused||!m.obs?'':ready?' ready':soon?' soon':'');
 set('#caption',paused?'Mittausaika':m.obs?(ready?'Havainto nyt':'Seuraava havainto'):'Kellonaika');
 set('#timer',paused?time(e/1000):m.obs?(ready?clock(m.dueAt):time(Math.ceil(left/1000))):clock(t));
 set('#wall',paused?'':m.obs?clock(t):time(e/1000));
 set('#spent',paused?'':m.obs?'Mitattu '+time(e/1000):'Mittausaika');
 set('#active',m.obs?'Kierros '+(m.rows.length+1):m.phases[m.phase]);
 set('#count',m.obs?m.order.length+' / '+m.people.length:paused?'':time((t-m.from)/1000));
}
function summary(m,index=-1){
 let a=stats(m,index),total=sum(a),fmt=x=>m.obs?x+' kpl':durationText(x);
 return '<div id="summary" class="panel"><div class="spread"><h2>Jakauma</h2><b>'+fmt(total)+'</b></div>'+
 (m.obs&&m.people.length>1?'<select id="personFilter" aria-label="Henkilö"><option value="-1">Kaikki henkilöt</option>'+m.people.map((p,i)=>'<option value="'+i+'" '+(i===index?'selected':'')+'>'+esc(p)+'</option>').join('')+'</select>':'')+
 a.map((v,i)=>{let r=total?v/total:0;return '<div><div class="spread"><span class="grow">'+esc(m.phases[i])+'</span><small>'+fmt(v)+'</small><b>'+pct(r)+'</b></div><div class="bar"><div style="width:'+r*100+'%"></div></div></div>'}).join('')+'</div>'
}
app.addEventListener('change',e=>{if(e.target.id==='personFilter')$('#summary').outerHTML=summary(current(),Number(e.target.value))});
function result(m){
 return '<div class="work">'+head(m.name)+'<div class="result"><div><h3>'+esc(m.target)+'</h3><div class="small">'+type(m)+'<br>'+stamp(m.started)+' · '+time(m.ms/1000)+'</div></div>'+
 '<div class="pair">'+['xlsx','pdf'].map((f,i)=>'<div class="stack">'+btn('export:'+f,i?'PDF':'Excel',i?'FileText':'FileSpreadsheet','primary')+btn('share:'+f,'Jaa '+(i?'PDF':'Excel'),'Share2')+'</div>').join('')+'</div>'+summary(m)+
 '<details class="panel"><summary>'+(m.obs?'Havaintokierrokset':'Tapahtumat')+' ('+m.rows.length+')</summary><div id="log"></div></details>'+btn('delete','Poista mittaus','Trash2','plain wide')+'</div></div>'
}
app.addEventListener('toggle',e=>{if(e.target.open&&$('#log'))showLog(0)},true);
function showLog(start){let m=current(),r=m.rows.slice().reverse();$('#more')?.remove();$('#log').insertAdjacentHTML('beforeend',r.slice(start,start+50).map(row=>'<div class="details"><small>'+stamp(row[0])+(m.obs?'':' – '+clock(row[1]))+'</small><p>'+esc(m.obs?row[1].map((x,i)=>m.people[i]+' – '+(x==null?'—':m.phases[x])).join(' · '):m.phases[row[2]]+' · '+time((row[1]-row[0])/1000))+'</p></div>').join('')+(r.length>start+50?btn('more:'+(start+50),'Näytä lisää','','text wide','id="more"'):''))}
function draw(){
 let m=current();app.innerHTML=!m?home():m.status==='new'?form(m):m.status==='done'?result(m):work(m);
 tick();awake()
}
function popup(title,html,ok,fn,red=false){
 modal.innerHTML='<form class="stack"><h2>'+esc(title)+'</h2>'+html+'<p class="warn" hidden></p><div class="actions">'+btn('cancel','Peruuta')+'<button type="submit" class="'+(red?'danger':'primary')+'">'+ok+'</button></div></form>';
 modal.querySelector('form').onsubmit=e=>{e.preventDefault();let err=fn(modal.querySelector('input')?.value.trim());if(err){let el=modal.querySelector('.warn');el.hidden=false;el.textContent=err}else modal.close()};
 modal.showModal();modal.querySelector('input')?.focus()
}
function nameDialog(m,k,i){
 let t=Date.now(),p=k==='people',a=m[k],edit=i!=null;
 popup((edit?'Muokkaa':'Lisää')+(p?' henkilö':' työvaihe'),field('entry',p?'Henkilö':'Työvaihe',edit?a[i]:''),edit?'Tallenna':'Lisää',v=>{
 if(!v)return 'Anna nimi.';
 if(a.some((s,j)=>j!==i&&s.toLocaleLowerCase()===v.toLocaleLowerCase()))return 'Nimi on jo käytössä.';
 if(edit)a[i]=v;else{a.push(v);if(m.status==='run'&&!m.obs)switchTo(m,a.length-1,t)}
 save();draw()
 })
}
function clearRound(m){m.partial=m.people.map(()=>null);m.order=[];person=0}
function switchTo(m,i,t){
 if(m.phase===i)return;
 m.rows.push([m.from,Math.max(m.from,t),m.phase]);m.from=Math.max(m.from,t);m.phase=i
}
function start(m){
 m.name=m.name.trim();m.target=m.target.trim();
 if(!m.name||!m.target)return toast('Anna nimi ja kohde.');
 if(m.obs){
 if(![m.minutes,m.interval,m.alert].every(v=>v!==''&&Number.isInteger(+v)&&+v>=0&&+v<=999999)||+m.minutes<1||+m.interval<1)return toast('Tarkista kesto, havaintoväli ja hälytys.');
 if(+m.alert>=+m.interval)return toast('Ennakkohälytyksen pitää olla havaintoväliä lyhyempi.');
 if(!m.people.length)return toast('Lisää henkilö.')}
 if(!m.phases.length)return toast('Lisää työvaihe.');
 let t=Date.now();m.started=t;m.phase=m.first;m.next=m.interval*1000;clearRound(m);resume(m,t)
}
function resume(m,t){
 if(running())return toast('Keskeytä käynnissä oleva mittaus ensin.');
 m.since=m.from=t;if(m.obs&&m.ms<m.next)m.dueAt=t+m.next-m.ms;
 m.status='run';unlock();save();go(m.id);navigator.storage?.persist?.().catch(()=>{})
}
function pause(m,t){
 if(m.status!=='run')return;
 m.ms=elapsed(m,t);if(!m.obs&&t>m.from)m.rows.push([m.from,t,m.phase]);m.status='paused';m.stopped=t
}
function record(m,i){
 let t=Date.now();
 if(m.obs){
 if(!due(m))return;
 m.order=m.order.filter(x=>x!==person);m.order.push(person);m.partial[person]=i;person=m.partial.indexOf(null);
 if(person===-1){
 m.rows.push([m.dueAt,m.partial.slice(),t,m.next,m.order.slice()]);clearRound(m);
 m.next=elapsed(m,t)+m.interval*1000;m.dueAt=t+m.interval*1000
 }
 }else switchTo(m,i,t);
 save();draw()
}
function undo(m){
 if(m.obs){
 if(!m.order.length){let r=m.rows.pop();if(!r)return;m.dueAt=r[0];m.partial=r[1];m.next=r[3];m.order=r[4];dueKey=m.id+'-'+m.rows.length+'-'+m.next}
 person=m.order.pop();m.partial[person]=null
 }else{let r=m.rows.at(-1);if(!r||r[0]<m.since||r[1]!==m.from)return;m.rows.pop();m.from=r[0];m.phase=r[2]}
 save();draw()
}
function newStudy(obs){
 const m={id:id(),obs,status:'new',created:Date.now(),name:'',target:'',minutes:obs?'60':'0',interval:'60',alert:'5',people:[],phases:[],first:0,ms:0,rows:[]};
 db.items.push(m);save();go(m.id)
}
function backupDialog(){
 modal.innerHTML='<div class="stack"><div class="spread"><h2>Varmuuskopiot</h2>'+btn('cancel','','X','close','aria-label="Sulje"')+'</div>'+btn('backup','Lataa varmuuskopio','Download','primary')+btn('sharebackup','Jaa varmuuskopio','Share2')+btn('restore','Palauta varmuuskopio','Upload')+'</div>';modal.showModal()
}
function backup(share){
 let t=Date.now(),items=structuredClone(db.items);items.forEach(m=>pause(m,t));
 let data=JSON.stringify({format:'Työntutkija-1',items,time:t});
 send(new File([data],'Tyontutkija_'+date(t)+'_'+clock(t).replaceAll(':','-')+'.json',{type:'application/json'}),share)
}
function valid(m){
 const str=s=>typeof s==='string'&&s.length<=80&&s.trim().length>0,num=n=>Number.isSafeInteger(n)&&n>=0&&n<8640000000000000;
 if(!m||typeof m.obs!=='boolean'||!['paused','new','done'].includes(m.status)||!num(m.created)||!num(m.ms)||typeof m.name!=='string'||typeof m.target!=='string'||!Array.isArray(m.rows)||!Array.isArray(m.people)||m.people.length>5||!Array.isArray(m.phases)||![...m.people,...m.phases].every(str)||!num(m.first)||m.first>=Math.max(1,m.phases.length))return false;
 if(![m.minutes,m.interval,m.alert].every(v=>typeof v==='string'&&v.length<30))return false;
 if(m.status==='new')return !m.rows.length;
 const phase=i=>num(i)&&i<m.phases.length;
 if(!num(m.started)||!num(m.stopped)||!phase(m.phase))return false;
 if(!m.obs)return m.rows.every(r=>Array.isArray(r)&&num(r[0])&&num(r[1])&&r[1]>=r[0]&&phase(r[2]));
 const parts=a=>Array.isArray(a)&&a.length===m.people.length&&a.every(i=>i===null||phase(i));
 const order=a=>Array.isArray(a)&&a.length<=m.people.length&&a.every(i=>num(i)&&i<m.people.length);
 return m.people.length&&num(m.next)&&num(m.dueAt)&&num(+m.interval)&&+m.interval>0&&num(+m.minutes)&&num(+m.alert)&&parts(m.partial)&&order(m.order)&&m.rows.every(r=>Array.isArray(r)&&num(r[0])&&parts(r[1])&&num(r[2])&&num(r[3])&&order(r[4]))
}
$('#importer').onchange=async e=>{
 let file=e.target.files[0];e.target.value='';if(!file)return;
 try{
 const b=JSON.parse(await file.text());
 if(b.format!=='Työntutkija-1'||!Array.isArray(b.items)||!b.items.every(valid))throw Error();
 const fingerprint=m=>JSON.stringify({...m,id:''}),known=new Set(db.items.map(fingerprint));
 const add=b.items.filter(m=>!known.has(fingerprint(m)));
 if(!add.length)return toast('Ei uusia mittauksia.');
 popup('Palauta varmuuskopio','<p>Lisätään '+add.length+' mittausta. Nykyiset mittaukset säilyvät.</p>','Palauta',()=>{
 let old=db.items;db.items=old.concat(add.map(m=>({...m,id:id()})));
 try{if(JSON.stringify(db).length>4800000)throw Error()}catch{db.items=old;return 'Tallennustila ei riitä.'}
 if(!save()){if(dirty){db.items=old;save();return 'Tallennustila ei riitä.'}return}go()
 })
 }catch{toast('Varmuuskopiota ei voitu lukea.')}
};
async function send(file,share){
 if(share&&navigator.canShare?.({files:[file]})){
 try{await navigator.share({files:[file],title:file.name});return}catch(e){if(e.name==='AbortError')return}
 }
 let link=document.createElement('a');link.href=URL.createObjectURL(file);link.download=file.name;document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(link.href),60000);
 if(share)toast('Jakaminen ei onnistunut. Tiedosto ladattiin.')
}
async function report(m,f,share){
 if(working)return;working=true;
 try{
 const blob=f==='xlsx'?excel(m):await pdf(m),name=m.name.replace(/[^\p{L}\d._-]+/gu,'_')+'_'+date(m.started)+'_'+clock(m.started).replaceAll(':','-')+'.'+f;
 await send(new File([blob],name,{type:blob.type}),share)
 }catch(e){console.error(e);toast('Raportin luonti epäonnistui.')}finally{working=false}
}
function leave(){
 if(current()?.status==='run')return popup('Keskeytä mittaus?','','Keskeytä',()=>{pause(current(),Date.now());save();go()});
 go()
}
$('#brand').onclick=leave;
document.addEventListener('click',e=>{
 let button=e.target.closest('[data-act]');if(!button||button.disabled)return;
 let [a,k,j]=button.dataset.act.split(':'),m=current(),t=Date.now();
 if(['start','resume'].includes(a)&&running())return toast('Keskeytä käynnissä oleva mittaus ensin.');
 switch(a){
 case 'home':leave();break;
 case 'new':newStudy(k==='1');break;
 case 'open':go(k);break;
 case 'cancel':modal.close();break;
 case 'add':nameDialog(m,k);break;
 case 'edit':nameDialog(m,k,+j);break;
 case 'remove':m[k].splice(+j,1);if(k==='phases'&&m.first>=+j)m.first=Math.max(0,m.first-1);save();draw();break;
 case 'delete':popup(m.status==='new'?'Poista luonnos?':'Poista mittaus?','<p>'+esc(m.name)+'</p>','Poista',()=>{db.items=db.items.filter(x=>x!==m);save();go()},true);break;
 case 'start':start(m);break;
 case 'resume':resume(m,t);break;
 case 'person':person=+k;draw();break;
 case 'phase':record(m,+k);break;
 case 'pause':pause(m,t);save();go();break;
 case 'undo':undo(m);break;
 case 'stop':popup('Lopeta mittaus?',m.obs&&m.order.length?'<p>Myös keskeneräisen kierroksen kirjaukset tallennetaan.</p>':'','Lopeta',()=>{
 pause(m,t);if(m.obs&&m.order.length){m.rows.push([m.dueAt,m.partial.slice(),m.stopped,m.next,m.order.slice()]);clearRound(m)}
 m.status='done';m.ended=m.stopped;save();go(m.id)
 },true);break;
 case 'export':case 'share':report(m,k,a==='share');break;
 case 'more':showLog(+k);break;
 case 'install':installEvent?.prompt();installEvent=null;button.hidden=true;break;
 case 'backups':backupDialog();break;
 case 'backup':case 'sharebackup':modal.close();backup(a==='sharebackup');break;
 case 'restore':modal.close();$('#importer').click();break
 }
});
try{db=read();chosen=running()?.id||'';person=Math.max(0,current()?.partial?.indexOf(null)??0);draw();setInterval(tick,200)}
catch(e){console.error(e);app.innerHTML='<p class="notice">Tallennustilaa ei voitu avata. Tarkista selaimen asetukset.</p>'}
if('serviceWorker' in navigator&&location.protocol!=='file:')navigator.serviceWorker.register('./sw.js').catch(()=>toast('Offline-asennus ei onnistunut.'));

