"""Run with python3 research/backtests/validate_holdings.py from repository root."""
from pathlib import Path
import argparse
import sys, json
import numpy as np
import pandas as pd
from sklearn.linear_model import Ridge
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler
ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT))
from src.mpt_core import compute_returns, optimize_portfolios

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument('--expanded', action='store_true', help='Use twenty settings instead of five')
args = parser.parse_args()
out = ROOT / 'research/results'
grid = out / 'expanded' if args.expanded else out
grid.mkdir(parents=True, exist_ok=True)
settings = [(a,c) for a in (0,.2,.35,.5,1) for c in (.25,.35,.45,.55)] if args.expanded else [
    (.35,.45), (.2,.35), (.35,.25), (.5,.45), (0,.45)
]
p = pd.read_csv(ROOT/'research/data/research_prices.csv.gz', index_col=0, parse_dates=True)
rates = pd.read_csv(ROOT/'research/data/auction_yields.csv', index_col=0, parse_dates=True).iloc[:,0]
assert p.index.is_monotonic_increasing and p.index.is_unique and (p.stack()>0).all()
equity = {'NiftyBees','JuniorBees','BankBees','Mid150Bees','ITBees','PharmaBees'}
debt = {'LiquidBees','GSec10Yr'}
capital = 100000
rows, shocks, predictions = [], [], []
# Non-overlapping 21-session labels. Features and labels use observed history only.
def features(x):
    r=x.pct_change(fill_method=None)
    return pd.concat([x.pct_change(k,fill_method=None) for k in (21,63,126)] +
                     [r.rolling(63).std()],axis=1)

def forecast(hist):
    train, test = [], []
    for name in hist:
        x=hist[name].dropna()
        f=features(x).set_axis(["r21","r63","r126","vol"],axis=1)
        train.append(f.assign(target=x.shift(-21)/x-1).iloc[::-21].dropna())
        test.append(f.iloc[-1].values)
    data=pd.concat(train)
    model=make_pipeline(StandardScaler(),Ridge(alpha=10))
    return model.fit(data.values[:,:4],data.target).predict(test)

def simulate(path,w,spread):
    # Adjusted-price equivalents, fractional holdings. Separate fees from tax.
    buy=(.00015+.00004+spread)
    value=w*capital/(1+buy)
    growth=path.values/path.values[0]
    gross=growth[-1]*value
    sell=gross*(spread+.00004+.00001*path.columns.isin(equity))+15.34*(w>0)
    net=gross.sum()-sell.sum()
    gains=gross-value
    long=path.index[-1]>path.index[0]+pd.DateOffset(years=1)
    eq=path.columns.isin(equity)
    bonds=path.columns.isin(debt)
    taxable=np.maximum(gains,0)
    tax=(max(0,gains[eq].sum()-125000)*.125 if long else max(0,gains[eq].sum())*.2)
    tax+=(taxable[bonds].sum()*.30+taxable[~(eq|bonds)].sum()*(.125 if long else .30))
    curve=growth@value
    return [gross.sum()*(1+buy)/capital-1,net/capital-1,(net-1.04*tax)/capital-1,
            (curve/np.maximum.accumulate(curve)-1).min()]

