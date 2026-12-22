import { UNIVERSE } from './_hybridEngine.js';

const validPrice = value => Number.isFinite(value) && value > 0;

function previousSessionClose(result) {
  const { meta, timestamp = [], indicators } = result;
  // chartPreviousClose precedes the whole 5-day window, not today's session.
  if (validPrice(meta.regularMarketPreviousClose)) return meta.regularMarketPreviousClose;
  if (validPrice(meta.previousClose)) return meta.previousClose;
  const closes = indicators?.quote?.[0]?.close ?? [];
  const session = time => Math.floor((time + (meta.gmtoffset ?? 19800)) / 86400);
  const today = session(meta.regularMarketTime ?? timestamp.at(-1));
  for (let i = timestamp.length - 1; i >= 0; i--) {
    if (session(timestamp[i]) < today) return closes[i];
  }
  // In the absence of timestamps the last daily bar represents the quote day.
  if (!timestamp.length) return closes.at(-2);
}

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Cache-Control', 's-maxage=60, stale-while-revalidate=300');

  const results = await Promise.all(
    UNIVERSE.map(async (t) => {
      let price = t.fbPrice;
      let prev = t.fbPrev;
      let fallback = true;
      try {
        const url = `https://query1.finance.yahoo.com/v8/finance/chart/${t.id}?interval=1d&range=5d`;
        const resp = await fetch(url, {
          headers: { 'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)' },
          signal: AbortSignal.timeout(4000),
        });
        if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
        const data = await resp.json();
        const result = data.chart?.result?.[0];
        const quote = result?.meta?.regularMarketPrice;
        if (validPrice(quote)) {
          const previous = previousSessionClose(result);
          if (validPrice(previous)) {
            price = quote;
            prev = previous;
            fallback = false;
          }
        }
      } catch {
        // Keep a matched reference pair rather than mixing dates or sources.
      }
      const change = price - prev;
      return {
        ticker: t.ticker,
        name: t.name,
        price: Number(price.toFixed(2)),
        change: Number(change.toFixed(2)),
        pct_change: Number((100 * change / prev).toFixed(2)),
        fallback,
      };
    })
  );

  return res.status(200).json(results);
}
