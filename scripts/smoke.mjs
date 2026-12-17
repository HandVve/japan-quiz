import { chromium } from 'playwright-core';
import fs from 'node:fs';
import path from 'node:path';

const URL = process.env.APP_URL || 'http://127.0.0.1:4173/';
const CHROME =
  process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const OUT = path.resolve('screenshots');
fs.mkdirSync(OUT, { recursive: true });

// 从当前 pack.json 推出与数据相关的期望值（换词库后不用改死数字）
const PACK = JSON.parse(fs.readFileSync(path.resolve('src/data/pack.json'), 'utf8'));
const FIRST_CATEGORY = PACK.categories[0];
const FIRST_CATEGORY_NAME = FIRST_CATEGORY.name;
const FIRST_CATEGORY_WORDS = PACK.words.filter((w) =>
  (w.categories ?? []).includes(FIRST_CATEGORY.id),
).length;
const BASE_WORDS = PACK.words.length;

const errors = [];
const browser = await chromium.launch({ executablePath: CHROME, headless: true });
const context = await browser.newContext({
  viewport: { width: 390, height: 844 },
  deviceScaleFactor: 2,
  isMobile: true,
  hasTouch: true,
  userAgent:
    'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1',
  locale: 'zh-CN',
});
const page = await context.newPage();
page.on('console', (msg) => {
  if (msg.type() === 'error') errors.push(`console: ${msg.text()}`);
});
page.on('pageerror', (err) => errors.push(`pageerror: ${err.message}`));
page.on('dialog', (dialog) => dialog.accept().catch(() => {}));

const shot = async (name) => {
  // 等入场/反馈动画基本落定再截图，避免截到半透明中间帧
  await page.waitForTimeout(380);
  await page.screenshot({ path: path.join(OUT, name), fullPage: false });
  console.log('screenshot', name);
};

async function chooseZhToJpBlank() {
  await page.getByRole('button', { name: '中 → 日' }).click();
  await page.getByRole('button', { name: '填空', exact: true }).click();
}

await page.goto(URL, { waitUntil: 'networkidle' });
await page.getByRole('heading', { name: '日语刷题' }).waitFor();
await shot('01-home.png');
console.log('home ok; words shown:', await page.locator('.cat-chip').first().innerText());

// ---------- 第一轮：中→日 填空，全部故意答错 ----------
await chooseZhToJpBlank();
await page.getByRole('button', { name: /开始刷题/ }).click();
await page.getByRole('button', { name: '检查答案' }).waitFor();
await page.locator('.blank-input').fill('あ');
await page.getByRole('button', { name: '检查答案' }).click();
await page.locator('.feedback.is-soft').waitFor();
await page.locator('.word-answer').waitFor();
await shot('02-quiz-wrong.png');

for (let i = 1; i < 10; i++) {
  const nextBtn = page.locator('[data-advance]');
  await nextBtn.click();
  await page.locator('.blank-input').waitFor();
  await page.locator('.blank-input').fill('あ');
  await page.getByRole('button', { name: '检查答案' }).click();
  await page.locator('.feedback').waitFor();
  if (i === 9) {
    await nextBtn.click();
    break;
  }
}
await page.getByRole('heading', { name: /完成|全对/ }).waitFor();
await shot('03-result.png');
console.log('result:', (await page.locator('.result-score').innerText()).replace(/\s+/g, ' '));
const wrongInResult = await page.locator('.result-section .entry-card').count();
console.log('wrong cards in result:', wrongInResult);
if (wrongInResult !== 10) throw new Error(`expected 10 wrong cards, got ${wrongInResult}`);

// 去错题本
await page.getByRole('button', { name: '返回首页' }).click();
await page.getByRole('button', { name: '错题本' }).click();
await page.getByRole('heading', { name: '错题本' }).waitFor();
await page.locator('.entry-card').first().waitFor();
const tempRows = await page.locator('.entry-card').count();
console.log('temp wrongbook rows:', tempRows);
if (tempRows !== 10) throw new Error(`expected 10 temp wrong rows, got ${tempRows}`);
if ((await page.locator('.wrong-count').first().innerText()).trim() !== '错 1 次') {
  throw new Error('wrong count badge is not 1');
}
await shot('04-wrongbook.png');

// 总错题本
await page.getByRole('tab', { name: '总错题本' }).click();
await page.locator('.entry-card').first().waitFor();
const bigRows = await page.locator('.entry-card').count();
console.log('big wrongbook rows:', bigRows);
if (bigRows !== 10) throw new Error(`expected 10 big wrong rows, got ${bigRows}`);
await shot('05-big-wrongbook.png');

