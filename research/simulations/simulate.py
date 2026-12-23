"""Fixed snapshot, INR, no live decisions."""
from pathlib import Path
import sys

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT.parent))
out = ROOT / 'results'
out.mkdir(exist_ok=True)
import numpy as np
import pandas as pd
from scipy.optimize import minimize
from src.mpt_core import compute_returns, optimize_portfolios

p=pd.read_csv(ROOT/'data/research_prices.csv.gz',index_col=0,parse_dates=True)
N=10000
rf=.061449
models=['sharpe','minvol','equal']
daily,mu,S,_=compute_returns(p)
fit=optimize_portfolios(mu,S,len(mu),rf,.45,False)
W=np.stack([fit['w_'+m] for m in models])
assert fit['res_sh'].success and fit['res_mv'].success
pd.DataFrame(W,index=models,columns=p.columns).to_csv(out/'targets.csv')
# Broad simulation of feasible weights. Rejection retains uniformity on the capped simplex.
rng=np.random.default_rng(741)
weights=[]
while sum(len(x) for x in weights)<N:
    x=rng.dirichlet(np.ones(len(mu)),N)
    weights.append(x[x.max(axis=1)<=.45])
w=np.vstack(weights)[:N]
vol=np.sqrt(((w@S)*w).sum(1))
pd.DataFrame(dict(annual=w@mu,vol=vol,sharpe=(w@mu-rf)/vol)).to_csv(out/'cloud.csv',index=False)
# Joint blocks keep the same day and order for every ETF. Refit recent risk and mean
# around the current hybrid estimate, conditional on fixed long-run inputs.
def solve(m,s,sharpe):
    def fun(x):
        sx=s@x
        v=x@sx
        if not sharpe:return v,2*sx
        excess=x@m-rf
        return -excess/np.sqrt(v),(excess*sx/v-m)/np.sqrt(v)
    r=minimize(fun,np.ones(len(m))/len(m),jac=True,method='SLSQP',
               bounds=[(0,.45)]*len(m),constraints=dict(type='eq',fun=lambda z:z.sum()-1,jac=lambda z:np.ones_like(z)),
               options=dict(ftol=1e-10,maxiter=300))
    if not r.success:raise RuntimeError(r.message)
    return r.x

common=daily.dropna()
print('Complete sessions:',common.index[0],common.index[-1],len(common),flush=True)
X=common.values
# Circular block indices for input sampling; the same draw perturbs all 11 funds.
def blocks(size,length,block,n):
    start=rng.integers(n,size=(size,(length+block-1)//block,1))
    return ((start+np.arange(block))%n).reshape(size,-1)[:,:length]

def decay(h):
    a=.5**(np.arange(len(X)-1,-1,-1)/h)
    return a/a.sum()
a,b=decay(126),decay(63)
# Anchor shocks to the observed recent estimate on common days.
recent=(X-b@X).T@(b[:,None]*(X-b@X))*252/(1-b@b)
# PSD base from the long-run covariance with diagonal shrinkage.
C=daily.cov(min_periods=30).fillna(0).values*252
L=.85*C+.15*np.diag(C.diagonal())
base=.65*L+.35*recent
assert np.linalg.eigvalsh(base).min()>0
records=[]
for batch in range(N//100):
    for ix in blocks(100,len(X),21,len(X)):
        sample=X[ix]
        m=mu+.35*252*(a@sample-X.mean(0))
        z=sample-b@sample
        s=.65*L+.35*(z.T@(b[:,None]*z))*252/(1-b@b)
        for j in [0,1]:
            v=solve(m,s,j==0)
            assert abs(v.sum()-1)<1e-6 and v.max()<=.450001
            records.append([models[j],abs(v-W[j]).sum()/2,np.sqrt(W[j]@s@W[j]),W[j]@m,*v])
    if batch%25==0:print('Input draws',100*(batch+1),flush=True)
pd.DataFrame(records,columns=['model','turnover','fixed_vol','fixed_mean',*p.columns]).to_csv(out/'input_draws.csv.gz',index=False)
