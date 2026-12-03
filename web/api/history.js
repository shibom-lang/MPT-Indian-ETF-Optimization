import { UNIVERSE, TRADING_DAYS } from './_hybridEngine.js';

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
    const url = `https://query1.finance.yahoo.com/v8/finance/chart/${symbol}?interval=1d&range=${range}`;
    const resp = await fetch(url, {
      headers: { 'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)' },
      signal: AbortSignal.timeout(5000),
    });
    if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
    const d = await resp.json();
    const resObj = d.chart?.result?.[0];
    const timestamps = resObj?.timestamp || [];
    const rawCloses = resObj?.indicators?.quote?.[0]?.close || [];
    const adjCloses = resObj?.indicators?.adjclose?.[0]?.adjclose || rawCloses;
    const closes = adjCloses.length === timestamps.length ? adjCloses : rawCloses;

    const cleanDates = [];
    const cleanPrices = [];
    for (let i = 0; i < closes.length; i++) {
      if (closes[i] != null && Number.isFinite(closes[i]) && closes[i] > 0) {
        cleanDates.push(new Date(timestamps[i] * 1000).toISOString().split('T')[0]);
        cleanPrices.push(Number(closes[i].toFixed(2)));
      }
    }
    return { cleanDates, cleanPrices, livePrice: resObj?.meta?.regularMarketPrice };
  }

  const result = {};
  await Promise.all(
    UNIVERSE.map(async (u) => {
      try {
        let fetched = await fetchRange(u.id);
        if (u.histProxy && (fetched.cleanPrices.length < 5 || (range !== '1d' && range !== '5d' && range !== '1mo' && fetched.cleanPrices.length < 60))) {
          try {
            const proxyFetched = await fetchRange(u.histProxy);
            if (proxyFetched.cleanPrices.length > fetched.cleanPrices.length) {
              fetched = proxyFetched;
            }
          } catch (_) {}
        }
        const { cleanDates, cleanPrices } = fetched;
        if (cleanPrices.length < 2) throw new Error('sparse');

        const base = cleanPrices[0];
        const dailyRetRaw = [];
        for (let i = 1; i < cleanPrices.length; i++) {
          dailyRetRaw.push((cleanPrices[i] - cleanPrices[i - 1]) / cleanPrices[i - 1]);
        }
        // Sparkline only renders last 30 bars, saving ~75% JSON bytes on 5Y queries
        const daily_returns = dailyRetRaw.slice(-30).map(r => Number((r * 100).toFixed(4)));

        // Compute true sample annualized volatility from all period daily returns
        const meanR = dailyRetRaw.reduce((a, b) => a + b, 0) / dailyRetRaw.length;
        const varR = dailyRetRaw.reduce((a, b) => a + (b - meanR) ** 2, 0) / Math.max(1, dailyRetRaw.length - 1);
        const annVol = Math.sqrt(varR) * Math.sqrt(TRADING_DAYS) * 100;

        const current = fetched.livePrice && fetched.livePrice > 0 ? Number(fetched.livePrice) : cleanPrices[cleanPrices.length - 1];
        const prev = cleanPrices[cleanPrices.length - 2];
        const chg = current - prev;
        const pct_chg = (chg / prev) * 100;
        const total_ret = ((current / cleanPrices[0]) - 1) * 100;

        let peak = cleanPrices[0];
        let maxDd = 0;
        for (const p of cleanPrices) {
          if (p > peak) peak = p;
          const dd = ((p - peak) / peak) * 100;
          if (dd < maxDd) maxDd = dd;
        }
        const high52w = Math.max(...cleanPrices);
        const low52w = Math.min(...cleanPrices);

        // Downsample long chart series (2y/5y) to <= 320 points to keep Vercel Hobby transfers slim
        const stride = Math.max(1, Math.floor(cleanDates.length / 320));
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
          ann_vol: Number(annVol.toFixed(2)),
          max_dd: Number(maxDd.toFixed(2)),
          high_52w: high52w,
          low_52w: low52w,
        };
      } catch (_) {
        const now = new Date().toISOString().split('T')[0];
        const chg = u.fbPrice - u.fbPrev;
        const pct = (chg / u.fbPrev) * 100;
        result[u.id] = {
          name: u.name,
          color: u.color,
          ticker_short: u.ticker,
          dates: [now, now],
          prices: [u.fbPrev, u.fbPrice],
          normalised: [100.0, Number(((u.fbPrice / u.fbPrev) * 100).toFixed(4))],
          daily_returns: [Number(pct.toFixed(4))],
          current: u.fbPrice,
          change: Number(chg.toFixed(2)),
          pct_change: Number(pct.toFixed(2)),
          period_return: Number(pct.toFixed(2)),
          ann_vol: u.ticker === 'LIQUIDBEES' ? 0.50 : 15.00,
          max_dd: 0.0,
          high_52w: u.fbPrice,
          low_52w: u.fbPrev,
        };
      }
    })
  );

  return res.status(200).json(result);
}
