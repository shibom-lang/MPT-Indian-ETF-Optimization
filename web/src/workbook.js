import ExcelJS from 'exceljs';
import study from './validation.json' with {type:'json'};

export async function workbook(d) {
    const book = new ExcelJS.Workbook();
    const money = '"₹"#,##0.00', percent = '0.00%';
    const assets = d.model.asset_stats;
    function sheet(name, headers, values, formats = []) {
        const page = book.addWorksheet(name, {views:[{state:'frozen', ySplit:1}]});
        page.addRows([headers, ...values]);
        page.columns.forEach((col,i) => {
            col.width = Math.max(17, ...[headers,...values].map(row => typeof row[i] === 'string' ? row[i].length + 4 : 0));
        });
        page.eachRow((row,n) => {
            row.height = 21;
            row.eachCell((cell,i) => {
                cell.font = {name:'Calibri', bold:n===1, color:{argb:n===1?'FFFFFFFF':'FF0C2340'}};
                cell.fill = {type:'pattern', pattern:'solid', fgColor:{argb:n===1?'FF0C2340':n%2?'FFFFF1E5':'FFFFFBF8'}};
                if (n>1 && formats[i-1]) cell.numFmt = formats[i-1];
            });
        });
        return page;
    }
    const summary = sheet('Overview',['ETF Optima',d.title],[
        ['Capital (INR)',d.amount],['Invested',d.totalInvested],['Idle cash',d.cashRemainder],
        ['Basket annual estimate',d.annualRate],[d.source+' through',d.model.meta.end],
        ['Generated (UTC)',d.generated],['91-day T-bill rate',d.model.meta.rf/100],
        ['Rate source',d.model.meta.rf_source],['Scenario','Constant return on purchased units. No cash interest, fees or taxes.'],
        ['Risk','Estimates can change. Actual returns can be negative.']
    ]);
    for (const i of [2,3,4,5,8]) summary.getCell('B'+i).numFmt = [5,8].includes(i)?percent:money;
    sheet('Orders',['NSE ticker','Asset class','Target','Price','Whole units','Invested','Annual estimate','Yield assumption'],
        d.rows.map(a => {
            const item = assets.find(x => x.short===a.name);
            return [a.ticker,item.assetClass,a.pct,a.price,a.units,a.value,a.rate,item.divYield];
        }),[null,null,'0.0000%',money,'0',money,percent,percent]);
    const yieldRate = d.totalInvested ? d.rows.reduce((sum,a)=>sum+a.value*(assets.find(x=>x.short===a.name).divYield || 0),0)/d.totalInvested : 0;
    sheet('Scenario',['Year','Value incl. cash','Gain','Illustrative income on opening ETF value'],
        d.projections.map(({year,value,gain})=>[year,
            {formula:'Overview!B3*(1+Overview!B5)^A'+(year+2)+'+Overview!B4',result:value},
            {formula:'B'+(year+2)+'-Overview!B2',result:gain},
            year ? (d.projections[year-1].value-d.cashRemainder)*yieldRate : 0]),['0',money,money,money]);
    summary.addRow(['Income','Illustrative yields only. Income is not added again to the scenario.']);
    sheet('Model comparison',['Model targets','Annual return','Volatility','Sharpe','Max drawdown','Daily CVaR 95%'],
        Object.values(d.model.portfolios).map(({name,metrics:m})=>[name,m.return/100,m.vol/100,m.sharpe,m.max_dd/100,m.cvar_95/100]),
        [null,percent,percent,'0.0000',percent,percent]);
    sheet('ETF assumptions',['ETF','History source','Long term','Recent','Blended','Volatility','Max drawdown'],
        assets.map(a=>[a.id,d.model.historySources?.[a.short] || a.id,a.lt_return/100,a.ewma_return/100,a.ann_return/100,a.ann_vol/100,a.max_dd/100]),
        [null,null,percent,percent,percent,percent,percent]);
    const rules = {sharpe:'Max Sharpe', minvol:'Minimum Volatility', equal:'Equal Weight'};
    summary.addRows([
        ['Historical study through',study.asOf],
        ['Holding tests','INR 100,000, fractional units, no rebalancing. Gains include modeled costs and taxes.'],
        ['Sample limits','Starts overlap. Pharma was ineligible for five-year starts. Mid150 uses a proxy.'],
        ['Stress tests','Returns before fees and tax using weights estimated before each event.']
    ]);
    summary.getColumn(2).width = 96;
    sheet('Holding tests',['Strategy','Years','Starts','Median gain','Worst gain','Losing starts','Worst drawdown'],
        Object.entries(study.holds).flatMap(([years,group])=>Object.entries(rules).map(([key,name])=>{
            const row=group[key];
            return [name,Number(years),row.count,row.median,row.worst,row.losses,row.drawdown];
        })),[null,'0','0',percent,percent,'0',percent]);
    sheet('Stress tests',['Event window',...Object.values(rules)],
        Object.entries(study.events).map(([dates,row])=>[dates,...Object.keys(rules).map(k=>row[k])]),
        [null,percent,percent,percent]);
    return book.xlsx.writeBuffer();
}
