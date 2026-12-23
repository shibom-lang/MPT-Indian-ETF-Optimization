"""Verify the checked-in research snapshot and its link to the website."""
import json
from pathlib import Path

import numpy as np
import pandas as pd

ROOT = Path(__file__).resolve().parents[1]
RESULTS = ROOT / "research/results"


def test_published_holding_windows():
    study = json.loads((ROOT / "web/src/validation.json").read_text())
    prices = pd.read_csv(ROOT / "research/data/research_prices.csv.gz", index_col=0)
    assert study["asOf"] == prices.index[-1]
    for grid, count in [(RESULTS, 5), (RESULTS / "expanded", 20)]:
        data = pd.read_csv(grid / "holdings.csv")
        assert len(data[["recent", "cap"]].drop_duplicates()) == count
        assert (data.auction < data.decision).all()
        assert (data.decision <= data.entry).all()
        assert (data.exit <= study["asOf"]).all()
        base = data.query("recent == .35 and cap == .45 and spread == .0005")
        for horizon, models in study["holds"].items():
            for model, stats in models.items():
                rows = base[(base.years == int(horizon)) & (base.model == model)]
                assert rows.decision.nunique() == len(rows) == stats["count"]
                assert np.isclose(rows.after_tax.median(), stats["median"])
                assert np.isclose(rows.drawdown.min(), stats["drawdown"])


def test_matching_python_and_javascript_scenarios():
    python = pd.read_csv(RESULTS / "cap_scenarios.csv")
    web = json.loads((RESULTS / "web_scenarios.json").read_text())
    assert len(web) == 8
    for scenario in web:
        mask = np.logical_and.reduce([
            np.isclose(python[k], scenario[k]) for k in ("rate", "alpha", "cap")
        ])
        match = python.loc[mask]
        assert len(match) == 1
        weights = scenario["weights"]
        assert set(weights) == set(python.columns[4:])
        np.testing.assert_allclose(
            match.iloc[0][list(weights)].to_numpy() * 100, list(weights.values()),
            rtol=0, atol=.005,
        )
        assert np.isclose(sum(weights.values()), 100, rtol=0, atol=1e-7)


def test_interim_trade_ledger():
    runs = pd.read_csv(RESULTS / "annual.csv").query("schedule == 'annual'")
    trades = pd.read_csv(RESULTS / "rebalances.csv")
    keys = ["date", "model", "years", "cost"]
    counts = trades.groupby(keys).size()
    expected = runs.years - 1
    actual = runs.join(counts.rename("reviews"), on=keys).reviews.fillna(0)
    assert actual.eq(expected).all() and actual.sum() == len(trades)
    assert trades.turnover.between(0, 1).all()
    np.testing.assert_allclose(trades.sales - trades.buys, trades.fee, atol=1e-10)
    np.testing.assert_allclose((trades.sales + trades.buys) * trades.cost, trades.fee)
