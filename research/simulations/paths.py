"""Joint moving-block paths, fixed initial weights, no rebalancing. All amounts in INR."""
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
out = ROOT / 'results'
out.mkdir(exist_ok=True)
import numpy as np
import pandas as pd
p=pd.read_csv(ROOT/'data/research_prices.csv.gz',index_col=0,parse_dates=True)
W=pd.read_csv(out/'targets.csv',index_col=0)
rng=np.random.default_rng(991)
stats=[]
def run(label,prices,w,block,haircut):
    # Preserve cumulative movements over gaps by measuring from common close to common close.
    x=prices.dropna()
    r=np.log(x/x.shift()).dropna().values
    per_year=round(len(r)*365.25/(x.index[-1]-x.index[0]).days)
    records=[]
    for _ in range(100):
        length=5*per_year
        start=rng.integers(len(r)-block+1,size=(100,(length+block-1)//block,1))
        idx=(start+np.arange(block)).reshape(100,-1)[:,:length]
        shocks=r[idx]-haircut*r.mean(0)
        paths=np.exp(shocks.cumsum(axis=1))@w.values.T
        running=np.maximum.accumulate(np.maximum(paths,1),axis=1)
        dd=paths/running-1
        for h in (1,3,5):
            k=h*per_year
            for j,m in enumerate(w.index):
                # 10 bp entry and exit each, no taxes or fixed costs.
                value=100000*paths[:,k-1,j]*.999**2
                records.extend(zip([m]*100,[h]*100,value,dd[:,:k,j].min(axis=1)))
    d=pd.DataFrame(records,columns=['model','years','wealth','dd'])
    d.to_csv(out/(label+'.csv.gz'),index=False)
    for (m,h),g in d.groupby(['model','years']):
        assert len(g)==10000 and np.isfinite(g.wealth).all()
        stats.append([label,m,h,x.index[0].date(),len(r),block,*g.wealth.quantile([.05,.5,.95]),
                      (g.wealth<100000).mean(),g.dd.quantile(.05),(g.dd<=-.2).mean()])
for label,block,haircut in [('joint21',21,0),('joint63',63,0),('half_drift',21,.5)]:
    run(label,p,W,block,haircut)
cols=W.columns[W.loc['sharpe']>1e-8]
run('longer_sharpe',p[cols],W.loc[['sharpe'],cols],21,0)
d=pd.DataFrame(stats,columns='case model years start observations block p05 median p95 loss dd05 hit20'.split())
d.to_csv(out/'path_summary.csv',index=False)
print(d[d.years==5].round(3).to_string(index=False))
