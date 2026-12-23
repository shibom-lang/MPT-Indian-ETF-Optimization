from reportlab.pdfgen.canvas import Canvas
from reportlab.lib.utils import simpleSplit
from pathlib import Path
import pandas as pd
out=Path(__file__).resolve().parents[1]
(out/'output').mkdir(exist_ok=True)
c=Canvas(str(out/'output'/'study-replay.pdf'),pagesize=(595,842))
c.setTitle('ETF Optima | Portfolio uncertainty study')
ink='#142D45';teal='#00685F'
def line(x,y,s,size=11,font='Helvetica',color=ink):
    c.setFont(font,size);c.setFillColor(color);c.drawString(x,y,s)
def page(n,title,subtitle):
    global y
    if n>1:c.showPage()
    line(44,797,'ETF OPTIMA    /    RESEARCH NOTES                                     DATA TO 11 DEC 2026',10,'Helvetica-Bold',teal)
    line(44,744,title,25,'Times-Bold')
    line(44,715,subtitle,11,'Helvetica-Oblique')
    line(44,30,'INDIAN ETF STUDY     /     HISTORICAL SIMULATION                                       %02d   /   05'%n,9,'Helvetica-Bold',teal)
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
names={'sharpe':'Max Sharpe','minvol':'Min Volatility','equal':'Equal Weight'}
read=lambda k:pd.read_csv(out/'results'/k)
hist=pd.read_csv(out/'results/expanded/holdings.csv')
assert len(hist)==3690 and not hist.duplicated(['decision','model','recent','cap','years','spread']).any()
d=hist.query('recent==.35 and cap==.45 and spread==.0005')
a=read('input_draws.csv.gz')
assert len(a)==20000
page(1,'How stable are the allocations?','Decision study   /   11 Indian-listed ETFs   /   current rules held fixed for the baseline')
head('Keep the 65/35 blend and 45% cap provisional')
para('The largest risk to the interpretation is assuming that the fitted weights are dependable forecasts. Changing recent return and risk estimates moved the Max Sharpe allocation substantially. There was no reliable case for replacing the existing settings across both optimized strategies.')
head('How much of the portfolio would move?')
for k in ['sharpe','minvol']:
 g=a[a.model==k]
 line(44,y,names[k],11,'Helvetica-Bold')
 c.setFillColor('#E5F1EE');c.rect(158,y-2,300,10,fill=1,stroke=0)
 c.setFillColor(teal);c.rect(158,y-2,g.turnover.median()*600,10,fill=1,stroke=0)
 line(470,y,pct(g.turnover.median()),11,'Helvetica-Bold');y-=28
