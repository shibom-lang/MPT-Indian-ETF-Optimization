/**
 * api/_hybridEngine.js
 * Shared Institutional Hybrid Quant Engine for ETF Optima (Node / Vercel Serverless)
 *
 * Implements the 3-Layer Hybrid Recalibration Model:
 *   1. Structural Anchor (65%): Full multi-year mean & Ledoit-Wolf-style shrunk covariance
 *   2. Adaptive Regime Signal (35%): EWMA decay (126d return half-life, 63d covariance half-life)
 *   3. Exact Capped-Simplex Optimizer (0 <= w_i <= 0.45, sum(w) = 1) + Monte Carlo Cloud
 */

export const RISK_FREE_RATE = 0.061081; // RBI 91-Day T-Bill fallback (6.1081% p.a., Dec 2, 2026)
let _rfCache = null;
const RF_CACHE_TTL_MS = 12 * 3600 * 1000;

/**
 * Dynamically fetches the latest RBI 91-Day Treasury Bill cut-off yield from RBI.
 * Falls back cleanly to RISK_FREE_RATE if RBI is unreachable.
 */
export async function fetchLiveRbiTbillRate() {
  const now = Date.now();
  if (_rfCache && (now - _rfCache.ts) < RF_CACHE_TTL_MS) {
    return _rfCache.data;
  }

  const headers = { 'User-Agent': 'Mozilla/5.0' };
  try {
    const res = await fetch('https://www.rbi.org.in/', {
      headers,
      signal: AbortSignal.timeout(3500),
    });
    if (res.ok) {
      const html = (await res.text()).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
      const m = html.match(/91\s*day\s*T-bills[^0-9]{0,40}(\d+\.\d+)\s*%/i);
      if (m) {
        const val = parseFloat(m[1]) / 100;
        if (val > 0.02 && val < 0.15) {
          _rfCache = { ts: now, data: { rate: val, source: 'RBI Live (rbi.org.in)' } };
          return _rfCache.data;
        }
      }
    }
  } catch { /* try RSS fallback */ }

  try {
    const rssRes = await fetch('https://www.rbi.org.in/pressreleases_rss.xml', {
      headers,
      signal: AbortSignal.timeout(3500),
    });
    if (rssRes.ok) {
      const xml = await rssRes.text();
      for (const item of xml.matchAll(/<item>[\s\S]*?<\/item>/gi)) {
        const plain = item[0].replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
        if (/91-Day/i.test(plain) && /Cut-Off/i.test(plain)) {
          const m = plain.match(/YTM:\s*(\d+\.\d+)\s*%/i);
          if (m) {
            const val = parseFloat(m[1]) / 100;
            if (val > 0.02 && val < 0.15) {
              _rfCache = { ts: now, data: { rate: val, source: 'RBI RSS Live' } };
              return _rfCache.data;
            }
          }
        }
      }
    }
  } catch { /* use fallback */ }

  return { rate: RISK_FREE_RATE, source: 'RBI 91D T-Bill (Cached)' };
}
export const TRADING_DAYS = 252;
export const MAX_WEIGHT = 0.45;
export const MIN_HISTORY_OBS = 30;
export const HYBRID_ALPHA = 0.35;    // 65% LT anchor + 35% EWMA recent dynamics
export const EWMA_HALFLIFE_RET = 126;
export const EWMA_HALFLIFE_COV = 63;
export const SHRINK_DELTA = 0.15;

