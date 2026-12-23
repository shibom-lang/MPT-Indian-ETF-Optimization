# ETF Optima

Compare three ways of allocating money across 11 Indian-listed ETFs. ETF Optima shows estimated risk and return, converts a budget into whole units, and lets readers examine how the rules behaved at different historical starting dates.

[Open the website](https://web-six-zeta-72.vercel.app) · [Read the simulation study](research/Simulation-study.pdf) · [Reproduce the research](research/README.md)

## What can an investor check?

- **Dashboard** shows price changes and available history. Check the dates before comparing funds with different listing histories.
- **Compare** shows weights, risk measures, growth, drawdowns, pairwise correlations and historical stress periods.
- **Calculator** rounds target amounts down to whole units and accounts for uninvested cash. The PDF and XLSX downloads use the calculator basket. Copying an order list leaves execution to the investor.

## Portfolio construction

| Rule | Objective | Allocation |
|---|---|---|
| Max Sharpe | Maximize estimated excess return per unit of portfolio volatility | Long only, up to 45% per eligible ETF |
| Minimum Volatility | Minimize estimated portfolio variance | Same constraints |
| Equal Weight | Divide the budget evenly | 1 divided by the number of eligible ETFs |

The two optimizers require weights to sum to one. With a 45% ceiling at least three eligible funds are necessary. Prices can move actual weights beyond their initial targets between reviews.

The model combines 65% long-term estimates with 35% exponentially weighted estimates. The recent return half-life is 126 sessions and the covariance half-life is 63. The long-term covariance estimate retains variances and shrinks off-diagonal entries by 15%. Each return pair requires matching adjacent price observations.

For weights $w$, expected annual returns $\mu$, annual covariance $\Sigma$ and the 91-day Treasury bill benchmark $r_f$, the model evaluates

$$
R_p = w^T \mu, \qquad
\sigma_p = \sqrt{w^T \Sigma w}, \qquad
S_p = \frac{R_p - r_f}{\sigma_p}.
$$

The Python engine uses SciPy SLSQP. The JavaScript engine uses projected gradient optimization. A separate Monte Carlo comparison samples 10,000 capped allocations. Compare displays 1,000 of the points and the calculator PDF uses all 10,000. The sample count does not determine the optimized weights.

## Understanding the historical evidence

The saved study covers January 2019 through 11 December 2026. At each quarter, the test uses earlier prices and the last available earlier T-bill auction yield. Eligible ETFs need 253 earlier prices and a quote at the last prior session. A complete holding period must fit inside the dataset.

| Holding period | Completed starts | First starting quarter | Last starting quarter |
|---|---:|---|---|
| 1 year | 23 | April 2020 | October 2025 |
| 3 years | 15 | April 2020 | October 2023 |
| 5 years | 7 | April 2020 | October 2021 |

For example, the first two five-year investments ran from April 2020 to April 2025 and July 2020 to July 2025. They share most of their history. The seven windows cannot establish how today's allocation will perform. Pharma BeES lacked enough earlier quotes at every five-year start.

The [study](research/Simulation-study.pdf) separates fixed-unit holding tests, annual portfolio reviews, estimation sensitivity and simulated price paths. Fees and tax scenarios are illustrative. New listings, proxy histories and the use of today's fund universe limit comparisons. Long-term calculator projections assume a constant rate.

## Repository map

| Location | Responsibility |
|---|---|
| [web](web/) | Vite pages, calculator, PDF and spreadsheet exports |
| [api](api/) and [web/api](web/api/) | Serverless routes for the two deployment roots |
| [src](src/) | Shared Python engine and report scripts |
| [notebooks](notebooks/) | The two v-02 notebooks use the shared Python calculations |
| [research](research/) | Dated data, backtests, simulations, validation and evidence tables |
| [tests](tests/) | Portfolio constraints, calendar alignment, saved portfolios and downloads |
| [Database setup](docs/database/NEON_POSTGRES_GUIDE.md) | Optional Neon configuration and [schema](docs/database/schema.sql) |

## Local development

Use Node.js 22.12+ and Python 3.11. From the repository root run

```bash
npm --prefix web ci
npm --prefix web run dev
```

Vite serves the frontend. The local Vite server alone does not run the serverless routes. For end-to-end use, run the linked Vercel project with its environment configured. Keep credentials outside Git.

### Build and test

```bash
python3 -m venv .venv
source .venv/bin/activate
python -m pip install -r requirements-core.txt pytest
python -m pytest -q
node --test tests/*.test.mjs
npm --prefix web run build
```

The Python calendar test invokes Node. The optional database integration test uses an isolated PostgreSQL instance when `PGLITE_MODULE` points to the PGlite module entry file. Research dependencies and replay commands are in the [research guide](research/README.md).

ETF Optima is an educational research project. Historical simulations and estimated allocations do not guarantee future returns.
