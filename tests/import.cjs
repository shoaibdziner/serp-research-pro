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
 checkValidity(){return true}
 click(){return this.onclick?.()}
}
for(const [,tag,k] of html.matchAll(/(<[^>]*? id="([^"]+)"[^>]*>)/g)){const el=new Node;el.id=k;el.checked=tag.includes('checked');el.value=tag.match(/value="([^"]+)"/)?.[1]||'';}
for(const [k,v] of Object.entries({mode:'strict',pages:'1',country:'us',language:'en',retries:'1'}))ids[k].value=v;
const ctx={document:{getElementById:k=>ids[k],createElement:()=>new Node,querySelectorAll:()=>[]},Node,Option:Node,window:{addEventListener(){},scrollTo(){}},clearTimeout,setTimeout,setInterval:()=>{},URL,TextEncoder,TextDecoder,console,chrome:{storage:{local:{get:async()=>({}),getKeys:async()=>[],set:async()=>{}},onChanged:{addListener(){}}},runtime:{sendMessage:async()=>({ok:true,status:'idle',settings:{},keywords:[]})}}};
vm.createContext(ctx);for(const f of ['config.js','analysis.js','export.js','importer.js','dashboard.js'])vm.runInContext(read(f),ctx);

setImmediate(async()=>{
const rows=[['Project'],['Volume','Search Term'],...Array.from({length:500},(_,i)=>[100,'Custom boxes '+i]),[12,' custom   BOXES 1 '],[]];
const runs=[];ctx.chrome.runtime.sendMessage=async msg=>{runs.push(msg);return {ok:true}};
ctx.SERPExport.readXlsx=async()=>rows;
ids.import.files=[{name:'keywords.xlsx'}];ids.autoImport.checked=true;
await ids.import.onchange();
assert.equal(runs.length,1,ids.notice.textContent);assert.equal(runs[0].type,'START');assert.equal(runs[0].keywords.length,500);assert.equal(ids.autoImport.checked,false);assert.equal(runs[0].keywords[499],'Custom boxes 499');
ids.keywords.value='';ids.autoImport.checked=true;ctx.SERPExport.readXlsx=async()=>[['Keyword','Query'],['a','b']];await ids.import.onchange();assert.equal(runs.length,1);assert.equal(ids.mapping.hidden,false);
ids.import.files=[{name:'test.csv',text:async()=>'Volume,Keyword\n40,"mailer, boxes"\n100,Rigid boxes'}];await ids.import.onchange();assert.equal(runs.length,1);assert.equal(ids.keywords.value,'mailer, boxes\nRigid boxes');
console.log('PASS 500 rows, duplicate, blank, ambiguous column, quoted CSV and one-shot run');
});
