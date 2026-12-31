import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { docSample, docxSample } from '../tests/word-fixtures';

async function enter(page: Page) {
  await page.click('#nav-study');
  await page.getByText('会计学原理', { exact: true }).click();
  await page.getByRole('button', { name: '任务', exact: true }).click();
}
const click = (page: Page, text: string) => page.getByText(text, { exact: true }).click();

test('Word 离线导入、检索、阅读笔记、备份恢复、引用和原件取回', async ({ page, context, browser }) => {
  await page.setViewportSize({ width: 360, height: 780 });
  await page.goto('/');
  await click(page, '跳过，先用本地功能');
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  await context.setOffline(true);
  await page.reload();
  await enter(page);
  const picker = page.getByLabel('导入资料');
  await expect(picker).toHaveAttribute('accept', /\.docx,\.doc,/);
  const bytes = docxSample();
  await picker.setInputFiles({ name: '学习.DOCX', mimeType: 'application/octet-stream', buffer: bytes });
  await click(page, '阅读');
  await expect(page.locator('article')).toContainText('市场均衡价格');
  await page.getByLabel('查找正文').fill('补充');
  await expect(page.getByText('1 段匹配')).toBeVisible();
  await page.getByRole('button', { name: '2', exact: true }).click();
  await expect(page.locator('article')).toContainText('<img src=x>');
  await expect(page.locator('article img')).toHaveCount(0);
  await page.getByLabel('本页笔记').fill('分段笔记');
  await click(page, '保存划线或笔记');
  await expect(page.getByText('分段笔记', { exact: true })).toBeVisible();
  await click(page, '关闭');
  await page.click('#nav-settings');
  await click(page, '备份与恢复');
  const backup = page.waitForEvent('download');
  await click(page, '下载本地备份');
  const other = await browser.newPage();
  await other.goto(page.url());
  await click(other, '跳过，先用本地功能');
  await other.click('#nav-settings');
  await click(other, '备份与恢复');
  other.once('dialog', (d) => d.accept());
  const file = await (await backup).path();
  await Promise.all([
    other.waitForEvent('load'),
    other.getByLabel(/恢复 .study/).setInputFiles({
      name: '档案.study',
      mimeType: 'application/octet-stream',
      buffer: await readFile(file),
    }),
  ]);
  await enter(other);
  const original = other.waitForEvent('download');
  await click(other, '取回原件');
  expect((await readFile(await (await original).path())).equals(bytes)).toBe(true);
  await click(other, '阅读');
  await expect(other.locator('article')).toContainText('复习笔记');
  await expect(other.getByText('分段笔记', { exact: true })).toBeVisible();
  await click(other, '引用至提问');
  await expect(other.getByText(/摘录已留在这里/)).toBeVisible();
  await other.close();
});
test('旧版 DOC 可阅读，损坏和空白文件保留原件但不生成索引', async ({ page }) => {
  await page.goto('/');
  await click(page, '跳过，先用本地功能');
  await enter(page);
  const picker = page.getByLabel('导入资料');
  await picker.setInputFiles({ name: '旧版.doc', mimeType: 'application/msword', buffer: docSample() });
  await click(page, '阅读');
  await expect(page.locator('article')).toContainText('供求关系显示文字');
  await click(page, '关闭');
  await picker.setInputFiles({
    name: '损坏.docx',
    mimeType: 'application/octet-stream',
    buffer: Buffer.from('corrupt'),
  });
  await expect(page.getByText(/本地原件 · 无法解析/)).toBeVisible();
  await picker.setInputFiles({
    name: '无字.docx',
    mimeType: 'application/octet-stream',
    buffer: docxSample(''),
  });
  await expect(page.getByText(/本地原件 · 未识别文字/)).toBeVisible();
  await expect(page.getByText('阅读', { exact: true })).toHaveCount(1);
  await expect(page.getByText('取回原件', { exact: true })).toHaveCount(3);
});

test('Word 摘录逐次授权，仅发送选中段落给模拟服务商', async ({ page }) => {
  const calls: string[] = [];
  await page.context().route(/^https:/, async (route) => {
    calls.push(route.request().postData() || '');
    await route.fulfill({ json: { choices: [{ message: { content: '模拟教学回答' } }] } });
  });
  await page.goto('/');
  await click(page, '跳过，先用本地功能');
  await page.click('#nav-settings');
  await click(page, '连接 AI 模型');
  await page.getByLabel('模型服务商').selectOption('custom');
  await page.getByLabel(/API 基址/).fill('https://study.test/v1');
  await page.getByLabel('模型名').fill('mock');
  await click(page, '保存配置');
  await page.getByText(/已保存配置/).waitFor();
  await enter(page);
  await page
    .getByLabel('导入资料')
    .setInputFiles({ name: '讲义.docx', mimeType: 'application/octet-stream', buffer: docxSample() });
  await page.getByText('阅读', { exact: true }).waitFor();
  await click(page, '学习详情与高级设置');
  await page.getByLabel('依据或调整理由').fill('课堂笔记');
  await click(page, '确认范围');
  await click(page, '阅读');
  await click(page, '引用至提问');
  await page.getByLabel('提问', { exact: true }).fill('用一句话解释');
  await page.getByRole('button', { name: '确认发送内容', exact: true }).click();
  const send = page.getByRole('button', { name: '发送', exact: true });
  await expect(send).toBeDisabled();
  expect(calls).toHaveLength(0);
  await page.getByLabel(/同意本次/).check();
  await send.click();
  await expect.poll(() => calls.length).toBe(1);
  expect(calls[0]).toContain('市场均衡价格');
  expect(calls[0]).toContain('讲义.docx');
  expect(calls[0]).not.toMatch(/复习笔记|私密批注|已删除|隐藏/);
});
