"""Render the internal validation guide from the December study. No live data calls."""
from pathlib import Path
import argparse
import numpy as np
import pandas as pd
from reportlab.pdfgen.canvas import Canvas
from reportlab.lib.utils import simpleSplit
from reportlab.pdfbase.pdfmetrics import stringWidth

root = Path(__file__).resolve().parents[1]
parser = argparse.ArgumentParser()
parser.add_argument('--output', type=Path, default=root/'output'/'guide-replay.pdf')
out = parser.parse_args().output
if out.resolve().name.lower() in ('fix.pdf','simulation-study.pdf'):
    parser.error('Use build_records.py for the cumulative PDFs.')
out.parent.mkdir(parents=True, exist_ok=True)
def read(name):
    return pd.read_csv(root/'results'/name)

a = read('annual.csv')
ledger = read('rebalances.csv')
draws = read('input_draws.csv.gz')
targets = pd.read_csv(root/'results/targets.csv', index_col=0)
labels = {'sharpe':'Max Sharpe', 'minvol':'Min Volatility', 'equal':'Equal Weight'}
assert len(a)==540 and len(ledger)==348
assert np.allclose(ledger.sales-ledger.buys, ledger.fee)
assert np.allclose(ledger.cost*(ledger.sales+ledger.buys), ledger.fee)
assert (ledger.trade_date>ledger.date).all()
for k,g in draws.groupby('model'):
    assert len(g)==10000
    w=g[targets.columns]
    assert np.allclose(w.sum(axis=1),1) and w.max().max()<=.450001
    assert np.allclose((w-targets.loc[k]).abs().sum(axis=1)/2,g.turnover)
def pct(x):
    return f'{x:.2%}'
def money(x):
    return f'{100000*x:,.2f}'
def runs(k,h,c=.001):
    sub=a[(a.model==k)&(a.years==h)&(a.cost==c)]
    assert sub.groupby('date')[['entry','exit']].nunique().eq(1).all().all()
    return sub.pivot(index='date',columns='schedule',values='gain')
five=runs('sharpe',5)
assert pct(five.annual.median())=='81.75%' and pct(five.hold.median())=='113.75%'
assert pct(draws.query('model=="sharpe"').turnover.median())=='23.06%'
assert len(draws.query('model=="sharpe" and PharmaBees >= 0.449999'))==5858
c=Canvas(str(out),pagesize=(595,842),pageCompression=1)
c.setTitle('ETF Optima | Model validation and investment horizons')
c.setAuthor('ETF Optima')
ink='#112D47'
teal='#00675F'
slate='#41576B'
light='#E5F4EF'
def box(x,y,w,h,col):
    c.setFillColor(col)
    c.rect(x,y,w,h,fill=1,stroke=0)
def text(x,y,s,n=10,font='Helvetica',color=ink,right=False):
    c.setFillColor(color)
    c.setFont(font,n)
    (c.drawRightString if right else c.drawString)(x,y,s)
def start(n,section,title,deck):
    global y
    if n>1:
        assert y>44,(n-1,y)
        c.showPage()
    c.bookmarkPage(str(n))
    c.addOutlineEntry(title,str(n))
    box(0,835,595,7,teal)
    text(40,799,'ETF OPTIMA    /    '+section.upper(),9,'Helvetica-Bold',teal)
    text(555,799,'DATA THROUGH 11 DEC 2026',9,'Helvetica-Bold',slate,True)
    text(40,752,title,27,'Times-Bold')
    assert stringWidth(title,'Times-Bold',27)<515
    box(40,46,515,1,'#CFDBDE')
    text(40,26,'INTERNAL VALIDATION     /     DECEMBER 2026',8,'Helvetica-Bold',slate)
    text(555,26,f'{n:02d}    /    07',9,'Helvetica-Bold',teal,True)
    y=725
    para(deck,12,16,slate)
def para(s,size=10.8,leading=15,col=ink):
    global y
    for l in simpleSplit(s,'Helvetica',size,515):
        text(40,y,l,size,'Helvetica',col)
        y-=leading
    y-=10
