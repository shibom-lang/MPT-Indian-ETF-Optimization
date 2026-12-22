import { execute, reportData } from './src/basket.js';
/* ─────────────────────────────────────────────────────────
   ETF Optima — Main JavaScript Engine (Demat Execution & FT System)
   Handles: live prices, interactive calculator, whole-share
   execution schedule, collapsible quant telemetry, and reports.
   ───────────────────────────────────────────────────────── */

// ─── UNIVERSE METADATA & HYBRID PORTFOLIO BASELINE ────────
const ASSET_META = {
    NiftyBees:  { ticker: 'NIFTYBEES.NS',  color: '#0C2340' },
    JuniorBees: { ticker: 'JUNIORBEES.NS', color: '#990F3D' },
    BankBees:   { ticker: 'BANKBEES.NS',   color: '#D97706' },
    Mid150Bees: { ticker: 'MID150BEES.NS', color: '#00665E' },
    Nasdaq100:  { ticker: 'MON100.NS',     color: '#4A3E72' },
    GoldBees:   { ticker: 'GOLDBEES.NS',   color: '#B8860B' },
    SilverBees: { ticker: 'SILVERBEES.NS', color: '#8899A6' },
    GSec10Yr:   { ticker: 'GSEC10IETF.NS', color: '#B83280' },
    LiquidBees: { ticker: 'LIQUIDBEES.NS', color: '#5B6B82' },
    ITBees:     { ticker: 'ITBEES.NS',     color: '#2563EB' },
    PharmaBees: { ticker: 'PHARMABEES.NS', color: '#059669' },
};

const PORTFOLIOS = {
    maxsharpe: {
        title: 'Max Sharpe Portfolio',
        returnRate: 0.2078,
        vol: 0.1273,
        sharpe: 1.0986,
        sortino: 1.1950,
        drawdown: -0.2865,
        cvar95: -0.0216,
        solver: 'Hybrid EWMA + Capped Simplex Optimizer',
        iterations: '65% long-term + 35% 126d EWMA',
        shrinkage: 'Fixed diagonal shrinkage (15%) + 63d EWMA Cov',
        allocations: [
            { name: 'PharmaBees',   pct: 0.4500, color: '#059669', ticker: 'PHARMABEES.NS' },
            { name: 'Nasdaq100',    pct: 0.3249, color: '#4A3E72', ticker: 'MON100.NS' },
            { name: 'BankBees',     pct: 0.1128, color: '#D97706', ticker: 'BANKBEES.NS' },
            { name: 'GoldBees',     pct: 0.0593, color: '#B8860B', ticker: 'GOLDBEES.NS' },
            { name: 'ITBees',       pct: 0.0530, color: '#2563EB', ticker: 'ITBEES.NS' },
            { name: 'NiftyBees',    pct: 0.0000, color: '#0C2340', ticker: 'NIFTYBEES.NS' },
            { name: 'JuniorBees',   pct: 0.0000, color: '#990F3D', ticker: 'JUNIORBEES.NS' },
            { name: 'Mid150Bees',   pct: 0.0000, color: '#00665E', ticker: 'MID150BEES.NS' },
            { name: 'SilverBees',   pct: 0.0000, color: '#8899A6', ticker: 'SILVERBEES.NS' },
            { name: 'GSec10Yr',     pct: 0.0000, color: '#B83280', ticker: 'GSEC10IETF.NS' },
            { name: 'LiquidBees',   pct: 0.0000, color: '#5B6B82', ticker: 'LIQUIDBEES.NS' },
        ],
    },
    minvol: {
        title: 'Min Volatility Portfolio',
        returnRate: 0.0509,
        vol: 0.0353,
        sharpe: -0.4848,
        sortino: -0.7331,
        drawdown: -0.0408,
        cvar95: -0.0041,
        solver: 'Hybrid EWMA + Capped Simplex Optimizer',
        iterations: '65% long-term + 35% 126d EWMA',
        shrinkage: 'Fixed diagonal shrinkage (15%) + 63d EWMA Cov',
        allocations: [
            { name: 'LiquidBees',   pct: 0.4500, color: '#5B6B82', ticker: 'LIQUIDBEES.NS' },
            { name: 'GSec10Yr',     pct: 0.3694, color: '#B83280', ticker: 'GSEC10IETF.NS' },
            { name: 'PharmaBees',   pct: 0.0661, color: '#059669', ticker: 'PHARMABEES.NS' },
            { name: 'GoldBees',     pct: 0.0456, color: '#B8860B', ticker: 'GOLDBEES.NS' },
            { name: 'NiftyBees',    pct: 0.0300, color: '#0C2340', ticker: 'NIFTYBEES.NS' },
            { name: 'ITBees',       pct: 0.0179, color: '#2563EB', ticker: 'ITBEES.NS' },
            { name: 'Nasdaq100',    pct: 0.0126, color: '#4A3E72', ticker: 'MON100.NS' },
            { name: 'BankBees',     pct: 0.0069, color: '#D97706', ticker: 'BANKBEES.NS' },
            { name: 'JuniorBees',   pct: 0.0015, color: '#990F3D', ticker: 'JUNIORBEES.NS' },
            { name: 'Mid150Bees',   pct: 0.0000, color: '#00665E', ticker: 'MID150BEES.NS' },
            { name: 'SilverBees',   pct: 0.0000, color: '#8899A6', ticker: 'SILVERBEES.NS' },
        ],
    },
    equal: {
        title: 'Equal Weight Portfolio',
        returnRate: 0.1170,
        vol: 0.1019,
        sharpe: 0.4806,
        sortino: 0.5137,
        drawdown: -0.2519,
        cvar95: -0.0170,
        solver: 'Naive 1/N Benchmark Allocation',
        iterations: 'Exact 9.09% 11-Asset Partition',
        shrinkage: 'Hybrid 7-Year Covariance',
        allocations: [
            { name: 'NiftyBees',    pct: 0.091, color: '#0C2340', ticker: 'NIFTYBEES.NS' },
            { name: 'JuniorBees',   pct: 0.091, color: '#990F3D', ticker: 'JUNIORBEES.NS' },
            { name: 'BankBees',     pct: 0.091, color: '#D97706', ticker: 'BANKBEES.NS' },
            { name: 'Mid150Bees',   pct: 0.091, color: '#00665E', ticker: 'MID150BEES.NS' },
            { name: 'Nasdaq100',    pct: 0.091, color: '#4A3E72', ticker: 'MON100.NS' },
            { name: 'ITBees',       pct: 0.091, color: '#2563EB', ticker: 'ITBEES.NS' },
            { name: 'PharmaBees',   pct: 0.091, color: '#059669', ticker: 'PHARMABEES.NS' },
            { name: 'GoldBees',     pct: 0.091, color: '#B8860B', ticker: 'GOLDBEES.NS' },
            { name: 'SilverBees',   pct: 0.091, color: '#8899A6', ticker: 'SILVERBEES.NS' },
            { name: 'GSec10Yr',     pct: 0.091, color: '#B83280', ticker: 'GSEC10IETF.NS' },
            { name: 'LiquidBees',   pct: 0.090, color: '#5B6B82', ticker: 'LIQUIDBEES.NS' },
        ],
    },
};

// ─── LIVE & REFERENCE LTP PRICES (NSE) ────────────────────
const ETF_PRICES = {
    'GoldBees': 102.61,
    'Mid150Bees': 238.36,
    'Nasdaq100': 303.31,
    'JuniorBees': 799.55,
    'NiftyBees': 296.51,
    'BankBees': 666.79,
    'SilverBees': 145.79,
    'GSec10Yr': 260.93,
    'LiquidBees': 999.99,
    'ITBees': 37.10,
    'PharmaBees': 30.38
};

let currentTab = 'maxsharpe';
let currentAmount = 100000;

// ─── FORMATTERS ───────────────────────────────────────────
function fmtINR(amount) {
    if (amount >= 10000000) return `₹${(amount / 10000000).toFixed(2)} Cr`;
    if (amount >= 100000)   return `₹${(amount / 100000).toFixed(2)} L`;
    if (amount >= 1000)     return `₹${(amount / 1000).toFixed(1)}K`;
    return `₹${Math.round(amount).toLocaleString('en-IN')}`;
}

