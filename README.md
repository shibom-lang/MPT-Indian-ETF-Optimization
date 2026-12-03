# 📰 ETF Optima — Institutional Indian ETF Portfolio Optimizer (v4.0)

[![Vercel Deployment](https://img.shields.io/badge/Vercel-Deployed-000000?style=for-the-badge&logo=vercel&logoColor=white)](https://web-six-zeta-72.vercel.app)
[![Neon Postgres](https://img.shields.io/badge/Neon-Serverless%20Postgres-00E599?style=for-the-badge&logo=postgresql&logoColor=black)](https://neon.tech)
[![Python 3.11](https://img.shields.io/badge/Python-3.11-3776AB?style=for-the-badge&logo=python&logoColor=white)](https://python.org)
[![Node.js 20+](https://img.shields.io/badge/Node.js-20%2B-339933?style=for-the-badge&logo=node.js&logoColor=white)](https://nodejs.org)
[![Pytest 31 Passed](https://img.shields.io/badge/Pytest-31%20Passed-green?style=for-the-badge&logo=pytest&logoColor=white)](tests/)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue?style=for-the-badge)](LICENSE)

**Live Production Terminal:** [https://web-six-zeta-72.vercel.app](https://web-six-zeta-72.vercel.app)  
*(Real-time NSE ETF prices · Financial Times Editorial Interface · Option D Execution Depth · Neon Serverless Postgres)*

---

## 🏛️ Executive Summary

**ETF Optima** is an institutional-grade quantitative Robo-Advisor designed for the Indian ETF ecosystem (NSE). Prepared under the analytical framework of the **NISM Research Analyst (RA Series 15)** certification, the system bridges Modern Portfolio Theory (MPT) with real-world exchange execution constraints.

Unlike generic robo-advisors that output theoretical fractional percentages or generic "AI-slop" card decks, ETF Optima combines:
1. **Financial Times Editorial Design System:** Bespoke newsprint aesthetic (`#FFF1E5`), Oxford Navy typography (`#0C2340`), Claret drawdown accents (`#990F3D`), and monospaced tabular numerals (`JetBrains Mono`).
2.**Execution Depth:** Instant integer whole-share calculation ($\lfloor \text{Allocation} / \text{LTP} \rfloor$), rupee cash remainders, allocation drift tracking, and single-click broker order slips.
3. **3-Layer Hybrid Quantitative Telemetry:** Blends a 65% multi-year structural anchor with 35% EWMA regime dynamics (`126d` return half-life, `63d` covariance half-life), Ledoit-Wolf analytical covariance shrinkage (`δ = 0.15`), SLSQP quadratic optimization, dynamic RBI 91-Day T-Bill risk-free rate (`rbi.org.in`), CVaR 95% tail-risk, Sortino, Calmar, and historical stress testing.
4. **Neon Serverless PostgreSQL & Neon Auth:** Built-in Google OAuth + Email/Password authentication (`neon_auth.*`), multi-tenant relational schema (`public.profiles`, `public.portfolios`, `public.portfolio_holdings`, `public.etf_universe`, `public.backtest_runs`), and connection pooling via `@neondatabase/serverless`.

---

## End-to-End System Architecture

```mermaid
flowchart TD
    subgraph Client ["Client Browser (Financial Times UI)"]
        UI1["Terminal /index.html"]
        UI2["Market Dashboard /dashboard.html"]
        UI3["Compare Studio /compare.html"]
        D_DRAWER["Option D Order & Telemetry Drawer"]
    end

    subgraph Edge ["Vercel Serverless Edge (Node.js 20+)"]
        API_P["/api/prices (Yahoo Finance Chart API v8)"]
        API_H["/api/history (Multi-Horizon Return/Drawdown Engine)"]
        API_C["/api/compare (3-Layer Hybrid SLSQP & 11x11 Correlation)"]
        API_X["/api/excel (Multi-Sheet .xlsx Financial Model)"]
        API_AUTH["/api/auth (Neon Managed Auth Proxy: Google + Email)"]
        API_DB["/api/portfolios (Neon Serverless Postgres Gateway)"]
    end

    subgraph Database ["Neon Serverless PostgreSQL"]
        NEON_POOL["Neon Connection Pooler (WebSocket / HTTP)"]
        TBL_UNI["public.etf_universe (11 Active NSE Instruments)"]
        TBL_PORT["public.portfolios (Authenticated User Models)"]
        TBL_HOLD["public.portfolio_holdings (Constrained Weights)"]
        TBL_BT["public.backtest_runs (CVaR & Distribution Snapshots)"]
    end

    subgraph Core ["Quantitative Research Engine (Python 3.11)"]
        SRC_MPT["src/mpt_core.py (SLSQP + Ledoit-Wolf)"]
        SRC_BT["src/mpt_stress_testing.py (Walk-Forward Validation)"]
        SRC_REP["src/mpt_detailed_report.py (Vector PDF Generator)"]
    end

    UI1 & UI2 & UI3 --> Edge
    D_DRAWER --> API_DB
    API_DB --> NEON_POOL
    NEON_POOL --> TBL_UNI & TBL_PORT & TBL_HOLD & TBL_BT
    Core -.->|Calibrates Frontier & Covariance Matrix| Edge
```

---

## 🎯 Option D: Institutional Execution Depth

Theoretical portfolio percentages often fail in practical execution due to odd-lot integer lot sizing. ETF Optima solves this by introducing **Option D Execution Math**:

$$\text{Shares}_i = \left\lfloor \frac{W_i \times \text{Capital}}{\text{LTP}_i} \right\rfloor$$

$$\text{Effective Capital Invested} = \sum_{i=1}^N \left( \text{Shares}_i \times \text{LTP}_i \right)$$

$$\text{Unallocated Cash Buffer} = \text{Capital} - \text{Effective Capital Invested}$$

$$\text{Execution Drift}_i = \left| \frac{\text{Shares}_i \times \text{LTP}_i}{\text{Effective Capital Invested}} - W_i \right|$$

* **Zero Fractional Shares:** Automatically computes exact whole-unit order counts for Zerodha, Groww, AngelOne, or Dhan.
* **Cash Remainder Ledger:** Tracks exact residual cash down to ₹0.01.
* **Tracking Drift Warning:** Alerts the investor if odd-lot rounding introduces $>0.50\%$ tracking error relative to the optimal Sharpe weights.
* **One-Click Broker Order Slip:** Formatted basket text ready for immediate clipboard paste into order pads.

---

## 🔬 Mathematical Formulation

### 1. Max Sharpe Portfolio (Tangency Portfolio)
Maximizes excess expected return per unit of total portfolio risk:

$$\max_{\mathbf{w}} \quad \frac{\mathbf{w}^T \boldsymbol{\mu} - R_f}{\sqrt{\mathbf{w}^T \boldsymbol{\Sigma} \mathbf{w}}}$$

$$\text{subject to} \quad \sum_{i=1}^N w_i = 1, \quad 0 \le w_i \le 0.45 \quad \forall i$$

Where:
* $\boldsymbol{\mu}_{\text{hybrid}} = 0.65\,\boldsymbol{\mu}_{\text{LT}} + 0.35\,\boldsymbol{\mu}_{\text{EWMA}}$: Hybrid annualized return blending multi-year anchor ($65\%$) and 126-day half-life EWMA signal ($35\%$).
* $\boldsymbol{\Sigma}_{\text{hybrid}} = 0.65\,\boldsymbol{\Sigma}_{\text{shrunk}} + 0.35\,\boldsymbol{\Sigma}_{\text{EWMA}}$: Hybrid covariance blending Ledoit-Wolf shrinkage ($\delta = 0.15$) and 63-day half-life EWMA clustering.
* $R_f$: Live **RBI 91-Day Treasury Bill** cut-off yield fetched dynamically from `rbi.org.in` (`6.11%` as of Dec 2, 2026).
* $w_i \le 0.45$: Regulatory single-asset concentration cap preventing over-leveraging into any single instrument.

### 2. Minimum Volatility Portfolio
Constructs the absolute lowest risk boundary along the Markowitz Efficient Frontier:

$$\min_{\mathbf{w}} \quad \mathbf{w}^T \boldsymbol{\Sigma} \mathbf{w} \quad \text{s.t.} \quad \sum w_i = 1, \quad 0 \le w_i \le 0.45$$

### 3. Downside Tail Risk (CVaR 95%)
Calculates the Conditional Value at Risk (Expected Shortfall) during worst-case 5% left-tail market events:

$$\text{CVaR}_\alpha(\mathbf{w}) = \mathbb{E} \left[ R_p \mid R_p \le \text{VaR}_\alpha(\mathbf{w}) \right]$$

---

## 🌐 Curated 11-ETF Universe (NSE India)

| Ticker | Asset Class | Benchmark | Role in Asset Allocation |
| :--- | :--- | :--- | :--- |
| **`NIFTYBEES.NS`** | Large-Cap Equity | Nifty 50 Index | Core domestic equity growth |
| **`JUNIORBEES.NS`** | Next 50 Equity | Nifty Next 50 Index | Mid/large-cap alpha generation |
| **`MID150BEES.NS`** | Mid-Cap Equity | Nifty Midcap 150 | High-beta compounding factor |
| **`BANKBEES.NS`** | Financial Sector | Nifty Bank Index | High-liquidity structural banking play |
| **`ITBEES.NS`** | Technology Sector | Nifty IT Index | Indian IT & export earnings exposure |
| **`PHARMABEES.NS`** | Healthcare Sector | Nifty Pharma Index | Defensive domestic & global pharma |
| **`MON100.NS`** | US Technology | Nasdaq 100 Index | Currency hedge & global tech exposure |
| **`GOLDBEES.NS`** | Precious Metals | Domestic Gold Spot | Non-correlated inflationary hedge |
| **`SILVERBEES.NS`** | Industrial Metals | Domestic Silver Spot | High-beta commodity diversification |
| **`GSEC10IETF.NS`** | Sovereign Debt | Nifty 10 Yr G-Sec Index | Duration-matched sovereign ballast |
| **`LIQUIDBEES.NS`** | Cash Equivalent | Overnight Call Rate | Zero-volatility cash floor & dividend sweep |

---

## 🐘 Neon Serverless PostgreSQL Database

ETF Optima supports multi-user portfolio tracking and backtest snapshot archiving powered by **Neon Postgres**:

* **Connection Pooling:** Connects via `@neondatabase/serverless` over HTTP with zero connection setup overhead.
* **Row-Level Security (RLS):** Strictly isolates user portfolios using cryptographic UUID tokens.
* **Automated Migrations:** DDL schema in [`docs/database/schema.sql`](docs/database/schema.sql) seeds the 9-ETF catalog and establishes check constraints ($0 \le w_i \le 1$).

### Provisioning on Vercel
1. Open your Vercel Project Dashboard $\rightarrow$ **Storage** $\rightarrow$ **Connect Neon Postgres**.
2. Run the SQL script from [`docs/database/schema.sql`](docs/database/schema.sql) in the Neon Console.
3. For comprehensive setup instructions, see the [`Neon Postgres Guide`](docs/database/NEON_POSTGRES_GUIDE.md).

---

## 📁 Repository Structure

```
.
├── api/                                  # Root Vercel Edge Serverless Handlers (Pure Node.js)
│   ├── _auth.js                          # Neon Auth Session & Profile Helpers
│   ├── _hybridEngine.js                  # 3-Layer Hybrid EWMA+Shrinkage Engine & Live RBI Rf
│   ├── auth.js                           # Neon Managed Auth Proxy (Google OAuth + Email)
│   ├── compare.js                        # Hybrid SLSQP Frontier & 11x11 Heatmap API
│   ├── db.js                             # Neon Postgres HTTP Client
│   ├── excel.js                          # Multi-Sheet .xlsx Financial Model Generator
│   ├── history.js                        # Multi-Horizon Return & Drawdown Service
│   ├── portfolios.js                     # Authenticated Portfolio CRUD & Catalog API
│   └── prices.js                         # Real-Time Yahoo Finance Ingestion
├── docs/                                 # Architectural Documentation & Schemas
│   ├── database/
│   │   ├── NEON_POSTGRES_GUIDE.md        # Neon Serverless Postgres Integration Guide
│   │   └── schema.sql                    # Production PostgreSQL DDL & Seed Script
│   └── generate_docs.py                  # HTML Documentation Generator
├── notebooks/                            # Quantitative Research Lab
│   ├── 01_exploratory_analysis.ipynb     # Original v1 Exploratory Notebook (Preserved)
│   ├── v-02_exploratory_analysis.ipynb   # Hybrid 11-ETF Summary Notebook
│   └── v-02_interactive_analysis.ipynb   # Interactive 11-ETF Hybrid MPT Lab
├── src/                                  # Offline Quantitative Modeling Core
│   ├── api_python/                       # Python API Reference Modules
│   ├── mpt_core.py                       # SciPy SLSQP Solver, Hybrid EWMA, Live RBI Rf
│   ├── mpt_detailed_report.py            # 10-Page Institutional Vector PDF Generator
│   ├── mpt_indian_etf_analysis.py        # Chart & A4 Dashboard Utility
│   └── mpt_white_pdf.py                  # Single-Page White PDF Generator
├── tests/                                # Automated Testing Suite (31 Pytest Tests)
│   ├── test_optimizer.py                 # Hybrid & SLSQP Optimization Unit Tests
│   ├── test_report_generation.py         # PDF Asset & Parameter Checks
│   └── test_schema_syntax.py             # PostgreSQL DDL & Seed Tests
├── web/                                  # Vite Frontend Application
│   ├── api/                              # Local Vite API Mirror
│   ├── public/                           # Static Assets (Reports, Icons)
│   ├── compare.html                      # Financial Times Compare Studio
│   ├── dashboard.html                    # Financial Times Live Market Dashboard
│   ├── index.html                        # Financial Times Main Landing Terminal
│   ├── main.js                           # Reactive State & Option D Execution Engine
│   ├── style.css                         # Financial Times Typography & Newsprint Palette
│   └── vite.config.js                    # Multi-Page Build Configuration
├── package.json                          # Root Node Dependencies & Build Scripts
├── requirements-core.txt                 # Quantitative Python Requirements
└── vercel.json                           # Production Vercel Build Orchestrator
```

---

## ⚡ Quickstart & Local Development

### 1. Prerequisites
* **Node.js:** `v20.11.0` or higher
* **Python:** `v3.10` or `3.11` (for offline research core)

### 2. Frontend Development Server
```bash
# Clone the repository
git clone https://github.com/shibom-lang/MPT-Indian-ETF-Optimization.git
cd MPT-Indian-ETF-Optimization

# Install dependencies and launch Vite
npm install
cd web && npm install && npm run dev
```
Navigate to `http://localhost:5173` to explore the main terminal, `/dashboard.html`, or `/compare.html`.

### 3. Running Pytest Suite
```bash
# Set up Python environment
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements-core.txt pytest

# Execute all 31 unit tests
pytest tests/ -v
```

---

## 🛡️ License & Disclaimer

Distributed under the **MIT License**.

> **Disclaimer:** This software is strictly for educational, scientific, and quantitative research purposes. It does not constitute investment or financial advice. The models and outputs do not guarantee future performance. Please consult a SEBI-registered investment advisor before making financial investments.
