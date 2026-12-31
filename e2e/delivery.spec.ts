import { test, expect } from '@playwright/test';
import { readFile } from 'node:fs/promises';
test('生产离线启动，TXT 和普通备份跨上下文恢复', async ({ page: p, context, browser }) => {
  await p.goto('/');
  await p.getByText('跳过，先用本地功能').click();
  await p.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  await context.setOffline(true);
  await p.reload();
  await p.click('#nav-study');
  await p.getByText('会计学原理').click();
  await p.getByRole('button', { name: '任务', exact: true }).click();
  await p
    .getByLabel('导入资料')
    .setInputFiles({ name: '真实.txt', mimeType: 'text/plain', buffer: Buffer.from('offline-body') });
  await p.getByText('阅读', { exact: true }).click();
  await expect(p.locator('article')).toContainText('offline-body');
  await p.getByText('关闭', { exact: true }).click();
  await p.click('#nav-settings');
  await p.getByText('连接 AI 模型').click();
  await p.getByLabel('模型服务商').selectOption('custom');
  await p.getByLabel(/API 基址/).fill('https://example.test/v1');
  await p.getByLabel('模型名').fill('test');
  await p.locator('input[type=password]').fill('fake-secret');
  await p.getByText('保存配置', { exact: true }).click();
  await expect(p.getByText(/本页已解锁/)).toBeVisible();
  await p.getByText('备份与恢复').click();
  const pending = p.waitForEvent('download');
  await p.getByText('下载本地备份').click();
  const path = await (await pending).path();
  const bytes = await readFile(path);
  expect(bytes.toString()).not.toMatch(/fake-secret|example.test/);
  const other = await browser.newPage();
  await other.goto(p.url());
  await other.getByText('跳过，先用本地功能').click();
  await other.click('#nav-settings');
  await other.getByText('备份与恢复').click();
  const restore = other.getByLabel(/恢复 .study/);
  await restore.setInputFiles({
    name: 'bad.study',
    mimeType: 'application/octet-stream',
    buffer: bytes.subarray(0, 60),
  });
  await expect(other.getByText(/未更改本机数据/)).toBeVisible();
  other.once('dialog', (d) => d.accept());
  await Promise.all([
    other.waitForEvent('load'),
    restore.setInputFiles({ name: 'good.study', mimeType: 'application/octet-stream', buffer: bytes }),
  ]);
  await other.click('#nav-study');
  await other.getByText('会计学原理').click();
  await other.getByRole('button', { name: '任务', exact: true }).click();
  await other.getByText('阅读', { exact: true }).click();
  await expect(other.locator('article')).toContainText('offline-body');
  await other.close();
});
test('Chromium 安装条件和静态缓存', async ({ page: p, context }) => {
  await p.goto('/');
  await p.getByText('跳过，先用本地功能').click();
  await p.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  const cdp = await context.newCDPSession(p);
  await cdp.send('Page.enable');
  const report = await cdp.send('Page.getInstallabilityErrors');
  expect(report.installabilityErrors).toEqual([]);
  const files = await p.evaluate(async () => {
    const names = await caches.keys();
    const c = await caches.open(names[0]);
    return (await c.keys()).map((r) => r.url);
  });
  expect(files.some((x) => x.endsWith('.mjs') && x.includes('pdf.worker'))).toBe(true);
  expect(files.some((x) => x.includes('completions'))).toBe(false);
});
test('仅清理测试上下文，确认词错误保留原件', async ({ page: p }) => {
  await p.goto('/');
  await p.getByText('跳过，先用本地功能').click();
  await p.click('#nav-study');
  await p.getByText('会计学原理').click();
  await p.getByRole('button', { name: '任务', exact: true }).click();
  await p
    .getByLabel('导入资料')
    .setInputFiles({ name: 'fixture.txt', mimeType: 'text/plain', buffer: Buffer.from('fixture') });
  await p.getByText('阅读', { exact: true }).waitFor();
  const files = () =>
    p.evaluate(
      async () =>
        new Promise<number>((resolve) => {
          const open = indexedDB.open('xiaocheng-study');
          open.onsuccess = () => {
            const db = open.result;
            const q = db.transaction('files').objectStore('files').count();
            q.onsuccess = () => {
              resolve(q.result);
              db.close();
            };
          };
        }),
    );
  await p.click('#nav-settings');
  await p.getByText('备份与恢复').click();
  p.once('dialog', (d) => d.accept('取消'));
  await p.getByText('清空本机数据').click();
  expect(await files()).toBe(2);
  p.once('dialog', (d) => d.accept('确认清空'));
  await Promise.all([p.waitForEvent('load'), p.getByText('清空本机数据').click()]);
  await expect(p.locator('#nav-study')).toBeVisible();
  expect(await files()).toBe(0);
});
test('缓存更新提示不打断正在进行的测试', async ({ page: p }) => {
  await p.goto('/');
  await p.getByText('跳过，先用本地功能').click();
  await p.waitForFunction(() => navigator.serviceWorker.controller);
  await p.click('#nav-study');
  await p.getByText('会计学原理').click();
  await p.getByRole('button', { name: '任务', exact: true }).click();
  await p.getByText('学习详情与高级设置').click();
  await p.getByLabel('依据或调整理由').fill('自拟');
  await p.getByText('确认范围', { exact: true }).click();
  await p.getByText('测测自己是否真的学会', { exact: true }).click();
  await p.getByLabel('原始作答').fill('123');
  await p.evaluate(async () => {
    await navigator.serviceWorker.register('./sw.js?next');
  });
  await p.waitForFunction(async () => !!(await navigator.serviceWorker.getRegistration())?.waiting);
  await expect(p.getByText(/更新已就绪/)).toHaveCount(0);
  await expect(p.getByLabel('原始作答')).toHaveValue('123');
  await p.getByText('交卷', { exact: true }).click();
  await expect(p.getByText(/更新已就绪/)).toBeVisible();
});