function fmtCurrencyExact(amount) {
    return '₹' + Number(amount).toLocaleString('en-IN', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2
    });
}

function compoundGrow(principal, rate, years) {
    return principal * Math.pow(1 + rate, years);
}

function formatIndianWords(num) {
    if (isNaN(num) || num <= 0) return 'Enter an investment amount';
    if (num >= 10000000) return `₹ ${(num/10000000).toFixed(2)} Crore Rupees`;
    if (num >= 100000) {
        const lakhs = (num / 100000);
        const lText = lakhs === 1 ? 'One Lakh' : `${lakhs.toLocaleString('en-IN', {maximumFractionDigits:2})} Lakh`;
        return `₹ ${num.toLocaleString('en-IN')} · ${lText} Rupees`;
    }

    return `₹ ${num.toLocaleString('en-IN')} Rupees`;
}

// ─── TAB & AMOUNT CONTROLLERS ─────────────────────────────
function updateSliderFill(val) {
    const slider = document.getElementById('invest-slider');
    if (!slider) return;
    const min = parseFloat(slider.min) || 5000;
    const max = parseFloat(slider.max) || 1000000;
    const clamped = Math.min(Math.max(val, min), max);
    const pct = ((clamped - min) / (max - min)) * 100;
    slider.style.background = `linear-gradient(to right, var(--ft-navy) 0%, var(--ft-navy) ${pct.toFixed(1)}%, #E5D7C9 ${pct.toFixed(1)}%, #E5D7C9 100%)`;
}

function syncQuickButtons(val) {
    document.querySelectorAll('.qa-btn').forEach(btn => {
        const match = (btn.getAttribute('onclick') || '').match(/setAmount\((\d+)\)/);
        if (match) {
            btn.classList.toggle('active', Number(match[1]) === Number(val));
        }
    });
}

let savedTargets = null;
let marketModel = null;
let cachedMarket = false;
function calculatorModel(key) {
    return savedTargets?.key === key ? savedTargets : PORTFOLIOS[key];
}
function resetTargets() {
    savedTargets = null;
    const status = document.getElementById('save-portfolio-status');
    delete status.dataset.sticky;
    status.textContent = 'Using current model targets.';
    mountedTabs.clear();
    renderCalculator();
}
function validCapital() {
    const input = document.getElementById('invest-amount');
    return input.value !== '' && input.validity.valid;
}

function setAmount(val) {
    const input = document.getElementById('invest-amount');
    const slider = document.getElementById('invest-slider');
    if (input) input.value = val;
    if (slider) slider.value = val;
    currentAmount = val;
    updateSliderFill(val);
    syncQuickButtons(val);
    renderCalculator();
}

function switchTab(tab) {
    if (savedTargets && savedTargets.key !== tab) resetTargets();
    currentTab = tab;
    document.querySelectorAll('.tab-btn').forEach(btn => btn.classList.remove('active'));
    const activeBtn = document.getElementById(`tab-${tab}`);
    if (activeBtn) activeBtn.classList.add('active');

    document.querySelectorAll('.alloc-panel').forEach(p => p.classList.remove('active'));
    const activePanel = document.getElementById(`alloc-${tab}`);
    if (activePanel) activePanel.classList.add('active');

    renderCalculator();
}

function toggleQuantDrawer(key) {
    const body = document.getElementById(`quant-drawer-body-${key}`);
    const head = body ? body.previousElementSibling : null;
    const toggleText = document.getElementById(`quant-drawer-toggle-${key}`);
    if (body) {
        const isOpen = body.classList.toggle('open');
        if (head) head.classList.toggle('open', isOpen);
        if (toggleText) {
            toggleText.textContent = isOpen ? '▲ COLLAPSE' : '▼ EXPAND QUANT TELEMETRY';
        }
    }
}

// ─── CALCULATOR RENDERING ENGINE (IN-PLACE DOM PATCHING) ───
const mountedTabs = new Set();

function renderCalculator(keys = [currentTab]) {
    const input = document.getElementById('invest-amount');
    const valid = validCapital();
    const coverage = marketModel ? (cachedMarket || marketModel.stale_fallback ? 'Cached model' : 'Model') + ' through ' + marketModel.meta.end : 'Reference estimates only';
    document.getElementById('calc-coverage').textContent = coverage;
    document.getElementById('amount-error').textContent = valid ? '' : 'Enter whole rupees from ₹5,000 to ₹10,00,000.';
    document.getElementById('saved-targets').hidden = !savedTargets;
    document.getElementById('save-portfolio-btn').disabled = !valid;
    document.getElementById('report-selection').textContent = valid
        ? (savedTargets ? 'Saved targets · ' : '') + PORTFOLIOS[currentTab].title + ' · ' + fmtCurrencyExact(Number(input.value))
        : 'Check the amount in the calculator.';
    document.querySelectorAll('.alloc-panel').forEach(el => el.style.display = valid ? '' : 'none');
    if (!valid) return;
    const amount = Number(input.value);
    if (!keys.includes(currentTab)) keys = [...keys, currentTab];
    currentAmount = amount;

    const wordsEl = document.getElementById('amount-in-words');
    if (wordsEl) wordsEl.textContent = formatIndianWords(amount);

    keys.forEach(key => {
        if (!mountedTabs.has(key)) {
            renderKpiCards(key);
            renderStackBar(key);
            mountExecutionSchedule(key);
            mountBars(key);
            mountProjections(key);
            mountedTabs.add(key);
        }
        const execSummary = patchExecutionSchedule(key, amount);
        patchBars(key, amount, execSummary);
        patchProjections(key, amount, execSummary);
    });
}

function renderKpiCards(key) {
    const p = calculatorModel(key);
    const container = document.getElementById(`kpi-container-${key}`);
    if (!container) return;
    if (p === savedTargets) {
        container.textContent = 'Saved allocation. Current model risk metrics may differ.';
        return;
    }

    container.innerHTML = `
        <div class="kpi-grid">
            <div class="kpi-card">
                <div class="kpi-label">Expected Return</div>
                <div class="kpi-val text-green">${(p.returnRate * 100).toFixed(2)}%</div>
                <div class="kpi-sub">Annual estimate · 65% long-term, 35% recent-weighted</div>
            </div>
            <div class="kpi-card">
                <div class="kpi-label">Annual Volatility</div>
                <div class="kpi-val">${(p.vol * 100).toFixed(2)}%</div>
                <div class="kpi-sub">Standard Deviation (Risk)</div>
            </div>
            <div class="kpi-card">
                <div class="kpi-label">Sharpe Ratio</div>
                <div class="kpi-val text-gold">${p.sharpe.toFixed(4)}</div>
                <div class="kpi-sub">Rf: ${liveRfPct.toFixed(2)}% (RBI 91D T-Bill)</div>
            </div>
            <div class="kpi-card">
                <div class="kpi-label">Max Drawdown</div>
                <div class="kpi-val text-red">${(p.drawdown * 100).toFixed(2)}%</div>
                <div class="kpi-sub">Historical Peak-to-Trough</div>
            </div>
        </div>
    `;
}

function renderStackBar(key) {
    const p = calculatorModel(key);
    const container = document.getElementById(`stack-bar-${key}`);
    if (!container) return;

    const nonZero = p.allocations.filter(a => a.pct > 0);
    const segs = nonZero.map(a => `
        <div class="ft-stack-seg" style="width: ${(a.pct * 100).toFixed(1)}%; background: ${a.color};" title="${a.name}: ${(a.pct * 100).toFixed(1)}%"></div>
    `).join('');

    const legend = nonZero.map(a => `
        <span class="asset-pill" style="font-size: 11.5px; margin-right: 12px;">
            <span class="asset-color-dot" style="background: ${a.color}"></span>
            ${a.name} <strong>${(a.pct * 100).toFixed(1)}%</strong>
        </span>
    `).join('');

    container.innerHTML = `
        <div class="ft-stack-bar-wrap">
            <div class="ft-stack-bar is-entering">${segs}</div>
            <div style="display: flex; flex-wrap: wrap; gap: 8px; margin-top: 8px;">${legend}</div>
        </div>
    `;
    requestAnimationFrame(() => {
        const bar = container.querySelector('.ft-stack-bar');
        if (bar) {
            requestAnimationFrame(() => bar.classList.remove('is-entering'));
        }
    });
}

