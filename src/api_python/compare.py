
"""
/api/compare — Returns full MPT comparison data (portfolio weights, metrics,
cumulative growth series, efficient frontier cloud) for the Compare Dashboard.
Heavy endpoint (~30s cold start) — results are cached for 6 hours.
"""

from http.server import BaseHTTPRequestHandler
import json
import time

_CACHE: dict = {}
CACHE_TTL = 6 * 3600  # 6 hours


class handler(BaseHTTPRequestHandler):
    def do_GET(self):
        global _CACHE
        try:
            now = time.time()
            if _CACHE.get('ts') and now - _CACHE['ts'] < CACHE_TTL:
                payload = _CACHE['data']
            else:
                payload = _build_data()
                _CACHE = {'ts': now, 'data': payload}

            self.send_response(200)
            self.send_header('Content-type', 'application/json')
            self.send_header('Access-Control-Allow-Origin', '*')
            self.send_header('Cache-Control', 'public, max-age=3600')
            self.end_headers()
            self.wfile.write(payload.encode('utf-8'))

        except Exception as e:
            self.send_response(500)
            self.send_header('Content-type', 'application/json')
            self.send_header('Access-Control-Allow-Origin', '*')
            self.end_headers()
            self.wfile.write(json.dumps({'error': str(e)}).encode('utf-8'))


