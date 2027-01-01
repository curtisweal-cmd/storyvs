// The Owl and Boss Bear can each be switched off, in the menu under Your helpers. Off means gone from every page. Kept on this device.
(()=>{
const HELPERS=[['owl','owlSwitch','The Owl'],['bear','bearSwitch','Boss Bear']];
const off=n=>{try{return localStorage.getItem('sv_'+n+'_off')==='1'}catch(e){return false}};
const paint=()=>{for(const [n,id] of HELPERS){document.body.classList.toggle(n+'-off',off(n));$(id).checked=!off(n)}$('bearSwitchRow').hidden=!(isAdmin===true)};
for(const [n,id,name] of HELPERS)$(id).addEventListener('change',e=>{
 const on=e.target.checked;
 try{if(on)localStorage.removeItem('sv_'+n+'_off');else localStorage.setItem('sv_'+n+'_off','1')}catch(err){showToast('Could not save on this device.')}
 paint();if(document.querySelector('#school.active'))window.svSchool?.draw();
 showToast(name+(on?' is back.':' is switched off.'));
});
// Boss Bear's switch shows for the owner only. Who is logged in can change at any time, so ask each time the menu opens.
$('setRow_helpers').addEventListener('click',paint);
const checkBase=checkAdmin;checkAdmin=async function(...a){try{return await checkBase(...a)}finally{paint()}};
// The Owl's buttons beside the writing tools carry the owl picture, so one rule in handover.css hides them all.
paint();
})();
