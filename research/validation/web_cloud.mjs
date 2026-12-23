import fs from 'node:fs';
import {gunzipSync} from 'node:zlib';
const file = name => new URL(name, import.meta.url);
const src=fs.readFileSync(file('../../web/api/_hybridEngine.js'),'utf8');
const [head,...rows]=gunzipSync(fs.readFileSync(file('../data/research_prices.csv.gz'))).toString().trim().split('\n').map(x=>x.split(','));
const result=['seed,draws,median,q95,best,optimized'];
for(let seed=42;seed<62;seed++){
 const code=src.replace('mulberry32(42)','mulberry32('+seed+')');
 if (seed !== 42 && code === src) throw Error('Could not vary simulation seed');
 const e=await import('data:text/javascript;base64,'+Buffer.from(code).toString('base64'));
 const a=e.UNIVERSE.map(m=>{
  const i=head.indexOf(m.short),p=rows.filter(x=>+x[i]>0).map(x=>({date:x[0],close:+x[i]}));
  return e.evaluateAssetEligibility(m,p,p.at(-1).close);
 });
 const model=e.computeHybridModel(a,{rate:.061449,source:'study'});
 if(model.monte_carlo.sharpes.length!==10000)throw Error('Incorrect sample size');
 for(const n of [1200,10000]){
  const s=model.monte_carlo.sharpes.slice(0,n).sort((a,b)=>a-b);
  result.push([seed,n,s[n/2],s[n*.95],s.at(-1),model.portfolios.maxsharpe.metrics.sharpe].join(','));
 }
}
fs.writeFileSync(file('../results/web_cloud.csv'),result.join('\n'));
