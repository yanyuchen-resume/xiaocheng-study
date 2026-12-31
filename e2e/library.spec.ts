import { test, expect } from '@playwright/test';
test('Markdown 持久化、跨章、笔记、不执行标签', async ({ page: p }) => {
  async function open() {
    await p.click('#nav-study');
    await p.getByText('会计学原理').click();
    await p.getByRole('button', { name: '任务', exact: true }).click();
  }
  await p.goto('/');
  await p.getByText('跳过，先用本地功能').click();
  await open();
  await p.getByLabel('导入资料').setInputFiles({
    name: '课程.md',
    mimeType: 'text/plain',
    buffer: Buffer.from('# 章一\n业务\n# 章二\n<img src=x>'),
  });
  await p.getByText('阅读', { exact: true }).click();
  await p.getByText('下一页').click();
  await expect(p.locator('article')).toContainText('<img');
  await p.getByPlaceholder('本页笔记').fill('笔记证据');
  await p.getByText('保存划线或笔记').click();
  await expect(p.getByText('笔记证据')).toBeVisible();
  await p.reload();
  await open();
  await p.getByText('阅读', { exact: true }).click();
  await expect(p.locator('article')).toContainText('章二');
  await expect(p.getByText('笔记证据')).toBeVisible();
  await expect(p.locator('article img')).toHaveCount(0);
});
test('真实文本 PDF 及空白 PDF', async ({ page: p, context }) => {
  const source = await context.newPage();
  await p.goto('/');
  await p.getByText('跳过，先用本地功能').click();
  await p.click('#nav-study');
  await p.getByText('经济数学').click();
  await p.getByRole('button', { name: '任务', exact: true }).click();
  for (const text of ['', 'PDF TEST']) {
    await source.setContent('<p>' + text + '</p>');
    await p
      .getByLabel('导入资料')
      .setInputFiles({ name: 'book.pdf', mimeType: 'application/pdf', buffer: await source.pdf() });
    if (!text) {
      await expect(p.getByText(/未识别文字/)).toBeVisible();
      await p.getByRole('button', { name: '查看原版', exact: true }).click();
      await expect(p.locator('canvas')).toBeVisible();
      await expect(p.getByText('引用至提问')).toHaveCount(0);
      await p.getByText('关闭', { exact: true }).click();
    } else {
      await p.getByText('阅读', { exact: true }).click({ timeout: 6000 });
      await expect(p.locator('article')).toContainText(text);
    }
  }
});
test('原版 PDF 渲染图形、翻页、搜索、笔记及重开', async ({ page: p, context }) => {
  await p.setViewportSize({ width: 360, height: 780 });
  const source = await context.newPage();
  await source.setContent(
    '<style>@page{size:400px 600px;margin:0}body{margin:0}h1{margin:0;height:230px;background:#f00}</style><h1>FIRST</h1><h1 style="break-before:page;background:#00f">SECOND</h1>',
  );
  const buffer = await source.pdf({
    outline: true,
    tagged: true,
    printBackground: true,
    preferCSSPageSize: true,
  });
  async function open() {
    await p.click('#nav-study');
    await p.getByText('经济数学').click();
    await p.getByRole('button', { name: '任务', exact: true }).click();
  }
  await p.goto('/');
  await p.getByText('跳过，先用本地功能').click();
  await open();
  await p
    .getByLabel('导入资料')
    .setInputFiles({ name: '图形.pdf', mimeType: 'application/pdf', buffer });
  await p.getByText('阅读', { exact: true }).click();
  await p.getByText('原版模式', { exact: true }).click();
  const pixel = (page: number) =>
    p
      .locator('canvas[aria-label="原版第 ' + page + ' 页"]')
      .evaluate((c: HTMLCanvasElement) => [
        ...c.getContext('2d')!.getImageData(Math.floor(c.width / 2), Math.floor(c.height / 4), 1, 1)
          .data,
      ]);
  expect(await pixel(1)).toEqual([255, 0, 0, 255]);
  await p.getByText('下一页').click();
  expect(await pixel(2)).toEqual([0, 0, 255, 255]);
  await p.getByLabel('PDF 目录').selectOption('0');
  expect(await pixel(1)).toEqual([255, 0, 0, 255]);
  await p.getByLabel('PDF 目录').selectOption('1');
  expect(await pixel(2)).toEqual([0, 0, 255, 255]);
  await p.getByText('放大两倍').click();
  await expect
    .poll(() => p.locator('.sheet').evaluate((el) => el.scrollWidth > el.clientWidth))
    .toBe(true);
  await p.getByPlaceholder('本页笔记').fill('蓝色图');
  await p.getByText('保存划线或笔记').click();
  await expect(p.getByText('蓝色图', { exact: true })).toBeVisible();
  await p.reload();
  await open();
  await p.getByText('阅读', { exact: true }).click();
  await expect(p.locator('article')).toContainText('SECOND');
  await p.getByPlaceholder('查找正文').fill('FIRST');
  await p.getByRole('button', { name: '1', exact: true }).click();
  await expect(p.locator('article')).toContainText('FIRST');
  await expect(p.getByText('蓝色图', { exact: true })).toBeVisible();
});
test('未保存的笔记能取消翻页，保存后才反馈成功', async ({ page: p }) => {
  await p.goto('/');
  await p.getByText('跳过，先用本地功能').click();
  await p.click('#nav-study');
  await p.getByText('经济数学').click();
  await p.getByRole('button', { name: '任务', exact: true }).click();
  await p.getByLabel('导入资料').setInputFiles({
    name: 'book.md',
    mimeType: 'text/plain',
    buffer: Buffer.from('# 一\n123\n# 二\n456'),
  });
  await p.getByText('阅读', { exact: true }).click();
  await p.getByPlaceholder('本页笔记').fill('未保存');
  p.once('dialog', (d) => d.dismiss());
  await p.getByText('下一页').click();
  await expect(p.getByPlaceholder('本页笔记')).toHaveValue('未保存');
  await expect(p.locator('dialog article')).toContainText('123');
  await p.getByText('保存划线或笔记').click();
  await expect(p.locator('dialog [role=status]')).toContainText('已保存在本机');
  await p.getByText('下一页').click();
  await expect(p.locator('dialog article')).toContainText('456');
  await expect(p.locator('dialog [role=status]')).toHaveCount(0);
});