def head(s):
    global y
    y-=5
    text(40,y,s,14,'Helvetica-Bold',teal)
    y-=21
def note(s):
    global y
    lines=simpleSplit(s,'Helvetica-Bold',10.6,485)
    h=22+15*len(lines)
    box(40,y-h+9,515,h,light)
    box(40,y-h+9,3,h,teal)
    for i,l in enumerate(lines):
        text(54,y-13-i*15,l,10.6,'Helvetica-Bold')
    y-=h+13
def table(header,rows,widths,left=(0,),size=10):
    global y
    assert sum(widths)==515
    for i,row in enumerate([header]+rows):
        assert len(row)==len(widths)
        box(40,y-14,515,24,ink if not i else ('#EEF4F6' if i%2 else '#F8FAFB'))
        x=40
        for j,(s,width) in enumerate(zip(row,widths)):
            font='Helvetica-Bold' if not i or j==0 else 'Helvetica'
            assert stringWidth(s,font,size)<=width-12,(s,width)
            text(x+7 if j in left else x+width-7,y-6,s,size,font,'white' if not i else ink,j not in left)
            x+=width
        y-=24
    y-=14

start(1,'Decision record','What changed in ETF Optima?',
      'The updated local website calculates 10,000 sample portfolios. The optimization rules remain frozen for this review.')
note('Keep the 65% long-term and 35% recent blend, with a 45% ceiling per optimized ETF. The tests found trade-offs. They did not establish an optimal setting.')
head('Which issues needed a correction?')
table(['Issue','Status','What changed'],[
    ['Split prices and 104%','Fixed','Repaired distorted returns before averaging.'],
    ['45% target breach','Fixed','Enforce the ceiling during fitting and cleanup.'],
    ['Python and JavaScript','Tested cases','Match return intervals and weighted covariance.'],
    ['Five-year chart','Fixed','Keep range endpoints and show shorter histories.'],
    ['Sample count','Fixed locally','Both JavaScript engines now generate 10,000.']
],[130,92,293],(0,1,2))
para('A price error around a split distorted the inputs to all three models. The old 104% Equal Weight estimate was unreliable. The equal split itself was correct. A repaired annual estimate changes as prices change.')
head('What remains uncertain?')
para('Max Sharpe moved by a median 23.06% of capital when the inputs changed. An investor holding a single basket experiences market returns. This sensitivity figure measures how different a new target could be.')
para('An ETF that led historically can lag later. A lower return than a competing ETF can still be a positive gain. No model here identifies the future winner.')
head('Median share of capital moved when estimates change')
for k in ('sharpe','minvol'):
    shift=draws.loc[draws.model==k,'turnover'].median()
    text(40,y,labels[k],10,'Helvetica-Bold')
    box(151,y-2,325,10,'#E5ECEF')
    box(151,y-2,325*shift/.25,10,teal)
    text(555,y,pct(shift),11,'Helvetica-Bold',teal,True)
    y-=21
para('Scale from 0% to 25% of capital. Each strategy uses the same 10,000 changes in estimated inputs.',9.5,13,slate)
head('How to read this guide')
para('Page 2 explains the allocation. Page 3 separates three simulation questions. Pages 4 and 5 compare holding periods, purchases, sales and fees. Page 6 covers stress tests and alternatives. Page 7 maps the evidence and earlier reports.')

start(2,'Construction','Why did Pharma reach 45%?',
      'The model scores the entire basket. Pharma reached the permitted limit in this saved example. The next estimate may differ.')
attr=pd.read_csv(root/'results/attribution.csv').set_index('asset')
table(['ETF','History','Recent','Blend','Volatility','Target'],
      [[label,*[pct(attr.loc[k,v]) for v in ['long','recent','blended','volatility','weight']]]
       for k,label in [('PharmaBees','Pharma BeES'),('GoldBees','Gold BeES'),('SilverBees','Silver BeES'),('Nasdaq100','Nasdaq 100'),('ITBees','IT BeES'),('BankBees','Bank BeES')]],
      [115,80,80,80,80,80])