// ---------- 第二轮：日→中 选择 ----------
await page.getByRole('button', { name: '刷题', exact: true }).click();
await page.getByRole('button', { name: '日 → 中' }).click();
await page.getByRole('button', { name: /开始刷题/ }).click();
await page.locator('.option').first().waitFor();
await page.locator('.option').first().click();
await page.locator('.feedback').waitFor();
await shot('06-quiz-choice.png');
const fbClass = await page.locator('.feedback').getAttribute('class');
console.log('choice feedback:', fbClass);
await page.locator('[data-advance]').click();
// 退出并放弃本轮
await page.locator('.quiz-head .icon-btn').click();
await page.getByRole('heading', { name: '日语刷题' }).waitFor();

// ---------- 词库：手动添加一个词 ----------
await page.getByRole('button', { name: '词库', exact: true }).click();
await page.getByRole('heading', { name: '词库' }).waitFor();
await page.getByRole('button', { name: /添加/ }).click();
await page.locator('#we-jp').fill('こんにちはテスト');
await page.locator('#we-kana').fill('こんにちはてすと');
await page.locator('#we-zh').fill('测试用问候');
await page.locator('#we-pos').fill('问候语');
await page.getByRole('button', { name: '保存' }).click();
await page.getByText('测试用问候').waitFor();
await shot('07-words.png');
console.log('manual word added');

// 刷新后数据仍在（IndexedDB 持久化）
await page.reload({ waitUntil: 'networkidle' });
await page.getByRole('heading', { name: '刷题' }).waitFor();
const statsText = await page.locator('.head-stats').innerText();
console.log('after reload stats:', statsText.replace(/\s+/g, ' '));
if (!statsText.includes(String(BASE_WORDS + 1))) {
  throw new Error(`expected ${BASE_WORDS + 1} words after reload, got: ${statsText}`);
}

// ---------- PWA：Service Worker + 离线 ----------
const swState = await page.evaluate(async () => {
  const reg = await navigator.serviceWorker.ready;
  return { scope: reg.scope, active: Boolean(reg.active) };
});
console.log('sw ready:', JSON.stringify(swState));
await page.reload({ waitUntil: 'networkidle' });
const hasController = await page.evaluate(() => Boolean(navigator.serviceWorker.controller));
console.log('sw controller after reload:', hasController);
if (!hasController) throw new Error('service worker is not controlling the page');

await context.setOffline(true);
await page.reload({ waitUntil: 'domcontentloaded' });
await page.getByRole('heading', { name: '日语刷题' }).waitFor({ timeout: 15000 });
console.log('offline reload ok');
await shot('08-offline-home.png');
await context.setOffline(false);

// ---------- 已牢记 / 单条移出 / 撤销 ----------
await page.getByRole('button', { name: '错题本', exact: true }).click();
await page.getByRole('heading', { name: '错题本' }).waitFor();
await page.locator('.entry-card').first().waitFor();
const rowsBefore = await page.locator('.entry-card').count();
console.log('temp rows before remove:', rowsBefore);

await page
  .locator('.entry-card')
  .first()
  .getByRole('button', { name: '移出', exact: true })
  .click();
await page.locator('.toast').waitFor();
console.log('toast:', (await page.locator('.toast').innerText()).replace(/\s+/g, ' '));
await page.waitForTimeout(150);
const rowsAfterRemove = await page.locator('.entry-card').count();
if (rowsAfterRemove !== rowsBefore - 1) {
  throw new Error(`after remove expected ${rowsBefore - 1}, got ${rowsAfterRemove}`);
}
await page.locator('.toast-undo').click();
await page.waitForTimeout(150);
const rowsAfterUndo = await page.locator('.entry-card').count();
if (rowsAfterUndo !== rowsBefore) {
  throw new Error(`after undo expected ${rowsBefore}, got ${rowsAfterUndo}`);
}
console.log('remove + undo ok');

await page
  .locator('.entry-card')
  .first()
  .getByRole('button', { name: '已牢记', exact: true })
  .click();
await page.locator('.toast').waitFor();
await page.waitForTimeout(200);
const rowsAfterMaster = await page.locator('.entry-card').count();
if (rowsAfterMaster !== rowsBefore - 1) {
  throw new Error(`after master expected ${rowsBefore - 1}, got ${rowsAfterMaster}`);
}
console.log('master from wrongbook ok:', (await page.locator('.toast').innerText()).replace(/\s+/g, ' '));

await page.getByRole('tab', { name: '总错题本' }).click();
await page.waitForTimeout(150);
const bigRowsAfterMaster = await page.locator('.entry-card').count();
if (bigRowsAfterMaster !== rowsBefore - 1) {
  throw new Error(`big after master expected ${rowsBefore - 1}, got ${bigRowsAfterMaster}`);
}
console.log('big rows after master:', bigRowsAfterMaster);

