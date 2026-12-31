import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM });
try {
  const url = process.argv[2] || 'http://127.0.0.1:4198/';
  const p = await browser.newPage({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' });
  const errors = [];
  p.on('pageerror', (e) => errors.push(e.message));
  p.setDefaultTimeout(12000);
  const tap = (name) => p.getByRole('button', { name, exact: true }).click();
  const capture = async (name) => {
    const size = await p.locator('.composer').boundingBox();
    const view = p.viewportSize();
    assert(size && size.y + size.height <= view.height && size.x + size.width <= view.width);
    assert(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    console.log('PASS', name, view, size);
    const dir = url.startsWith('https:') ? '/tmp/xcchat-' : 'evidence/chat/';
    await p.screenshot({ path: dir + name + '.png', animations: 'disabled' });
  };
  await p.goto(url);
  const asset = await p.locator('script[src]').first().getAttribute('src');
  console.log(url, asset, new Date().toISOString());
  assert((await readFile('dist/index.html', 'utf8')).includes(asset));
  await tap('跳过，先用本地功能');
  await p.click('#nav-settings');
  await p.getByText('连接 AI 模型').click();
  await p.getByLabel('模型服务商').selectOption('custom');
  await p.getByLabel(/API 基址/).fill('https://chat.test/v1');
  await p.getByLabel('模型名').fill('mock');
  await tap('保存配置');
  await p.getByText(/已保存配置/).waitFor();
  await p.click('#nav-study');
  await tap('会计学原理 专业核心');
  await capture('dark');
  await tap('返回书架');
  await p.click('#nav-settings');
  await p.locator('.settings-row select').first().selectOption('light');
  await p.click('#nav-study');
  await tap('会计学原理 专业核心');
  await capture('light');
  await p.setViewportSize({ width: 1280, height: 800 });
  await capture('desktop');
  await p.setViewportSize({ width: 390, height: 844 });
  let calls = 0;
  await p.route('https://chat.test/**', async (r) => {
    calls++;
    assert(r.request().postData().includes('快速答疑'));
    await r.fulfill({
      json: {
        choices: [
          {
            message: {
              content:
                '【讲解】借来的钱要还。现金增加的同时，负债也增加了，所以利润不会改变。\n【例子】借入 1,000 元，银行存款增加 1,000 元，同时多了一笔 1,000 元的借款。',
            },
          },
        ],
      },
    });
  });
  await p.getByLabel('提问', { exact: true }).fill('为什么借款不会增加利润？');
  await tap('确认发送内容');
  assert.equal(calls, 0);
  await p.getByLabel(/同意本次/).check();
  await tap('发送');
  await p.locator('.chat-flow .lesson-blocks').waitFor();
  assert.equal(calls, 1);
  await capture('answer-mock');
  await p.waitForFunction(() => navigator.serviceWorker.controller);
  await p.context().setOffline(true);
  await p.reload();
  await p.locator('.resume-card').click();
  await p.locator('.chat-flow .lesson-blocks').waitFor();
  assert.deepEqual(errors, []);
  console.log('PASS confirmed mock question, offline reopen, no page errors');
} finally {
  await browser.close();
}
