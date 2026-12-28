(()=>{
const norm=v=>String(v??'').replace(/^\uFEFF/,'').replace(/\s+/g,' ').trim();
const heading=v=>/^(?:primary keyword|target keyword|focus keyword|keyword(?:s| phrase)?|search (?:term|query|keyword)s?|query|queries|top queries|key ?phrases?)$/i.test(norm(v).replace(/[_-]+/g,' '));
function inspect(rows){
 const columns=new Map(),headers=[];
 rows.forEach((row,i)=>row.forEach((v,j)=>{
  if(!norm(v))return;
  if(!columns.has(j))columns.set(j,norm(v).slice(0,65));
  if(i<25&&heading(v))headers.push({i,j});
 }));
 if(!columns.size)throw Error('No usable cells found. Put keywords on the first visible sheet.');
 const candidate=headers.length===1?headers[0]:null;
 return {columns:[...columns],candidate};
}
function prepare(rows,col,first,existing=[]){
 const unique=new Map();let blanks=0,duplicates=0,rejected=0;
 for(const [index,v] of [...existing,...rows.slice(first).map(r=>r[col])].entries()){
  const x=norm(v);
  if(!x){blanks++;continue;}
  if(x.length>500||/^[=]|^https?:\/\//i.test(x)||heading(x)||/^[\d.,%$\s]+$/.test(x)){rejected++;continue;}
  const key=x.toLowerCase();if(unique.has(key)){duplicates++;continue;}
  unique.set(key,x);
 }
 return {keywords:[...unique.values()],blanks,duplicates,rejected};
}
globalThis.SheetQueue={inspect,prepare};
})();
