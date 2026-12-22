/**
 * web/api/portfolios.js
 *
 * Vercel Serverless Endpoint: Authenticated User Portfolios & ETF Catalog
 * Backed by Neon Serverless PostgreSQL + Neon Auth
 */

import { query } from './db.js';
import { ensureUserProfile, getAuthenticatedSession } from './_auth.js';

function normalizeHoldings(holdings) {
  const entries = Array.isArray(holdings)
    ? holdings.map((h) => [h?.ticker, h?.weight])
    : holdings && typeof holdings === 'object'
      ? Object.entries(holdings)
      : [];

  const seen = new Set();
  const rows = [];
  let sum = 0;
  for (const [symbol, value] of entries) {
    const ticker = typeof symbol === 'string' && symbol.trim().toUpperCase();
    const weight = typeof value === 'string' && value.trim() ? Number(value) : value;
    if (!ticker || seen.has(ticker) || !Number.isFinite(weight) || weight < 0 || weight > 1) return [];
    seen.add(ticker);
    if (weight > 0) rows.push({ ticker, weight });
    sum += weight;
  }
  // Accept small discrepancies from older clients displaying two decimal percentages.
  if (Math.abs(sum - 1) > 0.00051) return [];
  // Leave the largest positions alone when repairing a rounding shortfall.
  // Proportional scaling could exceed a cap already reached by a holding.
  const residual = 1 - sum;
  if (residual > 1e-12) {
    const recipients = rows.filter(row => row.weight < 1 / rows.length);
    const targets = recipients.length ? recipients : rows;
    for (const row of targets) row.weight += residual / targets.length;
  } else if (residual < -1e-12) {
    for (const row of rows) row.weight /= sum;
  }
  return rows;
}

