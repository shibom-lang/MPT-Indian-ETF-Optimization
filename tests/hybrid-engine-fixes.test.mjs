import assert from 'node:assert/strict';
import test from 'node:test';
import * as rootEngine from '../api/_hybridEngine.js';
import * as webEngine from '../web/api/_hybridEngine.js';

function makeSeries(startDate, closes) {
  const base = new Date(`${startDate}T00:00:00Z`).getTime();
  return closes.map((close, idx) => ({
    date: new Date(base + idx * 86400 * 1000).toISOString().split('T')[0],
    close,
  }));
}

function makeMeta(idx, id) {
  return {
    id,
    histProxy: null,
    short: `ETF${idx}`,
    ticker: `ETF${idx}`,
    name: `Test ETF ${idx}`,
    assetClass: 'Equity',
    color: '#0C2340',
    beta: 1,
    divYield: 0,
    fbPrice: 100,
    fbPrev: 100,
  };
}

for (const [name, engine] of [['root API', rootEngine], ['web API', webEngine]]) {
  test(`${name} falls back per-index from null adjclose to raw close`, () => {
    const t0 = Date.UTC(2026, 11, 8) / 1000;
    const t1 = Date.UTC(2026, 11, 9) / 1000;
    const t2 = Date.UTC(2026, 11, 10) / 1000;
    const parsed = engine.parseYahooChartResult({
      timestamp: [t0, t1, t2],
      meta: { regularMarketPrice: 104.5 },
      indicators: {
        quote: [{ close: [101, 102, 104.5] }],
        adjclose: [{ adjclose: [100.5, 101.5, null] }],
      },
    });
    assert.deepEqual(parsed.points, [
      { date: '2026-12-08', close: 100.5 },
      { date: '2026-12-09', close: 101.5 },
      { date: '2026-12-10', close: 104.5 },
    ]);
    assert.equal(parsed.livePrice, 104.5);
  });

  test(`${name} preserves genuine >15% daily moves for tail risk and drawdown`, () => {
    const closesA = Array.from({ length: 40 }, (_, i) => 100 + (i % 2 === 0 ? 0.5 : -0.2) + i * 0.1);
    closesA[20] = closesA[19] * 0.78; // -22% real crash day
    for (let i = 21; i < closesA.length; i++) closesA[i] = closesA[20] * (1 + (i - 20) * 0.002);

    const closesB = Array.from({ length: 40 }, (_, i) => 100 * Math.pow(1.001, i) + (i % 3) * 0.3);
    const closesC = Array.from({ length: 40 }, (_, i) => 100 * Math.pow(1.0005, i) - (i % 2) * 0.25);

    const rawAssets = [
      engine.evaluateAssetEligibility(makeMeta(0, 'CRASH.NS'), makeSeries('2026-01-01', closesA), closesA.at(-1)),
      engine.evaluateAssetEligibility(makeMeta(1, 'STEADYB.NS'), makeSeries('2026-01-01', closesB), closesB.at(-1)),
      engine.evaluateAssetEligibility(makeMeta(2, 'STEADYC.NS'), makeSeries('2026-01-01', closesC), closesC.at(-1)),
    ];

    const model = engine.computeHybridModel(rawAssets, { rate: 0.06, source: 'Test' });
    const crashStats = model.asset_stats.find(s => s.id === 'CRASH.NS');
    assert.ok(crashStats.worst_day <= -21.9, `expected -22% day preserved, got ${crashStats.worst_day}`);
    assert.ok(crashStats.max_dd <= -20, `expected drawdown >= 20%, got ${crashStats.max_dd}`);
  });

  test(`${name} excludes assets with >=31 points but <30 finite daily returns`, () => {
    // 35 points where duplicate dates collapse dailyMap.size below MIN_HISTORY_OBS (30)
    const sparseDupPoints = Array.from({ length: 35 }, (_, i) => ({
      date: `2026-01-${String((i % 20) + 1).padStart(2, '0')}`,
      close: 100 + i * 2,
    }));
    const evalSparse = engine.evaluateAssetEligibility(makeMeta(0, 'SPARSE.NS'), sparseDupPoints, 168);
    assert.equal(evalSparse.excluded, true);
    assert.ok(evalSparse.obsCount < engine.MIN_HISTORY_OBS);

    const makeSteady = (idx, step) => {
      const closes = Array.from({ length: 45 }, (_, i) => 100 * Math.pow(1 + step + (i % 2 === 0 ? 0.004 : -0.002), i));
      return engine.evaluateAssetEligibility(makeMeta(idx, `GOOD${idx}.NS`), makeSeries('2026-01-01', closes), closes.at(-1));
    };

    const model = engine.computeHybridModel(
      [evalSparse, makeSteady(1, 0.0005), makeSteady(2, 0.0007), makeSteady(3, 0.0009)],
      { rate: 0.06, source: 'Test' },
    );
    assert.deepEqual(model.meta.excluded, [{ id: 'SPARSE.NS', short: 'ETF0', obs: evalSparse.obsCount }]);
    assert.ok(!model.tickers.includes('ETF0'));
    assert.ok(model.asset_stats.every(s => s.ann_vol > 0.5));
  });

  test(`${name} 10,000-portfolio Monte Carlo sample obeys the 45% single-asset cap`, () => {
    // Asset 0 has high positive return; assets 1 & 2 have 0% return.
    // Under a strict 45% cap, no portfolio return can exceed 45% of Asset 0's annualized return.
    const highRetCloses = Array.from({ length: 60 }, (_, i) => 100 * Math.pow(1.004, i));
    const flatCloses1 = Array.from({ length: 60 }, (_, i) => 100 + (i % 2 === 0 ? 0.1 : -0.1));
    const flatCloses2 = Array.from({ length: 60 }, (_, i) => 100 + (i % 2 === 0 ? -0.1 : 0.1));

    const rawAssets = [
      engine.evaluateAssetEligibility(makeMeta(0, 'HIGH.NS'), makeSeries('2026-01-01', highRetCloses), highRetCloses.at(-1)),
      engine.evaluateAssetEligibility(makeMeta(1, 'FLAT1.NS'), makeSeries('2026-01-01', flatCloses1), flatCloses1.at(-1)),
      engine.evaluateAssetEligibility(makeMeta(2, 'FLAT2.NS'), makeSeries('2026-01-01', flatCloses2), flatCloses2.at(-1)),
    ];

    const model = engine.computeHybridModel(rawAssets, { rate: 0.06, source: 'Test' });
    const [s0, s1, s2] = model.asset_stats;
    const maxCappedReturn = 0.45 * s0.ann_return + 0.45 * Math.max(s1.ann_return, s2.ann_return) + 0.10 * Math.min(s1.ann_return, s2.ann_return);
    for (const key of ['returns', 'vols', 'sharpes']) {
      assert.equal(model.monte_carlo[key].length, 10_000, key);
      assert.ok(model.monte_carlo[key].every(Number.isFinite), key);
    }
    const maxMcReturn = Math.max(...model.monte_carlo.returns);
    assert.ok(
      maxMcReturn <= maxCappedReturn + 0.05,
      `Monte Carlo return ${maxMcReturn}% exceeded capped ceiling ${maxCappedReturn.toFixed(2)}%`,
    );
  });
}

for (const [name, engine] of [['root API', rootEngine], ['web API', webEngine]]) {
  test(`${name} corrects a split-scale round trip without erasing ordinary returns`, () => {
    const timestamp = [1576627200, 1576713600, 1576800000, 1577059200, 1577145600];
    const parse = (close, events) => engine.parseYahooChartResult({
      timestamp: timestamp.slice(0, close.length), indicators: { quote: [{ close }] }, events,
    }).points.map(p => p.close);
    const events = { splits: { split: { date: timestamp[1], numerator: 100, denominator: 1 } } };
    const repaired = parse([33.596, 0.3355, 0.3365, 33.65, 25], events);
    assert.deepEqual(repaired.map(p => +p.toFixed(4)), [33.596, 33.55, 33.65, 33.65, 25]);
    assert.deepEqual(parse(repaired, events), repaired);
    assert.deepEqual(parse([33, 25, 26], {}), [33, 25, 26]);
    assert.throws(() => parse([33.596, 0.3355], events), /Unresolved split/);
  });
}
