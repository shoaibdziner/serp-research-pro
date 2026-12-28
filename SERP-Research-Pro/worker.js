'use strict';
if(typeof importScripts==='function')importScripts('config.js');
chrome.storage.local.setAccessLevel?.({accessLevel:'TRUSTED_CONTEXTS'}).catch(console.error);
const STATE='serp.state', RESULT_PREFIX='serp.result.';
const HEARTBEAT='serp.heartbeat';
const DEFAULTS={delayMin:10,delayMax:20,timeout:75,minObserve:10,pages:1,language:'en',country:'us',requireAhrefs:true,selection:SERPConfig.defaults};
let serial=Promise.resolve();
const queue=fn=>{const result=serial.then(fn);serial=result.catch(()=>{});return result;};
const getState=async()=> (await chrome.storage.local.get(STATE))[STATE]||{status:'idle',settings:DEFAULTS,keywords:[],index:0,page:1,completed:0,log:[]};
const meta=s=>({id:s.runId,name:s.name||'Imported session',date:s.createdAt,completed:s.completed,total:s.keywords.length,status:s.status,settings:s.settings});
const keyFor=(s,i)=>'run.'+s.runId+'.'+i;
const PAUSE_NOTICE='research-paused';
let badgePaused;
async function syncAlert(s,notify=false){
 const paused=s.status==='paused';
 if(badgePaused===paused&&!notify)return;
 badgePaused=paused;
 // Alert failures must never change the result of a saved queue operation.
 try{
   if(paused)await chrome.action.setBadgeBackgroundColor({color:'#BC2436'});
   await chrome.action.setBadgeText({text:paused?'!':''});
 }catch(e){console.warn('Badge unavailable',e);}
 try{
   if(!paused)await chrome.notifications.clear(PAUSE_NOTICE);
   else if(notify)await chrome.notifications.create(PAUSE_NOTICE,{
     type:'basic',iconUrl:chrome.runtime.getURL('icons/icon128.png'),
     title:'SERP Research Pro • Research paused',
     message:s.restricted?'Check the Google search tab. Manual review required.':
       'The keyword queue has paused. Open Live Monitor to see why and continue.',
     requireInteraction:true
   });
 }catch(e){console.warn('Desktop notifications unavailable',e);}
}
chrome.notifications?.onClicked.addListener(id=>{
 if(id===PAUSE_NOTICE)chrome.tabs.create({url:chrome.runtime.getURL('dashboard.html')});
});
async function setState(s,more={},notify=false){
 const data={[STATE]:s,...more};if(s.v2&&s.stage==="opening"&&s.index===0)data["keys."+s.runId]=s.keywords;
 if(s.runId&&s.v2)data['project.'+s.runId]=meta(s);
 await chrome.storage.local.set(data);await syncAlert(s,notify);return s;
}
const note=(s,msg)=>{s.message=msg;s.log=[{at:new Date().toISOString(),text:msg},...(s.log||[])].slice(0,40);};
const token=()=>crypto.randomUUID();
const active=s=>['collecting','waiting'].includes(s.status);
function settings(raw={}){
  const norm=(n,lo,hi,d)=>Number.isFinite(Number(n))?Math.max(lo,Math.min(hi,Math.round(Number(n)))):d;
  const selection=SERPConfig.selection(raw.selection);
  const min=norm(raw.delayMin,0,300,10),max=norm(raw.delayMax,min,300,20),observe=norm(raw.minObserve,5,30,10);
  const fields=SERPConfig.fields(raw.fields,raw.requireAhrefs!==false);
  const mode=['strict','smart','fast'].includes(raw.mode)?raw.mode:'strict';
  return {...DEFAULTS,fields,mode,retries:norm(raw.retries,0,3,1),requireSnippet:raw.requireSnippet!==false,delayMin:min,delayMax:max,timeout:norm(raw.timeout,Math.max(20,observe+5),300,75),minObserve:observe,pages:norm(raw.pages,1,5,1),language:/^[a-z]{2,3}(-[A-Z]{2})?$/.test(raw.language)?raw.language:'en',country:/^[a-z]{2}$/i.test(raw.country)?raw.country.toLowerCase():'us',requireAhrefs:selection.ahrefs&&raw.requireAhrefs!==false,selection};
}
const searchUrl=(keyword,cfg)=>{const u=new URL('https://www.google.com/search');u.searchParams.set('q',keyword);u.searchParams.set('hl',cfg.language);if(cfg.country)u.searchParams.set('gl',cfg.country);return u.href;};
function correctPage(s,url){
  try{const a=new URL(url),b=new URL(s.expectedUrl);return /^(www\.)?google\.com$/.test(a.hostname)&&a.pathname==='/search'&&a.searchParams.get('q')===b.searchParams.get('q')&&(a.searchParams.get('start')||'0')===(b.searchParams.get('start')||'0');}catch{return false;}
}
async function ensureAlarm(){const a=await chrome.alarms.get(HEARTBEAT);if(!a)await chrome.alarms.create(HEARTBEAT,{periodInMinutes:0.5});}
async function tabExists(id){try{if(id!=null){await chrome.tabs.get(id);return true;}}catch{}return false;}
async function navigate(s,url){
  s.restricted=false;s.settings=settings(s.settings);s.waitReason='';s.lastMatch=null;s.firstMatch=null;s.status='collecting';s.stage='opening';s.expectedUrl=url;s.token=token();s.startedAt=Date.now();s.loadDeadline=s.startedAt+s.settings.timeout*1000;s.readySince=null;s.readyDeadline=null;s.lastSnapshotAt=null;s.lastChangeAt=null;s.watchdogAt=null;s.scanCount=0;s.readyScans=0;s.lastSignature='';s.stable=0;s.latest=null;s.counts=null;s.features=null;s.waitUntil=null;note(s,'Loading keyword '+(s.index+1)+' / '+s.keywords.length+' · page '+s.page+': '+s.keywords[s.index]);
  await setState(s);
  try {
    if(await tabExists(s.tabId)) await chrome.tabs.update(s.tabId,{url});
    else {const tab=await chrome.tabs.create({url,active:true});s.tabId=tab.id;await setState(s);}
    await ensureAlarm();return s;
  }catch(e){return pause(s,'Could not open search tab: '+e.message);}
}
async function pause(s,reason){s.status='paused';s.stage='paused';note(s,reason);await setState(s,{},true);return s;}
async function migrate(s){
 if(!s.runId||s.v2)return;
 const keys=Array.from({length:s.completed},(_,i)=>RESULT_PREFIX+String(i).padStart(5,'0'));
 const data=await chrome.storage.local.get(keys),copy={};
 keys.forEach((k,i)=>{if(data[k])copy[keyFor(s,i)]=data[k]});
 copy['keys.'+s.runId]=s.keywords;s.v2=true;s.name='V1 session';s.settings=settings(s.settings);await setState(s,copy);
}
async function start(msg){
  const old=await getState();if(active(old)||old.status==='paused')throw new Error('Stop the existing run before starting a new one.');
  const keys=[...new Set((msg.keywords||[]).map(k=>String(k).trim()).filter(Boolean))];
  if(!keys.length)throw new Error('Enter at least one keyword.');
  if(keys.some(k=>k.length>500))throw new Error('A keyword exceeds the 500 character limit.');
  const cfg=settings(msg.settings);if(!Object.values(cfg.selection).some(Boolean))throw new Error('Select at least one data category.');
  if(cfg.selection.ahrefs&&Object.values(cfg.fields).every(v=>v==='off'))throw Error('Select at least one Ahrefs metric.');
  if(old.runId&&!old.v2)await migrate(old);
  
  const s={runId:token(),v2:true,name:String(msg.name||keys[0]).slice(0,100),attempt:0,status:'idle',keywords:keys,settings:cfg,index:0,page:1,completed:0,tabId:null,pageResults:[],log:[],message:'Starting...',createdAt:new Date().toISOString()};
  return navigate(s,searchUrl(keys[0],s.settings));
}
function stableUrl(value){
  try{const u=new URL(value);for(const key of [...u.searchParams.keys()])if(/^(?:utm_.*|ved|sa|usg|ei|gclid|sxsrf|oq|source|uact|cshid|sei)$/i.test(key))u.searchParams.delete(key);u.hash='';return u.href;}catch{return value;}
}
const linkSig=links=>(links||[]).map(x=>[stableUrl(x.url),x.title]);
const blockSig=blocks=>(blocks||[]).map(b=>[b.text,linkSig(b.links),!!b.collapsed,!!b.loading]);
function signature(data){
  const text=JSON.stringify([data.noResults,data.pendingFeatures||[],data.organic.map(x=>[stableUrl(x.url),x.title,x.description,x.ahrefs.status,x.ahrefs.metrics]),blockSig(data.aiOverview),data.shopping.items.map(x=>[x.title,x.price,x.merchant,stableUrl(x.url)]),blockSig(data.shopping.blocks),data.searchAds.items.map(x=>[x.title,x.advertiser,x.description,stableUrl(x.url)]),blockSig(data.searchAds.blocks),data.paa.questions,blockSig(data.paa.blocks),Object.entries(data.extra||{}).map(([k,v])=>[k,blockSig(v)]),stableUrl(data.nextPage)]);
  let h=2166136261;for(let i=0;i<text.length;i++)h=Math.imul(h^text.charCodeAt(i),16777619);return text.length+':'+(h>>>0);
}
function blockingReason(s,d){
 const cfg=s.settings,sel=cfg.selection,issues=[];
 if(!d.pageReady)return 'Google results page is not ready';
 if(d.pendingFeatures?.length)issues.push('Loading '+d.pendingFeatures.join(', '));
 if((sel.organic||sel.ahrefs||sel.sitelinks)&&!d.organic.length&&!d.noResults)issues.push('No recognized organic rows');
 for(const r of d.organic){
 const missing=[];
 if(sel.organic&&cfg.requireSnippet&&!r.description?.trim())missing.push('snippet');
 if(sel.ahrefs)for(const [k,v] of Object.entries(cfg.fields))if(v==='required'&&!/\d/.test(r.ahrefs.metrics[k]||''))missing.push(SERPConfig.metrics[k]);
 if(missing.length)issues.push('#'+r.position+' missing '+(missing.includes('snippet')?'':'Ahrefs ')+missing.join(', '));
 }
 if(sel.ai&&d.aiOverview.some(b=>b.collapsed||b.contentPresent===false))issues.push('AI Overview collapsed or empty');
 if(sel.shopping&&d.shopping.blocks.length&&!d.shopping.items.length)issues.push('Shopping block without recognized products');
 if(sel.ads&&d.searchAds.blocks.length&&!d.searchAds.items.length)issues.push('Sponsored block without recognized ads');
 if(sel.paa&&d.paa.blocks.length&&!d.paa.questions.length)issues.push('PAA block without recognized questions');
 if(s.page<cfg.pages&&(!d.nextPage||d.nextPage===d.url||s.pageResults.some(x=>x.url===d.nextPage)))issues.push('Page '+(s.page+1)+' link unavailable');
 return issues.join(' • ');
}
async function expire(s,reason){
 if(s.settings.mode!=='fast'&&(s.attempt||0)<s.settings.retries){
 if(s.latest)s.best=s.latest;s.attempt=(s.attempt||0)+1;s.nextUrl=s.expectedUrl;
 return waitNext(s,'Retry '+s.attempt+' / '+s.settings.retries+' — '+reason);
 }
 if(s.settings.mode==='strict'){if(!s.latest&&s.best)s.latest=s.best;return pause(s,reason);}
 if(!s.latest&&s.best)s.latest=s.best;
 if(!s.latest){s.latest={url:s.expectedUrl,keyword:s.keywords[s.index],capturedAt:new Date().toISOString(),organic:[],counts:{organic:0,ahrefs:0,ai:0,ads:0,shopping:0,paa:0},aiOverview:[],shopping:{items:[],blocks:[]},searchAds:{items:[],blocks:[]},paa:{questions:[],blocks:[]},extra:{},failed:true};}
 return accept(s,s.latest,true,reason);
}
function recordedPage(s,d,partial,reason){
  const selection=s.settings.selection||SERPConfig.defaults, status=(k,n)=>!selection[k]?'not_selected':n?'detected':'not_detected';
  const quality={organic:d.counts.organic,ahrefs:d.counts.ahrefs,organicStatus:status('organic',d.organic.length),ahrefsStatus:status('ahrefs',d.counts.ahrefs),aiOverview:status('ai',d.aiOverview.length),shopping:status('shopping',d.shopping.items.length||d.shopping.blocks.length),searchAds:status('ads',d.searchAds.items.length||d.searchAds.blocks.length),peopleAlsoAsk:status('paa',d.paa.questions.length||d.paa.blocks.length),descriptionsMissing:selection.organic?d.organic.filter(r=>!r.description).length:0,featureNotes:d.featureNotes||[],pendingFeatures:d.pendingFeatures||[],selection,additionalFeatures:Object.fromEntries(SERPConfig.categories.slice(6).map(([k])=>[k,status(k,d.extra?.[k]?.length||0)]))};
  return {...d,selection,fields:s.settings.fields,mode:s.settings.mode,retries:s.attempt||0,page:s.page,partial,partialReason:reason||'',quality};
}
async function accept(s,d,partial=false,reason=''){
  const p=recordedPage(s,d,partial,reason);s.attempt=0;
  s.best=null;s.pageResults=[...(s.pageResults||[]),p];s.latest=null;
  if(s.page<s.settings.pages && d.nextPage && d.nextPage!==d.url && !s.pageResults.some(x=>x.url===d.nextPage)) {
    s.page++;s.nextUrl=d.nextPage;return waitNext(s,'Page saved. Waiting before loading next results page.');
  }
  const pages=s.pageResults,result={keyword:s.keywords[s.index],index:s.index,status:pages.every(x=>x.failed)?'failed':pages.some(x=>x.partial)||pages.length<s.settings.pages?'partial':'complete',pages,requestedPages:s.settings.pages,pagesCollected:pages.length,paginationEnded:pages.length<s.settings.pages,capturedAt:new Date().toISOString()};
  const saved={[keyFor(s,s.index)]:result};note(s,result.keyword+' · '+result.status+' · '+pages.length+' page(s)'+(reason?' · '+reason:''));
  s.completed=s.index+1;s.pageResults=[];s.counts=null;
  if(s.completed>=s.keywords.length){s.status='complete';s.stage='complete';s.waitUntil=null;note(s,'Finished '+s.completed+' keywords. Export your results.');await setState(s,saved);return s;}
  s.index++;s.page=1;s.nextUrl=searchUrl(s.keywords[s.index],s.settings);return waitNext(s,'Keyword saved. Waiting before the next keyword.',saved);
}
async function advance(s){
 let status;
 try{status=await chrome.tabs.sendMessage(s.tabId,{type:'CHECK_SEARCH'},{frameId:0});}catch{}
 if(!status||!correctPage(s,status.url)||status.block){
  s.restricted=true;
  return pause(s,(status?.block||'Could not verify the current search tab.')+' Queue paused. Review the search tab manually.');
 }
 return navigate(s,s.nextUrl);
}
async function waitNext(s,msg,saved={}){
  const delay=s.settings.delayMin+Math.floor(Math.random()*(s.settings.delayMax-s.settings.delayMin+1));
  s.status='waiting';s.stage='delay';s.waitUntil=Date.now()+delay*1000;s.token=token();note(s,msg+' Delay: '+delay+'s.');await setState(s,saved);await ensureAlarm();
  if(delay===0)return advance(s);
  return s;
}
async function onPulse(msg,sender){
  const s=await getState();
  if(sender.tab?.id!==s.tabId)return {collect:false};
  if(s.status==='waiting'){
    if(new URL(msg.url).pathname.startsWith('/sorry')){s.restricted=true;await pause(s,'Google restriction detected.');return {collect:false};}
    if(Date.now()>=s.waitUntil)await advance(s);
    return {collect:false};
  }
  if(s.status!=='collecting')return {collect:false};
  if(!correctPage(s,msg.url)){
    if(new URL(msg.url).pathname.startsWith('/sorry')){s.restricted=true;await pause(s,'Google restriction detected. Resolve it manually, then resume.');}
    return {collect:false};
  }
  return {collect:true,token:s.token,fields:s.settings.fields,selection:s.settings.selection||SERPConfig.defaults};
}
async function onSnapshot(msg,sender){
  const s=await getState(),d=msg.data,now=Date.now();
  if(s.status!=='collecting'||s.token!==msg.token||sender.tab?.id!==s.tabId||!correctPage(s,d.url))return {ok:false};
  if(d.blocked){s.restricted=true;await pause(s,d.blocked+' Resolve it manually, then resume.');return {ok:false};}
  s.settings=settings(s.settings);
  // Even if an older script sends a snapshot after an update, honor the current selection.
  const sel=s.settings.selection;
  if(!sel.organic&&!sel.ahrefs&&!sel.sitelinks)d.organic=[];
  else for(const row of d.organic){if(!sel.organic){row.description='';row.displayedUrl='';row.rawText='';}if(!sel.ahrefs){row.ahrefs={status:'not_selected',metrics:{},raw:'',source:''};row.rawText=sel.organic?[row.title,row.displayedUrl,row.description].filter(Boolean).join(' | '):'';}}
  if(!sel.ai)d.aiOverview=[];
  if(!sel.shopping)d.shopping={items:[],blocks:[]};
  if(!sel.ads)d.searchAds={items:[],blocks:[]};
  if(!sel.paa)d.paa={questions:[],blocks:[]};
  for(const k of Object.keys(d.extra||{}))if(!sel[k])delete d.extra[k];
  const featureKeys={'AI Overview':'ai','Shopping ads':'shopping','Search ads':'ads','People Also Ask':'paa','Related searches':'related','Featured snippets':'featured','Local pack':'local','Video results':'video','Image results':'images','Knowledge panel':'knowledge'};
  d.pendingFeatures=(d.pendingFeatures||[]).filter(name=>!featureKeys[name]||sel[featureKeys[name]]);
  d.featureNotes=(d.featureNotes||[]).filter(note=>{const key=featureKeys[note.split(':')[0]];return !key||sel[key];});
  d.selection=sel;d.counts={organic:d.organic.length,ahrefs:d.organic.filter(row=>row.ahrefs.status==='detected').length,ai:d.aiOverview.length,shopping:d.shopping.items.length,ads:d.searchAds.items.length,paa:d.paa.questions.length,...Object.fromEntries(Object.entries(d.extra||{}).map(([k,v])=>[k,v.length]))};
  d.detection={organic:d.organic.length>0,ahrefs:d.counts.ahrefs>0,ai:d.aiOverview.length>0,shopping:!!(d.shopping.items.length||d.shopping.blocks.length),ads:!!(d.searchAds.items.length||d.searchAds.blocks.length),paa:!!(d.paa.questions.length||d.paa.blocks.length),...Object.fromEntries(Object.entries(d.extra||{}).map(([k,v])=>[k,v.length>0]))};
  const previousSnapshot=s.lastSnapshotAt;
  s.lastSnapshotAt=now;s.watchdogAt=null;s.scanCount=(s.scanCount||0)+1;s.latest=d;s.counts=d.counts;s.features={pending:d.pendingFeatures||[],notes:d.featureNotes||[],selected:s.settings.selection,detection:d.detection||{}};
  s.loadDeadline=s.loadDeadline||s.startedAt+s.settings.timeout*1000;
  const blocker=blockingReason(s,d),sig=signature(d);
  
  if(s.settings.mode==='fast'&&d.pageReady&&(d.organic.length||d.noResults||(!sel.organic&&!sel.ahrefs&&!sel.sitelinks))){
   await accept(s,d,true,blocker||'Fast capture without stability checks');return {ok:true};
  }
  if(now>s.loadDeadline){await expire(s,'Time limit reached. '+(blocker||'Insufficient stable scans'));return {ok:true};}
  if(blocker){
    s.readySince=null;s.readyDeadline=null;s.readyScans=0;s.stable=0;s.lastSignature='';
    s.stage='waiting-data';s.waitReason=blocker;s.message=blocker;
    if(now>=s.loadDeadline)await expire(s,blocker);
    else await setState(s);
    return {ok:true};
  }
  // Independent observation clock starts when the selected data actually becomes usable,
  // not when navigation began. Even a late or background-throttled snapshot gets a full window.
  if(s.readySince==null){
    s.readySince=now;s.readyDeadline=s.loadDeadline;
    s.readyScans=0;s.stable=0;s.lastSignature='';
  }
  
  s.readyScans++;
  if(sig!==s.lastSignature){s.stable=1;s.lastSignature=sig;s.lastChangeAt=now;s.lastMatch=now;}
  else if(now-s.lastMatch>=1500){s.stable=Math.min(3,s.stable+1);s.lastMatch=now;}
  const remaining=Math.max(0,s.settings.minObserve*1000-(now-s.readySince));
  if(remaining>0){s.stage='observing';s.waitReason='Observing selected data for '+Math.ceil(remaining/1000)+' more seconds.';}
  else if(s.stable<3){s.stage='stabilizing';s.waitReason='Confirming stable data ('+s.stable+'/3 matching scans).';}
  else{s.stage='saving';s.waitReason='';note(s,'Validated '+d.counts.organic+' results / '+d.counts.ahrefs+' Ahrefs metrics. Saving selected data.');await accept(s,d);return {ok:true};}
  s.message=s.waitReason;
  // Never time out simply because the mandatory observation period has not finished.
  if(now>=s.loadDeadline)await expire(s,'Time limit reached. '+s.waitReason);
  else await setState(s);
  return {ok:true};
}
function poke(s){if(s.tabId!=null&&chrome.tabs.sendMessage)chrome.tabs.sendMessage(s.tabId,{type:'COLLECT_NOW'}).catch(()=>{});}
async function heartbeat(){
  const s=await getState();if(!active(s))return;
  if(!(await tabExists(s.tabId))){await pause(s,'Search tab was closed. Resume to reopen it.');return;}
  if(s.status==='waiting'&&Date.now()>=s.waitUntil){
   const tab=await chrome.tabs.get(s.tabId);
   if(tab.url&&!correctPage(s,tab.url)){s.restricted=true;return pause(s,'Search tab changed. Check the Google tab before resuming.');}
   await advance(s);return;
  }
  if(s.status!=='collecting')return;
  // Ask the content script to scan even when its own background interval is throttled.
  poke(s);
  if(Date.now()>=(s.loadDeadline||s.startedAt+s.settings.timeout*1000)){
    const tab=await chrome.tabs.get(s.tabId);
    if(tab.url&&!correctPage(s,tab.url)){s.restricted=true;return pause(s,'Search tab redirected. Check for a Google restriction or consent prompt before continuing.');}
    return expire(s,s.waitReason||'No fresh scan from the Google tab');
  }
}

