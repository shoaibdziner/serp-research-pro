(()=>{
const num=x=>{
 const m=String(x??'').replace(/[$,\s]/g,'').match(/^(\d+(?:\.\d+)?)([kmbt])?$/i);
 return m?Number(m[1])*({K:1e3,M:1e6,B:1e9,T:1e12}[m[2]?.toUpperCase()]||1):null;
};
const mean=a=>a.length?+(a.reduce((s,x)=>s+x,0)/a.length).toFixed(2):null;
const normalize=s=>String(s).toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim();
function rankInfo(row,q){
 let u;try{u=new URL(row.url)}catch{return {}}
 let path=u.pathname;try{path=decodeURIComponent(path)}catch{}
 const match=s=>(' '+normalize(s)+' ').includes(' '+normalize(q)+' ');
 const type=path==='/'?'Homepage':/\/(products?|item|dp|sku|p)\//i.test(path)?'Product':/\/(collections?|categories|category|shop|c)\//i.test(path)?'Category':/\/(blog|news|guides?|articles?|posts?)\//i.test(path)?'Blog':'Other';
 return {type,titleMatch:match(row.title),urlMatch:match(u.hostname+' '+path),forum:/(^|\.)(reddit\.com|quora\.com|forums?\.)/i.test(u.hostname)||/\/forums?\//i.test(path)};
}
// Keep the same precedence for the live dashboard and every export.
function intentInfo(keyword){
 const rules=[
  [/\b(buy|order|price|wholesale|discount|sale|near me)\b/i,'Transactional','Product or quote page'],
  [/^(how|what|why|when|where|who|guide)\b/i,'Informational','Guide or FAQ'],
  [/\b(best|vs|reviews?|custom|compare)\b/i,'Commercial','Comparison or category page']
 ];
 for(const [pattern,intent,angle] of rules){
  const match=String(keyword).match(pattern);
  if(match)return {intent,cue:match[0],angle};
 }
 return {intent:'Mixed / unknown',cue:'No clear phrase',angle:'Review top ranking pages'};
}
function analyze(r){
 const p=r.pages,rows=[...new Map(p.flatMap(x=>x.organic).map(x=>[x.url,x])).values()];
 const vals=k=>rows.map(x=>num(x.ahrefs.metrics[k])).filter(x=>x!==null);
 const dr=vals('domainRating').filter(x=>x<=100).sort((a,b)=>a-b),n=dr.length,weak=dr.filter(x=>x<10).length,avg=mean(dr),mid=Math.floor(n/2);
 const median=n?mean([dr[mid],dr[Math.floor((n-1)/2)]]):null;
 const ads=p.reduce((s,x)=>s+x.searchAds.items.length,0),shop=p.reduce((s,x)=>s+x.shopping.items.length,0);
 const score=r.status==='complete'&&n>=5&&n===rows.length?Math.round(.6*(100-avg)+40*weak/n):null;
 const q=r.keyword,info=rows.map(x=>rankInfo(x,q));
 const presence=(k,fn)=>p.every(x=>x.selection?.[k]===false)?'Off':p.some(fn)?'Detected':'Not detected';
 const {intent}=intentInfo(q);
 const paid=p.some(x=>x.searchAds.blocks.length||x.shopping.blocks.length);
 const competition=p.every(x=>x.selection?.ads===false&&x.selection?.shopping===false)?'Off':ads+shop>=5?'High':ads+shop>=2?'Medium':ads+shop?'Low':paid?'Visible block':'Not detected';
 return {keyword:q,status:r.status,score,band:score===null?'Unscored':score>=65?'High':score>=40?'Medium':'Low',avg,median,min:dr[0]??null,max:dr[n-1]??null,weak,coverage:n+'/'+rows.length,rd:mean(vals('referringDomains')),intent,competition,ads,shop,ai:presence('ai',x=>x.aiOverview.length),sources:[...new Set(p.flatMap(x=>x.aiOverview.flatMap(b=>b.links.map(l=>{try{return new URL(l.url).hostname}catch{return ''}}))).filter(Boolean))].join(', '),titleHits:info.filter(x=>x.titleMatch).length,urlHits:info.filter(x=>x.urlMatch).length,forums:info.filter(x=>x.forum).length,reddit:rows.some(x=>/(^|\.)reddit\.com$/i.test(x.domain)),quora:rows.some(x=>/(^|\.)quora\.com$/i.test(x.domain)),reason:p.map(x=>x.partialReason).filter(Boolean).join(' | ')};
}
globalThis.Insights={num,rankInfo,analyze,intentInfo};
})();