export const UNIVERSE = [
  { id: 'NIFTYBEES.NS',  histProxy: null,            short: 'NiftyBees',  ticker: 'NIFTYBEES',  name: 'Nifty 50 BeES',      assetClass: 'Large Cap Equity',       color: '#0C2340', beta: 1.00,  divYield: 0.012, fbPrice: 296.51, fbPrev: 296.04 },
  { id: 'JUNIORBEES.NS', histProxy: null,            short: 'JuniorBees', ticker: 'JUNIORBEES', name: 'Junior BeES',        assetClass: 'Next 50 Large-Mid',      color: '#990F3D', beta: 1.15,  divYield: 0.009, fbPrice: 799.55, fbPrev: 793.39 },
  { id: 'BANKBEES.NS',   histProxy: null,            short: 'BankBees',   ticker: 'BANKBEES',   name: 'Bank BeES',          assetClass: 'Banking & Financials',   color: '#D97706', beta: 1.28,  divYield: 0.008, fbPrice: 666.79, fbPrev: 663.33 },
  { id: 'MID150BEES.NS', histProxy: 'MID150CASE.NS', short: 'Mid150Bees', ticker: 'MID150BEES', name: 'Midcap 150 BeES',    assetClass: 'Midcap Growth Equity',   color: '#00665E', beta: 1.18,  divYield: 0.008, fbPrice: 238.36, fbPrev: 237.45 },
  { id: 'MON100.NS',     histProxy: null,            short: 'Nasdaq100',  ticker: 'MON100',     name: 'Motilal Nasdaq 100', assetClass: 'US Tech & USD Hedge',    color: '#4A3E72', beta: 0.85,  divYield: 0.005, fbPrice: 303.31, fbPrev: 306.24 },
  { id: 'GOLDBEES.NS',   histProxy: null,            short: 'GoldBees',   ticker: 'GOLDBEES',   name: 'Gold BeES',          assetClass: 'Physical Gold Hedge',    color: '#B8860B', beta: 0.05,  divYield: 0.000, fbPrice: 102.61, fbPrev: 102.42 },
  { id: 'SILVERBEES.NS', histProxy: null,            short: 'SilverBees', ticker: 'SILVERBEES', name: 'Silver BeES',        assetClass: 'Physical Silver',        color: '#8899A6', beta: 0.35,  divYield: 0.000, fbPrice: 145.79, fbPrev: 144.86 },
  { id: 'GSEC10IETF.NS', histProxy: 'SETF10GILT.NS', short: 'GSec10Yr',   ticker: 'GSEC10IETF', name: '10-Yr G-Sec ETF',    assetClass: 'Sovereign Bonds',        color: '#B83280', beta: -0.05, divYield: 0.068, fbPrice: 260.93, fbPrev: 261.99 },
  { id: 'LIQUIDBEES.NS', histProxy: null,            short: 'LiquidBees', ticker: 'LIQUIDBEES', name: 'Liquid BeES',        assetClass: 'Overnight Money Market', color: '#5B6B82', beta: 0.00,  divYield: 0.064, fbPrice: 999.99, fbPrev: 999.99 },
  { id: 'ITBEES.NS',     histProxy: null,            short: 'ITBees',     ticker: 'ITBEES',     name: 'Nifty IT BeES',      assetClass: 'Indian IT Sector',       color: '#2563EB', beta: 0.95,  divYield: 0.015, fbPrice: 37.10,  fbPrev: 37.94 },
  { id: 'PHARMABEES.NS', histProxy: null,            short: 'PharmaBees', ticker: 'PHARMABEES', name: 'Pharma BeES',        assetClass: 'Healthcare & Pharma',    color: '#059669', beta: 0.65,  divYield: 0.007, fbPrice: 30.38,  fbPrev: 29.87 },
];

async function fetchYahooSeries(symbol, rangeOrStart = 'max') {
  let url;
  if (rangeOrStart === '2019') {
    const period1 = 1546300800; // 2019-01-01 UTC
    const period2 = Math.floor(Date.now() / 1000) + 86400;
    url = `https://query1.finance.yahoo.com/v8/finance/chart/${symbol}?interval=1d&events=splits&period1=${period1}&period2=${period2}`;
  } else {
    url = `https://query1.finance.yahoo.com/v8/finance/chart/${symbol}?interval=1d&events=splits&range=${rangeOrStart}`;
  }
  const resp = await fetch(url, {
    headers: { 'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)' },
    signal: AbortSignal.timeout(6500),
  });
  if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
  const data = await resp.json();
  return parseYahooChartResult(data.chart?.result?.[0]);
}