function mountExecutionSchedule(key) {
    const p = calculatorModel(key);
    const container = document.getElementById(`execution-schedule-${key}`);
    if (!container) return;

    const nonZero = p.allocations.filter(a => a.pct > 0);

    const tableRows = nonZero.map((asset, idx) => {
        const cleanTicker = (asset.ticker || '').toUpperCase().replace('.NS', '');
        return `
            <tr data-exec-row="${key}-${idx}">
                <td>
                    <span class="asset-pill">
                        <span class="asset-color-dot" style="background: ${asset.color}"></span>
                        <strong>${asset.name}</strong>
                        <span class="exec-card-ticker">NSE: ${cleanTicker}</span>
                    </span>
                </td>
                <td class="num" data-slot="ltp"></td>
                <td class="num">${(asset.pct * 100).toFixed(1)}%</td>
                <td class="num"><strong data-slot="units"></strong></td>
                <td class="num"><strong data-slot="actual"></strong></td>
                <td class="num" data-slot="diff"></td>
            </tr>
        `;
    }).join('');

    const cardRows = nonZero.map((asset, idx) => {
        const cleanTicker = (asset.ticker || '').toUpperCase().replace('.NS', '');
        return `
            <div class="exec-card" data-exec-card="${key}-${idx}">
                <div class="exec-card-head">
                    <div class="exec-card-asset">
                        <span class="asset-color-dot" style="background: ${asset.color}"></span>
                        <span class="exec-card-name">${asset.name}</span>
                        <span class="exec-card-ticker">NSE: ${cleanTicker}</span>
                    </div>
                    <div class="exec-card-ltp" data-slot="ltp"></div>
                </div>
                
                <div class="exec-card-bar-wrap">
                    <div class="exec-card-bar" style="transform: scaleX(${asset.pct.toFixed(3)}); background: ${asset.color};"></div>
                </div>

                <div class="exec-card-body">
                    <div class="exec-card-stat">
                        <span class="stat-meta">Units to Buy</span>
                        <span class="stat-number"><strong data-slot="units"></strong> Shares</span>
                    </div>
                    <div class="exec-card-stat" style="text-align: right;">
                        <span class="stat-meta">Allocated Value</span>
                        <span class="stat-number"><strong data-slot="actual"></strong></span>
                    </div>
                </div>
                
                <div class="exec-card-foot">
                    <span>Target Weight: <strong>${(asset.pct * 100).toFixed(1)}%</strong></span>
                    <span data-slot="diff"></span>
                </div>
            </div>
        `;
    }).join('');

    container.innerHTML = `
        <div class="execution-container">
            <div class="exec-header">
                <div style="display: flex; justify-content: space-between; align-items: baseline; flex-wrap: wrap; gap: 6px;">
                    <h4>Demat Order Execution Ledger</h4>
                    <span class="zero-drift-badge">Demat Whole-Share Allocation</span>
                </div>
                <p>Integer share allocation calculated via live NSE prices. Zero fractional shares with explicit rupee cash remainder.</p>
            </div>

            <!-- Mobile-first Order Cards (< 768px) -->
            <div class="exec-mobile-cards">
                ${cardRows}
            </div>

            <!-- Desktop Institutional Ledger (>= 768px) -->
            <div class="exec-desktop-table ft-table-wrap">
                <table class="ft-table">
                    <thead>
                        <tr>
                            <th>Asset / NSE Ticker</th>
                            <th class="num">Live LTP</th>
                            <th class="num">Target Wt</th>
                            <th class="num">Units to Buy</th>
                            <th class="num">Actual Capital</th>
                            <th class="num">Variance</th>
                        </tr>
                    </thead>
                    <tbody>
                        ${tableRows}
                    </tbody>
                    <tfoot>
                        <tr>
                            <td><strong>Portfolio Execution Total</strong></td>
                            <td class="num">—</td>
                            <td class="num">100.0%</td>
                            <td class="num">—</td>
                            <td class="num text-navy"><strong data-summary="${key}-invested"></strong></td>
                            <td class="num text-muted" data-summary="${key}-drift"></td>
                        </tr>
                    </tfoot>
                </table>
            </div>

            <!-- Capital Execution Summary & Broker Basket Action -->
            <div class="exec-summary-card">
                <div class="exec-summary-grid">
                    <div class="summary-item">
                        <div class="summary-label">Total Capital</div>
                        <div class="summary-val" data-summary="${key}-capital"></div>
                    </div>
                    <div class="summary-item">
                        <div class="summary-label">Capital Invested</div>
                        <div class="summary-val text-navy" data-summary="${key}-card-invested"></div>
                    </div>
                    <div class="summary-item">
                        <div class="summary-label">Cash Remainder</div>
                        <div class="summary-val text-green" data-summary="${key}-cash"></div>
                    </div>
                    <div class="summary-item">
                        <div class="summary-label">Floor Efficiency</div>
                        <div class="summary-val" data-summary="${key}-eff"></div>
                    </div>
                </div>
                <div class="exec-summary-action">
                    <button class="btn-copy-basket" onclick="copyOrderBasket('${key}')">
                        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><rect x="9" y="9" width="13" height="13" rx="2" ry="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>
                        Copy Demat Order Basket
                    </button>
                    <span id="copy-toast-${key}" class="copy-toast" role="status" aria-live="polite">✓ Basket copied! Ready to paste into Zerodha Kite / Groww</span>
                </div>
                <div class="exec-notice" data-exec-notice="${key}" style="display:none;"></div>
            </div>

            <!-- Collapsible Hybrid Quant Solver Telemetry Drawer -->
            <div class="quant-drawer" ${p === savedTargets ? "hidden" : ""}>
                <div class="quant-drawer-head" onclick="toggleQuantDrawer('${key}')">
                    <span>Quantitative Solver Telemetry &amp; Tail Risk (Hybrid)</span>
                    <span id="quant-drawer-toggle-${key}" style="color: var(--ft-navy); font-family: 'JetBrains Mono', monospace;">▼ EXPAND QUANT TELEMETRY</span>
                </div>
                <div class="quant-drawer-body" id="quant-drawer-body-${key}">
                    <div class="quant-drawer-inner">
                        <div class="quant-telemetry-grid">
                            <div class="quant-tele-box">
                                <div class="quant-tele-label">Optimizer Engine</div>
                                <div class="quant-tele-val">${p.solver}</div>
                            </div>
                            <div class="quant-tele-box">
                                <div class="quant-tele-label">Model inputs</div>
                                <div class="quant-tele-val text-green">${p.iterations}</div>
                            </div>
                            <div class="quant-tele-box">
                                <div class="quant-tele-label">Covariance Regularization</div>
                                <div class="quant-tele-val">${p.shrinkage}</div>
                            </div>
                            <div class="quant-tele-box">
                                <div class="quant-tele-label">Conditional VaR (95% Daily)</div>
                                <div class="quant-tele-val text-red">${(p.cvar95 * 100).toFixed(2)}% (Expected Shortfall)</div>
                            </div>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    `;
}

