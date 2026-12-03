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

  return entries
    .map(([ticker, weight]) => ({
      ticker: String(ticker || '').trim().toUpperCase(),
      weight: Number(weight),
    }))
    .filter((h) => h.ticker && Number.isFinite(h.weight) && h.weight > 0 && h.weight <= 1.0001)
    .map((h) => ({ ticker: h.ticker, weight: Math.min(1, Number(h.weight.toFixed(4))) }));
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
      return res.status(200).json({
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
      await ensureUserProfile(user);
      const saved = await query(
        `SELECT p.id, p.name, p.strategy, p.investment_amount,
                p.expected_return, p.annual_volatility, p.sharpe_ratio, p.created_at,
                COALESCE(
                  json_agg(
                    json_build_object('ticker', h.ticker, 'weight', h.weight)
                    ORDER BY h.weight DESC
                  ) FILTER (WHERE h.ticker IS NOT NULL),
                  '[]'::json
                ) AS holdings
         FROM public.portfolios p
         LEFT JOIN public.portfolio_holdings h ON h.portfolio_id = p.id
         WHERE p.user_id = $1
         GROUP BY p.id
         ORDER BY p.created_at DESC
         LIMIT 50`,
        [user.id]
      );
      if (saved.connected) {
        portfolios = saved.rows;
      }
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
      const name = String(body.name || '').trim().slice(0, 120);
      const strategy = String(body.strategy || 'maxsharpe').trim().slice(0, 40);
      const amount = Number(body.investment_amount);
      const normalizedHoldings = normalizeHoldings(body.holdings);
      const metrics = body.metrics || {};

      if (!name || !Number.isFinite(amount) || amount <= 0 || normalizedHoldings.length === 0) {
        return res.status(400).json({
          error: 'Valid portfolio name, positive investment amount, and holdings are required.',
        });
      }

      await ensureUserProfile(user);

      const expRet = Number.isFinite(Number(metrics.expected_return)) ? Number(metrics.expected_return) : null;
      const annVol = Number.isFinite(Number(metrics.annual_volatility)) ? Number(metrics.annual_volatility) : null;
      const sharpe = Number.isFinite(Number(metrics.sharpe_ratio)) ? Number(metrics.sharpe_ratio) : null;

      const inserted = await query(
        `INSERT INTO public.portfolios
           (user_id, name, strategy, investment_amount, expected_return, annual_volatility, sharpe_ratio)
         VALUES ($1, $2, $3, $4, $5, $6, $7)
         RETURNING id, name, strategy, investment_amount, expected_return, annual_volatility, sharpe_ratio, created_at`,
        [user.id, name, strategy, amount, expRet, annVol, sharpe]
      );

      if (!inserted.connected || !inserted.rows[0]) {
        return res.status(500).json({ error: inserted.error || 'Failed to save portfolio' });
      }

      const portfolio = inserted.rows[0];

      for (const h of normalizedHoldings) {
        await query(
          `INSERT INTO public.portfolio_holdings (portfolio_id, ticker, weight)
           VALUES ($1, $2, $3)
           ON CONFLICT (portfolio_id, ticker) DO UPDATE SET weight = EXCLUDED.weight`,
          [portfolio.id, h.ticker, h.weight]
        );
      }

      if (expRet !== null && annVol !== null && sharpe !== null) {
        await query(
          `INSERT INTO public.backtest_runs
             (portfolio_id, expected_return, annual_volatility, sharpe_ratio, metrics_meta)
           VALUES ($1, $2, $3, $4, $5::jsonb)`,
          [portfolio.id, expRet, annVol, sharpe, JSON.stringify(metrics)]
        );
      }

      return res.status(201).json({
        success: true,
        portfolio: { ...portfolio, holdings: normalizedHoldings },
      });
    } catch (err) {
      return res.status(500).json({ error: err.message || 'Could not save portfolio' });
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
      return res.status(500).json({ error: deleted.error || 'Delete failed' });
    }
    if (deleted.rows.length === 0) {
      return res.status(404).json({ error: 'Portfolio not found' });
    }
    return res.status(200).json({ success: true, deletedId: id });
  }

  return res.status(405).json({ error: 'Method not allowed' });
}
