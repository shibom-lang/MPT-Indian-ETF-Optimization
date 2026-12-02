import { UNIVERSE } from './_hybridEngine.js';

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Cache-Control', 's-maxage=60, stale-while-revalidate=300');

  const results = await Promise.all(
    UNIVERSE.map(async (t) => {
      try {
        const url = `https://query1.finance.yahoo.com/v8/finance/chart/${t.id}?interval=1d&range=5d`;
        const resp = await fetch(url, {
          headers: { 'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)' },
          signal: AbortSignal.timeout(4000),
        });
        if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
        const data = await resp.json();
        const meta = data.chart?.result?.[0]?.meta;
        const price = meta?.regularMarketPrice || t.fbPrice;
        const prev = meta?.chartPreviousClose || t.fbPrev;
        const change = price - prev;
        const pct_change = (change / prev) * 100;
        return {
          ticker: t.ticker,
          name: t.name,
          price: Number(price.toFixed(2)),
          change: Number(change.toFixed(2)),
          pct_change: Number(pct_change.toFixed(2)),
        };
      } catch (_) {
        const change = t.fbPrice - t.fbPrev;
        const pct_change = (change / t.fbPrev) * 100;
        return {
          ticker: t.ticker,
          name: t.name,
          price: Number(t.fbPrice.toFixed(2)),
          change: Number(change.toFixed(2)),
          pct_change: Number(pct_change.toFixed(2)),
        };
      }
    })
  );

  return res.status(200).json(results);
}
