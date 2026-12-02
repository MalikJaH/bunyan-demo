// Renders a Bunyan report to PDF through the browser print engine, to check
// Arabic shaping, layout and page breaks. Uses the locally installed Edge/Chrome.
//   node scripts/render-report-pdf.mjs <out.pdf> [baseUrl] [fixture.json]
// The fixture is a local-mode database (see src/data/localRepo.ts); without
// one, a sample office + L-shaped study is used.
import { chromium } from 'playwright-core';
import { readFileSync } from 'node:fs';

const [out = 'report.pdf', base = 'http://localhost:5173/', fixturePath] = process.argv.slice(2);
const now = new Date().toISOString();
const fixture = fixturePath ? JSON.parse(readFileSync(fixturePath, 'utf8')) : {
  office: { id: 'local-office', name: 'مكتب النور للاستشارات الهندسية', logo: null, engineerName: 'م. سامي خليل', engineerLicense: '12345', phone: '+970 2 274 0000', financeDefaults: null },
  rules: [
    { id: 'B', municipalityId: 'bethlehem', name: 'سكن ب', minArea: 750, coverage: 40, maxFloors: 4, setbackFront: 4, setbackSide: 3, setbackRear: 3, parkingPerUnit: 1, version: 1, updatedAt: now,
      source: { doc: 'وثيقة اختبار — ليست قيماً رسمية', article: '7', verifiedBy: 'م. اختبار', verifiedAt: '2026-12-01' } },
  ],
  projects: [{
    id: 'p1', name: 'قطعة اختبار — بيت جالا', municipalityId: 'bethlehem', basin: '5', parcel: '112',
    pts: [[0, 0], [40, 0], [40, 20], [20, 20], [20, 40], [0, 40]], street: [true, false, false, false, false, true], roleOverride: [null, null, null, null, null, null],
    zoneCode: 'B', zoneSnapshot: null, floors: 4, aptSize: 125,
    finance: { costPerM2: 1800, pricePerM2: 3000, efficiencyPct: 85, landPerM2: 600, permitPerM2: 50, engineeringPct: 4, contingencyPct: 5, parkingCostPerM2: 1500 },
    dxfPath: null, createdAt: now, updatedAt: now,
  }],
  reports: [], events: [],
};

const channel = process.env.PW_CHANNEL ?? 'msedge';
const browser = await chromium.launch({ channel, headless: true });
const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
const errors = [];
page.on('pageerror', e => errors.push(String(e)));
page.on('response', r => { if (r.status() >= 400) errors.push(`${r.status()} ${r.url()}`); });

await page.goto(base);
await page.evaluate(db => localStorage.setItem('bunyan-local-db-v1', JSON.stringify(db)), fixture);
const pid = fixture.projects[0].id;
await page.goto(`${base}#/p/${pid}/report`);
await page.reload();
await page.getByRole('button', { name: 'إصدار التقرير وحفظه' }).click();
await page.waitForURL(/\/report\/.+/);
await page.getByRole('button', { name: 'طباعة / حفظ PDF' }).waitFor();
await page.evaluate(() => document.fonts.ready);
await page.emulateMedia({ media: 'print' });
await page.pdf({ path: out, format: 'A4', printBackground: true, preferCSSPageSize: true });
const title = await page.title();
await browser.close();
console.log(JSON.stringify({ out, title, errors }));
if (errors.length) process.exit(1);
