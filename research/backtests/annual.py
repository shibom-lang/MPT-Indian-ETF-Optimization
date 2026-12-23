"""Re-estimate each year vs hold on identical entry/exit dates, with proportional trading costs."""
from pathlib import Path
import sys

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT.parent))
out = ROOT / 'results'
out.mkdir(exist_ok=True)
import pandas as pd
import numpy as np
from src.mpt_core import compute_returns,optimize_portfolios
p=pd.read_csv(ROOT/'data/research_prices.csv.gz',index_col=0,parse_dates=True)
rates=pd.read_csv(ROOT/'data/auction_yields.csv',index_col=0,parse_dates=True).iloc[:,0]
prices=p.ffill(limit=5) # valuation only; trade dates require observed prices
choices={}
for t in pd.date_range('2020-01-01','2026-10-01',freq='QS'):
    hist=p[p.index<t]
    hist=hist.loc[:,(hist.count()>=253)&hist.iloc[-1].notna()]
    if hist.shape[1]<4:continue
    _,m,s,_=compute_returns(hist)
    rate=rates[rates.index<t].iloc[-1]/100
    opt=optimize_portfolios(m,s,len(m),rate,.45,False)
    assert opt['res_sh'].success and opt['res_mv'].success
    choices[t]={k:pd.Series(opt['w_'+k],index=hist.columns) for k in ('sharpe','minvol','equal')}
rows=[]
trades=[]
for t in choices:
 for h in [1,3,5]:
    entry=p.loc[t:,list(choices[t]['equal'].index)].dropna().index[0]
    end=entry+pd.DateOffset(years=h)
    if end>p.index[-1]:continue
    dates=[t+pd.DateOffset(years=i) for i in range(h)]
    universes=[set(choices[z]['equal'].index) for z in dates]
    exitdate=p.loc[:end,sorted(universes[0]|universes[-1])].dropna().index[-1]
    for k in choices[t]:
     for cost in [.001,.003]:
      for schedule in ['hold','annual']:
        units=pd.Series(dtype=float)
        wealth=1.
        costs=0.
        for i,z in enumerate(dates if schedule=='annual' else dates[:1]):
            w=choices[z][k]
            names=units.index.union(w.index)
            trade=p.loc[z:,names].dropna().iloc[0]
            assert trade.name<=exitdate and (trade.name-z).days<=10
            old=units.reindex(names,fill_value=0)*trade
            if i:wealth=old.sum()
            new=wealth
            for _ in range(10):
                fee=cost*(new*w.reindex(names,fill_value=0)-old).abs().sum()
                new=wealth-fee
            costs+=fee
            if i:
                target=w.reindex(names,fill_value=0)
                turnover=(target-old/wealth).abs().sum()/2
                delta=new*target-old
                buys=delta.clip(lower=0).sum()
                sales=-delta.clip(upper=0).sum()
                assert np.isclose(sales-buys,fee,atol=1e-10,rtol=0)
                assert np.isclose(cost*(sales+buys),fee,atol=1e-10,rtol=0)
                assert 0<=turnover<=1+1e-10
                trades.append([t,h,k,cost,trade.name,wealth,turnover,buys,sales,fee])
            units=new*w/trade[w.index]
        final=(units*p.loc[exitdate,units.index]).sum()
        rows.append([t,entry,exitdate,h,k,cost,schedule,final*(1-cost)-1,costs+final*cost])
d=pd.DataFrame(rows,columns='date entry exit years model cost schedule gain costs'.split())
ledger=pd.DataFrame(trades,columns='date years model cost trade_date wealth turnover buys sales fee'.split())
assert len(ledger)==(d.loc[d.schedule=='annual','years']-1).sum()
ledger.to_csv(out/'rebalances.csv',index=False)
d.to_csv(out/'annual.csv',index=False)
q=d.pivot(index=['date','years','model','cost'],columns='schedule',values='gain')
assert np.allclose(q.loc[q.index.get_level_values('years')==1,'annual'],q.loc[q.index.get_level_values('years')==1,'hold'])
print(q.groupby(['years','model','cost']).median().round(4))
