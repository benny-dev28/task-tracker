// Runs before the page draws, so dark mode never flashes white
{
const root=document.documentElement;
let m='';try{m=localStorage.getItem('task-mode')}catch{}
root.dataset.mode=m==='light'||m==='dark'?m:matchMedia('(prefers-color-scheme:dark)').matches?'dark':'light';
// Never run inside another site, where hidden layers could trick people into clicking things
if(top!==self){
  root.style.display='none';
  addEventListener('DOMContentLoaded',()=>{const a=document.createElement('a');a.href=location.origin+location.pathname;a.target='_blank';a.rel='noopener';a.textContent='Open Task tracker';document.body.replaceChildren(a);root.style.display=''});
}
}