function patchExecutionSchedule(key, capital) {
    const p = calculatorModel(key);
    const container = document.getElementById(`execution-schedule-${key}`);
    const basket = execute(capital, p.allocations, ETF_PRICES, annualReturnsByAsset, p.returnRate);
    const {totalInvested, cashRemainder} = basket;
    const executedByShort = {};
    let minSingleCost = Infinity;
    let minSingleName = '';
    let minBasketCost = 0;
    const unexecutedNames = [];

    const nonZero = p.allocations.filter(a => a.pct > 0);

    nonZero.forEach((asset, idx) => {
        const targetRupees = capital * asset.pct;
        const {price: ltp, units, value: actualValue} = basket.rows[idx];
        const diff = actualValue - targetRupees;
        executedByShort[asset.name] = actualValue;

        const requiredForOne = ltp / asset.pct;
        if (requiredForOne < minSingleCost) {
            minSingleCost = requiredForOne;
            minSingleName = `${asset.name} (₹${ltp.toFixed(2)} @ ${(asset.pct * 100).toFixed(1)}%)`;
        }
        if (requiredForOne > minBasketCost) {
            minBasketCost = requiredForOne;
        }
        if (units === 0) unexecutedNames.push(asset.name);

        if (!container) return;

        const diffCls = diff >= 0 ? 'text-green' : 'text-muted';
        const diffSign = diff >= 0 ? '+' : '';
        const ltpStr = fmtCurrencyExact(ltp);
        const unitsStr = units.toLocaleString('en-IN');
        const actualStr = fmtCurrencyExact(actualValue);
        const diffStr = `${diffSign}${fmtCurrencyExact(diff)}`;

        const row = container.querySelector(`[data-exec-row="${key}-${idx}"]`);
        if (row) {
            row.querySelector('[data-slot="ltp"]').textContent = ltpStr;
            row.querySelector('[data-slot="units"]').textContent = unitsStr;
            row.querySelector('[data-slot="actual"]').textContent = actualStr;
            const diffEl = row.querySelector('[data-slot="diff"]');
            diffEl.className = `num ${diffCls}`;
            diffEl.textContent = diffStr;
        }

        const card = container.querySelector(`[data-exec-card="${key}-${idx}"]`);
        if (card) {
            card.querySelector('[data-slot="ltp"]').textContent = ltpStr;
            card.querySelector('[data-slot="units"]').textContent = unitsStr;
            card.querySelector('[data-slot="actual"]').textContent = actualStr;
            const cardDiffEl = card.querySelector('[data-slot="diff"]');
            cardDiffEl.className = diffCls;
            cardDiffEl.textContent = `Variance: ${diffStr}`;
        }
    });


    const trackingDrift = capital > 0 ? Math.abs((totalInvested - capital) / capital * 100).toFixed(2) : '0.00';
    const efficiency = capital > 0 ? ((totalInvested / capital) * 100).toFixed(2) : '0.00';

    if (container) {
        const setSummary = (slot, txt) => {
            const el = container.querySelector(`[data-summary="${key}-${slot}"]`);
            if (el) el.textContent = txt;
        };
        setSummary('invested', fmtCurrencyExact(totalInvested));
        setSummary('drift', `Uninvested Cash: ${trackingDrift}%`);
        setSummary('capital', fmtCurrencyExact(capital));
        setSummary('card-invested', fmtCurrencyExact(totalInvested));
        setSummary('cash', fmtCurrencyExact(cashRemainder));
        setSummary('eff', `${efficiency}%`);

        const notice = container.querySelector(`[data-exec-notice="${key}"]`);
        if (notice) {
            const min1 = Math.ceil(minSingleCost);
            const minAll = Math.ceil(minBasketCost);
            if (totalInvested === 0) {
                notice.style.display = 'block';
                notice.className = 'exec-notice';
                notice.innerHTML = `<strong>Zero Whole-Share Execution:</strong> At ${fmtCurrencyExact(capital)}, every weighted allocation is below 1 ETF share price, so <strong>100% stays in Cash Remainder</strong> and projections reflect 0% equity return. Minimum <strong>₹${min1.toLocaleString('en-IN')}</strong> executes 1 share of ${minSingleName}, or <strong>~₹${minAll.toLocaleString('en-IN')}</strong> for the full ${nonZero.length}-ETF basket.`;
            } else if (unexecutedNames.length > 0) {
                notice.style.display = 'block';
                notice.className = 'exec-notice is-partial';
                notice.innerHTML = `<strong>Partial Whole-Share Execution:</strong> ${unexecutedNames.join(', ')} rounded to 0 shares at ${fmtCurrencyExact(capital)}. Invest at least <strong>~₹${minAll.toLocaleString('en-IN')}</strong> to activate all ${nonZero.length} ETFs.`;
            } else {
                notice.style.display = 'none';
            }
        }
    }

    return { ...basket, executedByShort, minSingleCost, minBasketCost };
}

function mountBars(key) {
    const p = calculatorModel(key);
    const container = document.getElementById(`bars-${key}`);
    if (!container) return;

    container.innerHTML = '';
    p.allocations.forEach((asset, idx) => {
        const isZero = asset.pct === 0;
        const row = document.createElement('div');
        row.className = 'alloc-bar-row' + (isZero ? ' alloc-zero' : '');
        row.innerHTML = `
            <span class="alloc-bar-label">${asset.name}</span>
            <div class="alloc-bar-track">
                <div class="alloc-bar-fill"
                     style="width:${isZero ? '0' : (asset.pct * 100).toFixed(1)}%;
                            background:${asset.color};">
                    ${isZero ? '' : `${(asset.pct * 100).toFixed(1)}%`}
                </div>
            </div>
            <span class="alloc-bar-pct">${isZero ? '0%' : (asset.pct * 100).toFixed(1) + '%'}</span>
            <span class="alloc-bar-amount" data-bar-amount="${key}-${idx}"></span>
        `;
        container.appendChild(row);
    });
}

function patchBars(key, amount, execSummary) {
    const p = calculatorModel(key);
    const container = document.getElementById(`bars-${key}`);
    if (!container) return;

    p.allocations.forEach((asset, idx) => {
        const el = container.querySelector(`[data-bar-amount="${key}-${idx}"]`);
        if (!el) return;
        if (asset.pct === 0) {
            el.className = 'alloc-bar-amount';
            el.textContent = '—';
            return;
        }
        const execVal = execSummary?.executedByShort?.[asset.name] ?? 0;
        const targetVal = amount * asset.pct;
        if (execVal > 0) {
            el.className = 'alloc-bar-amount';
            el.textContent = fmtINR(execVal);
        } else {
            el.className = 'alloc-bar-amount is-unexecuted';
            el.textContent = `₹0 (Tgt ${fmtINR(targetVal)})`;
        }
    });
}

function mountProjections(key) {
    const container = document.getElementById(`proj-${key}`);
    if (!container) return;

    container.innerHTML = '';
    const years = [1, 3, 5, 10, 15];
    years.forEach(yr => {
        const card = document.createElement('div');
        card.className = 'proj-card';
        card.innerHTML = `
            <div class="proj-year">${yr} Year${yr > 1 ? 's' : ''}</div>
            <div class="proj-value" data-proj-val="${key}-${yr}"></div>
            <div class="proj-gain" data-proj-gain="${key}-${yr}"></div>
        `;
        container.appendChild(card);
    });
}

function patchProjections(key, amount, execSummary) {
    const container = document.getElementById(`proj-${key}`);
    if (!container) return;

    const totalInvested = execSummary ? execSummary.totalInvested : amount;
    const cashRemainder = execSummary ? execSummary.cashRemainder : 0;

    const {annualRate, hasHoldingRates} = execSummary;
    const noteEl = document.getElementById(`proj-note-${key}`);
    if (noteEl) {
        if (totalInvested === 0) {
            noteEl.textContent = `₹0.00 executed in ETFs + ${fmtCurrencyExact(cashRemainder)} uninvested cash earns 0% return.`;
        } else {
            noteEl.textContent = `Scenario assumes a constant ${(annualRate * 100).toFixed(2)}% annual ${hasHoldingRates ? 'executed-basket' : 'model'} return on ${fmtCurrencyExact(totalInvested)} invested, with ${fmtCurrencyExact(cashRemainder)} held as cash.`;
        }
    }

    [1, 3, 5, 10, 15].forEach(yr => {
        const projected = compoundGrow(totalInvested, annualRate, yr) + cashRemainder;
        const gain = projected - amount;
        const gainPct = amount > 0 ? ((projected / amount - 1) * 100).toFixed(0) : '0';
        const valEl = container.querySelector(`[data-proj-val="${key}-${yr}"]`);
        const gainEl = container.querySelector(`[data-proj-gain="${key}-${yr}"]`);
        if (valEl) valEl.textContent = fmtINR(projected);
        if (gainEl) {
            gainEl.textContent = Math.abs(gain) > 0.5 ? `${gain > 0 ? '+' : '−'}${fmtINR(Math.abs(gain))} (${gain > 0 ? '+' : ''}${gainPct}%)` : '₹0 (0%)';
        }
    });
}

