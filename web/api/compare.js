import { computeLiveHybridModel, RISK_FREE_RATE } from './_hybridEngine.js';

let _cache = null;
const CACHE_TTL_MS = 3600 * 1000; // 1 hour server memory cache

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');

  const forceRefresh = req.query?.refresh === '1' || req.query?.refresh === 'true';
  if (forceRefresh) {
    res.setHeader('Cache-Control', 'no-store');
  } else {
    res.setHeader('Cache-Control', 'public, max-age=300, s-maxage=3600, stale-while-revalidate=7200');
  }

  try {
    const now = Date.now();
    if (!forceRefresh && _cache && (now - _cache.ts) < CACHE_TTL_MS) {
      return res.status(200).json(_cache.data);
    }

    const payload = await computeLiveHybridModel();
    _cache = { ts: now, data: payload };
    return res.status(200).json(payload);
  } catch (err) {
    if (_cache?.data) {
      return res.status(200).json({ ..._cache.data, stale_fallback: true });
    }
    return res.status(500).json({
      error: err?.message || 'Hybrid optimization failed',
      rf: Number((RISK_FREE_RATE * 100).toFixed(2)),
    });
  }
}
