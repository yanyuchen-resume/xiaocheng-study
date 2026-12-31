import { test, expect } from '@playwright/test';
test('独立考试重载保持、不显示答案、提交后证据', async ({ page: p }) => {
  await p.goto('/');
  await p.getByText('跳过，先用本地功能').click();
  await p.click('#nav-study');
  await p.getByText('会计学原理').click();
  await p.getByRole('button', { name: '任务', exact: true }).click();
  await p.getByText('学习详情与高级设置').click();
  await p.getByLabel('依据或调整理由').fill('自拟');
  await p.getByText('确认范围', { exact: true }).click();
  await p.getByText('测测自己是否真的学会', { exact: true }).click();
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
  await p.getByText('学习详情与高级设置').click();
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
  await p.getByText('跳过，先用本地功能').click();
  await p.click('#nav-settings');
  await p.getByText('连接 AI 模型').click();
  await p.getByLabel('模型服务商').selectOption('custom');
  await p.getByLabel(/API 基址/).fill('https://example.test/v1');
  await p.getByLabel('模型名').fill('test');
  await p.locator('input[type=password]').fill('secret-test');
  await p.getByText('保存配置', { exact: true }).click();
  await expect(p.getByText(/本页已解锁/)).toBeVisible();
  await p.click('#nav-study');
  await p.getByText('会计学原理').click();
  await p.getByRole('button', { name: '任务', exact: true }).click();
  await p.getByText('学习详情与高级设置').click();
  await p.getByRole('combobox', { name: '模式', exact: true }).selectOption('快速答疑');
  await p.getByRole('button', { name: '去聊天', exact: true }).click();
  await p.getByLabel('提问', { exact: true }).fill('权益');
  await p.getByRole('button', { name: '确认发送内容', exact: true }).click();
  await p.getByLabel(/同意本次/).check();
  await p.getByText('发送', { exact: true }).click();
  await expect(p.locator('article').filter({ hasText: '模型反馈' })).toContainText('测试回执');
});
test('独立考试隔离已打开的另一窗口，停止后不得续题', async ({ page: p, context }) => {
  await p.goto('/');
  await p.getByText('跳过，先用本地功能').click();
  await p.click('#nav-study');
  await p.getByText('会计学原理').click();
  await p.getByRole('button', { name: '任务', exact: true }).click();
  await p.getByText('学习详情与高级设置').click();
  await p.getByLabel('依据或调整理由').fill('自拟');
  await p.getByText('确认范围', { exact: true }).click();
  const start = p.getByText('测测自己是否真的学会', { exact: true });
  await start.waitFor();
  const peer = await context.newPage();
  await peer.goto(p.url());
  await peer.click('#nav-settings');
  await start.click();
  await expect(peer.locator('nav')).toHaveCount(0);
  await expect(peer.getByText(/另一窗口/)).toBeVisible();
  await p.getByLabel('原始作答').fill('21');
  await expect
    .poll(async () =>
      p.evaluate(async () => {
        const db = await new Promise<IDBDatabase>((resolve) => {
          const req = indexedDB.open('xiaocheng-study');
          req.onsuccess = () => resolve(req.result);
        });
        return new Promise<string>((resolve) => {
          const q = db.transaction('archive').objectStore('archive').get(1);
          q.onsuccess = () => resolve(q.result.paper.answers[0]);
        });
      }),
    )
    .toBe('21');
  await p.reload();
  await expect(p.getByLabel('原始作答')).toHaveValue('21');
  await p.getByText('停止并作废').click();
  await expect(p.getByText('恢复学习')).toBeVisible();
  await expect(p.getByText('测测自己是否真的学会', { exact: true })).toHaveCount(0);
});
test('教材按次授权，练习冻结评分且不作独立证据', async ({ page: p }) => {
  let calls = 0;
  await p.route('https://example.test/**', async (r) => {
    calls++;
    const payload = r.request().postDataJSON();
    expect(payload.messages[0].content).not.toContain('教材测试片段');
    expect(payload.messages[1].content).toContain('教材测试片段');
    expect(payload.messages[1].content).not.toContain('不发送的下一段');
    await r.fulfill({
      json: {
        usage: { total_tokens: 25 },
        choices: [
          {
            message: {
              content: JSON.stringify({ question: '该笔交易影响哪类账户？', rubric: '标准核验标记' }),
            },
          },
        ],
      },
    });
  });
  await p.goto('/');
  await p.getByText('跳过，先用本地功能').click();
  await p.click('#nav-settings');
  await p.getByText('连接 AI 模型').click();
  await p.getByLabel('模型服务商').selectOption('custom');
  await p.getByLabel(/API 基址/).fill('https://example.test/v1');
  await p.getByLabel('模型名').fill('test');
  await p.getByText('保存配置', { exact: true }).click();
  await expect(p.getByText(/已保存配置/)).toBeVisible();
  await p.click('#nav-study');
  await p.getByText('会计学原理').click();
  await p.getByRole('button', { name: '任务', exact: true }).click();
  await p.getByLabel('导入资料').setInputFiles({
    name: '笔记.md',
    mimeType: 'text/plain',
    buffer: Buffer.from('# 业务\n教材测试片段\n# 其他\n不发送的下一段'),
  });
  await p.getByText('阅读', { exact: true }).click();
  await p.getByText('引用至提问').click();
  await p.getByRole('button', { name: '任务', exact: true }).click();
  await p.getByText('学习详情与高级设置').click();
  await p.getByLabel('依据或调整理由').fill('通用原理');
  await p.getByText('确认范围', { exact: true }).click();
  const practice = p.getByText('按提问生成一道练习');
  await p.getByRole('button', { name: '去聊天', exact: true }).click();
  await p.getByLabel('提问', { exact: true }).fill('账户分类');
  await p.getByRole('button', { name: '确认发送内容', exact: true }).click();
  await expect(practice).toBeDisabled();
  expect(calls).toBe(0);
  await p.getByLabel(/同意本次/).check();
  await practice.click();
  await expect(p.getByLabel('练习作答')).toBeVisible();
  expect(calls).toBe(1);
  await expect(p.getByText(/标准核验标记/)).toHaveCount(0);
  await p.reload();
  await p.locator('.resume-card').click();
  await expect(p.getByText(/标准核验标记/)).toHaveCount(0);
  await p.getByLabel('练习作答').fill('我的原答');
  await p.getByText('提交并核对').click();
  await expect(p.locator('article').filter({ hasText: '模型反馈' })).toContainText('标准核验标记');
  await p.getByRole('button', { name: '任务', exact: true }).click();
  await p.getByText('学习详情与高级设置').click();
  await expect(p.getByText(/暂定 · 未知 · unknown/)).toBeVisible();
  expect(calls).toBe(1);
});
