const vm=require('vm'),fs=require('fs'),assert=require('assert');
const read=n=>fs.readFileSync('SERP-Research-Pro/'+n,'utf8');
const html=read('dashboard.html'),ids={};
class Node{
 constructor(){this.style={};this.value='';this.checked=false;this.classList={toggle:()=>{}};this.dataset={};this.children=[];}
 set id(k){this._id=k;ids[k]=this}
 get id(){return this._id}
 append(...x){this.children.push(...x)}
 replaceChildren(...x){this.children=x}
 add(x){this.append(x)}
 insertRow(){return new Node}
 insertCell(){return new Node}
 addEventListener(){}
 focus(){this.focused=true}
 checkValidity(){return true}
 click(){return this.onclick?.()}
}
for(const [,tag,k] of html.matchAll(/(<[^>]*? id="([^"]+)"[^>]*>)/g)){const el=new Node;el.id=k;el.checked=tag.includes('checked');el.value=tag.match(/value="([^"]+)"/)?.[1]||'';}
for(const [k,v] of Object.entries({mode:'strict',pages:'1',country:'us',language:'en',retries:'1'}))ids[k].value=v;
const ctx={document:{getElementById:k=>ids[k],createElement:()=>new Node,querySelectorAll:()=>[]},Node,Option:Node,window:{addEventListener(){},scrollTo(){}},clearTimeout,setTimeout,setInterval:()=>{},URL,TextEncoder,TextDecoder,console,chrome:{storage:{local:{get:async()=>({}),getKeys:async()=>[],set:async()=>{}},onChanged:{addListener(){}}},runtime:{sendMessage:async()=>({ok:true,status:'idle',settings:{},keywords:[]})}}};
vm.createContext(ctx);for(const f of ['config.js','analysis.js','export.js','dashboard.js'])vm.runInContext(read(f),ctx);
setImmediate(()=>{assert(!ids.notice.textContent,ids.notice.textContent);assert.equal(ids.categories.children.length,17);ids.selectNone.click();assert.equal(vm.runInContext('Object.values(config().selection).some(Boolean)',ctx),false);ids.selectAll.click();assert.equal(vm.runInContext('Object.values(config().selection).every(Boolean)',ctx),true);vm.runInContext("render({status:'collecting',settings:config(),stage:'observing',counts:{organic:2,ahrefs:2},keywords:['test'],index:0,startedAt:Date.now(),readySince:Date.now()})",ctx);assert(ids.launch.disabled);console.log('Dashboard mock startup, 17 controls, selection, live rendering PASS')});

setImmediate(async()=>{
 ids.projectName.value='Packaging';
 ids.keywords.value='box';
 ids.delayMin.value='20';
 ids.autoImport.checked=true;
 let saved;
 ctx.chrome.storage.local.set=async obj=>{saved=obj['serp.draft']};
 ctx.confirm=()=>true;
 assert(ids.newSearch.disabled);
 await ids.newSearch.click();
 assert.equal(ids.keywords.value,'box');
 vm.runInContext("render({status:'complete',settings:config(),keywords:['box']})",ctx);
 assert(!ids.newSearch.disabled);
 ctx.confirm=()=>false;
 await ids.newSearch.click();
 assert.equal(ids.projectName.value,'Packaging');
 ctx.confirm=()=>true;
 await ids.newSearch.click();
 assert.equal(ids.keywordCount.textContent,'0 keywords');
 assert.equal(saved.name,'');
 assert.equal(saved.keywords,'');
 assert.equal(saved.settings.delayMin,20);
 assert(ids.keywords.focused&&ids.mapping.hidden&&!ids.autoImport.checked);
 console.log('New Search lock, cancel, reset and retained settings PASS');
});

setImmediate(()=>{
 const draw=s=>vm.runInContext('renderPause('+JSON.stringify(s)+')',ctx);
 draw({status:'paused',message:'Timed out',index:0,page:2,keywords:['gift boxes']});
 assert(!ids.pauseAlert.hidden&&ids.pauseContext.textContent.includes('gift boxes'));
 assert.equal(ids.pauseReason.textContent,'Timed out');
 assert.equal(ids.pauseAction.textContent,'Resume / Retry');
 draw({status:'paused',restricted:true});
 assert.equal(ids.pauseAction.textContent,'Open search tab');
 draw({status:'collecting'});
 assert(ids.pauseAlert.hidden);
 console.log('Pause alert visibility, context and actions PASS');
});
