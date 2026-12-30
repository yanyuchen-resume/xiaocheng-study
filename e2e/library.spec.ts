import { test, expect } from '@playwright/test';
test('Markdown 持久化、跨章、笔记、不执行标签', async ({ page: p }) => {
  async function open() {
    await p.click('#nav-study');
    await p.getByText('会计学原理').click();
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
  for (const text of ['', 'PDF TEST']) {
    await source.setContent('<p>' + text + '</p>');
    await p
      .getByLabel('导入资料')
      .setInputFiles({ name: 'book.pdf', mimeType: 'application/pdf', buffer: await source.pdf() });
    if (!text) await expect(p.getByText(/未识别文字/)).toBeVisible();
    else {
      await p.getByText('阅读', { exact: true }).click({ timeout: 6000 });
      await expect(p.locator('article')).toContainText(text);
    }
  }
});
