# ETF Optima research

[Read the simulation study](Simulation-study.pdf) · [Return to the application](../README.md)

The research asks whether a portfolio would have held up on other starting dates, under different estimates and after paying for trades. Its outputs provide context for the three portfolio rules. The backtest winner never sets the live weights.

## Start with the question

| Question | Method | Evidence |
|---|---|---|
| What if I had invested earlier? | Fit on earlier observations, then hold fractional units | [Holding outcomes](results/holdings.csv) and [historical events](results/events.csv) |
| Would a different cap or blend help? | Pick a setting on completed earlier windows and evaluate later starts | [Five choices](results/holdout.csv) and [20 choices](results/expanded/holdout.csv) |
| What would annual portfolio changes cost? | Compare identical starts and exits with two fee assumptions | [Paired runs](results/annual.csv) and [348 reviews](results/rebalances.csv) |
| Why did an ETF reach the cap? | Change one assumption at a time and inspect contributions | [Attribution](results/attribution.csv), [Python scenarios](results/cap_scenarios.csv) and [JavaScript checks](results/web_scenarios.json) |
| How often did market leadership change? | Compare each pair on common dates | [55 pairs](results/pairs.csv) and [individual windows](results/pair_windows.csv) |
| What if correlations rise or leaders reverse? | Change correlations and apply individual and joint shocks | [Rolling correlations](results/rolling.csv), [correlation stress](results/correlation_stress.csv), [shocks](results/shocks.csv) and [reversals](results/reversals.csv) |
| What if recent estimates are unreliable? | Resample joint return blocks and refit both optimizers 10,000 times | [Starting weights](results/targets.csv) and the sensitivity section of the study |
| How do holding outcomes depend on assumptions? | Compound 10,000 resampled paths per scenario | [Path summaries](results/path_summary.csv) |
| Did a larger sample improve precision? | Compare the first 1,200 draws with all 10,000 for 20 seeds | [Web simulation comparison](results/web_cloud.csv) |
| Did an experimental forecast help? | Compare Ridge with the scaled hybrid estimate | [Forecast errors and actual returns](results/forecasts.csv) |

## Inputs and data flow

- [Adjusted prices](data/research_prices.csv.gz) contain 1,963 dated rows for 11 ETFs from January 2019 through 11 December 2026. Pandas reads the compressed CSV directly. Yahoo Finance histories include missing observations, staggered listings and proxy data for Mid150.
- [91-day auction yields](data/auction_yields.csv) are in percent, compiled from RBI data by [Measure of India](https://measure.thisindianlife.today/data/rates-tbill-91/). Historical fits use the latest earlier observation. The snapshot sensitivity experiments use 6.1449%.
- [Python](../src/mpt_core.py) supplies shared research statistics and optimization. JavaScript scenarios run the [web engine](../web/api/_hybridEngine.js) in memory. The two current notebooks read the same compressed dataset.
- [Published validation data](../web/src/validation.json) supplies Compare, the calculator PDF and the workbook. Replaying the holding study writes this dated summary. A live quote refresh leaves the saved study unchanged.

## Interpreting the results

A **start** is one hypothetical purchase at the start of a quarter, using the first common available trading session. The one-year study has three starts in 2020 and four per year from 2021 through 2025. That gives 23 starts. Requiring three or five complete years leaves 15 or seven starts. The windows overlap.

The initial study used five combinations of recent weight and cap. The expanded study crossed five recent weights with four caps. The two experiments share the same default rows and produce different candidate and selection tables. Only the expanded tables live in [results/expanded](results/expanded/). The historical [assumed-rate study](results/allocation-validation.md) uses a different benchmark and fee convention.

Returns and weights in the Python results are fractions unless indicated otherwise. The web scenario weights are percentages. In the annual test, costs are 0.10% or 0.30% per side, including entry and exit, before tax. The ledger records interim reviews only. Multiply wealth, purchases, sales and fees by starting capital to obtain rupees. One-way turnover is half the sum of absolute changes between pre-trade and target weights. Input sensitivity compares hypothetical targets without executing trades.

The holding study uses separate illustrative execution and tax assumptions. Its after-tax results cannot be compared directly with the pre-tax annual test to isolate trading costs. The current universe, shared dates, historical rates and proxy histories limit inference. The selection study has no independent five-year holdout.

## Reproduce the study

Use Python 3.11 and Node.js 22 from the repository root. Run in a fresh checkout if you want to retain local results. The scripts replace their corresponding output tables. The Python engine may attempt a benchmark lookup at import, but the dated experiments pass their rates explicitly.

```bash
python3 -m venv .venv
source .venv/bin/activate
python -m pip install -r research/requirements.txt pytest
python research/backtests/validate_holdings.py
python research/backtests/validate_holdings.py --expanded
python research/backtests/pairs.py
python research/backtests/annual.py
python research/simulations/simulate.py
python research/simulations/paths.py
python research/simulations/stress.py
node research/validation/check_web.mjs
node research/validation/web_cloud.mjs
python -m pytest -q tests/test_research_records.py
```

The default and expanded runs share event, forecast and reversal outputs. The expanded run records analytic solver retries. Large raw draws, sampled paths and runtime logs stay local. Minor numerical differences can occur across platforms.

The original study used the folder name `robustness`. Its standalone ZIP retains the old layout. In this checkout the scripts above replace those paths. The [earlier assumed-rate script](backtests/run_allocation_validation.py) accepts a separate JSON mapping of ETF names to date and close records and writes to the ignored output directory.

### Report replays

After running the experiments, the commands below produce the three dated component reports under `research/output/`. Their commentary is specific to the December dataset. The published PDF combines historical pages and editorial commentary. It remains separate from generated replays and the live calculator PDF.

```bash
python research/documents/build_fix.py
python research/documents/build_guide.py
python research/documents/make_report.py
```
