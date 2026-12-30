// "Alerts on this phone", on the owner's Bots page: chapters ready, stopped bots, sign-ins, comments, readers and a weekly recap. Sent by Storyvs itself.
(()=>{
const box=$('alertBox');if(!box)return;
const note=t=>{$('alertNote').textContent=t},btn=$('alertBtn'),test=$('alertTest');
const can=()=>'serviceWorker' in navigator&&'PushManager' in window&&'Notification' in window;
const bytes=t=>Uint8Array.from(atob(t.replace(/-/g,'+').replace(/_/g,'/')),c=>c.charCodeAt(0));
let on=false,busy=false;
function show(){btn.textContent=on?'Turn alerts off':'Turn alerts on';btn.classList.toggle('secondary',on);test.hidden=!on}
async function mine(){const r=await navigator.serviceWorker.getRegistration();return r?r.pushManager.getSubscription():null}
async function look(){
 if(!isAdmin)return;
 if(!can()){btn.hidden=true;note('This browser cannot show alerts. Open storyvs.ca in Chrome on your phone.');return}
 const sub=await mine();on=!!sub&&Notification.permission==='granted';show();
 note(on?'Alerts are on for this phone.':Notification.permission==='denied'?'Your phone is blocking alerts from Storyvs. Allow them in the browser’s site settings, then come back.':'Get an alert for ready chapters, stopped bots, sign-ins, new people, comments and new readers, plus your week every Monday morning.');
 // The phone can change its address by itself, so the server is told again.
 if(on)botCall({action:'alert_on',phone:sub.toJSON()}).catch(()=>{});
}
const ask=async(body,why)=>{const {data,msg}=await botCall(body);if(!data)throw new Error(msg||why);return data};
async function run(work){if(busy)return;busy=true;btn.disabled=test.disabled=true;try{await work()}catch(e){note(e.message||'That did not work. Try again.')}finally{busy=false;btn.disabled=test.disabled=false;show()}}
btn.onclick=()=>run(async()=>{
 if(on){const sub=await mine();if(sub){await ask({action:'alert_off',endpoint:sub.endpoint},'Could not turn alerts off.');await sub.unsubscribe()}on=false;note('Alerts are off for this phone.');return}
 if(await Notification.requestPermission()!=='granted')throw new Error('Your phone did not allow alerts, so they are still off.');
 note('Turning alerts on…');
 const {key}=await ask({action:'alert_key'},'Could not reach the server.'),reg=await navigator.serviceWorker.ready;
 const old=await reg.pushManager.getSubscription();if(old)await old.unsubscribe();
 const sub=await reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:bytes(key)});
 try{await ask({action:'alert_on',phone:sub.toJSON()},'Could not save this phone.')}catch(e){await sub.unsubscribe();throw e}
 on=true;await ask({action:'alert_test'},'Alerts are on, but the test did not go out.');note('Alerts are on. A test is on its way to this phone.');
});
test.onclick=()=>run(async()=>{const {sent}=await ask({action:'alert_test'},'The test did not go out.');note(sent?'A test is on its way.':'The test did not go out. Turn alerts off and on again.')});
const goBefore=go;go=function(page,fromBack=false){goBefore(page,fromBack);if(page==='bots')look().catch(()=>{})};
show();if(document.querySelector('.page.active')?.id==='bots')look().catch(()=>{});
})();
