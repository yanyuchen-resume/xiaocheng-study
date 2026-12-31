import { test, expect } from '@playwright/test';
import { docxSample } from '../tests/word-fixtures';
test('Android 打包路径用模拟端口导出 ICS、原件和备份并恢复', async ({ page: p }) => {
  const root = 'https://kecheng.yycos.com.cn/__study_bundle/';
  await p.context().route(/^https:/, async (route) => {
    const url = route.request().url();
    if (!url.startsWith(root)) return route.abort();
    return route.fulfill({ path: 'dist/' + url.slice(root.length) });
  });
  await p.goto(root + 'index.html');
  await p.getByText('跳过，先用本地功能').click();
  await p.evaluate(() => {
    const { port1, port2 } = new MessageChannel(),
      saved: Record<string, string> = {};
    (window as any).saved = saved;
    let name = '',
      body = '';
    port1.onmessage = ({ data }) => {
      if (data.startsWith('{')) {
        name = JSON.parse(data).name;
        body = '';
      } else if (data === 'end') saved[name] = body;
      else body += data.slice(5);
      port1.postMessage(data === 'end' ? 'saved' : 'next');
    };
    window.postMessage('study-export-v1', location.origin, [port2]);
  });
  const saved = async (ext: string) => {
    const get = () =>
      p.evaluate(
        (ext) =>
          Object.entries((window as any).saved).find(([name]) => name.endsWith(ext))?.[1] as string,
        ext,
      );
    await expect.poll(get).toBeTruthy();
    return Buffer.from(await get(), 'base64');
  };
  await p.click('#nav-schedule');
  await p.getByText('学期设置', { exact: true }).click();
  await p.locator('input[type=date]').fill('2026-12-28');
  await p.getByText('保存学期设置').click();
  await p.getByText('课表导入').click();
  await p.getByLabel('课表内容').fill('数据结构,一,1,2,1-3,楼,师');
  await p.getByText('预览', { exact: true }).click();
  await p.getByText('确认追加').click();
  await p.getByText('导出日历').click();
  expect((await saved('.ics')).toString()).toContain('数据结构');
  await p.click('#nav-study');
  await p.getByText('经济数学').click();
  await p.getByRole('button', { name: '任务', exact: true }).click();
  const raw = Buffer.from('微积分资料'.repeat(5000));
  await p
    .getByLabel('导入资料')
    .setInputFiles({ name: '课件.txt', mimeType: 'text/plain', buffer: raw });
  await p.getByText('阅读', { exact: true }).waitFor();
  await p.getByText('取回原件').click();
  expect((await saved('.txt')).equals(raw)).toBe(true);
  const word = docxSample();
  await p
    .getByLabel('导入资料')
    .setInputFiles({ name: '复习.docx', mimeType: 'application/octet-stream', buffer: word });
  const card = p.locator('.panel').filter({ hasText: '复习.docx' });
  await card.getByText('阅读', { exact: true }).waitFor();
  await card.getByText('取回原件').click();
  expect((await saved('.docx')).equals(word)).toBe(true);
  await p.click('#nav-settings');
  await p.getByText('备份与恢复').click();
  await p.getByText('下载本地备份').click();
  const data = await saved('.study');
  p.once('dialog', (d) => d.accept());
  await Promise.all([
    p.waitForEvent('load'),
    p
      .getByLabel(/恢复 .study/)
      .setInputFiles({ name: '测试.study', mimeType: 'application/octet-stream', buffer: data }),
  ]);
  await p.click('#nav-study');
  await p.getByText('经济数学').click();
  await p.getByRole('button', { name: '任务', exact: true }).click();
  await p.locator('.panel').filter({ hasText: '课件.txt' }).getByText('阅读', { exact: true }).click();
  await expect(p.locator('article')).toContainText('微积分资料');
  await p.getByText('关闭', { exact: true }).click();
  await card.getByText('阅读', { exact: true }).click();
  await expect(p.locator('article')).toContainText('市场均衡价格');
});
