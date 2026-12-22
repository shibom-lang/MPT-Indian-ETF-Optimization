import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import study from './validation.json' with {type:'json'};

const navy=rgb(.05,.14,.25), teal=rgb(.01,.37,.34), red=rgb(.57,.07,.23);
const paper=rgb(1,.968,.933), tint=rgb(.975,.91,.85);
const money=x=>x.toLocaleString('en-IN',{minimumFractionDigits:2,maximumFractionDigits:2});
const pct=x=>x.toFixed(2)+'%';
const clean=s=>String(s).replace(/[^ -~]/g,' ');

export async function portfolioPDF(d) {
    const doc=await PDFDocument.create();
    const regular=await doc.embedFont(StandardFonts.Helvetica);
    const bold=await doc.embedFont(StandardFonts.HelveticaBold);
    const serif=await doc.embedFont(StandardFonts.TimesRomanBold);
    const m=d.model, assets=m.asset_stats, strategies=Object.values(m.portfolios);
    doc.setTitle('ETF Optima | '+d.title+' | '+m.meta.end);
    let page;
    function text(s,x,y,size=11,font=regular,color=navy,width=515,right=false) {
        const value=clean(s);
        const w=font.widthOfTextAtSize(value,size);
        if (w>width) size*=width/w;
        page.drawText(value,{x:right?x-font.widthOfTextAtSize(value,size):x,y,size,font,color});
    }
    function rect(x,y,width,height,color) { page.drawRectangle({x,y,width,height,color}); }
    function start(title,subtitle) {
        page=doc.addPage([595,842]);
        rect(0,0,595,842,paper);
        text('ETF Optima',40,783,24,serif);
        text('NSE   /   PORTFOLIO RESEARCH      '+String(doc.getPageCount()).padStart(2,'0'),555,786,10,bold,teal,320,true);
        rect(40,765,515,1.4,navy);
        text(title,40,715,30,serif);
        text(subtitle,40,688,11,regular,teal);
        rect(40,55,515,1,navy);
        text(d.title+'   /   INR '+money(d.amount),40,34,9,bold,navy,262);
        text(d.source+' through '+m.meta.end,555,34,9,regular,navy,242,true);
    }
    function table(y,columns,rows,widths,height=29) {
        [columns,...rows].forEach((row,i)=>{
            const bottom=y-(i+1)*height;
            rect(40,bottom,515,height,!i?navy:i%2?tint:paper);
            let x=40;
            row.forEach((v,j)=>{
                const w=widths[j];
                text(v,x+(j?w-7:7),bottom+height/2-4,10,!i||!j?bold:regular,!i?paper:navy,w-14,j>0);
                x+=w;
            });
        });
    }
    function note(y,title,lines) {
        text(title,40,y,16,serif,teal);
        lines.forEach((s,i)=>text(s,40,y-23-i*17,10.5));
    }
    start(d.title,'Portfolio snapshot   /   Generated '+d.generated.slice(0,16).replace('T',' ')+' UTC');
    text('Investment capital',40,630,12,bold);
    text('INR '+money(d.amount),40,584,36,serif,teal);
    rect(40,556,515,9,tint);
    rect(40,556,515*d.totalInvested/d.amount,9,teal);
    table(531,['Capital breakdown','INR','Share'],[
        ['Whole ETF units',money(d.totalInvested),pct(100*d.totalInvested/d.amount)],
        ['Uninvested cash',money(d.cashRemainder),pct(100*d.cashRemainder/d.amount)]
    ],[235,155,125],36);
    note(370,'What the calculation uses',[
        'Model history from '+m.meta.start+' through '+m.meta.end+'. Individual ETFs can have shorter histories.',
        '91-day T-bill benchmark   '+pct(m.meta.rf)+'   /   '+m.meta.rf_source,
        'The annual estimate for the purchased units is '+pct(100*d.annualRate)+'. Idle cash earns zero.',
        'Prices are a snapshot. Actual fills, charges and future market returns will differ.'
    ]);
    note(209,'Reading the report',['Pages 2 and 3 use your selected weights and capital. Pages 4 to 8 describe the market model.',
        'Pages 9 and 10 use dated historical studies. They do not forecast the selected basket.']);
    start('Whole-share allocation','Target weights are applied before rounding down to whole units. All amounts are in INR.');
    table(652,['Ticker','Target','Price','Units','Invested','Actual'],d.rows.map(a=>[
        a.ticker,pct(100*a.pct),money(a.price),a.units,money(a.value),pct(100*a.value/d.amount)
    ]),[127,65,77,60,112,74],32);
    note(224,'Reconciliation',['Invested INR '+money(d.totalInvested)+'   +   cash INR '+money(d.cashRemainder)+'   =   INR '+money(d.amount),
        'A zero unit count means the target amount could not purchase one whole unit.',
        'Displayed percentages are rounded. Calculations use the underlying weights.']);
    start('Capital over time','Constant annual return assumption of '+pct(100*d.annualRate)+' on purchased units, before fees and taxes.');
    table(659,['Year','Portfolio value (INR)','Gain (INR)','Cumulative'],d.projections.map(a=>[
        a.year,money(a.value),money(a.gain),pct(100*a.gain/d.amount)
    ]),[65,180,150,120],26);
    note(172,'Scenario formula',['Invested amount x (1 + annual estimate) raised to the number of years, plus idle cash.',
        'The estimate weights each ETF by the value of its purchased units. Losses are possible.']);
    start('Three portfolio rules','Current model targets before whole-share rounding. Saved portfolios can differ.');
    table(650,['Strategy','Return','Volatility','Sharpe','Drawdown','CVaR'],strategies.map(({name,metrics:a})=>[
        name,pct(a.return),pct(a.vol),a.sharpe.toFixed(4),pct(a.max_dd),pct(a.cvar_95)
    ]),[131,74,80,69,85,76],38);
    note(449,'Max Sharpe',['Maximizes estimated excess return divided by portfolio volatility. A 45% limit applies per ETF.',
        'The optimizer evaluates how holdings move together. The largest weight can change.']);
    note(335,'Minimum volatility',['Minimizes estimated portfolio variance with the same limit. Capital can still decline.']);
    note(244,'Equal weight',['Divides capital evenly among eligible ETFs. Equal weights can contribute unequal amounts of risk.']);
    note(146,'Risk measures',['Returns and volatility are annual estimates. Drawdown uses a historical replay of current weights.',
        'Daily CVaR summarizes average returns in the lower 5% tail of the replay.']);
    start('Allocation comparison','Percent of capital in each ETF under current model targets.');
    table(652,['ETF',...strategies.map(s=>s.name)],assets.map(a=>[a.short,...strategies.map(s=>pct(s.weights[a.short]))]),[125,130,130,130],33);
    note(210,'Concentration test',strategies.map(s=>{
        const [ticker,w]=Object.entries(s.weights).sort((a,b)=>b[1]-a[1])[0];
        return s.name+'    /    If '+ticker+' falls 20% and the rest stay flat, portfolio change is '+pct(-.2*w)+'.';
    }));
    start('Return estimates','Annual estimates blend 65% long-term history and 35% recent exponentially weighted returns.');
    table(650,['ETF','Long term','Recent','Blended','Volatility'],assets.map(a=>[
        a.short,pct(a.lt_return),pct(a.ewma_return),pct(a.ann_return),pct(a.ann_vol)
    ]),[123,102,95,95,100],33);
    note(205,'How to interpret the estimates',['Recent returns have a 126-session half-life. Recent covariance uses a 63-session half-life.',
        'The model reduces long-term off-diagonal covariances by 15% before blending.',
        'These are estimates from available observations. A high estimate can reverse.']);
    start('Risk and market coverage','Available history varies by ETF. Extreme daily moves refer to observed returns.');
    table(652,['ETF','History source','Worst day','Best day','Drawdown'],assets.map(a=>[
        a.short,m.historySources?.[a.short] || a.id,pct(a.worst_day),pct(a.best_day),pct(a.max_dd)
    ]),[110,150,85,80,90],33);
    note(208,'History sources',['A source differing from the traded symbol indicates a proxy. Missing dates can reduce sample size.',
        'Maximum drawdown is the largest observed decline from a prior peak. Larger losses are possible.']);
    start('ETF correlations','Historical daily return correlations on overlapping observations.');
    const {labels,matrix}=m.correlation;
    const cell=425/labels.length;
    labels.forEach((name,i)=>{
        text(i+1,130+i*cell+cell/2-4,633,10,bold);
        const y=620-(i+1)*cell;
        text((i+1)+'  '+name,40,y+cell/2-3,9,bold,navy,86);
        matrix[i].forEach((v,j)=>{
            const x=130+j*cell;
            rect(x,y,cell-1,cell-1,v<0?red:v>.5?teal:tint);
            text(v.toFixed(2),x+cell/2-10,y+cell/2-3,9,regular,v<0||v>.5?paper:navy);
        });
    });
    note(150,'Reading the grid',['Column numbers match the rows. Green exceeds 0.50, red is negative. Correlations can change.',
        'Zero can also indicate insufficient paired observations.']);
    start('Historical holding tests','Study through '+study.asOf+'   /   Rolling starts with fractional units and no rebalancing.');
    const rules=[['sharpe','Max Sharpe'],['minvol','Min Volatility'],['equal','Equal Weight']];
    table(644,['Rule','Years','Starts','Median','Worst','Losses','Drawdown'],
        Object.entries(study.holds).flatMap(([year,group])=>rules.map(([k,name])=>{
            const a=group[k];return [name,year,a.count,pct(a.median*100),pct(a.worst*100),a.losses,pct(a.drawdown*100)];
        })),[107,48,51,80,76,62,91],33);
    note(260,'Study assumptions',['Weights were estimated at each start with the then-eligible ETFs. Overlapping periods share data.',
        'Median and worst refer to cumulative gains after estimated costs and illustrative taxes on INR 100,000.',
        'The study assumes 0.05% execution cost per side, estimated fees and simplified taxes.',
        'Losses count negative outcomes. Drawdown measures the largest decline before exit charges.']);
    start('Market stress tests','Historical changes before costs and taxes   /   Study through '+study.asOf);
    table(650,['Event window',...rules.map(r=>r[1])],Object.entries(study.events).map(([dates,values])=>[
        dates,...rules.map(([k])=>pct(values[k]*100))
    ]),[185,110,110,110],40);
    note(399,'What changes in a different market',['These windows use the strategy at the historical start. Present holdings may have different exposures.',
        'A change in interest rates, sector leadership or cross-asset correlations can reverse past rankings.']);
    note(280,'What remains uncertain',['The holding tests reuse some trading dates and have limited independent five-year observations.',
        'Estimation error, timing, execution and taxes can change realized results.',
        'The 65/35 blend and 45% cap are model choices. The simulations do not establish an optimal rule.']);
    note(151,'Data and generation',['NSE-listed ETF prices via Yahoo Finance. Benchmark source is listed on page 1.',
        'Generated by ETF Optima on '+d.generated.slice(0,10)+' from the calculator selection.']);
    return doc.save();
}
