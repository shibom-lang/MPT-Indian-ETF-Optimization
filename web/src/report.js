import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import study from './validation.json' with {type:'json'};

const navy=rgb(.05,.14,.25), teal=rgb(.01,.37,.34), red=rgb(.57,.07,.23);
const paper=rgb(1,1,1), tint=rgb(.925,.95,.955);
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
        text('ETF OPTIMA',40,786,13,bold);
        text('INDIAN ETF RESEARCH',142,786,9,regular,teal);
        text('NSE   /   PORTFOLIO RESEARCH      '+String(doc.getPageCount()).padStart(2,'0'),555,786,10,bold,teal,320,true);
        rect(40,765,515,1.4,navy);
        text(title,40,715,26,bold);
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
        'Pages 9 and 10 use dated historical studies. They do not forecast the selected basket.',
        'Pages 11 to 14 cover the formulas, simulation, historical replay and glossary.']);
    start('Whole-share allocation','Target weights are applied before rounding down to whole units. All amounts are in INR.');
    table(652,['Ticker','Target','Price','Units','Invested','Actual'],d.rows.map(a=>[
        a.ticker,pct(100*a.pct),money(a.price),a.units,money(a.value),pct(100*a.value/d.amount)
    ]),[127,65,77,60,112,74],32);
    text('Actual allocation including cash',40,245,12,bold);
    let offset=40;
    [...d.rows.map(a=>a.value),d.cashRemainder].forEach((value,i)=>{
        const width=515*value/d.amount;
        rect(offset,218,width,14,i===d.rows.length?tint:[navy,teal,rgb(.73,.49,.1),red,rgb(.34,.48,.57)][i%5]);
        offset+=width;
    });
    text('Segments follow the table order. The pale segment represents cash.',40,200,9);
    note(165,'Reconciliation',['Invested INR '+money(d.totalInvested)+'   +   cash INR '+money(d.cashRemainder)+'   =   INR '+money(d.amount),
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
            const strength=Math.min(1,Math.abs(v));
            const hue=v<0?red:teal;
            const shade=rgb(...[hue.red,hue.green,hue.blue].map(channel=>1-strength*(1-channel)));
            rect(x,y,cell-1,cell-1,shade);
            text(v.toFixed(2),x+cell/2-10,y+cell/2-3,9,regular,strength>.65?paper:navy);
        });
    });
    note(150,'Reading the grid',['Column numbers match the rows. Teal is positive, red is negative. Darker shades are stronger.',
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
        'Losses count negative outcomes. Drawdown measures the largest decline before exit charges.',
        'Funds needed 253 earlier quotes. Pharma was ineligible at all five-year starts.',
        'These results cannot validate a five-year allocation to Pharma. Mid150 uses proxy history.']);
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
    start('How the model chooses weights','Modern Portfolio Theory   /   Method used by the web calculator');
    note(646,'1    Estimate returns on comparable dates',[
        'Daily return = (adjusted close today / previous close) - 1. A missing endpoint removes that return.',
        'A pair enters covariance only when both ETFs have returns for the same adjacent market sessions.',
        'The long-term estimate is 252 times the arithmetic mean of daily returns. It is not a realized CAGR.',
        'Recent observations receive weights proportional to 2^(-age / half-life), rescaled to sum to one.'
    ]);
    const example=assets.find(a=>a.short===d.rows[0].name);
    rect(40,467,515,74,tint);
    text('Annual return estimate for '+example.short,52,517,11,bold);
    text('65% x '+pct(example.lt_return)+' long term   +   35% x '+pct(example.ewma_return)+' recent   =   approx. '+pct(example.ann_return),52,489,13,bold,teal,490);
    note(438,'2    Estimate joint risk',[
        'The return half-life is 126 observations. Covariance uses 63 paired observations per half-life.',
        'For weights q and weighted means X and Y, recent annual covariance is',
        '252 x sum[q x (x - X) x (y - Y)] / (1 - sum[q squared]).',
        'Long-term covariance keeps each variance and multiplies off-diagonal entries by 0.85.',
        'The engine combines 65% of that matrix with 35% recent covariance, then floors eigenvalues at 1e-8.'
    ]);
    note(295,'3    Optimize within the investment limits',[
        'Let w be the weights, m the annual return estimates and S the annual covariance matrix.',
        'Portfolio return R = sum(w_i x m_i). Variance V = sum over i and j of w_i x S_ij x w_j.',
        'Min Volatility minimizes V. Max Sharpe maximizes (R - T-bill rate) / sqrt(V).',
        'Both require sum(w) = 1 and 0 <= w_i <= 0.45. Equal Weight assigns 1 / eligible ETF count.',
        'The web solver tries several starting points. It projects each gradient step back inside the limits.',
        'It removes weights below 0.01% only if the remaining ETFs can still hold 100% under the cap.',
        'The 45% ceiling limits concentration. It does not identify which ETF will perform best.'
    ]);
    note(128,'4    Convert targets to units',[
        'Units = floor(capital x weight / price). Cash = capital - sum(units x price).',
        'The projection uses purchased values as weights and leaves the remaining cash unchanged.'
    ]);

    const colours=[teal,red,navy,rgb(.68,.45,.10)];
    function line(x,y,X,Y,color=navy,thickness=1) {
        page.drawLine({start:{x,y},end:{x:X,y:Y},color,thickness});
    }
    function axes(bottom,height,low,high,unit) {
        const pad=Math.max((high-low)*.06,.01);
        const y=v=>bottom+height*(v-low+pad)/(high-low+2*pad);
        for(let i=0;i<=4;i++){
            const v=low+(high-low)*i/4;
            line(85,y(v),548,y(v),tint,1.3);
            text(v.toFixed(1)+unit,78,y(v)-3,9,regular,navy,40,true);
        }
        return y;
    }
    function legend(names,y){
        names.forEach((name,i)=>{
            const x=42+i*130;
            rect(x,y,9,9,colours[i]);
            text(name,x+14,y,10,bold,navy,110);
        });
    }
    const mc=m.monte_carlo;
    start('Risk and return','Monte Carlo comparison   /   '+mc.vols.length.toLocaleString('en-US')+' sampled portfolios');
    legend(strategies.map(s=>s.name),642);
    text('Estimated annual return',40,605,10,bold);
    const maxX=Math.max(.01,...mc.vols,...strategies.map(s=>s.metrics.vol))*1.04;
    const x=v=>85+463*v/maxX;
    const rf=m.meta.rf_raw ?? m.meta.rf;
    const returns=[...mc.returns,rf,...strategies.map(s=>s.metrics.return)];
    const y=axes(355,233,Math.min(...returns),Math.max(...returns),'%');
    for(let i=0;i<=5;i++){
        const v=maxX*i/5;
        text(pct(v),x(v)-13,338,9);
    }
    text('Annual volatility',273,316,10,bold);
    mc.vols.forEach((v,i)=>rect(x(v)-.9,y(mc.returns[i])-.9,1.8,1.8,rgb(.54,.62,.68)));
    const optimum=m.portfolios.maxsharpe.metrics;
    line(x(0),y(rf),x(optimum.vol),y(optimum.return),teal,1.5);
    strategies.forEach(({metrics:a},i)=>page.drawCircle({x:x(a.vol),y:y(a.return),size:4.5,color:colours[i]}));
    const sorted=[...mc.sharpes].sort((a,b)=>a-b);
    const quantile=q=>sorted[Math.floor(q*(sorted.length-1))].toFixed(4);
    table(288,['Sample Sharpe ratios','5th percentile','Median','95th percentile','Highest'],
        [['Projected draws',quantile(.05),quantile(.5),quantile(.95),quantile(1)]],[135,105,85,105,85]);
    note(201,'Efficient frontier and capital allocation line',[
        'The efficient frontier is the highest attainable return at each risk level. Grey points sample the region.',
        'The engine draws Dirichlet(1) weights and projects them onto the capped simplex. This changes their',
        'distribution. The samples neither trace an exact frontier nor simulate future returns.',
        'The teal line connects the T-bill rate and the modeled Max Sharpe portfolio. Its slope is the Sharpe ratio.',
        'It illustrates combinations with a risk-free holding. No borrowing or leverage is assumed.'
    ]);

    start('Historical growth and losses','Replay of current model weights   /   '+m.dates[0]+' to '+m.dates.at(-1));
    const keys=['maxsharpe','minvol','equal'];
    const names=keys.map(k=>m.portfolios[k].name);
    if (m.growth.NiftyBees) {keys.push('NiftyBees');names.push('Nifty BeES');}
    legend(names,644);
    function plot(history,bottom,unit) {
        const values=history.flat().filter(Number.isFinite);
        const y=axes(bottom,167,Math.min(...values),Math.max(...values),unit);
        const x=i=>85+463*i/(m.dates.length-1);
        history.forEach((series,j)=>{
            // Keep the minimum and maximum of each display interval, in time order.
            const stride=Math.ceil(series.length/400);
            let last=null;
            for(let i=0;i<series.length;i+=stride) {
                const part=series.slice(i,i+stride);
                if (!part.every(Number.isFinite)) {last=null;continue;}
                const a=i+part.indexOf(Math.min(...part)), b=i+part.indexOf(Math.max(...part));
                for (const k of new Set([i,Math.min(a,b),Math.max(a,b),i+part.length-1])) {
                    if (last!==null) line(x(last),y(series[last]),x(k),y(series[k]),colours[j],.85);
                    last=k;
                }
            }
        });
        for(let i=0;i<=4;i++){
            const j=Math.round((m.dates.length-1)*i/4);
            text(m.dates[j].slice(0,7),x(j)-15,bottom-15,9);
        }
    }
    text('Value of INR 100',40,610,13,bold);
    plot(keys.map(k=>m.growth[k]),426,'');
    text('Decline from the previous peak',40,367,13,bold);
    plot(keys.slice(0,3).map(k=>m.drawdown[k]),187,'%');
    note(136,'How to read this replay',[
        'The three strategies reuse today\'s model targets and rebalance daily across available returns.',
        'Days with no active weight earn zero. The Nifty BeES growth line, when available, tracks the ETF.',
        'This replay uses hindsight and excludes costs. Page 9 estimates weights at each historical start.'
    ]);

    start('Risk measures and glossary','Current model targets   /   Historical risk uses the replay on page 13');
    table(650,['Model','Sortino','Calmar proxy','Daily VaR 95%','Daily CVaR 95%'],
        strategies.map(({name,metrics:a})=>[name,a.sortino.toFixed(3),a.calmar.toFixed(3),pct(a.var_95),pct(a.cvar_95)]),
        [128,75,99,103,110],32);
    note(480,'Excess return, volatility and downside risk',[
        'Excess return is the modeled annual return minus the annual T-bill rate. It does not measure alpha.',
        'Volatility is the square root of portfolio variance. It includes gains and losses.',
        'Sharpe divides excess return by volatility. Sortino divides it by downside deviation instead.',
        'Downside deviation = sqrt(252 x mean(min(daily return, 0) squared)), using all replay days.'
    ]);
    note(346,'Drawdown and tail returns',[
        'Drawdown = current value / highest value so far - 1. Maximum drawdown is the lowest such value.',
        'The Calmar proxy divides modeled annual return by the absolute maximum drawdown.',
        'Daily VaR here is a signed return. Sort N returns from low to high and take position floor(0.05 x N) + 1.',
        'CVaR averages returns through that position. A larger loss can occur on an individual day.'
    ]);
    note(213,'Scope and limitations',[
        'This report explains an educational model. It does not recommend buying or selling any ETF.',
        'The projections assume a fixed rate. Actual results depend on changing prices, execution, spreads,',
        'tracking error, taxes and investment timing. Historical performance cannot guarantee future returns.',
        'The web solver and the separate Python research solver can differ on small allocations.'
    ]);
    return doc.save();
}
