import sys,json,warnings,argparse
from pathlib import Path
parser=argparse.ArgumentParser()
parser.add_argument('snapshot', help='JSON mapping ETF names to date/close observations')
args=parser.parse_args()
sys.path.insert(0,str(Path(__file__).resolve().parents[2]))
import numpy as np,pandas as pd
from scipy.optimize import minimize
from src.mpt_core import compute_returns
warnings.filterwarnings('ignore',category=RuntimeWarning)
with open(args.snapshot) as f:
 p=json.load(f)
prices=pd.DataFrame({k:pd.Series({v['date']:v['close'] for v in vs}) for k,vs in p.items()}).sort_index()
(Path(__file__).resolve().parents[1]/'output').mkdir(exist_ok=True)
rows=[]
for year in range(2020,2026):
 for month in (1,4,7,10):
  start=f'{year}-{month:02d}-01';hist=prices.loc[prices.index<start]
  names=hist.columns[hist.count()>=253];hist=hist[names]
  for alpha in (0,.2,.35,.5,1):
   _,mu,sigma,_=compute_returns(hist,hybrid_alpha=alpha)
   for cap in (.25,.35,.45,.55):
    if len(names)*cap<1:continue
    for rf in (.03,.05,.07):
     for strategy in ('maxsharpe','minvol'):
      objective=(lambda w:-(w@mu-rf)/np.sqrt(w@sigma@w)) if strategy=='maxsharpe' else (lambda w:w@sigma@w)
      result=minimize(objective,np.ones(len(names))/len(names),method='SLSQP',bounds=[(0,cap)]*len(names),constraints=[{'type':'eq','fun':lambda w:w.sum()-1}],options={'ftol':1e-10,'maxiter':500})
      if not result.success:continue
      for years in (1,3,5):
       end=f'{year+years}-{month:02d}-01'
       if end>prices.index[-1]:continue
       path=prices.loc[start:end,names].ffill().dropna()
       if len(path)<2:continue
       multiples=path.to_numpy()/path.iloc[0].to_numpy();value=multiples@result.x
       ret=value[-1]-1;dd=np.min(value/np.maximum.accumulate(value)-1)
       eq=multiples.mean(axis=1)
       rows.append(dict(start=start,years=years,alpha=alpha,cap=cap,rf=rf,strategy=strategy,ret=float(ret),net=float(value[-1]*.995-1),dd=float(dd),equal=float(eq[-1]-1)))
print('Completed rows',len(rows),flush=True)
json.dump(rows,open(Path(__file__).resolve().parents[1]/'output/allocation-grid-results.json','w'))
d=pd.DataFrame(rows)
with open(Path(__file__).resolve().parents[1]/'output/allocation-validation.md','w') as f:
 f.write('# Preliminary allocation study with assumed rates\n\nSaved December 11, 2026 price snapshot; current corrected Python covariance. Quarterly starting dates, at least 252 prior price observations per eligible asset. Buy and hold, fractional units. Fixed assumed risk-free scenarios of 3%, 5%, 7% are sensitivity tests, not historical rates. Net returns apply an illustrative 0.5% total wealth drag, not modeled brokerage/taxes. No future observations enter optimization. Current asset universe and overlapping windows limit inference; histories include the existing proxy data.\n\nThese are retrospective comparisons, not an independently held-out parameter-selection experiment. They do not establish an optimal setting.\n\n')
 for h in (1,3,5):
  f.write(f'## {h}-year holdings: Max Sharpe, assumed 5% benchmark\n\n| Recent blend | Cap | Windows | Median cumulative return | Worst cumulative return | Worst drawdown | Beat equal weight |\n|---|---|---|---|---|---|---|\n')
  for (a,c),g in d[(d.years==h)&(d.strategy=='maxsharpe')&(d.rf==.05)].groupby(['alpha','cap']):
   f.write(f'| {a:.0%} | {c:.0%} | {len(g)} | {g.ret.median():.1%} | {g.ret.min():.1%} | {g.dd.min():.1%} | {(g.ret>g.equal).sum()}/{len(g)} |\n')
print('Report saved',flush=True)
