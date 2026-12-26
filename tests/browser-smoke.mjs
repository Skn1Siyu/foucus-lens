import {chromium} from '@playwright/test';
import {writeFileSync, mkdirSync} from 'node:fs';
import {resolve} from 'node:path';

const file = process.env.REVIEW_FILE;
if (!file) throw new Error('Set REVIEW_FILE to a local .dem or .dlreview fixture.');
const reports = resolve(import.meta.dirname, '../reports');
mkdirSync(reports, {recursive: true});
const baseURL = process.env.REVIEW_URL || 'http://127.0.0.1:4180/';
const origin = new URL(baseURL).origin;
const browser = await chromium.launch({
  channel: process.env.REVIEW_CHANNEL || 'chrome', headless: true,
  ...(process.env.REVIEW_PROXY ? {proxy: {server: process.env.REVIEW_PROXY}} : {}),
});
const context = await browser.newContext({viewport: {width: 1510, height: 1050}, acceptDownloads: true});
const page = await context.newPage();
const checks = {requests: 0, uploadRequests: 0, externalRequests: 0, errors: 0};
page.on('request', request => {
  checks.requests++;
  if (!['GET', 'HEAD'].includes(request.method()) || request.postData() !== null) checks.uploadRequests++;
  if (!request.url().startsWith(origin + '/') && !/^(blob:|data:)/.test(request.url())) checks.externalRequests++;
});
page.on('pageerror', () => { checks.errors++; });

// A screenshot may include names or notes. Only create local screenshots on request.
async function screenshot(name) {
  if (process.env.REVIEW_SCREENSHOTS === '1' && !page.isClosed()) {
    await page.screenshot({path: resolve(reports, name), fullPage: true});
  }
}
let stage = 'open';
try {
  await page.goto(baseURL);
  console.log('Cross-origin isolated:', await page.evaluate(() => globalThis.crossOriginIsolated));
  stage = 'import';
  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('button', {name: '导入 .dem / .dlreview', exact: true}).click();
  await (await chooser).setFiles(file);
  const start = Date.now();
  await page.locator('.roster,.banner.error').first().waitFor({timeout: 600000});
  if (await page.locator('.banner.error').count()) throw new Error('Import failed');
  const importSeconds = (Date.now() - start) / 1000;
  await page.waitForFunction(() => document.querySelectorAll('.player-row').length === 12, {}, {timeout: 60000});
  if (process.env.HOLIDAY_SEEK) {
    stage = 'holiday loadout';
    const {checkHolidayLoadout} = await import('./holiday-loadout.mjs');
    await checkHolidayLoadout(page, process.env.HOLIDAY_SEEK);
  }
  stage = 'seek';
  await page.getByRole('slider', {name: '录像时间'}).fill('599.9375');
  await page.waitForTimeout(1500);
  await screenshot('browser-review.png');

  stage = 'bookmark';
  await page.getByRole('button', {name: '笔记', exact: true}).click();
  await page.getByRole('textbox', {name: '书签笔记'}).fill('Web 浏览器本地验收');
  await page.getByRole('button', {name: /保存书签/}).click();
  await page.waitForTimeout(1000);
  stage = 'export';
  const dl = page.waitForEvent('download');
  await page.getByRole('button', {name: '导出工程 ↗', exact: true}).click();
  await (await dl).saveAs(resolve(reports, 'browser-roundtrip.dlreview'));

  stage = 'reopen';
  await page.reload();
  await page.locator('.library-cards button').first().click();
  await page.waitForFunction(() => document.querySelectorAll('.player-row').length === 12, {}, {timeout: 60000});
  await page.getByRole('button', {name: '笔记', exact: true}).click();
  await page.getByText('Web 浏览器本地验收', {exact: true}).waitFor();
  stage = 'privacy';
  const report = {
    importSeconds, totalSeconds: (Date.now() - start) / 1000, players: 12,
    persistence: 'passed', export: 'passed', ...checks,
  };
  writeFileSync(resolve(reports, 'browser-smoke.json'), JSON.stringify(report, null, 2));
  if (checks.uploadRequests || checks.externalRequests || checks.errors) throw new Error('Unexpected request or page error');
  console.log('Import, export, persistence and request privacy checks passed.');
} catch {
  await screenshot('browser-error.png').catch(() => {});
  writeFileSync(resolve(reports, 'browser-errors.json'), JSON.stringify({stage, ...checks}, null, 2));
  throw new Error(`Browser smoke test failed during ${stage}. See reports/browser-errors.json.`);
} finally {
  await browser.close();
}
