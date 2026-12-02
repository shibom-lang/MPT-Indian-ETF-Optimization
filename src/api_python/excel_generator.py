import yfinance as yf
import pandas as pd
import numpy as np
import openpyxl
from openpyxl.styles import Font, PatternFill, Alignment, Border, Side
import os, sys, pathlib
import datetime

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent.parent))
from mpt_core import (
    TICKERS as CORE_TICKERS, TICKER_NAMES, MAX_WEIGHT, RISK_FREE_RATE,
    download_and_clean, compute_returns, optimize_portfolios, port_return, port_vol,
)

TICKERS = {t: TICKER_NAMES[t] for t in CORE_TICKERS}

def get_live_hybrid_strategies():
    """Run live Hybrid MPT optimization across all 11 ETFs (falls back gracefully if offline)."""
    try:
        prices, available, _ = download_and_clean(CORE_TICKERS, verbose=False)
        _, mu, Sigma, _ = compute_returns(prices, method='hybrid')
        opts = optimize_portfolios(mu, Sigma, len(available), rf=RISK_FREE_RATE, max_weight=MAX_WEIGHT, verbose=False)
        res = {}
        map_k = {'maxsharpe': ('Max Sharpe Portfolio', 'w_sharpe'), 'minvol': ('Min Volatility Portfolio', 'w_minvol'), 'equal': ('Equal Weight Portfolio', 'w_equal')}
        for k, (title, wk) in map_k.items():
            w = opts[wk]
            res[k] = {
                'name': title,
                'return': port_return(w, mu),
                'volatility': port_vol(w, Sigma),
                'weights': {t: float(w_i) for t, w_i in zip(available, w)},
            }
        return res
    except Exception:
        return {
            'maxsharpe': {'name': 'Max Sharpe Portfolio', 'return': 0.2073, 'volatility': 0.1272, 'weights': {
                'PHARMABEES.NS': 0.4500, 'MON100.NS': 0.3256, 'BANKBEES.NS': 0.1122, 'GOLDBEES.NS': 0.0582, 'ITBEES.NS': 0.0540
            }},
            'minvol': {'name': 'Min Volatility Portfolio', 'return': 0.0505, 'volatility': 0.0354, 'weights': {
                'LIQUIDBEES.NS': 0.4500, 'GSEC10IETF.NS': 0.3708, 'PHARMABEES.NS': 0.0654, 'GOLDBEES.NS': 0.0454,
                'NIFTYBEES.NS': 0.0285, 'ITBEES.NS': 0.0185, 'MON100.NS': 0.0125, 'BANKBEES.NS': 0.0077, 'JUNIORBEES.NS': 0.0012
            }},
            'equal': {'name': 'Equal Weight Portfolio', 'return': 0.1234, 'volatility': 0.1023, 'weights': {
                t: 1.0 / len(CORE_TICKERS) for t in CORE_TICKERS
            }}
        }

def fetch_data():
    raw = yf.download(list(TICKERS.keys()), period='5y', auto_adjust=True, progress=False, group_by='column')
    closes = raw['Close'].copy() if isinstance(raw.columns, pd.MultiIndex) else raw.copy()
    closes.dropna(how='all', inplace=True)
    closes.ffill(inplace=True)
    
    benchmark = closes['NIFTYBEES.NS']
    benchmark_ret = benchmark.pct_change().dropna()
    
    stats = {}
    for t in TICKERS.keys():
        prices = closes[t].dropna()
        if len(prices) == 0:
            prices = pd.Series([100]*len(benchmark), index=benchmark.index)
        
        current_price = float(prices.iloc[-1])
        ret = prices.pct_change().dropna()
        
        align_ret, align_bench = ret.align(benchmark_ret, join='inner')
        cov = align_ret.cov(align_bench)
        var = align_bench.var()
        beta = cov / var if var != 0 else 1.0
        
        div_yield = 0.015 if 'LIQUID' not in t and 'GSEC' not in t else 0.06
        if 'GOLD' in t or 'SILVER' in t:
            div_yield = 0.0
            
        stats[t] = {
            'price': current_price,
            'beta': beta,
            'div_yield': div_yield
        }
    return stats