// ─── LIVE PRICES & LOCAL CACHE HYDRATION ─────────────────
function readCache(key, ttlMs) {
    try {
        const raw = localStorage.getItem(key);
        if (!raw) return null;
        const parsed = JSON.parse(raw);
        if (Date.now() - parsed.ts > ttlMs) return null;
        return parsed.data;
    } catch (_) { return null; }
}
function writeCache(key, data) {
    try {
        localStorage.setItem(key, JSON.stringify({ ts: Date.now(), data }));
    } catch (_) {}
}

function applyPriceCards(prices, grid) {
    if (!Array.isArray(prices) || prices.length === 0 || !grid) return;
    grid.innerHTML = '';

    const TICKER_TO_KEY = {
        'GOLDBEES': 'GoldBees', 'MON100': 'Nasdaq100', 'NIFTYBEES': 'NiftyBees',
        'JUNIORBEES': 'JuniorBees', 'BANKBEES': 'BankBees', 'MID150BEES': 'Mid150Bees',
        'SILVERBEES': 'SilverBees', 'SETF10GILT': 'GSec10Yr', 'GSEC10IETF': 'GSec10Yr',
        'LIQUIDBEES': 'LiquidBees', 'ITBEES': 'ITBees', 'PHARMABEES': 'PharmaBees'
    };

    prices.forEach((item, idx) => {
        if (item.price && !marketModel && !item.fallback) {
            const num = Number(item.price);
            const cleanTicker = (item.ticker || '').toUpperCase().replace('.NS', '');
            const mappedKey = TICKER_TO_KEY[cleanTicker];
            if (mappedKey) ETF_PRICES[mappedKey] = num;
            if (item.ticker) ETF_PRICES[item.ticker] = num;
            if (item.name) ETF_PRICES[item.name] = num;
            ETF_PRICES[`${cleanTicker}.NS`] = num;
        }
        const isUp   = item.pct_change > 0;
        const isDown = item.pct_change < 0;
        const cls    = isUp ? 'price-up' : (isDown ? 'price-down' : 'price-neutral');
        const sign   = isUp ? '+' : '';
        const icon   = isUp ? '▲' : (isDown ? '▼' : '—');

        const card = document.createElement('div');
        card.className = 'price-card';
        card.style.setProperty('--enter-delay', `${Math.min(idx, 6) * 35}ms`);
        card.innerHTML = `
            <h3>${item.name}</h3>
            <span class="ticker">${item.ticker}${item.fallback ? ' · Reference' : ''}</span>
            <div class="price-value">₹${Number(item.price).toFixed(2)}</div>
            <div class="price-change ${cls}">
                ${icon} ${sign}${Number(item.change).toFixed(2)} (${sign}${Number(item.pct_change).toFixed(2)}%)
            </div>
        `;
        grid.appendChild(card);
    });
    renderCalculator(mountedTabs.size ? Array.from(mountedTabs) : [currentTab]);
}

async function loadLivePrices() {
    const grid = document.getElementById('price-grid');
    if (!grid) return;

    const cached = readCache('etf_optima_prices_v2', 5 * 60 * 1000);
    if (cached) applyPriceCards(cached, grid);

    try {
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), 15000);

        const response = await fetch('/api/prices', { signal: controller.signal });
        clearTimeout(timeoutId);

        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        const prices = await response.json();

        if (!Array.isArray(prices) || prices.length === 0) throw new Error('Empty data');
        writeCache('etf_optima_prices_v2', prices);
        applyPriceCards(prices, grid);

    } catch (err) {
        if (cached) return;
        let msg = 'Could not load live prices.';
        if (err.name === 'AbortError') msg = 'Request timed out. NSE trading hours: Mon–Fri, 9:15 AM – 3:30 PM IST.';
        else if (err.message && err.message.includes('HTTP')) msg = `Server error (${err.message}).`;

        grid.innerHTML = `
            <div style="grid-column:1/-1; text-align:center; padding:1.5rem; color:var(--ft-claret); background:var(--ft-paper-card); border:1px solid var(--ft-border); border-radius:4px;">
                <p style="font-weight:700; margin-bottom: 4px;">${msg}</p>
                <p style="font-size:0.8rem; color:var(--ft-text-muted);">Displaying historical reference close prices for calculation.</p>
                <button onclick="loadLivePrices()" class="btn btn-secondary" style="margin-top:0.75rem; padding: 0.4rem 1rem;">Retry Live Feed</button>
            </div>
        `;
    }
}

// ─── GENERATE REPORT BUTTON ──────────────────────────────
async function downloadReport(event, format) {
    event.preventDefault();
    const msg = document.getElementById('generating-msg');
    msg.style.display = 'block';
    const status = msg.querySelector('span');
    if (!validCapital()) { status.textContent = 'Check the calculator amount before downloading.'; return; }
    if (!marketModel) { status.textContent = 'Market estimates are unavailable. Wait for the model to load or refresh.'; return; }
    const button = event.currentTarget;
    if (button.dataset.busy) return;
    button.dataset.busy = '1';
    status.textContent = 'Preparing your ' + format.toUpperCase() + '…';
    try {
        const d = reportData(marketModel, currentTab, currentAmount, savedTargets?.allocations, ETF_PRICES, cachedMarket);
        const pdf = format === 'pdf';
        const bytes = pdf ? await (await import('./src/report.js')).portfolioPDF(d)
            : await (await import('./src/workbook.js')).workbook(d);
        const type = pdf ? 'application/pdf' : 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
        const link = document.createElement('a');
        link.href = URL.createObjectURL(new Blob([bytes], {type}));
        link.download = 'ETF-Optima-' + d.strategy + '-' + d.amount + '-' + d.model.meta.end + '.' + format;
        document.body.appendChild(link);
        link.click();
        link.remove();
        setTimeout(() => URL.revokeObjectURL(link.href), 60000);
        status.textContent = 'Prepared ' + link.download;
    } catch (error) {
        console.error('Export failed',error);
        status.textContent = 'Could not generate this report. Refresh the market data and try again.';
    } finally {
        delete button.dataset.busy;
    }
}
window.showGenerating = event => downloadReport(event, 'pdf');
window.downloadExcel = event => downloadReport(event, 'xlsx');

// ─── ORDER BASKET CLIPBOARD COPY ──────────────────────────
function copyOrderBasket(key) {
    const p = calculatorModel(key);
    if (!validCapital()) return;
    const {rows, totalInvested, cashRemainder} = execute(currentAmount, p.allocations, ETF_PRICES, annualReturnsByAsset, p.returnRate);

    const lines = [
        `ETF OPTIMA DEMAT ORDER BASKET · ${p.title.toUpperCase()}`,
        `Total Capital: ₹${currentAmount.toLocaleString('en-IN')}`,
        `Execution Date: ${new Date().toLocaleDateString('en-IN', {day:'numeric',month:'short',year:'numeric'})}`,
        `────────────────────────────────────────`
    ];

    rows.filter(a => a.units > 0).forEach((asset, idx) => {
        const {price: ltp, units, value: actualValue} = asset;
        const cleanTicker = asset.ticker.replace('.NS','');
        lines.push(`${idx + 1}. BUY ${cleanTicker} (${asset.name}): ${units.toLocaleString('en-IN')} shares @ ₹${ltp.toFixed(2)} = ₹${actualValue.toLocaleString('en-IN')}`);
    });


    lines.push(`────────────────────────────────────────`);
    lines.push(`Capital Invested: ₹${totalInvested.toLocaleString('en-IN')} (${((totalInvested / currentAmount) * 100).toFixed(2)}%)`);
    lines.push(`Uninvested Cash Left: ₹${cashRemainder.toFixed(2)}`);
    lines.push(`Ready for execution in Zerodha Kite / Groww / Upstox.`);

    navigator.clipboard.writeText(lines.join('\n')).then(() => {
        const toast = document.getElementById(`copy-toast-${key}`);
        if (toast) {
            clearTimeout(toast._hideTimer);
            toast.classList.add('is-visible');
            toast._hideTimer = setTimeout(() => {
                toast.classList.remove('is-visible');
            }, 3200);
        }
    }).catch(err => {
        console.error('Clipboard copy failed:', err);
        alert(lines.join('\n'));
    });
}

