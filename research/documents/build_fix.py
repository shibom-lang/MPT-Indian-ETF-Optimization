from reportlab.pdfgen.canvas import Canvas
from reportlab.lib.utils import simpleSplit
from pathlib import Path
import pandas as pd
out=Path(__file__).resolve().parents[1]/'results'
# This generator preserves the 13 December study. Keep it separate from the current guide.
(out.parent/'output').mkdir(exist_ok=True)
c=Canvas(str(out.parent/'output'/'fix-2026-12-13-replay.pdf'),pagesize=(595,842))
c.setTitle('ETF Optima | Mathematical fixes and validation')
ink='#142D45';teal='#00685F'
def line(x,y,s,size=11,font='Helvetica',color=ink):
    c.setFont(font,size);c.setFillColor(color);c.drawString(x,y,s)
def page(n,title,subtitle):
    global y
    if n>1:c.showPage()
    line(44,797,'ETF OPTIMA    /    RESEARCH NOTES                                     13 DEC 2026',10,'Helvetica-Bold',teal)
    line(44,744,title,25,'Times-Bold')
    line(44,715,subtitle,11,'Helvetica-Oblique')
    line(44,30,'INDIAN ETF STUDY     /     HISTORICAL SIMULATION                                       %02d   /   11'%n,9,'Helvetica-Bold',teal)
    y=680
def para(s):
    global y
    for t in simpleSplit(s,'Helvetica',11,502):
        line(44,y,t);y-=16
    y-=11
    assert y>35,y
def head(s):
    global y
    line(44,y,s,14,'Helvetica-Bold',teal);y-=23
def table(data,widths):
    global y
    for i,row in enumerate(data):
        c.setFillColor(ink if not i else ('#E5F1EE' if i%2 else '#F2F5F8'));c.rect(44,y-7,507,23,fill=1,stroke=0)
        x=51
        for t,w in zip(row,widths):
            assert c.stringWidth(t,'Helvetica-Bold',9.5)<w-4,t
            line(x,y,t,9.5,'Helvetica-Bold' if not i else 'Helvetica','white' if not i else ink);x+=w
        y-=23
    y-=14