async function command(msg,sender){
  if(msg.type==='FAULT'){const s=await getState();if(s.status==='collecting'&&sender.tab?.id===s.tabId&&msg.token===s.token)await pause(s,'Collector error — '+String(msg.error).slice(0,300));return {ok:true};}
  if(msg.type==='PULSE')return onPulse(msg,sender);
  if(msg.type==='SNAPSHOT')return onSnapshot(msg,sender);
  if(sender.tab && !sender.url?.startsWith(chrome.runtime.getURL('')))throw new Error('Dashboard only.');
  let s=await getState();
  await migrate(s);
  switch(msg.type){
    case 'START':return start(msg);
    case 'PAUSE':return active(s)?pause(s,'Paused by user. Current keyword will be retried when resumed.'):s;
    case 'RESUME':
      if(s.status!=='paused')return s;
      if(s.restricted&&await tabExists(s.tabId)){
       const status=await chrome.tabs.sendMessage(s.tabId,{type:'CHECK_SEARCH'},{frameId:0}).catch(()=>null);
       if(!status||status.block||!correctPage(s,status.url))throw Error('Check the search tab manually. Automatic retry is blocked until the original search is available.');
      }
      s.best=null;s.attempt=0;if(msg.settings){const next=settings(msg.settings);if(next.selection.ahrefs&&Object.values(next.fields).every(v=>v==='off'))throw Error('Choose at least one metric');if(!Object.values(next.selection).some(Boolean))throw new Error('Select at least one data category.');s.settings=next;}
      {const url=new URL(s.nextUrl&&s.waitUntil?s.nextUrl:s.expectedUrl||searchUrl(s.keywords[s.index],s.settings));url.searchParams.set('hl',s.settings.language);url.searchParams.set('gl',s.settings.country);return navigate(s,url.href);}
    case 'SAVE_PARTIAL':
      if(s.status!=='paused'||!s.latest||s.restricted)throw new Error('No paused page snapshot to save.');
      return accept(s,s.latest,true,s.waitReason||s.message);
    case 'STOP':
      if(active(s)||s.status==='paused'){s.status='stopped';s.stage='stopped';note(s,'Stopped. Completed keyword results are retained.');return setState(s);}return s;
    case 'GET':return s;
    case 'RENAME':{const k='project.'+msg.id,name=String(msg.name).slice(0,100);if(msg.id===s.runId){s.name=name;return setState(s);}const m=(await chrome.storage.local.get(k))[k];if(m)await chrome.storage.local.set({[k]:{...m,name}});return {ok:true};}
    case 'TICK':await heartbeat();return {ok:true};
    case 'OPEN_TAB':if(s.tabId!=null&&await tabExists(s.tabId))await chrome.tabs.update(s.tabId,{active:true});return {ok:true};
    default:throw new Error('Unknown command.');
  }
}
chrome.runtime.onMessage.addListener((msg,sender,respond)=>{
  queue(()=>command(msg,sender)).then(result=>respond({ok:true,...result})).catch(e=>respond({ok:false,error:e.message}));return true;
});
chrome.action.onClicked.addListener(()=>chrome.tabs.create({url:chrome.runtime.getURL('dashboard.html')}));
chrome.alarms.onAlarm.addListener(a=>{if(a.name===HEARTBEAT)queue(heartbeat).catch(console.error);});
chrome.tabs.onRemoved.addListener(id=>queue(async()=>{const s=await getState();if(active(s)&&s.tabId===id)await pause(s,'Search tab was closed. Resume to reopen it.');}));
chrome.runtime.onStartup.addListener(()=>queue(async()=>{const s=await getState();if(active(s))await pause(s,'Chrome restarted. Resume to continue the saved queue.');else await syncAlert(s);await ensureAlarm();}));
chrome.runtime.onInstalled.addListener(()=>queue(async()=>{const s=await getState();if(active(s))await pause(s,'Extension updated. Resume to reload the current search page with the latest collector.');else await syncAlert(s);await ensureAlarm();}));

chrome.tabs.onUpdated?.addListener((id,change)=>{
 if(!change.url)return;
 const u=new URL(change.url);
 if(!['www.google.com','google.com'].includes(u.hostname)||!u.pathname.startsWith('/sorry'))return;
 queue(async()=>{const s=await getState();if(s.tabId===id&&active(s)){s.restricted=true;await pause(s,'Google verification detected. Automatic searches stopped.');}}).catch(console.error);
});
