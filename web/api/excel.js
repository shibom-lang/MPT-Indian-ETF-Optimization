/**
 * api/excel.js & web/api/excel.js
 * 
 * Vercel Serverless Endpoint: Dynamic Multi-Sheet Institutional Excel Wealth Model
 * Formatted in Financial Times Editorial Palette (SpreadsheetML / Excel XML 2003)
 * Fully compatible with Microsoft Excel, Apple Numbers, LibreOffice & Google Sheets.
 */

import { computeLiveHybridModel, UNIVERSE } from './_hybridEngine.js';

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET,OPTIONS');

  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  const query = req.query || {};
  let amount = parseFloat(query.amount);
  if (isNaN(amount) || amount <= 0) amount = 100000;

  const strategyKey = (query.strategy || 'maxsharpe').toLowerCase();

  let model = null;
  try {
    model = await computeLiveHybridModel();
  } catch (_) {}

  const statsByShort = Object.fromEntries((model?.asset_stats || []).map(a => [a.short, a]));
  const STRATEGIES = model?.portfolios || {
    maxsharpe: {
      name: 'Max Sharpe',
      metrics: { return: 20.78, vol: 12.73, sharpe: 1.0986 },
      weights: { PharmaBees: 45, Nasdaq100: 32.49, BankBees: 11.28, GoldBees: 5.93, ITBees: 5.3 },
    },
    minvol: {
      name: 'Min Volatility',
      metrics: { return: 5.09, vol: 3.53, sharpe: -0.4848 },
      weights: { LiquidBees: 45, GSec10Yr: 36.94, PharmaBees: 6.61, GoldBees: 4.56, NiftyBees: 3.0, ITBees: 1.79, Nasdaq100: 1.26, BankBees: 0.69, JuniorBees: 0.15 },
    },
    equal: {
      name: 'Equal Weight',
      metrics: { return: 12.34, vol: 10.23, sharpe: 0.5415 },
      weights: Object.fromEntries(UNIVERSE.map(u => [u.short, Number((100 / UNIVERSE.length).toFixed(2))])),
    },
  };

  const selectedStrat = STRATEGIES[strategyKey] || STRATEGIES.maxsharpe;
  const stratWeights = selectedStrat.weights || {};

  // Whole-share Demat execution ledger across all 11 NSE ETFs
  let totalInvested = 0;
  const allocations = UNIVERSE.map((u) => {
    const weight = (stratWeights[u.short] || 0) / 100;
    const liveStat = statsByShort[u.short];
    const ltp = liveStat?.ltp || u.fbPrice;
    const targetRupees = amount * weight;
    const wholeShares = weight > 0 ? Math.floor(targetRupees / ltp) : 0;
    const actualInvested = wholeShares * ltp;
    totalInvested += actualInvested;

    return {
      ticker: u.short,
      fullName: u.name,
      assetClass: u.assetClass,
      weightTarget: weight,
      ltp,
      shares: wholeShares,
      invested: actualInvested,
      divYield: u.divYield,
      beta: u.beta,
    };
  }).filter(a => a.weightTarget > 0);

  const cashRemainder = amount - totalInvested;
  const expR = (selectedStrat.metrics?.return ?? 12.0) / 100;
  const vol = (selectedStrat.metrics?.vol ?? 10.0) / 100;
  const sharpeVal = selectedStrat.metrics?.sharpe ?? 0;
  const weightedDivYield = totalInvested > 0
    ? allocations.reduce((s, a) => s + a.invested * a.divYield, 0) / totalInvested
    : 0;

  // Generate 10-Year Projections strictly compounding EXECUTED Demat capital + idle cash remainder
  const projections = [];
  for (let yr = 0; yr <= 10; yr++) {
    if (yr === 0) {
      projections.push({
        year: 0,
        label: 'Initial Investment',
        expected: amount,
        optimistic: amount,
        conservative: amount,
        dividendIncome: 0,
        annualGrowth: 0,
      });
    } else {
      const investedExp = totalInvested * Math.pow(1 + expR, yr);
      const expVal = investedExp + cashRemainder;
      const optVal = totalInvested * Math.pow(1 + expR + vol, yr) + cashRemainder;
      const consVal = totalInvested * Math.pow(Math.max(0.5, 1 + expR - vol), yr) + cashRemainder;
      const prevExpVal = totalInvested * Math.pow(1 + expR, yr - 1) + cashRemainder;
      projections.push({
        year: yr,
        label: `End of Year ${yr}`,
        expected: expVal,
        optimistic: optVal,
        conservative: consVal,
        dividendIncome: investedExp * weightedDivYield,
        annualGrowth: expVal - prevExpVal,
      });
    }
  }

  // Generate SpreadsheetML (XML Spreadsheet 2003)
  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<?mso-application progid="Excel.Sheet"?>