// 词库 → 分类 → 已牢记 子视图
await page.getByRole('button', { name: '词库', exact: true }).click();
await page.getByRole('heading', { name: '词库' }).waitFor();
await page.locator('.filter-scroll').getByRole('tab', { name: new RegExp(FIRST_CATEGORY_NAME) }).click();
await page.waitForTimeout(120);
await page.locator('.status-tabs').getByRole('tab', { name: /已牢记/ }).click();
await page.locator('.word-card').first().waitFor();
const masteredCards = await page.locator('.word-card').count();
if (masteredCards !== 1) throw new Error(`expected 1 mastered card, got ${masteredCards}`);
if (!(await page.locator('.word-card').first().innerText()).includes('已牢记')) {
  throw new Error('mastered badge missing');
}
await shot('09-mastered-words.png');
console.log('mastered subtab in words page ok');

// 从编辑器恢复学习
await page.locator('.word-card').first().click();
await page.locator('.check-row input').uncheck();
await page.getByRole('button', { name: '保存' }).click();
await page.waitForTimeout(150);
const masteredAfterRestore = await page.locator('.word-card').count();
if (masteredAfterRestore !== 0) {
  throw new Error(`expected 0 mastered cards after restore, got ${masteredAfterRestore}`);
}
await page.locator('.status-tabs').getByRole('tab', { name: /学习中/ }).click();
const activeCards = await page.locator('.word-card').count();
if (activeCards !== FIRST_CATEGORY_WORDS) {
  throw new Error(`expected ${FIRST_CATEGORY_WORDS} active cards, got ${activeCards}`);
}
console.log('restore learning ok');

// ---------- 刷题页：听发音 + 已牢记跳过 ----------
await page.getByRole('button', { name: '刷题', exact: true }).click();
await page.getByRole('heading', { name: '日语刷题' }).waitFor();
await page.getByRole('button', { name: /开始刷题/ }).click();
await page.locator('.quiz-tools').waitFor();
const listenBtn = page.locator('.tool-btn').filter({ hasText: '听发音' });
if ((await listenBtn.count()) === 0) throw new Error('listen button missing on jp->zh question');
await listenBtn.first().click();
console.log('listen button clicked');
await page.getByRole('button', { name: '已牢记，跳过' }).click();
await page.locator('.toast').waitFor();
console.log('skip ok:', (await page.locator('.toast').innerText()).replace(/\s+/g, ' '));
await page.locator('.quiz-head .icon-btn').click();
await page.getByRole('heading', { name: '日语刷题' }).waitFor();

await page.getByRole('button', { name: '词库', exact: true }).click();
await page.getByRole('heading', { name: '词库' }).waitFor();
await page.locator('.filter-scroll').getByRole('tab', { name: new RegExp(FIRST_CATEGORY_NAME) }).click();
await page.waitForTimeout(120);
await page.locator('.status-tabs').getByRole('tab', { name: /已牢记/ }).click();
await page.waitForTimeout(150);
const masteredAfterSkip = await page.locator('.word-card').count();
if (masteredAfterSkip !== 1) {
  throw new Error(`expected 1 mastered after skip, got ${masteredAfterSkip}`);
}
console.log('skipped word appears under 已牢记');

// ---------- 选项对应词注解 ----------
await page.getByRole('button', { name: '刷题', exact: true }).click();
await page.getByRole('heading', { name: '日语刷题' }).waitFor();
await page.getByRole('button', { name: /开始刷题/ }).click();
await page.locator('.option').first().waitFor();
await page.locator('.option').first().click();
await page.locator('.feedback').waitFor();
await page.locator('.notes-toggle').click();
const notesCount = await page.locator('.option-note').count();
const optionCount = await page.locator('.option').count();
console.log('option notes after expand:', notesCount, 'of', optionCount, 'options');
if (notesCount !== optionCount - 1) {
  throw new Error(`expected ${optionCount - 1} notes, got ${notesCount}`);
}
// 等上一步的撤销提示自动消失，避免遮挡截图
await page
  .locator('.toast')
  .waitFor({ state: 'detached', timeout: 7000 })
  .catch(() => {});
await shot('10-choice-notes.png');
await page.locator('.quiz-head .icon-btn').click();
await page.getByRole('heading', { name: '日语刷题' }).waitFor();

if (errors.length) {
  console.error('Errors collected:', errors);
  process.exitCode = 1;
} else {
  console.log('SMOKE OK');
}
await browser.close();
