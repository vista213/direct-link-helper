// موتور RTL نسخه ۲ — با اجرای مجدد، listener یا observer تکراری نمی‌سازد.
if (!globalThis.__DLH_RTL_V2__) {
 globalThis.__DLH_RTL_V2__ = true;
 const RTL_LETTERS=/[\u0620-\u063f\u0641-\u064a\u066e-\u06d3\u06fa-\u06fc\u0750-\u077f\u08a0-\u08c9]/;
 const BLOCKS='p,h1,h2,h3,h4,h5,h6,li,blockquote,td,th,figcaption,article';
 const SKIP='pre,code,textarea,input,[contenteditable="true"],nav,script,style';
 const GLOBAL='data-dlh-rtl-global',SELECTED='data-dlh-rtl-selected';
 const selected=new Set(),globalMarked=new Set();
 let manual=null,enabled=false,observer=null,scheduled=false;
 const css=document.createElement('style');
 css.textContent='['+GLOBAL+'],['+SELECTED+']{direction:rtl!important;text-align:right!important;unicode-bidi:isolate!important}';
 css.dataset.dlhStyle='2';
 function safe(el){return el instanceof HTMLElement && !el.closest(SKIP) && !/flex|grid/.test(getComputedStyle(el).display);}
 function stopObserver(){if(observer){observer.disconnect();observer=null;}}
 // به‌جای بررسی هر تغییر به‌صورت جداگانه، بررسی‌ها در یک نوبت انجام می‌شوند.
 function queueScan(){if(scheduled)return;scheduled=true;requestAnimationFrame(()=>{scheduled=false;scan();});}
 function scan(){
  if(!enabled)return;
  stopObserver();
  if(!css.isConnected)document.documentElement.append(css);
  const seen=new Set();
  for(const el of document.querySelectorAll(BLOCKS)){
   if(!safe(el)||(el.parentElement&&el.parentElement.closest('['+GLOBAL+']')))continue;
   const text=el.textContent||'';
   if(text.length>20000)continue;
   if(RTL_LETTERS.test(text)){seen.add(el);el.setAttribute(GLOBAL,'');globalMarked.add(el);}
  }
  for(const el of globalMarked)if(!seen.has(el)){el.removeAttribute(GLOBAL);globalMarked.delete(el);}
  observe();
 }
 function observe(){
  if(!enabled||observer)return;
  observer=new MutationObserver(queueScan);
  observer.observe(document.documentElement,{childList:true,subtree:true,characterData:true});
 }
 function clearGlobal(){stopObserver();css.remove();for(const el of globalMarked)el.removeAttribute(GLOBAL);globalMarked.clear();}
 async function refresh(){
  const cfg=await chrome.storage.local.get({rtlGlobal:false,rtlSites:{},enabledSites:{}});
  // اجازه هر دامنه مستقل از سیاست روشن/خاموش RTL است.
  const allowed=cfg.enabledSites[location.hostname]===true;
  enabled=manual !== null ? manual : (allowed && (cfg.rtlSites[location.hostname] ?? cfg.rtlGlobal));
  if(enabled){scan();}
  else {clearGlobal();if(selected.size)document.documentElement.append(css);}
  return {enabled,manual,selected:selected.size,allowed};
 }
 // پاراگراف‌هایی که با انتخاب فعلی تلاقی دارند، تغییر جهت می‌گیرند.
 function toggleSelection(){
  const sel=getSelection();if(!sel||sel.rangeCount===0||sel.isCollapsed)return {error:'ابتدا بخشی از متن را انتخاب کن.'};
  const range=sel.getRangeAt(0),targets=[];
  for(const el of document.querySelectorAll(BLOCKS)){
   if(!safe(el)||el.querySelector(BLOCKS))continue;
   try{if(range.intersectsNode(el))targets.push(el);}catch{}
  }
  if(!targets.length)return {error:'پاراگراف مناسبی در انتخاب پیدا نشد.'};
  if(!css.isConnected)document.documentElement.append(css);
  const allSelected=targets.every(el=>selected.has(el));
  for(const el of targets){
   if(allSelected){selected.delete(el);el.removeAttribute(SELECTED);}
   else {selected.add(el);el.setAttribute(SELECTED,'');}
  }
  if(!enabled&&!selected.size)css.remove();
  return {selected:targets.length,active:!allSelected};
 }
 chrome.storage.onChanged.addListener((changes,area)=>{
  if(area==='local'&&['rtlGlobal','rtlSites','enabledSites'].some(k=>k in changes)){manual=null;refresh().catch(console.error);}
 });
 chrome.runtime.onMessage.addListener((msg,_sender,reply)=>{
  (async()=>{
   if(msg.type==='rtl-selection')return toggleSelection();
   if(msg.type==='rtl-clear-selection'){
    for(const el of selected)el.removeAttribute(SELECTED);selected.clear();
    if(!enabled)css.remove();
    return {ok:true};
   }
   if(msg.type==='rtl-toggle'){const current=await refresh();manual=!current.enabled;}
   if(msg.type==='rtl-reset')manual=null;
   return refresh();
  })().then(reply).catch(e=>reply({error:e.message}));
  return true;
 });
 refresh().catch(console.error);
}