export function parseYahooChartResult(resObj) {
  const timestamps = resObj?.timestamp || [];
  const rawCloses = resObj?.indicators?.quote?.[0]?.close || [];
  const adjCloses = resObj?.indicators?.adjclose?.[0]?.adjclose;
  const hasAdj = Array.isArray(adjCloses) && adjCloses.length === timestamps.length;
  const closes = hasAdj
    ? adjCloses.map((c, i) => (c != null && Number.isFinite(c) && c > 0 ? c : rawCloses[i]))
    : rawCloses;
  const metaPrice = resObj?.meta?.regularMarketPrice;

  const points = [];
  for (let i = 0; i < timestamps.length; i++) {
    const c = closes[i];
    if (c != null && Number.isFinite(c) && c > 0) {
      const dt = new Date(timestamps[i] * 1000).toISOString().split('T')[0];
      points.push({ date: dt, close: c });
    }
  }
  // Deduplicate same-day points keeping last
  const byDate = new Map();
  for (const p of points) byDate.set(p.date, p.close);
  const dedup = Array.from(byDate.entries())
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([date, close]) => ({ date, close }));

  // Some Yahoo histories double-adjust a short block starting on the ex-date.
  // Require the recorded ratio and its reversal before changing any observations.
  for (const event of Object.values(resObj?.events?.splits || {})) {
    const ratio = event.numerator / event.denominator;
    if (!Number.isFinite(ratio) || ratio <= 0 || (ratio > 0.5 && ratio < 2)) continue;
    if (!Number.isFinite(event.date)) continue;
    const date = new Date(event.date * 1000).toISOString().slice(0, 10);
    const start = dedup.findIndex(p => p.date === date);
    if (start < 1) continue;
    const previous = dedup[start - 1].close;
    if (Math.abs(dedup[start].close * ratio / previous - 1) > 0.15) continue;
    let end = start + 1;
    while (end < dedup.length && Math.abs(dedup[end].close * ratio / previous - 1) <= 0.15) end++;
    if (end === dedup.length || Math.abs(dedup[end].close / (dedup[end - 1].close * ratio) - 1) > 0.15) {
      throw new Error(`Unresolved split price scale on ${date}`);
    }
    for (let i = start; i < end; i++) dedup[i].close *= ratio;
  }

  return {
    points: dedup,
    livePrice: metaPrice && metaPrice > 0 ? metaPrice : (dedup.length ? dedup[dedup.length - 1].close : null),
  };
}

function seriesToDailyMap(points) {
  const m = new Map();
  for (let i = 1; i < points.length; i++) {
    const r = (points[i].close - points[i - 1].close) / points[i - 1].close;
    if (Number.isFinite(r)) m.set(points[i].date, r);
  }
  return m;
}

/** Exact projection onto capped simplex { w : sum(w) = 1, 0 <= w_i <= cap } */
export function projectCappedSimplex(v, cap = MAX_WEIGHT) {
  const n = v.length;
  if (n === 0) return [];
  if (n * cap < 1 - 1e-9) {
    throw new Error(`Infeasible weight cap: ${n} assets * ${(cap * 100).toFixed(0)}% < 100%.`);
  }
  if (!v.every(Number.isFinite)) {
    throw new Error("Non-finite value in projectCappedSimplex.");
  }

  let lo = Math.min(...v) - cap;
  let hi = Math.max(...v);
  for (let iter = 0; iter < 80; iter++) {
    const mid = 0.5 * (lo + hi);
    let sum = 0;
    for (let i = 0; i < n; i++) {
      sum += Math.max(0, Math.min(cap, v[i] - mid));
    }
    if (sum > 1.0) lo = mid;
    else hi = mid;
    if (hi - lo <= 1e-15 * Math.max(1, Math.abs(lo), Math.abs(hi))) break;
  }
  const lambda = 0.5 * (lo + hi);
  const w = v.map(x => Math.max(0, Math.min(cap, x - lambda)));

  // Absorb tiny bisection residual only into coordinates with slack so [0, cap] holds strictly.
  let rem = 1.0 - w.reduce((a, b) => a + b, 0);
  if (Math.abs(rem) > 1e-15) {
    for (let pass = 0; pass < 3 && Math.abs(rem) > 1e-15; pass++) {
      const slackIdx = [];
      for (let i = 0; i < n; i++) {
        if ((rem > 0 && w[i] < cap) || (rem < 0 && w[i] > 0)) {
          slackIdx.push(i);
        }
      }
      if (slackIdx.length === 0) break;
      const share = rem / slackIdx.length;
      for (const i of slackIdx) {
        const next = Math.max(0, Math.min(cap, w[i] + share));
        rem -= (next - w[i]);
        w[i] = next;
      }
    }
  }
  return w;
}

function dot(a, b) {
  let s = 0;
  for (let i = 0; i < a.length; i++) s += a[i] * b[i];
  return s;
}

function matVec(M, v) {
  return M.map(row => dot(row, v));
}

function cleanWeights(w, cap = MAX_WEIGHT) {
  const pruned = w.map(x => (x < 1e-4 ? 0 : x));
  const activeIdx = [];
  for (let i = 0; i < pruned.length; i++) {
    if (pruned[i] > 0) activeIdx.push(i);
  }
  if (activeIdx.length === 0 || activeIdx.length * cap < 1 - 1e-9) {
    return projectCappedSimplex(w, cap);
  }
  const activeProj = projectCappedSimplex(activeIdx.map(i => pruned[i]), cap);
  const out = Array(w.length).fill(0);
  activeIdx.forEach((origIdx, k) => {
    out[origIdx] = activeProj[k];
  });
  return out;
}

