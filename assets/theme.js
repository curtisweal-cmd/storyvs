// The Theme button in the menu: four colours for the app. Kept on this device.
(()=>{
const LIST=[['midnight','Midnight','#16213f'],['ember','Ember','#8a3419'],['forest','Forest','#285540'],['plum','Plum','#63398a']],box=document.getElementById('setBox_theme');
const now=()=>{try{const v=localStorage.getItem('sv_theme');return LIST.some(x=>x[0]===v)?v:'midnight'}catch(e){return 'midnight'}};
function paint(v=now()){document.documentElement.dataset.themeSv=v;box.querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',b.dataset.theme===v))}
box.innerHTML='<div class="th-pick">'+LIST.map(([k,n,c])=>'<button type="button" data-theme="'+k+'"><i style="background:'+c+'"></i>'+n+'</button>').join('')+'</div>';
box.addEventListener('click',e=>{const b=e.target.closest('[data-theme]');if(!b)return;try{localStorage.setItem('sv_theme',b.dataset.theme)}catch(err){showToast('Could not save on this device.')}paint(b.dataset.theme)});
paint()})();
