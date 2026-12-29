// Runs before the page draws, so dark mode never flashes white
{
let m='';try{m=localStorage.getItem('task-mode')}catch{}
document.documentElement.dataset.mode=m==='light'||m==='dark'?m:matchMedia('(prefers-color-scheme:dark)').matches?'dark':'light';
}