para('The table shows six of eleven eligible funds. Annual estimates use each available history. These columns differ from a common five-year price chart. Nasdaq had the highest blended estimate here. Pharma had lower estimated volatility. The optimizer also accounts for how every pair moves together.')
para('Pharma had a weaker historical mean than Gold but a stronger recent estimate. Its blend was 0.65 x 14.30% + 0.35 x 32.83%, or about 20.79%. The two inputs overlap because recent dates also enter the historical mean.')
head('From prices to estimates')
para('Daily return = adjusted close / previous close - 1. Each pair needs matching adjacent sessions. A missing quote removes the affected intervals. Annualize mean daily returns by multiplying by 252.')
para('The annual return estimate combines 65% historical mean with 35% exponentially weighted mean. A return 126 sessions older gets half the recent weight. For covariance, the half-life is 63 sessions.')
para('For normalized weights q, recent covariance is 252 times the sum of q times paired deviations from their weighted means, divided by 1 - sum(q squared). The long-run matrix keeps the variances and multiplies off-diagonal covariances by 0.85. Blend both matrices 65/35.')
head('Three objectives')
para('For weights w, expected return is the weighted mean of ETF estimates. Portfolio variance is w transpose times covariance times w. Volatility is its square root. Max Sharpe maximizes (expected return - annual T-bill rate) / volatility. Minimum Volatility minimizes variance.')
note('Both optimizers require nonnegative weights totaling 100%, with each at most 45%. Equal Weight sets 1 / eligible ETF count. Market moves can carry a holding above its starting limit.')

start(3,'Sensitivity','What does 23.06% mean?',
      'The study asked three different questions. Only the second one tests how much a new target could change when the inputs are uncertain.')
head('1    How do random portfolios compare?')
cloud=read('web_cloud.csv')
sd=cloud.groupby('draws').q95.std()
para(f'The website samples 10,000 random weight vectors and projects them onto the permitted set. Compare draws 1,000 points for readability. The PDF uses the full sample. Across 20 seeds, the standard deviation of the 95th-percentile Sharpe estimate fell from {sd[1200]:.4f} to {sd[10000]:.4f}. The optimizer solves for its target separately.')
head('2    How much would the target move?')
table(['Rule','Input draws','Median shift','95th percentile'],[
    [labels[k],f'{len(g):,}',pct(g.turnover.median()),pct(g.turnover.quantile(.95))]
    for k in ['sharpe','minvol'] for g in [draws[draws.model==k]]],[145,100,125,145])
para('One-way shift = half the sum of absolute differences between the original and refitted weights. Halving avoids counting both the reduction in one holding and the increase in another. With the same eligible funds, Equal Weight stays fixed.')
note('At INR 100,000 a 23.06% shift corresponds to roughly INR 23,060 leaving some funds and going into others before fees. It measures a hypothetical change in holdings. It does not imply a loss or trigger a trade.')
para('The test jointly resampled circular 21-session blocks from 447 complete daily rows, held the long-run inputs fixed and varied recent returns and covariance. This narrower common history also differs from the pairwise baseline. Pharma reached the 45% ceiling in 5,858 of 10,000 runs. That frequency says nothing about its chance of winning.')
para('A long investment horizon and an annual review are separate choices. Recalculating a target only changes the suggested weights. To change existing units an investor must trade.')
head('3    What could an investment be worth?')
para('A separate study compounded 10,000 resampled paths per scenario using fixed initial units. The 21-session version used 452 common price intervals and charged 0.10% each at entry and exit. Halving the average log return reduced median five-year Max Sharpe wealth from about INR 264,000 to INR 166,000 per INR 100,000. These scenarios depend heavily on a short history and exclude tax.')

start(4,'Holding periods','Did annual changes help?',
      'Each result is a median cumulative gain after modeled trading costs and before tax. Both policies share the same initial holdings and exit date in each window.')
