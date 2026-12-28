import { test, expect } from '@playwright/test';
test('独立考试重载保持、不显示答案、提交后证据', async ({ page: p }) => {
  await p.goto('/');
  await p.click('#nav-study');
  await p.getByText('会计学原理').click();
  await p.getByLabel('依据或调整理由').fill('自拟');
  await p.getByText('确认范围', { exact: true }).click();
  await p.getByText('独立测试', { exact: true }).click();
  await p.getByLabel('原始作答').waitFor();
  await p.reload();
  await expect(p.getByLabel('原始作答')).toBeVisible();
  await expect(p.locator('nav')).toHaveCount(0);
  await expect(p.getByText(/借款增加资产/)).toHaveCount(0);
  await p.getByLabel('原始作答').fill('8000');
  await p.getByLabel(/独立完成/).check();
  await p.getByLabel(/未见过/).check();
  await p.getByText('交卷', { exact: true }).click();
  await expect(p.getByText(/借款增加资产/).first()).toBeVisible();
  await expect(p.getByText(/暂定 · 未知 · L3/)).toBeVisible();
});
test('兼容接口协议夹具与最小上下文', async ({ page: p }) => {
  await p.route('https://example.test/**', async (route) => {
    expect(route.request().headers().authorization).toBe('Bearer secret-test');
    expect(route.request().postData()).not.toContain('政治经济学');
    await route.fulfill({
      contentType: 'text/event-stream',
      body: 'data: {"choices":[{"delta":{"content":"测试回执"}}]}\n\ndata: [DONE]\n\n',
    });
  });
  await p.goto('/');
  await p.click('#nav-settings');
  await p.getByText('连接 AI 模型').click();
  await p.getByLabel(/API 基址/).fill('https://example.test/v1');
  await p.getByLabel('模型名').fill('test');
  await p.locator('input[type=password]').fill('secret-test');
  await p.getByText('保存配置', { exact: true }).click();
  await expect(p.getByText(/本页已解锁/)).toBeVisible();
  await p.click('#nav-study');
  await p.getByText('会计学原理').click();
  await p.getByRole('combobox', { name: '模式', exact: true }).selectOption('快速答疑');
  await p.getByLabel('提问', { exact: true }).fill('权益');
  await p.getByLabel(/同意本次/).check();
  await p.getByText('发送', { exact: true }).click();
  await expect(p.locator('article').filter({ hasText: '模型反馈' })).toContainText('测试回执');
});
