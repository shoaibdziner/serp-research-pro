(()=>{
 let busy=false,last=0,attempts=0;
 async function pulse(){
  if(busy||Date.now()-last<1500)return;
  busy=true;last=Date.now();let token;
  try{
   const reply=await chrome.runtime.sendMessage({type:'PULSE',url:location.href});
   if(reply?.error)throw Error(reply.error);
   if(!reply?.collect)return;
   token=reply.token;
   if(reply.selection.ai&&attempts<2&&SERPParser.expandAI()){attempts++;return;}
   const data=SERPParser.snapshot(reply.selection,reply.fields);
   const saved=await chrome.runtime.sendMessage({type:'SNAPSHOT',token,data});
   if(saved?.error)throw Error(saved.error);
  }catch(e){
    console.error('SERP collector',e);
    if(token)chrome.runtime.sendMessage({type:'FAULT',token,error:e.message}).catch(console.error);
  }finally{busy=false;}
 }
 chrome.runtime.onMessage.addListener((msg,sender,respond)=>{if(msg.type==='CHECK_SEARCH'){
   respond({url:location.href,block:SERPParser.barrier()});return;
  }if(msg.type==='COLLECT_NOW'){respond({ok:true});pulse();}});
 pulse();setInterval(pulse,2000);
})();
