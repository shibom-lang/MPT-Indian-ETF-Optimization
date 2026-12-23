# Preliminary allocation study with assumed rates

Saved December 11, 2026 price snapshot; current corrected Python covariance. Quarterly starting dates, at least 252 prior price observations per eligible asset. Buy and hold, fractional units. Fixed assumed risk-free scenarios of 3%, 5%, 7% are sensitivity tests, not historical rates. Net returns apply an illustrative 0.5% total wealth drag, not modeled brokerage/taxes. No future observations enter optimization. Current asset universe and overlapping windows limit inference; histories include the existing proxy data.

These are retrospective comparisons, not an independently held-out parameter-selection experiment. They do not establish an optimal setting.

## 1-year holdings: Max Sharpe, assumed 5% benchmark

| Recent blend | Cap | Windows | Median cumulative return | Worst cumulative return | Worst drawdown | Beat equal weight |
|---|---|---|---|---|---|---|
| 0% | 25% | 23 | 18.3% | -7.7% | -24.5% | 9/23 |
| 0% | 35% | 23 | 17.4% | -9.7% | -24.2% | 9/23 |
| 0% | 45% | 23 | 18.2% | -12.8% | -22.5% | 9/23 |
| 0% | 55% | 23 | 18.7% | -16.4% | -22.4% | 9/23 |
| 20% | 25% | 23 | 17.5% | -8.1% | -21.5% | 7/23 |
| 20% | 35% | 23 | 17.4% | -10.1% | -22.1% | 9/23 |
| 20% | 45% | 23 | 17.4% | -13.3% | -24.2% | 9/23 |
| 20% | 55% | 23 | 17.4% | -16.9% | -23.2% | 9/23 |
| 35% | 25% | 23 | 15.5% | -8.4% | -22.5% | 7/23 |
| 35% | 35% | 23 | 16.2% | -10.4% | -20.9% | 7/23 |
| 35% | 45% | 23 | 15.7% | -13.7% | -23.7% | 7/23 |
| 35% | 55% | 23 | 15.7% | -17.4% | -23.9% | 7/23 |
| 50% | 25% | 23 | 15.5% | -8.8% | -23.2% | 7/23 |
| 50% | 35% | 23 | 15.9% | -10.8% | -20.1% | 7/23 |
| 50% | 45% | 23 | 15.5% | -14.1% | -23.0% | 7/23 |
| 50% | 55% | 23 | 15.5% | -17.9% | -24.5% | 7/23 |
| 100% | 25% | 23 | 16.2% | -10.4% | -26.0% | 7/23 |
| 100% | 35% | 23 | 11.8% | -12.7% | -19.7% | 9/23 |
| 100% | 45% | 23 | 12.5% | -16.3% | -24.2% | 8/23 |
| 100% | 55% | 23 | 13.1% | -20.5% | -25.2% | 8/23 |
## 3-year holdings: Max Sharpe, assumed 5% benchmark

| Recent blend | Cap | Windows | Median cumulative return | Worst cumulative return | Worst drawdown | Beat equal weight |
|---|---|---|---|---|---|---|
| 0% | 25% | 15 | 45.9% | 35.7% | -16.5% | 1/15 |
| 0% | 35% | 15 | 46.9% | 22.5% | -19.7% | 5/15 |
| 0% | 45% | 15 | 52.9% | 24.7% | -20.9% | 8/15 |
| 0% | 55% | 15 | 51.6% | 27.0% | -21.2% | 7/15 |
| 20% | 25% | 15 | 47.1% | 35.5% | -20.9% | 2/15 |
| 20% | 35% | 15 | 46.8% | 22.8% | -22.5% | 5/15 |
| 20% | 45% | 15 | 54.2% | 25.0% | -20.6% | 7/15 |
| 20% | 55% | 15 | 55.4% | 27.0% | -21.6% | 7/15 |
| 35% | 25% | 15 | 49.4% | 35.2% | -26.7% | 4/15 |
| 35% | 35% | 15 | 48.6% | 23.0% | -23.4% | 5/15 |
| 35% | 45% | 15 | 55.9% | 25.2% | -22.4% | 7/15 |
| 35% | 55% | 15 | 56.9% | 27.0% | -22.1% | 7/15 |
| 50% | 25% | 15 | 51.7% | 34.9% | -27.2% | 4/15 |
| 50% | 35% | 15 | 50.8% | 23.3% | -22.9% | 6/15 |
| 50% | 45% | 15 | 58.3% | 25.5% | -22.2% | 7/15 |
| 50% | 55% | 15 | 60.1% | 27.0% | -23.1% | 7/15 |
| 100% | 25% | 15 | 51.9% | 33.6% | -30.1% | 5/15 |
| 100% | 35% | 15 | 46.9% | 23.5% | -24.3% | 6/15 |
| 100% | 45% | 15 | 53.2% | 24.4% | -24.2% | 6/15 |
| 100% | 55% | 15 | 56.5% | 27.0% | -25.2% | 8/15 |
## 5-year holdings: Max Sharpe, assumed 5% benchmark

