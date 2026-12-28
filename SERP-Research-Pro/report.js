(function installReport(){
'use strict';
const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const groups=[
 ['Domain',[['domainRating','DR'],['ahrefsRank','AR'],['domainRP','RP'],['domainRD','RD'],['domainKeywords','KW'],['domainTraffic','ST','domainTrafficValue']]],
 ['Page',[['urlRating','UR'],['pageRP','RP'],['referringDomains','RD'],['organicKeywords','KW'],['organicTraffic','ST','trafficValue'],['words','Words']]]
];
const keys=groups.flatMap(g=>g[1].flatMap(([k,l,v])=>v?[k,v]:[k]));
function link(url,title){
 try{const u=new URL(url);if(['https:','http:'].includes(u.protocol))return '<a target="_blank" rel="noopener noreferrer" href="'+esc(u.href)+'">'+esc(title)+'</a>';}catch{}
 return esc(title);
}
function value(p,r,k){
 const m=r.ahrefs?.metrics||{};
 if(p.selection?.ahrefs===false||p.fields?.[k]==='off')return '<span class="dim">Off</span>';
 if(r.ahrefs?.conflicts?.includes(k))return '<span class="warn">Conflict</span>';
 const v=m[k];return v==null||v===''?'<span class="dim">—</span>':esc(v);
}
function result(p,r,idx){
 const m=r.ahrefs?.metrics||{};
 const missing=keys.filter(k=>p.selection?.ahrefs!==false&&p.fields?.[k]!=='off'&&(m[k]==null||m[k]===''));
 const label=p.selection?.ahrefs===false?'Ahrefs off':missing.length?missing.length+' missing':'';
 const bs=['domainBacklinks','backlinks'].filter(k=>m[k]!=null&&p.fields?.[k]!=='off').map(k=>(k==='domainBacklinks'?'Domain':'Page')+' BL '+esc(m[k])).join(' · ');
 const cells=groups.map(([,cols])=>cols.map(([key,name,sub],j)=>'<td class="metric '+(!j?'edge':'')+'"><span class="ml">'+name+'</span><b>'+value(p,r,key)+'</b>'+(sub?'<small>'+value(p,r,sub)+'</small>':'')+'</td>').join('')).join('');
 const detail=r.ahrefs?.raw?'<details><summary>Toolbar text</summary>'+esc(r.ahrefs.raw)+'</details>':'';
 return '<tr class="entry"><td class="position">'+esc(r.position??idx+1)+'<small>P'+esc(p.page||1)+'</small></td><td class="website"><div class="host">'+esc(r.domain)+'</div><div class="resultTitle">'+link(r.url,r.title||r.domain||r.url)+'</div><div class="url">'+link(r.url,r.url)+'</div>'+(r.description?'<div class="snippet">'+esc(r.description)+'</div>':'')+(label?'<span class="warn">'+esc(label)+'</span>':'')+(bs?'<div>'+bs+'</div>':'')+detail+'</td>'+cells+'</tr>';
}
function render(records,opts={}){
 const q=String(opts.query||'').trim().toLowerCase();let count=0,covered=0,groupsShown=0,html='';
 for(const [i,record] of records.entries()){
  if(opts.keyword!==undefined&&opts.keyword!==''&&Number(opts.keyword)!==i)continue;
  const match=String(record.keyword).toLowerCase().includes(q);
  const lines=record.pages.flatMap(p=>(p.organic||[]).map((r,j)=>({p,r,j}))).filter(({r})=>match||[r.domain,r.url,r.title,r.description].some(x=>String(x||'').toLowerCase().includes(q)));
  if(!lines.length&&!match)continue;
  const errors=[...new Set(record.pages.map(p=>p.partialReason).filter(Boolean))];
  groupsShown++;count+=lines.length;
  covered+=lines.filter(({r})=>Object.keys(r.ahrefs?.metrics||{}).length).length;
  html+='<tbody><tr class="kw"><th scope="rowgroup" colspan="14"><div>'+esc(record.keyword)+' <small>'+lines.length+' results · '+esc(record.status||'')+'</small></div>'+(errors.length?'<div class="warn">'+esc(errors.join(' · '))+'</div>':'')+'</th></tr>';
  html+=lines.length?lines.map(({p,r,j})=>result(p,r,j)).join(''):'<tr><td colspan="14">No organic rows captured for this keyword.</td></tr>';
  html+='</tbody>';
 }
 const headers=groups.map(([,cols])=>cols.map(([k,name,sub],i)=>'<th scope="col" class="'+(i===0?'edge':'')+'" title="'+esc(SERPConfig.metrics[k])+'">'+name+(sub?'<small>Value $</small>':'')+'</th>').join('')).join('');
 return '<section class="serpReport"><div class="reportSummary">'+groupsShown+' keywords · '+count+' results · '+covered+' with Ahrefs data</div><div class="reportScroll">'+(html?'<table aria-label="Ahrefs results grouped by keyword"><thead><tr><th rowspan="2">Rank</th><th rowspan="2">Website &amp; search result</th><th class="edge group" colspan="6" scope="colgroup">Domain</th><th class="edge group pg" colspan="6" scope="colgroup">Page</th></tr><tr>'+headers+'</tr></thead>'+html+'</table>':'<p>No matching saved results.</p>')+'</div><p class="legend">Rank is per Google page. ST shows traffic with its dollar value underneath. A dash means missing data. Off means excluded. N/A and zero are preserved as displayed.</p></section>';
}
function number(v){
 const x=String(v??'').replace(/[,$\s]/g,'').match(/^(\d+(?:\.\d+)?)([KMBT])?$/i);
 return x?Number(x[1])*({K:1000,M:1e6,B:1e9,T:1e12}[x[2]?.toUpperCase()]||1):null;
}
const limits=[['dr','Domain DR','domainRating'],['traffic','Domain organic traffic','domainTraffic'],['page','Page organic traffic','organicTraffic']];
function collect(records,f){
 const domains=new Map(),filtered=[],all=new Set(),missing=new Set();
 let total=0;
 const q=(f.query||'').trim().toLowerCase();
 records.forEach((record,i)=>{
 if(f.keyword!==''&&f.keyword!=null&&Number(f.keyword)!==i)return;
 const pages=[];
 for(const p of record.pages){
 const organic=[];
 for(const r of p.organic){
 let host=String(r.domain||'').toLowerCase().replace(/^www\./,'');
 if(!host)try{host=new URL(r.url).hostname.replace(/^www\./,'')}catch{host='Unknown'}
 if(q&&![record.keyword,host,r.url,r.title,r.description].some(x=>String(x||'').toLowerCase().includes(q)))continue;
 if(f.host&&host!==f.host)continue;
 if(f.saved&&!f.stars?.[host])continue;
 if(f.complete&&record.status!=='complete')continue;
 const m=r.ahrefs?.metrics||{},v={};
 for(const [k,,field] of limits)v[k]=p.selection?.ahrefs===false||p.fields?.[field]==='off'||r.ahrefs?.conflicts?.includes(field)?null:number(m[field]);
 if(v.dr>100)v.dr=null;
 all.add(host);if(v.dr===null||v.traffic===null)missing.add(host);
 if(limits.some(([k])=>['Min','Max'].some(side=>{
 const bound=number(f[k+side]);return bound!==null&&(v[k]===null||(side==='Min'?v[k]<bound:v[k]>bound));
 })))continue;
 organic.push(r);total++;
 const row={r,p,v,keyword:record.keyword,status:record.status};
 if(!domains.has(host))domains.set(host,{host,rows:[],terms:new Set(),urls:new Set(),best:row,latest:row});
 const g=domains.get(host);g.rows.push(row);g.terms.add(record.keyword);g.urls.add(r.url);
 if((v.page??-1)>(g.best.v.page??-1))g.best=row;
 if((p.capturedAt||'')>=(g.latest.p.capturedAt||''))g.latest=row;
 }
 if(organic.length)pages.push({...p,organic});
 }
 if(pages.length)filtered.push({...record,pages});
 else if(!record.pages.some(p=>p.organic.length)&&!f.saved&&!f.host&&!q&&(!f.complete||record.status==='complete')&&!limits.some(([k])=>number(f[k+'Min'])!==null||number(f[k+'Max'])!==null))filtered.push(record);
 });
 const sorted=[...domains.values()].sort((a,b)=>{
 const val=g=>f.sort==='terms'?g.terms.size:f.sort==='page'?g.best.v.page:f.sort==='dr'?g.latest.v.dr:g.latest.v.traffic;
 const x=val(a),y=val(b);return (x==null)-(y==null)||(f.sort==='dr'?x-y:y-x)||a.host.localeCompare(b.host);
 });
 return {filtered,sorted,total,all:all.size,missing:missing.size};
}
function csv(data){
 if(data.ideas)return encodeRows(data.ideas);
 const rows=[['Domain','Keyword','SERP page','Rank','Title','URL','Status',...keys]];
 for(const g of data.sorted)for(const x of g.rows)rows.push([g.host,x.keyword,x.p.page,x.r.position,x.r.title,x.r.url,x.status,...keys.map(k=>x.r.ahrefs?.metrics?.[k])]);
 return encodeRows(rows);
}
function encodeRows(rows){
 return '\uFEFF'+rows.map(row=>row.map(x=>{let v=String(x??'');if(/^\s*[=+@-]/.test(v))v="'"+v;return '"'+v.replace(/"/g,'""')+'"';}).join(',')).join('\r\n');
}
function download(data,type,name){
 const href=URL.createObjectURL(new Blob([data],{type})),a=document.createElement('a');a.href=href;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(href),10000);
}
function mount(root,records,init={},offline=false){
 const presets={drMax:'30',trafficMin:'1000'};
 let f={keyword:'',sort:'traffic',mode:'results',...init},data,delay;
 f.stars=Object.assign(Object.create(null),init.stars||{});
 const fields=limits.map(([k,label])=>'<fieldset><legend>'+label+'</legend>'+['Min','Max'].map(side=>'<input aria-label="'+label+' '+side+'" data-key="'+k+side+'" inputmode="decimal" placeholder="'+side+'">').join('')+'</fieldset>').join('');
 root.innerHTML='<section class="finder"><div class="switcher"><button data-do="results">SERP results</button><button data-do="ideas">Keyword Ideas</button><button data-do="domains">Low DR dashboard</button><button data-do="starred">★ Shortlist</button></div><div class="look"><label>Keyword<select data-key="keyword"><option value="">All keywords</option>'+records.map((r,i)=>'<option value="'+i+'">'+esc(r.keyword)+'</option>').join('')+'</select></label><label>Search results<input type="search" data-key="query" placeholder="Keyword, domain, title or URL"></label></div><div class="ranges">'+fields+'</div><div class="tools"><button data-do="preset">DR ≤ 30 · Traffic ≥ 1K</button><button data-do="clear">Clear filters</button><label><input type="checkbox" data-key="complete"> Complete only</label><button data-do="csv">Filtered CSV</button>'+(offline?'<button data-do="save">Save working HTML</button>':'')+'</div><div class="advice"></div><div class="studyHead"><h3>Websites to study</h3><select aria-label="Sort domains" data-key="sort"><option value="traffic">Highest domain traffic</option><option value="dr">Lowest DR</option><option value="page">Highest page traffic</option><option value="terms">Most matched keywords</option></select></div><div class="output"></div></section>';
 const el=s=>root.querySelector(s),inputs=[...root.querySelectorAll('[data-key]')];
 const fmt=x=>x==null?'—':x.toLocaleString('en-US');
 function sync(){
 for(const x of inputs){const k=x.dataset.key;if(x.type==='checkbox')x.checked=!!f[k];else x.value=f[k]??'';}
 paint();
 }
 function paint(){
 clearTimeout(delay);
 const area=el('.output'),advice=el('.advice'),sites=f.mode==='domains';
 for(const b of root.querySelectorAll('.switcher button'))b.setAttribute('aria-pressed',String(b.dataset.do===f.mode));
 el('.studyHead').hidden=!sites;
 const ideas=f.mode==='ideas';
 for(const selector of ['.ranges','[data-do="preset"]','[data-key="complete"]']) {
   const node=el(selector);
   (node.type==='checkbox'?node.parentElement:node).hidden=ideas;
 }
 el('[data-key="query"]').placeholder=ideas?'Keyword or suggestion':'Keyword, domain, title or URL';
 if(ideas){
   const rows=[],q=(f.query||'').trim().toLowerCase();
   records.forEach((record,index)=>{
     if(f.keyword!==''&&String(index)!==String(f.keyword))return;
     const seen=new Map();
     for(const p of record.pages)for(const x of p.extra?.ideas||[]){
       const key=x.text.toLowerCase();
       if(!key.includes(q)&&!record.keyword.toLowerCase().includes(q))continue;
       if(!seen.has(key))seen.set(key,[record.keyword,x.text,new Set()]);
       seen.get(key)[2].add(p.page);
     }
     for(const [seed,idea,pages] of seen.values())rows.push([seed,idea,[...pages].join(', ')]);
   });
   const labels=['Search keyword','Ahrefs keyword idea','SERP pages'];
   data={ideas:[labels,...rows]};
   advice.textContent=rows.length?rows.length+' suggestions · Duplicates combined per search keyword.':
     q?'No matching suggestions.':'No ideas captured. Enable Ahrefs Keyword Ideas and keep the toolbar’s Keyword Ideas tab visible during a new search.';
   area.innerHTML='<div class="ideaList"><table><thead><tr>'+labels.map(x=>'<th>'+x+'</th>').join('')+'</tr></thead><tbody>'+rows.map(row=>'<tr>'+row.map(x=>'<td>'+esc(x)+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>';
   return;
 }

 for(const [k,label] of limits){
 const lo=number(f[k+'Min']),hi=number(f[k+'Max']);
 if(['Min','Max'].some(s=>String(f[k+s]??'').trim()&&number(f[k+s])===null)||(lo!==null&&hi!==null&&lo>hi)||(k==='dr'&&Math.max(lo,hi)>100)){
 data=null;area.replaceChildren();advice.textContent='Check '+label+' bounds. Use positive numbers or zero, with Min ≤ Max. DR ranges from 0 to 100.';return;
 }}
 data=collect(records,f);
 advice.textContent=(f.host?'Showing '+f.host+' only. Clear filters to return. ':'')+'ST estimates monthly organic clicks. Use 1000 or 1K. Missing values are excluded when a range is active.';
 if(!sites){area.innerHTML=render(data.filtered);return;}
 const html=data.sorted.map((g,i)=>{
 const x=g.latest.v,b=g.best;
 return '<tr><td><button data-star="'+i+'" aria-label="Shortlist '+esc(g.host)+'" aria-pressed="'+!!f.stars[g.host]+'">'+(f.stars[g.host]?'★':'☆')+'</button></td><td><button class="domainLink" data-host="'+i+'">'+esc(g.host)+'</button><small>'+g.urls.size+' URL(s) · '+g.terms.size+' keyword(s)</small></td><td>'+fmt(x.dr)+'</td><td><b>'+fmt(x.traffic)+'</b></td><td>'+fmt(b.v.page)+'</td><td>'+link(b.r.url,b.r.title||b.r.url)+'<small>'+esc(b.keyword)+' · P'+esc(b.p.page)+' #'+esc(b.r.position)+' · '+esc(b.status)+'</small></td></tr>';
 }).join('');
 area.innerHTML='<div class="statsMine">'+[['Matching domains',data.sorted.length],['Matching results',data.total],['Matched keywords',new Set(data.filtered.filter(r=>r.pages.some(p=>p.organic.length)).map(r=>r.keyword)).size],['Shortlisted',Object.keys(f.stars).length]].map(([k,v])=>'<div>'+k+'<strong>'+fmt(v)+'</strong></div>').join('')+'</div><div class="studyTable"><table><thead><tr><th>Save</th><th>Website</th><th>DR</th><th>Domain ST</th><th>Best page ST</th><th>Highest-traffic matched page</th></tr></thead><tbody>'+html+'</tbody></table>'+(html?'':'<p>No matches. Try clearing the ranges or capture Domain DR and Domain ST.</p>')+'</div><p class="captionMine">Select a domain for its matching SERPs. Domain metrics use the latest matching observation per hostname, ignoring www. Traffic is never summed. Best page is from captured URLs only. '+data.missing+' of '+data.all+' candidate domains have at least one row missing DR or Domain ST. '+(offline?'Save working HTML to keep filters and stars.':'Download full HTML to keep filters and stars.')+'</p>';
 }
 for(const x of inputs)x.addEventListener(x.tagName==='SELECT'||x.type==='checkbox'?'change':'input',()=>{f[x.dataset.key]=x.type==='checkbox'?x.checked:x.value;clearTimeout(delay);delay=setTimeout(paint,120);});
 root.onclick=e=>{
 const b=e.target.closest('button');if(!b)return;
 const action=b.dataset.do,stars=f.stars;
 if(action==='csv'||action==='save'){paint();if(!data)return;
 if(action==='csv')download(csv(data),'text/csv;charset=utf-8',data.ideas?'Ahrefs-keyword-ideas.csv':'Filtered-results.csv');
 else download(documentHtml(records,document.querySelector('h1').textContent,document.querySelector('style').textContent,f),'text/html;charset=utf-8','Ahrefs-working.html');
 return;}
 if(action==='clear')f={mode:f.mode,sort:'traffic',keyword:'',stars,saved:f.mode==='starred'};
 if(action==='domains'||action==='preset')f={mode:'domains',sort:'traffic',keyword:'',stars,...presets};
 if(action==='ideas')f={mode:'ideas',keyword:f.keyword??'',stars};
 if(action==='results')f={mode:'results',sort:'traffic',keyword:'',stars};
 if(action==='starred')f={mode:'starred',saved:true,sort:'traffic',keyword:'',stars};
 if(b.dataset.star!==undefined){const host=data.sorted[+b.dataset.star].host;if(stars[host])delete stars[host];else stars[host]=true;}
 if(b.dataset.host!==undefined){f.host=data.sorted[+b.dataset.host].host;f.mode='results';}
 sync();
 };
 sync();return ()=>({...f,stars:{...f.stars}});
}
function documentHtml(records,name,css,init={mode:'domains',drMax:'30',trafficMin:'1000'}){
 const safe=o=>JSON.stringify(o).replace(/</g,'\\u003c').replace(/\u2028/g,'\\u2028').replace(/\u2029/g,'\\u2029');
 const compact=records.map(r=>({keyword:r.keyword,status:r.status,pages:r.pages.map(p=>({page:p.page,extra:{ideas:p.extra?.ideas||[]},partialReason:p.partialReason,capturedAt:p.capturedAt,selection:p.selection,fields:p.fields,organic:p.organic.map(({title,domain,position,url,description,ahrefs})=>({title,domain,position,url,description,ahrefs}))}))}));
 const style=css.includes('/* offline */')?css:css+'\n/* offline */ body{background:#f2f5f8;color:#182f45;font:14px system-ui;margin:0 auto;max-width:1650px;padding:clamp(12px,3vw,38px)}h1{font-size:24px;margin:0 0 18px;overflow-wrap:anywhere}';
 return '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="referrer" content="no-referrer"><title>'+esc(name)+' — Ahrefs Report</title><style>'+style+'</style></head><body><h1>'+esc(name)+'</h1><div id="study"></div><noscript>Open this file in Chrome with JavaScript enabled.</noscript><script>const SERPConfig={metrics:'+safe(SERPConfig.metrics)+'};('+installReport.toString()+')(); AhrefsReport.mount(document.getElementById("study"),'+safe(compact)+','+safe(init)+',true);<\/script></body></html>';
}
globalThis.AhrefsReport={render,documentHtml,mount,collect,number,csv};
})();
