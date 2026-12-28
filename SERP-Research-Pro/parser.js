/* DOM-only collection. No network calls or private Ahrefs APIs. */
(() => {
'use strict';
const clean = s => String(s || '').replace(/\s+/g,' ').trim();
const shown = el => !!el && el.isConnected && !!el.getClientRects().length && getComputedStyle(el).visibility !== 'hidden' && getComputedStyle(el).display !== 'none';
const txt = el => clean(el?.innerText || el?.textContent);
const all = (root, q) => Array.from(root?.querySelectorAll(q) || []);
const visible = (root,q) => all(root,q).filter(shown);
const unique = (arr, key) => [...new Map(arr.map(x=>[key(x),x])).values()];
const normalizeUrl = value => {
  try { let u = new URL(value, location.href); if ((u.hostname==='www.google.com'||u.hostname==='google.com') && u.pathname==='/url') u = new URL(u.searchParams.get('q') || u.searchParams.get('url')); return /^https?:$/.test(u.protocol) ? u.href : ''; } catch { return ''; }
};
const googleInternal = url => {try { const u=new URL(url); return /(^|\.)google\.com$/.test(u.hostname) && /^\/(search|url|preferences|sorry|shopping|aclk|imgres|setprefs|webhp|policies)/.test(u.pathname); }catch{return true;}};
const links = el => unique(visible(el,'a[href]').map(a=>({url:normalizeUrl(a.getAttribute('href')),title:txt(a)||clean(a.getAttribute('aria-label'))})).filter(x=>x.url&&!googleInternal(x.url)),x=>x.url).slice(0,100);
const metricPatterns = {
  domainRating: '(?:Domain\\s+Rating|DR)',
  urlRating: '(?:URL\\s+Rating|UR)',
  backlinks: '(?:Backlinks?|BL)',
  referringDomains: '(?:Referring\\s+Domains?|Ref\\.?\\s*Domains?|RD)',
  organicKeywords: '(?:Organic\\s+Keywords?|Keywords?|KW)',
  organicTraffic: '(?:Organic\\s+Traffic|Search\\s+Traffic|Traffic|ST|OT)',
  trafficValue: '(?:Traffic\\s+Value|Value|TV)',
  domainTraffic: '(?:Domain\\s+Traffic|DT)',
  domainKeywords: '(?:Domain\\s+Keywords|DKW)'
};
const metricValue = '(?:\\$?\\s*[\\d,.]+\\s*[KMBT]?(?:\\s*%)?|N\\/A|—|–|-)';
const sectionKeys={
 DOMAIN:{DR:'domainRating',AR:'ahrefsRank',RP:'domainRP',RD:'domainRD',KW:'domainKeywords',ST:'domainTraffic',BL:'domainBacklinks'},
 PAGE:{UR:'urlRating',RP:'pageRP',RD:'referringDomains',KW:'organicKeywords',ST:'organicTraffic',WORDS:'words',BL:'backlinks'}
};
function scopedMetrics(raw){
 const s=clean(raw).replace(/\s*([|·:=])\s*/g,' ')
   // A currency symbol may be a separate toolbar text node. Keep ST and its price distinct.
   .replace(/(\d)\s+([KMBT])(?=\s*\$)/gi,'$1$2')
   .replace(/(\d|[KMBT])\s+\$(?!\s*\d)/gi,'$1$$')
   .replace(/\$\s+(?=\d)/g,'$$');
 const marks=[...s.matchAll(/\b(DOMAIN|PAGE)\s+(?=DR\b|UR\b|AR\b|RP\b|RD\b|KW\b|ST\b|Words\b)/gi)];
 if(!marks.length)return null;
 const out={};
 const parts=marks.map((m,i)=>({scope:m[1].toUpperCase(),tokens:s.slice(m.index+m[0].length,marks[i+1]?.index).match(/\b(?:DR|UR|AR|RP|RD|KW|ST|WORDS)\b|\bBL\b|N\s*\/\s*A|[—–-]|\$?\d[\d,]*(?:\.\d+)?[KMBT]?\$?/gi)||[]}));
 const isLabel=t=>/^(DR|UR|AR|RP|RD|KW|ST|WORDS|BL)$/i.test(t);
 const money=t=>t?.includes('$');
 function put(scope,label,t){
  if(!t||isLabel(t)||money(t))return;
  const key=sectionKeys[scope][label.toUpperCase()];if(!key)return;
  if(/^[—–-]$/.test(t))return;
  if(/^(DR|UR)$/i.test(label)&&(!/^\d+(?:\.\d+)?$/.test(t)||+t>100))return;
  out[key]=/^n/i.test(t)?'N/A':t;
 }
 function price(scope,v){if(money(v))out[scope==='DOMAIN'?'domainTrafficValue':'trafficValue']=v;}
 // A single table can place all headings first, both data rows next.
 if(parts.length===2&&parts[0].tokens.every(isLabel)&&parts[0].tokens.length){
  const labels=parts.flatMap(p=>p.tokens.filter(isLabel).map(k=>[p.scope,k]));
  const values=parts[1].tokens.filter(t=>!isLabel(t)),nums=values.filter(v=>!money(v));
  if(nums.length===labels.length)labels.forEach(([scope,k],i)=>put(scope,k,nums[i]));
  const prices=values.filter(money);if(prices.length===2){price(parts[0].scope,prices[0]);price(parts[1].scope,prices[1]);}
  return out;
 }
 for(const {scope,tokens} of parts){
  const labels=tokens.filter(isLabel),numbers=tokens.filter(t=>!isLabel(t)&&!money(t));
  if(isLabel(tokens[1])){
   if(numbers.length===labels.length)labels.forEach((k,i)=>put(scope,k,numbers[i]));
  }else for(let i=0;i<tokens.length;i++)if(isLabel(tokens[i]))put(scope,tokens[i],tokens[i+1]);
  // Accept only the displayed ST price. Ignore unrelated prices in a result card.
  const st=tokens.findIndex(x=>/^ST$/i.test(x));
  if(st>=0){
   const amount=tokens[st+2];
   if(!isLabel(tokens[1])&&money(amount)&&!isLabel(tokens[st+1]))price(scope,amount);
   else if(isLabel(tokens[1])&&numbers.length===labels.length&&tokens.filter(money).length===1)price(scope,tokens.find(money));
   else if(scope==='PAGE'&&/^words$/i.test(amount)&&money(tokens[st+4])&&tokens.filter(money).length===1)price(scope,tokens[st+4]);
  }
 }
 return out;
}
function toolbarText(root){
 const walker=document.createTreeWalker(root,NodeFilter.SHOW_TEXT);let n,words=[];
 while((n=walker.nextNode())){
  if(n.parentElement?.closest('script,style,noscript,template,[hidden]'))continue;
  if(n.parentElement&&!shown(n.parentElement))continue;
  if(n.nodeValue.trim())words.push(n.nodeValue.trim());
 }
 return clean(words.join(' '));
}
function parseMetrics(raw){
 const scoped=scopedMetrics(raw);if(scoped!==null)return scoped;
 const out={},seen=new Set(),labels=Object.entries(metricPatterns);
 const re=new RegExp('(?<![\\w])('+labels.map(x=>x[1]).join('|')+')(?![a-z])','gi');
 const hits=Array.from(raw.matchAll(re));
 if(!hits.length)return out;
 const value=part=>part.trim().replace(/^[|:=·\s]+|[|:=·\s]+$/g,'').match(/^\$?\s*[\d,]+(?:\.\d+)?\s*[KMBT]?$/i)?.[0];
 const prefix=value(raw.slice(0,hits[0].index).split(/[|·\n]/).pop());
 const suffix=value(raw.slice(hits.at(-1).index+hits.at(-1)[0].length));
 if(prefix&&suffix)return {};
 for(const [i,h] of hits.entries()){
 const k=labels.find(([,pat])=>new RegExp('^'+pat+'$','i').test(h[0]))?.[0];if(!k)continue;
 const v=prefix?value(raw.slice(i?hits[i-1].index+hits[i-1][0].length:0,h.index)):value(raw.slice(h.index+h[0].length,hits[i+1]?.index??raw.length));
 if(!v)continue;
 if(['domainRating','urlRating'].includes(k)&&(!/^\d+(?:\.\d+)?$/.test(v)||+v>100))continue;
 if(seen.has(k)&&out[k]!==v){delete out[k];continue;}seen.add(k);out[k]=v;
 }return out;
}
function rootsOf(el) {
  const found=[]; const visited=new Set();
  function walk(root) {
    if(!root||visited.has(root))return;visited.add(root);
    for(const x of all(root,'*')) {
      if(x.shadowRoot) {found.push(x.shadowRoot);walk(x.shadowRoot);}
    }
  }walk(el);return found;
}
function toolbar(card) {
  const candidates=[];
  for(const root of [card,...rootsOf(card)]){
    if(typeof ShadowRoot!=='undefined' && root instanceof ShadowRoot && shown(root.host)) candidates.push({text:toolbarText(root),source:'open shadow DOM'});
    for(const el of visible(root,'[class*="ahrefs" i],[id*="ahrefs" i],[data-testid*="ahrefs" i],[data-ahrefs],[aria-label*="Ahrefs" i],ahrefs-serp,ahrefs-toolbar,a[href*="ahrefs.com"]')){
      let raw=toolbarText(el)||txt(el);
      if(el.tagName==='A' && raw.length<18 && el.parentElement)raw=txt(el.parentElement);
      if(raw.length<5000)candidates.push({text:raw,source:'toolbar marker'});
    }
    // Some toolbar versions use plain adjacent labels with no Ahrefs class.
    for(const el of visible(root,'div,span,table,li')){
      if(el.children.length>18)continue;
      let raw=txt(el);if(raw.length>1000||raw.length<5)continue;
      if(/domain|words/i.test(raw)&&/DR|UR/i.test(raw))raw=toolbarText(el)||raw;
      const metrics=parseMetrics(raw);
      if(Object.keys(metrics).length>=2 && ('domainRating' in metrics || 'urlRating' in metrics)) candidates.push({text:raw,source:'metric labels'});
    }
  }
  const separated=candidates.filter(c=>scopedMetrics(c.text)!==null);
  if(separated.length){
   const combined={},conflicts=new Set();
   for(const c of separated)for(const [k,v] of Object.entries(scopedMetrics(c.text))){
    if(k in combined&&combined[k]!==v)conflicts.add(k);
    combined[k]=v;
   }
   for(const k of conflicts)delete combined[k];
   return {status:Object.keys(combined).length?'detected':'not_detected',metrics:combined,source:'Domain / Page labels',raw:unique(separated,c=>c.text).map(c=>c.text).join(' | ').slice(0,12000),conflicts:[...conflicts]};
  }
  const plausible=candidates.map(c=>({...c,metrics:parseMetrics(c.text)})).filter(c=>Object.keys(c.metrics).length);
  plausible.sort((a,b)=>Object.keys(b.metrics).length-Object.keys(a.metrics).length || (a.source==='toolbar marker'?-1:1) || a.text.length-b.text.length);
  const best=plausible[0];if(!best)return {status:'not_detected',metrics:{},raw:'',source:''};
  const values={...best.metrics};
  // Supplement labels from marked toolbar fragments (not generic unmarked snippets).
  for(const c of plausible.filter(x=>x.source!=='metric labels'))for(const [k,v] of Object.entries(c.metrics))if(!(k in values))values[k]=v;
  const raw=unique([best,...plausible.filter(c=>c.source==='toolbar marker')],c=>c.text).map(c=>c.text).join(' | ').slice(0,12000);
  const actual=Boolean(values.domainRating && /\d/.test(values.domainRating));
  return {status:actual?'detected':'unavailable_values',metrics:values,raw,source:best.source};
}
function isAd(h) {
  for(let p=h.parentElement,n=0;p&&n<8;p=p.parentElement,n++){
    if(p.matches('#tads,#bottomads,[data-text-ad],[data-ad-client],[data-ad-slot],[aria-label="Sponsored"],[aria-label="Ads"]'))return true;
    if(p.matches('#search,#rso,#main,main,body')||p.querySelectorAll('h3').length>1)break;
    const labels=visible(p,'span,div').filter(x=>x.children.length===0).slice(0,100).map(txt);
    if(labels.some(s=>/^(Sponsored|Ad|Ads|Sponsored results)$/i.test(s)))return true;
  }return false;
}
function isFeature(h){
  return !!h.closest('.sh-dgr__grid-result,.sh-dlr__list-result,[data-attrid*="ai_overview"],[data-testid*="ai-overview"],[aria-label*="AI Overview" i],[data-testid*="local-pack"],[data-testid*="video-result"],[data-testid*="image-result"],[data-attrid*="video_carousel"],[data-attrid*="image_carousel"],#rhs') || /^(AI Overview|People also ask|Sponsored|Shopping results|Related searches|Videos|Images)$/i.test(txt(h));
}
function resultCard(h) {
  const a=h.closest('a[href]');if(!a)return null;
  let best=a.parentElement;
  for(let p=a.parentElement,n=0;p&&n<12;p=p.parentElement,n++){
    if(p.matches('#search,#rso,#main,main,body'))break;
    const headings=visible(p,'h3').filter(x=>x.closest('a[href]'));
    if(headings.length>1)break;
    best=p;
    if(p.matches('.MjjYud,.g,[data-snhf],[data-hveid]') && p.parentElement && (p.parentElement.matches('#rso,#search,#main')||visible(p.parentElement,'h3').length>1))break;
  }return best;
}
function snippet(card,h,ah) {
  const selectors=['.VwiC3b','.IsZvec','.st','[data-sncf]','[data-content-feature="1"]','.aCOpRe','[data-testid="snippet"]'];
  for(const q of selectors){ const el=visible(card,q).find(e=>!e.contains(h)&&txt(e).length>20);if(el)return txt(el).slice(0,3000);}
  return '';
}
function organic(selection={organic:true,ahrefs:true},fields={}) {
  const scope=document.querySelector('#search')||document.querySelector('#rso')||document.querySelector('main')||document;
  const records=[];
  for(const h of visible(scope,'h3')){
    const a=h.closest('a[href]');if(!a||isFeature(h)||isAd(h))continue;
    const url=normalizeUrl(a.getAttribute('href'));if(!url||googleInternal(url))continue;
    const card=resultCard(h);if(!card)continue;
    const ahrefs=selection.ahrefs?toolbar(card):{status:"not_selected",metrics:{},raw:"",source:""};
    for(const k of Object.keys(ahrefs.metrics))if(fields[k]==='off')delete ahrefs.metrics[k];
    if(Object.values(fields).includes('off'))ahrefs.raw='';
    if(selection.ahrefs)ahrefs.status=Object.keys(ahrefs.metrics).length?'detected':'not_detected';
    const cite=visible(card,'cite').find(Boolean);
    const text=txt(card);
    const sitelinks=selection.sitelinks?links(card).filter(l=>l.url!==url&&new URL(l.url).hostname===new URL(url).hostname):[];
    records.push({sitelinks,position:records.length+1,url,domain:new URL(url).hostname,title:txt(h),description:selection.organic?snippet(card,h,ahrefs):"",displayedUrl:selection.organic?txt(cite):"",ahrefs,rawText:selection.organic?(selection.ahrefs&&!Object.values(fields).includes("off")?text.slice(0,12000):[txt(h),txt(cite),snippet(card,h)].filter(Boolean).join(" | ")):""});
  }
  return unique(records,r=>r.url).map((r,i)=>({...r,position:i+1}));
}
function findFeature(pattern, selectors){
  let candidates=visible(document,selectors);
  for(const heading of visible(document,'h1,h2,h3,h4,[role="heading"],[aria-label]')){
    const label=txt(heading), ar=clean(heading.getAttribute('aria-label'));
    if(!pattern.test(label)&&!pattern.test(ar))continue;
    let chosen=heading;for(let p=heading.parentElement,n=0;p&&n<6;p=p.parentElement,n++){
      if(p.matches('#main,#search,#rso,main,body'))break;const t=txt(p);if(t.length>18000)break;chosen=p;
      if(p.matches('section,[role="region"],.MjjYud,[data-attrid]') && t.length>70)break;
      if(t.length>100 && (links(p).length||p.querySelector('button')))break;
    }candidates.push(chosen);
  }
  return unique(candidates,e=>e).filter(e=>!candidates.some(other=>other!==e&&other.contains(e)&&txt(other).length<18000));
}
// Google often leaves hidden progressbars and aria-busy attributes in the DOM.
 // Limit blocking to visible loading evidence inside a recognized feature.
function visibleLoading(el){
  if(!shown(el))return false;
  try{
    if(typeof el.checkVisibility==='function'&&!el.checkVisibility({checkOpacity:true,checkVisibilityCSS:true,contentVisibilityAuto:true}))return false;
    for(let p=el;p&&p.nodeType===1;p=p.parentElement){const css=getComputedStyle(p);if(css.display==='none'||css.visibility==='hidden'||css.visibility==='collapse'||Number(css.opacity)===0||p.hidden)return false;}
    return Array.from(el.getClientRects()).some(r=>r.width>1&&r.height>1);
  }catch{return false;}
}
function classifyFeatureState(text, citations, visibleSpinner, busyAttribute){
  const payload=clean(text).replace(/\b(?:AI Overview|Sponsored products|Sponsored shopping|Shop sponsored products|Shopping results|Sponsored results|People also ask|Sponsored|Ads|Show more|Read more|See more|Expand|Loading(?: results| content)?|Generating(?: response)?|Searching|Please wait)\b/gi,' ').replace(/[^\p{L}\p{N}]/gu,'').trim();
  const contentPresent=payload.length>=8||citations.length>0;
  // A stale aria-busy attribute with actual content is diagnostic only.
  // An actual visible spinner/explicit Loading label still blocks collection.
  const loading=Boolean(visibleSpinner||(busyAttribute&&!contentPresent));
  return {loading,contentPresent,loadingStatus:loading?'visible_loading':busyAttribute?'content_present_busy_marker':contentPresent?'content_present':'empty_or_unrecognized'};
}
function loadingEvidence(el){
  const selectors='[role="progressbar"],[aria-busy="true"],[aria-label*="loading" i],[aria-label*="generating" i],[role="status"]';
  const candidates=[...(el.matches(selectors)?[el]:[]),...all(el,selectors)].filter(visibleLoading);
  let busy=false,spinner=false;
  for(const marker of candidates){
    if(marker.getAttribute('aria-busy')==='true')busy=true;
    const role=marker.getAttribute('role'),label=clean(marker.getAttribute('aria-label')||txt(marker));
    // A determinate ratings/score progressbar is not a loading spinner.
    if(role==='progressbar'&&marker.getAttribute('aria-valuenow')===null)spinner=true;
    if(/^(?:loading(?:[ .…]+|(?: results| content| answer| overview)[ .…]*)?|generating(?:[ .…]+|(?: response| answer| overview)[ .…]*)?|searching[ .…]*|please wait[ .…]*)$/i.test(label))spinner=true;
  }
  return {spinner,busy};
}
function featureBlocks(nodes){
  return nodes.map(el=>{
    const text=(txt(el)||clean(el.getAttribute('aria-label'))).slice(0,30000),citations=links(el),evidence=loadingEvidence(el);
    return {text,links:citations,collapsed:visible(el,'button,[role="button"]').some(b=>/^(Show more|Read more|See more|Expand)$/i.test(txt(b)||b.getAttribute('aria-label')||'')),...classifyFeatureState(text,citations,evidence.spinner,evidence.busy)};
  }).filter(b=>b.text||b.links.length||b.loading);
}
function aiOverview(){return featureBlocks(findFeature(/^AI Overview$/i,'[data-attrid*="ai_overview"],[data-testid*="ai-overview"],[aria-label="AI Overview" i]'));}
function shopping(){
  const cards=visible(document,'.sh-dgr__grid-result,.sh-dlr__list-result,[data-testid*="shopping-ad-card"],[data-shopping-ad],.pla-unit,.commercial-unit-desktop-rhs .sh-dlr__list-result');
  const items=cards.map(el=>{
    const text=txt(el), price=text.match(/(?:US\$|PKR\s*|Rs\.?\s*|[$€£₹])\s*[\d,.]+(?:\.\d{2})?/i)?.[0]||'';
    const title=txt(el.querySelector('h3,h4,[role="heading"],.tAxDx,.shntl,.Xjkr3b'))||txt(el.querySelector('a'))||'';
    const merchant=txt(el.querySelector('.aULzUe,.E5ocAb,.IuHnof,[data-testid*="merchant"],[data-merchant-name]'));
    const a=visible(el,'a[href]')[0];
    return {title,price,merchant,url:a?normalizeUrl(a.getAttribute('href')):'',rawText:text,links:links(el)};
  }).filter(x=>x.rawText);
  return {items:unique(items,x=>x.rawText+'|'+x.url),blocks:featureBlocks(findFeature(/^(Sponsored products|Sponsored shopping|Shop sponsored products|Shopping results)$/i,'.commercial-unit-desktop-top,.commercial-unit-desktop-rhs,[data-testid*="shopping-ad"]'))};
}
function searchAds(){
  const records=[];
  for(const h of visible(document,'h3,[role="heading"]')){
    if(!isAd(h)||isFeature(h))continue;
    const a=h.closest('a[href]')||h.parentElement?.querySelector('a[href]');if(!a)continue;
    const card=resultCard(h)||h.closest('[data-text-ad]')||h.parentElement;
    if(card?.closest('.sh-dgr__grid-result,.sh-dlr__list-result,.pla-unit'))continue;
    records.push({title:txt(h),url:normalizeUrl(a.getAttribute('href')),advertiser:txt(card?.querySelector('cite,[data-testid*="advertiser"]')),description:snippet(card,h),rawText:txt(card)});
  }
  return {items:unique(records,x=>x.title+'|'+x.url),blocks:featureBlocks(visible(document,'#tads,#bottomads,[data-text-ad]'))};
}
function related(){
  const blocks=findFeature(/^People also ask$/i,'[data-attrid*="people_also_ask"],[data-testid*="people-also-ask"],.related-question-pair');
  let questions=[];
  for(const el of blocks) {
    questions.push(...visible(el,'[role="button"],button,[data-q]').map(x=>txt(x)||x.getAttribute('data-q')).filter(x=>x&&x.length<350&&x.endsWith('?')));
  }
  return {questions:[...new Set(questions)],blocks:featureBlocks(blocks)};
}
function nextPage(){
  const a=document.querySelector('a#pnnext,a[aria-label="Next"],a[aria-label="Next page"]');
  if(!a)return '';
  try{const u=new URL(a.href);return (u.hostname==='www.google.com'||u.hostname==='google.com')&&u.pathname==='/search'&&u.searchParams.get('q')===new URL(location.href).searchParams.get('q')?u.href:'';}catch{return '';}
}
function barrier(){
  if(location.pathname.startsWith('/sorry')||document.querySelector('form[action*="/sorry"],#captcha-form,iframe[src*="recaptcha"]'))return 'Google CAPTCHA or automated-query restriction detected.';
  const body=txt(document.body).slice(0,15000);
  if(/our systems have detected unusual traffic|unusual traffic from your computer network/i.test(body))return 'Google unusual traffic restriction detected.';
  if(/before you continue to google|sign in to continue to google/i.test(body)&&!document.querySelector('#search'))return 'Google consent or sign-in page detected.';
  return '';
}
const extraDefs={
 stories:{label:'Top stories',pattern:/^Top stories$/i,selectors:'[data-attrid*="top_stories"],[data-testid*="top-stories"]'},
 forums:{label:'Discussions & forums',pattern:/^(Discussions and forums|Forums|Discussions)$/i,selectors:'[data-testid*="discussion"],[data-attrid*="discussion"]'},
 reviews:{label:'Product ratings & prices',pattern:/^(Product ratings|Popular products)$/i,selectors:'.pla-unit,.sh-dgr__grid-result,[data-shopping-ad],[data-testid*="shopping-ad-card"],[itemtype*="Product"],[aria-label*="out of 5" i]'},
 related:{label:'Related searches',pattern:/^(Related searches|People also search for)$/i,selectors:'[data-testid*="related-search"],[data-attrid*="related_search"],#bres,.brs'},
 featured:{label:'Featured snippets',pattern:/^(Featured snippet|Featured snippets)$/i,selectors:'[data-attrid*="featured_snippet"],[data-testid*="featured-snippet"],[data-attrid="wa:/description"]'},
 local:{label:'Local pack',pattern:/^(Places|Local results|Businesses|Nearby places)$/i,selectors:'[data-testid*="local-pack"],[data-attrid*="local_results"],.VkpGBb,.rlfl__tls'},
 video:{label:'Video results',pattern:/^(Videos|Video results|Short videos)$/i,selectors:'[data-testid*="video-result"],[data-attrid*="video_carousel"]'},
 images:{label:'Image results',pattern:/^(Images|Image results)$/i,selectors:'[data-testid*="image-result"],[data-attrid*="image_carousel"],g-scrolling-carousel[aria-label*="image" i]'},
 knowledge:{label:'Knowledge panel',pattern:/^(Knowledge panel|About this result)$/i,selectors:'#rhs .kp-wholepage,#rhs [data-attrid*="title"],[data-testid*="knowledge-panel"]'}
};
function otherFeature(key){
 const def=extraDefs[key],nodes=findFeature(def.pattern,def.selectors);
 return nodes.flatMap((node,i)=>featureBlocks([node]).map(b=>({...b,position:i+1,category:def.label,...(key==='related'?{links:unique(visible(node,'a[href]').map(a=>({url:normalizeUrl(a.getAttribute('href')),title:txt(a)||clean(a.getAttribute('aria-label'))})).filter(x=>x.url&&x.title),x=>x.url).slice(0,100)}:{})})));
}
function keywordIdeas(){
  const title=/^keywords? ideas?$/i, paa=/^people also ask$/i;
  const footer=/^(?:try this search|show more|see (?:all|more)|view (?:all|more)|open in ahrefs|save urls|export|powered by|sign in|log in|loading|no (?:data|ideas|keywords|results)|get more|copy all)\b/i;
  const output=new Map();
  for(const root of [document,...rootsOf(document)]){
    const candidates=all(root,'button,a,span,div,li,strong,h2,h3,h4,[role="tab"],[role="heading"]');
    for(const head of candidates){
      if(head.childElementCount>3||!title.test(clean(head.textContent))||!shown(head))continue;
      const tab=head.closest('button,[role="tab"],a')||head;
      if(tab.getAttribute('aria-selected')==='false'||tab.getAttribute('aria-pressed')==='false')continue;
      for(let box=tab.parentElement,level=0;box&&box!==document.body&&level<8;box=box.parentElement,level++){
        if(box.matches('#main,#search,#rso,#rhs')||box.querySelector('#rso,#search'))break;
        const lines=(box.innerText||'').split(/[\n\t]+/).map(clean).filter(Boolean);
        const start=lines.findIndex(x=>/^keywords? ideas?(?:\s*people also ask)?$/i.test(x));
        if(start<0)continue;
        const sibling=lines.slice(start,start+2).some(x=>/people also ask$/i.test(x));
        if(!sibling&&!box.closest('[class*="ahrefs" i],[id*="ahrefs" i],[data-ahrefs],ahrefs-toolbar')&&!/ahrefs/i.test(root.host?.localName+" "+root.host?.id+" "+root.host?.className||''))continue;
        const active=box.querySelector('[role="tab"][aria-selected="true"],button[aria-pressed="true"]');
        if(active&&paa.test(txt(active)))break;
        const rows=lines.slice(start+1);
        if(paa.test(rows[0]))rows.shift();
        if(!rows.length)continue;
        for(const line of rows){
          if(footer.test(line)||paa.test(line)||title.test(line))break;
          if(line.length>250||!/[\p{L}]/u.test(line)||/^(?:volume|keyword|kd|cpc|traffic|[0-9.,]+[kmb]|https?:\/\/.*)$/i.test(line))continue;
          const key=line.toLowerCase();
          if(!output.has(key))output.set(key,{category:'Ahrefs Keyword Ideas',position:output.size+1,text:line,links:[],loading:false});
        }
        break;
      }
    }
  }
  return [...output.values()];
}
function snapshot(rawSelection,fields={}){
  const selection=globalThis.SERPConfig?.selection(rawSelection)||{organic:true,ahrefs:true,ai:true,shopping:true,ads:true,paa:true};
  const blocked=barrier(); const rows=blocked||(!selection.organic&&!selection.ahrefs&&!selection.sitelinks)?[]:organic(selection,fields);
  const ai=blocked||!selection.ai?[]:aiOverview(),shop=blocked||!selection.shopping?{items:[],blocks:[]}:shopping(),ads=blocked||!selection.ads?{items:[],blocks:[]}:searchAds(),paa=blocked||!selection.paa?{questions:[],blocks:[]}:related();
  const extra={};for(const key of Object.keys(extraDefs))if(selection[key])extra[key]=blocked?[]:otherFeature(key);
  if(selection.ideas)extra.ideas=blocked?[]:keywordIdeas();
  if(selection.sitelinks)extra.sitelinks=rows.filter(r=>r.sitelinks.length).map(r=>({text:r.url,position:r.position,links:r.sitelinks,category:'Sitelinks',loading:false}));
  if(selection.reviews)for(const b of extra.reviews){
   b.rating=b.text.match(/\b([0-5](?:\.\d+)?)\s*(?:out of 5|stars?|★|\/5)/i)?.[1]||'';
   b.reviews=b.text.match(/([\d,.]+[KM]?)\s*(?:reviews?|ratings?)/i)?.[1]||'';
   b.prices=b.text.match(/(?:US\$|PKR|Rs\.?|[$€£₹])\s*[\d,.]+/gi)||[];
  }
  if(selection.reviews){
   for(const b of extra.reviews){
    const nums=b.prices.map(v=>Number(v.replace(/[^\d.]/g,''))).filter(Number.isFinite);
    const currencies=new Set(b.prices.map(v=>v.replace(/[\d.,\s]/g,'')));
    if(nums.length&&currencies.size===1){b.currency=[...currencies][0];b.minPrice=Math.min(...nums);b.maxPrice=Math.max(...nums);}
   }
  }
  const resultRegion=document.querySelector('#search,#rso,#main');
  const noResults=/did not match any documents|no results found|could not find any results/i.test(txt(resultRegion||document.body));
  const featureGroups=[['AI Overview',ai],['Shopping ads',shop.blocks],['Search ads',ads.blocks],['People Also Ask',paa.blocks],...Object.entries(extra).map(([k,v])=>[extraDefs[k]?.label||(k==="ideas"?"Ahrefs Keyword Ideas":"Sitelinks"),v])];
  const pendingFeatures=featureGroups.filter(([,blocks])=>blocks.some(x=>x.loading)).map(([name])=>name);
  const featureNotes=featureGroups.flatMap(([name,blocks])=>blocks.some(x=>x.loadingStatus==='content_present_busy_marker')?[name+': visible content captured; persistent aria-busy marker ignored.']:[]);
  const pending=pendingFeatures.length>0, counts={organic:rows.length,ahrefs:rows.filter(r=>r.ahrefs.status==='detected').length,ai:ai.length,shopping:shop.items.length,ads:ads.items.length,paa:paa.questions.length};
  for(const [key,items] of Object.entries(extra))counts[key]=items.length;
  // A visible result region is usable as soon as the DOM is interactive.
  // Waiting on document.complete can stall indefinitely on unrelated resources.
  const detection={organic:rows.length>0,ahrefs:counts.ahrefs>0,ai:ai.length>0,shopping:shop.items.length>0||shop.blocks.length>0,ads:ads.items.length>0||ads.blocks.length>0,paa:paa.questions.length>0||paa.blocks.length>0};
  for(const [key,items] of Object.entries(extra))detection[key]=items.length>0;
  const pageReady=(document.readyState!=='loading'&&!!(resultRegion||noResults||rows.length));
  return {url:location.href,keyword:new URL(location.href).searchParams.get('q')||'',capturedAt:new Date().toISOString(),blocked,pageReady,documentState:document.readyState,noResults,pending,pendingFeatures,featureNotes,selection,detection,organic:rows,aiOverview:ai,shopping:shop,searchAds:ads,paa,extra,nextPage:nextPage(),counts};
}
function expandAI(){
  for(const el of findFeature(/^AI Overview$/i,'[data-attrid*="ai_overview"],[data-testid*="ai-overview"],[aria-label="AI Overview" i]')){
    const button=visible(el,'button,[role="button"]').find(b=>/^(Show more|Read more|See more|Expand)$/i.test(txt(b)||b.getAttribute('aria-label')||''));
    if(button&&!button.dataset.serpExpanded){button.dataset.serpExpanded='1';button.click();return true;}
  }return false;
}
globalThis.SERPParser={barrier,snapshot,parseMetrics,expandAI,classifyFeatureState,visibleLoading,loadingEvidence};
})();
