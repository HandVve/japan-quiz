import { chromium } from 'playwright-core';
import fs from 'node:fs';
import path from 'node:path';

const URL = process.env.APP_URL || 'http://127.0.0.1:4173/';
const CHROME = process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const OUT = path.resolve('screenshots');
fs.mkdirSync(OUT, { recursive: true });

const errors = [];
const browser = await chromium.launch({ executablePath: CHROME, headless: true });
const context = await browser.newContext({
  viewport: { width: 390, height: 844 },
  deviceScaleFactor: 2,
  isMobile: true,
  hasTouch: true,
  locale: 'zh-CN',
});
const page = await context.newPage();
page.on('console', (msg) => {
  if (msg.type() === 'error') errors.push(`console: ${msg.text()}`);
});
page.on('pageerror', (err) => errors.push(`pageerror: ${err.message}`));
page.on('dialog', (d) => d.accept().catch(() => {}));

await page.goto(URL, { waitUntil: 'networkidle' });
await page.getByRole('heading', { name: '日语刷题' }).waitFor();

// 默认：日 → 中、选择、10 题
await page.getByRole('button', { name: /开始刷题/ }).click();
await page.locator('.question-card').waitFor();
await page.waitForTimeout(350);

const words = await page.evaluate(async () => {
  const db = await new Promise((res, rej) => {
    const r = indexedDB.open('japan-quiz', 1);
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
  const state = await new Promise((res, rej) => {
    const tx = db.transaction('kv', 'readonly');
    const r = tx.objectStore('kv').get('state');
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
  return state.words.map((w) => ({ jp: w.jp, kana: w.kana, zh: w.zh }));
});

for (let i = 0; i < 10; i++) {
  const prompt = (await page.locator('.prompt').innerText()).trim();
  const word = words.find((w) => w.jp === prompt || w.kana === prompt);
  if (!word) throw new Error(`word not found for prompt: ${prompt}`);
  const options = page.locator('.option');
  const n = await options.count();
  let clicked = false;
  for (let k = 0; k < n; k++) {
    const label = (await options.nth(k).locator('.option-label').innerText()).trim();
    if (label === word.zh) {
      await options.nth(k).click();
      clicked = true;
      break;
    }
  }
  if (!clicked) throw new Error(`option not found for ${word.jp} / ${word.zh}`);
  await page.locator('.feedback.is-ok').waitFor();
  if (i === 0) {
    await page.waitForTimeout(320);
    await page.screenshot({ path: path.join(OUT, '11-quiz-happy.png') });
    console.log('screenshot 11-quiz-happy.png');
  }
  await page.locator('[data-advance]').click();
  await page.waitForTimeout(160);
}

await page.getByRole('heading', { name: /全对/ }).waitFor();
await page.waitForTimeout(700);
const confetti = await page.locator('.confetti-layer span').count();
console.log('confetti pieces (before auto unmount):', confetti);
if (confetti === 0) throw new Error('perfect result has no confetti');
const rate = (await page.locator('.result-rate').innerText()).trim();
const num = (await page.locator('.result-num').innerText()).trim();
const den = (await page.locator('.result-den').innerText()).trim();
console.log('result:', num, den, '|', rate);
if (num !== '10') throw new Error(`count-up did not reach 10: ${num}`);
if (!rate.includes('100%')) throw new Error(`rate should be 100%: ${rate}`);
await page.screenshot({ path: path.join(OUT, '12-result-perfect.png') });
console.log('screenshot 12-result-perfect.png');

if (errors.length) {
  console.error('Errors collected:', errors);
  process.exitCode = 1;
} else {
  console.log('PERFECT OK');
}
await browser.close();
