import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = name => readFileSync(new URL('../' + name, import.meta.url), 'utf8');
const moduleUrl = src => 'data:text/javascript;base64,' + Buffer.from(src).toString('base64');
const user = '11111111-1111-4111-8111-111111111111';
const sample = {
  name: 'Sample', strategy: 'equal', investment_amount: 5000,
  metrics: { expected_return: .12, annual_volatility: .18, sharpe_ratio: .33 },
  holdings: ['BANKBEES.NS', 'NIFTYBEES.NS', 'MON100.NS'].map(ticker => ({ticker, weight: 1 / 3})),
};

// Isolate Neon transport and identity. Exercise the actual SQL and profile helper.
async function fixture(query) {
  const db = moduleUrl('export const query = (...args) => globalThis.portfolioQuery(...args);');
  globalThis.portfolioQuery = query;
  const auth = moduleUrl(read('api/_auth.js').replace('./db.js', db));
  const handler = (await import(moduleUrl(read('api/portfolios.js')
    .replace('./db.js', db)
    .replace("import { ensureUserProfile, getAuthenticatedSession } from './_auth.js';",
      `import { ensureUserProfile } from '${auth}';
       const getAuthenticatedSession = async () => ({user:{id:'${user}',email:'test@example.invalid'}});`)))).default;
  return async (body, method = 'POST') => {
    const res = {setHeader() {}, status(code) { this.code = code; return this; }, json(data) { this.data = data; }};
    await handler({body, method}, res);
    return res;
  };
}

test('both deployments reject broken targets and report database outages', async t => {
  t.after(() => { delete globalThis.portfolioQuery; });
  for (const file of ['_auth.js', 'portfolios.js']) assert.equal(read('api/' + file), read('web/api/' + file));
  const request = await fixture(async () => ({connected: false, rows: []}));
  for (const holdings of [{A: .99}, {A: 1.1, B: -.1}, [{ticker:'A',weight:.5},{ticker:'a',weight:.5}]]) {
    assert.equal((await request({...sample, holdings})).code, 400);
  }
  assert.equal((await request(sample)).code, 503);
  assert.equal((await request(null, 'GET')).code, 503);
});

// Optional isolated PostgreSQL integration. Set PGLITE_MODULE to the absolute
// path to @electric-sql/pglite/dist/index.js. No live database is used.
test('saved targets round-trip and child failures roll back the entire write',
  {skip: !process.env.PGLITE_MODULE}, async t => {
    const { PGlite } = await import(process.env.PGLITE_MODULE);
    const db = new PGlite();
    t.after(async () => { delete globalThis.portfolioQuery; await db.close(); });
    const ddl = read('docs/database/schema.sql');
    await db.exec(ddl.slice(ddl.indexOf('CREATE SCHEMA'), ddl.indexOf('ALTER TABLE public.profiles')));
    await db.exec(ddl.slice(ddl.indexOf('INSERT INTO public.etf_universe')));
    await db.query('INSERT INTO auth.users (id) VALUES ($1)', [user]);
    const request = await fixture(async (sql, params) => {
      try { return {connected:true, rows:(await db.query(sql, params)).rows}; }
      catch (e) {
        if (e.code !== '23514') throw e;
        return {connected:false, rows:[]};
      }
    });
    assert.equal((await request(sample)).code, 201);
    const loaded = (await request(null, 'GET')).data.portfolios[0];
    assert.deepEqual(loaded.holdings, sample.holdings);
    assert.equal(Number(loaded.investment_amount), 5000);
    assert.equal(Number(loaded.expected_return), .12);
    assert.equal(Number((await db.query('SELECT sum(weight) AS total FROM public.portfolio_holdings')).rows[0].total), 1);
    assert.equal((await request({...sample, holdings:{UNKNOWN:1}})).code, 400);
    await db.exec('ALTER TABLE public.portfolios ADD expected_return numeric, ADD annual_volatility numeric, ADD sharpe_ratio numeric');
    await db.query("INSERT INTO public.portfolios (user_id, name, expected_return) VALUES ($1, 'Legacy', .11)", [user]);
    const legacy = (await request(null, 'GET')).data.portfolios.find(p => p.name === 'Legacy');
    assert.equal(Number(legacy.expected_return), .11);
    await db.exec("DELETE FROM public.portfolios WHERE name = 'Legacy'");
    await db.exec('ALTER TABLE public.backtest_runs ADD CHECK (expected_return < .2)');
    assert.equal((await request({...sample, metrics:{...sample.metrics, expected_return:.3}})).code, 503);
    for (const [table, count] of [['portfolios', 1], ['portfolio_holdings',3], ['backtest_runs',1]]) {
      assert.equal((await db.query('SELECT count(*)::int AS n FROM public.' + table)).rows[0].n, count);
    }
  });