pct=lambda v:f'{v:.2%}'
d=pd.read_csv(out/'holdings.csv').query('recent==.35 and cap==.45')
b=d[d.spread==.0005]
names={'equal':'Equal Weight','sharpe':'Max Sharpe','minvol':'Minimum Vol.'}
page(1,'What changed in ETF Optima','Decision record   /   11 funds in the current universe   /   2019 through 11 December 2026')
head('Keep the existing settings provisionally')
para('The new tests do not support changing both optimized strategies to a lower cap. The 25% alternative reduced later Max Sharpe median growth. Minimum Volatility gained more but had deeper declines. No setting has proved optimal. The website allocation rules remain unchanged.')
head('Five-year outcomes for Rs 100,000')
table([['Strategy','Starts','Median gain','Worst gain','Worst drawdown']]+[[names[k],str(len(g)),pct(g.after_tax.median()),pct(g.after_tax.min()),pct(g.drawdown.min())] for k,g in b[b.years==5].groupby('model')],[120,55,100,90,142])
para('Gains are cumulative after estimated trading costs and the illustrative tax scenario. Drawdown measures the largest interim fall before exit charges. Seven quarterly starts overlap heavily. Similar median growth hides large differences in the weakest outcomes.')
head('Corrections already made')
para('Split-related price errors inflated Equal Weight to roughly 104% annually. The earlier corrected snapshot was about 12%. The repair checks recorded split ratios and temporary price-scale reversals. Genuine large moves remain in the series.')
para('Projection and cleanup now respect the allocation ceiling. Both version-two notebooks call the Python statistics engine. Python and JavaScript use the same weighted covariance rule. Full output parity on every missing-date pattern remains unverified.')
para('Chart fixes use available dates and actual ETF series. The calculator distinguishes constant-return scenarios from realized performance. This research reruns historical decisions instead of applying current weights to past prices.')
page(2,'How the engine calculates risk','Time-series model   /   exponentially weighted moving averages (EWMA)')
head('1    Returns and time weights')
para('Daily simple return r(t) = P(t) / P(t-1) - 1. A cumulative index starts at 100 and multiplies by 1 + r each day. A final index of 246 means a 146% gain. CAGR = (ending value / starting value)^(1 / years) - 1.')
para('For observation age k and half-life H, set q(k) = 2^(-k/H) divided by the sum of all such weights. The annual mean estimate is 252 x [0.65 x mean(r) + 0.35 x sum(q r)], with H = 126 trading observations. Recent days also enter the full mean. These are overlapping signals.')
head('2    Covariance and volatility')
para('For each observed pair, compute weighted means mx and my. Recent covariance = 252 x sum[q (x - mx)(y - my)] / [1 - sum(q squared)], with H = 63. The study uses at least 30 overlapping returns per pair. A missing pair estimate becomes zero before matrix repair.')
para('Let C be annual sample covariance. Long-term estimate L = 0.85 C + 0.15 diag(C). Combine 0.65 L + 0.35 recent covariance. Symmetrize and floor eigenvalues at 0.00000001 so the portfolio variance remains nonnegative. The shrinkage amount is fixed.')
head('3    Three allocation rules')
para('Return = sum(w_i x mu_i). Variance = sum over i,j of w_i x w_j x covariance(i,j). Volatility is its square root. Max Sharpe maximizes (return - annual T-bill yield) / volatility. Minimum Volatility minimizes volatility. Equal Weight sets every eligible weight to 1/n.')
para('Optimized weights sum to 1 and lie between zero and 0.45. A feasible cap c requires n x c >= 1. The capped projection uses w_i = min(c, max(0, v_i - shift)), solving for a total of 1. Dropping 0.00027 and rescaling 0.45 / 0.99973 gives 45.012%, which explains the old breach.')
page(3,'What a buyer would have seen','Quarterly starts   /   fixed units after purchase   /   portfolio gains in percent')
table([['Hold','Strategy','Starts','Gross','After costs','After tax','Worst net*']]+[[str(h)+' yr',names[k],str(len(g)),pct(g.gross.median()),pct(g.net.median()),pct(g.after_tax.median()),pct(g.after_tax.min())] for (h,k),g in b.groupby(['years','model'])],[42,98,48,72,82,76,89])
para('* Lowest after-tax cumulative gain. Each column summarizes its own distribution. A positive final gain can include a substantial interim loss.')
head('How the test avoids using later prices')
para('Each quarter uses prices strictly before the decision and the latest earlier available RBI auction yield. Funds need 253 observed prices and a quote on the last history row. This research screen is stricter than the website. We enter at the first common close and exit at the last common close on or before the anniversary. Missing rows inside the holding interval are omitted.')
para('For buy-and-hold, V(t) = sum of initial invested amounts times P_i(t)/P_i(entry). Weight drift is allowed. Drawdown = V(t) / running peak - 1. These outcomes differ from a chart that rebalances daily.')
head('History matters')
para('Mid150 uses proxy history. Silver, Mid150 and G-Sec lack full five-year records. Pharma begins in July 2021 and misses the five-year starts under the one-year training screen. The table cannot validate today’s Pharma weight over five years. The present fund list also introduces selection bias.')
page(4,'Would a lower cap have helped?','Retrospective split   /   selection before January 2023   /   later evaluation')
head('Choose once, then freeze the settings')
para('The candidates used recent weight / cap pairs of 35/45, 20/35, 35/25, 50/45 and 0/45 percent. We ranked them by median after-tax one-year gain for holdings exited before 2023. Both strategies selected 35/25. This return-only criterion can conflict with a low-risk objective.')
g=pd.read_csv(out/'holdout.csv')
table([['Strategy','Years','Starts','25% gain','45% gain','25% DD','45% DD']]+[[names[r.model],str(r.years),str(r.count)]+[pct(x) for x in [r.selected,r.baseline,r.selected_dd,r.baseline_dd]] for r in g.itertuples()],[104,45,48,78,78,76,78])
para('Gains are medians and DD is the worst drawdown. Later starts are from 2023 onward. Four three-year starts share most of their history. A five-year hold beginning in 2023 ends in 2028. Previously inspected prices cannot provide a fully independent blind test.')
head('Machine learning experiment')
f=pd.read_csv(out/'forecasts.csv')
para('A Ridge regression fits standardized 21-, 63- and 126-session trailing returns and 63-session volatility. It minimizes squared prediction errors plus 10 times the sum of squared coefficients. Each quarter it refits on completed 21-session labels from eligible funds, sampled every 21 observations.')
para(f'Across {len(f)} fund-date forecasts, mean absolute error was {pct((f.ridge-f.actual).abs().mean())} for Ridge versus {pct((f.hybrid-f.actual).abs().mean())} for the hybrid mean scaled by 21/252. Scoring uses 21 common market observations. Forecasts are correlated. The experimental model stays outside production.')
para('The separate ML project was unavailable. This experiment tests a simple baseline only. A future prospective test should timestamp each forecast before prices arrive and retain all failed forecasts.')
page(5,'When market leadership reverses','Stress tests   /   historical windows and hypothetical extreme moves')
head('Historical event returns before costs')
e=pd.read_csv(out/'events.csv').pivot(index='start',columns='model',values='gross')
table([['Window','Max Sharpe','Minimum Vol.','Equal Weight']]+[[label]+[pct(r[k]) for k in ['sharpe','minvol','equal']] for label,(_,r) in zip(['19 Feb - 24 Mar 2020','Apr - Dec 2020','3 Jan - 30 Dec 2022','22 - 26 Jul 2024'],e.iterrows())],[174,104,115,114])
para('Each event starts with a fresh portfolio using earlier data. The COVID sell-off, recovery, 2022 and July 2024 periods were selected retrospectively. These results measure endpoint returns over different lengths. They do not establish what caused the moves.')
head('Every eligible ETF against every other ETF')
z=pd.read_csv(out/'reversals.csv')
para('At each quarterly decision, one asset loses 30%, a second gains 20%, and all others stay flat. Reverse the roles and repeat. Portfolio impact = -0.30 x loser weight + 0.20 x winner weight. A 45% loser and a 10% winner produce an 11.5% loss. Reversing the roles gives a 6% gain.')
table([['Strategy','Cases','Worst impact','Best impact']]+[[names[k],str(len(g)),pct(g.impact.min()),pct(g.impact.max())] for k,g in z.groupby('model')],[145,90,135,137])
para('These are joint shocks with no assigned probability. The smaller Equal Weight movement follows from the two opposing shocks. All funds could also fall together. A uniform 30% loss across all holdings reduces every fully invested portfolio by 30%.')
head('Why the cap still matters')
para('A single 20% fall at a 45% starting weight costs 9% if everything else is flat. A 25% starting weight costs 5%. An ETF cap cannot limit aggregate exposure to overlapping stocks or sectors, and market drift can raise weights after purchase.')
page(6,'Trading costs, tax and evidence','Assumptions   /   Indian resident illustration   /   reproducibility')
head('Transaction-level estimates')
para('Start with Rs 100,000 and fractional adjusted-price units. Assume zero brokerage, 1.5 basis points of purchase stamp duty, 0.4 bp per side for combined fees, 0.1 bp sale STT for domestic equity ETFs and Rs 15.34 per sold fund. Add 5 or 20 bp per side for execution. One bp = 0.01%. Actual fees vary.')
para('Invested amount = capital x weight / (1 + buy rate). Deduct proportional sale fees and per-fund charges on exit. No interest on cash or whole-unit rounding is modeled. The fee assumptions are held constant across years.')
head('Illustrative tax scenario')
para('Assume a 30% slab, 4% cess and no surcharge. Domestic equity gains held over one year use 12.5% above an unused Rs 125,000 exemption, otherwise 20%. Gold, silver and Nasdaq use 12.5% after one year and slab otherwise. Debt and liquid gains use the slab throughout as a simplifying assumption.')
para('This applies one scenario across years. Historical tax regimes, acquisition rules, indexation, distributions, allowable fees, other investments and loss carryforwards can change actual tax. Equity gains net within the basket. Other losses receive no credit. Adjusted-price gains approximate taxable gains.')
head('Evidence and reproduction')
para('Saved adjusted market series through 11 Dec 2026. RBI DBIE report 307 via Measure of India, 91-day cut-off yields through 23 Sep 2026. The October 2024 decision uses a 20-day-old observation. Other inputs include the existing Mid150 proxy. Verify broker and fund classification before relying on costs.')
for label,url in [('Auction data  /  Measure of India','https://measure.thisindianlife.today/data/rates-tbill-91/'),('Taxes  /  AMFI mutual fund tax regime','https://www.amfiindia.com/investor/knowledge-center-info?zoneName=TaxRegimeForMutualFunds'),('Charges  /  Zerodha delivery fee schedule','https://zerodha.com/charges')]:
    line(44,y,label,10,'Helvetica-Bold',teal);c.linkURL(url,(44,y-2,350,y+11));y-=16
