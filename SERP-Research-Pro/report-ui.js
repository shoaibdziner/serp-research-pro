(()=>{
 const $=id=>document.getElementById(id);
 let records=[],projectName='',lastId='';
 let readFilters;
 function paint(){
  readFilters=AhrefsReport.mount($('reportContent'),records,readFilters?.()||{});
 }
 globalThis.updateAhrefsReport=(rows,meta)=>{
  records=rows;projectName=meta?.name||'Ahrefs report';$('reportName').textContent=projectName;
  if(meta?.id!==lastId){readFilters=null;lastId=meta?.id;}
  $('downloadReport').disabled=!rows.length;
  if($('ahrefsReport').classList.contains('active'))paint();
 };
 $('reportNav').addEventListener('click',paint);
 $('historyReport').onclick=()=>$('reportNav').click();
 $('reportChange').onclick=()=>document.querySelector('nav [data-page="history"]').click();
 $('downloadReport').onclick=async()=>{
  const css=await (await fetch(chrome.runtime.getURL('report.css'))).text();
  const doc=AhrefsReport.documentHtml(records,projectName,css,readFilters?.());
  const url=URL.createObjectURL(new Blob([doc],{type:'text/html;charset=utf-8'}));
  const a=document.createElement('a');a.href=url;a.download='Ahrefs-'+projectName.replace(/[^a-z0-9_-]/gi,'_').slice(0,65)+'.html';a.click();
  setTimeout(()=>URL.revokeObjectURL(url),30000);
 };
})();