def generate_excel(amount, strategy_id):
    stats = fetch_data()
    live_strats = get_live_hybrid_strategies()
    strategy = live_strats.get(strategy_id, live_strats['maxsharpe'])
    weights = strategy['weights']
    
    wb = openpyxl.Workbook()
    
    # ---------------------------------------------------------
    # SHEET 1: Portfolio Beta Calculator
    # ---------------------------------------------------------
    ws1 = wb.active
    ws1.title = "Portfolio Beta Calculator"
    
    ws1.append(["Portfolio Beta Calculator - " + strategy['name']])
    ws1.cell(row=1, column=1).font = Font(size=14, bold=True)
    ws1.append([])
    
    header_fill = PatternFill(start_color="1F4E78", end_color="1F4E78", fill_type="solid")
    header_font = Font(color="FFFFFF", bold=True)
    
    headers = ["Ticker Symbol", "Company Name", "Shares Held", "Share Price", "Portfolio Value", "Weight", "5Y Beta", "Weighted Beta"]
    ws1.append(headers)
    for col in range(1, len(headers)+1):
        cell = ws1.cell(row=3, column=col)
        cell.fill = header_fill
        cell.font = header_font
        ws1.column_dimensions[openpyxl.utils.get_column_letter(col)].width = 18
        
    total_val = 0
    total_beta = 0
    row_idx = 4
    for t, w in weights.items():
        if w > 0:
            val = amount * w
            price = stats[t]['price']
            shares = int(val / price)
            actual_val = shares * price
            beta = stats[t]['beta']
            w_beta = beta * w
            
            ws1.append([t, TICKERS[t], shares, price, actual_val, w, beta, w_beta])
            
            ws1.cell(row=row_idx, column=3).number_format = '#,##0'
            ws1.cell(row=row_idx, column=4).number_format = '₹#,##0.00'
            ws1.cell(row=row_idx, column=5).number_format = '₹#,##0.00'
            ws1.cell(row=row_idx, column=6).number_format = '0.00%'
            ws1.cell(row=row_idx, column=7).number_format = '0.00'
            ws1.cell(row=row_idx, column=8).number_format = '0.000'
            
            total_val += actual_val
            total_beta += w_beta
            row_idx += 1
            
    ws1.append(["", "TOTAL", "", "", total_val, 1.0, "", total_beta])
    for col in range(1, len(headers)+1):
        ws1.cell(row=row_idx, column=col).font = Font(bold=True)
    ws1.cell(row=row_idx, column=5).number_format = '₹#,##0.00'
    ws1.cell(row=row_idx, column=6).number_format = '0.00%'
    ws1.cell(row=row_idx, column=8).number_format = '0.000'
    
    # ---------------------------------------------------------
    # SHEET 2: Portfolio Projection Schedule
    # ---------------------------------------------------------
    ws2 = wb.create_sheet(title="Portfolio Projection")
    
    ws2.append(["Portfolio Projection Schedule (10 Years) - " + strategy['name']])
    ws2.cell(row=1, column=1).font = Font(size=14, bold=True)
    ws2.append([])
    
    proj_headers = ["Year", "Beginning Value", "Expected Capital Return", "Expected Dividend", "Ending Value"]
    ws2.append(proj_headers)
    for col in range(1, len(proj_headers)+1):
        cell = ws2.cell(row=3, column=col)
        cell.fill = header_fill
        cell.font = header_font
        ws2.column_dimensions[openpyxl.utils.get_column_letter(col)].width = 22
        
    exp_ret = strategy['return']
    avg_div = sum(stats[t]['div_yield'] * w for t, w in weights.items() if w > 0)
    cap_ret = exp_ret - avg_div
    
    current_val = total_val
    for year in range(1, 11):
        cap_gain = current_val * cap_ret
        div_inc = current_val * avg_div
        end_val = current_val + cap_gain + div_inc
        
        ws2.append([f"Year {year}", current_val, cap_gain, div_inc, end_val])
        row_idx = year + 3
        for col in range(2, 6):
            ws2.cell(row=row_idx, column=col).number_format = '₹#,##0.00'
            
        current_val = end_val
        
    # ---------------------------------------------------------
    # SHEET 3: Cash Flow & Dividend Schedule
    # ---------------------------------------------------------
    ws3 = wb.create_sheet(title="Cash Flow Schedule")
    ws3.append(["Cash Flow & Dividend Schedule - " + strategy['name']])
    ws3.cell(row=1, column=1).font = Font(size=14, bold=True)
    ws3.append([])
    
    cf_headers = ["ETF", "Shares", "Current Price", "Value", "Expected Div Yield", "Annual Dividend Income"]
    ws3.append(cf_headers)
    for col in range(1, len(cf_headers)+1):
        cell = ws3.cell(row=3, column=col)
        cell.fill = header_fill
        cell.font = header_font
        ws3.column_dimensions[openpyxl.utils.get_column_letter(col)].width = 20
        
    total_div = 0
    row_idx = 4
    for t, w in weights.items():
        if w > 0:
            val = amount * w
            price = stats[t]['price']
            shares = int(val / price)
            actual_val = shares * price
            div_y = stats[t]['div_yield']
            div_inc = actual_val * div_y
            
            ws3.append([TICKERS[t], shares, price, actual_val, div_y, div_inc])
            ws3.cell(row=row_idx, column=2).number_format = '#,##0'
            ws3.cell(row=row_idx, column=3).number_format = '₹#,##0.00'
            ws3.cell(row=row_idx, column=4).number_format = '₹#,##0.00'
            ws3.cell(row=row_idx, column=5).number_format = '0.00%'
            ws3.cell(row=row_idx, column=6).number_format = '₹#,##0.00'
            total_div += div_inc
            row_idx += 1
            
    ws3.append(["TOTAL", "", "", total_val, "", total_div])
    for col in range(1, len(cf_headers)+1):
        ws3.cell(row=row_idx, column=col).font = Font(bold=True)
    ws3.cell(row=row_idx, column=4).number_format = '₹#,##0.00'
    ws3.cell(row=row_idx, column=6).number_format = '₹#,##0.00'
    
    path = f"/tmp/Portfolio_Wealth_Model_{strategy_id}.xlsx"
    wb.save(path)
    return path
