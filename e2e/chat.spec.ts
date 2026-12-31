import { test, expect, type Page } from '@playwright/test';

const tap = (p: Page, name: string) => p.getByRole('button', { name, exact: true }).click();
async function shelf(p: Page) {
  await p.goto('/');
  await tap(p, '跳过，先用本地功能');
  await p.click('#nav-study');
  await tap(p, '会计学原理 专业核心');
}

test('学科直接进入聊天，连接引导与资料往返留住草稿，不串学科', async ({ page: p }) => {
  await p.setViewportSize({ width: 390, height: 844 });
  await shelf(p);
  const prompt = p.getByLabel('提问', { exact: true });
  await expect(prompt).toBeInViewport({ ratio: 1 });
  await expect(p.locator('#bottom-dock')).toBeHidden();
  await prompt.fill('借款怎么记？');
  await tap(p, '连接 AI');
  await tap(p, '返回学科');
  await expect(prompt).toHaveValue('借款怎么记？');
  await tap(p, '添加或引用资料');
  await expect(p.getByLabel('导入资料')).toBeAttached();
  await p.evaluate(() => window.dispatchEvent(new Event('study-back', { cancelable: true })));
  await expect(prompt).toHaveValue('借款怎么记？');
  await tap(p, '返回书架');
  await p.getByText('经济数学', { exact: true }).click();
  await expect(prompt).toHaveValue('');
  await expect(p.locator('.transcript')).not.toContainText('借款怎么记');
});

test('首次快速答疑按次确认，回车不直发，关闭撤销同意，回复可重开', async ({ page: p }) => {
  const calls: string[] = [];
  await p.route('https://chat.test/**', async (r) => {
    calls.push(r.request().postData()!);
    await r.fulfill({
      json: { choices: [{ message: { content: '【讲解】借款增加现金，也增加负债。' } }] },
    });
  });
  await shelf(p);
  const prompt = p.getByLabel('提问', { exact: true });
  await prompt.fill('借款会增加利润吗？');
  await tap(p, '连接 AI');
  await p.getByText('我已有 API Key').click();
  await p.getByLabel('模型服务商').selectOption('custom');
  await p.getByLabel(/API 基址/).fill('https://chat.test/v1');
  await p.getByLabel('模型名').fill('mock');
  await tap(p, '保存配置');
  await p.getByText(/已保存配置/).waitFor();
  await tap(p, '返回学科');
  await expect(prompt).toHaveValue('借款会增加利润吗？');
  await prompt.press('Shift+Enter');
  await expect(p.getByRole('dialog')).toHaveCount(0);
  await prompt.press('Enter');
  const consent = p.getByLabel(/同意本次/);
  await consent.check();
  await p.keyboard.press('Escape');
  await expect(p.getByRole('dialog')).toHaveCount(0);
  await tap(p, '确认发送内容');
  await expect(consent).not.toBeChecked();
  await expect(p.getByRole('button', { name: '发送', exact: true })).toBeDisabled();
  expect(calls).toHaveLength(0);
  await consent.check();
  await tap(p, '发送');
  await expect(p.locator('.chat-flow')).toContainText('也增加负债');
  expect(calls).toHaveLength(1);
  expect(calls[0]).toContain('快速答疑');
  await p.reload();
  await p.locator('.resume-card').click();
  await expect(p.locator('.chat-flow')).toContainText('也增加负债');
  await tap(p, '学习记录');
  await expect(p.getByText(/累计 1 轮问答/)).toBeInViewport();
  expect(calls).toHaveLength(1);
});

for (const width of [320, 390, 1280])
  test('聊天输入框适配放大字体和缩小视口 ' + width, async ({ page: p }) => {
    await p.setViewportSize({ width, height: 800 });
    await p.emulateMedia({ reducedMotion: 'reduce' });
    await shelf(p);
    await p.addStyleTag({ content: 'html{font-size:125%!important}' });
    const box = p.locator('.composer');
    await expect(box).toBeInViewport({ ratio: 1 });
    await p.getByLabel('提问', { exact: true }).fill('示例'.repeat(100));
    await p.setViewportSize({ width, height: 358 });
    await expect(box).toBeInViewport({ ratio: 1 });
    await expect(p.locator('.chat-room')).toHaveJSProperty('scrollWidth', width);
    await tap(p, '任务');
    await expect(p.getByText('准备考试', { exact: true })).toBeVisible();
    await tap(p, '聊天');
    await expect(p.getByLabel('提问', { exact: true })).toHaveValue('示例'.repeat(100));
  });

test('从聊天配置官方模型，保存后可直接确认，刷新后重新锁定', async ({ page: p }) => {
  const sent: string[] = [];
  await p.context().route(/^https:/, (r) => {
    sent.push(r.request().url());
    return r.abort();
  });
  await shelf(p);
  await p.getByLabel('提问', { exact: true }).fill('借款');
  await tap(p, '连接 AI');
  await p.getByText('我已有 API Key').click();
  await p.getByLabel('模型服务商').selectOption('deepseek');
  await p.locator('[type=password]').fill('mock-session-key');
  await p.getByText('高级设置', { exact: true }).click();
  await tap(p, '保存配置');
  await p.getByText(/本页已解锁/).waitFor();
  await tap(p, '返回学科');
  await tap(p, '确认发送内容');
  await expect(p.getByRole('dialog')).toContainText('DeepSeek');
  await expect(p.getByRole('dialog')).not.toContainText('mock-session-key');
  await tap(p, '关闭');
  await p.reload();
  await p.click('#nav-study');
  await tap(p, '会计学原理 专业核心');
  await expect(p.getByRole('button', { name: '连接 AI', exact: true })).toBeVisible();
  expect(sent).toHaveLength(0);
});
