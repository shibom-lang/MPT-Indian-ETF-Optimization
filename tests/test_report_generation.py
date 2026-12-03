import os
import pathlib
import pytest

def test_detailed_report_pdf_exists():
    # Committed production PDF served by Vercel must always exist on fresh CI checkouts
    pub = pathlib.Path("web/public/MPT_Indian_ETF_Detailed_Report.pdf")
    assert pub.exists(), f"Expected {pub} to exist"
    assert pub.stat().st_size > 100_000, f"Expected {pub} to be > 100KB, got {pub.stat().st_size}"

    # Local build/output copies are checked when present
    for p in [
        pathlib.Path("src/output/MPT_Indian_ETF_Detailed_Report.pdf"),
        pathlib.Path("dist/MPT_Indian_ETF_Detailed_Report.pdf"),
    ]:
        if p.exists():
            assert p.stat().st_size > 100_000, f"Expected {p} to be > 100KB, got {p.stat().st_size}"

def test_dashboard_white_pdf_exists():
    assert pathlib.Path("src/mpt_white_pdf.py").exists()
    p = pathlib.Path("src/output/MPT_Indian_ETF_Dashboard_WHITE.pdf")
    if p.exists():
        assert p.stat().st_size > 50_000, f"Expected {p} to be > 50KB"

def test_dashboard_a4_pdf_exists():
    assert pathlib.Path("src/mpt_indian_etf_analysis.py").exists()
    p = pathlib.Path("src/output/MPT_Indian_ETF_Dashboard_A4.pdf")
    if p.exists():
        assert p.stat().st_size > 50_000, f"Expected {p} to be > 50KB"

def test_core_parameters():
    from src.mpt_core import RISK_FREE_RATE, MAX_WEIGHT, N_MC, TRADING_DAYS, TICKERS
    assert 0.02 < RISK_FREE_RATE < 0.15, "Risk-free rate must be a valid annualized RBI 91D T-Bill rate"
    assert MAX_WEIGHT == 0.45, "Max single asset weight cap must be 45%"
    assert N_MC >= 10_000, "Monte Carlo simulations must be at least 10,000"
    assert TRADING_DAYS == 252, "Annual trading days must be 252"
    assert len(TICKERS) in (9, 11), "Universe must cover 9 or 11 Indian ETFs"
