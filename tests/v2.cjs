const vm=require('node:vm'),fs=require('node:fs'),assert=require('node:assert/strict');
const read=n=>fs.readFileSync('SERP-Research-Pro/'+n,'utf8');
(async()=>{
 const parser={getComputedStyle:el=>({visibility:'visible',display:'block',opacity:'1',...el.style})};vm.createContext(parser);vm.runInContext(read('config.js'),parser);vm.runInContext(read('parser.js'),parser);
 const parsed=parser.SERPParser.parseMetrics('DR 51 UR 14 BL 2.1K RD 40 KW 120 ST 900');
 console.log('Metric parser:',parsed);
 assert.equal(parsed.domainRating,'51');assert.equal(parsed.urlRating,'14');assert.equal(parsed.backlinks,'2.1K');assert.equal(parsed.referringDomains,'40');assert.equal(parsed.organicKeywords,'120');assert.equal(parsed.organicTraffic,'900');assert.equal(parser.SERPParser.parseMetrics('Domain Rating: 83 | URL Rating: 26 | Backlinks: 1.2M').domainRating,'83');

 // The user-visible bug: hidden/generic progressbar and completed AI content.
 const ps=parser.SERPParser;
 const marker=(attrs={},hidden=false)=>({nodeType:1,isConnected:true,hidden:false,parentElement:null,style:{},getClientRects:()=>[{width:20,height:20}],checkVisibility:()=>!hidden,getAttribute:k=>attrs[k]??null,innerText:attrs['aria-label']||'',matches:()=>false,querySelectorAll:()=>[]});
 const container=(markers)=>({matches:()=>false,querySelectorAll:()=>markers});
 assert.equal(ps.loadingEvidence(container([marker({role:'progressbar'},true)])).spinner,false,'hidden progressbar not a blocker');
 assert.equal(ps.loadingEvidence(container([marker({role:'progressbar','aria-valuenow':'60'})])).spinner,false,'determinate progressbar not a spinner');
 assert.equal(ps.loadingEvidence(container([marker({role:'progressbar'})])).spinner,true,'visible indeterminate progressbar blocks');
 assert.equal(ps.classifyFeatureState('AI Overview: Packaging is useful for branding.',[],false,true).loading,false,'stale busy attribute with visible content ignored');
 assert.equal(ps.classifyFeatureState('AI Overview Loading...',[],false,true).loading,true,'empty busy feature waits');
 assert.equal(ps.classifyFeatureState('AI Overview: Packaging is useful for branding.',[],true,false).loading,true,'actual spinner with partial text waits');
 console.log('Loading regression: hidden spinner, determinate bar, stale busy marker, genuine loader: PASS');
 let now=100000,id=0,store={},tabs=new Map();const listeners={};
 const event=n=>({addListener:f=>listeners[n]=f});
 const clone=x=>structuredClone(x);
 class Clock extends Date {static now(){return now;}}
 const mock={
 storage:{local:{get:async k=>{if(k===null)return clone(store);const keys=Array.isArray(k)?k:[k];return clone(Object.fromEntries(keys.filter(x=>x in store).map(x=>[x,store[x]])));},set:async o=>Object.assign(store,clone(o)),remove:async arr=>arr.forEach(k=>delete store[k])}},
 alarms:{get:async()=>null,create:async()=>{},onAlarm:event('alarm')},tabs:{sendMessage:async id=>({url:tabs.get(id).url,block:''}),create:async ({url})=>{tabs.set(++id,{id,url});return tabs.get(id);},get:async n=>{if(!tabs.has(n))throw Error('closed');return tabs.get(n);},update:async(n,o)=>{Object.assign(tabs.get(n),o);return tabs.get(n);},onRemoved:event('removed')},
 runtime:{onMessage:event('message'),onStartup:event('startup'),onInstalled:event('installed'),getURL:p=>'chrome-extension://fake/'+p},action:{onClicked:event('action')}};
 let badge='',notice=null,alerts=0;
 mock.action.setBadgeBackgroundColor=async()=>{};
 mock.action.setBadgeText=async o=>{badge=o.text};
 mock.notifications={onClicked:event('notice'),create:async (id,o)=>{alerts++;notice=o},clear:async()=>{notice=null}};
 const ctx={chrome:mock,Date:Clock,crypto:require('node:crypto').webcrypto,URL,console,Math};vm.createContext(ctx);vm.runInContext(read('config.js'),ctx);vm.runInContext(read('worker.js'),ctx);
 const send=(type,extra={},sender={url:'chrome-extension://fake/dashboard.html'})=>new Promise(resolve=>listeners.message({type,...extra},sender,resolve));
 const state=()=>store['serp.state'];
 const fixture=(keyword,missing=false)=>({url:state().expectedUrl,keyword,capturedAt:new Date().toISOString(),blocked:'',pageReady:true,noResults:false,pending:false,organic:[{title:'Sample Title',url:'https://example.com',domain:'example.com',position:1,description:'A test description.',displayedUrl:'example.com',rawText:'sample',ahrefs:{status:missing?'not_detected':'detected',metrics:missing?{}:{domainRating:'51',urlRating:'14'},raw:missing?'':'DR 51 UR 14',source:'toolbar marker'}}],aiOverview:[{text:'A test overview',links:[{url:'https://source.example',title:'Source'}],collapsed:false,loading:false}],shopping:{items:[{title:'Test product',price:'$5',merchant:'Merchant',url:'https://shop.example',rawText:'Item $5',links:[]}],blocks:[]},searchAds:{items:[{title:'Test ad',url:'https://ads.example',advertiser:'Advertiser',description:'Ad desc',rawText:'Ad'}],blocks:[]},paa:{questions:['What is this?'],blocks:[]},nextPage:'',counts:{organic:1,ahrefs:missing?0:1,ai:1,shopping:1,ads:1,paa:1}});
 const pulse=async d=>{let sender={tab:{id:state().tabId},url:d.url};const p=await send('PULSE',{url:d.url},sender);assert.equal(p.collect,true);return send('SNAPSHOT',{token:p.token,data:d},sender);};

 const result=i=>store['run.'+state().runId+'.'+i];
 const begin=async (settings={},keywords=['one'])=>{await send('STOP');const r=await send('START',{keywords,settings:{timeout:20,minObserve:5,retries:0,delayMin:1,delayMax:1,...settings}});assert(r.ok,r.error);};
 async function run(make=()=>fixture('one')){for(const dt of [0,2500,2500]){now+=dt;await pulse(make());}}
 assert.equal(ps.parseMetrics('51 DR 14 UR 120 BL 23 RD').domainRating,'51');
 assert(!ps.parseMetrics('DR 555 UR 125').domainRating);
 await begin({},['private query']);
 await send('PAUSE');
 assert.equal(badge,'!');
 assert(notice.requireInteraction&&!notice.message.includes('private query'));
 await send('GET');await send('PAUSE');assert.equal(alerts,1);
 await send('RESUME');assert.equal(badge,'');assert.equal(notice,null);
 await send('PAUSE');await send('STOP');assert.equal(badge,'');assert.equal(notice,null);
 await begin({},['first','second','third']);const old=state().runId;
 for(let i=0;i<3;i++){await run();assert.equal(state().completed,i+1);if(i<2){now=state().waitUntil;await send('TICK');}}
 assert.equal(state().status,'complete');
 await begin({fields:{urlRating:'required'}});
 const bad=()=>{const d=fixture('one');d.organic[0].description='';delete d.organic[0].ahrefs.metrics.urlRating;d.aiOverview[0].collapsed=true;return d;};
 await run(bad);assert.match(state().message,/snippet.*UR.*collapsed/);now+=16000;await pulse(bad());assert.equal(state().status,'paused');
 assert(store['run.'+old+'.0']);
 await begin({pages:3});await run();assert.match(state().message,/Page 2/);
 await begin();for(let i=0;i<3;i++){const d=fixture('one');d.organic[0].title+=i;await pulse(d);now+=11000;}assert.equal(state().status,'paused');
 await begin();await pulse(fixture('one'));now+=9000;await pulse(fixture('one'));now++;await pulse(fixture('one'));assert.equal(state().stable,2);
 await begin({mode:'smart',retries:1});await pulse(bad());now+=20000;await pulse(bad());assert.equal(state().attempt,1);now=state().waitUntil;await send('TICK');now+=20000;await pulse(bad());assert.equal(result(0).status,'partial');const partial=result(0);
 await begin({mode:'fast'});await pulse(fixture('one'));assert.equal(result(0).status,'partial');
 await begin({mode:'smart'});now+=21000;await send('TICK');assert.equal(result(0).status,'failed');
 await begin({mode:'smart'});await pulse({...fixture('one'),blocked:'CAPTCHA'});assert.equal(state().status,'paused');
 await begin({},Array.from({length:5001},(_,i)=>'key '+i));assert.equal(state().keywords.length,5001);
 await begin({selection:{ahrefs:false}});await run(()=>fixture('one',true));assert.equal(result(0).status,'complete');
 await begin();await run(()=>{let d=fixture('one');d.organic=Array.from({length:6},(_,i)=>({...structuredClone(d.organic[0]),url:'https://example.com/products/'+i,position:i+1}));return d;});
 const full=result(0);
 await begin({},['first','second']);await run();now=state().waitUntil;mock.tabs.sendMessage=async id=>({url:tabs.get(id).url,block:'CAPTCHA'});await send('TICK');assert.equal(state().status,'paused');assert.equal(state().completed,1);assert.equal((await send('RESUME')).ok,false);
 assert.equal(badge,'!');assert(notice.message.includes('Google'));
 const ex={TextEncoder,TextDecoder,Blob,Uint8Array,DataView,URL,console};vm.createContext(ex);for(const f of ['config.js','analysis.js','export.js'])vm.runInContext(read(f),ex);
 assert.equal(ex.Insights.analyze(full).score,29);assert.equal(ex.Insights.analyze(partial).score,null);
 const boundary=structuredClone(full);
 boundary.pages[0].organic.forEach((row,i)=>row.ahrefs.metrics.domainRating=['0','9','9.9','10','20','30'][i]);
 const analysis=ex.Insights.analyze(boundary);
 assert.equal(analysis.weak,3);
 assert.equal(analysis.score,72);
 const [summary,details]=ex.SERPExport.tables([boundary]);
 assert.equal(summary.rows[0][6],'DR < 10');
 assert.equal(summary.rows[1][6],3);
 assert.equal(details.rows[1][details.rows[0].indexOf('DR below 10')],3);
 const seeds=['round hat boxes wholesale','how to fold boxes','custom boxes','hat boxes'];
 const demo=seeds.map((keyword,i)=>({...(i===0?partial:full),keyword}));
 const dash=ex.SERPExport.tables(demo)[0];
 assert.equal(dash.name,'Keyword opportunities');
 assert.deepEqual(Array.from(dash.rows.slice(1),row=>row[7]),['Informational','Commercial','Mixed / unknown','Transactional']);
 assert.equal(dash.rows.at(-1)[10],'wholesale');
 assert.equal(dash.rows.at(-1)[1],null);
 assert.equal(dash.rows[1][11],'Guide or FAQ');
 const wb=ex.SERPExport.workbook(ex.SERPExport.tables([full,partial]));fs.writeFileSync('tests/v2.xlsx',Buffer.from(await wb.arrayBuffer()));
 console.log('PASS all V2 queue, timeout, selection, score, data integrity and export scenarios');
})().catch(e=>{console.error(e);process.exit(1);});
