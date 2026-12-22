import { computeLiveHybridModel } from './_hybridEngine.js';
import { reportData } from '../src/basket.js';
import { workbook } from '../src/workbook.js';

export default async function handler(req,res) {
    const amount = Number(req.query?.amount ?? 100000);
    const strategy = String(req.query?.strategy || 'maxsharpe').toLowerCase();
    res.setHeader('Cache-Control','no-store');
    if (!['maxsharpe','minvol','equal'].includes(strategy) || !Number.isSafeInteger(amount) || amount < 5000 || amount > 1000000)
        return res.status(400).json({error:'Invalid strategy or investment amount.'});
    try {
        const data = reportData(await computeLiveHybridModel(),strategy,amount);
        const file = await workbook(data);
        res.setHeader('Content-Type','application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
        res.setHeader('Content-Disposition','attachment; filename="ETF-Optima-' + strategy + '.xlsx"');
        return res.status(200).send(Buffer.from(file));
    } catch {
        return res.status(503).json({error:'Market model unavailable. Please retry.'});
    }
}