/** Symmetrize and project covariance matrix onto PSD cone via Jacobi eigenvalues */
export function projectPsdMatrix(mat, floor = 1e-8) {
  const n = mat.length;
  const A = Array.from({ length: n }, (_, i) =>
    Array.from({ length: n }, (_, j) => 0.5 * (mat[i][j] + mat[j][i]))
  );
  const V = Array.from({ length: n }, (_, i) =>
    Array.from({ length: n }, (_, j) => (i === j ? 1 : 0))
  );

  const maxRotations = Math.max(60, 15 * n * n);
  for (let rot = 0; rot < maxRotations; rot++) {
    let maxOff = 0, p = 0, q = 1;
    for (let i = 0; i < n; i++) {
      for (let j = i + 1; j < n; j++) {
        const aij = Math.abs(A[i][j]);
        if (aij > maxOff) {
          maxOff = aij; p = i; q = j;
        }
      }
    }
    if (maxOff < 1e-12) break;
    const app = A[p][p], aqq = A[q][q], apq = A[p][q];
    const tau = (aqq - app) / (2 * apq);
    const t = tau >= 0 ? 1 / (tau + Math.sqrt(1 + tau * tau)) : -1 / (-tau + Math.sqrt(1 + tau * tau));
    const c = 1 / Math.sqrt(1 + t * t);
    const s = t * c;

    A[p][p] = app - t * apq;
    A[q][q] = aqq + t * apq;
    A[p][q] = A[q][p] = 0;
    for (let k = 0; k < n; k++) {
      if (k === p || k === q) continue;
      const akp = A[k][p], akq = A[k][q];
      A[k][p] = A[p][k] = c * akp - s * akq;
      A[k][q] = A[q][k] = s * akp + c * akq;
    }
    for (let k = 0; k < n; k++) {
      const vkp = V[k][p], vkq = V[k][q];
      V[k][p] = c * vkp - s * vkq;
      V[k][q] = s * vkp + c * vkq;
    }
  }

  const eigVals = Array.from({ length: n }, (_, i) => Math.max(floor, A[i][i]));
  return Array.from({ length: n }, (_, i) =>
    Array.from({ length: n }, (_, j) => {
      let s = 0;
      for (let k = 0; k < n; k++) s += V[i][k] * eigVals[k] * V[j][k];
      return s;
    })
  );
}

/** Projected Gradient Ascent/Descent with multi-start over capped simplex */
export function optimizePortfoliosJS(mu, Sigma, rf = RISK_FREE_RATE, cap = MAX_WEIGHT) {
  const n = mu.length;
  if (n <= 0) {
    throw new Error('Cannot optimize an empty asset universe (n == 0).');
  }
  if (n * cap < 1 - 1e-9) {
    throw new Error(`Infeasible weight cap: ${n} assets * ${(cap * 100).toFixed(0)}% < 100%.`);
  }
  const portRet = w => dot(w, mu);
  const portVar = w => Math.max(1e-12, dot(w, matVec(Sigma, w)));
  const portVol = w => Math.sqrt(portVar(w));
  const portSharpe = w => (portRet(w) - rf) / portVol(w);

  function solve(objFn, gradFn, seeds) {
    let bestW = projectCappedSimplex(seeds[0], cap);
    let bestVal = objFn(bestW);

    for (const seed of seeds) {
      let w = projectCappedSimplex(seed, cap);
      let curVal = objFn(w);
      let step = 0.25;
      for (let it = 0; it < 350; it++) {
        const g = gradFn(w);
        let improved = false;
        let alpha = step;
        for (let ls = 0; ls < 12; ls++) {
          const cand = projectCappedSimplex(w.map((wi, i) => wi - alpha * g[i]), cap);
          const val = objFn(cand);
          if (val < curVal - 1e-11) {
            w = cand;
            curVal = val;
            step = Math.min(1.0, alpha * 1.4);
            improved = true;
            break;
          }
          alpha *= 0.5;
        }
        if (!improved) {
          step *= 0.5;
          if (step < 1e-7) break;
        }
      }
      if (curVal < bestVal) {
        bestVal = curVal;
        bestW = w;
      }
    }
    return cleanWeights(bestW, cap);
  }

  const buildCapSeed = (ordered) => {
    const s = Array(n).fill(0);
    let rem = 1.0;
    for (const item of ordered) {
      const alloc = Math.min(cap, rem);
      s[item.i] = alloc;
      rem -= alloc;
      if (rem <= 1e-12) break;
    }
    return projectCappedSimplex(s, cap);
  };

  const wEq = Array(n).fill(1 / n);
  const assetSharpeOrder = mu.map((m, i) => ({ s: (m - rf) / Math.sqrt(Sigma[i][i] || 1e-6), i }))
    .sort((a, b) => b.s - a.s);
  const wTopSeed = buildCapSeed(assetSharpeOrder);

  const lowVolOrder = Sigma.map((row, i) => ({ v: row[i], i })).sort((a, b) => a.v - b.v);
  const wLowVolSeed = buildCapSeed(lowVolOrder);

  const wSharpe = solve(
    w => -portSharpe(w),
    w => {
      const sv = matVec(Sigma, w);
      const varW = Math.max(1e-12, dot(w, sv));
      const volW = Math.sqrt(varW);
      const exRet = dot(w, mu) - rf;
      // grad of -(r - rf)/v = -(mu*v - exRet*(Sigma w)/v) / varW
      return mu.map((m, i) => -(m * volW - exRet * (sv[i] / volW)) / varW);
    },
    [wEq, wTopSeed]
  );

  const wMinVol = solve(
    w => portVar(w),
    w => matVec(Sigma, w).map(x => 2 * x),
    [wEq, wLowVolSeed]
  );

  return { wSharpe, wMinVol, wEqual: wEq };
}

