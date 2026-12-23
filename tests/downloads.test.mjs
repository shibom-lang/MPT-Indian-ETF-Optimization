import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { reportData, execute } from '../web/src/basket.js';
import { portfolioPDF } from '../web/src/report.js';
import { workbook } from '../web/src/workbook.js';
import { UNIVERSE, evaluateAssetEligibility, computeHybridModel } from '../web/api/_hybridEngine.js';
const require = createRequire(new URL('../web/package.json',import.meta.url));
const { PDFDocument } = require('pdf-lib');
const ExcelJS = require('exceljs');

test('all three exports retain order amounts, cash, projections and XML special characters',async()=>{
    const file = new URL('../research/data/research_prices.csv.gz',import.meta.url);
    const [header,...rows] = gunzipSync(readFileSync(file)).toString().trim().split('\n').map(line=>line.split(','));
    const inputs = UNIVERSE.map(a=>{
        const i=header.indexOf(a.short);
        const points=rows.filter(r=>Number(r[i])>0).map(r=>({date:r[0],close:Number(r[i])}));
        return evaluateAssetEligibility(a,points,points.at(-1).close);
    });
    const model=computeHybridModel(inputs,{rate:.061449,source:'Test snapshot'});
    for (const [key,amount] of [['maxsharpe',5000],['minvol',123456],['equal',1000000]]) {
        const d=reportData(model,key,amount);
        const pdf=await PDFDocument.load(await portfolioPDF(d));
        assert.equal(pdf.getPageCount(),14);
        assert.ok(pdf.getTitle().includes(model.portfolios[key].name));
        const book=new ExcelJS.Workbook();
        await book.xlsx.load(await workbook(d));
        assert.equal(book.getWorksheet('Holding tests').rowCount,10);
        assert.equal(book.getWorksheet('Holding tests').getCell('C8').value,7);
        assert.ok(book.getWorksheet('Stress tests').getCell('B2').value<0);
        const orders=book.getWorksheet('Orders').getSheetValues().slice(2);
        if (key==='equal') assert.ok(orders.some(row=>row[2]==='Banking & Financials'));
        const spent=orders.reduce((s,row)=>s+row[6],0);
        assert.ok(Math.abs(spent+book.getWorksheet('Overview').getCell('B4').value-amount)<1e-7);
        const growth=orders.reduce((s,row)=>s+row[6]*row[7],0)/spent;
        const terminal=book.getWorksheet('Scenario').getCell('B17').result;
        assert.ok(Math.abs(terminal-(spent*(1+growth)**15+amount-spent))<.01);
    }
});
test('whole units at a floating-point boundary and an all-cash basket',()=>{
    const targets=[{name:'A',pct:.44999999999999996},{name:'B',pct:.55}];
    const rates={A:.1,B:.2};
    const order=execute(10000,targets,{A:450,B:6000},rates,.155);
    assert.equal(order.rows[0].units,10);
    assert.equal(order.cashRemainder,5500);
    assert.equal(order.annualRate,.1);
    assert.equal(execute(5000,targets,{A:3000,B:3000},rates,.155).annualRate,0);
});