// ─── HYBRID ENGINE LIVE SYNC ────────────────────────────
function syncSiteMetrics(data, fromCache = false) {
    const sh = PORTFOLIOS.maxsharpe;
    const mv = PORTFOLIOS.minvol;
    const eq = PORTFOLIOS.equal;

    const setHtml = (id, html) => {
        const el = document.getElementById(id);
        if (el) el.innerHTML = html;
    };
    const excess = ((sh.returnRate * 100) - liveRfPct).toFixed(2);
    const { end, rf, rf_source } = data?.meta || {};
    const hasLiveRate = !fromCache && !data?.stale_fallback && Number.isFinite(rf)
        && /^RBI (?:RSS )?Live\b/i.test(rf_source || '');
    const dateField = document.getElementById('market-data-through');
    const rateField = document.getElementById('market-risk-free-rate');
    if (dateField) dateField.textContent = end || '—';
    if (rateField) rateField.textContent = hasLiveRate ? `${rf.toFixed(2)}% per year` : '—';
    setHtml('sharpe-rf-note', `${liveRfPct.toFixed(2)}% p.a. RBI 91D T-Bill`);
    setHtml('hero-ret-val', `${(sh.returnRate * 100).toFixed(2)}% <span style="font-size:10px;color:var(--ft-green);">${excess}% excess</span>`);
    setHtml('hero-vol-val', `${(sh.vol * 100).toFixed(2)}% <span style="font-size:10px;color:var(--ft-navy-soft);">σ</span>`);
    setHtml('hero-sharpe-val', `${sh.sharpe.toFixed(4)} <span style="font-size:10px;color:var(--ft-gold);">★ Opt</span>`);
    setHtml('hero-cvar-val', `${(sh.cvar95 * 100).toFixed(2)}% <span style="font-size:10px;color:var(--ft-claret);">Tail Risk</span>`);

    const maxSr = Math.max(1.2, sh.sharpe, mv.sharpe, eq.sharpe);
    const setBar = (id, sr) => {
        const el = document.getElementById(id);
        if (!el) return;
        const pct = Math.max(8, Math.min(100, (Math.max(0, sr) / maxSr) * 100));
        el.style.width = `${pct.toFixed(1)}%`;
        el.textContent = sr.toFixed(4);
    };
    setBar('sharpe-eq-fill', eq.sharpe);
    setBar('sharpe-mv-fill', mv.sharpe);
    setBar('sharpe-sh-fill', sh.sharpe);

    const cardsWrap = document.getElementById('results-cards');
    if (cardsWrap) {
        const renderCard = (p, badgeText, badgeCls, featured) => {
            const topRows = p.allocations.filter(a => a.pct > 0);
            const weightRows = p === eq
                ? `<div class="alloc-row"><div class="alloc-info"><span class="dot dot-blue"></span>${topRows.length} NSE ETFs</div><div class="alloc-right"><span style="font-family:'JetBrains Mono';font-weight:700;">${(100/topRows.length).toFixed(2)}% Each</span></div></div>`
                : topRows.map(a => `
                    <div class="alloc-row">
                        <div class="alloc-info"><span class="dot" style="background:${a.color}"></span>${a.name}</div>
                        <div class="alloc-right"><span style="font-family:'JetBrains Mono';font-weight:700;">${(a.pct * 100).toFixed(1)}%</span></div>
                    </div>`).join('');
            return `
                <div class="glass-card ${featured ? 'premium-card' : ''}">
                    <div class="card-header">
                        <div>
                            <h3 style="font-family:'Newsreader',serif;font-size:1.25rem;font-weight:700;">${p.title}</h3>
                            <span class="card-badge ${badgeCls}">${badgeText}</span>
                        </div>
                    </div>
                    <div class="metrics">
                        <div class="metric">
                            <span class="label">Expected Return</span>
                            <span class="value text-green">${(p.returnRate * 100).toFixed(2)}%</span>
                        </div>
                        <div class="metric">
                            <span class="label">Volatility (Risk)</span>
                            <span class="value ${p === mv ? 'text-blue' : ''}">${(p.vol * 100).toFixed(2)}%</span>
                        </div>
                        <div class="metric">
                            <span class="label">Sharpe Ratio</span>
                            <span class="value ${featured ? 'text-gold' : ''}">${p.sharpe.toFixed(4)}</span>
                        </div>
                    </div>
                    <div class="allocation">
                        <h4 style="font-size:11px;font-weight:700;text-transform:uppercase;color:var(--ft-text-muted);margin-bottom:6px;">Hybrid Target Weights</h4>
                        ${weightRows}
                    </div>
                </div>`;
        };
        cardsWrap.innerHTML =
            renderCard(sh, 'Highest modeled Sharpe', 'badge-gold', true) +
            renderCard(mv, 'Capital Defense', 'badge-blue', false) +
            renderCard(eq, 'Naive 1/N Benchmark', 'badge-grey', false);
    }
}

let liveRfPct = 6.11;
let annualReturnsByAsset = {};

function applyHybridModelPayload(data, fromCache = false) {
    if (!data?.portfolios) return;
    if (savedTargets?.allocations.some(a=>a.pct>0 && !(data.livePrices?.[a.name]>0))) {
        document.getElementById('save-portfolio-status').textContent = 'Some saved ETFs have no updated quote. Keeping the previous snapshot.';
        cachedMarket = true;
        renderCalculator();
        return;
    }
    marketModel = data;
    cachedMarket = fromCache;
    if (data.meta && typeof data.meta.rf === 'number') {
        liveRfPct = data.meta.rf;
    }
    annualReturnsByAsset = Object.fromEntries((data.asset_stats || [])
        .filter(asset => Number.isFinite(asset.ann_return))
        .map(asset => [asset.short, asset.ann_return / 100]));
    if (data.livePrices) {
        Object.entries(data.livePrices).forEach(([k, v]) => {
            if (v > 0) ETF_PRICES[k] = Number(v);
        });
    }

    ['maxsharpe', 'minvol', 'equal'].forEach((key) => {
        const src = data.portfolios[key];
        if (!src) return;
        const m = src.metrics || {};
        PORTFOLIOS[key].returnRate = (m.return ?? PORTFOLIOS[key].returnRate * 100) / 100;
        PORTFOLIOS[key].vol = (m.vol ?? PORTFOLIOS[key].vol * 100) / 100;
        PORTFOLIOS[key].sharpe = m.sharpe ?? PORTFOLIOS[key].sharpe;
        PORTFOLIOS[key].sortino = m.sortino ?? PORTFOLIOS[key].sortino;
        PORTFOLIOS[key].drawdown = (m.max_dd ?? PORTFOLIOS[key].drawdown * 100) / 100;
        PORTFOLIOS[key].cvar95 = (m.cvar_95 ?? PORTFOLIOS[key].cvar95 * 100) / 100;

        if (src.weights) {
            const rebuilt = Object.entries(ASSET_META).map(([short, meta]) => ({
                name: short,
                pct: (src.weights[short] || 0) / 100,
                color: meta.color,
                ticker: meta.ticker,
            })).sort((a, b) => b.pct - a.pct);
            PORTFOLIOS[key].allocations = rebuilt;
        }
    });

    mountedTabs.clear();
    syncSiteMetrics(data, fromCache);
    renderCalculator(mountedTabs.size ? Array.from(mountedTabs) : [currentTab]);
}

async function loadHybridModel() {
    const cached = readCache('etf_optima_hybrid_v7', 30 * 60 * 1000);
    if (cached) applyHybridModelPayload(cached, true);

    try {
        const resp = await fetch('/api/compare?model=7');
        if (!resp.ok) return;
        const data = await resp.json();
        if (!data?.portfolios) return;
        writeCache('etf_optima_hybrid_v7', data);
        applyHybridModelPayload(data);
    } catch (_) {}
}

