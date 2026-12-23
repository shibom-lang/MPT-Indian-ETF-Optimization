"""Matched-date historical comparisons and conditional allocation diagnostics."""
from itertools import combinations
from pathlib import Path
import sys
import numpy as np
import pandas as pd
root=Path(__file__).resolve().parents[1]
out=root/"results"
sys.path.insert(0,str(root.parent))
from src.mpt_core import compute_returns,optimize_portfolios
p=pd.read_csv(root/'data/research_prices.csv.gz',index_col=0,parse_dates=True)
rows=[]; windows=[]
for a,b in combinations(p,2):
    x=p[[a,b]].dropna()
    r=x.pct_change().dropna()
    roll=r[a].rolling(126).corr(r[b]).dropna()
    row=dict(a=a,b=b,start=x.index[0],end=x.index[-1],corr=r[a].corr(r[b]),
             low=roll.min(),high=roll.max(),last=roll.iloc[-1])
    for h in (1,3,5):
        diff=[]
        for t in pd.date_range(x.index[0],x.index[-1],freq='MS'):
            start=x.index[x.index.searchsorted(t)]
            end=start+pd.DateOffset(years=h)
            if end>x.index[-1]:break
            y=x.loc[start:end]
            assert (end-y.index[-1]).days<8
            u,v=y.iloc[-1]/y.iloc[0]-1
            diff.append(u-v)
            windows.append([a,b,h,start,y.index[-1],u,v])
        row[f'n{h}']=len(diff)
        row[f'w{h}']=sum(v>0 for v in diff)
        row[f'l{h}']=sum(v<0 for v in diff)
        t=x.index[-1]-pd.DateOffset(years=h)
        if t>=x.index[0]:
            u,v=x.iloc[-1]/x.loc[t:].iloc[0]-1
            row[f'a{h}']=u
            row[f'b{h}']=v
    rows.append(row)
d=pd.DataFrame(rows)
assert len(d)==55 and d['corr'].between(-1,1).all()
d.to_csv(out/'pairs.csv',index=False)
pd.DataFrame(windows,columns='a b years entry exit return_a return_b'.split()).to_csv(out/'pair_windows.csv',index=False)
rf=.061449
daily,mu,S,_=compute_returns(p)
lt=daily.mean().values*252
recent=(mu-.65*lt)/.35
def solve(m,s,rate,c):
    fit=optimize_portfolios(m,s,len(m),rate,c,False)
    assert fit['res_sh'].success
    w=fit['w_sharpe']
    assert max(w)<=c+1e-7 and abs(sum(w)-1)<1e-7
    return w
w=solve(mu,S,rf,.45)
def sr(x):return (x@mu-rf)/np.sqrt(x@S@x)
i=p.columns.get_loc('PharmaBees')
data=[]
for j,k in enumerate(p):
    shift=w.copy()
    shift[i]-=.01
    shift[j]+=.01
    data.append([k,lt[j],recent[j],mu[j],np.sqrt(S[j,j]),w[j],w[j]*(S@w)[j]/(w@S@w),sr(shift)-sr(w)])
pd.DataFrame(data,columns='asset long recent blended volatility weight risk_share swap_delta'.split()).to_csv(out/'attribution.csv',index=False)
tests=[]
for alpha in (0,.35,.5):
    _,m,s,_=compute_returns(p,hybrid_alpha=alpha)
    for rate in (rf-.01,rf,rf+.01):
        for cap in (.25,.35,.45,.55,1.):
            x=solve(m,s,rate,cap)
            tests.append(dict(alpha=alpha,rate=rate,cap=cap,sharpe=(x@m-rate)/np.sqrt(x@s@x),**dict(zip(p,x))))
pd.DataFrame(tests).to_csv(out/'cap_scenarios.csv',index=False)
print(d.query("a=='GoldBees' and b=='PharmaBees'").T)
print(pd.read_csv(out/'attribution.csv').round(4).to_string(index=False))
print(pd.DataFrame(tests).query('alpha==.35 and rate==.061449')[['cap','PharmaBees','GoldBees','sharpe']])
