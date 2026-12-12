// Direct Link Helper 2.0 — مدیریت مرکزی رویدادها و منوها
const MENU = { link: 'direct-link', page: 'rtl-page', selected: 'rtl-selected' };
const DEFAULTS = {menu:true, auto:false, rtlGlobal:false, rtlMenu:true, rtlSites:{}, enabledSites:{}};
let pending = Promise.resolve();
// هر بار فقط یک بازسازی منو اجرا می‌شود تا خطای duplicate id رخ ندهد.
function rebuild() {
 pending = pending.catch(console.error).then(async () => {
  const s = await chrome.storage.local.get(DEFAULTS);
  await chrome.contextMenus.removeAll();
  if (s.menu) chrome.contextMenus.create({id:MENU.link,title:'باز کردن لینک مستقیم',contexts:['link'],targetUrlPatterns:['*://ouo.io/*']});
  if (s.rtlMenu) {
   chrome.contextMenus.create({id:MENU.page,title:'تغییر RTL صفحه',contexts:['page','selection'],documentUrlPatterns:['http://*/*','https://*/*']});
   chrome.contextMenus.create({id:MENU.selected,title:'راست‌چین کردن پاراگراف‌های انتخاب‌شده',contexts:['selection'],documentUrlPatterns:['http://*/*','https://*/*']});
  }
  // قانون قدیمی انتقال لینک با همان دامنه اختصاصی حفظ شده است.
  await chrome.declarativeNetRequest.updateDynamicRules({
   removeRuleIds:[1],
   addRules: s.auto ? [{
    id:1,priority:1,action:{type:'redirect',redirect:{regexSubstitution:'\\1'}},
    condition:{regexFilter:'^https?://ouo\\.io/[^?]*\\?s=(https?://[^#]+)$',resourceTypes:['main_frame']}
   }] : []
  });
 });
 return pending;
}
// اسکریپت خودکار تنها برای سایت‌هایی ثبت می‌شود که کاربر دسترسی داده است.
async function registerAllowedSites() {
 const {origins=[]} = await chrome.permissions.getAll();
 const allowed = origins.filter(x=>x==='http://*/*'||x==='https://*/*'||(/^https?:\/\/(?:\*\.)?[^/]+\/\*$/.test(x)));
 const matches = allowed.includes('http://*/*') && allowed.includes('https://*/*') ? ['http://*/*','https://*/*'] : allowed;
 const existing = await chrome.scripting.getRegisteredContentScripts({ids:['dlh-rtl']});
 if(existing.length) await chrome.scripting.unregisterContentScripts({ids:['dlh-rtl']});
 if(matches.length) await chrome.scripting.registerContentScripts([{id:'dlh-rtl',matches,js:['rtl.js'],runAt:'document_idle',persistAcrossSessions:true}]);
}
async function setup() { await Promise.all([rebuild(),registerAllowedSites()]); }
chrome.runtime.onInstalled.addListener(()=>setup().catch(console.error));
chrome.runtime.onStartup.addListener(()=>setup().catch(console.error));
chrome.permissions.onAdded.addListener(()=>registerAllowedSites().catch(console.error));
chrome.permissions.onRemoved.addListener(()=>registerAllowedSites().catch(console.error));
chrome.storage.onChanged.addListener((changes,area)=>{
 if(area==='local' && ['menu','auto','rtlMenu'].some(k=>k in changes)) rebuild().catch(console.error);
});
// اسکریپت روی تب جاری با مجوز activeTab در پاسخ به اقدام کاربر اجرا می‌شود.
chrome.contextMenus.onClicked.addListener(async(info,tab)=>{
 try {
  if(info.menuItemId===MENU.link) {
   const source=new URL(info.linkUrl);
   if(source.hostname!=='ouo.io') return;
   const raw=source.searchParams.get('s');
   if(!raw) return;
   const dest=new URL(raw);
   if(['http:','https:'].includes(dest.protocol)) await chrome.tabs.create({url:dest.href});
   return;
  }
  if(!tab?.id || ![MENU.page,MENU.selected].includes(info.menuItemId)) return;
  await chrome.scripting.executeScript({target:{tabId:tab.id},files:['rtl.js']});
  const type=info.menuItemId===MENU.selected?'rtl-selection':'rtl-toggle';
  await chrome.tabs.sendMessage(tab.id,{type});
 } catch(error) { console.error('Direct Link Helper:',error); }
});