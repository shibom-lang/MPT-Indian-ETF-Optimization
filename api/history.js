import { UNIVERSE, TRADING_DAYS, parseYahooChartResult } from './_hybridEngine.js';

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Cache-Control', 'public, max-age=180, s-maxage=300');

  const { period = '1mo' } = req.query || {};
  const rangeMap = {
    '1d': '1d', '5d': '5d', '1mo': '1mo', '3mo': '3mo',
    '6mo': '6mo', '1y': '1y', '2y': '2y', '5y': '5y',
  };
  const range = rangeMap[period] || '1mo';

  async function fetchRange(symbol) {
    // A one-day close-to-close return needs the previous trading close.
    const queryRange = range === '1d' ? '5d' : range;
    const url = `https://query1.finance.yahoo.com/v8/finance/chart/${symbol}?interval=1d&events=splits&range=${queryRange}`;
    const resp = await fetch(url, {
      headers: { 'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)' },
      signal: AbortSignal.timeout(5000),
    });
    if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
    const d = await resp.json();
    const resObj = d.chart?.result?.[0];
    const { points, livePrice } = parseYahooChartResult(resObj);
    const cleanDates = points.map(p => p.date);
    const cleanPrices = points.map(p => p.close);
    // Use the provider's rolling range, independent of the chart period.
    const high = resObj?.meta?.fiftyTwoWeekHigh;
    const low = resObj?.meta?.fiftyTwoWeekLow;
    const validRange = Number.isFinite(high) && Number.isFinite(low) && low > 0 && high >= low;
    const extremes = { high_52w: validRange ? high : null, low_52w: validRange ? low : null };
    if (range === '1d') {
      return { cleanDates: cleanDates.slice(-2), cleanPrices: cleanPrices.slice(-2), livePrice, extremes };
    }
    return { cleanDates, cleanPrices, livePrice, extremes };
  }

  const result = {};
  const histories = await Promise.all(
    UNIVERSE.map(async (u) => {
      try {
        let fetched = await fetchRange(u.id);
        if (u.histProxy && (fetched.cleanPrices.length < (range === '1d' ? 2 : 5) || (range !== '1d' && range !== '5d' && range !== '1mo' && fetched.cleanPrices.length < 60))) {
          try {
            const proxyFetched = await fetchRange(u.histProxy);
            if (proxyFetched.cleanPrices.length > fetched.cleanPrices.length) {
              // Never label a proxy's trading range as the ETF's own.
              fetched = { ...proxyFetched, extremes: fetched.extremes };
            }
          } catch (_) {}
        }
        if (fetched.cleanPrices.length >= 2) return { u, fetched };
      } catch (_) {
        // An unavailable history cannot be substituted by a single quote.
      }
      return null;
    })
  );

  // Union of observed sessions, so a weekend does not count as a gap,
  // but a missing quote on a date traded by another ETF does.
  const available = histories.filter(Boolean);
  const dates = [...new Set(available.flatMap(h => h.fetched.cleanDates))].sort();
  const session = new Map(dates.map((date, i) => [date, i]));
  for (const { u, fetched } of available) {
    const { cleanDates, cleanPrices } = fetched;
    const base = cleanPrices[0];
    const dailyRetRaw = [];
    for (let i = 1; i < cleanPrices.length; i++) {
      if (session.get(cleanDates[i]) !== session.get(cleanDates[i-1]) + 1) continue;
      dailyRetRaw.push((cleanPrices[i] - cleanPrices[i - 1]) / cleanPrices[i - 1]);
    }
    // Sparkline only renders last 30 bars, saving ~75% JSON bytes on 5Y queries
    const daily_returns = dailyRetRaw.slice(-30).map(r => Number((r * 100).toFixed(4)));

    // Compute true sample annualized volatility from all period daily returns
    let annVol = null;
    if (dailyRetRaw.length >= 2) {
      const meanR = dailyRetRaw.reduce((a, b) => a + b, 0) / dailyRetRaw.length;
      const varR = dailyRetRaw.reduce((a, b) => a + (b - meanR) ** 2, 0) / (dailyRetRaw.length - 1);
      annVol = Number((Math.sqrt(varR * TRADING_DAYS) * 100).toFixed(2));
    }

    const current = fetched.livePrice && fetched.livePrice > 0 ? Number(fetched.livePrice) : cleanPrices[cleanPrices.length - 1];
    const prev = cleanPrices[cleanPrices.length - 2];
    const chg = current - prev;
    const pct_chg = (chg / prev) * 100;
    const total_ret = ((cleanPrices[cleanPrices.length - 1] / base) - 1) * 100;

    let peak = cleanPrices[0];
    let maxDd = 0;
    for (const p of cleanPrices) {
      if (p > peak) peak = p;
      const dd = ((p - peak) / peak) * 100;
      if (dd < maxDd) maxDd = dd;
    }

    // Downsample long chart series (2y/5y) to <= 320 points to keep Vercel Hobby transfers slim
    const stride = req.query?.daily === '1' ? 1 : Math.max(1, Math.floor(cleanDates.length / 320));
    const sampledDates = [];
    const sampledPrices = [];
    const sampledNorm = [];
    for (let i = 0; i < cleanDates.length; i += stride) {
      sampledDates.push(cleanDates[i]);
      sampledPrices.push(cleanPrices[i]);
      sampledNorm.push(Number(((cleanPrices[i] / base) * 100).toFixed(4)));
    }
    if (sampledDates[sampledDates.length - 1] !== cleanDates[cleanDates.length - 1]) {
      const last = cleanDates.length - 1;
      sampledDates.push(cleanDates[last]);
      sampledPrices.push(cleanPrices[last]);
      sampledNorm.push(Number(((cleanPrices[last] / base) * 100).toFixed(4)));
    }

    result[u.id] = {
      name: u.name,
      color: u.color,
      ticker_short: u.ticker,
      dates: sampledDates,
      prices: sampledPrices,
      normalised: sampledNorm,
      daily_returns,
      current: Number(current.toFixed(2)),
      change: Number(chg.toFixed(2)),
      pct_change: Number(pct_chg.toFixed(2)),
      period_return: Number(total_ret.toFixed(2)),
      ann_vol: annVol,
      max_dd: Number(maxDd.toFixed(2)),
      ...fetched.extremes,
    };
  }

  if (!Object.keys(result).length) {
    res.setHeader('Cache-Control', 'no-store');
    return res.status(503).json({ error: 'Market history unavailable for this period.' });
  }
  return res.status(200).json(result);
}
