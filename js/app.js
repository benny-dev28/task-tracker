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

let db=null,tasks=[],loaded=false,dead='',editing=null,after=null;
const rows=new Map(),chain=new Map();

// Any stored document becomes a safe, complete task
const clean=s=>{const t=s.data();return{id:s.id,title:str(t.title)||'Untitled',due:isDate(t.due)?t.due:'',time:/^\d\d:\d\d$/.test(t.time)?t.time:'',pri:[1,2,3].includes(+t.pri)?+t.pri:2,list:str(t.list),notes:str(t.notes),rep:['day','week','month'].includes(t.rep)?t.rep:'',anchor:+t.anchor||0,done:!!t.done,doneAt:+t.doneAt||0,created:+t.created||0}};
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
    r={li,tick,open,due,key:''};rows.set(t.id,r);
    tick.onclick=()=>toggle(t.id);open.onclick=()=>edit(t.id);
  }
  const txt=t.done?(t.doneAt?'Done '+short(iso(new Date(t.doneAt))):''):dueText(t),hot=!t.done&&late(t),key=JSON.stringify([t,txt,hot]);
  if(key!==r.key){
    r.key=key;r.li.className=t.done?'done':'';
    r.tick.setAttribute('aria-label',(t.done?'Mark not done: ':'Mark done: ')+t.title);
    r.open.children[0].textContent=t.title;
    const m=r.open.children[1];m.textContent='';
    if(t.pri===1&&!t.done){const e=document.createElement('em');e.textContent='High priority';m.append(e)}
    const bits=[t.pri===3?'Low priority':'',t.list,t.rep?{day:'Every day',week:'Every week',month:'Every month'}[t.rep]:'',t.notes.replace(/\s+/g,' ').slice(0,90)].filter(Boolean).join(' · ');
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
const HUES=['#3d5af1','#e8833a','#1f9e8f','#d6488c','#8a63d2','#c79a12'];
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

const navs=new Map();
function navBtn(k,name,icon,count){
  let b=navs.get(k);
  if(!b){b=document.createElement('button');b.type='button';b.innerHTML=icon+'<span></span><b></b>';if(k.startsWith('list:'))b.firstChild.style.background=hue(name);b.onclick=()=>{sel=k;render()};navs.set(k,b)}
  setText(b.children[1],name);setText(b.children[2],count?String(count):'');b.setAttribute('aria-pressed',sel===k);return b;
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
    b.setAttribute('aria-pressed',sel==='day:'+d);b.setAttribute('aria-label',`${fmt(d,{weekday:'long',day:'numeric',month:'long'})}, ${c} task${c===1?'':'s'}`);
    setText(b.children[0],i?fmt(d,{weekday:'short'}):'Today');setText(b.children[1],String(at(d).getDate()));
    if(b.children[2].children.length!==Math.min(c,4))b.children[2].innerHTML='<u></u>'.repeat(Math.min(c,4))});
  const title=sel.startsWith('list:')?sel.slice(5):sel.startsWith('day:')?(sel.slice(4)===now?'Today':fmt(sel.slice(4),{weekday:'long',day:'numeric',month:'long'})):V.find(v=>v[0]===sel)[1];
  setText($('h'),q?'Search results':title);
  if(!loaded)return;
  const lateN=open.filter(late).length,td=open.filter(t=>t.due===now&&!late(t)).length;
  setText($('sum'),fmt(now,{weekday:'long',day:'numeric',month:'long'})+(open.length?' · '+([td&&`${td} due today`,lateN&&`${lateN} overdue`].filter(Boolean).join(', ')||'nothing due today'):''));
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
function toast(s,undo){
  const el=$('toast'),b=el.lastElementChild;clearTimeout(tt);
  el.firstElementChild.textContent=s;b.hidden=!undo;b.onclick=()=>{el.hidden=true;undo?.()};
  el.hidden=false;tt=setTimeout(()=>el.hidden=true,8000);
}
const find=id=>tasks.find(t=>t.id===id);