head('Buy once versus reset every year')
rows=[]
for h in [1,3,5]:
    for k,label in labels.items():
        b=runs(k,h)
        wins=int((b.annual>b.hold+1e-10).sum())
        rows.append([label,str(h),str(len(b)),pct(b.hold.median()),pct(b.annual.median()),
                     'All tied' if h==1 else f'{wins} of {len(b)}'])
table(['Rule','Years','Starts','Hold','Reset','Reset ahead'],rows,[114,60,60,90,90,101])
note('Max Sharpe gained a median 81.75% over five years with annual changes. INR 100,000 became about INR 181,746. Holding the original units gave a median 113.75%. These are totals for the entire holding period.')
head('Why the starting date matters')
para('For the October 2021 start, annual Max Sharpe gained 104.39% versus 34.14% for holding. Across all seven five-year starts, annual changes finished ahead twice. The two medians summarize separate distributions. They do not measure a typical paired loss.')
head('How the historical test worked')
para('Quarterly starts required at least 253 earlier price observations per eligible ETF, a current quote at the prior session and at least four ETFs. Each fit used the latest available earlier 91-day T-bill auction yield. Trades used the first common observed close from the scheduled date. Exit used the last common close by the anniversary.')
para('The hold policy kept fractional units. The reset policy rebuilt the eligible set and weights each year. Equal Weight split the new set evenly. A one-year holding period had no interim reset. Both policies paid 0.10% each way on traded value.')

start(5,'Trading costs','What would the investor trade?',
      'The 23.06% sensitivity estimate compares two targets. Actual backtest turnover compares drifted holdings with the next target at a scheduled review.')
head('One modeled annual trade')
ex=ledger.query('years==5 and model=="sharpe" and cost==.001').iloc[0]
para('A Max Sharpe portfolio started on 1 April 2020 with INR 100,000. A year later, the test marked the existing units at observed prices and recomputed the weights. The example includes fractional units.')
table(['Review date','Value (INR)','Turnover','Sales','Purchases','Fee'],
      [[ex.trade_date,money(ex.wealth),pct(ex.turnover),money(ex.sales),money(ex.buys),money(ex.fee)]],
      [98,97,82,84,91,63])
para('One-way turnover = half the sum of absolute differences between target and pre-trade weights. The fee equals the rate times purchases plus the rate times sales. Purchases use the value left after paying the fee. This explains the difference between the two sides.')
head('Five-year costs per INR 100,000 at 0.10% per side')
rows=[]
for k,label in labels.items():
    sub=a[(a.model==k)&(a.years==5)&(a.cost==.001)]
    t=ledger[(ledger.model==k)&(ledger.years==5)&(ledger.cost==.001)]
    assert len(t)==28
    rows.append([label,pct(t.turnover.median()),money(sub.query("schedule=='hold'").costs.median()),money(sub.query("schedule=='annual'").costs.median())])
table(['Rule','Median turnover','Hold fees (INR)','Reset fees (INR)'],rows,[125,123,128,139])
para('Turnover is the median over 28 interim reviews per strategy, including repeated dates across windows. Fees are median total cash charges per five-year path, including entry, every interim trade and final sale. They exclude foregone growth on fees.')
head('What if the trading cost triples?')
table(['Five-year reset gain','0.10% per side','0.30% per side'],
      [[label,pct(runs(k,5).annual.median()),pct(runs(k,5,.003).annual.median())] for k,label in labels.items()],[201,157,157])
para('The flat rates are scenarios. Actual execution depends on the spread, brokerage, whole-unit rounding, taxes and account charges. The separate tax illustration on page 7 has different assumptions.')

start(6,'Stress and validation','What if leadership reverses?',
      'These shocks hold the starting weights fixed. They measure exposure to a hypothetical move. No probability is assigned to any scenario.')
shocks=read('shocks.csv')
table(['Instantaneous shock','Max Sharpe','Min Vol','Equal'],
      [[label,*[pct(shocks.loc[i,k]) for k in labels]] for i,label in
       [(2,'Pharma -30%, Gold +20%'),(3,'Gold -30%, Pharma +20%'),(0,'Equities down, metals up'),(1,'Broad sell-off')]],
       [220,108,92,95])
