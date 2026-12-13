"""Compare both engines on staggered listings and a missing trading session."""
import json
import subprocess
from pathlib import Path
import numpy as np
import pandas as pd
from src.mpt_core import compute_returns, optimize_portfolios


def test_calendar_parity():
    rng = np.random.default_rng(12)
    prices = pd.DataFrame(100*np.cumprod(1+rng.normal(.00065,.012,(360,4)), axis=0),
                          index=pd.bdate_range('2022-01-01', periods=360))
    prices.iloc[:90, 3] = np.nan
    prices.iloc[240, 0] = np.nan
    prices.iloc[241:, 0] *= 1.12
    daily, mu, sigma, _ = compute_returns(prices)
    assert daily.iloc[239:241, 0].isna().all()
    opt = optimize_portfolios(mu, sigma, 4, rf=.05, verbose=False)
    data = [[dict(date=t.date().isoformat(), close=x) for t,x in prices[k].dropna().items()]
            for k in prices]
    script = """
    import * as e from './web/api/_hybridEngine.js';
    import fs from 'node:fs';
    const assets=JSON.parse(fs.readFileSync(0,'utf8')).map((p,i)=>
        e.evaluateAssetEligibility(e.UNIVERSE[i],p,p.at(-1).close));
    const m=e.computeHybridModel(assets,{rate:.05,source:'test'});
    console.log(JSON.stringify(m));
    """
    model = json.loads(subprocess.check_output(
        ['node','--input-type=module','-e',script], input=json.dumps(data), text=True,
        cwd=Path(__file__).resolve().parents[1]))
    np.testing.assert_allclose([a['ann_return'] for a in model['asset_stats']],100*mu,atol=.0051)
    for js, py in [('maxsharpe','w_sharpe'),('minvol','w_minvol'),('equal','w_equal')]:
        weights=model['portfolios'][js]['weights']
        np.testing.assert_allclose([weights[k] for k in model['tickers']],100*opt[py],atol=.02)
