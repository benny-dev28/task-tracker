// Two places to keep tasks, with the same shape so app.js needn't care which:
// this browser (no account) or the person's account (cloudStore).
const NO_STORE='This browser is blocking saved data, so tasks can’t be kept. Turn off private browsing or allow site data, then reload.';
const DEVICE='task-tracker:v1';
const newId=()=>Date.now().toString(36)+'-'+[...crypto.getRandomValues(new Uint8Array(8))].map(b=>b.toString(16).padStart(2,'0')).join('');
const readJson=(key,empty)=>{const s=localStorage.getItem(key);if(!s)return empty;const o=JSON.parse(s);return o&&typeof o==='object'&&!Array.isArray(o)?o:empty};
const writeJson=(key,o)=>{try{localStorage.setItem(key,JSON.stringify(o))}catch{throw{code:'quota_exceeded'}}};
const snapOf=(all,fromCache)=>({metadata:{fromCache},docs:Object.entries(all).map(([id,t])=>({id,data:()=>t}))});

const deviceStore=()=>{
  const subs=new Set(),load=()=>readJson(DEVICE,{});
  // Never overwrite data that can't be read: set a copy aside first
  try{load()}catch{localStorage.setItem(DEVICE+':damaged',localStorage.getItem(DEVICE));localStorage.removeItem(DEVICE)}
  const tell=()=>{const s=snapOf(load(),false);subs.forEach(f=>f(s))};
  const save=all=>{writeJson(DEVICE,all);tell()};
  addEventListener('storage',e=>{if(e.key===DEVICE||e.key===null)tell()});
  const doc=(id=newId())=>({id,
    async set(t){save({...load(),[id]:t})},
    async update(t){const all=load();if(!all[id])throw{code:'invalid_argument'};save({...all,[id]:{...all[id],...t}})},
    async delete(){const all=load();delete all[id];save(all)}});
  return{collection:()=>({doc,onSnapshot(f){subs.add(f);tell()}}),replace:async all=>save(all)};
};

// Account tasks. A copy stays on the device, and changes wait in a queue until they reach
// the account, so the list opens at once and works without internet.
const cloudStore=(sb,uid,onState=()=>{},onEnded=()=>{})=>{
  const KEY='task-cloud:'+uid,subs=new Set(),refused=new Map();let live=false,q=Promise.resolve(),again=0;
  const load=()=>{try{const s=readJson(KEY,{});return{rows:s.rows||{},ops:s.ops||[]}}catch{return{rows:{},ops:[]}}};
  const apply=(rows,op)=>{if(op.type==='delete')delete rows[op.id];else if(op.type==='set')rows[op.id]=op.data;else if(rows[op.id])rows[op.id]={...rows[op.id],...op.data};return rows};
  const view=()=>{const s=load();return s.ops.reduce(apply,{...s.rows})};
  const tell=()=>{const s=snapOf(view(),!live);subs.forEach(f=>f(s));onState({waiting:load().ops.length,live})};
  // One sender at a time, across tabs too, so changes arrive in order
  const turn=f=>navigator.locks?navigator.locks.request('task-sync:'+uid,f):(q=q.then(f,f));
  const send=op=>op.type==='set'?sb.from('tasks').upsert({user_id:uid,id:op.id,data:op.data},{onConflict:'user_id,id'})
    :op.type==='update'?sb.rpc('merge_task',{task_id:op.id,patch:op.data})
    :sb.from('tasks').delete().eq('user_id',uid).eq('id',op.id);
  // The account refused this session (logged out elsewhere, or the second step is missing): keep everything and ask again
  const ended=r=>/session ended|second step needed/.test(r.error?.message||'');
  const later=()=>{clearTimeout(again);again=setTimeout(sync,15000)};
  // True when everything waiting has been dealt with; false when it has to wait for a connection
  const flush=async()=>{
    for(let op;op=load().ops[0];){
      let r;try{r=await send(op)}catch{r={error:{},status:0}}
      if(ended(r)){live=false;onEnded();return false}
      if(r.error&&(!r.status||r.status>=500||[401,408,429].includes(r.status))){live=false;later();return false}
      const s=load();s.ops=s.ops.filter(o=>o.u!==op.u);
      if(r.error||r.data===false)refused.set(op.u,r.error?.code==='54000'?'quota_exceeded':'refused');else apply(s.rows,op);
      writeJson(KEY,s);
    }
    return true;
  };
  const pull=async()=>{
    const rows={};
    for(let from=0;;from+=1000){
      let r;try{r=await sb.from('tasks').select('id,data').eq('user_id',uid).order('id').range(from,from+999)}catch{r={error:{}}}
      if(ended(r)){live=false;onEnded();return}
      if(r.error){live=false;later();return}
      r.data.forEach(t=>rows[t.id]=t.data);if(r.data.length<1000)break;
    }
    const s=load();s.rows=rows;writeJson(KEY,s);live=true;
  };
  const sync=()=>turn(async()=>{if(await flush())await pull();tell()}).catch(()=>{});
  const push=async ops=>{
    const s=load(),mine=ops.map(o=>({...o,u:newId()}));s.ops.push(...mine);writeJson(KEY,s);tell();
    await turn(flush);
    const bad=mine.map(o=>refused.get(o.u)).find(Boolean);mine.forEach(o=>refused.delete(o.u));
    if(bad){sync();tell();throw{code:bad}}
    tell();
  };
  const doc=(id=newId())=>({id,
    async set(data){await push([{type:'set',id,data}])},
    async update(data){if(!view()[id])throw{code:'invalid_argument'};await push([{type:'update',id,data}])},
    async delete(){await push([{type:'delete',id}])}});
  addEventListener('storage',e=>{if(e.key===KEY)tell()});
  addEventListener('online',sync);addEventListener('offline',()=>{live=false;tell()});
  addEventListener('visibilitychange',()=>document.hidden||sync());setInterval(()=>document.hidden||sync(),60000);
  return{sync,waiting:()=>load().ops.length,forget:()=>localStorage.removeItem(KEY),
    // Session over: clear the readable copy, keep only changes that haven't been sent
    lock(){const s=load();if(s.ops.length)writeJson(KEY,{rows:{},ops:s.ops});else localStorage.removeItem(KEY)},
    async replace(next){
      const now=view(),ops=[];
      for(const id in next)if(JSON.stringify(next[id])!==JSON.stringify(now[id]))ops.push({type:'set',id,data:next[id]});
      for(const id in now)if(!(id in next))ops.push({type:'delete',id});
      if(ops.length)await push(ops);
    },
    collection:()=>({doc,onSnapshot(f){subs.add(f);const s=load();if(Object.keys(s.rows).length||s.ops.length)tell();sync()}})};
};

const openStore=async()=>{
  try{localStorage.setItem(DEVICE+':test','1');localStorage.removeItem(DEVICE+':test')}catch{return null}
  return await Account.store()||deviceStore();
};
const boot=start=>{
  start({});
  if('serviceWorker'in navigator&&isSecureContext)navigator.serviceWorker.register('sw.js').catch(()=>{});
};