// ─── INITIALIZATION ──────────────────────────────────────
document.addEventListener('DOMContentLoaded', () => {
    const menu = document.querySelector('.mobile-menu-toggle');
    const navigation = document.getElementById('main-navigation');
    const closeMenu = () => menu.setAttribute('aria-expanded', 'false');
    menu.addEventListener('click', () => {
        menu.setAttribute('aria-expanded', String(menu.getAttribute('aria-expanded') !== 'true'));
    });
    navigation.addEventListener('click', event => {
        if (event.target.closest('a, button')) closeMenu();
    });
    document.addEventListener('keydown', event => {
        if (event.key === 'Escape' && menu.getAttribute('aria-expanded') === 'true') {
            closeMenu();
            menu.focus();
        }
    });

    updateSliderFill(currentAmount);
    syncQuickButtons(currentAmount);
    syncSiteMetrics();
    renderCalculator();

    const input = document.getElementById('invest-amount');
    const slider = document.getElementById('invest-slider');

    document.getElementById('reset-targets').onclick = resetTargets;
    if (input) {
        input.addEventListener('input', () => {
            const val = parseFloat(input.value);
            if (validCapital()) {
                currentAmount = val;
                if (slider) slider.value = Math.min(Math.max(val, 5000), 1000000);
                updateSliderFill(val);
                syncQuickButtons(val);
            }
            renderCalculator();
        });
    }

    if (slider) {
        slider.addEventListener('input', () => {
            const val = parseFloat(slider.value);
            if (input) input.value = val;
            currentAmount = val;
            updateSliderFill(val);
            syncQuickButtons(val);
            renderCalculator();
        });
    }

    loadLivePrices();
    loadHybridModel();
    initAuth();
});

// Expose globals for HTML event attributes
window.setAmount         = setAmount;
window.switchTab         = switchTab;
window.toggleQuantDrawer = toggleQuantDrawer;

window.loadLivePrices    = loadLivePrices;
window.copyOrderBasket   = copyOrderBasket;

// ─── NEON AUTH & SAVED PORTFOLIOS ────────────────────────
let authMode = 'signin';
let currentUser = null;
let savedPortfolios = [];
let pendingSaveAfterAuth = false;

function getActiveStrategy() {
    if (document.getElementById('tab-minvol')?.classList.contains('active')) return 'minvol';
    if (document.getElementById('tab-equal')?.classList.contains('active')) return 'equal';
    return 'maxsharpe';
}

function showAuthToast(message, isError = false) {
    const toast = document.getElementById('auth-toast');
    if (!toast) return;
    toast.textContent = message;
    toast.classList.toggle('is-error', Boolean(isError));
    toast.style.display = message ? 'block' : 'none';
}

function openAuthModal(hintMessage = '') {
    const modal = document.getElementById('auth-modal');
    if (hintMessage) showAuthToast(hintMessage, false);
    else showAuthToast('', false);
    if (modal) modal.showModal();
}
window.openAuthModal = openAuthModal;

function toggleAuthMode() {
    authMode = authMode === 'signin' ? 'signup' : 'signin';
    const isSignup = authMode === 'signup';
    const title = document.getElementById('auth-modal-title');
    const nameField = document.getElementById('auth-name-field');
    const submitBtn = document.getElementById('auth-submit-btn');
    const prompt = document.getElementById('auth-mode-prompt');
    const toggleBtn = document.getElementById('auth-mode-toggle');

    if (title) title.textContent = isSignup ? 'Create Free Account' : 'Sign In to ETF Optima';
    if (nameField) nameField.style.display = isSignup ? 'block' : 'none';
    if (submitBtn) submitBtn.textContent = isSignup ? 'Create Account' : 'Sign In';
    if (prompt) prompt.textContent = isSignup ? 'Already have an account?' : 'New user?';
    if (toggleBtn) toggleBtn.textContent = isSignup ? 'Sign in instead' : 'Create free account';
    showAuthToast('', false);
}
window.toggleAuthMode = toggleAuthMode;

function renderAccountUI() {
    const label = document.getElementById('nav-auth-label');
    const signoutBtn = document.getElementById('nav-signout-btn');
    const saveStatus = document.getElementById('save-portfolio-status');
    const listEl = document.getElementById('saved-portfolios-list');

    if (currentUser) {
        const displayName = (currentUser.name || currentUser.email || 'Account').split(' ')[0];
        if (label) label.textContent = displayName;
        if (signoutBtn) signoutBtn.style.display = 'inline-flex';
        if (saveStatus && !saveStatus.dataset.sticky) {
            saveStatus.textContent = `Signed in as ${currentUser.email} · ${savedPortfolios.length} saved`;
        }
    } else {
        if (label) label.textContent = 'Sign In';
        if (signoutBtn) signoutBtn.style.display = 'none';
        if (saveStatus) {
            delete saveStatus.dataset.sticky;
            saveStatus.textContent = 'Sign in to save & reload portfolios in Neon Postgres.';
        }
    }

    if (!listEl) return;
    listEl.innerHTML = '';
    if (!currentUser || savedPortfolios.length === 0) {
        listEl.style.display = 'none';
        return;
    }

    listEl.style.display = 'flex';
    savedPortfolios.forEach((p) => {
        const chip = document.createElement('div');
        chip.className = 'saved-portfolio-chip';

        const meta = document.createElement('span');
        const amt = Number(p.investment_amount || 0).toLocaleString('en-IN');
        meta.textContent = `${p.name} · ₹${amt}`;

        const loadBtn = document.createElement('button');
        loadBtn.className = 'saved-load-btn';
        loadBtn.textContent = 'Load';
        loadBtn.onclick = () => loadSavedPortfolio(p);

        const delBtn = document.createElement('button');
        delBtn.className = 'saved-del-btn';
        delBtn.textContent = '×';
        delBtn.title = 'Delete saved portfolio';
        delBtn.onclick = () => deleteSavedPortfolio(p.id);

        chip.appendChild(meta);
        chip.appendChild(loadBtn);
        chip.appendChild(delBtn);
        listEl.appendChild(chip);
    });
}

let accountRequest = 0;
async function refreshAccountState() {
    const request = ++accountRequest;
    try {
        const res = await fetch('/api/portfolios', { credentials: 'include', cache: 'no-store' });
        if (!res.ok) return false;
        const data = await res.json();
        if (request !== accountRequest) return false;
        currentUser = data.authenticated ? data.user : null;
        savedPortfolios = Array.isArray(data.portfolios) ? data.portfolios : [];
        renderAccountUI();
        return Boolean(currentUser?.id);
    } catch {
        return false;
    }
}

async function initAuth() {
    const url = new URL(window.location.href);
    const verifier = url.searchParams.get('neon_auth_session_verifier');
    const returning = verifier || url.searchParams.has('auth_return');
    if (returning) {
        url.searchParams.delete('neon_auth_session_verifier');
        url.searchParams.delete('auth_return');
        window.history.replaceState({}, '', url);
    }
    if (verifier) {
        try {
            const res = await fetch('/api/auth?action=get-session&neon_auth_session_verifier=' + encodeURIComponent(verifier),
                { credentials: 'include', cache: 'no-store' });
            if (!res.ok) throw Error();
        } catch {
            openAuthModal();
            showAuthToast('Could not complete sign-in. Please try again.', true);
            return;
        }
    }
    if (!await refreshAccountState() && returning) {
        openAuthModal();
        showAuthToast('No active session was confirmed. Please try signing in again.', true);
    }
}

async function handleGoogleSignIn() {
    const btn = document.getElementById('google-signin-btn');
    if (btn) btn.disabled = true;
    showAuthToast('Connecting to Google Sign-In...');
    try {
        const res = await fetch('/api/auth?action=sign-in/social', {
            method: 'POST',
            credentials: 'include',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                provider: 'google',
                callbackURL: `${window.location.origin}/?auth_return=1`,
            }),
        });
        const data = await res.json();
        if (!res.ok || !data?.url) {
            throw new Error(data?.error || data?.message || 'Google Sign-In could not be started.');
        }
        window.location.href = data.url;
    } catch (err) {
        showAuthToast(err.message || 'Google Sign-In unavailable right now.', true);
        if (btn) btn.disabled = false;
    }
}
window.handleGoogleSignIn = handleGoogleSignIn;

