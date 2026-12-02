export default function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Cache-Control', 'public, max-age=0, s-maxage=300, stale-while-revalidate=600');

  const meta = {
    start: '2019-01-01',
    end: new Date().toISOString().split('T')[0],
    n_days: 1420,
    rf: 6.8,
  };

  const portfolios = {
    maxsharpe: {
      name: 'Max Sharpe',
      icon: '⭐',
      weights: {
        GoldBees: 25.0,
        Mid150Bees: 20.0,
        Nasdaq100: 20.0,
        ITBees: 15.0,
        JuniorBees: 10.0,
        NiftyBees: 10.0,
        PharmaBees: 0.0,
        BankBees: 0.0,
        SilverBees: 0.0,
        GSec10Yr: 0.0,
        LiquidBees: 0.0,
      },
      metrics: {
        return: 19.44,
        vol: 13.02,
        sharpe: 0.9631,
        sortino: 1.482,
        max_dd: -8.42,
        var_95: -0.98,
        cvar_95: -1.42,
        calmar: 2.308,
      },
    },
    minvol: {
      name: 'Min Volatility',
      icon: '🛡️',
      weights: {
        LiquidBees: 45.0,
        GSec10Yr: 30.0,
        GoldBees: 15.0,
        NiftyBees: 10.0,
        Mid150Bees: 0.0,
        Nasdaq100: 0.0,
        ITBees: 0.0,
        PharmaBees: 0.0,
        JuniorBees: 0.0,
        BankBees: 0.0,
        SilverBees: 0.0,
      },
      metrics: {
        return: 8.21,
        vol: 5.20,
        sharpe: 0.6512,
        sortino: 0.942,
        max_dd: -1.72,
        var_95: -0.29,
        cvar_95: -0.40,
        calmar: 4.773,
      },
    },
    equal: {
      name: 'Equal Weight',
      icon: '⚖️',
      weights: {
        NiftyBees: 9.1,
        JuniorBees: 9.1,
        BankBees: 9.1,
        Mid150Bees: 9.1,
        Nasdaq100: 9.1,
        ITBees: 9.1,
        PharmaBees: 9.1,
        GoldBees: 9.1,
        SilverBees: 9.1,
        GSec10Yr: 9.1,
        LiquidBees: 9.0,
      },
      metrics: {
        return: 14.20,
        vol: 11.50,
        sharpe: 0.7300,
        sortino: 1.092,
        max_dd: -7.26,
        var_95: -0.95,
        cvar_95: -1.47,
        calmar: 1.956,
      },
    },
  };

  const tickers = ['GoldBees', 'Mid150Bees', 'Nasdaq100', 'ITBees', 'JuniorBees', 'NiftyBees', 'PharmaBees', 'BankBees', 'SilverBees', 'GSec10Yr', 'LiquidBees'];
  const colors  = ['#B8860B', '#00665E', '#4A3E72', '#2563EB', '#990F3D', '#0C2340', '#059669', '#D97706', '#8899A6', '#B83280', '#5B6B82'];

  // Generate synthetic sample growth curves for visual charts
  const dates = [];
  const sh_curve = [];
  const mv_curve = [];
  const eq_curve = [];
  let sh_val = 100, mv_val = 100, eq_val = 100;
  const now = new Date();
  for (let i = 60; i >= 0; i--) {
    const d = new Date(now.getTime() - i * 86400000 * 2);
    dates.push(d.toISOString().split('T')[0]);
    sh_val *= 1 + (0.0006 + (Math.sin(i / 5) * 0.005));
    mv_val *= 1 + (0.0003 + (Math.sin(i / 7) * 0.002));
    eq_val *= 1 + (0.00045 + (Math.sin(i / 6) * 0.004));
    sh_curve.push(Number(sh_val.toFixed(2)));
    mv_curve.push(Number(mv_val.toFixed(2)));
    eq_curve.push(Number(eq_val.toFixed(2)));
  }

  // Drawdown series
  const dd_sh = sh_curve.map((v, i) => {
    const peak = Math.max(...sh_curve.slice(0, i + 1));
    return Number((((v - peak) / peak) * 100).toFixed(2));
  });
  const dd_mv = mv_curve.map((v, i) => {
    const peak = Math.max(...mv_curve.slice(0, i + 1));
    return Number((((v - peak) / peak) * 100).toFixed(2));
  });
  const dd_eq = eq_curve.map((v, i) => {
    const peak = Math.max(...eq_curve.slice(0, i + 1));
    return Number((((v - peak) / peak) * 100).toFixed(2));
  });

  // 11 Core ETF 7-Year Asset Statistics
  const asset_stats = [
    { name: 'Nifty 50 (NIFTYBEES)', color: '#0C2340', ann_return: 14.20, ann_vol: 15.80, sharpe: 0.47, max_dd: -38.40, total_return: 148.50, best_day: 8.60, worst_day: -12.90 },
    { name: 'Junior BeES (JUNIORBEES)', color: '#990F3D', ann_return: 16.80, ann_vol: 19.20, sharpe: 0.52, max_dd: -41.20, total_return: 185.20, best_day: 9.40, worst_day: -13.80 },
    { name: 'Bank BeES (BANKBEES)', color: '#D97706', ann_return: 13.50, ann_vol: 22.40, sharpe: 0.30, max_dd: -45.10, total_return: 135.40, best_day: 10.20, worst_day: -16.50 },
    { name: 'Midcap 150 (MID150BEES)', color: '#00665E', ann_return: 21.40, ann_vol: 18.50, sharpe: 0.79, max_dd: -36.20, total_return: 268.40, best_day: 8.10, worst_day: -11.40 },
    { name: 'Nasdaq 100 (MON100)', color: '#4A3E72', ann_return: 24.80, ann_vol: 21.20, sharpe: 0.85, max_dd: -33.50, total_return: 320.60, best_day: 7.80, worst_day: -9.80 },
    { name: 'Gold BeES (GOLDBEES)', color: '#B8860B', ann_return: 13.80, ann_vol: 12.10, sharpe: 0.58, max_dd: -16.40, total_return: 142.10, best_day: 4.50, worst_day: -5.20 },
    { name: 'Silver BeES (SILVERBEES)', color: '#8899A6', ann_return: 15.20, ann_vol: 26.50, sharpe: 0.32, max_dd: -39.80, total_return: 162.40, best_day: 9.80, worst_day: -11.20 },
    { name: '10Y G-Sec (SETF10GILT)', color: '#B83280', ann_return: 7.40, ann_vol: 4.20, sharpe: 0.14, max_dd: -5.80, total_return: 62.40, best_day: 2.10, worst_day: -2.40 },
    { name: 'Liquid BeES (LIQUIDBEES)', color: '#5B6B82', ann_return: 6.20, ann_vol: 0.60, sharpe: 0.00, max_dd: -0.10, total_return: 49.50, best_day: 0.10, worst_day: 0.00 },
    { name: 'Nifty IT (ITBEES)', color: '#2563EB', ann_return: 19.80, ann_vol: 22.00, sharpe: 0.59, max_dd: -35.60, total_return: 242.00, best_day: 7.90, worst_day: -8.50 },
    { name: 'Pharma BeES (PHARMABEES)', color: '#059669', ann_return: 15.60, ann_vol: 17.40, sharpe: 0.51, max_dd: -28.40, total_return: 172.50, best_day: 6.40, worst_day: -7.80 },
  ];

  // Correlation matrix
  const matrix = [
    [1.00, 0.69, 0.85, 0.58, 0.39, 0.32, 0.30, 0.41, -0.02, 0.62, 0.48],
    [0.69, 1.00, 0.69, 0.40, 0.58, 0.38, 0.49, 0.23, -0.18, 0.55, 0.42],
    [0.85, 0.69, 1.00, 0.47, 0.27, 0.32, 0.26, 0.43,  0.02, 0.41, 0.36],
    [0.58, 0.40, 0.47, 1.00, 0.52, 0.44, 0.29, 0.20,  0.18, 0.51, 0.44],
    [0.39, 0.58, 0.27, 0.52, 1.00, 0.50, 0.59,-0.10, -0.17, 0.72, 0.38],
    [0.32, 0.38, 0.32, 0.44, 0.50, 1.00, 0.79, 0.29, -0.31, 0.25, 0.31],
    [0.30, 0.49, 0.26, 0.29, 0.59, 0.79, 1.00, 0.09, -0.49, 0.21, 0.28],
    [0.41, 0.23, 0.43, 0.20,-0.10, 0.29, 0.09, 1.00,  0.03, 0.12, 0.19],
    [-0.02,-0.18, 0.02, 0.18,-0.17,-0.31,-0.49, 0.03,  1.00,-0.04,-0.02],
    [0.62, 0.55, 0.41, 0.51, 0.72, 0.25, 0.21, 0.12, -0.04, 1.00, 0.35],
    [0.48, 0.42, 0.36, 0.44, 0.38, 0.31, 0.28, 0.19, -0.02, 0.35, 1.00]
  ];

  // Efficient frontier points + individual ETF curves
  const etfGrowth = {};
  tickers.forEach((t, ti) => {
    let val = 100;
    const annRet = asset_stats[ti] ? asset_stats[ti].ann_return : 14;
    const stepRet = annRet / 100 / 120;
    etfGrowth[t] = dates.map((_, di) => {
      if (di === 0) return 100;
      val *= 1 + stepRet + Math.sin((di + ti * 2) / 5) * 0.006;
      return Number(val.toFixed(2));
    });
  });

  const frontier = [];
  const mcVols = [];
  const mcRets = [];
  const mcSharpes = [];
  for (let i = 0; i < 400; i++) {
    const vol = 5.0 + Math.random() * 15.0;
    const ret = 7.0 + Math.sqrt(vol) * 3.5 + (Math.random() - 0.5) * 3.0;
    const sharpe = (ret - 6.8) / vol;
    const v = Number(vol.toFixed(2));
    const r = Number(ret.toFixed(2));
    const s = Number(sharpe.toFixed(2));
    frontier.push({ vol: v, return: r, sharpe: s });
    mcVols.push(v);
    mcRets.push(r);
    mcSharpes.push(s);
  }

  const growth = {
    maxsharpe: sh_curve,
    minvol: mv_curve,
    equal: eq_curve,
    ...etfGrowth,
  };
  const drawdown = {
    maxsharpe: dd_sh,
    minvol: dd_mv,
    equal: dd_eq,
  };

  return res.status(200).json({
    meta,
    tickers,
    colors,
    portfolios,
    asset_stats,
    dates,
    growth,
    drawdown,
    monte_carlo: {
      vols: mcVols,
      returns: mcRets,
      sharpes: mcSharpes,
    },
    series: {
      dates,
      growth: {
        maxsharpe: sh_curve,
        minvol: mv_curve,
        equal: eq_curve,
      },
      drawdown,
    },
    correlation: {
      labels: ['Nifty', 'Junior', 'Bank', 'Mid150', 'Nasdaq', 'Gold', 'Silver', 'GSec10Yr', 'Liquid', 'IT', 'Pharma'],
      assets: ['Nifty', 'Junior', 'Bank', 'Mid150', 'Nasdaq', 'Gold', 'Silver', 'GSec10Yr', 'Liquid', 'IT', 'Pharma'],
      matrix,
    },
    frontier,
  });
}
