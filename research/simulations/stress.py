from pathlib import Path
import sys

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT.parent))
out = ROOT / 'results'
out.mkdir(exist_ok=True)
import numpy as np
import pandas as pd
from src.mpt_core import compute_returns
p=pd.read_csv(ROOT/'data/research_prices.csv.gz',index_col=0,parse_dates=True)
W=pd.read_csv(out/'targets.csv',index_col=0)
r,mu,S,_=compute_returns(p)
v=np.sqrt(S.diagonal())
covs={'estimated':S,'zero':np.diag(v*v),'high':.75*np.outer(v,v)+.25*np.diag(v*v),'perfect':np.outer(v,v)}
for x in covs.values():assert np.linalg.eigvalsh(x).min()>-1e-8
pd.DataFrame({k:np.sqrt(np.diag(W.values@s@W.values.T)) for k,s in covs.items()},index=W.index).to_csv(out/'correlation_stress.csv')
rows=[]
for i,a in enumerate(p):
    for b in p.columns[i+1:]:
        z=r[[a,b]].dropna()
        rho=z[a].rolling(126).corr(z[b]).dropna()
        rows.append([a,b,len(z),rho.min(),rho.max(),rho.iloc[-1]])
pd.DataFrame(rows,columns='a b count low high latest'.split()).to_csv(out/'rolling.csv',index=False)
assert len(rows)==55
# Instantaneous stresses of initial weights. Percent price shocks, in snapshot order.
scenarios={
 'Equity selloff, metals rally':[-30,-35,-40,-35,-30,15,5,3,0,-30,-20],
 'All risky assets sell off':[-30,-35,-40,-35,-35,-15,-25,-8,0,-35,-30],
 'Pharma down, Gold up':[0,0,0,0,0,20,0,0,0,0,-30],
 'Gold down, Pharma up':[0,0,0,0,0,-30,0,0,0,0,20]}
assert list(W.columns)==['NiftyBees','JuniorBees','BankBees','Mid150Bees','Nasdaq100','GoldBees','SilverBees','GSec10Yr','LiquidBees','ITBees','PharmaBees']
x=pd.DataFrame(scenarios,index=W.columns).T/100
x.join(x@W.T).to_csv(out/'shocks.csv')
print((x@W.T).round(4))
