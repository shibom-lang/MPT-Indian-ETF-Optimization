import assert from 'node:assert/strict';
import test from 'node:test';
import rootPrices from '../api/prices.js';
import webPrices from '../web/api/prices.js';
import { UNIVERSE } from '../api/_hybridEngine.js';

for (const [label, handler] of [['root', rootPrices], ['web', webPrices]]) {
  test(label + ' quotes use the previous session and disclose reference pairs', async t => {
    const today = Date.UTC(2026, 0, 6, 9) / 1000;
    t.mock.method(globalThis, 'fetch', async url => {
      const i = UNIVERSE.findIndex(asset => url.includes('/' + asset.id + '?'));
      if (i >= 4) throw new Error('offline');
      const result = {
        meta: { regularMarketPrice: 102, chartPreviousClose: 85, regularMarketTime: today },
        timestamp: [today - 4 * 86400, today - 86400, today - 3600],
        indicators: { quote: [{ close: [99, 100, 102] }] },
      };
      if (i === 1) result.timestamp.pop(); // Intraday quote ahead of daily bars
      if (i === 2) result.meta.regularMarketPreviousClose = 120;
      if (i === 3) result.indicators.quote[0].close[1] = null;
      return {ok: true, json: async () => ({chart: {result: [result]}})};
    });
    const rows = await handler({}, {
      setHeader() {},
      status(code) { assert.equal(code, 200); return this; },
      json(data) { return data; },
    });
    for (const row of rows.slice(0, 2)) {
      assert.equal(row.fallback, false);
      assert.equal(row.change, 2);
      assert.equal(row.pct_change, 2);
    }
    assert.equal(rows[2].pct_change, -15);
    for (const i of [3, 4]) {
      assert.equal(rows[i].fallback, true);
      assert.equal(rows[i].price, UNIVERSE[i].fbPrice);
      assert.equal(rows[i].change, Number((UNIVERSE[i].fbPrice - UNIVERSE[i].fbPrev).toFixed(2)));
    }
  });
}
