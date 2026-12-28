window.addEventListener('load',()=>{
 const out=document.getElementById('outcome');
 try{
 const d=SERPParser.snapshot(SERPConfig.defaults,SERPConfig.fields());
 const sample=SERPParser.parseMetrics('DOMAIN DR 91 AR 833 RP 55.8K RD 3.2K KW 20.7K ST 455.3K 371.8K$ PAGE UR 0 RP 0 RD 0 KW 0 ST 0 0$ Words N/A');
 const tests={'Domain and page columns':sample.domainRating==='91'&&sample.ahrefsRank==='833'&&sample.domainRP==='55.8K'&&sample.domainRD==='3.2K'&&sample.referringDomains==='0'&&sample.urlRating==='0'&&sample.words==='N/A'&&sample.domainTrafficValue==='371.8K$'&&sample.trafficValue==='0$','Organic rows':d.organic.length===2,'First DR':d.organic[0]?.ahrefs.metrics.domainRating==='51','Reversed DR and UR':d.organic[1]?.ahrefs.metrics.domainRating==='33'&&d.organic[1]?.ahrefs.metrics.urlRating==='16','Snippets':d.organic.filter(x=>x.description).length===2,'AI citation':d.aiOverview.some(b=>b.links.some(l=>l.url.includes('example.org/guide'))),'Shopping price':d.shopping.items.some(x=>x.price==='$4.50'),'PAA':d.paa.questions.length===1,'Hidden metric':SERPParser.snapshot(SERPConfig.defaults,{domainRating:'off'}).organic.every(x=>!x.ahrefs.metrics.domainRating)};
 for(const [name,pass] of Object.entries(tests)){const p=document.createElement('p');p.textContent=(pass?'PASS — ':'CHECK — ')+name;document.getElementById('checks').append(p);}
 out.textContent=Object.values(tests).filter(Boolean).length+' / '+Object.keys(tests).length+' sample checks passed';
 }catch(e){out.textContent=e.message;}
});
