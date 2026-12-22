import { test } from 'node:test';
import assert from 'node:assert/strict';
import root from '../api/history.js';
import web from '../web/api/history.js';

for (const [label, handler] of Object.entries({ root, web })) {
  test(label + ' history separates rolling extremes from period statistics', async t => {
    const timestamp = [5, 8, 9, 10, 11].map(day => Date.UTC(2024, 0, day) / 1000);
    t.mock.method(globalThis, 'fetch', async url => {
      const missing = url.includes('NIFTYBEES.NS');
      const close = missing ? [100, 110, null, 200, 180] : [100, 105, 106, 107, 108];
      const meta = missing ? { fiftyTwoWeekHigh: 250, fiftyTwoWeekLow: 60 } : {};
      const result = [{ timestamp, meta, indicators: { quote: [{ close }] } }];
      return { ok: true, json: async () => ({ chart: { result } }) };
    });
    const res = { setHeader() {}, status(code) { assert.equal(code, 200); return this; }, json(data) { return data; } };
    const query = period => handler({ query: { period, daily: '1' } }, res);
    const day = (await query('1d'))['NIFTYBEES.NS'];
    assert.equal(day.ann_vol, null);
    assert.equal(day.high_52w, 250);
    assert.equal(day.low_52w, 60);
    assert.equal(day.period_return, -10);
    const full = await query('5y');
    const nifty = full['NIFTYBEES.NS'];
    assert.equal(nifty.high_52w, day.high_52w);
    assert.equal(nifty.low_52w, day.low_52w);
    assert.equal(full['BANKBEES.NS'].high_52w, null);
    assert.equal(full['BANKBEES.NS'].low_52w, null);
    // Friday to Monday counts. A jump over another fund's Tuesday session does not.
    assert.deepEqual(nifty.daily_returns, [10, -10]);
    assert.equal(nifty.ann_vol, 224.5);
    assert.equal(nifty.period_return, 80);
    assert.deepEqual(nifty.normalised, [100, 110, 200, 180]);
  });
}