function mulberry32(a) {
  return function () {
    let t = (a += 0x6D2B79F5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function evaluateAssetEligibility(meta, histPoints, livePrice) {
  if (!Array.isArray(histPoints) || histPoints.length < MIN_HISTORY_OBS + 1) {
    return { meta, excluded: true, obsCount: histPoints?.length || 0 };
  }
  const dailyMap = seriesToDailyMap(histPoints);
  if (dailyMap.size < MIN_HISTORY_OBS) {
    return { meta, excluded: true, obsCount: dailyMap.size };
  }
  return { meta, points: histPoints, dailyMap, livePrice, excluded: false };
}

/**
 * Compute full live Hybrid MPT Model across all 11 NSE ETFs.
 */
export async function computeLiveHybridModel() {
  // Fetch all 11 primary tickers + historical proxies concurrently
  const fetchJobs = UNIVERSE.map(async (u) => {
    let primaryRes = null;
    try {
      primaryRes = await fetchYahooSeries(u.id, '2019');
    } catch (_) {}

    let histPoints = primaryRes?.points || [];
    const livePrice = primaryRes?.livePrice || u.fbPrice;

    if (histPoints.length < 60 && u.histProxy) {
      try {
        const proxyRes = await fetchYahooSeries(u.histProxy, '2019');
        if (proxyRes.points.length >= 60) {
          histPoints = proxyRes.points;
        }
      } catch (_) {}
    }

    return evaluateAssetEligibility(u, histPoints, livePrice);
  });

  const [rfInfo, rawResolved] = await Promise.all([
    fetchLiveRbiTbillRate(),
    Promise.all(fetchJobs),
  ]);
  return computeHybridModel(rawResolved, rfInfo);
}

export function computeHybridModel(rawResolved, rfInfo) {
  // Adjacent observed market sessions only. Never compare a multi-session
  // move with another fund's single-session move, or invent a zero return.
  const calendar = [...new Set(rawResolved.filter(a => !a.excluded)
    .flatMap(a => a.points.map(p => p.date)))].sort();
  rawResolved = rawResolved.map(a => {
    if (a.excluded) return a;
    const prices = new Map(a.points.map(p => [p.date, p.close]));
    const dailyMap = new Map();
    for (let i = 1; i < calendar.length; i++) {
      const prev = prices.get(calendar[i-1]), next = prices.get(calendar[i]);
      if (prev > 0 && next > 0) dailyMap.set(calendar[i], next / prev - 1);
    }
    return {...a, dailyMap, obsCount: dailyMap.size, excluded: dailyMap.size < MIN_HISTORY_OBS};
  });
  const excludedAssets = rawResolved.filter(r => r.excluded).map(r => ({
    id: r.meta.id,
    short: r.meta.short,
    obs: r.obsCount,
  }));
  const resolved = rawResolved.filter(r => !r.excluded);
  if (resolved.length * MAX_WEIGHT < 1 - 1e-9) {
    throw new Error(`Insufficient eligible ETFs (${resolved.length}) to satisfy ${(MAX_WEIGHT * 100).toFixed(0)}% cap.`);
  }
  const liveRf = rfInfo.rate;
  const n = resolved.length;
  const tickers = resolved.map(r => r.meta.short);
  const colors = resolved.map(r => r.meta.color);
  const livePrices = {};
  resolved.forEach(r => {
    livePrices[r.meta.short] = Number(r.livePrice.toFixed(2));
    livePrices[r.meta.ticker] = Number(r.livePrice.toFixed(2));
    livePrices[r.meta.id] = Number(r.livePrice.toFixed(2));
  });

  // Daily return maps per asset
  const dailyMaps = resolved.map(r => r.dailyMap || seriesToDailyMap(r.points));
  const dateSet = new Set(calendar.slice(1));
  dailyMaps.forEach(m => { for (const d of m.keys()) dateSet.add(d); });
  const allDates = Array.from(dateSet).sort();

  const alphaRet = 1 - Math.pow(0.5, 1 / EWMA_HALFLIFE_RET);
  const alphaCov = 1 - Math.pow(0.5, 1 / EWMA_HALFLIFE_COV);

  const muLT = Array(n).fill(0);
  const muEW = Array(n).fill(0);
  const muHybrid = Array(n).fill(0);

  for (let i = 0; i < n; i++) {
    const vals = Array.from(dailyMaps[i].values());
    const mean = vals.reduce((a, b) => a + b, 0) / vals.length;
    muLT[i] = mean * TRADING_DAYS;

    const decay = 1 - alphaRet;
    let num = 0, den = 0;
    for (let k = 0; k < vals.length; k++) {
      num = vals[k] + decay * num;
      den = 1 + decay * den;
    }
    muEW[i] = (num / (den || 1)) * TRADING_DAYS;
    muHybrid[i] = (1 - HYBRID_ALPHA) * muLT[i] + HYBRID_ALPHA * muEW[i];
  }

  // Pairwise covariance (LT + Shrinkage) & EWMA covariance + Correlation
  const covLT = Array.from({ length: n }, () => Array(n).fill(0));
  const covEW = Array.from({ length: n }, () => Array(n).fill(0));
  const corrMatrix = Array.from({ length: n }, () => Array(n).fill(0));

  for (let i = 0; i < n; i++) {
    for (let j = i; j < n; j++) {
      const xi = [];
      const xj = [];
      for (const d of allDates) {
        const vi = dailyMaps[i].get(d);
        const vj = dailyMaps[j].get(d);
        if (vi !== undefined && vj !== undefined) {
          xi.push(vi);
          xj.push(vj);
        }
      }
      if (xi.length < MIN_HISTORY_OBS) {
        covLT[i][j] = covLT[j][i] = 0;
        covEW[i][j] = covEW[j][i] = 0;
        corrMatrix[i][j] = corrMatrix[j][i] = i === j ? 1 : 0;
        continue;
      }

      const mi = xi.reduce((a, b) => a + b, 0) / xi.length;
      const mj = xj.reduce((a, b) => a + b, 0) / xj.length;
      let sxx = 0, syy = 0, sxy = 0;
      for (let k = 0; k < xi.length; k++) {
        const dx = xi[k] - mi;
        const dy = xj[k] - mj;
        sxx += dx * dx;
        syy += dy * dy;
        sxy += dx * dy;
      }
      const denom = xi.length - 1;
      const cLT = (sxy / denom) * TRADING_DAYS;
      const corrVal = i === j ? 1.0 : sxy / (Math.sqrt(sxx * syy) || 1e-12);
      corrMatrix[i][j] = corrMatrix[j][i] = Number(corrVal.toFixed(2));
      covLT[i][j] = covLT[j][i] = cLT;

      // Normalized exponential weights with unbiased weighted covariance.
      // Use observed pairs only, matching the shared Python implementation.
      const weights = xi.map((_, k) => Math.pow(1 - alphaCov, xi.length - 1 - k));
      const total = weights.reduce((a, b) => a + b, 0);
      let meanI = 0, meanJ = 0, sumSquared = 0;
      weights.forEach((value, k) => {
        weights[k] = value / total;
        meanI += weights[k] * xi[k];
        meanJ += weights[k] * xj[k];
        sumSquared += weights[k] ** 2;
      });
      const covariance = weights.reduce((sum, w, k) =>
        sum + w * (xi[k] - meanI) * (xj[k] - meanJ), 0);
      covEW[i][j] = covEW[j][i] = covariance * TRADING_DAYS / (1 - sumSquared);

    }
  }

  // Blend LT shrunk + EWMA covariance and project onto PSD cone
  const SigmaRaw = Array.from({ length: n }, (_, i) =>
    Array.from({ length: n }, (_, j) => {
      const ltShrunk = i === j ? covLT[i][j] : (1 - SHRINK_DELTA) * covLT[i][j];
      return (1 - HYBRID_ALPHA) * ltShrunk + HYBRID_ALPHA * covEW[i][j];
    })
  );
  const Sigma = projectPsdMatrix(SigmaRaw, 1e-8);

  const { wSharpe, wMinVol, wEqual } = optimizePortfoliosJS(muHybrid, Sigma, liveRf, MAX_WEIGHT);

  // Portfolio daily time series back to start (active-weight normalization across listed ETFs)
  function portfolioSeries(w) {
    const portDaily = [];
    let cum = 100;
    let peak = 100;
    const growth = [];
    const dd = [];
    for (const d of allDates) {
      let activeSum = 0;
      let weightedRet = 0;
      for (let i = 0; i < n; i++) {
        const r = dailyMaps[i].get(d);
        if (r !== undefined && w[i] > 0) {
          activeSum += w[i];
          weightedRet += w[i] * r;
        }
      }
      const dr = activeSum > 0 ? weightedRet / activeSum : 0;
      portDaily.push(dr);
      cum *= (1 + dr);
      if (cum > peak) peak = cum;
      growth.push(Number(cum.toFixed(4)));
      dd.push(Number((((cum - peak) / peak) * 100).toFixed(4)));
    }
    return { portDaily, growth, dd };
  }

  const sSh = portfolioSeries(wSharpe);
  const sMv = portfolioSeries(wMinVol);
  const sEq = portfolioSeries(wEqual);

  function computePortMetrics(w, sObj) {
    const r = dot(w, muHybrid);
    const v = Math.sqrt(Math.max(1e-12, dot(w, matVec(Sigma, w))));
    const sharpe = (r - liveRf) / v;

    // True Sortino downside semi-deviation below 0% MAR across all trading days
    const downSqSum = sObj.portDaily.reduce((a, x) => a + (x < 0 ? x * x : 0), 0);
    const downVol = Math.sqrt(downSqSum / (sObj.portDaily.length || 1)) * Math.sqrt(TRADING_DAYS);
    const sortino = downVol > 1e-10 ? (r - liveRf) / downVol : 0;

    const mddPct = Math.min(...sObj.dd);
    const calmar = Math.abs(mddPct) > 1e-6 ? r / (Math.abs(mddPct) / 100) : 0;

    const sorted = [...sObj.portDaily].sort((a, b) => a - b);
    const idx5 = Math.max(0, Math.floor(sorted.length * 0.05));
    const var95 = sorted[idx5];
    const tail = sorted.slice(0, idx5 + 1);
    const cvar95 = tail.reduce((a, b) => a + b, 0) / (tail.length || 1);

    return {
      return: Number((r * 100).toFixed(2)),
      vol: Number((v * 100).toFixed(2)),
      sharpe: Number(sharpe.toFixed(4)),
      sortino: Number(sortino.toFixed(4)),
      max_dd: Number(mddPct.toFixed(2)),
      calmar: Number(calmar.toFixed(4)),
      var_95: Number((var95 * 100).toFixed(2)),
      cvar_95: Number((cvar95 * 100).toFixed(2)),
    };
  }

  // Downsample time series nicely for chart rendering (~240 points)
  const stride = Math.max(1, Math.floor(allDates.length / 240));
  const chartIndices = [];
  for (let i = 0; i < allDates.length; i += stride) chartIndices.push(i);
  if (chartIndices[chartIndices.length - 1] !== allDates.length - 1) chartIndices.push(allDates.length - 1);

  const chartDates = chartIndices.map(i => allDates[i]);
  const chartGrowth = {
    maxsharpe: chartIndices.map(i => sSh.growth[i]),
    minvol: chartIndices.map(i => sMv.growth[i]),
    equal: chartIndices.map(i => sEq.growth[i]),
  };
  for (let assetIdx = 0; assetIdx < n; assetIdx++) {
    // Price performance includes the full change across gaps.
    const points = resolved[assetIdx].points;
    const quotes = new Map(points.map(p => [p.date, p.close]));
    const fullG = allDates.map(d => quotes.has(d)
      ? Number((100 * quotes.get(d) / points[0].close).toFixed(4)) : null);
    chartGrowth[tickers[assetIdx]] = chartIndices.map(i => fullG[i]);
  }
  const chartDD = {
    maxsharpe: chartIndices.map(i => sSh.dd[i]),
    minvol: chartIndices.map(i => sMv.dd[i]),
    equal: chartIndices.map(i => sEq.dd[i]),
  };

  // Monte Carlo (1,200 capped-simplex portfolios in < 5ms, lightweight payload)
  const rng = mulberry32(42);
  const mcVols = [];
  const mcRets = [];
  const mcSharpes = [];
  for (let k = 0; k < 1200; k++) {
    // Exponential variates -> Dirichlet(1)
    const raw = Array.from({ length: n }, () => -Math.log(Math.max(1e-12, rng())));
    const sum = raw.reduce((a, b) => a + b, 0);
    const w = projectCappedSimplex(raw.map(x => x / sum), MAX_WEIGHT);
    const r = dot(w, muHybrid);
    const v = Math.sqrt(Math.max(1e-12, dot(w, matVec(Sigma, w))));
    const sr = (r - liveRf) / v;
    mcVols.push(Number((v * 100).toFixed(2)));
    mcRets.push(Number((r * 100).toFixed(2)));
    mcSharpes.push(Number(sr.toFixed(4)));
  }

  // Individual ETF Stats
  const asset_stats = resolved.map((r, i) => {
    const drs = Array.from(dailyMaps[i].values());
    const px = r.points.map(p => p.close);
    let peak = px[0], mdd = 0;
    for (const p of px) {
      if (p > peak) peak = p;
      const dd = (p - peak) / peak;
      if (dd < mdd) mdd = dd;
    }
    const annRet = muHybrid[i];
    const annVol = Math.sqrt(Sigma[i][i]);
    return {
      id: r.meta.id,
      ticker: r.meta.ticker,
      short: r.meta.short,
      name: `${r.meta.name} (${r.meta.ticker})`,
      assetClass: r.meta.assetClass,
      color: r.meta.color,
      ltp: Number(r.livePrice.toFixed(2)),
      beta: r.meta.beta,
      divYield: r.meta.divYield,
      ann_return: Number((annRet * 100).toFixed(2)),
      lt_return: Number((muLT[i] * 100).toFixed(2)),
      ewma_return: Number((muEW[i] * 100).toFixed(2)),
      ann_vol: Number((annVol * 100).toFixed(2)),
      sharpe: Number(((annRet - liveRf) / (annVol || 1e-6)).toFixed(2)),
      max_dd: Number((mdd * 100).toFixed(2)),
      total_return: Number((((px[px.length - 1] / px[0]) - 1) * 100).toFixed(2)),
      best_day: Number((Math.max(...drs) * 100).toFixed(2)),
      worst_day: Number((Math.min(...drs) * 100).toFixed(2)),
    };
  });

  const fmtWeightMap = w => Object.fromEntries(tickers.map((t, i) => [t, Number((w[i] * 100).toFixed(2))]));

  return {
    generated_at: new Date().toISOString(),
    model: 'hybrid_ewma_shrinkage',
    hybrid_config: {
      alpha: HYBRID_ALPHA,
      ewma_halflife_ret: EWMA_HALFLIFE_RET,
      ewma_halflife_cov: EWMA_HALFLIFE_COV,
      shrink_delta: SHRINK_DELTA,
      max_weight: MAX_WEIGHT,
    },
    meta: {
      start: allDates[0],
      end: allDates[allDates.length - 1],
      n_days: allDates.length,
      rf: Number((liveRf * 100).toFixed(2)),
      rf_raw: Number((liveRf * 100).toFixed(4)),
      rf_source: rfInfo.source,
      excluded: excludedAssets,
    },
    tickers,
    colors,
    livePrices,
    portfolios: {
      maxsharpe: { name: 'Max Sharpe', color: '#0C2340', weights: fmtWeightMap(wSharpe), metrics: computePortMetrics(wSharpe, sSh) },
      minvol:    { name: 'Min Volatility', color: '#00665E', weights: fmtWeightMap(wMinVol), metrics: computePortMetrics(wMinVol, sMv) },
      equal:     { name: 'Equal Weight', color: '#990F3D', weights: fmtWeightMap(wEqual), metrics: computePortMetrics(wEqual, sEq) },
    },
    asset_stats,
    dates: chartDates,
    growth: chartGrowth,
    drawdown: chartDD,
    monte_carlo: { vols: mcVols, returns: mcRets, sharpes: mcSharpes },
    series: {
      dates: chartDates,
      growth: { maxsharpe: chartGrowth.maxsharpe, minvol: chartGrowth.minvol, equal: chartGrowth.equal },
      drawdown: chartDD,
    },
    correlation: { labels: tickers, assets: tickers, matrix: corrMatrix },
  };
}
