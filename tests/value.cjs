const assert=require('node:assert/strict');
require('../SERP-Research-Pro/parser.js');
for(const [d,p] of [['4.9K$','0$'],['4.9K $','0 $'],['$4.9K','$0'],['$ 4.9K','$ 0'],['4.9 K $','0 $']]){
 const m=SERPParser.parseMetrics('DOMAIN DR 28 AR 5.5M RP 2.9K RD 1.1K KW 1.8K ST 5.5K '+d+' PAGE UR 0 RP 0 RD 0 KW 0 ST 0 '+p+' Words N/A');
 assert.equal(m.domainTraffic,'5.5K');assert.equal(m.organicTraffic,'0');assert.equal(m.domainTrafficValue,d.replaceAll(' ',''));assert.equal(m.trafficValue,p.replaceAll(' ',''));}
console.log('PASS separate domain and page USD amounts');
