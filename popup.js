// پنل فارسی نسخه ۲ — مدیریت تنظیمات و مجوز واقعی دامنه‌ها
(async()=>{
 const $=id=>document.getElementById(id);
 const status=$('status');
 const defaults={menu:true,auto:false,rtlMenu:true,rtlGlobal:false,rtlSites:{},enabledSites:{}};
 const config=await chrome.storage.local.get(defaults);
 const [tab]=await chrome.tabs.query({active:true,currentWindow:true});
 let host='',origin='';
 try{const u=new URL(tab.url);if(['http:','https:'].includes(u.protocol)){host=u.hostname;origin=u.protocol+'//'+host+'/*';}}catch{}
 $('host').textContent=host?'سایت فعلی: '+host:'این صفحه از تغییر RTL پشتیبانی نمی‌کند.';
 function notice(message){status.textContent=message;}
 async function save(key,value){await chrome.storage.local.set({[key]:value});}
 // دریافت فرمان از content script؛ اگر این تب قبل از ثبت مجوز باز بوده، تزریق می‌کنیم.
 async function send(type){
  await chrome.scripting.executeScript({target:{tabId:tab.id},files:['rtl.js']});
  return chrome.tabs.sendMessage(tab.id,{type});
 }
 async function refreshStatus(){
  if(!host)return;
  try{
   const r=await send('rtl-status');
   notice(r.error||('RTL این صفحه: '+(r.enabled?'روشن':'خاموش')+(r.manual!==null?' (دستی)':'')));
  }catch{notice('برای اعمال تنظیمات، صفحه را رفرش کن.');}
 }
 async function renderSites(){
  const {enabledSites={}}=await chrome.storage.local.get({enabledSites:{}});
  const list=$('sites');list.replaceChildren();
  const hosts=Object.keys(enabledSites).filter(h=>enabledSites[h]).sort();
  if(!hosts.length){const li=document.createElement('li');li.textContent='هنوز سایتی اضافه نشده.';list.append(li);}
  for(const domain of hosts){
   const li=document.createElement('li'),span=document.createElement('span'),btn=document.createElement('button');
   span.textContent=domain;btn.textContent='حذف';
   btn.onclick=async()=>{await removeSite(domain);await renderSites();await updateCurrent();};
   li.append(span,btn);list.append(li);
  }
 }
 async function updateCurrent(){
  const allowed=!!host&&await chrome.permissions.contains({origins:[origin]});
  $('grant').disabled=!host||allowed;$('revoke').disabled=!host||!allowed;
  $('manual').disabled=!host;$('clear').disabled=!host;$('clearSelection').disabled=!host;
  $('site').disabled=!host||!allowed;
  if(host)await refreshStatus();
 }
 async function removeSite(domain){
  // حذف واقعی مجوز هر دو پروتکل برای این دامنه
  const patterns=['http://'+domain+'/*','https://'+domain+'/*'];
  await chrome.permissions.remove({origins:patterns});
  const {enabledSites={},rtlSites={}}=await chrome.storage.local.get({enabledSites:{},rtlSites:{}});
  delete enabledSites[domain];delete rtlSites[domain];
  await chrome.storage.local.set({enabledSites,rtlSites});
  notice('دسترسی '+domain+' حذف شد؛ تب‌های باز را رفرش کن.');
 }
 for(const key of ['menu','auto','rtlMenu','rtlGlobal']){
  $(key).checked=config[key];
  $(key).onchange=async()=>{try{await save(key,$(key).checked);await refreshStatus();}catch(e){notice(e.message);}};
 }
 $('site').value=host&&Object.hasOwn(config.rtlSites,host)?(config.rtlSites[host]?'on':'off'):'default';
 $('site').onchange=async()=>{
  const {rtlSites={}}=await chrome.storage.local.get({rtlSites:{}});
  if($('site').value==='default')delete rtlSites[host];else rtlSites[host]=$('site').value==='on';
  await save('rtlSites',rtlSites);await send('rtl-reset');await refreshStatus();
 };
 $('grant').onclick=async()=>{
  try{
   // درخواست دسترسی فقط پس از کلیک مستقیم کاربر
   const ok=await chrome.permissions.request({origins:['http://'+host+'/*','https://'+host+'/*']});
   if(!ok){notice('مجوز توسط کاربر تأیید نشد.');return;}
   const {enabledSites={}}=await chrome.storage.local.get({enabledSites:{}});
   enabledSites[host]=true;await save('enabledSites',enabledSites);
   await renderSites();await updateCurrent();notice('دسترسی ثبت شد. برای اجرای خودکار صفحه را رفرش کن.');
  }catch(e){notice('خطای مجوز: '+e.message);}
 };
 $('revoke').onclick=async()=>{await removeSite(host);await renderSites();await updateCurrent();};
 for(const [id,type] of [['manual','rtl-toggle'],['clear','rtl-reset'],['clearSelection','rtl-clear-selection']]){
  $(id).onclick=async()=>{try{const r=await send(type);notice(r.error||'انجام شد.');}catch(e){notice('عملیات انجام نشد: '+e.message);}};
 }
 await renderSites();await updateCurrent();
})().catch(console.error);