for t in pd.date_range('2020-01-01','2026-10-01',freq='QS'):
    hist=p.loc[p.index<t]
    hist=hist.loc[:,(hist.count()>=253)&hist.iloc[-1].notna()]
    if hist.shape[1]<4: continue
    rd=rates.index[rates.index<t][-1]
    assert (t-rd).days<=21
    rf=rates[rd]/100
    _,mu,S,_=compute_returns(hist)
    pred=forecast(hist)
    forward=p.loc[t:,hist.columns].dropna()
    if len(forward)>21:
        actual=forward.iloc[21]/forward.iloc[0]-1
        for name,a,b,y in zip(hist.columns,pred,mu*21/252,actual):
            predictions.append([t,name,a,b,y])
    for recent,cap in settings:
        _,m,s,_=compute_returns(hist,hybrid_alpha=recent)
        fit=optimize_portfolios(m,s,len(m),rf,cap,False)
        for flag,key in [('res_sh','w_sharpe'),('res_mv','w_minvol')]:
            if fit[flag].success: continue
            from scipy.optimize import minimize
            print('Analytic retry',t,recent,cap,key,fit[flag].message,flush=True)
            def objective(x):
                sx=s@x
                var=x@sx
                if key=='w_minvol': return var,2*sx
                ex=x@m-rf
                return -ex/np.sqrt(var),(ex*sx/var-m)/np.sqrt(var)
            retry=minimize(objective,np.ones(len(m))/len(m),jac=True,method='SLSQP',
                bounds=[(0,cap)]*len(m),constraints=dict(type='eq',fun=lambda x:x.sum()-1,jac=lambda x:np.ones_like(x)),
                options=dict(ftol=1e-10,maxiter=1000))
            assert retry.success, retry.message
            fit[key]=retry.x
        for model in ['sharpe','minvol','equal']:
            if model=='equal' and (recent,cap)!=(.35,.45): continue
            w=fit['w_'+model]
            assert abs(w.sum()-1)<1e-7 and min(w)>=-1e-8 and max(w)<=cap+1e-7
            for h in [1,3,5]:
                end=forward.index[0]+pd.DateOffset(years=h)
                if end>p.index[-1]:continue
                path=forward.loc[:end]
                assert (end-path.index[-1]).days<10
                for spread in [.0005,.002]:
                    rows.append([t,rd,rf,model,recent,cap,h,spread,path.index[0],path.index[-1],len(w),
                                 *simulate(path,w,spread)])
            if (recent,cap)==(.35,.45):
                for loser in hist:
                    for winner in hist:
                        if loser!=winner:
                            shocks.append([t,model,loser,winner,-.3*w[hist.columns.get_loc(loser)]+.2*w[hist.columns.get_loc(winner)]])
d=pd.DataFrame(rows,columns='decision auction rate model recent cap years spread entry exit assets gross net after_tax drawdown'.split())
d.to_csv(grid/'holdings.csv',index=False)
pd.DataFrame(shocks,columns='decision model loser winner impact'.split()).to_csv(out/'reversals.csv',index=False)
pd.DataFrame(predictions,columns='decision asset ridge hybrid actual'.split()).to_csv(out/'forecasts.csv',index=False)

events=[]
for start,end in [('2020-02-19','2020-03-24'),('2020-04-01','2020-12-31'),
                  ('2022-01-03','2022-12-30'),('2024-07-22','2024-07-26')]:
    past=p.loc[p.index<start]
    past=past.loc[:,(past.count()>=253)&past.iloc[-1].notna()]
    _,m,s,_=compute_returns(past)
    rf=rates.loc[rates.index<start].iloc[-1]/100
    fit=optimize_portfolios(m,s,len(m),rf,.45,False)
    assert fit['res_sh'].success and fit['res_mv'].success
    path=p.loc[start:end,past.columns].dropna()
    for model in ['sharpe','minvol','equal']:
        w=fit['w_'+model]
        events.append([start,end,model,simulate(path,w,.0005)[0]])
pd.DataFrame(events,columns=['start','end','model','gross']).to_csv(out/'events.csv',index=False)
# Freeze each candidate using only completed one-year returns before 2023.
selection=[]
for model in ['sharpe','minvol']:
    sub=d[(d.model==model)&(d.spread==.0005)]
    train=sub[(sub.exit<'2023-01-01')&(sub.years==1)]
    score=train.groupby(['recent','cap']).after_tax.median()
    a,c=score.idxmax()
    for h in [1,3]:
        test=sub[(sub.decision>='2023-01-01')&(sub.years==h)]
        x=test[(test.recent==a)&(test.cap==c)].set_index('decision')
        y=test[(test.recent==.35)&(test.cap==.45)].set_index('decision')
        assert x.index.equals(y.index)
        selection.append([model,a,c,h,len(x),x.after_tax.median(),y.after_tax.median(),x.drawdown.min(),y.drawdown.min()])
pd.DataFrame(selection,columns='model recent cap years count selected baseline selected_dd baseline_dd'.split()).to_csv(grid/'holdout.csv',index=False)

# Publish a compact, dated study. The experimental forecasts never feed weights.
study={'asOf':p.index[-1].date().isoformat(),'holds':{},'events':{}}
base=d[(d.recent==.35)&(d.cap==.45)&(d.spread==.0005)]
for h,group in base.groupby('years'):
    study['holds'][str(h)]={}
    for model,g in group.groupby('model'):
        study['holds'][str(h)][model]=dict(count=len(g),median=g.after_tax.median(),
            worst=g.after_tax.min(),losses=int((g.after_tax<0).sum()),drawdown=g.drawdown.min())
for start,end,model,gain in events:
    study['events'].setdefault(start+' / '+end,{})[model]=gain
(ROOT/'web/src/validation.json').write_text(json.dumps(study,indent=2,allow_nan=False)+'\n')