def _build_data() -> str:
    import sys, pathlib
    import numpy as np
    import pandas as pd
    sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent.parent))
    from mpt_core import (
        TICKERS, SHORT_NAMES, RISK_FREE_RATE, MAX_WEIGHT, TRADING_DAYS, N_MC,
        download_and_clean, compute_returns, optimize_portfolios,
        run_monte_carlo, portfolio_metrics, portfolio_daily_series,
    )
    import datetime

    COLORS = {
        'NIFTYBEES.NS': '#0C2340', 'JUNIORBEES.NS': '#990F3D',
        'BANKBEES.NS': '#D97706',  'GOLDBEES.NS': '#B8860B',
        'LIQUIDBEES.NS': '#5B6B82', 'MID150BEES.NS': '#00665E',
        'MON100.NS': '#4A3E72', 'SILVERBEES.NS': '#8899A6',
        'GSEC10IETF.NS': '#B83280', 'ITBEES.NS': '#2563EB', 'PHARMABEES.NS': '#059669',
    }
    RF = RISK_FREE_RATE
    TDAYS = TRADING_DAYS

    prices, available, _ = download_and_clean(TICKERS, verbose=False)
    n = len(available)
    snames = [SHORT_NAMES[t] for t in available]
    colors = [COLORS.get(t, '#0C2340') for t in available]

    daily, mu, Sigma, corr_s = compute_returns(prices, method='hybrid')
    mu_s = pd.Series(mu, index=available)
    cov_s = pd.DataFrame(Sigma, index=available, columns=available)

    opts = optimize_portfolios(mu, Sigma, n, rf=RF, max_weight=MAX_WEIGHT, verbose=False)
    w_sh, w_mv, w_eq = opts['w_sharpe'], opts['w_minvol'], opts['w_equal']

    def _fmt_metrics(w):
        pm = portfolio_metrics(w, mu, Sigma, daily, available, rf=RF)
        pd_s = portfolio_daily_series(w, daily, available)
        var95 = float(np.percentile(pd_s, 5))
        return {
            'return': round(pm['return'] * 100, 2),
            'vol': round(pm['vol'] * 100, 2),
            'sharpe': round(pm['sharpe'], 4),
            'sortino': round(pm['sortino'], 4),
            'max_dd': round(pm['max_dd'] * 100, 2),
            'calmar': round(pm['calmar'], 4),
            'var_95': round(var95 * 100, 2),
            'cvar_95': round(pm['cvar_95'] * 100, 2),
        }

    pm_sh = _fmt_metrics(w_sh)
    pm_mv = _fmt_metrics(w_mv)
    pm_eq = _fmt_metrics(w_eq)

    dates = [d.strftime('%Y-%m-%d') for d in daily.index]
    g_sh = [round(float(v), 4) for v in ((1 + portfolio_daily_series(w_sh, daily, available)).cumprod() * 100).values]
    g_mv = [round(float(v), 4) for v in ((1 + portfolio_daily_series(w_mv, daily, available)).cumprod() * 100).values]
    g_eq = [round(float(v), 4) for v in ((1 + portfolio_daily_series(w_eq, daily, available)).cumprod() * 100).values]

    etf_growth = {}
    for t in available:
        cum = (1 + daily[t].fillna(0.0)).cumprod() * 100
        etf_growth[SHORT_NAMES[t]] = [round(float(v), 4) for v in cum.values]

    def dd_series(w):
        pd_s = portfolio_daily_series(w, daily, available)
        cum = (1 + pd_s).cumprod()
        dd = (cum / cum.cummax()) - 1
        return [round(float(v) * 100, 4) for v in dd.values]

    mc = run_monte_carlo(mu, Sigma, n, n_mc=N_MC, max_weight=MAX_WEIGHT, rf=RF, seed=42)
    mc_r = [round(float(x) * 100, 3) for x in mc['returns']]
    mc_v = [round(float(x) * 100, 3) for x in mc['vols']]
    mc_sr = [round(float(x), 4) for x in mc['sharpes']]

    corr_list = np.nan_to_num(corr_s.values, nan=0.0).tolist()

    asset_stats = []
    for t in available:
        dr = daily[t].dropna()
        ann = float(mu_s[t])
        vol = float(np.sqrt(cov_s.loc[t, t]))
        px_col = prices[t].dropna()
        mdd = float(((px_col / px_col.cummax()) - 1).min())
        total = float((px_col.iloc[-1] / px_col.iloc[0]) - 1)
        asset_stats.append({
            'name': SHORT_NAMES[t],
            'color': COLORS.get(t, '#0C2340'),
            'ann_return': round(ann * 100, 2),
            'ann_vol': round(vol * 100, 2),
            'sharpe': round((ann - RF) / vol if vol > 1e-10 else 0, 4),
            'max_dd': round(mdd * 100, 2),
            'total_return': round(total * 100, 2),
            'best_day': round(float(dr.max()) * 100, 2),
            'worst_day': round(float(dr.min()) * 100, 2),
        })

    result = {
        'generated_at': datetime.datetime.now().isoformat(),
        'model': 'hybrid_ewma_shrinkage',
        'tickers': snames,
        'colors': colors,
        'portfolios': {
            'maxsharpe': {
                'name': 'Max Sharpe',
                'label': 'Max Sharpe',
                'color': '#0C2340',
                'weights': {snames[i]: round(float(w_sh[i]) * 100, 2) for i in range(n)},
                'metrics': pm_sh,
            },
            'minvol': {
                'name': 'Min Volatility',
                'label': 'Min Volatility',
                'color': '#00665E',
                'weights': {snames[i]: round(float(w_mv[i]) * 100, 2) for i in range(n)},
                'metrics': pm_mv,
            },
            'equal': {
                'name': 'Equal Weight',
                'label': 'Equal Weight',
                'color': '#990F3D',
                'weights': {snames[i]: round(float(w_eq[i]) * 100, 2) for i in range(n)},
                'metrics': pm_eq,
            },
        },
        'dates': dates,
        'growth': {
            'maxsharpe': g_sh,
            'minvol': g_mv,
            'equal': g_eq,
            **etf_growth,
        },
        'drawdown': {
            'maxsharpe': dd_series(w_sh),
            'minvol': dd_series(w_mv),
            'equal': dd_series(w_eq),
        },
        'monte_carlo': {
            'vols': mc_v,
            'returns': mc_r,
            'sharpes': mc_sr,
        },
        'correlation': {
            'labels': snames,
            'matrix': corr_list,
        },
        'asset_stats': asset_stats,
        'meta': {
            'start': str(daily.index[0].date()),
            'end': str(daily.index[-1].date()),
            'n_days': len(daily),
            'rf': round(RF * 100, 2),
        },
    }
    return json.dumps(result)
