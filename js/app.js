{

const $=i=>document.getElementById(i),p2=n=>String(n).padStart(2,'0');
const iso=d=>`${d.getFullYear()}-${p2(d.getMonth()+1)}-${p2(d.getDate())}`;
const at=s=>{const[y,m,d]=s.split('-').map(Number);return new Date(y,m-1,d)};
const plus=(s,n)=>{const d=at(s);d.setDate(d.getDate()+n);return iso(d)};
const gap=(a,b)=>Math.round((at(b)-at(a))/864e5);
const today=()=>iso(new Date());
const fmt=(s,o)=>at(s).toLocaleDateString(undefined,o);
const short=s=>fmt(s,{weekday:'short',day:'numeric',month:'short',...(s.slice(0,4)!==today().slice(0,4)&&gap(today(),s)>60?{year:'numeric'}:{})});
const isDate=s=>typeof s==='string'&&/^\d{4}-\d\d-\d\d$/.test(s);
const str=v=>typeof v==='string'?v:'';

let lively=false;
let db=null,tasks=[],loaded=false,dead='',editing=null,after=null;
const rows=new Map(),chain=new Map();

// Any stored document becomes a safe, complete task
const clean=s=>{const t=s.data();return{id:s.id,title:str(t.title)||'Untitled',due:isDate(t.due)?t.due:'',time:/^\d\d:\d\d$/.test(t.time)?t.time:'',pri:[1,2,3].includes(+t.pri)?+t.pri:2,list:str(t.list),notes:str(t.notes),rep:['day','week','month'].includes(t.rep)?t.rep:'',anchor:+t.anchor||0,done:!!t.done,doneAt:+t.doneAt||0,created:+t.created||0,remind:['0','5','10','30','60','1440'].includes(t.remind)?t.remind:'',last:+t.last||0}};
const body=({id,...t})=>t;

const late=t=>{const n=new Date(),d=iso(n);return!!t.due&&(t.due<d||t.due===d&&!!t.time&&t.time<`${p2(n.getHours())}:${p2(n.getMinutes())}`)};
const G=[['late','Overdue'],['today','Today'],['tom','Tomorrow'],['week','Next 7 days'],['later','Later'],['none','No deadline']];
const group=t=>{if(!t.due)return'none';if(late(t))return'late';const g=gap(today(),t.due);return g===0?'today':g===1?'tom':g<=7?'week':'later'};
const order=(a,b)=>(a.due||'9').localeCompare(b.due||'9')||(a.time||'99').localeCompare(b.time||'99')||a.pri-b.pri||a.created-b.created;
const dueText=t=>{if(!t.due)return'';const g=gap(today(),t.due),tm=t.time?' '+t.time:'';
  return g<-1?`${-g} days late`:g===-1?'1 day late':g===0?(late(t)?`Was due${tm}`:'Today'+tm):g===1?'Tomorrow'+tm:short(t.due)+tm};
const nextDue=t=>{let d=t.due||today();const now=today();
  do{if(t.rep==='month'){const x=at(d),want=t.anchor||x.getDate(),y=x.getFullYear(),m=x.getMonth()+1;d=iso(new Date(y,m,Math.min(want,new Date(y,m+1,0).getDate())))}
     else d=plus(d,t.rep==='week'?7:1)}while(d<=now);
  return d};

$('groups').innerHTML=G.map(([k,n])=>`<section id="g-${k}" hidden><h2>${n}<span></span></h2><ul></ul></section>`).join('');

function row(t){
  let r=rows.get(t.id);
  if(!r){
    const li=document.createElement('li');
    li.innerHTML='<button class="tick"><span><svg aria-hidden="true"><use href="#i-check"/></svg></span></button><button class="open"><strong></strong><small></small></button><div class="due"></div>';
    const[tick,open,due]=li.children;
    r={li,tick,open,due,key:''};rows.set(t.id,r);if(lively){li.classList.add('enter');li.addEventListener('animationend',()=>li.classList.remove('enter'),{once:true})}
    tick.onclick=()=>toggle(t.id);open.onclick=()=>edit(t.id);
  }
  const txt=t.done?(t.doneAt?'Done '+short(iso(new Date(t.doneAt))):''):dueText(t),hot=!t.done&&late(t),key=JSON.stringify([t,txt,hot]);
  if(key!==r.key){
    r.key=key;r.li.classList.toggle('done',t.done);r.li.dataset.pri=t.pri;
    r.tick.setAttribute('aria-label',(t.done?'Mark not done: ':'Mark done: ')+t.title);
    r.open.children[0].textContent=t.title;
    const m=r.open.children[1];m.textContent='';
    if(t.pri===1&&!t.done){const e=document.createElement('em');e.textContent='High priority';m.append(e)}
    const bits=[t.pri===3?'Low priority':'',t.list,t.rep?{day:'Every day',week:'Every week',month:'Every month'}[t.rep]:'',t.remind&&!t.done?(t.remind==='0'?'Alarm on':'Alarm '+{5:'5 min',10:'10 min',30:'30 min',60:'1 hour',1440:'1 day'}[t.remind]+' before'):'',t.notes.replace(/\s+/g,' ').slice(0,90)].filter(Boolean).join(' · ');
    if(bits)m.append((m.firstChild?' · ':'')+bits);
    r.due.textContent=txt;r.due.className='due'+(hot?' hot':'');
  }
  return r.li;
}
function place(ul,nodes){
  nodes.forEach((n,i)=>{if(ul.children[i]!==n)ul.insertBefore(n,ul.children[i]||null)});
  while(ul.children.length>nodes.length)ul.lastChild.remove();
}
const setText=(e,s)=>{if(e.textContent!==s)e.textContent=s};

let sel='all',mode='';
const root=document.documentElement,ico=n=>`<svg aria-hidden="true"><use href="#i-${n}"/></svg>`;
const V=[['all','All tasks'],['today','Today'],['soon','Upcoming'],['late','Overdue'],['done','Completed']];
const HUES=['#3d5af1','#bd5312','#0f7f72','#c23579','#7a50c8','#86690a'];
const hue=s=>HUES[[...s].reduce((a,c)=>(a*31+c.codePointAt(0))>>>0,7)%HUES.length];
const inSel=(t,k)=>k==='done'?t.done:!t.done&&(k==='all'||(k==='today'?group(t)==='today':k==='soon'?['tom','week','later'].includes(group(t)):k==='late'?late(t):k.startsWith('list:')?t.list===k.slice(5):t.due===k.slice(4)&&!late(t)));

// Light and dark: data-mode is always set, and the colours depend on nothing else
const wide=matchMedia('(prefers-color-scheme:dark)');
const paint=()=>{const now=mode||root.dataset.theme||(wide.matches?'dark':'light');root.dataset.mode=now;
  document.querySelector('meta[name=theme-color]')?.setAttribute('content',now==='dark'?'#121317':'#ffffff');
  document.querySelectorAll('[data-m]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.m===now))};
try{const m=localStorage.getItem('task-mode');if(m==='light'||m==='dark')mode=m}catch{}
paint();
document.querySelectorAll('[data-m]').forEach(b=>b.onclick=()=>{mode=b.dataset.m;try{localStorage.setItem('task-mode',mode)}catch{}paint()});
wide.addEventListener?.('change',paint);
const themeObs=new MutationObserver(paint);themeObs.observe(root,{attributes:true,attributeFilter:['data-theme']});

// Sidebar: open or a slim strip of icons. Starts slim on narrow windows until the person chooses
let slim=null;try{const s=localStorage.getItem('task-side');if(s)slim=s==='slim'}catch{}
const mid=matchMedia('(max-width:920px)');
const dock=()=>{const s=slim??mid.matches;root.classList.toggle('slim',s);const b=$('side');b.setAttribute('aria-expanded',!s);b.title=s?'Open sidebar':'Collapse sidebar';b.setAttribute('aria-label',b.title)};
dock();mid.addEventListener?.('change',dock);
$('side').onclick=()=>{slim=!root.classList.contains('slim');try{localStorage.setItem('task-side',slim?'slim':'open')}catch{}dock()};

// Today's progress: what was finished today against what is still due
const sameDay=ms=>!!ms&&iso(new Date(ms))===today();
const progress=()=>{const did=tasks.filter(t=>t.done?sameDay(t.doneAt):sameDay(t.last)).length,left=tasks.filter(t=>!t.done&&(late(t)||t.due===today())).length;return{did,left,all:did+left}};
function hero(){
  const h=new Date().getHours();$('hero').dataset.t=h<5||h>=20?'night':h<10?'morning':h<17?'day':'evening';
  setText($('hi'),h<5||h>=17?'Good evening':h<12?'Good morning':'Good afternoon');
  const p=progress(),el=$('prog');el.hidden=!p.all;
  setText(el.children[0],p.left?`${p.did} of ${p.all} done today`:'All done for today');el.children[1].children[0].style.width=(p.all?p.did/p.all*100:0)+'%';
}
// Small celebration when something is finished
const calm=matchMedia('(prefers-reduced-motion:reduce)');
function burst(el,n){
  if(calm.matches||!el?.animate)return;
  const r=el.getBoundingClientRect(),x=r.left+r.width/2,y=r.top+r.height/2,C=['#3d5af1','#ffc64a','#ff6f61','#22b8a0','#d6488c'];
  for(let i=0;i<n;i++){
    const s=document.createElement('span'),a=Math.random()*Math.PI*2,d=(n>20?90:34)+Math.random()*(n>20?170:46);
    s.className='bit';s.style.cssText=`left:${x}px;top:${y}px;background:${C[i%5]};border-radius:${i%2?'50%':'2px'}`;document.body.append(s);
    s.animate([{transform:'translate(-50%,-50%) scale(1)',opacity:1},{transform:`translate(${Math.cos(a)*d}px,${Math.sin(a)*d+(n>20?120:26)}px) rotate(${Math.random()*540}deg) scale(.4)`,opacity:0}],{duration:(n>20?1100:650)+Math.random()*300,easing:'cubic-bezier(.15,.7,.4,1)'}).onfinish=()=>s.remove();
  }
}

const navs=new Map();
function navBtn(k,name,icon,count){
  let b=navs.get(k);
  if(!b){b=document.createElement('button');b.type='button';b.innerHTML=icon+'<span></span><b></b>';if(k.startsWith('list:'))b.firstChild.style.background=hue(name);b.onclick=()=>{sel=k;render()};navs.set(k,b)}
  if(k.startsWith('list:'))setText(b.children[0],[...name][0].toUpperCase());setText(b.children[1],name);setText(b.children[2],count?String(count):'');b.title=name;b.setAttribute('aria-label',count?`${name}, ${count}`:name);b.classList.toggle('alert',k==='late'&&count>0);b.setAttribute('aria-pressed',sel===k);return b;
}

function render(){
  const active=document.activeElement,now=today(),open=tasks.filter(t=>!t.done),q=$('q').value.trim().toLowerCase();
  const names=[...new Set(tasks.map(t=>t.list).filter(Boolean))].sort((a,b)=>a.localeCompare(b));
  if(loaded&&sel.startsWith('list:')&&!names.includes(sel.slice(5)))sel='all';
  if(sel.startsWith('day:')&&!(sel.slice(4)>=now&&gap(now,sel.slice(4))<7))sel='all';
  place($('views'),V.map(([k,n])=>navBtn(k,n,ico(k),k==='done'?0:tasks.filter(t=>inSel(t,k)).length)));
  place($('mine'),names.map(n=>navBtn('list:'+n,n,'<i></i>',tasks.filter(t=>inSel(t,'list:'+n)).length)));
  $('lh').hidden=!names.length;
  const sig=JSON.stringify(names);if($('lists').dataset.s!==sig){$('lists').dataset.s=sig;$('lists').replaceChildren(...names.map(n=>new Option(n,n)))}
  const wk=$('week');
  if(!wk.children.length)for(let i=0;i<7;i++){const b=document.createElement('button');b.type='button';b.innerHTML='<span></span><b></b><i></i>';b.onclick=()=>{const k='day:'+b.dataset.k;sel=sel===k?'all':k;render()};wk.append(b)}
  [...wk.children].forEach((b,i)=>{const d=plus(now,i),c=open.filter(t=>t.due===d&&!late(t)).length;b.dataset.k=d;
    b.classList.toggle('now',!i);b.setAttribute('aria-pressed',sel==='day:'+d);b.setAttribute('aria-label',`${fmt(d,{weekday:'long',day:'numeric',month:'long'})}, ${c} task${c===1?'':'s'}`);
    setText(b.children[0],i?fmt(d,{weekday:'short'}):'Today');setText(b.children[1],String(at(d).getDate()));
    if(b.children[2].children.length!==Math.min(c,4))b.children[2].innerHTML='<u></u>'.repeat(Math.min(c,4))});
  const title=sel.startsWith('list:')?sel.slice(5):sel.startsWith('day:')?(sel.slice(4)===now?'Today':fmt(sel.slice(4),{weekday:'long',day:'numeric',month:'long'})):V.find(v=>v[0]===sel)[1];
  setText($('h'),q?'Search results':title);
  hero();
  if(!loaded)return;
  const lateN=open.filter(late).length,td=open.filter(t=>t.due===now&&!late(t)).length;
  setText($('sum'),fmt(now,{weekday:'long',day:'numeric',month:'long'})+(open.length?'. '+([td&&`${td} due today`,lateN&&`${lateN} overdue`].filter(Boolean).join(', ')||'Nothing due today'):''));
  // Search looks through everything, whichever view is open
  const seen=tasks.filter(t=>q?(t.title+' '+t.notes+' '+t.list).toLowerCase().includes(q):inSel(t,sel)),op=seen.filter(t=>!t.done).sort(order),dn=seen.filter(t=>t.done).sort((a,b)=>b.doneAt-a.doneAt);
  G.forEach(([k])=>{const s=$('g-'+k),x=op.filter(t=>group(t)===k);s.hidden=!x.length;setText(s.querySelector('h2 span'),String(x.length));place(s.querySelector('ul'),x.map(row))});
  const dd=$('g-done');dd.hidden=!dn.length;setText(dd.querySelector('h2 span'),String(dn.length));place(dd.querySelector('ul'),dn.slice(0,100).map(row));
  $('clear').hidden=!!q||sel!=='done';
  const ids=new Set(tasks.map(t=>t.id));for(const k of rows.keys())if(!ids.has(k))rows.delete(k);
  $('empty').hidden=!!seen.length;
  const[a,b]=q?['No matches','Try a different word.']:!tasks.length?['Let’s add your first task','Press Add task, type what you need to do, and pick a deadline if it has one.']:sel==='done'?['Nothing completed yet','Tasks you tick off will show up here.']:sel==='late'?['Nothing overdue','You’re up to date.']:sel==='all'?['All done','You’ve finished everything on your list.']:['Nothing here','No tasks to show in this view.'];
  setText($('empty').children[1],a);setText($('empty').children[2],b);
  if(active&&active!==document.body&&document.activeElement!==active&&!$('dlg').open){
    if(active.isConnected&&active.offsetParent)active.focus({preventScroll:true});
    else if(after?.isConnected&&after.offsetParent)after.focus({preventScroll:true});
  }
}
// Saving: one write at a time per task, one retry if the connection blips
function write(id,fn){
  const go=async()=>{try{await fn(db.collection('tasks').doc(id))}catch(e){
    if(e?.code!=='unavailable')throw e;
    await new Promise(r=>setTimeout(r,600+Math.random()*900));await fn(db.collection('tasks').doc(id))}};
  const p=(chain.get(id)||Promise.resolve()).then(go);
  const quiet=p.catch(()=>{});chain.set(id,quiet);
  quiet.then(()=>{if(chain.get(id)===quiet)chain.delete(id)});
  return p.then(()=>true,e=>{toast(e?.code==='quota_exceeded'?'Storage is full. Delete some done tasks and try again.':'That didn’t save. Check your connection and try again.');return false});
}
const put=t=>write(t.id,r=>r.set(body(t)));
const patch=(id,d)=>write(id,r=>r.update(d));
const drop=id=>write(id,r=>r.delete());

let tt;
// The toast can offer an Undo, a link, or neither
function toast(s,undo,link){
  const el=$('toast'),[t,a,b]=el.children;clearTimeout(tt);
  t.textContent=s;b.hidden=!undo;b.onclick=()=>{el.hidden=true;undo?.()};
  a.hidden=!link;if(link){a.href=link.href;a.textContent=link.text}
  el.hidden=true;void el.offsetWidth;el.hidden=false;tt=setTimeout(()=>el.hidden=true,link?12000:8000);
}
const find=id=>tasks.find(t=>t.id===id);

const busy=new Set();
async function toggle(id){
  const t=find(id);if(!t||!db||busy.has(id))return;
  const li=rows.get(id)?.li,n=li?.nextElementSibling||li?.previousElementSibling;after=n?.querySelector('.tick')||null;
  if(t.done){patch(id,{done:false,doneAt:0});return}
  busy.add(id);quiet(id);
  if(li?.isConnected){li.classList.add('going');burst(li.querySelector('.tick'),14);if(!calm.matches)await new Promise(r=>setTimeout(r,420))}
  const d=t.rep?nextDue(t):'',ok=await patch(id,t.rep?{due:d,last:Date.now()}:{done:true,doneAt:Date.now()});
  li?.classList.remove('going');busy.delete(id);if(!ok)return;
  const p=progress(),all=!p.left&&p.did>1&&(late(t)||t.due===today());
  if(all)burst($('hero'),60);
  toast(t.rep?`Done. Next one is due ${short(d)}.`:all?'That’s everything for today. Nice work!':'Task done.',()=>patch(id,t.rep?{due:t.due,last:t.last}:{done:false,doneAt:0}));
}

// Alarms: every few seconds, ring any whose moment has come. What already rang is remembered on this device
const heard=()=>{try{return JSON.parse(localStorage.getItem('task-heard'))||{}}catch{return memory}};let memory={};
const hear=o=>{memory=o;try{localStorage.setItem('task-heard',JSON.stringify(o))}catch{}};
const alarmAt=t=>{const d=at(t.due),[h,m]=t.time.split(':').map(Number);d.setHours(h,m,0,0);return+d-t.remind*6e4};
const armed=t=>!t.done&&t.remind!==''&&!!t.due&&!!t.time;
const keyOf=t=>[t.due,t.time,t.remind].join('|');
let ringing=[],sound=true;try{sound=localStorage.getItem('task-sound')!=='off'}catch{}
const quiet=id=>{const n=ringing.length;ringing=ringing.filter(x=>x!==id);if(n!==ringing.length)drawAlarm()};
function drawAlarm(){
  const box=$('alarm');ringing=ringing.filter(id=>id==='test'||(find(id)&&!find(id).done));
  if(!ringing.length){box.hidden=true;Alarms.stop();document.title='Task tracker';return}
  const id=ringing[0],t=id==='test'?null:find(id),more=ringing.length-1;
  box.querySelector('strong').textContent=t?t.title:'This is your alarm';
  box.querySelector('p').textContent=(t?dueText(t)||'Due now':'It will look and sound like this')+(more?`, and ${more} more`:'');
  $('a-done').hidden=!t;$('a-snooze').hidden=!t;
  document.title='Alarm: '+(t?t.title:'test');
  ($('dlg').open?$('dlg'):$('bells').open?$('bells'):$('acct').open?$('acct'):document.body).append(box);box.hidden=false;
}
function ringFor(id){if(!ringing.includes(id))ringing.unshift(id);drawAlarm();if(sound)Alarms.ring()}
function checkAlarms(){
  if(!loaded)return;
  const now=Date.now(),log=heard();let changed=false;
  for(const t of tasks){
    if(!armed(t)||busy.has(t.id))continue;
    const k=keyOf(t),was=log[t.id],mine=was?.k===k;
    if(mine?was.z&&now>=was.z:now>=alarmAt(t)&&now-alarmAt(t)<864e5){
      log[t.id]={k};changed=true;ringFor(t.id);
      if(document.hidden||!document.hasFocus())Alarms.popup(t.id,t.title,dueText(t)||'Due now');
    }
  }
  const ids=new Set(tasks.map(t=>t.id));for(const k in log)if(!ids.has(k)){delete log[k];changed=true}
  if(changed)hear(log);
}
$('a-stop').onclick=()=>quiet(ringing[0]);
$('a-done').onclick=()=>toggle(ringing[0]);
$('a-snooze').onclick=()=>{const t=find(ringing[0]);if(!t)return;const log=heard();log[t.id]={k:keyOf(t),z:Date.now()+6e5};hear(log);quiet(t.id);toast('Snoozed for 10 minutes.')};
for(const d of['dlg','bells','acct'])$(d).addEventListener('close',()=>{if($('alarm').parentNode===$(d))document.body.append($('alarm'))});

function bells(){
  const s=Alarms.state();
  setText($('b-state'),{granted:'On. You’ll see alarms even when you’re in another tab',denied:'Blocked. Allow notifications for this site in your browser settings',default:'See alarms even when you’re in another tab',none:'Not available here, but alarms still ring on this page'}[s]);
  $('b-ask').hidden=s!=='default';$('b-sound').checked=sound;
  const log=heard(),next=tasks.filter(armed).map(t=>({t,w:log[t.id]?.k===keyOf(t)?log[t.id].z||0:alarmAt(t)})).filter(x=>x.w>Date.now()).sort((a,b)=>a.w-b.w);
  $('b-next').replaceChildren(...(next.length?next.slice(0,5).map(({t,w})=>{
    const r=document.createElement('div'),i=document.createElement('div'),a=document.createElement('a'),n=document.createElement('strong'),p=document.createElement('p'),d=new Date(w);
    n.textContent=t.title;p.textContent=`${iso(d)===today()?'Today':short(iso(d))} ${p2(d.getHours())}:${p2(d.getMinutes())}`;i.append(n,p);
    a.textContent='Add to Google';a.href=Alarms.google(t);a.target='_blank';a.rel='noopener noreferrer';a.setAttribute('aria-label','Add to Google Calendar: '+t.title);r.className='set';r.append(i,a);return r;
  }):[Object.assign(document.createElement('p'),{className:'none',textContent:'No alarms set. Open a task and choose an alarm.'})]));
}
$('bell').onclick=()=>{bells();$('bells').showModal()};
$('b-no').onclick=()=>$('bells').close();
$('b-ask').onclick=async()=>{await Alarms.ask();bells()};
$('b-sound').onchange=e=>{sound=e.target.checked;try{localStorage.setItem('task-sound',sound?'on':'off')}catch{}if(!sound)Alarms.stop()};
$('b-test').onclick=()=>{ringFor('test');Alarms.popup('test','This is your alarm','It will look like this')};

// One dialog adds and edits
const F=$('edit').elements,E=['title','due','time','pri','rep','remind','list','notes'];
let isNew=false;
const read=()=>Object.fromEntries(E.map(k=>[k,F[k].value]));
const chips=()=>document.querySelectorAll('[data-n]').forEach(b=>b.setAttribute('aria-pressed',F.due.value===(b.dataset.n===''?'':plus(today(),+b.dataset.n))));
// An alarm needs a moment to ring: suggest the next full hour, or 9:00 on a later day
const fill=()=>{
  if(F.remind.value===''||F.time.value&&F.due.value)return;
  const d=new Date(Date.now()+36e5),soon=!F.due.value||F.due.value===today();
  if(F.time.value){F.due.value=today();return}
  F.time.value=soon?p2(d.getHours())+':00':'09:00';if(soon)F.due.value=iso(d);
};
const gcal=()=>{const v=read(),a=$('e-cal');a.hidden=!v.due;if(v.due)a.href=Alarms.google(v)};
$('edit').addEventListener('input',e=>{
  if(e.target===F.remind)fill();
  if(e.target===F.time){if(!F.time.value)F.remind.value='';else if(isNew&&F.remind.value==='')F.remind.value='0'}
  chips();gcal();
});
function show(id,vals,err){
  const t=vals||find(id);if(!t)return;
  isNew=!id;editing=id;E.forEach(k=>F[k].value=String(t[k]??''));chips();gcal();
  $('dlg-h').textContent=isNew?'New task':'Edit task';$('e-go').textContent=isNew?'Add task':'Save changes';$('e-del').hidden=isNew;$('e-err').hidden=!err;
  if(!$('dlg').open)$('dlg').showModal();
  if(isNew)F.title.focus();
}
const edit=id=>show(id);
const fresh=()=>{if(db)show(null,{title:'',due:sel==='today'?today():sel.startsWith('day:')?sel.slice(4):'',time:'',pri:2,rep:'',remind:'',list:sel.startsWith('list:')?sel.slice(5):'',notes:''})};
$('new').onclick=fresh;
addEventListener('keydown',e=>{if(e.key.toLowerCase()==='n'&&!e.ctrlKey&&!e.metaKey&&!e.altKey&&!document.querySelector('dialog[open]')&&!/INPUT|TEXTAREA|SELECT/.test(e.target.tagName)){e.preventDefault();fresh()}});
$('dlg').addEventListener('close',()=>{editing=null;isNew=false});
$('e-no').onclick=()=>$('dlg').close();
document.querySelectorAll('[data-n]').forEach(b=>b.onclick=()=>{F.due.value=b.dataset.n===''?'':plus(today(),+b.dataset.n);if(!F.due.value){F.time.value='';F.remind.value=''}chips();gcal()});
$('edit').onsubmit=async e=>{
  e.preventDefault();const v=read(),id=editing,old=find(id),add=isNew;
  v.title=v.title.trim();if(!v.title||!db){F.title.value=v.title;if(!v.title)F.title.reportValidity();return}
  v.pri=+v.pri;v.list=v.list.trim();if(v.time==='')v.remind='';
  if((v.rep||v.time)&&!v.due)v.due=today();
  if(!old||old.due!==v.due||old.rep!==v.rep)v.anchor=v.due?+v.due.slice(8):0;
  $('dlg').close();
  const ok=add?await put({id:db.collection('tasks').doc().id,...v,done:false,doneAt:0,last:0,created:Date.now()}):await patch(id,v);
  if(ok)toast(add?(v.due?`Added, due ${gap(today(),v.due)===0?'today':gap(today(),v.due)===1?'tomorrow':short(v.due)}.`:'Task added.'):'Changes saved.',null,v.due&&(add||old?.due!==v.due||old?.time!==v.time)?{href:Alarms.google(v),text:'Add to Google Calendar'}:null);
  else if(!$('dlg').open)show(add?null:id,v,true);
};
$('e-del').onclick=async()=>{const t=find(editing);$('dlg').close();if(t&&db&&await drop(t.id))toast('Task deleted.',()=>put(t))};
$('clear').onclick=async()=>{
  const d=tasks.filter(t=>t.done);if(!d.length||!db)return;
  const gone=[];for(const t of d){if(!await drop(t.id))break;gone.push(t)}
  if(gone.length===d.length)toast(`${gone.length} completed task${gone.length===1?'':'s'} deleted.`,async()=>{for(const t of gone)if(!await put(t))break});
};
$('q').oninput=render;

const fail=s=>{dead=s;$('msg').hidden=false;$('msg').textContent=s;if(!loaded)$('sum').textContent='Not connected'};
if(typeof Account!=='undefined')Account.init();
async function start(s){
  if(typeof s?.sel==='string'&&/^(all|today|soon|late|done|list:.+|day:\d{4}-\d\d-\d\d)$/.test(s.sel))sel=s.sel;
  if(s?.q)$('q').value=s.q;
  if(s?.mode&&!mode){mode=s.mode;paint()}
  render();
  if(s?.e)show(s.e.id,s.e.v);
  const slow=setTimeout(()=>fail(loaded?'Can’t reach your saved tasks right now, so this list may be out of date. Still trying…':'Your tasks are taking a while to load. Still trying…'),10000);
  db=await openStore();
  if(!db){clearTimeout(slow);fail(NO_STORE);return}
  if(db.replace)backup();
  $('new').disabled=false;
  db.collection('tasks').onSnapshot(snap=>{
    const live=!snap.metadata.fromCache;
    if(live){clearTimeout(slow);dead='';$('msg').hidden=true}
    if(!live&&!snap.docs.length&&!loaded)return;
    tasks=snap.docs.map(clean);loaded=true;render();lively=true;drawAlarm();checkAlarms();$('bell').lastElementChild.hidden=!tasks.some(armed);
  },()=>{clearTimeout(slow);$('new').disabled=true;db=null;fail('The connection to your saved tasks was lost. Reload the page to carry on.')});
  setInterval(render,60000);setInterval(checkAlarms,5000);
  addEventListener('visibilitychange',()=>{if(!document.hidden){render();checkAlarms()}});
}
// Backup and restore, for the version that keeps tasks in the browser
function backup(){
  $('foot').hidden=false;
  $('save').onclick=()=>{
    const url=URL.createObjectURL(new Blob([JSON.stringify({app:'task-tracker',version:1,tasks},null,2)],{type:'application/json'}));
    const a=document.createElement('a');a.href=url;a.download=`tasks-${today()}.json`;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
  };
  $('load').onclick=()=>$('file').click();
  $('file').onchange=async()=>{
    const f=$('file').files[0];$('file').value='';if(!f)return;
    try{
      if(f.size>5e6)throw 0;
      const got=JSON.parse(await f.text());if(got?.app!=='task-tracker'||!Array.isArray(got.tasks))throw 0;
      const good=got.tasks.filter(t=>t&&typeof t==='object'&&/^[\w-]{1,64}$/.test(t.id)).map(t=>clean({id:t.id,data:()=>t}));
      const before=Object.fromEntries(tasks.map(t=>[t.id,body(t)])),next={...before};good.forEach(t=>next[t.id]=body(t));
      await db.replace(next);toast(`${good.length} task${good.length===1?'':'s'} restored.`,()=>db.replace(before));
    }catch(e){toast(e?.code==='quota_exceeded'?'This browser has no room for that backup.':'That file isn’t a Task tracker backup.')}
  };
}
boot(start,()=>({sel,q:$('q').value,mode,e:$('dlg').open?{id:editing,v:read()}:null}));
}
