import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM });
const url = process.argv[2] || 'http://127.0.0.1:4198/';
const production = url.startsWith('https:');
const dir = production ? '/tmp/' : 'evidence/harness2/';
try {
  const p = await browser.newPage({
    viewport: { width: 390, height: 844 },
    reducedMotion: 'reduce',
    timezoneId: 'Asia/Shanghai',
  });
  const errors = [];
  p.on('pageerror', (e) => errors.push(e.message));
  const click = (t) => p.getByText(t, { exact: true }).click();
  await p.goto(url);
  const src = await p.locator('script[src]').first().getAttribute('src');
  console.log(url, src, new Date().toISOString());
  assert((await readFile('dist/index.html', 'utf8')).includes(src));
  await click('跳过，先用本地功能');
  await p.click('#nav-settings');
  await p.locator('.settings-row select').first().selectOption('light');
  await p.waitForFunction(() => navigator.serviceWorker.controller);
  await p.reload();
  await p.click('#nav-study');
  await p.getByRole('button', { name: '会计学原理 专业核心' }).click();
  await p.getByRole('button', { name: '任务', exact: true }).click();
  await click('准备考试');
  await p.getByLabel('说说你的目标').fill('明天考会计学原理，我基本没听课，想及格。还有 30 分钟');
  await click('下一步');
  await click('确认，开始学习');
  await p.getByText('快速诊断 · 不计成绩').waitFor();
  await p.locator('.desk').evaluate((e) => e.scrollIntoView({ block: 'start' }));
  await p.screenshot({ path: dir + 'sprint.png' });
  await click('资产和负债');
  await click('考前一页纸');
  await p.getByRole('dialog').getByText('核心关系').waitFor();
  await p.screenshot({ path: dir + 'sheet.png' });
  await p.pdf({ path: dir + 'sheet.pdf', format: 'A4' });
  await click('关闭');
  await p.context().setOffline(true);
  await p.reload();
  await p.click('#nav-study');
  await p.getByRole('button', { name: '会计学原理 专业核心' }).click();
  await p.getByRole('button', { name: '任务', exact: true }).click();
  await p.getByText(/这一步做对了/).waitFor();
  await click('动手算一算');
  await p.getByLabel(/我的结果/).fill('6000');
  await p.getByText(/算对了/).waitFor();
  assert(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  assert.deepEqual(errors, []);
  console.log(
    'PASS matching build, returning user, sprint diagnostic, sheet, offline reload, lab and viewport',
  );
} finally {
  await browser.close();
}
