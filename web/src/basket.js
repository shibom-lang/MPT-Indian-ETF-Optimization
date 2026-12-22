// All execution paths use the same whole units and paise totals.
export function execute(amount, allocations, prices, returns, fallbackRate) {
    const capital = Math.round(amount * 100);
    const rows = allocations.filter(a => a.pct > 0).map(a => {
        const price = Math.round(prices[a.name] * 100);
        if (!Number.isSafeInteger(price) || price <= 0) throw Error('Missing price for ' + a.name);
        const units = Math.floor(capital * a.pct / price + 1e-10);
        return {...a, price: price / 100, units, value: units * price / 100, rate: returns[a.name]};
    });
    const spent = rows.reduce((sum, a) => sum + Math.round(a.value * 100), 0);
    if (spent > capital) throw Error('Allocation exceeds the available capital.');
    const hasHoldingRates = spent > 0 && rows.every(a => !a.units || Number.isFinite(a.rate));
    const annualRate = !spent ? 0 : hasHoldingRates
        ? rows.reduce((sum, a) => sum + (a.units ? a.value * a.rate : 0), 0) / (spent / 100)
        : fallbackRate;
    return {rows, totalInvested: spent / 100, cashRemainder: (capital - spent) / 100, annualRate, hasHoldingRates};
}

export function reportData(model, strategy, amount, saved = null, prices = model.livePrices, cached = false) {
    const chosen = model.portfolios[strategy];
    const assets = model.asset_stats;
    const allocations = saved || assets.map(a => ({
        name: a.short, ticker: a.id, pct: chosen.weights[a.short] / 100
    })).sort((a,b) => b.pct - a.pct);
    const rates = Object.fromEntries(assets.filter(a => Number.isFinite(a.ann_return)).map(a => [a.short, a.ann_return / 100]));
    const basket = execute(amount, allocations, prices, rates, chosen.metrics.return / 100);
    if (!model.meta?.end || Math.abs(basket.rows.reduce((s,a) => s + a.pct,0)-1) > 1e-7 ||
        basket.rows.some(a => !Number.isFinite(a.rate))) throw Error('Incomplete market data. Refresh before exporting.');
    const title = (saved ? 'Saved targets / ' : '') + chosen.name;
    const source = cached || model.stale_fallback ? 'Cached estimates' : 'Market snapshot';
    const projections = Array.from({length:16}, (_,year) => {
        const value = basket.totalInvested * (1 + basket.annualRate) ** year + basket.cashRemainder;
        return {year, value, gain: value - amount};
    });
    return {...basket, amount, title, strategy, model, source, projections, generated: new Date().toISOString()};
}