<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet"
 xmlns:o="urn:schemas-microsoft-com:office:office"
 xmlns:x="urn:schemas-microsoft-com:office:excel"
 xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet"
 xmlns:html="http://www.w3.org/TR/REC-html40">
 <DocumentProperties xmlns="urn:schemas-microsoft-com:office:office">
  <Title>ETF Optima — Institutional Wealth Model</Title>
  <Subject>Modern Portfolio Theory Indian ETF Optimization</Subject>
  <Author>ETF Optima Quantitative Research</Author>
  <Created>${new Date().toISOString()}</Created>
 </DocumentProperties>
 <Styles>
  <Style ss:ID="Default" ss:Name="Normal">
   <Alignment ss:Vertical="Center"/>
   <Borders/>
   <Font ss:FontName="Calibri" x:Family="Swiss" ss:Size="11" ss:Color="#0C2340"/>
   <Interior/>
   <NumberFormat/>
   <Protection/>
  </Style>
  <!-- Headers -->
  <Style ss:ID="TitleStyle">
   <Font ss:FontName="Georgia" ss:Size="16" ss:Bold="1" ss:Color="#0C2340"/>
   <Interior ss:Color="#FFF1E5" ss:Pattern="Solid"/>
  </Style>
  <Style ss:ID="SubTitleStyle">
   <Font ss:FontName="Calibri" ss:Size="10" ss:Italic="1" ss:Color="#555555"/>
   <Interior ss:Color="#FFF1E5" ss:Pattern="Solid"/>
  </Style>
  <Style ss:ID="HeaderStyle">
   <Font ss:FontName="Calibri" ss:Size="11" ss:Bold="1" ss:Color="#FFFFFF"/>
   <Interior ss:Color="#0C2340" ss:Pattern="Solid"/>
   <Alignment ss:Horizontal="Center" ss:Vertical="Center"/>
   <Borders>
    <Border ss:Position="Bottom" ss:LineStyle="Continuous" ss:Weight="2" ss:Color="#000000"/>
   </Borders>
  </Style>
  <Style ss:ID="HeaderGold">
   <Font ss:FontName="Calibri" ss:Size="11" ss:Bold="1" ss:Color="#FFFFFF"/>
   <Interior ss:Color="#C99700" ss:Pattern="Solid"/>
   <Alignment ss:Horizontal="Center" ss:Vertical="Center"/>
  </Style>
  <!-- Data cells -->
  <Style ss:ID="BoldText">
   <Font ss:FontName="Calibri" ss:Size="11" ss:Bold="1" ss:Color="#0C2340"/>
  </Style>
  <Style ss:ID="ZebraText">
   <Font ss:FontName="Calibri" ss:Size="11" ss:Color="#0C2340"/>
   <Interior ss:Color="#FDF7F2" ss:Pattern="Solid"/>
  </Style>
  <Style ss:ID="Currency">
   <Font ss:FontName="Consolas" ss:Size="11" ss:Color="#0C2340"/>
   <NumberFormat ss:Format="&quot;₹&quot;#,##0.00"/>
  </Style>
  <Style ss:ID="CurrencyZebra">
   <Font ss:FontName="Consolas" ss:Size="11" ss:Color="#0C2340"/>
   <Interior ss:Color="#FDF7F2" ss:Pattern="Solid"/>
   <NumberFormat ss:Format="&quot;₹&quot;#,##0.00"/>
  </Style>
  <Style ss:ID="CurrencyBold">
   <Font ss:FontName="Consolas" ss:Size="11" ss:Bold="1" ss:Color="#0C2340"/>
   <NumberFormat ss:Format="&quot;₹&quot;#,##0.00"/>
  </Style>
  <Style ss:ID="Percent">
   <Font ss:FontName="Consolas" ss:Size="11" ss:Color="#0C2340"/>
   <NumberFormat ss:Format="0.00%"/>
  </Style>
  <Style ss:ID="PercentZebra">
   <Font ss:FontName="Consolas" ss:Size="11" ss:Color="#0C2340"/>
   <Interior ss:Color="#FDF7F2" ss:Pattern="Solid"/>
   <NumberFormat ss:Format="0.00%"/>
  </Style>
  <Style ss:ID="Integer">
   <Font ss:FontName="Consolas" ss:Size="11" ss:Color="#0C2340"/>
   <Alignment ss:Horizontal="Right"/>
   <NumberFormat ss:Format="#,##0"/>
  </Style>
  <Style ss:ID="IntegerZebra">
   <Font ss:FontName="Consolas" ss:Size="11" ss:Color="#0C2340"/>
   <Alignment ss:Horizontal="Right"/>
   <Interior ss:Color="#FDF7F2" ss:Pattern="Solid"/>
   <NumberFormat ss:Format="#,##0"/>
  </Style>
  <Style ss:ID="TotalRow">
   <Font ss:FontName="Calibri" ss:Size="11" ss:Bold="1" ss:Color="#0C2340"/>
   <Interior ss:Color="#EBF3FC" ss:Pattern="Solid"/>
   <Borders>
    <Border ss:Position="Top" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#0C2340"/>
    <Border ss:Position="Bottom" ss:LineStyle="Double" ss:Weight="3" ss:Color="#0C2340"/>
   </Borders>
  </Style>
  <Style ss:ID="TotalCurrency">
   <Font ss:FontName="Consolas" ss:Size="11" ss:Bold="1" ss:Color="#0C2340"/>
   <Interior ss:Color="#EBF3FC" ss:Pattern="Solid"/>
   <NumberFormat ss:Format="&quot;₹&quot;#,##0.00"/>
   <Borders>
    <Border ss:Position="Top" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#0C2340"/>
    <Border ss:Position="Bottom" ss:LineStyle="Double" ss:Weight="3" ss:Color="#0C2340"/>
   </Borders>
  </Style>
 </Styles>

 <!-- SHEET 1: OPTIMAL PORTFOLIO ALLOCATION -->
 <Worksheet ss:Name="1. Portfolio Allocation">
  <Table ss:DefaultColumnWidth="110">
   <Column ss:Width="90"/>
   <Column ss:Width="220"/>
   <Column ss:Width="170"/>
   <Column ss:Width="90"/>
   <Column ss:Width="90"/>
   <Column ss:Width="90"/>
   <Column ss:Width="120"/>
   <Column ss:Width="90"/>
   <Column ss:Width="80"/>

   <Row ss:Height="30">
    <Cell ss:MergeAcross="8" ss:StyleID="TitleStyle"><Data ss:Type="String">ETF OPTIMA — ${selectedStrat.name.toUpperCase()}</Data></Cell>
   </Row>
   <Row ss:Height="20">
    <Cell ss:MergeAcross="8" ss:StyleID="SubTitleStyle"><Data ss:Type="String">Capital: ₹${amount.toLocaleString('en-IN')} | Target Expected Return: ${(expR * 100).toFixed(2)}% p.a. | Volatility: ${(vol * 100).toFixed(2)}% | Sharpe: ${sharpeVal.toFixed(3)} | Hybrid Model (65% LT + 35% EWMA)</Data></Cell>
   </Row>
   <Row ss:Height="8"/>

   <Row ss:Height="24">
    <Cell ss:StyleID="HeaderStyle"><Data ss:Type="String">Ticker</Data></Cell>
    <Cell ss:StyleID="HeaderStyle"><Data ss:Type="String">Instrument Name</Data></Cell>
    <Cell ss:StyleID="HeaderStyle"><Data ss:Type="String">Asset Class</Data></Cell>
    <Cell ss:StyleID="HeaderStyle"><Data ss:Type="String">Target %</Data></Cell>
    <Cell ss:StyleID="HeaderStyle"><Data ss:Type="String">LTP (₹)</Data></Cell>
    <Cell ss:StyleID="HeaderStyle"><Data ss:Type="String">Whole Shares</Data></Cell>
    <Cell ss:StyleID="HeaderStyle"><Data ss:Type="String">Actual Invested</Data></Cell>
    <Cell ss:StyleID="HeaderStyle"><Data ss:Type="String">Div Yield</Data></Cell>
    <Cell ss:StyleID="HeaderStyle"><Data ss:Type="String">Beta (NSE)</Data></Cell>
   </Row>

   ${allocations.map((a, idx) => {
     const zebra = idx % 2 === 1;
     const textStyle = zebra ? 'ZebraText' : 'Default';
     const currStyle = zebra ? 'CurrencyZebra' : 'Currency';
     const pctStyle = zebra ? 'PercentZebra' : 'Percent';
     const intStyle = zebra ? 'IntegerZebra' : 'Integer';
     return `
   <Row ss:Height="20">
    <Cell ss:StyleID="${textStyle}"><Data ss:Type="String">${a.ticker}</Data></Cell>
    <Cell ss:StyleID="${textStyle}"><Data ss:Type="String">${a.fullName}</Data></Cell>
    <Cell ss:StyleID="${textStyle}"><Data ss:Type="String">${a.assetClass}</Data></Cell>
    <Cell ss:StyleID="${pctStyle}"><Data ss:Type="Number">${a.weightTarget}</Data></Cell>
    <Cell ss:StyleID="${currStyle}"><Data ss:Type="Number">${a.ltp}</Data></Cell>
    <Cell ss:StyleID="${intStyle}"><Data ss:Type="Number">${a.shares}</Data></Cell>
    <Cell ss:StyleID="${currStyle}"><Data ss:Type="Number">${a.invested}</Data></Cell>
    <Cell ss:StyleID="${pctStyle}"><Data ss:Type="Number">${a.divYield}</Data></Cell>
    <Cell ss:StyleID="${textStyle}"><Data ss:Type="Number">${a.beta}</Data></Cell>
   </Row>`;
   }).join('')}

   <Row ss:Height="22">
    <Cell ss:StyleID="TotalRow"><Data ss:Type="String">TOTAL ALLOCATED</Data></Cell>
    <Cell ss:StyleID="TotalRow"><Data ss:Type="String"></Data></Cell>
    <Cell ss:StyleID="TotalRow"><Data ss:Type="String"></Data></Cell>
    <Cell ss:StyleID="TotalRow"><Data ss:Type="String">100.00%</Data></Cell>
    <Cell ss:StyleID="TotalRow"><Data ss:Type="String"></Data></Cell>
    <Cell ss:StyleID="TotalRow"><Data ss:Type="Number">${allocations.reduce((sum, a) => sum + a.shares, 0)}</Data></Cell>
    <Cell ss:StyleID="TotalCurrency"><Data ss:Type="Number">${totalInvested}</Data></Cell>
    <Cell ss:StyleID="TotalRow"><Data ss:Type="String"></Data></Cell>
    <Cell ss:StyleID="TotalRow"><Data ss:Type="String"></Data></Cell>
   </Row>

   <Row ss:Height="20">
    <Cell ss:StyleID="BoldText"><Data ss:Type="String">CASH REMAINDER</Data></Cell>
    <Cell ss:MergeAcross="4" ss:StyleID="Default"><Data ss:Type="String">Unallocated cash retained in trading account due to whole-share integer boundary constraints</Data></Cell>
    <Cell ss:StyleID="CurrencyBold"><Data ss:Type="Number">${cashRemainder.toFixed(2)}</Data></Cell>
    <Cell ss:MergeAcross="1" ss:StyleID="Default"><Data ss:Type="String"></Data></Cell>
   </Row>
  </Table>
 </Worksheet>

 <!-- SHEET 2: 10-YEAR WEALTH COMPOUNDING -->
 <Worksheet ss:Name="2. 10-Year Compounding">
  <Table ss:DefaultColumnWidth="140">
   <Column ss:Width="80"/>
   <Column ss:Width="160"/>
   <Column ss:Width="150"/>
   <Column ss:Width="150"/>
   <Column ss:Width="150"/>
   <Column ss:Width="140"/>

   <Row ss:Height="30">
    <Cell ss:MergeAcross="5" ss:StyleID="TitleStyle"><Data ss:Type="String">10-YEAR WEALTH ACCUMULATION SCHEDULE</Data></Cell>
   </Row>
   <Row ss:Height="20">
    <Cell ss:MergeAcross="5" ss:StyleID="SubTitleStyle"><Data ss:Type="String">Projected compound growth based on MPT expected return (${(expR * 100).toFixed(2)}%) and volatility band (±${(vol * 100).toFixed(2)}%)</Data></Cell>
   </Row>
   <Row ss:Height="8"/>

   <Row ss:Height="24">
    <Cell ss:StyleID="HeaderStyle"><Data ss:Type="String">Year</Data></Cell>
    <Cell ss:StyleID="HeaderStyle"><Data ss:Type="String">Milestone</Data></Cell>
    <Cell ss:StyleID="HeaderStyle"><Data ss:Type="String">Expected Value (₹)</Data></Cell>
    <Cell ss:StyleID="HeaderGold"><Data ss:Type="String">Optimistic (+1σ) (₹)</Data></Cell>
    <Cell ss:StyleID="HeaderStyle"><Data ss:Type="String">Conservative (-1σ) (₹)</Data></Cell>
    <Cell ss:StyleID="HeaderStyle"><Data ss:Type="String">Annual Gain (₹)</Data></Cell>
   </Row>

   ${projections.map((p, idx) => {
     const zebra = idx % 2 === 1;
     const textStyle = zebra ? 'ZebraText' : 'Default';
     const currStyle = zebra ? 'CurrencyZebra' : 'Currency';
     return `
   <Row ss:Height="20">
    <Cell ss:StyleID="${textStyle}"><Data ss:Type="Number">${p.year}</Data></Cell>
    <Cell ss:StyleID="${textStyle}"><Data ss:Type="String">${p.label}</Data></Cell>
    <Cell ss:StyleID="${currStyle}"><Data ss:Type="Number">${p.expected.toFixed(2)}</Data></Cell>
    <Cell ss:StyleID="${currStyle}"><Data ss:Type="Number">${p.optimistic.toFixed(2)}</Data></Cell>
    <Cell ss:StyleID="${currStyle}"><Data ss:Type="Number">${p.conservative.toFixed(2)}</Data></Cell>
    <Cell ss:StyleID="${currStyle}"><Data ss:Type="Number">${p.annualGrowth.toFixed(2)}</Data></Cell>
   </Row>`;
   }).join('')}
  </Table>
 </Worksheet>

 <!-- SHEET 3: ANNUAL CASH FLOW & DIVIDENDS -->
 <Worksheet ss:Name="3. Dividend Cash Flows">
  <Table ss:DefaultColumnWidth="140">
   <Column ss:Width="80"/>
   <Column ss:Width="160"/>
   <Column ss:Width="160"/>
   <Column ss:Width="160"/>
   <Column ss:Width="160"/>

   <Row ss:Height="30">
    <Cell ss:MergeAcross="4" ss:StyleID="TitleStyle"><Data ss:Type="String">ESTIMATED ANNUAL CASH FLOWS &amp; DIVIDEND YIELDS</Data></Cell>
   </Row>
   <Row ss:Height="20">
    <Cell ss:MergeAcross="4" ss:StyleID="SubTitleStyle"><Data ss:Type="String">Projected cash inflows from sovereign bonds, cash equivalents, and corporate dividend yields</Data></Cell>
   </Row>
   <Row ss:Height="8"/>

   <Row ss:Height="24">
    <Cell ss:StyleID="HeaderStyle"><Data ss:Type="String">Year</Data></Cell>
    <Cell ss:StyleID="HeaderStyle"><Data ss:Type="String">Portfolio Value</Data></Cell>
    <Cell ss:StyleID="HeaderStyle"><Data ss:Type="String">Est. Dividend Yield</Data></Cell>
    <Cell ss:StyleID="HeaderStyle"><Data ss:Type="String">Annual Cash Flow (₹)</Data></Cell>
    <Cell ss:StyleID="HeaderStyle"><Data ss:Type="String">Monthly Passive Cash (₹)</Data></Cell>
   </Row>

   ${projections.filter(p => p.year > 0).map((p, idx) => {
     const zebra = idx % 2 === 1;
     const textStyle = zebra ? 'ZebraText' : 'Default';
     const currStyle = zebra ? 'CurrencyZebra' : 'Currency';
     return `
   <Row ss:Height="20">
    <Cell ss:StyleID="${textStyle}"><Data ss:Type="Number">${p.year}</Data></Cell>
    <Cell ss:StyleID="${currStyle}"><Data ss:Type="Number">${p.expected.toFixed(2)}</Data></Cell>
    <Cell ss:StyleID="${zebra ? 'PercentZebra' : 'Percent'}"><Data ss:Type="Number">${weightedDivYield.toFixed(4)}</Data></Cell>
    <Cell ss:StyleID="${currStyle}"><Data ss:Type="Number">${p.dividendIncome.toFixed(2)}</Data></Cell>
    <Cell ss:StyleID="${currStyle}"><Data ss:Type="Number">${(p.dividendIncome / 12).toFixed(2)}</Data></Cell>
   </Row>`;
   }).join('')}
  </Table>
 </Worksheet>
</Workbook>`;

  res.setHeader('Content-Type', 'application/vnd.ms-excel; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="Portfolio_Wealth_Model_${strategyKey}.xls"`);
  return res.status(200).send(xml);
}