y-=8
para('From the repository root run python3 research/backtests/validate_holdings.py and then python3 research/documents/build_fix.py. Requires the project Python dependencies, scikit-learn and ReportLab. The separate earlier sensitivity report used fixed rates and different screens.')
import json
web=json.loads((out/'web_scenarios.json').read_text())
page(7,'Why Pharma reaches the ceiling','Website engine replay   /   11 December 2026 prices   /   6.1449% annual T-bill yield')
head('What investors can conclude')
para('The model found that adding Pharma improved estimated excess return per unit of portfolio volatility up to the permitted limit. The 45% ceiling applies to any ETF. It does not express a probability, growth target or prediction that Pharma will beat Gold.')
table([['Asset','Full mean','Recent','Blended','Volatility','Weight']]+[[r['short']]+[f'{r[k]:.2f}%' for k in ['lt_return','ewma_return','ann_return','ann_vol']]+[f"{web[2]['weights'][r['short']]:.2f}%"] for r in web[2]['stats']],[107,82,78,79,82,79])
para('These annualized arithmetic estimates use different available histories. Pharma has a stronger recent signal and lower estimated volatility than Gold. The optimizer also considers covariance with every other holding. Using long-term inputs alone changes Pharma to 20.08% and Gold to 35.51%.')
head('What happened over the same five years?')
para('From 13 December 2021 through 11 December 2026, Rs 100 grew to Rs 246.88 in Gold and Rs 231.36 in Pharma before costs. Gold led in all five monthly five-year windows. Those windows share most of their dates. At one year, Gold won 33 of 53 windows and Pharma won 20.')
para('The five-year pair comparison can start as soon as both funds trade. The portfolio backtest requires an additional year of training. That distinction explains why this pair has history while the five-year trained portfolios exclude Pharma.')
page(8,'How much depends on the rules?','Website replay   /   same prices and blend, varying only the maximum weight')
table([['Cap','Pharma','Gold','Model Sharpe','Loss if Pharma falls 30%']]+[[pct(r['cap']),pct(r['weights']['PharmaBees']/100),pct(r['weights']['GoldBees']/100),str(r['metrics']['sharpe']),pct(-.003*r['weights']['PharmaBees'])] for r in web[:5]],[67,76,67,102,195])
para('All other holdings are flat in this shock. Increasing the cap from 45% to 55% adds 0.0110 to estimated Sharpe but adds roughly three percentage points of loss. A wider feasible set can improve fitted Sharpe mechanically. That does not establish better future outcomes.')
head('Interest rates and unexpected events')
para('On 4 December 2026 the RBI raised its repo rate 0.50 percentage points to 6%. On 9 December the Fed raised its target range by 0.25 points to 4.00-4.25%. The Indian 91-day bill auction yielded 6.1449%. Only the bill yield enters this Sharpe calculation directly.')
para('Moving the bill yield one percentage point down or up while holding estimates fixed left Pharma at 45% and moved Gold to 11.40% or 9.45%. This isolates benchmark arithmetic. War, monetary surprises, currency changes and liquidity shocks can also change returns and correlations together.')
head('Matching observation dates')
para('Both engines now assign Gold 10.50% and Pharma 45% on this snapshot. Without a binding ceiling both assign Pharma 54.88%. For estimation, each return requires both endpoints on adjacent observed market sessions. A missing quote excludes the affected intervals. The calendar comes from available quotes, so a closure shared by all funds is treated as a single session interval.')
for label,url in [('RBI policy decision, 4 December','https://www.rbi.org.in/scriptS/BS_PressReleaseDisplay.aspx?prid=64116'),('US Federal Reserve decision, 9 December','https://www.federalreserve.gov/newsevents/pressreleases/monetary20261209a.htm'),('RBI T-bill auction, 9 December','https://www.rbi.org.in/SCRIPTs/BS_PressReleaseDisplay.aspx?prid=64155')]:
    line(44,y,label,10,'Helvetica-Bold',teal);c.linkURL(url,(44,y-2,350,y+11));y-=16
pairs=pd.read_csv(out/'pairs.csv')
for i in range(3):
    page(9+i,'All 55 ETF pairs  /  '+str(i+1),'A wins / completed windows   |   daily correlation, full sample and rolling 126 observations')
    data=[['Asset A','Asset B','Full','Low','High','1 year','3 years','5 years']]
    for _,r in pairs.iloc[i*19:i*19+19].iterrows():
        data.append([r.a,r.b]+[f'{r[k]:.2f}' for k in ['corr','low','high']]+[str(r['w'+h])+'/'+str(r['n'+h]) if r['n'+h] else '-' for h in '135'])
    table(data,[92,92,44,46,46,62,62,63])
    para('Monthly starts use the first available common close and the last common close by each anniversary. A win means A earned a strictly higher cumulative price return than B before trading costs and tax. A dash indicates insufficient history. Overlapping starts are dependent.')
    para('Leadership reversed in 52 of 55 eligible pairs at one year, 28 of 36 at three years and 17 of 28 at five years. The range of rolling Pearson correlations shows why a single historical correlation is an incomplete risk estimate.')
    para('Run pairs.py and check_web.mjs first. See the research README and pair_windows.csv.')
c.save()
