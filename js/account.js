// Sign up, log in and the account window. The Supabase library loads only when it's needed.
const Account=(()=>{
  const $=i=>document.getElementById(i);
  let sb=null,user=null,cloud=null,mode='in',busy=false,leaving=false,half=false,todo='',factor='',state={waiting:0,live:false};
  const session=()=>{try{return JSON.parse(localStorage.getItem(CLOUD.session))}catch{return null}};
  const twoStep=u=>u?.factors?.find(f=>f.status==='verified'&&f.factor_type==='totp')?.id||'';
  const level=token=>{try{return JSON.parse(atob(token.split('.')[1].replace(/-/g,'+').replace(/_/g,'/'))).aal}catch{return''}};
  // Password was right but the authenticator code is still missing
  const needsCode=()=>{const s=session();return!!twoStep(s?.user)&&level(s.access_token)!=='aal2'};
  // A request that hangs counts as offline, so nothing waits forever
  const timed=(u,o={})=>{const c=new AbortController(),t=setTimeout(()=>c.abort(),15000);o.signal?.addEventListener('abort',()=>c.abort());return fetch(u,{...o,signal:c.signal}).finally(()=>clearTimeout(t))};
  // Logins are never read from the address, so a link can't log someone in to another person's account
  const make=auth=>window.supabase.createClient(CLOUD.url,CLOUD.key,{auth:{detectSessionInUrl:false,...auth},global:{fetch:timed}});
  const client=async()=>{
    if(sb)return sb;
    if(!window.supabase)await new Promise((ok,no)=>{const s=document.createElement('script');s.src=CLOUD.lib;s.integrity=CLOUD.hash;s.crossOrigin='anonymous';s.onload=ok;s.onerror=()=>{s.remove();no({offline:true})};document.head.append(s)});
    return sb=make({storageKey:CLOUD.session,persistSession:true,autoRefreshToken:true});
  };
  const device=()=>{try{return readJson(DEVICE,{})}catch{return{}}};
  const plural=n=>`${n} task${n===1?'':'s'}`;
  const note=t=>{try{sessionStorage.setItem('task-note',t)}catch{}};

  // Called once when the page opens: the account's store when signed in, otherwise nothing
  const store=async()=>{
    if(/(access|refresh)_token=/.test(location.hash))history.replaceState(null,'',location.pathname);
    half=needsCode();user=half?null:session()?.user||null;paint();
    if(half){show('code');return null}
    if(!user?.id)return null;
    try{await client()}catch{return null}
    let asking=false;
    const again=()=>{leaving=true;cloud.lock();localStorage.removeItem(CLOUD.session);note('Please log in again.');location.reload()};
    const ended=async()=>{
      if(asking||leaving)return;asking=true;
      const r=await sb.auth.refreshSession().catch(()=>({error:{status:0}}));
      if(r.error?.status>=400&&r.error.status<500)again();else if(!r.error&&needsCode()){leaving=true;cloud.lock();location.reload()}
      asking=false;
    };
    cloud=cloudStore(sb,user.id,s=>{state=s;paint()},ended);
    sb.auth.onAuthStateChange(e=>{if(e==='SIGNED_OUT'&&!leaving)again()});
    // Other devices: a private "something changed" ping, then fetch the new list
    let t=0;sb.channel('tasks:'+user.id,{config:{private:true}}).on('broadcast',{event:'changed'},()=>{clearTimeout(t);t=setTimeout(cloud.sync,250)}).subscribe();
    return cloud;
  };

  const say=(text,bad)=>{const e=$('ac-msg');e.textContent=text||'';e.hidden=!text;e.classList.toggle('warn',!!bad)};
  const explain=e=>{
    const c=e?.code||'',m=e?.message||'';
    if(e?.say)return e.say;
    if(e?.offline||e?.name==='AuthRetryableFetchError'||e?.status===0||/fetch/i.test(m))return'Can’t reach the server. Check your internet and try again.';
    if(c==='invalid_credentials')return mode==='check'?'That’s not your current password.':'That email and password don’t match an account.';
    if(c==='mfa_ip_address_mismatch')return'Your network changed while checking the code. Try again, or switch between Wi-Fi and mobile data.';
    if(c==='mfa_verification_failed'||/invalid totp/i.test(m))return'That code isn’t right. Wait for a new one and try again.';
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
  // Runs one step with the buttons off, and puts any problem in plain words
  const step=async f=>{if(busy)return;say('');work(true);try{await f()}catch(x){say(explain(x),true)}finally{work(false)}};
  const ok=r=>{if(r.error)throw r.error;return r.data};

  // Is this password good enough? The last check asks haveibeenpwned.com whether it has leaked, sending
  // only the first 5 characters of its fingerprint, never the password. If it can't be reached, carry on.
  const strong=async(p,email)=>{
    const low=p.toLowerCase(),name=email.split('@')[0].toLowerCase();
    if(p.length<10)throw{say:'Use at least 10 characters for your password.'};
    if(new TextEncoder().encode(p).length>72)throw{say:'That password is too long. Use up to 72 characters.'};
    if(name.length>3&&low.includes(name))throw{say:'Don’t use your email address in your password.'};
    if(new Set(low).size<5)throw{say:'That password is too easy to guess. Mix in different characters.'};
    let list='';const h=[...new Uint8Array(await crypto.subtle.digest('SHA-1',new TextEncoder().encode(p)))].map(b=>b.toString(16).padStart(2,'0')).join('').toUpperCase();
    try{const c=new AbortController(),t=setTimeout(()=>c.abort(),4000),r=await fetch('https://api.pwnedpasswords.com/range/'+h.slice(0,5),{signal:c.signal,credentials:'omit'});if(r.ok)list=await r.text();clearTimeout(t)}catch{}
    if(list.split('\n').some(l=>{const[s,n]=l.trim().split(':');return s===h.slice(5)&&+n>0}))throw{say:'That password has appeared in a data leak, so it isn’t safe to use. Choose a different one.'};
  };
  // Some networks switch address between two requests, which the server refuses, so try again a few times
  const second=async(c,factorId,digits)=>{for(let n=0;;n++){const r=await c.auth.mfa.challengeAndVerify({factorId,code:digits});if(r.error?.code!=='mfa_ip_address_mismatch'||n>5)return ok(r)}};
  const code=i=>$(i).value.replace(/\s/g,'');

  // The header button and the note under the list
  function paint(){
    const b=$('me');b.hidden=false;b.classList.toggle('on',!!user);
    b.children[1].textContent=user?(user.email||'?')[0].toUpperCase():'Log in';
    b.setAttribute('aria-label',user?`Account: ${user.email}`:'Log in or sign up');
    $('foot-t').textContent=user?(state.waiting?`${state.waiting} change${state.waiting===1?' is':'s are'} waiting for internet. They’ll be saved to your account when you’re back online.`:'Your tasks are saved to your account and show up on every device you log in on.')
      :'Your tasks are saved in this browser, on this device only. Create an account to see them everywhere.';
    if($('acct').open&&mode==='me')$('ac-state').textContent=state.waiting?`${state.waiting} waiting for internet`:state.live?'Everything is saved':'Connecting…';
  }
  const PARTS={in:'ac-form',up:'ac-form',code:'ac-code',move:'ac-move',me:'ac-me',check:'ac-check',qr:'ac-qr'};
  const wipe=()=>$('acct').querySelectorAll('input:not([type=email])').forEach(i=>{i.value=''});
  function show(m){
    mode=m;say('');if(m!=='in'&&m!=='up')wipe();
    $('ac-h').textContent={in:'Log in',up:'Create your account',code:'Enter your code',move:'Bring your tasks along?',me:'Your account',check:'Confirm it’s you',qr:'Set up two-step login'}[m];
    for(const id of new Set(Object.values(PARTS)))$(id).hidden=id!==PARTS[m];
    if(m==='in'||m==='up'){
      $('ac-tabs').querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',b.dataset.a===m));
      $('ac-go').textContent=m==='in'?'Log in':'Create account';$('ac-pass').autocomplete=m==='in'?'current-password':'new-password';
      $('ac-hint').hidden=m==='in';
    }
    if(m==='move'){const n=Object.keys(device()).length;$('ac-n').textContent=`You have ${plural(n)} saved on this device. Move ${n===1?'it':'them'} into your account so ${n===1?'it shows':'they show'} up everywhere?`}
    if(m==='me'){
      const on=!!twoStep(session()?.user);
      $('ac-email').textContent=user.email||'';$('ac-out').textContent='Log out';delete $('ac-out').dataset.sure;
      $('ac-two').textContent=on?'On. Logging in needs a code from your phone':'Ask for a code from your phone when logging in';$('ac-twob').textContent=on?'Turn off':'Turn on';$('ac-twob').dataset.to=on?'off':'on';
    }
    if(m==='check'){
      const pw=todo==='password',f=twoStep(session()?.user);
      $('ck-why').textContent={password:'Enter your current password, then your new one.',on:'Enter your password to set up two-step login.',off:'Enter your password and a code to turn off two-step login.',delete:'This deletes your account and every task in it. It can’t be undone.'}[todo];
      $('ck-codel').hidden=!f;$('ck-code').required=!!f;$('ck-newl').hidden=!pw;$('ck-new').required=pw;
      $('ck-go').textContent={password:'Change password',on:'Continue',off:'Turn off',delete:'Delete my account'}[todo];
    }
    if(!$('acct').open)$('acct').showModal();
    paint();const first={in:'ac-mail',up:'ac-mail',code:'cd-code',check:'ck-pass',qr:'qr-code'}[m];if(first)$(first).focus();
  }
  const enter=()=>{leaving=true;location.reload()};
  const signedIn=()=>Object.keys(device()).length?show('move'):enter();
  // Checks the password (and code) in a separate, throwaway login that is never saved
  const prove=async()=>{
    const t=make({storageKey:'task-check',persistSession:false,autoRefreshToken:false});
    const d=ok(await t.auth.signInWithPassword({email:user.email,password:$('ck-pass').value})),f=twoStep(d.user);
    try{if(f)await second(t,f,code('ck-code'))}catch(x){t.auth.signOut({scope:'local'}).catch(()=>{});throw x}
    return t;
  };
  const leave=async scope=>{leaving=true;cloud?.forget();try{await sb.auth.signOut({scope})}catch{}localStorage.removeItem(CLOUD.session);location.reload()};
  // Warn once if something hasn't reached the account yet
  const unsent=async b=>{
    await cloud?.sync();const n=cloud?.waiting()||0;if(!n||b.dataset.sure)return false;
    b.dataset.sure=1;b.textContent='Log out anyway';say(`${n} change${n===1?' hasn’t':'s haven’t'} reached your account yet and will be lost if you log out now.`,true);return true;
  };

  function init(){
    paint();
    $('me').onclick=()=>show(user?'me':half?'code':'in');
    $('ac-x').onclick=()=>$('acct').close();
    // Leaving the "bring your tasks" step still opens the account
    $('acct').addEventListener('close',()=>{wipe();$('qr-img').removeAttribute('src');$('qr-key').textContent='';if(mode==='move')enter()});
    $('ac-tabs').onclick=e=>{const a=e.target.closest('[data-a]')?.dataset.a;if(a&&!busy)show(a)};
    $('ac-see').onclick=()=>{const p=$('ac-pass'),on=p.type==='password';p.type=on?'text':'password';$('ac-see').textContent=on?'Hide':'Show';$('ac-see').setAttribute('aria-label',on?'Hide password':'Show password')};
    $('ac-form').onsubmit=e=>{e.preventDefault();step(async()=>{
      const email=$('ac-mail').value.trim(),password=$('ac-pass').value;
      if(mode==='up')await strong(password,email);
      const c=await client(),d=ok(mode==='in'?await c.auth.signInWithPassword({email,password}):await c.auth.signUp({email,password}));
      if(d.session){if(twoStep(d.user)){half=true;show('code')}else{user=d.user;signedIn()}}
      else if(d.user?.identities?.length===0)throw{code:'user_already_exists'};
      else say('Almost there. Open the link we emailed to '+email+', then log in here.');
    })};
    $('ac-code').onsubmit=e=>{e.preventDefault();step(async()=>{
      const c=await client();await second(c,twoStep(session()?.user),code('cd-code'));
      half=false;user=session().user;signedIn();
    })};
    $('cd-other').onclick=()=>step(async()=>{const c=await client();await c.auth.signOut({scope:'local'}).catch(()=>{});localStorage.removeItem(CLOUD.session);half=false;show('in')});
    $('ac-yes').onclick=()=>step(async()=>{
      const rows=Object.entries(device()).map(([id,data])=>({user_id:user.id,id,data}));
      for(let i=0;i<rows.length;i+=200)ok(await sb.from('tasks').upsert(rows.slice(i,i+200),{onConflict:'user_id,id'}));
      localStorage.removeItem(DEVICE);enter();
    });
    $('ac-no').onclick=enter;
    $('ac-out').onclick=()=>step(async()=>{if(!await unsent($('ac-out')))await leave('local')});
    $('ac-all').onclick=()=>step(async()=>{if(!await unsent($('ac-out')))await leave('global')});
    $('ac-me').querySelectorAll('[data-do]').forEach(b=>b.onclick=()=>{todo=b.dataset.do;show('check')});
    $('ac-twob').onclick=()=>{todo=$('ac-twob').dataset.to;show('check')};
    $('ck-back').onclick=()=>show('me');
    $('ac-check').onsubmit=e=>{e.preventDefault();step(async()=>{
      const next=$('ck-new').value;if(todo==='password')await strong(next,user.email);
      const t=await prove();
      if(todo==='delete'){ok(await t.rpc('delete_my_account'));await leave('local');return}
      await t.auth.signOut({scope:'local'}).catch(()=>{});
      if(todo==='password'){ok(await sb.auth.updateUser({password:next}));await sb.auth.signOut({scope:'others'});show('me');say('Password changed. Your other devices have been logged out.')}
      if(todo==='off'){ok(await sb.auth.mfa.unenroll({factorId:twoStep(session()?.user)}));await sb.auth.refreshSession();show('me');say('Two-step login is off.')}
      if(todo==='on'){
        // Clear any set-up that was started but never finished
        for(const f of ok(await sb.auth.mfa.listFactors()).all)if(f.status!=='verified')await sb.auth.mfa.unenroll({factorId:f.id});
        const d=ok(await sb.auth.mfa.enroll({factorType:'totp',issuer:'Task tracker',friendlyName:'Authenticator app'}));
        factor=d.id;show('qr');$('qr-img').src=d.totp.qr_code;$('qr-key').textContent=d.totp.secret.match(/.{1,4}/g).join(' ');
      }
    })};
    $('ac-qr').onsubmit=e=>{e.preventDefault();step(async()=>{
      await second(sb,factor,code('qr-code'));await sb.auth.refreshSession();
      $('qr-img').removeAttribute('src');$('qr-key').textContent='';show('me');say('Two-step login is on. Your other devices need to log in again.');
    })};
    try{const n=sessionStorage.getItem('task-note');if(n){sessionStorage.removeItem('task-note');show('in');say(n)}}catch{}
  }
  return{init,store};
})();
