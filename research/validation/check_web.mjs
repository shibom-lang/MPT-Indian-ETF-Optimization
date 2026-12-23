import fs from 'node:fs';
import {gunzipSync} from 'node:zlib';
const file=name=>new URL(name,import.meta.url);
const source=fs.readFileSync(file('../../web/api/_hybridEngine.js'),'utf8');
const [header,...lines]=gunzipSync(fs.readFileSync(file('../data/research_prices.csv.gz'))).toString().trim().split('\n');
const data=header.split(',').slice(1).map((name,i)=>[name,lines.map(line=>{
 const row=line.split(',');return {date:row[0],close:Number(row[i+1])};
}).filter(v=>v.close>0)]);
const prices=Object.fromEntries(data);
const results=[];
for(const [alpha,cap,rate] of [[.35,.25,.061449],[.35,.35,.061449],[.35,.45,.061449],[.35,.55,.061449],[.35,1,.061449],[0,.45,.061449],[.35,.45,.051449],[.35,.45,.071449]]){
 const code=source.replace('MAX_WEIGHT = 0.45','MAX_WEIGHT = '+cap).replace('HYBRID_ALPHA = 0.35','HYBRID_ALPHA = '+alpha);
 const e=await import('data:text/javascript;base64,'+Buffer.from(code).toString('base64'));
 if(e.MAX_WEIGHT!==cap||e.HYBRID_ALPHA!==alpha)throw Error('Parameter mismatch');
 const assets=e.UNIVERSE.map(m=>e.evaluateAssetEligibility(m,prices[m.short],prices[m.short].at(-1).close));
 const model=e.computeHybridModel(assets,{rate,source:'Research scenario'});
 results.push({alpha,cap,rate,...model.portfolios.maxsharpe,stats:model.asset_stats});
}
fs.writeFileSync(file('../results/web_scenarios.json'),JSON.stringify(results,null,2));
for(const x of results)console.log(x.cap,x.weights.PharmaBees,x.weights.GoldBees,x.metrics.sharpe);
console.log(results[2].stats.filter(x=>['GoldBees','PharmaBees'].includes(x.short)))
