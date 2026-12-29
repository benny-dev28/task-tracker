// Alarm sound, pop-up notifications and Google Calendar links. app.js decides when an alarm is due.
const Alarms=(()=>{
  let ac=null,loop=0;
  // Browsers only allow sound after the first tap or key press
  const wake=()=>{try{ac=ac||new(window.AudioContext||window.webkitAudioContext)();if(ac.state==='suspended')ac.resume()}catch{}};
  for(const e of['pointerdown','keydown'])addEventListener(e,wake,true);
  const chime=()=>{
    if(!ac||ac.state!=='running')return false;
    [659.3,784,987.8,1318.5].forEach((f,i)=>{
      const o=ac.createOscillator(),g=ac.createGain(),t=ac.currentTime+i*.17;
      o.type='triangle';o.frequency.value=f;o.connect(g).connect(ac.destination);
      g.gain.setValueAtTime(.0001,t);g.gain.exponentialRampToValueAtTime(.32,t+.02);g.gain.exponentialRampToValueAtTime(.0001,t+.7);
      o.start(t);o.stop(t+.75);
    });
    return true;
  };
  const stop=()=>{clearInterval(loop);loop=0};
  const ring=()=>{stop();chime();let n=0;loop=setInterval(()=>{if(++n>18)stop();else chime()},2200)};
  // Pop-ups need a normal browser tab: pages shown inside another site can't use them
  const can='Notification'in window&&isSecureContext&&window.top===window.self;
  const state=()=>can?Notification.permission:'none';
  const ask=async()=>{if(can)try{await Notification.requestPermission()}catch{}return state()};
  const popup=async(id,title,text)=>{
    if(state()!=='granted')return;
    const o={body:text,icon:'icons/icon-192.png',tag:'task-'+id,requireInteraction:true};
    try{const r=await navigator.serviceWorker?.getRegistration();if(r)await r.showNotification(title,o);else{const n=new Notification(title,o);n.onclick=()=>{focus();n.close()}}}catch{}
  };
  // Opens Google Calendar with the task filled in; the person presses Save there
  const google=t=>{
    const p=n=>String(n).padStart(2,'0'),day=d=>`${d.getFullYear()}${p(d.getMonth()+1)}${p(d.getDate())}`,full=d=>`${day(d)}T${p(d.getHours())}${p(d.getMinutes())}00`;
    const[y,m,d]=t.due.split('-').map(Number),[h,i]=(t.time||'0:0').split(':').map(Number),a=new Date(y,m-1,d,h,i),q=new URLSearchParams({action:'TEMPLATE',text:t.title||'Task'});
    if(t.time){q.set('dates',`${full(a)}/${full(new Date(+a+18e5))}`);const z=Intl.DateTimeFormat().resolvedOptions().timeZone;if(z)q.set('ctz',z)}
    else q.set('dates',`${day(a)}/${day(new Date(y,m-1,d+1))}`);
    const notes=[t.notes&&t.notes.slice(0,1000),t.list&&'List: '+t.list].filter(Boolean).join('\n');if(notes)q.set('details',notes);
    if(t.rep)q.set('recur','RRULE:FREQ='+{day:'DAILY',week:'WEEKLY',month:'MONTHLY'}[t.rep]);
    return'https://calendar.google.com/calendar/render?'+q;
  };
  return{ring,stop,state,ask,popup,google,ready:()=>!!ac&&ac.state==='running'};
})();