async function handleEmailAuth() {
    const name = (document.getElementById('auth-name-input')?.value || '').trim();
    const email = (document.getElementById('auth-email-input')?.value || '').trim();
    const password = document.getElementById('auth-password-input')?.value || '';

    if (!email || !password) {
        showAuthToast('Please enter both email and password.', true);
        return;
    }
    if (authMode === 'signup' && password.length < 8) {
        showAuthToast('Password must be at least 8 characters.', true);
        return;
    }

    const creating = authMode === 'signup';
    const action = creating ? 'sign-up/email' : 'sign-in/email';
    const submitBtn = document.getElementById('auth-submit-btn');
    if (submitBtn?.disabled) return;
    if (submitBtn) submitBtn.disabled = true;
    document.getElementById('auth-mode-toggle').disabled = true;
    showAuthToast(authMode === 'signup' ? 'Creating your account...' : 'Signing in...');

    try {
        const body = authMode === 'signup'
            ? { name: name || email.split('@')[0], email, password }
            : { email, password };

        const res = await fetch(`/api/auth?action=${action}`, {
            method: 'POST',
            credentials: 'include',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(body),
        });
        const data = await res.json();
        if (!res.ok || data?.error || data?.code) {
            throw new Error(data?.message || data?.error || 'Authentication failed.');
        }

        if (!await refreshAccountState()) {
            if (creating && data?.user && data.token === null) {
                toggleAuthMode();
                document.getElementById('auth-password-input').value = '';
                showAuthToast('Check your email for a verification link, then sign in.');
            } else {
                showAuthToast('Could not confirm your session. Please try signing in again.', true);
            }
            return;
        }
        document.getElementById('auth-password-input').value = '';
        showAuthToast('Signed in successfully!');
        setTimeout(async () => {
            const modal = document.getElementById('auth-modal');
            if (modal && modal.open) modal.close();
            showAuthToast('', false);
            if (pendingSaveAfterAuth) {
                pendingSaveAfterAuth = false;
                await saveCurrentPortfolio();
            }
        }, 600);
    } catch (err) {
        showAuthToast(err.message || 'Could not authenticate.', true);
    } finally {
        if (submitBtn) submitBtn.disabled = false;
        document.getElementById('auth-mode-toggle').disabled = false;
    }
}
window.handleEmailAuth = handleEmailAuth;

async function handleSignOut() {
    const status = document.getElementById('save-portfolio-status');
    try {
        const response = await fetch('/api/auth?action=sign-out', {
            method: 'POST',
            credentials: 'include',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({}),
        });
        if (!response.ok) throw Error();
        const check = await fetch('/api/auth?action=get-session', {credentials:'include', cache:'no-store'});
        if (!check.ok) throw Error();
        const session = await check.json();
        if (session !== null && (session?.user !== null || session?.error)) throw Error();
    } catch {
        status.textContent = 'Sign-out could not be confirmed. Try again.';
        document.getElementById('nav-signout-btn').textContent = 'Retry sign out';
        return;
    }
    ++accountRequest;
    pendingSaveAfterAuth = false;
    resetTargets();
    document.getElementById('nav-signout-btn').textContent = 'Sign Out';
    currentUser = null;
    savedPortfolios = [];
    renderAccountUI();
}
window.handleSignOut = handleSignOut;

async function saveCurrentPortfolio() {
    if (!validCapital()) return;
    if (!marketModel) {
        document.getElementById('save-portfolio-status').textContent = 'Wait for market estimates before saving.';
        return;
    }
    if (!currentUser) {
        pendingSaveAfterAuth = true;
        openAuthModal('Sign in with Google or Email to save this portfolio.');
        return;
    }

    const strategy = getActiveStrategy();
    const model = calculatorModel(strategy);
    const nameInput = document.getElementById('save-portfolio-name');
    const saveStatus = document.getElementById('save-portfolio-status');
    const saveBtn = document.getElementById('save-portfolio-btn');
    const defaultName = `${model.title.replace(' Portfolio', '')} · ₹${currentAmount.toLocaleString('en-IN')}`;
    const name = (nameInput?.value || '').trim() || defaultName;

    if (saveBtn) saveBtn.disabled = true;
    if (saveStatus) saveStatus.textContent = 'Saving to Neon Postgres...';

    try {
        const res = await fetch('/api/portfolios', {
            method: 'POST',
            credentials: 'include',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                name,
                strategy,
                investment_amount: currentAmount,
                holdings: model.allocations.map((a) => ({ ticker: a.ticker, weight: a.pct })),
                metrics: savedTargets ? savedTargets.savedMetrics : {
                    expected_return: model.returnRate,
                    annual_volatility: model.vol,
                    sharpe_ratio: model.sharpe,
                },
            }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data?.error || 'Could not save portfolio');

        if (nameInput) nameInput.value = '';
        if (!await refreshAccountState()) throw Error('Saved, but could not reload the portfolio list. Refresh to check.');
        if (saveStatus) {
            saveStatus.dataset.sticky = '1';
            saveStatus.textContent = `Saved "${data.portfolio.name}" to your Neon account.`;
        }
    } catch (err) {
        if (saveStatus) saveStatus.textContent = err.message || 'Save failed.';
    } finally {
        if (saveBtn) saveBtn.disabled = false;
    }
}
window.saveCurrentPortfolio = saveCurrentPortfolio;

function loadSavedPortfolio(portfolio) {
    const status = document.getElementById('save-portfolio-status');
    const key = portfolio.strategy;
    const amount = Number(portfolio.investment_amount);
    const targets = new Map((portfolio.holdings || []).map(h => [h.ticker, Number(h.weight)]));
    const allocations = Object.entries(ASSET_META).map(([name, meta]) => ({
        ...meta, name, pct: targets.get(meta.ticker) ?? 0
    })).sort((a,b) => b.pct-a.pct);
    const total = allocations.reduce((sum,a)=>sum+a.pct,0);
    if (!Object.hasOwn(PORTFOLIOS,key) || !Number.isInteger(amount) || amount < 5000 || amount > 1000000 ||
        !Number.isFinite(total) || Math.abs(total-1) > 0.0006 ||
        allocations.some(a=>a.pct<0 || (a.pct>0 && !(marketModel?.livePrices?.[a.name]>0)))) {
        status.textContent = 'Cannot restore this portfolio. Check saved weights, capital and available quotes.';
        return;
    }
    // Legacy snapshots rounded each holding to four decimals. Keep capped positions fixed.
    if (Math.abs(total-1)>1e-10) {
        const adjustable = allocations.find(a=>a.pct>0 && a.pct+1-total>0 && a.pct+1-total<=0.45);
        if (!adjustable) { status.textContent = 'Saved weights cannot be reconciled.'; return; }
        adjustable.pct += 1-total;
    }
    const metrics = ['expected_return','annual_volatility','sharpe_ratio'];
    const savedMetrics = metrics.every(k=>portfolio[k]!=null && Number.isFinite(Number(portfolio[k])))
        ? Object.fromEntries(metrics.map(k=>[k,Number(portfolio[k])])) : undefined;
    savedTargets = {...PORTFOLIOS[key], key, allocations, savedMetrics};
    mountedTabs.clear();
    switchTab(key);
    setAmount(amount);
    status.dataset.sticky = '1';
    status.textContent = 'Loaded "' + portfolio.name + '" with saved weights and current quotes.';
}

async function deleteSavedPortfolio(id) {
    const status = document.getElementById('save-portfolio-status');
    try {
        const res = await fetch('/api/portfolios?id=' + encodeURIComponent(id), {
            method: 'DELETE', credentials: 'include',
        });
        if (!res.ok) throw Error();
        if (!await refreshAccountState()) {
            status.textContent = 'Deleted. Refresh to reload your list.';
            return;
        }
        status.textContent = 'Portfolio deleted.';
    } catch {
        status.textContent = 'Could not delete this portfolio. Try again.';
    }
}
