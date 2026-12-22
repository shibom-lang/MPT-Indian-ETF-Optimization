import assert from 'node:assert/strict';
import test from 'node:test';
import * as rootEngine from '../api/_hybridEngine.js';
import * as webEngine from '../web/api/_hybridEngine.js';

for (const [name, engine] of [['root API', rootEngine], ['web API', webEngine]]) {
    test(`${name} keeps allocation precision through the JSON response`, () => {
        const assets = engine.UNIVERSE.map((meta, i) => {
            const points = Array.from({length: 90}, (_, day) => ({
                date: new Date(Date.UTC(2023, 0, day + 1)).toISOString().slice(0, 10),
                close: 100 + day * (i + 1) / 40 + Math.sin(day + i),
            }));
            return engine.evaluateAssetEligibility(meta, points, points.at(-1).close);
        });
        const model = engine.computeHybridModel(assets, {rate: 0.05, source: 'Test'});
        const portfolios = JSON.parse(JSON.stringify(model.portfolios));
        for (const [strategy, portfolio] of Object.entries(portfolios)) {
            const weights = Object.values(portfolio.weights);
            assert.ok(Math.abs(weights.reduce((a, b) => a + b, 0) - 100) < 1e-10, strategy);
            assert.ok(weights.every(w => w >= 0 && w <= 45));
        }
        assert.ok(Object.values(portfolios.equal.weights).every(w => Math.abs(w - 100 / 11) < 1e-12));
    });

    test(`${name} preserves feasible trial weights below the cleanup threshold`, () => {
        const weights = [0.45, 0.45, 0.099995, 0.000005];
        const projected = engine.projectCappedSimplex(weights);
        projected.forEach((w, i) => assert.ok(Math.abs(w - weights[i]) < 1e-12));
    });

    test(`${name} keeps both optimized portfolios feasible after cleanup`, () => {
        for (const cap of [0.35, 0.45]) {
            const target = [cap, cap, 1 - 2 * cap - 0.00006, 0.00006];
            // On fully invested portfolios this variance is 0.01 + ||w - target||².
            const offset = 0.01 + target.reduce((sum, w) => sum + w * w, 0);
            const covariance = target.map((wi, i) =>
                target.map((wj, j) => Number(i === j) - wi - wj + offset));
            const result = engine.optimizePortfoliosJS(target.map(() => 0.1), covariance, 0.04, cap);
            for (const weights of [result.wSharpe, result.wMinVol]) {
                assert.equal(weights[3], 0);
                assert.ok(weights.every(w => w >= 0 && w <= cap));
                assert.ok(Math.abs(weights.reduce((sum, w) => sum + w, 0) - 1) < 1e-12);
            }
        }
    });
}
