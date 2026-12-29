// Keeps tasks in this browser. app.js only uses openStore(), so a server or
// cloud database could replace this file without changing anything else.
const NO_STORE='This browser is blocking saved data, so tasks can’t be kept. Turn off private browsing or allow site data, then reload.';
const openStore=async()=>{
  const KEY='task-tracker:v1',subs=new Set();
  const load=()=>{const s=localStorage.getItem(KEY);if(!s)return{};const o=JSON.parse(s);return o&&typeof o==='object'&&!Array.isArray(o)?o:{}};
  try{localStorage.setItem(KEY+':test','1');localStorage.removeItem(KEY+':test')}catch{return null}
  // Never overwrite data that can't be read: set a copy aside first
  try{load()}catch{localStorage.setItem(KEY+':damaged',localStorage.getItem(KEY));localStorage.removeItem(KEY)}
  const tell=()=>{const all=load(),snap={metadata:{fromCache:false},docs:Object.entries(all).map(([id,t])=>({id,data:()=>t}))};subs.forEach(f=>f(snap))};
  const save=all=>{try{localStorage.setItem(KEY,JSON.stringify(all))}catch{throw{code:'quota_exceeded'}}tell()};
  addEventListener('storage',e=>{if(e.key===KEY||e.key===null)tell()});
  const newId=()=>Date.now().toString(36)+'-'+[...crypto.getRandomValues(new Uint8Array(8))].map(b=>b.toString(16).padStart(2,'0')).join('');
  const doc=(id=newId())=>({id,
    async set(t){save({...load(),[id]:t})},
    async update(t){const all=load();if(!all[id])throw{code:'invalid_argument'};save({...all,[id]:{...all[id],...t}})},
    async delete(){const all=load();delete all[id];save(all)}});
  return{collection:()=>({doc,onSnapshot(f){subs.add(f);tell()}}),replace:save};
};
const boot=start=>{
  start({});
  if('serviceWorker'in navigator&&isSecureContext)navigator.serviceWorker.register('sw.js').catch(()=>{});
};