para('Only two prices change in the first two rows. The others apply the joint shocks in shocks.csv. Rolling 126-observation correlations were examined for all 55 pairs. Gold and Pharma ranged from about -0.30 to +0.32.')
corr=pd.read_csv(root/'results/correlation_stress.csv',index_col=0)
para(f'Keeping individual volatilities fixed and forcing every pair correlation to +0.75 raised modeled Max Sharpe volatility from {pct(corr.loc["sharpe","estimated"])} to {pct(corr.loc["sharpe","high"])}. The same stress raised Minimum Volatility from {pct(corr.loc["minvol","estimated"])} to {pct(corr.loc["minvol","high"])}.')
head('How much does the ceiling matter?')
caps=pd.read_csv(root/'results/cap_scenarios.csv')
caps=caps[(caps.alpha==.35)&np.isclose(caps.rate,.061449)&(caps.cap<1)]
table(['Cap','Pharma','Gold','Fitted Sharpe','Pharma -20% only'],
      [[pct(r.cap),pct(r.PharmaBees),pct(r.GoldBees),f'{r.sharpe:.4f}',pct(-.2*r.PharmaBees)] for r in caps.itertuples()],
      [75,95,90,110,145])
para('A wider cap permits the optimizer to take a larger position. The fitted ratio can improve even if future results do not. The last column shows the isolated portfolio impact.')
head('What justified keeping the settings?')
para('The study compared recent weights of 0%, 20%, 35%, 50% and 100% with four caps. It selected by median one-year gain after illustrative taxes on windows completed before 2023. On 12 later one-year starts the selected Max Sharpe rule returned a median 14.11% versus 17.39% for the default. Minimum Volatility gained 13.75% versus 11.00%, with a worse drawdown.')
para('Four later three-year starts overlap. No comparable five-year holdout exists. Keep robust optimization and machine learning in research pending stronger evidence.')

start(7,'Source map','Which figures belong together?',
      'Use this guide for the current internal conclusion. The calculator report describes a selected portfolio. The earlier audits document what was known at the time.')
head('Why two five-year tables give different answers')
hold=pd.read_csv(root/'results/expanded/holdings.csv')
hold=hold.query('years==5 and recent==.35 and cap==.45 and spread==.0005')
table(['Rule','Hold, flat costs','Reset, flat costs','Hold, tax scenario'],
      [[label,pct(runs(k,5).hold.median()),pct(runs(k,5).annual.median()),pct(hold[hold.model==k].after_tax.median())] for k,label in labels.items()],
      [118,125,130,142])
para('Columns two and three use annual.py and the 0.10% pre-tax method. Column four uses validate_holdings.py with 0.05% execution per side, estimated fees and simplified account-specific tax assumptions. Compare policies only within the same cost method.')
head('Limits on the five-year evidence')
para('Starts from April 2020 through October 2021 share much of the same market history. Pharma lacked 253 observations at every five-year start and could join at later reviews. These windows cannot validate starting with 45% Pharma. Mid150 uses proxy data. Some rate observations are missing. The universe reflects funds selected today.')
para('The data do not cover 10-, 15- or 20-year holding tests. Longer calculator projections assume growth rates. Independent confirmation needs future observations recorded after the rules are frozen.')
head('Evidence and version history')
para('The research folder contains the reproducible study. Use results/input_draws.csv.gz for input sensitivity, annual.csv for holding outcomes, rebalances.csv for individual reviews and path_summary.csv for scenarios. The README gives the commands.')
para('Simulation-study.pdf preserves the original 1,200 versus 10,000 comparison. The first audit and the 13 December fix report are in reports/archive. The early allocation-validation.md uses assumed rates and a flat drag. Keep those records for audit history.')
note('Revisit the defaults only after testing a predeclared alternative on later data with the same eligible funds, holding periods, costs and risk measures. Preserve the original results for comparison.')
assert y>44,y
c.save()
print(out)