async function toggle(id){
  const t=find(id);if(!t||!db)return;
  const li=rows.get(id)?.li,n=li?.nextElementSibling||li?.previousElementSibling;after=n?.querySelector('.tick')||null;
  if(t.done){patch(id,{done:false,doneAt:0});return}
  if(t.rep){const d=nextDue(t);if(await patch(id,{due:d}))toast(`Done. Next one is due ${short(d)}.`,()=>patch(id,{due:t.due}));return}
  if(await patch(id,{done:true,doneAt:Date.now()}))toast('Task done.',()=>patch(id,{done:false,doneAt:0}));
}

// One dialog adds and edits
const F=$('edit').elements,E=['title','due','time','pri','rep','list','notes'];
let isNew=false;
const read=()=>Object.fromEntries(E.map(k=>[k,F[k].value]));
const chips=()=>document.querySelectorAll('[data-n]').forEach(b=>b.setAttribute('aria-pressed',F.due.value===(b.dataset.n===''?'':plus(today(),+b.dataset.n))));
function show(id,vals,err){
  const t=vals||find(id);if(!t)return;
  isNew=!id;editing=id;E.forEach(k=>F[k].value=String(t[k]??''));chips();
  $('dlg-h').textContent=isNew?'New task':'Edit task';$('e-go').textContent=isNew?'Add task':'Save changes';$('e-del').hidden=isNew;$('e-err').hidden=!err;
  if(!$('dlg').open)$('dlg').showModal();
  if(isNew)F.title.focus();
}
const edit=id=>show(id);
const fresh=()=>{if(db)show(null,{title:'',due:sel==='today'?today():sel.startsWith('day:')?sel.slice(4):'',time:'',pri:2,rep:'',list:sel.startsWith('list:')?sel.slice(5):'',notes:''})};
$('new').onclick=fresh;
addEventListener('keydown',e=>{if(e.key.toLowerCase()==='n'&&!e.ctrlKey&&!e.metaKey&&!e.altKey&&!$('dlg').open&&!/INPUT|TEXTAREA|SELECT/.test(e.target.tagName)){e.preventDefault();fresh()}});
$('dlg').addEventListener('close',()=>{editing=null;isNew=false});
$('e-no').onclick=()=>$('dlg').close();
F.due.oninput=chips;
document.querySelectorAll('[data-n]').forEach(b=>b.onclick=()=>{F.due.value=b.dataset.n===''?'':plus(today(),+b.dataset.n);if(!F.due.value)F.time.value='';chips()});
$('edit').onsubmit=async e=>{
  e.preventDefault();const v=read(),id=editing,old=find(id),add=isNew;
  v.title=v.title.trim();if(!v.title||!db){F.title.value=v.title;if(!v.title)F.title.reportValidity();return}
  v.pri=+v.pri;v.list=v.list.trim();
  if((v.rep||v.time)&&!v.due)v.due=today();
  if(!old||old.due!==v.due||old.rep!==v.rep)v.anchor=v.due?+v.due.slice(8):0;
  $('dlg').close();
  const ok=add?await put({id:db.collection('tasks').doc().id,...v,done:false,doneAt:0,created:Date.now()}):await patch(id,v);
  if(ok)toast(add?(v.due?`Added, due ${gap(today(),v.due)===0?'today':gap(today(),v.due)===1?'tomorrow':short(v.due)}.`:'Task added.'):'Changes saved.');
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
    tasks=snap.docs.map(clean);loaded=true;render();
  },()=>{clearTimeout(slow);$('new').disabled=true;db=null;fail('The connection to your saved tasks was lost. Reload the page to carry on.')});
  setInterval(render,60000);
  addEventListener('visibilitychange',()=>document.hidden||render());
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
      db.replace(next);toast(`${good.length} task${good.length===1?'':'s'} restored.`,()=>db.replace(before));
    }catch(e){toast(e?.code==='quota_exceeded'?'This browser has no room for that backup.':'That file isn’t a Task tracker backup.')}
  };
}
boot(start,()=>({sel,q:$('q').value,mode,e:$('dlg').open?{id:editing,v:read()}:null}));
}
