const $=id=>document.getElementById(id);
const categories=SERPConfig.categories, categoryIds=categories.map(([k])=>'collect_'+k);
const categoryRoot=$('categories');
for(const [key,label,description,on] of categories){const item=document.createElement('label');item.className='category';const input=document.createElement('input');input.type='checkbox';input.id='collect_'+key;input.checked=on;const text=document.createElement('span'),strong=document.createElement('strong'),small=document.createElement('small');strong.textContent=label;small.textContent=description;text.append(strong,small);item.append(input,text);categoryRoot.append(item);}
function selected(){return Object.fromEntries(categories.map(([key])=>[key,$('collect_'+key).checked]));}
function updateSelection(){const values=selected();$('selectedCount').textContent=Object.values(values).filter(Boolean).length+' / '+categories.length+' selected';for(const k of Object.keys(SERPConfig.metrics))$('m_'+k).disabled=!values.ahrefs||['collecting','waiting'].includes(state.status);}
for(const [id,values] of [['selectAll',Object.fromEntries(categories.map(([k])=>[k,true]))],['selectNone',Object.fromEntries(categories.map(([k])=>[k,false]))],['selectDefault',SERPConfig.defaults]])$(id).onclick=()=>{for(const [k,v] of Object.entries(values))$('collect_'+k).checked=v;updateSelection();rules();saveDraft();};
const metricKeys=Object.keys(SERPConfig.metrics);
for(const [key,name] of Object.entries(SERPConfig.metrics)){
 const label=document.createElement('label');label.className='field';label.append(name);
 const el=document.createElement('select');el.id='m_'+key;for(const v of ['required','optional','off'])el.add(new Option(v[0].toUpperCase()+v.slice(1),v));
 el.value=key==='domainRating'?'required':'optional';label.append(el);$('fields').append(label);
}
const inputIds=['keywords','delayMin','delayMax','timeout','minObserve','pages','country','language','requireSnippet','mode','retries','projectName',...metricKeys.map(k=>'m_'+k),'import','clearKeywords',...categoryIds,'selectAll','selectNone','selectDefault'];
let state={},results=[],loaded=false;
const keys=()=>[...new Set($('keywords').value.split(/\r?\n/).map(s=>s.trim()).filter(Boolean))];
function keyCount(){const n=keys().length;$('keywordCount').textContent=n+' keyword'+(n===1?'':'s');}
$('keywords').addEventListener('input',()=>{keyCount();saveDraft();});
$('clearKeywords').onclick=()=>{$('keywords').value='';keyCount();saveDraft();};
function readCsv(text){
  const rows=[];let row=[],field='',quoted=false;
  text=text.replace(/^\uFEFF/,'');
  for(let i=0;i<text.length;i++){const c=text[i];if(c==='"'){if(quoted&&text[i+1]==='"'){field+='"';i++;}else quoted=!quoted;}else if(!quoted&&(c===','||c==='\t')){row.push(field);field='';}else if(!quoted&&(c==='\n'||c==='\r')){if(c==='\r'&&text[i+1]==='\n')i++;row.push(field);rows.push(row);row=[];field='';}else field+=c;}
  if(quoted)throw Error("Unclosed quoted CSV field.");if(field||row.length){row.push(field);rows.push(row);} return rows;
}
let pendingImport,reading=false;
function updateNewSearch(){
 const busy=['collecting','waiting','paused'].includes(state.status);
 $('newSearch').disabled=reading||busy;
 $('newSearch').title=busy?'Finish or stop the current run first.':reading?'Reading spreadsheet…':'Clear the draft and keep settings and history';
}
$('newSearch').onclick=async()=>{
 if(reading||['collecting','waiting','paused'].includes(state.status))return;
 if((keys().length||$('projectName').value.trim()||pendingImport)&&
    !confirm('Clear the current draft and start a new search? Saved research and settings will stay in place.'))return;
 clearTimeout(draftTimer);
 pendingImport=null;
 for(const id of ['projectName','keywords','import','firstData'])$(id).value='';
 $('autoImport').checked=$('appendImport').checked=false;
 $('columnChoice').replaceChildren();
 $('mapping').hidden=true;
 $('importMessage').textContent='';
 keyCount();error('');$('keywords').focus();
 try{await chrome.storage.local.set({'serp.draft':{name:'',keywords:'',settings:config()}});}
 catch(e){error('Could not save the cleared draft. '+e.message);}
};
function loadQueue(auto){
 if(!pendingImport||['collecting','waiting','paused'].includes(state.status))return;
 const {rows,name,append}=pendingImport;
 const col=Number($('columnChoice').value),first=Number($('firstData').value)-1;
 if(!Number.isInteger(first)||first<0||first>=rows.length)return error('Check the first data row.');
 const batch=SheetQueue.prepare(rows,col,first,append?keys():[]);
 if(!batch.keywords.length)return error('No valid keywords found. Select a different column or start row.');
 const count=batch.keywords.length;
 $('keywords').value=batch.keywords.join('\n');
 if(!append||!$('projectName').value.trim())$('projectName').value=name.replace(/\.[^.]+$/,'').slice(0,100);
 keyCount();saveDraft();error('');
 $('importMessage').textContent=count+' queued · '+batch.duplicates+' duplicates · '+batch.blanks+' blanks · '+batch.rejected+' excluded · up to '+count*Number($('pages').value)*(1+($('mode').value==='fast'?0:Number($('retries').value)))+' page attempts with current settings.';
 $('mapping').hidden=true;pendingImport=null;
 if(auto&&batch.rejected){error('Some entries were excluded. Review the queue before starting.');return;}
 if(auto)return $('start').onclick();
}
$('applyImport').onclick=()=>loadQueue(false);
$('import').onchange=async()=>{
 const file=$('import').files[0];if(!file||reading)return;
 const auto=$('autoImport').checked,append=$('appendImport').checked;
 $('autoImport').checked=false;$('import').value='';error('');$('mapping').hidden=true;pendingImport=null;
 if(auto&&append)return error('Automatic start only supports a fresh queue. Uncheck Append and select the file again.');
 if(!append&&keys().length&&!confirm('Replace the keywords in the draft with this file? Saved projects remain available.'))return;
 reading=true;updateNewSearch();$('importMessage').textContent='Reading '+file.name+'…';
 try{
 if(file.size>25*1024*1024)throw Error('File exceeds 25 MB.');
 let rows;
 if(/\.xlsx$/i.test(file.name))rows=await SERPExport.readXlsx(file,true);
 else if(/\.csv$/i.test(file.name))rows=readCsv(await file.text());
 else if(/\.txt$/i.test(file.name))rows=(await file.text()).split(/\r?\n/).map(x=>[x]);
 else throw Error('Choose XLSX, CSV or TXT.');
 if(['collecting','waiting','paused'].includes(state.status))throw Error('An existing run is active. Import again after it finishes.');
 const {columns,candidate}=SheetQueue.inspect(rows);
 pendingImport={rows,name:file.name,append};
 $('columnChoice').replaceChildren(...columns.map(([j,name])=>new Option('Column '+(j+1)+' — '+name,String(j))));
 $('columnChoice').value=String(candidate?.j??columns[0][0]);
 $('firstData').value=String(candidate?candidate.i+2:1);
 $('mapping').hidden=false;
 $('importMessage').textContent='Confirm the keyword column and first data row. Automatic start is paused for review.';
 if(candidate||(!auto&&columns.length===1))await loadQueue(auto);
 }catch(e){$('importMessage').textContent='Import stopped.';error(e.message);}
 finally{reading=false;updateNewSearch();}
};
function config(){return {delayMin:Number($('delayMin').value),delayMax:Number($('delayMax').value),timeout:Number($('timeout').value),minObserve:Number($('minObserve').value),pages:Number($('pages').value),country:$('country').value,language:$('language').value,mode:$('mode').value,retries:+$('retries').value,requireSnippet:$('requireSnippet').checked,fields:Object.fromEntries(metricKeys.map(k=>[k,$('m_'+k).value])),selection:selected()};}
function fillSettings(cfg){for(const [k,v] of Object.entries(SERPConfig.fields(cfg?.fields,cfg?.requireAhrefs!==false)))$('m_'+k).value=v;for(const [k,v] of Object.entries(cfg||{})){if(!$(k))continue;if($(k).type==='checkbox')$(k).checked=v;else $(k).value=v;}for(const [k,v] of Object.entries(SERPConfig.selection(cfg?.selection)))$('collect_'+k).checked=v;updateSelection();}
let draftTimer;
function saveDraft(){clearTimeout(draftTimer);draftTimer=setTimeout(()=>chrome.storage.local.set({'serp.draft':{name:$('projectName').value,keywords:$('keywords').value,settings:config()}}),250);}
for(const id of inputIds.filter(x=>!['keywords','import','clearKeywords','selectAll','selectNone','selectDefault'].includes(x)))$(id).addEventListener('change',()=>{updateSelection();rules();saveDraft();});
function error(text){$('notice').hidden=!text;$('notice').textContent=text||'';}
async function send(type,extra={}){
  error('');try{const r=await chrome.runtime.sendMessage({type,...extra});if(!r?.ok)throw new Error(r?.error||'No response from background worker.');if(r.status)render(r);return r;}catch(e){error(e.message);return null;}
}
$('start').onclick=async()=>{const cfg=config();if(!keys().length)return error('Enter at least one keyword.');if(!Object.values(cfg.selection).some(Boolean))return error('Select at least one data category.');if(cfg.delayMax<cfg.delayMin)return error('Maximum delay must be at least the minimum delay.');if(cfg.timeout<cfg.minObserve+5)return error('Timeout must be at least 5 seconds longer than the observation period.');for(const id of ['delayMin','delayMax','timeout','minObserve'])if(!$(id).checkValidity()||$(id).value==='')return error('Check your numeric settings.');const r=await send('START',{keywords:keys(),name:$('projectName').value,settings:cfg});if(r){project=r.runId;results=[];show('monitor');await refreshResults();}};
$('pause').onclick=()=>send('PAUSE');$('resume').onclick=()=>{const cfg=config();if(!Object.values(cfg.selection).some(Boolean))return error('Select at least one data category.');if(cfg.delayMax<cfg.delayMin||cfg.timeout<cfg.minObserve+5)return error('Check delay and timeout values.');send('RESUME',{settings:cfg}).then(r=>{if(r){project=r.runId;show('monitor');refreshResults();}});};$('stop').onclick=()=>{if(confirm('Stop this session? Completed keywords will remain available for export.'))send('STOP');};
$('partial').onclick=()=>{if(confirm('This page is incomplete. Save its available data as PARTIAL and continue?'))send('SAVE_PARTIAL');};
$('openTab').onclick=()=>send('OPEN_TAB');$('refresh').onclick=refreshResults;
$('pauseReview').onclick=()=>show('monitor');
$('pauseAction').onclick=()=>{
 if(state.status!=='paused')return;
 show('monitor');
 $(state.restricted?'openTab':'resume').click();
};
function renderPause(s){
 const paused=s.status==='paused';
 $('pauseAlert').hidden=!paused;
 document.title=(paused?'⚠ Paused · ':'')+'SERP Research Pro';
 if(!paused)return;
 const keyword=s.keywords?.[s.index];
 const context='Research paused'+(keyword?' · '+keyword+' · Page '+(s.page||1):'');
 const reason=s.message||'Open Live Monitor to review the queue.';
 if($('pauseContext').textContent!==context)$('pauseContext').textContent=context;
 if($('pauseReason').textContent!==reason)$('pauseReason').textContent=reason;
 $('pauseAction').textContent=s.restricted?'Open search tab':'Resume / Retry';
}
function render(s){
  renderPause(s);
  state=s;const st=s.status||'idle',locked=['collecting','waiting','paused'].includes(st),running=['collecting','waiting'].includes(st),n=s.keywords?.length||0,done=s.completed||0;
  $('status').textContent=st.charAt(0).toUpperCase()+st.slice(1);$('status').dataset.state=st;
  $('completed').textContent=done+' / '+n;$('organic').textContent=s.counts?(!s.settings?.selection?.organic&&s.settings?.selection?.ahrefs?s.counts.organic+' (ID)':s.settings?.selection?.organic===false?'Off':s.counts.organic):'—';$('ahrefs').textContent=s.counts?(s.settings?.selection?.ahrefs===false?'Off':s.counts.ahrefs+' / '+s.counts.organic):'—';
  const featureSummary=$('featureSummary');featureSummary.hidden=!s.counts;featureSummary.textContent=s.counts?'AI Overview: '+s.counts.ai+' · Shopping: '+s.counts.shopping+' · Search ads: '+s.counts.ads+' · PAA: '+s.counts.paa+(s.counts.ideas!=null?' · Ahrefs ideas: '+s.counts.ideas:'')+(s.features?.pending?.length?' · Loading: '+s.features.pending.join(', '):'')+(s.features?.notes?.length?' · Feature markers checked':''):'';
  $('progressFill').style.width=(n?100*done/n:0)+'%';$('currentKeyword').textContent=n&&s.index<n?s.keywords[s.index]+' · page '+(s.page||1):'Not started';$('message').textContent=s.message||'Import your keywords and start a research session.';
  for(const id of inputIds)$(id).disabled=running||(['keywords','import','clearKeywords'].includes(id)&&locked);updateSelection();for(const id of ['autoImport','appendImport','applyImport'])$(id).disabled=locked;
  updateNewSearch();$('launch').disabled=locked;$('retryRun').disabled=st!=='paused';$('projectName').disabled=locked;$('editRun').disabled=st!=='paused';$('start').disabled=locked;$('pause').disabled=!running;$('resume').disabled=st!=='paused';$('stop').disabled=!locked;$('partial').hidden=!(st==='paused'&&s.latest&&!s.restricted);
  $('openTab').disabled=s.tabId==null;
  $('log').replaceChildren();if(!s.log?.length){const p=document.createElement('p');p.className='muted';p.textContent='No activity yet.';$('log').append(p);}else for(const e of s.log){const div=document.createElement('div');div.className='logItem';const t=document.createElement('time');t.textContent=new Date(e.at).toLocaleTimeString();const span=document.createElement('span');span.textContent=e.text;div.append(t,span);$('log').append(div);}
  updateCountdown();renderLive(s);renderQueue();rules();
}
const stageLabels={opening:'Opening Google', 'waiting-data':'Collecting selected data',observing:'Observation window',stabilizing:'Validation',saving:'Saving',delay:'Next keyword delay',complete:'Complete',paused:'Paused'};
const steps=[['opening','Open Google'],['waiting-data','Collect'],['observing','Observe'],['stabilizing','Validate'],['saving','Save'],['delay','Next keyword']];
function renderLive(s){
 const stage=s.stage||s.status||'idle',selectedConfig=SERPConfig.selection(s.settings?.selection),running=['collecting','waiting'].includes(s.status);
 $('liveDot').classList.toggle('running',running);$('liveStage').textContent=stageLabels[stage]||stage.charAt(0).toUpperCase()+stage.slice(1);
 $('scans').textContent=s.scanCount||0;$('stableScans').textContent=s.stable!=null?s.stable+' / 3':'—';
 const tl=$('liveTimeline');tl.replaceChildren();const activeIndex=steps.findIndex(([k])=>k===stage);
 for(let i=0;i<steps.length;i++){const el=document.createElement('span');el.className='liveStep'+(i===activeIndex?' current':(i<activeIndex||stage==='complete')?' done':'');el.textContent=steps[i][1];tl.append(el);}
 const features=$('liveFeatures');features.replaceChildren();
 for(const [k,label] of categories){const row=document.createElement('div');row.className='featureRow';const name=document.createElement('span'),status=document.createElement('b');name.textContent=label;const c=s.counts?.[k];let labelText='Off';if(selectedConfig[k]){if(s.counts){labelText=k==='ahrefs'?s.counts.ahrefs+'/'+s.counts.organic:c>0?'Detected '+c:s.features?.detection?.[k]?'Block captured':'Not detected';status.className=(c>0||s.features?.detection?.[k]?'ok':'');}else labelText=running?'Scanning…':'Selected';if((s.features?.pending||[]).includes(label)){labelText='Loading';status.className='waiting';}}status.textContent=labelText;row.append(name,status);features.append(row);}
 const details=$('liveDetails');details.hidden=!s.latest;details.textContent=s.latest?'Last snapshot: '+(s.latest.documentState||'ready')+' · '+(s.latest.organic?.length||0)+' organic rows'+(s.features?.notes?.length?' · '+s.features.notes.join(' '):'')+(s.latest.url?' · '+s.latest.url:''):'';
 const preview=$('livePreview'),previewRows=$('liveResultRows');preview.hidden=!s.latest?.organic?.length;previewRows.replaceChildren();previewRows.className='liveResultRows';for(const result of (s.latest?.organic||[]).slice(0,10)){const row=document.createElement('div');row.className='liveResult';const rank=document.createElement('span'),body=document.createElement('div'),title=document.createElement('strong'),domain=document.createElement('small'),metric=document.createElement('span');rank.textContent='#'+result.position;title.textContent=result.title||result.url;domain.textContent=result.domain;body.append(title,domain);metric.className='metric';metric.title=Object.entries(result.ahrefs.metrics).map(([key,v])=>SERPConfig.metrics[key]+' '+v).join(' • ');metric.textContent=result.ahrefs.status==='not_selected'?'Ahrefs off':result.ahrefs.status==='detected'?'DR '+(result.ahrefs.metrics.domainRating||'—')+' · UR '+(result.ahrefs.metrics.urlRating||'—'):'DR pending';row.append(rank,body,metric);previewRows.append(row);}
 updateCountdown();
}
function updateCountdown(){
 const now=Date.now(),stage=state.stage;let countdown='—';
 if(state.status==='waiting'&&state.waitUntil)countdown=(state.attempt?'Retry in ':'Next in ')+Math.max(0,Math.ceil((state.waitUntil-now)/1000))+'s';
 else if(state.status==='collecting'&&stage==='observing'&&state.readySince!=null)countdown='Observe '+Math.max(0,Math.ceil(((state.settings?.minObserve||10)*1000-(now-state.readySince))/1000))+'s';
 else if(state.status==='collecting'&&stage==='stabilizing')countdown='Stable '+(state.stable||0)+'/3';
 else if(state.status==='collecting')countdown='Scanning…';
 $('countdown').textContent=countdown;
 const cfg=state.settings||{},elapsed=(now-state.startedAt)/1000;
 const eta=state.completed&&state.createdAt?Math.max(0,Math.round(((now-Date.parse(state.createdAt))/60000)/state.completed*(state.keywords.length-state.completed))):null;
 $('eta').textContent=state.status==='collecting'?'Attempt '+((state.attempt||0)+1)+' · '+Math.max(0,Math.ceil(cfg.timeout-elapsed))+'s left in this attempt · '+(eta==null?'Estimating time…':'Estimated '+eta+' min left'):'';

 $('pageTime').textContent=state.startedAt?Math.max(0,Math.floor(((['collecting','waiting'].includes(state.status)?now:state.lastSnapshotAt||now)-state.startedAt)/1000))+'s':'—';
 $('lastScan').textContent=state.lastSnapshotAt?Math.max(0,Math.floor((now-state.lastSnapshotAt)/1000))+'s ago':'—';
}
setInterval(updateCountdown,500);
// Dashboard keeps a foreground polling channel to the service worker. It requests
// fresh background-tab scans; the content script still works if dashboard closes.
setInterval(()=>{if(['collecting','waiting'].includes(state.status))chrome.runtime.sendMessage({type:'TICK'}).then(r=>{if(r?.error)error(r.error)}).catch(e=>error(e.message));},2000);
let project='',projects=[],generation=0;
function show(page){
 document.querySelectorAll('.view').forEach(el=>el.classList.toggle('active',el.id===page));
 document.querySelectorAll('nav button').forEach(el=>el.classList.toggle('active',el.dataset.page===page));
 window.scrollTo(0,0);
}
document.querySelectorAll('nav button').forEach(b=>b.onclick=()=>show(b.dataset.page));
for(const [id,page] of Object.entries({goLive:'monitor',goNew:'new',goSettings:'settings',backNew:'new',editRun:'new',inspect:'overview'}))$(id).onclick=()=>show(page);
$('launch').onclick=()=>$('start').click();$('retryRun').onclick=()=>$('resume').click();
function rules(){
 const c=config();$('modeHelp').textContent={strict:'Retry incomplete pages, then pause for review.',smart:'Retry incomplete pages, then flag partial or failed and continue.',fast:'Save the first usable capture as partial. No stability checks or automatic retries.'}[c.mode];
 $('timing').textContent=c.pages+' page(s) · '+c.delayMin+'–'+c.delayMax+'s delay · '+c.timeout+'s per attempt';
 $('retries').disabled=c.mode==='fast'||['waiting','collecting'].includes(state.status);
}
function table(root,headers,rows){
 root.replaceChildren();if(!rows.length){root.textContent='No records yet.';return;}
 const t=document.createElement('table');
 for(const [i,row] of [headers,...rows].entries()){const tr=t.insertRow();for(const x of row){const cell=document.createElement(i?'td':'th');if(x instanceof Node)cell.append(x);else cell.textContent=x??'—';tr.append(cell);}}root.append(t);
}
function renderQueue(){
 const start=Math.max(0,(state.index||0)-3);
 const entries=(state.keywords||[]).slice(start,start+25).map((q,j)=>[q,start+j<(state.completed||0)?'Saved':start+j===state.index?state.status:'Queued']);
 table($('queueList'),['Keyword','Stage'],entries);
}
function viewResults(){
 const m=projects.find(x=>x.id===project);
 $('overviewText').textContent=m?m.name+' · '+m.completed+' / '+m.total+' processed · '+m.status:'Start a research project to see your results.';
 const issues=results.filter(r=>r.status!=='complete');
 for(const [id,st] of [['good','complete'],['partialCount','partial'],['failed','failed']])$(id).textContent=results.filter(x=>x.status===st).length;
 $('remaining').textContent=m?m.total-m.completed:0;
 const a=results.map(Insights.analyze).sort((x,y)=>(y.score??-1)-(x.score??-1));
 table($('opportunities'),['Keyword','Score','Opportunity','DR coverage','Avg DR','Median','DR < 10','Intent','Paid activity','AI'],a.map(x=>[x.keyword,x.score,x.band,x.coverage,x.avg,x.median,x.weak,x.intent,x.competition,x.ai]));
 table($('issues'),['Keyword','Status','Reason'],a.filter(x=>x.status!=='complete').map(x=>[x.keyword,x.status,x.reason]));
 $('rerun').disabled=!issues.length;$('savedCount').textContent=results.length+' saved';
 for(const id of ['excel','csv','json'])$(id).disabled=!results.length;
 for(const id of ['clone','rename','remove'])$(id).disabled=!m||id==='remove'&&m.id===state.runId;
 $('resultRows').replaceChildren();
 for(const r of results){const tr=$('resultRows').insertRow(),button=document.createElement('button');button.className='textButton';button.textContent=r.keyword;button.onclick=()=>{const pre=document.createElement('pre');pre.textContent=JSON.stringify({summary:Insights.analyze(r),pages:r.pages},null,2);$('details').replaceChildren(pre);};tr.insertCell().append(button);for(const x of [r.pages.reduce((n,p)=>n+p.counts.organic,0),r.pages.reduce((n,p)=>n+p.counts.ahrefs,0),r.status])tr.insertCell().textContent=x;}
}
async function refreshResults(){
 const g=++generation,db=chrome.storage.local;
 const ids=(await db.getKeys()).filter(k=>k.startsWith('project.'));
 const entries=Object.values(await db.get(ids)).sort((a,b)=>String(b.date).localeCompare(a.date));
 if(g!==generation)return;projects=entries;
 if(!projects.some(x=>x.id===project))project=projects[0]?.id||'';
 $('projects').replaceChildren(...projects.map(m=>new Option(m.name+' · '+m.completed+'/'+m.total+' · '+new Date(m.date).toLocaleString(),m.id)));$('projects').value=project;
 const m=projects.find(x=>x.id===project),rows=results[0]?._id===project&&results.length<=(m?.completed||0)?results.slice():[];
 for(let i=rows.length;i<(m?.completed||0);i+=100){
 const keys=Array.from({length:Math.min(100,m.completed-i)},(_,j)=>'run.'+project+'.'+(i+j));
 const data=await db.get(keys);if(g!==generation)return;for(const k of keys)if(data[k]){Object.defineProperty(data[k],"_id",{value:project});rows.push(data[k]);}
 }
 results=rows;viewResults();globalThis.updateAhrefsReport?.(rows,m);
}
function reuse(list){
 if(['collecting','waiting','paused'].includes(state.status))return error('Finish or stop the current run first. Completed keywords stay saved.');
 const m=projects.find(x=>x.id===project);fillSettings(m.settings);$('keywords').value=list.join('\n');$('projectName').value=m.name+' copy';keyCount();rules();saveDraft();show('new');
}
$('rerun').onclick=()=>reuse(results.filter(x=>x.status!=='complete').map(x=>x.keyword));
$('clone').onclick=async()=>{const data=await chrome.storage.local.get('keys.'+project);reuse(data['keys.'+project]||results.map(x=>x.keyword));};
$('projects').onchange=()=>{project=$('projects').value;$('details').replaceChildren();refreshResults();};
$('activeProject').onclick=()=>{project=state.runId;refreshResults();};
$('remove').onclick=async()=>{if(project===state.runId||!confirm('Permanently delete this archived project and its results?'))return;const id=project;await chrome.storage.local.remove((await chrome.storage.local.getKeys()).filter(k=>k==='project.'+id||k==='keys.'+id||k.startsWith('run.'+id+'.')));$('details').replaceChildren();await refreshResults();};
$('rename').onclick=async()=>{const m=projects.find(x=>x.id===project),name=prompt('Project name',m.name)?.trim();if(name)await send('RENAME',{id:project,name});await refreshResults();};
for(const id of ['excel','csv','json'])$(id).onclick=()=>{try{SERPExport[id==='excel'?'xlsx':id](results);}catch(e){error(e.message);}};
chrome.storage.onChanged.addListener((changes,area)=>{
 if(area!=='local')return;
 const s=changes['serp.state']?.newValue;if(s){const prev=state;render(s);if(s.runId!==prev.runId||s.completed!==prev.completed||s.status!==prev.status)refreshResults();}
});
window.addEventListener('unhandledrejection',e=>error(e.reason?.message||String(e.reason)));
(async()=>{
 const s=await send('GET');if(!s)return;
 const draft=(await chrome.storage.local.get('serp.draft'))['serp.draft'],active=['collecting','waiting','paused'].includes(s.status);
 fillSettings(active?s.settings:draft?.settings||s.settings);
 $('keywords').value=active?s.keywords.join('\n'):draft?.keywords||'';
 $('projectName').value=active?s.name||'':draft?.name||'';
 keyCount();render(s);project=s.runId;await refreshResults();show(active?'monitor':projects.length?'overview':'new');
})();
