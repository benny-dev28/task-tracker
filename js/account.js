// Sign up, log in and the account window. The Supabase library loads only when it's needed.
const Account=(()=>{
  const $=i=>document.getElementById(i);
  let sb=null,user=null,cloud=null,mode='in',busy=false,leaving=false,state={waiting:0,live:false};
  const saved=()=>{try{return JSON.parse(localStorage.getItem(CLOUD.session))?.user||null}catch{return null}};
  const client=async()=>{
    if(sb)return sb;
    if(!window.supabase)await new Promise((ok,no)=>{const s=document.createElement('script');s.src=CLOUD.lib;s.onload=ok;s.onerror=()=>{s.remove();no({offline:true})};document.head.append(s)});
    // A request that hangs counts as offline, so nothing waits forever
    const timed=(u,o={})=>{const c=new AbortController(),t=setTimeout(()=>c.abort(),15000);o.signal?.addEventListener('abort',()=>c.abort());return fetch(u,{...o,signal:c.signal}).finally(()=>clearTimeout(t))};
    return sb=window.supabase.createClient(CLOUD.url,CLOUD.key,{auth:{storageKey:CLOUD.session,persistSession:true,autoRefreshToken:true,detectSessionInUrl:true},global:{fetch:timed}});
  };
  const device=()=>{try{return readJson(DEVICE,{})}catch{return{}}};
  const plural=n=>`${n} task${n===1?'':'s'}`;

  // Called once when the page opens: the account's store when signed in, otherwise nothing
  const store=async()=>{
    // A confirmation link from an email comes back with the session in the address
    if(!saved()&&/access_token=/.test(location.hash))try{await(await client()).auth.getSession();history.replaceState(null,'',location.pathname)}catch{}
    user=saved();paint();
    if(!user?.id)return null;
    try{await client()}catch{return null}
    cloud=cloudStore(sb,user.id,s=>{state=s;paint()});
    sb.auth.onAuthStateChange((e)=>{
      if(e==='SIGNED_OUT'&&!leaving){try{sessionStorage.setItem('task-note','Please log in again.')}catch{}location.reload()}
    });
    // Other devices: a private "something changed" ping, then fetch the new list
    let t=0;sb.channel('tasks:'+user.id,{config:{private:true}}).on('broadcast',{event:'changed'},()=>{clearTimeout(t);t=setTimeout(cloud.sync,250)}).subscribe();
    return cloud;
  };

  const say=(text,bad)=>{const e=$('ac-msg');e.textContent=text||'';e.hidden=!text;e.classList.toggle('warn',!!bad)};
  const explain=e=>{
    const c=e?.code||'',m=e?.message||'';
    if(e?.offline||e?.name==='AuthRetryableFetchError'||e?.status===0||/fetch/i.test(m))return'Can’t reach the server. Check your internet and try again.';
    if(c==='invalid_credentials')return'That email and password don’t match an account.';
    if(c==='user_already_exists'||c==='email_exists')return'There’s already an account with that email. Log in instead.';
    if(c==='email_not_confirmed')return'Open the link in your confirmation email first, then log in.';
    if(c==='weak_password')return'That password is too easy to guess. Try a longer one.';
    if(c==='same_password')return'That’s already your password. Choose a different one.';
    if(c==='email_address_invalid'||c==='validation_failed')return'Check the email address and try again.';
    if(c==='email_address_not_authorized')return'New sign-ups aren’t open yet. Please try again later.';
    if(c==='signup_disabled'||c==='email_provider_disabled')return'New sign-ups are closed right now.';
    if(/rate_limit/.test(c)||e?.status===429)return'Too many tries. Wait a few minutes and try again.';
    return'Something went wrong. Please try again.';
  };
  const work=on=>{busy=on;$('acct').querySelectorAll('button:not(#ac-x)').forEach(b=>b.disabled=on)};

  // The header button and the note under the list
  function paint(){
    const b=$('me');b.hidden=false;b.classList.toggle('on',!!user);
    b.children[1].textContent=user?(user.email||'?')[0].toUpperCase():'Log in';
    b.setAttribute('aria-label',user?`Account: ${user.email}`:'Log in or sign up');
    $('foot-t').textContent=user?(state.waiting?`${state.waiting} change${state.waiting===1?' is':'s are'} waiting for internet. They’ll be saved to your account when you’re back online.`:'Your tasks are saved to your account and show up on every device you log in on.')
      :'Your tasks are saved in this browser, on this device only. Create an account to see them everywhere.';
    if($('acct').open&&mode==='me')$('ac-state').textContent=state.waiting?`${state.waiting} waiting for internet`:state.live?'Everything is saved':'Connecting…';
  }
  function show(m){
    mode=m;say('');const auth=m==='in'||m==='up';
    $('ac-h').textContent={in:'Log in',up:'Create your account',move:'Bring your tasks along?',me:'Your account'}[m];
    $('ac-form').hidden=!auth;$('ac-move').hidden=m!=='move';$('ac-me').hidden=m!=='me';
    if(auth){
      $('ac-tabs').querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',b.dataset.a===m));
      $('ac-go').textContent=m==='in'?'Log in':'Create account';$('ac-pass').autocomplete=m==='in'?'current-password':'new-password';
      $('ac-hint').hidden=m==='in';
    }
    if(m==='move'){const n=Object.keys(device()).length;$('ac-n').textContent=`You have ${plural(n)} saved on this device. Move ${n===1?'it':'them'} into your account so ${n===1?'it shows':'they show'} up everywhere?`}
    if(m==='me'){$('ac-email').textContent=user.email||'';$('ac-sure').hidden=true;$('ac-new').hidden=true;$('ac-out').textContent='Log out';delete $('ac-out').dataset.sure}
    if(!$('acct').open)$('acct').showModal();
    paint();if(auth)$('ac-mail').focus();
  }
  const enter=()=>{leaving=true;location.reload()};
  const signedIn=()=>Object.keys(device()).length?show('move'):enter();

  function init(){
    paint();
    $('me').onclick=()=>show(user?'me':'in');
    $('ac-x').onclick=()=>$('acct').close();
    // Leaving the "bring your tasks" step still opens the account
    $('acct').addEventListener('close',()=>{$('ac-pass').value='';if(mode==='move')enter()});
    $('ac-tabs').onclick=e=>{const a=e.target.closest('[data-a]')?.dataset.a;if(a&&!busy)show(a)};
    $('ac-see').onclick=()=>{const p=$('ac-pass'),on=p.type==='password';p.type=on?'text':'password';$('ac-see').textContent=on?'Hide':'Show';$('ac-see').setAttribute('aria-label',on?'Hide password':'Show password')};
    $('ac-form').onsubmit=async e=>{
      e.preventDefault();if(busy)return;
      const email=$('ac-mail').value.trim(),password=$('ac-pass').value;
      if(mode==='up'&&password.length<8){say('Use at least 8 characters for your password.',true);return}
      say('');work(true);
      try{
        const c=await client(),r=mode==='in'?await c.auth.signInWithPassword({email,password}):await c.auth.signUp({email,password,options:{emailRedirectTo:location.origin+location.pathname}});
        if(r.error)throw r.error;
        if(r.data.session){user=r.data.user;signedIn()}
        else if(r.data.user?.identities?.length===0)throw{code:'user_already_exists'};
        else{say('Almost there. Open the link we emailed to '+email+', then log in here.')}
      }catch(x){say(explain(x),true)}finally{work(false)}
    };
    $('ac-yes').onclick=async()=>{
      work(true);say('');
      try{
        const all=device(),rows=Object.entries(all).map(([id,data])=>({user_id:user.id,id,data}));
        for(let i=0;i<rows.length;i+=200){const r=await sb.from('tasks').upsert(rows.slice(i,i+200),{onConflict:'user_id,id'});if(r.error)throw r.error}
        localStorage.removeItem(DEVICE);enter();
      }catch(x){say(explain(x),true);work(false)}
    };
    $('ac-no').onclick=enter;
    $('ac-out').onclick=async()=>{
      const b=$('ac-out');work(true);await cloud?.sync();work(false);
      if(cloud?.waiting()&&!b.dataset.sure){b.dataset.sure=1;b.textContent='Log out anyway';say(`${cloud.waiting()} change${cloud.waiting()===1?' hasn’t':'s haven’t'} reached your account yet and will be lost if you log out now.`,true);return}
      leaving=true;cloud?.forget();try{await sb.auth.signOut({scope:'local'})}catch{}localStorage.removeItem(CLOUD.session);location.reload();
    };
    $('ac-change').onclick=()=>{$('ac-new').hidden=!$('ac-new').hidden;if(!$('ac-new').hidden)$('ac-newp').focus()};
    $('ac-new').onsubmit=async e=>{
      e.preventDefault();const p=$('ac-newp').value;if(p.length<8){say('Use at least 8 characters for your password.',true);return}
      work(true);say('');
      try{const r=await sb.auth.updateUser({password:p});if(r.error)throw r.error;$('ac-newp').value='';$('ac-new').hidden=true;say('Password changed.')}catch(x){say(explain(x),true)}finally{work(false)}
    };
    $('ac-del').onclick=()=>{$('ac-sure').hidden=false;$('ac-keep').focus()};
    $('ac-keep').onclick=()=>{$('ac-sure').hidden=true};
    $('ac-gone').onclick=async()=>{
      work(true);say('');
      try{const r=await sb.rpc('delete_my_account');if(r.error)throw r.error;leaving=true;cloud?.forget();try{await sb.auth.signOut({scope:'local'})}catch{}localStorage.removeItem(CLOUD.session);location.reload()}catch(x){say(explain(x),true);work(false)}
    };
    try{const n=sessionStorage.getItem('task-note');if(n){sessionStorage.removeItem('task-note');show('in');say(n)}}catch{}
  }
  return{init,store};
})();