// The SQL schema stores NUMERIC(5,4). Assign the remaining basis points to
// the largest remainders so independent rounding cannot change the total.
function storageWeights(holdings) {
  const parts = holdings.map(({ticker, weight}) => {
    const exact = weight * 10000;
    return { ticker, units: Math.floor(exact), remainder: exact % 1 };
  }).sort((a, b) => b.remainder - a.remainder);
  const left = 10000 - parts.reduce((sum, row) => sum + row.units, 0);
  return parts.map(({ticker, units}, i) => ({ ticker, weight: (units + (i < left ? 1 : 0)) / 10000 }));
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');

  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  if (req.method === 'GET') {
    const dbResult = await query(
      'SELECT ticker, name, asset_class, expense_ratio FROM public.etf_universe WHERE is_active = true ORDER BY ticker ASC'
    );

    if (!dbResult.connected) {
      return res.status(503).json({
        error: 'Portfolio storage unavailable.',
        database: 'offline',
        provider: 'Neon Serverless Postgres',
        authenticated: false,
        user: null,
        portfolios: [],
        message: 'Neon database integration ready. Configure DATABASE_URL to persist custom portfolios.',
      });
    }

    const sessionData = await getAuthenticatedSession(req);
    const user = sessionData?.user || null;
    let portfolios = [];

    if (user) {
      const saved = await query(
        `SELECT p.id, p.name, p.strategy, p.investment_amount,
                p.created_at,
                COALESCE(run.expected_return, (to_jsonb(p)->>'expected_return')::numeric) AS expected_return,
                COALESCE(run.annual_volatility, (to_jsonb(p)->>'annual_volatility')::numeric) AS annual_volatility,
                COALESCE(run.sharpe_ratio, (to_jsonb(p)->>'sharpe_ratio')::numeric) AS sharpe_ratio,
                COALESCE(run.metrics_meta->'saved_targets', (
                  SELECT jsonb_agg(jsonb_build_object('ticker', h.ticker, 'weight', h.weight)
                                   ORDER BY h.weight DESC)
                  FROM public.portfolio_holdings h WHERE h.portfolio_id = p.id
                ), '[]'::jsonb) AS holdings
         FROM public.portfolios p
         LEFT JOIN LATERAL (
           SELECT expected_return, annual_volatility, sharpe_ratio, metrics_meta
           FROM public.backtest_runs r WHERE r.portfolio_id = p.id
           ORDER BY r.executed_at ASC LIMIT 1
         ) run ON true
         WHERE p.user_id = $1
         ORDER BY p.created_at DESC
         LIMIT 50`,
        [user.id]
      );
      if (!saved.connected) return res.status(503).json({ error: 'Could not retrieve saved portfolios.' });
      portfolios = saved.rows;
    }

    return res.status(200).json({
      database: 'connected',
      provider: 'Neon Serverless Postgres',
      authenticated: Boolean(user),
      user: user
        ? { id: user.id, email: user.email, name: user.name, image: user.image }
        : null,
      etfs: dbResult.rows,
      portfolios,
    });
  }

  const sessionData = await getAuthenticatedSession(req);
  const user = sessionData?.user || null;
  if (!user) {
    return res.status(401).json({
      error: 'Please sign in with Google or Email to manage saved portfolios.',
    });
  }

  if (req.method === 'POST') {
    try {
      const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});
      const name = typeof body?.name === 'string' ? body.name.trim().slice(0, 120) : '';
      const strategy = body?.strategy ?? 'maxsharpe';
      const capital = body?.investment_amount;
      const amount = typeof capital === 'string' ? Number(capital) : capital;
      const holdings = normalizeHoldings(body?.holdings);
      const { expected_return, annual_volatility, sharpe_ratio } = body?.metrics || {};
      const metrics = [expected_return, annual_volatility, sharpe_ratio];
      const hasMetrics = metrics.some(v => v != null);
      if (!name || !['maxsharpe', 'minvol', 'equal', 'custom'].includes(strategy)
          || !Number.isFinite(amount) || amount < 0.01 || amount > 9999999999.99
          || !holdings.length || (hasMetrics && (!metrics.every(v => Number.isFinite(v) && Math.abs(v) < 99.99995)
          || annual_volatility < 0))) {
        return res.status(400).json({ error: 'Check the portfolio details and ensure weights total 100%.' });
      }

      const profile = await ensureUserProfile(user);
      if (!profile.connected) return res.status(503).json({ error: 'Could not sync your profile.' });

      // A single statement rolls back the portfolio if any holding or metric fails.
      // The documented schema stores metrics on backtest_runs only. The snapshot
      // retains unrounded weights and reads also support legacy portfolio columns.
      const inserted = await query(
        `WITH targets AS (
           SELECT * FROM jsonb_to_recordset($5::jsonb) AS h(ticker text, weight numeric)
         ), saved AS (
           INSERT INTO public.portfolios (user_id, name, strategy, investment_amount)
           SELECT $1, $2, $3, $4
           WHERE NOT EXISTS (
             SELECT 1 FROM targets t LEFT JOIN public.etf_universe u ON u.ticker = t.ticker
             WHERE u.is_active IS NOT TRUE
           )
           RETURNING id, name, strategy, investment_amount, created_at
         ), items AS (
           INSERT INTO public.portfolio_holdings (portfolio_id, ticker, weight)
           SELECT saved.id, t.ticker, t.weight FROM saved CROSS JOIN targets t
         ), snapshot AS (
           INSERT INTO public.backtest_runs
             (portfolio_id, expected_return, annual_volatility, sharpe_ratio, metrics_meta)
           SELECT id, $6::numeric, $7::numeric, $8::numeric, $9::jsonb FROM saved
           WHERE $6::numeric IS NOT NULL
         )
         SELECT * FROM saved`,
        [user.id, name, strategy, amount, JSON.stringify(storageWeights(holdings)),
          expected_return ?? null, annual_volatility ?? null, sharpe_ratio ?? null,
          JSON.stringify({ expected_return, annual_volatility, sharpe_ratio, saved_targets: holdings })]
      );
      if (!inserted.connected) return res.status(503).json({ error: 'Could not save the complete portfolio.' });
      if (!inserted.rows.length) return res.status(400).json({ error: 'Unknown or inactive ETF.' });
      return res.status(201).json({
        success: true,
        portfolio: { ...inserted.rows[0], expected_return, annual_volatility, sharpe_ratio,
          holdings: hasMetrics ? holdings : storageWeights(holdings) },
      });
    } catch (err) {
      if (err instanceof SyntaxError) return res.status(400).json({ error: 'Invalid JSON.' });
      return res.status(500).json({ error: 'Could not save portfolio.' });
    }
  }

  if (req.method === 'DELETE') {
    const urlObj = new URL(req.url, 'http://localhost');
    const id = String(urlObj.searchParams.get('id') || '').trim();
    if (!id) {
      return res.status(400).json({ error: 'Portfolio id is required' });
    }

    const deleted = await query(
      `DELETE FROM public.portfolios WHERE id = $1 AND user_id = $2 RETURNING id`,
      [id, user.id]
    );
    if (!deleted.connected) {
      return res.status(500).json({ error: 'Delete failed' });
    }
    if (deleted.rows.length === 0) {
      return res.status(404).json({ error: 'Portfolio not found' });
    }
    return res.status(200).json({ success: true, deletedId: id });
  }

  return res.status(405).json({ error: 'Method not allowed' });
}
