(() => {
 const categories=[
 ['organic','Organic results','Rank, URL, displayed title and snippet',true],
 ['ahrefs','Ahrefs SEO metrics','DR, UR, backlinks, domains, traffic, keywords',true],
 ['ai','AI Overview','Visible summary and citation links',true],
 ['shopping','Shopping ads','Product, price, merchant, links',true],
 ['ads','Google Search ads','Sponsored titles, descriptions and links',true],
 ['paa','People Also Ask','Visible questions and text',true],
 ['ideas','Ahrefs Keyword Ideas','Visible suggestions from the active Ahrefs sidebar tab',true],
 ['related','Related searches','Suggested search queries and search links',false],
 ['featured','Featured snippets','Answer excerpt, source and links',false],
 ['local','Local pack','Business listings, ratings and visible details',false],
 ['video','Video results','Video titles, sources and links',false],
 ['images','Image results','Visible image result titles and links',false],
 ['stories','Top stories','News headlines and source links',false],
 ['forums','Discussions & forums','Discussion blocks and thread links',false],
 ['sitelinks','Sitelinks','Additional links under each result',false],
 ['reviews','Product ratings & prices','Visible ratings, review counts and price ranges',false],
 ['knowledge','Knowledge panel','Visible entity summary and links',false]
 ];
 const defaults=Object.fromEntries(categories.map(([key,,,on])=>[key,on]));
 const selection=raw=>Object.fromEntries(categories.map(([key,,,on])=>[key,typeof raw?.[key]==='boolean'?raw[key]:on]));
 globalThis.SERPConfig={categories,defaults,selection};
})();
Object.assign(SERPConfig,{
 metrics:{domainRating:'Domain DR',ahrefsRank:'Domain AR',domainRP:'Domain RP',domainRD:'Domain RD',domainKeywords:'Domain KW',domainTraffic:'Domain ST',domainTrafficValue:'Domain ST ($)',urlRating:'Page UR',pageRP:'Page RP',referringDomains:'Page RD',organicKeywords:'Page KW',organicTraffic:'Page ST',trafficValue:'Page ST ($)',words:'Page Words',backlinks:'Page BL (if shown)',domainBacklinks:'Domain BL (if shown)'},
 fields(raw={},strict=true){
 return Object.fromEntries(Object.keys(this.metrics).map(k=>[k,['required','optional','off'].includes(raw?.[k])?raw[k]:k==='domainRating'&&strict?'required':'optional']))
 }
});
