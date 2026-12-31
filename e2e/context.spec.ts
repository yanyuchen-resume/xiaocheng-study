import { test, expect } from '@playwright/test';
test('重新进入后按次授权连续教学与教材，停止无需网络', async ({ page: p }) => {
  const calls: any[] = [];
  await p.context().route(/^https:/, async (route) => {
    calls.push(route.request().postDataJSON());
    await route.fulfill({ json: { choices: [{ message: { content: '本地模拟反馈' } }] } });
  });
  await p.goto('/');
  await p.getByText('跳过，先用本地功能').click();
  await p.click('#nav-settings');
  await p.getByText('连接 AI 模型').click();
  await p.getByLabel('模型服务商').selectOption('custom');
  await p.getByLabel(/API 基址/).fill('https://study.test/v1');
  await p.getByLabel('模型名').fill('mock');
  await p.getByText('保存配置', { exact: true }).click();
  await p.getByText(/已保存配置/).waitFor();
  await p.click('#nav-study');
  await p.getByText('会计学原理').click();
  await p.getByRole('button', { name: '任务', exact: true }).click();
  await p.getByLabel('导入资料').setInputFiles({
    name: '原文.md',
    mimeType: 'text/plain',
    buffer: Buffer.from('# 借款\n借款产生负债\n# 第二章\n不应发送此段'),
  });
  await p.getByText('阅读', { exact: true }).waitFor();
  await p.getByText('学习详情与高级设置').click();
  await p.getByLabel('依据或调整理由').fill('自拟');
  await p.getByText('确认范围', { exact: true }).click();
  await p.getByText(/学习档案 · 错题与复习/).click();
  await p.getByLabel(/个人学习记忆/).fill('先讲实例');
  await p.getByLabel(/个人学习记忆/).blur();
  const ask = p.getByLabel('提问', { exact: true }),
    allow = p.getByLabel(/同意本次/),
    send = p.getByRole('button', { name: '发送', exact: true });
  await p.getByRole('button', { name: '去聊天', exact: true }).click();
  await ask.fill('解释权益');
  await p.getByRole('button', { name: '确认发送内容', exact: true }).click();
  await allow.check();
  await send.click();
  await p.getByRole('button', { name: '仍有疑问' }).click();
  await p.getByText('标为已解决').waitFor();
  expect(JSON.stringify(calls[0])).not.toContain('先讲实例');
  await p.reload();
  await p.locator('.resume-card').click();
  await ask.fill('借款');
  await p.getByRole('button', { name: '确认发送内容', exact: true }).click();
  await allow.check();
  await p.getByLabel('连续教学', { exact: true }).check();
  await expect(send).toBeDisabled();
  await p.getByText('从本学科查教材').click();
  await p.getByText(/已找到相关原文/).waitFor();
  await allow.check();
  await send.click();
  await expect.poll(() => calls.length).toBe(2);
  const content = calls[1].messages[1].content;
  for (const word of ['先讲实例', '解释权益', '本地模拟反馈', '借款产生负债'])
    expect(content).toContain(word);
  expect(content).not.toContain('不应发送此段');
  await ask.fill('停止');
  await p.getByText('立即停止', { exact: true }).click();
  await expect(p.getByText('恢复学习')).toBeVisible();
  expect(calls.length).toBe(2);
});
