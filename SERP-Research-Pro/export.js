(() => {
'use strict';
const enc=new TextEncoder(),dec=new TextDecoder();
const str=v=>typeof v==='object'&&v!==null?JSON.stringify(v):String(v??'');
const xml=v=>str(v).replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\uFFFE\uFFFF]/g,'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
const csvCell=v=>{let s=str(v);if(/^[\s]*[=+\-@]/.test(s))s="'"+s;return '"'+s.replace(/"/g,'""')+'"';};
const crcTable=Array.from({length:256},(_,n)=>{for(let k=0;k<8;k++)n=(n&1)?0xedb88320^(n>>>1):n>>>1;return n>>>0;});
function crc(a){let c=0xffffffff;for(const b of a)c=crcTable[(c^b)&255]^(c>>>8);return (c^0xffffffff)>>>0;}
function zip(files){
  let chunks=[],centrals=[],offset=0,size=0;
  for(const [name,content] of Object.entries(files)){
    const n=enc.encode(name),d=typeof content==='string'?enc.encode(content):content,c=crc(d);
    const h=new Uint8Array(30+n.length),v=new DataView(h.buffer);v.setUint32(0,0x04034b50,true);v.setUint16(4,20,true);v.setUint16(6,0x800,true);v.setUint32(14,c,true);v.setUint32(18,d.length,true);v.setUint32(22,d.length,true);v.setUint16(26,n.length,true);h.set(n,30);
    const ch=new Uint8Array(46+n.length),cv=new DataView(ch.buffer);cv.setUint32(0,0x02014b50,true);cv.setUint16(4,20,true);cv.setUint16(6,20,true);cv.setUint16(8,0x800,true);cv.setUint32(16,c,true);cv.setUint32(20,d.length,true);cv.setUint32(24,d.length,true);cv.setUint16(28,n.length,true);cv.setUint32(42,offset,true);ch.set(n,46);
    chunks.push(h,d);centrals.push(ch);offset+=h.length+d.length;size+=ch.length;
  }
  const end=new Uint8Array(22),ev=new DataView(end.buffer);ev.setUint32(0,0x06054b50,true);ev.setUint16(8,centrals.length,true);ev.setUint16(10,centrals.length,true);ev.setUint32(12,size,true);ev.setUint32(16,offset,true);
  return new Blob([...chunks,...centrals,end],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'});
}
function col(i){let n=i+1,s='';while(n){n--;s=String.fromCharCode(65+n%26)+s;n=Math.floor(n/26);}return s;}
function workbookStyles(ns){
  const colors=['FFFFFF','19374F','EFF5FA','D6F5E7','FFF0C8','FCE2E2','DCEAFF','EFE4FF','E9EDF2'];
  const fonts=['19374F','FFFFFF','19374F'].map((color,i)=>'<font>'+(i?'<b/>':'')+'<sz val="11"/><color rgb="FF'+color+'"/><name val="Calibri"/></font>');
  const fills=['<fill><patternFill patternType="none"/></fill>','<fill><patternFill patternType="gray125"/></fill>',
    ...colors.slice(1).map(c=>'<fill><patternFill patternType="solid"><fgColor rgb="FF'+c+'"/><bgColor indexed="64"/></patternFill></fill>')];
  const formats=colors.map((_,i)=>'<xf numFmtId="0" fontId="'+(i===1?1:i>=3?2:0)+'" fillId="'+(i?i+1:0)+'" borderId="0" xfId="0" applyFont="1" applyFill="1" applyAlignment="1"><alignment vertical="center"/></xf>');
  return '<styleSheet xmlns="'+ns+'"><fonts count="3">'+fonts.join('')+'</fonts><fills count="'+fills.length+'">'+fills.join('')+'</fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="'+formats.length+'">'+formats.join('')+'</cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>';
}
function worksheet(s,ns){
  const dashboard=s.name==='Keyword opportunities',head=s.rows[0];
  const widths=[44,12,18,17,13,13,13,23,18,18,28,38,16];
  const palette=new Map([['High',3],['Medium',4],['Low',5],['Unscored',8],['Transactional',3],['Commercial',6],['Informational',7],['Mixed / unknown',8]]);
  const pane=dashboard?'xSplit="1" ySplit="1" topLeftCell="B2" activePane="bottomRight"':'ySplit="1" topLeftCell="A2" activePane="bottomLeft"';
  const columns=head.map((h,j)=>{
    const w=dashboard?widths[j]:j===0?34:/text|reason|title|URL|description|domain|source|issue|idea|content angle/i.test(h)?42:21;
    return '<col min="'+(j+1)+'" max="'+(j+1)+'" width="'+w+'" customWidth="1"/>';
  });
  const rows=s.rows.map((row,r)=>{
    const cells=row.map((v,c)=>{
      const accent=['Intent','Idea intent','Opportunity'].includes(head[c])?palette.get(v):null;
      const style=r===0?1:accent??(dashboard&&r%2===0?2:0);
      const start='<c r="'+col(c)+(r+1)+'" s="'+style+'"';
      if(typeof v==='number'&&Number.isFinite(v))return start+'><v>'+v+'</v></c>';
      if(v==null)return start+'/>';
      return start+' t="inlineStr"><is><t xml:space="preserve">'+xml(str(v).slice(0,32767))+'</t></is></c>';
    });
    return '<row r="'+(r+1)+'"'+(!r||dashboard?' ht="'+(r?23:28)+'" customHeight="1"':'')+'>'+cells.join('')+'</row>';
  });
  return '<worksheet xmlns="'+ns+'"><sheetViews><sheetView workbookViewId="0"'+(dashboard?' showGridLines="0" zoomScale="85"':'')+'><pane '+pane+' state="frozen"/></sheetView></sheetViews><cols>'+columns.join('')+'</cols><sheetData>'+rows.join('')+'</sheetData><autoFilter ref="A1:'+col(head.length-1)+s.rows.length+'"/></worksheet>';
}
function workbook(sheets){
  const ns='http://schemas.openxmlformats.org/spreadsheetml/2006/main',rels='http://schemas.openxmlformats.org/officeDocument/2006/relationships';
  const files={'[Content_Types].xml':'<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>'+sheets.map((_,i)=>'<Override PartName="/xl/worksheets/sheet'+(i+1)+'.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>').join('')+'<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>',
    '_rels/.rels':'<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="'+rels+'/officeDocument" Target="xl/workbook.xml"/></Relationships>',
    'xl/workbook.xml':'<workbook xmlns="'+ns+'" xmlns:r="'+rels+'"><sheets>'+sheets.map((s,i)=>'<sheet name="'+xml(s.name)+'" sheetId="'+(i+1)+'" r:id="rId'+(i+1)+'"/>').join('')+'</sheets></workbook>',
    'xl/_rels/workbook.xml.rels':'<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'+sheets.map((_,i)=>'<Relationship Id="rId'+(i+1)+'" Type="'+rels+'/worksheet" Target="worksheets/sheet'+(i+1)+'.xml"/>').join('')+'<Relationship Id="styles" Type="'+rels+'/styles" Target="styles.xml"/></Relationships>'};
  files['xl/styles.xml']=workbookStyles(ns);
  sheets.forEach((s,i)=>{files['xl/worksheets/sheet'+(i+1)+'.xml']=worksheet(s,ns);});
  return zip(files);
}
const metrics=Object.keys(SERPConfig.metrics),headers=Object.values(SERPConfig.metrics);
function tables(results){
 const summaryRows=results.map(Insights.analyze);
 const dashboard=[['Keyword','Score','Opportunity','DR coverage','Avg DR','Median','DR < 30','Intent','Paid activity','AI','Intent cue','Content angle','Status']];
 for(const x of [...summaryRows].sort((a,b)=>(b.score??-1)-(a.score??-1))){
   const {cue,angle}=Insights.intentInfo(x.keyword);
   dashboard.push([x.keyword,x.score,x.band,x.coverage,x.avg,x.median,x.weak,x.intent,x.competition,x.ai,cue,angle,x.status]);
 }
 const report=[['Keyword','Status','Opportunity score','Band','Mean DR','Median DR','Min DR','Max DR','DR below 30','DR coverage','Mean referring domains','Intent estimate','Paid activity','Ads','Products','AI Overview','AI domains','Title matches','URL matches','Forum URLs','Reddit','Quora','Reason']];
 const ranks=[['Keyword','Page','Position','Domain','URL','Page type estimate','Phrase in title','Phrase in URL','Forum',...headers]];
 const sources=[['Keyword','Page','Feature','Source title','Source URL','Domain']];
 const reviews=[['Keyword','Page','Rating','Reviews','Prices','Currency','Min','Max','Visible text']];
 const audit=[['Keyword','Page','Mode','Retries','Metric settings','Issues','Result status']];
 for(const [index,r] of results.entries()){
 report.push(Object.values(summaryRows[index]));
 for(const p of r.pages){
 const pre=[r.keyword,p.page];
 audit.push([...pre,p.mode,p.retries,p.fields,p.partialReason,r.status]);
 for(const x of p.organic)ranks.push([...pre,x.position,x.domain,x.url,...Object.values(Insights.rankInfo(x,r.keyword)),...metrics.map(k=>Insights.num(x.ahrefs.metrics[k]))]);
 for(const [k,blocks] of Object.entries({ai:p.aiOverview,...p.extra}))for(const b of blocks){
 if(k==='reviews')reviews.push([...pre,b.rating,b.reviews,b.prices,b.currency,b.minPrice,b.maxPrice,b.text]);
 for(const l of b.links||[]){let host='';try{host=new URL(l.url).hostname}catch{}sources.push([...pre,b.category||'AI Overview',l.title,l.url,host]);}
 }
 }
 }

 const ideas=[['Keyword','Page','Position','Ahrefs keyword idea','Page partial','Idea intent','Intent cue','Content angle']];
 const summary=[['Keyword','Status','Requested pages','Collected pages','Pagination ended early','Organic results','Ahrefs detected','AI overview','Shopping ads','Search ads','PAA questions','Captured at']],organic=[['Keyword','Page','Position on page','URL','Domain','Meta title (displayed)','Meta description (displayed)','Displayed URL','Ahrefs status',...headers,'Ahrefs raw','Ahrefs source','Result raw text','Page partial']],ai=[['Keyword','Page','Visible text','Citation links (JSON)','Collapsed','Loading','Page partial']],shopping=[['Keyword','Page','Title','Price','Merchant','URL','Raw text','Links (JSON)','Record type','Page partial']],ads=[['Keyword','Page','Title','Advertiser','URL','Description','Raw text','Links (JSON)','Record type','Page partial']],paa=[['Keyword','Page','Question','Raw text','Links (JSON)','Page partial']],extra=[['Keyword','Page','Feature','Position','Visible text','Links (JSON)','Loading','Page partial']],quality=[['Keyword','Page','Partial','Reason','Page URL','Organic','Ahrefs','AI overview','Shopping','Search ads','PAA','Missing descriptions','Captured at','Pending features','Feature notes','Selected categories','Additional feature status','Organic status','Ahrefs status']];
 for(const r of results){
  const sum=k=>r.pages.reduce((n,p)=>n+(p.counts[k]||0),0);
  summary.push([r.keyword,r.status,r.requestedPages,r.pagesCollected,r.paginationEnded,sum('organic'),sum('ahrefs'),r.pages.every(p=>p.selection?.ai===false)?'not_selected':r.pages.some(p=>p.aiOverview.length)?'detected':'not_detected',sum('shopping'),sum('ads'),sum('paa'),r.capturedAt]);
  for(const p of r.pages){
   const pre=[r.keyword,p.page],part=p.partial?'yes':'no';
   for(const x of p.organic)organic.push([...pre,x.position,x.url,x.domain,x.title,x.description,x.displayedUrl,x.ahrefs.status,...metrics.map(k=>x.ahrefs.metrics[k]??''),x.ahrefs.raw,x.ahrefs.source,x.rawText,part]);
   for(const x of p.aiOverview)ai.push([...pre,x.text,x.links,x.collapsed,x.loading,part]);
   for(const x of p.shopping.items)shopping.push([...pre,x.title,x.price,x.merchant,x.url,x.rawText,x.links,'product',part]);
   for(const x of p.shopping.blocks)shopping.push([...pre,'','','','',x.text,x.links,'feature block',part]);
   for(const x of p.searchAds.items)ads.push([...pre,x.title,x.advertiser,x.url,x.description,x.rawText,'','ad',part]);
   for(const x of p.searchAds.blocks)ads.push([...pre,'','','','',x.text,x.links,'sponsored block',part]);
   for(const x of p.paa.questions)paa.push([...pre,x,'','',part]);
   for(const x of p.paa.blocks)paa.push([...pre,'',x.text,x.links,part]);
   for(const x of p.extra?.ideas||[]){
     const {intent,cue,angle}=Insights.intentInfo(x.text);
     ideas.push([...pre,x.position,x.text,part,intent,cue,angle]);
   }
   for(const [key,blocks] of Object.entries(p.extra||{}))if(key!=="ideas")for(const x of blocks)extra.push([...pre,x.category||key,x.position,x.text,x.links,x.loading,part]);
   quality.push([...pre,part,p.partialReason,p.url,p.counts.organic,p.counts.ahrefs,p.quality.aiOverview,p.quality.shopping,p.quality.searchAds,p.quality.peopleAlsoAsk,p.quality.descriptionsMissing,p.capturedAt,p.quality.pendingFeatures||[],p.quality.featureNotes||[],p.selection||p.quality.selection||{},p.quality.additionalFeatures||{},p.quality.organicStatus||'',p.quality.ahrefsStatus||'']);
  }
 }
 return [{name:'Keyword opportunities',rows:dashboard},{name:'Opportunities',rows:report},{name:'Ranking analysis',rows:ranks},{name:'Sources',rows:sources},{name:'Product signals',rows:reviews},{name:'Collection audit',rows:audit},{name:'Keywords',rows:summary},{name:'Organic & Ahrefs',rows:organic},{name:'AI Overview',rows:ai},{name:'Shopping',rows:shopping},{name:'Search Ads',rows:ads},{name:'People Also Ask',rows:paa},{name:'Page Quality',rows:quality},{name:'Other SERP Features',rows:extra},{name:'Ahrefs Keyword Ideas',rows:ideas}];
}
function download(blob,ext){const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='SERP-Research-'+new Date().toISOString().slice(0,10)+'.'+ext;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);}
async function readXlsx(file,returnRows=false){
 const b=new Uint8Array(await file.arrayBuffer()),v=new DataView(b.buffer);
 let e=b.length-22;while(e>=Math.max(0,b.length-65557)&&v.getUint32(e,true)!==0x06054b50)e--;
 if(e<Math.max(0,b.length-65557))throw new Error('Invalid XLSX archive.');
 let pos=v.getUint32(e+16,true),count=v.getUint16(e+10,true);const entries=new Map();
 for(let i=0;i<count;i++){
  if(v.getUint32(pos,true)!==0x02014b50)throw new Error('Invalid XLSX directory.');
  const method=v.getUint16(pos+10,true),sz=v.getUint32(pos+20,true),uncompressed=v.getUint32(pos+24,true),nl=v.getUint16(pos+28,true),el=v.getUint16(pos+30,true),cl=v.getUint16(pos+32,true),off=v.getUint32(pos+42,true),name=dec.decode(b.slice(pos+46,pos+46+nl));entries.set(name,{method,sz,uncompressed,off});pos+=46+nl+el+cl;
 }
 async function extract(name){const m=entries.get(name);if(!m)return '';if(m.uncompressed>25*1024*1024)throw new Error('XLSX sheet exceeds 25 MB.');const start=m.off+30+v.getUint16(m.off+26,true)+v.getUint16(m.off+28,true),data=b.slice(start,start+m.sz);if(m.method===0)return dec.decode(data);if(m.method!==8)throw new Error('Unsupported XLSX compression.');return await new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).text();}
 const parser=new DOMParser(),parse=s=>parser.parseFromString(s,'application/xml'),shared=parse(await extract('xl/sharedStrings.xml'));
 const strings=Array.from(shared.getElementsByTagNameNS('*','si')).map(el=>Array.from(el.getElementsByTagNameNS('*','t')).map(x=>x.textContent).join(''));
 const book=parse(await extract('xl/workbook.xml')),rels=parse(await extract('xl/_rels/workbook.xml.rels')),first=Array.from(book.getElementsByTagNameNS('*','sheet')).find(x=>!['hidden','veryHidden'].includes(x.getAttribute('state'))),rid=first?.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships','id')||first?.getAttribute('r:id'),rel=Array.from(rels.getElementsByTagNameNS('*','Relationship')).find(x=>x.getAttribute('Id')===rid);
 if(!rel||!first)throw Error('No visible worksheet found.');let path=rel.getAttribute('Target');path=path.startsWith('/')?path.slice(1):'xl/'+path.replace(/^\.\//,'');
 const doc=parse(await extract(path));const rows=Array.from(doc.getElementsByTagNameNS('*','row')).map(row=>{
  const result=[];if(row.getAttribute('hidden')==='1'||row.getAttribute('hidden')==='true')return result;for(const cell of row.getElementsByTagNameNS('*','c')){const letters=(cell.getAttribute('r')||'A').match(/^[A-Z]+/)?.[0]||'A';let idx=0;for(const ch of letters)idx=idx*26+ch.charCodeAt(0)-64;idx--;
   if(cell.getElementsByTagNameNS('*','f').length||['e','b'].includes(cell.getAttribute('t')))continue;const type=cell.getAttribute('t'),value=cell.getElementsByTagNameNS('*','v')[0]?.textContent||'';result[idx]=type==='s'?strings[Number(value)]||'':type==='inlineStr'?Array.from(cell.getElementsByTagNameNS('*','t')).map(x=>x.textContent).join(''):value;
  }return result;
 });
 if(returnRows)return rows;
 const header=rows[0]?.findIndex(v=>/^(keyword|keywords|search term|query)$/i.test(String(v||'').trim()))??-1;return (header>=0?rows.slice(1):rows).map(row=>row[header>=0?header:0]||'');
}
globalThis.SERPExport={tables,workbook,readXlsx,xlsx:results=>download(workbook(tables(results)),'xlsx'),csv:results=>{
  const sheets=tables(results),header=['Sheet','Record (JSON)']; // one CSV with consistent columns for all record types
  const rows=[['Record type','Keyword','Page','Title or question','URL','Domain or advertiser','Description or text','Price','Merchant','Ahrefs status',...headers,'Raw data (JSON)']];
  for(const r of results)for(const p of r.pages){
   if(p===r.pages[0])rows.push(['Opportunity',r.keyword,p.page,'','','','','','','',...metrics.map(()=>''),Insights.analyze(r)]);
   rows.push(['Page quality',r.keyword,p.page,'',p.url,'','','','','',...metrics.map(()=>''),p.quality]);
   for(const x of p.organic)rows.push(['Organic',r.keyword,p.page,x.title,x.url,x.domain,x.description,'','',x.ahrefs.status,...metrics.map(k=>x.ahrefs.metrics[k]??''),x]);
   for(const x of p.aiOverview)rows.push(['AI Overview',r.keyword,p.page,'','','',x.text,'','','',...metrics.map(()=>''),x]);
   for(const x of p.shopping.items)rows.push(['Shopping product',r.keyword,p.page,x.title,x.url,'','',x.price,x.merchant,'',...metrics.map(()=>''),x]);
   for(const x of p.shopping.blocks)rows.push(['Shopping block',r.keyword,p.page,'','','',x.text,'','','',...metrics.map(()=>''),x]);
   for(const x of p.searchAds.items)rows.push(['Search ad',r.keyword,p.page,x.title,x.url,x.advertiser,x.description,'','','',...metrics.map(()=>''),x]);
   for(const x of p.searchAds.blocks)rows.push(['Sponsored block',r.keyword,p.page,'','','',x.text,'','','',...metrics.map(()=>''),x]);
   for(const x of p.paa.questions)rows.push(['PAA',r.keyword,p.page,x,'','','','','','',...metrics.map(()=>''),'']);
   for(const x of p.paa.blocks)rows.push(['PAA block',r.keyword,p.page,'','','',x.text,'','','',...metrics.map(()=>''),x]);
   for(const [key,blocks] of Object.entries(p.extra||{}))for(const x of blocks)rows.push([x.category||key,r.keyword,p.page,'',x.links?.[0]?.url||'','',x.text,'','','',...metrics.map(()=>''),x]);
  }download(new Blob(['\uFEFF'+rows.map(row=>row.map(csvCell).join(',')).join('\r\n')],{type:'text/csv;charset=utf-8'}),'csv');
},json:results=>download(new Blob([JSON.stringify({schemaVersion:3,analysis:results.map(Insights.analyze),exportedAt:new Date().toISOString(),results},null,2)],{type:'application/json'}),'json')};
})();