para('Median one-way reallocation across 10,000 input draws. Scale runs from 0 to 50%. Turnover is half the sum of absolute weight changes. This measures sensitivity, not actual trades. Equal Weight stays fixed for an unchanged universe.')
g=a[a.model=='sharpe']
table([['Max Sharpe target','5th percentile','Median','95th percentile']]+[[k]+[pct(v) for v in g[k].quantile([.05,.5,.95])] for k in ['PharmaBees','Nasdaq100','GoldBees','ITBees','BankBees']],[150,125,100,132])
para('Pharma reached the ceiling in 58.58% of these scenarios. Its weight varied widely in the others. That percentage measures how the algorithm reacted to the test inputs. It says nothing about the probability of Pharma beating Gold.')
head('What to change first')
para('Make the simulation label accurate. Keep the historical tests separate from future scenarios. Show concentration and weight sensitivity before adding a public loss probability. A larger scatter plot improves sampling precision without making the historical inputs more reliable.')
page(2,'What happened after purchase?','Quarterly starts   /   Rs 100,000   /   historical buy and hold   /   cumulative percentages')
table([['Years','Strategy','Starts','Median','Worst end','Losses','Worst DD']]+[[str(h),names[k],str(len(g)),pct(g.after_tax.median()),pct(g.after_tax.min()),str((g.after_tax<0).sum()),pct(g.drawdown.min())] for (h,k),g in d.groupby(['years','model'])],[48,106,52,74,83,58,86])
para('Gains use fractional holdings, a 0.05% execution charge per side, estimated fees and a simplified tax scenario. DD is peak-to-trough drawdown before exit charges. The worst ending gain and worst drawdown may come from different starts.')
head('Later evaluation of settings selected before 2023')
q=pd.read_csv(out/'results/expanded/holdout.csv')
table([['Strategy','Years','Starts','Selected gain','Default gain','Selected DD','Default DD']]+[[names[r.model],str(r.years),str(r.count),pct(r.selected),pct(r.baseline),pct(r.selected_dd),pct(r.baseline_dd)] for r in q.itertuples()],[94,44,44,88,81,81,75])
para('Rank by median one-year gain on exits before 2023, then freeze. Max Sharpe selected 100% recent weight and a 25% cap. Minimum Volatility selected 35% recent and a 25% cap. The latter earned more but had deeper drawdowns. The ranking criterion rewards growth and can conflict with risk objectives.')
para('Overlapping starts are dependent. Only one non-overlapping five-year period fits after training. Five-year starts exclude Pharma under the 253-price rule. The 2023 split cannot evaluate a five-year hold yet. The sample was previously inspected, so this is retrospective evidence.')
page(3,'How much does the scenario matter?','Rs 100,000 held for five years   /   10,000 joint paths per case   /   fractional units')
paths=read('path_summary.csv')
cases={'joint21':'21 days','joint63':'63 days','half_drift':'Half drift','longer_sharpe':'Longer'}
table([['Case','Strategy','5th (Rs)','Median (Rs)','95th (Rs)','DD >= 20%']]+[[cases[r.case],names[r.model]]+[f'{v:,.0f}' for v in [r.p05,r.median,r.p95]]+[pct(r.hit20)] for r in paths[paths.years==5].itertuples()],[77,105,73,90,80,82])
para('Last column gives the fraction of simulated paths with a fall of at least 20% from a previous peak. These numbers are scenario frequencies. The 5th to 95th percentile range describes modeled outcomes, not a confidence interval for future market performance.')
head('Why the optimistic results deserve skepticism')
para('Only 452 common price intervals are available across all 11 funds, beginning February 2025. Reusing that short sample for five years repeats its growth and misses the 2020 crash. Zero observed losses in a simulation does not mean zero risk.')
para('The longer case uses only the five ETFs held by Max Sharpe and begins in July 2021. Half drift removes half of each asset’s sample mean log return while retaining daily shocks. The 63-day case preserves longer sequences but has fewer distinct blocks and different endpoint weighting.')
para('Each path resamples whole blocks of simultaneous ETF log returns with replacement. Starting weights drift with prices. Entry and exit each cost 0.10%, with no taxes. One- and three-year results and all raw paths are in the package. Do not compare these values directly with the after-tax historical table.')
page(4,'Stress and rebalancing','Changes in market conditions can affect diversification and the cost of trading.')
head('What if the ETFs move together?')
g=read('correlation_stress.csv').set_index('Unnamed: 0')
table([['Annual volatility','Estimated','Zero corr.','Corr. 0.75','Corr. 1.00']]+[[names[k]]+[pct(v) for v in r] for k,r in g.iterrows()],[134,95,90,94,94])
para('All ETF volatilities and current weights are fixed. Only the off-diagonal correlations change. The 126-observation Gold and Pharma correlation ranged from -0.30 to +0.32. Rolling ranges for all 55 pairs are in rolling.csv.')
head('Hypothetical instantaneous changes')
g=read('shocks.csv')
table([['Scenario','Max Sharpe','Min Volatility','Equal Weight']]+[[r.iloc[0]]+[pct(r[k]) for k in names] for _,r in g.iterrows()],[201,100,104,102])
para('Pair shocks apply -30% and +20% with other funds flat. The broader shocks use explicit assumed ETF moves in shocks.csv. No probability is assigned. The historical February-March 2020 event returned -13.78%, -9.13% and -22.07% respectively before fees.')
head('Annual recomputation versus holding')
q=read('annual.csv').query('years==5').groupby(['model','cost','schedule']).gain.median().unstack()
table([['Five-year median','Hold 10 bp','Reset 10 bp','Hold 30 bp','Reset 30 bp']]+[[names[k]]+[pct(q.loc[(k,cost),s]) for cost in [.001,.003] for s in ['hold','annual']] for k in names],[125,92,99,92,99])
para('Seven overlapping starts. Trading costs apply to each purchase and sale. Annual reset recalculates eligibility and targets with earlier data. The test excludes tax and fixed fees. Differences include newly eligible funds as well as changes in weights.')
page(5,'Methods and checks','Reproduction notes   /   read alongside the source code and CSV tables')
head('1   Random weights versus portfolio selection')
q=read('web_cloud.csv')
table([['Draws','Median Sharpe range','95th percentile range','Optimized Sharpe']]+[[str(n)]+[f'{g[k].min():.4f} - {g[k].max():.4f}' for k in ['median','q95']]+[f'{g.optimized.iloc[0]:.4f}'] for n,g in q.groupby('draws')],[74,151,155,127])
para('Twenty seeded web runs compare the first 1,200 draws with all 10,000 draws. The web code projects random weights onto the capped simplex. A separate Python cloud rejects infeasible weights to avoid a pileup at the cap. Neither cloud determines the optimized weights.')
head('2   Uncertain inputs')
para('Hold the long-term inputs fixed. Resample 21-observation circular blocks of the 447 fully synchronized daily return rows. Add 35% of the annualized difference between a resampled EWMA mean and the sample mean to each current expected return. Re-estimate recent covariance on each draw and blend it with the shrunk long-term matrix.')
para('The return and covariance half-lives are 126 and 63 sessions. Resolve both constrained portfolios with analytic derivatives. The common sample differs from the original pairwise estimator, so turnover includes this difference. Equal Weight is invariant. The snapshot benchmark is 6.1449%.')
head('3   Historical checks')
para('Five recent weights (0, 20, 35, 50, 100%) cross four caps (25, 35, 45, 55%). Each decision uses the latest prior available 91-day auction yield. The historical test includes two cost settings. Three non-default fits on 1 April 2020 needed an analytic retry. All 3,690 rows are present.')
para('Data include adjusted prices from Yahoo Finance, Mid150 proxy history and RBI auction yields via Measure of India. The fund list is selected today. Simplified taxes include a 30% slab assumption. Source formulas and all event dates are in research/backtests/validate_holdings.py. No live allocations were changed.')
c.save()