| Recent blend | Cap | Windows | Median cumulative return | Worst cumulative return | Worst drawdown | Beat equal weight |
|---|---|---|---|---|---|---|
| 0% | 25% | 7 | 111.1% | 87.5% | -15.9% | 3/7 |
| 0% | 35% | 7 | 108.2% | 59.8% | -15.6% | 3/7 |
| 0% | 45% | 7 | 122.7% | 48.1% | -17.4% | 3/7 |
| 0% | 55% | 7 | 142.2% | 53.4% | -21.1% | 4/7 |
| 20% | 25% | 7 | 111.4% | 81.4% | -15.1% | 3/7 |
| 20% | 35% | 7 | 108.2% | 54.8% | -14.8% | 3/7 |
| 20% | 45% | 7 | 123.9% | 42.3% | -17.8% | 3/7 |
| 20% | 55% | 7 | 142.2% | 46.2% | -21.6% | 4/7 |
| 35% | 25% | 7 | 108.7% | 76.1% | -14.3% | 2/7 |
| 35% | 35% | 7 | 108.2% | 50.2% | -15.4% | 3/7 |
| 35% | 45% | 7 | 124.9% | 38.0% | -18.3% | 3/7 |
| 35% | 55% | 7 | 135.9% | 40.9% | -22.1% | 4/7 |
| 50% | 25% | 7 | 109.4% | 70.1% | -15.0% | 1/7 |
| 50% | 35% | 7 | 107.0% | 44.8% | -16.2% | 3/7 |
| 50% | 45% | 7 | 115.6% | 34.4% | -19.1% | 4/7 |
| 50% | 55% | 7 | 118.6% | 36.7% | -23.1% | 4/7 |
| 100% | 25% | 7 | 109.4% | 50.1% | -16.9% | 1/7 |
| 100% | 35% | 7 | 107.6% | 46.4% | -19.7% | 3/7 |
| 100% | 45% | 7 | 105.8% | 50.1% | -24.2% | 4/7 |
| 100% | 55% | 7 | 105.8% | 42.5% | -25.2% | 4/7 |

## Chronological parameter selection

For each purchase date, select the blend/cap with highest median net return among outcomes that finished strictly before that date; require at least four completed windows. Compare with fixed 35% recent / 45% cap. Assumed benchmark 5%. This is a retrospective nested chronological check, not pristine independent data. Selection criterion is return only and is not a recommendation.

maxsharpe, 1 years: 15 test starts; selected rule wins 3; median net return selected 17.7%, baseline 19.6%; worst drawdown selected -22.4%, baseline -23.7%.

minvol, 1 years: 15 test starts; selected rule wins 12; median net return selected 16.2%, baseline 13.2%; worst drawdown selected -14.3%, baseline -11.2%.

maxsharpe, 3 years: insufficient completed training outcomes followed by a complete test period.

minvol, 3 years: insufficient completed training outcomes followed by a complete test period.

maxsharpe, 5 years: insufficient completed training outcomes followed by a complete test period.

minvol, 5 years: insufficient completed training outcomes followed by a complete test period.


## Estimation sensitivity and annual reset cost scenarios

100 seeded perturbations of expected returns (independent 2 percentage-point standard deviation, covariance held fixed): median one-way allocation turnover 10.0%; 95th percentile 45.0%. These are sensitivity scenarios, not probabilities or forecasts.

maxsharpe: annual recomputation and full portfolio reset, 5 completed calendar-year legs, assumed 5% benchmark, illustrative annual wealth drag 0.1%: cumulative return 80.9%. Full-wealth drag is a sensitivity assumption, not transaction-level brokerage or tax modeling.

maxsharpe: annual recomputation and full portfolio reset, 5 completed calendar-year legs, assumed 5% benchmark, illustrative annual wealth drag 0.5%: cumulative return 77.3%. Full-wealth drag is a sensitivity assumption, not transaction-level brokerage or tax modeling.

maxsharpe: annual recomputation and full portfolio reset, 5 completed calendar-year legs, assumed 5% benchmark, illustrative annual wealth drag 1.0%: cumulative return 72.9%. Full-wealth drag is a sensitivity assumption, not transaction-level brokerage or tax modeling.

minvol: annual recomputation and full portfolio reset, 5 completed calendar-year legs, assumed 5% benchmark, illustrative annual wealth drag 0.1%: cumulative return 71.4%. Full-wealth drag is a sensitivity assumption, not transaction-level brokerage or tax modeling.

minvol: annual recomputation and full portfolio reset, 5 completed calendar-year legs, assumed 5% benchmark, illustrative annual wealth drag 0.5%: cumulative return 68.0%. Full-wealth drag is a sensitivity assumption, not transaction-level brokerage or tax modeling.

minvol: annual recomputation and full portfolio reset, 5 completed calendar-year legs, assumed 5% benchmark, illustrative annual wealth drag 1.0%: cumulative return 63.8%. Full-wealth drag is a sensitivity assumption, not transaction-level brokerage or tax modeling.

