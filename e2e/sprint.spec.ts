import { expect, test, type Page } from '@playwright/test';
async function enter(p: Page) {
  await p.setViewportSize({ width: 360, height: 780 });
  await p.clock.setFixedTime('2026-12-31T08:00:00+08:00');
  await p.goto('/');
  await p.getByText('跳过，先用本地功能').click();
  await p.click('#nav-study');
  await p.getByText('会计学原理', { exact: true }).click();
  await p.getByRole('button', { name: '任务', exact: true }).click();
}
const click = (p: Page, text: string) => p.getByText(text, { exact: true }).click();
test('考前一页纸离线回忆与导出，诊断不能提升独立证据', async ({ page: p }) => {
  await enter(p);
  await click(p, '准备考试');
  await p.getByLabel('说说你的目标').fill('明天考会计学原理，基本没听课，想及格。还有三个小时');
  await click(p, '下一步');
  await expect(p.locator('dialog [type=date]')).toHaveValue('2027-01-01');
  await expect(p.getByLabel(/从现在能学/)).toHaveValue('180');
  await click(p, '确认，开始学习');
  await click(p, '资产和权益');
  await expect(p.getByText(/一起看第一步/)).toBeVisible();
  await click(p, '考前一页纸');
  const dialog = p.getByRole('dialog');
  await expect(dialog).toContainText('资产 = 负债');
  await expect(dialog).not.toContainText('8000');
  await p.getByLabel(/遮住答案/).check();
  await expect(dialog.getByText(/资产 = 负债/)).toBeHidden();
  const file = p.waitForEvent('download');
  await click(p, '保存到本机 · Markdown');
  expect((await file).suggestedFilename()).toMatch(/\.md$/);
  await click(p, '关闭');
  await click(p, '测测自己是否真的学会');
  await expect(p.getByText('考前一页纸')).toHaveCount(0);
  await p.getByLabel('原始作答').fill('8000');
  await p.getByLabel(/独立完成/).check();
  await p.getByLabel(/未见过/).check();
  await click(p, '交卷');
  await expect(p.getByText(/练习做对了/)).toBeVisible();
  await p.context().setOffline(true);
  await p.reload();
  await p.click('#nav-study');
  await p.getByRole('button', { name: '会计学原理 专业核心' }).click();
  await p.getByRole('button', { name: '任务', exact: true }).click();
  await click(p, '考前一页纸');
  await expect(dialog).toContainText('参考结果 8000');
});
test('只剩 8 分钟进入收尾，不自动创建计划或继续诊断', async ({ page: p }) => {
  await enter(p);
  await click(p, '准备考试');
  await p.getByLabel('说说你的目标').fill('还有8分钟');
  await click(p, '下一步');
  await click(p, '确认，开始学习');
  await expect(p.getByText(/先不学新内容/)).toBeVisible();
  await expect(p.getByText(/快速诊断/)).toHaveCount(0);
  await click(p, '停止学习');
  await expect(p.getByText('考前一页纸')).toHaveCount(0);
});
test('校正试卷与重复导入，回跳原始题目', async ({ page: p }) => {
  await enter(p);
  for (const file of ['考卷.txt', '重复.md']) {
    await p.getByLabel('导入资料').setInputFiles({
      name: file,
      mimeType: 'text/plain',
      buffer: Buffer.from('1. 计算总资产（4分）\n2. 所有者权益简答（6分）'),
    });
    if (file.endsWith('txt')) await p.getByText(/往年试卷分析/).click();
    await p.getByRole('button', { name: file + ' · 分析试卷' }).click();
    if (file.endsWith('txt')) {
      await p.getByText(/第 1 道 ·/).click();
      await p
        .getByLabel(/分值（不确定/)
        .first()
        .fill('2');
    }
    await click(p, '保存并重新统计');
  }
  await expect(p.getByText(/已知总分 8/)).toBeVisible();
  await expect(p.getByText(/重复未计入/)).toBeVisible();
  await p.getByText(/考卷.txt · 核对/).click();
  await p.getByText(/第 1 道 ·/).click();
  await p
    .getByText(/打开原文/)
    .first()
    .click();
  await expect(p.getByRole('dialog')).toContainText('计算总资产');
});
test('模拟模型复述拒绝授级，用户明确同意才传输', async ({ page: p }) => {
  await enter(p);
  const requests: string[] = [];
  await p.route('https://retell.test/**', async (r) => {
    requests.push(r.request().postData() || '');
    const content = JSON.stringify({
      matches: '等式',
      missing: '借款',
      errors: '误作利润',
      explanation: '借款需要偿还',
      ...(requests.length === 1 ? { level: 'L5' } : {}),
    });
    await r.fulfill({ json: { choices: [{ message: { content } }] } });
  });
  await p.click('#nav-settings');
  await click(p, '连接 AI 模型');
  await p.getByLabel('模型服务商').selectOption('custom');
  await p.getByLabel(/API 基址/).fill('https://retell.test/v1');
  await p.getByLabel('模型名').fill('mock');
  await click(p, '保存配置');
  await p.getByText(/已保存配置/).waitFor();
  await p.click('#nav-study');
  await p.getByRole('button', { name: '会计学原理 专业核心' }).click();
  await p.getByRole('button', { name: '任务', exact: true }).click();
  await click(p, '刷题练习');
  await click(p, '确认，开始学习');
  await click(p, '用自己的话讲一遍');
  await p.getByLabel('我的复述').fill('借款增加利润');
  expect(requests.length).toBe(0);
  await click(p, '同意发送，帮我找遗漏');
  await expect(p.getByRole('alert')).toContainText('没有采用');
  await click(p, '同意发送，帮我找遗漏');
  await expect(p.getByRole('dialog')).toContainText('借款需要偿还');
  expect(requests[0]).not.toMatch(/8000|政治经济学/);
  await click(p, '去看独立测试');
  await expect(p.locator('.desk')).toContainText('还没有足够的记录');
});
test('讲解安全显示公式与表格，原始资料可回跳', async ({ page: p }) => {
  await enter(p);
  await p.route('https://lesson.test/**', (r) =>
    r.fulfill({
      json: {
        choices: [
          {
            message: {
              content:
                '【讲解】行内 $x^2$\n$$y=2x$$\n【例子】\n|项目|数量|\n|---|---|\n|现金|5|\n【总结】<img src=x onerror=alert(1)>',
            },
          },
        ],
      },
    }),
  );
  await p.click('#nav-settings');
  await click(p, '连接 AI 模型');
  await p.getByLabel('模型服务商').selectOption('custom');
  await p.getByLabel(/API 基址/).fill('https://lesson.test/v1');
  await p.getByLabel('模型名').fill('mock');
  await click(p, '保存配置');
  await p.getByText(/已保存配置/).waitFor();
  await p.click('#nav-study');
  await p.getByRole('button', { name: '会计学原理 专业核心' }).click();
  await p.getByRole('button', { name: '任务', exact: true }).click();
  await p.getByLabel('导入资料').setInputFiles({
    name: '教材.md',
    mimeType: 'text/plain',
    buffer: Buffer.from('# 会计\n资产负债表反映财务状况'),
  });
  await click(p, '刷题练习');
  await click(p, '确认，开始学习');
  await p.getByRole('button', { name: '去聊天', exact: true }).click();
  await p.getByLabel('提问', { exact: true }).fill('资产负债');
  await p.getByRole('button', { name: '确认发送内容', exact: true }).click();
  await click(p, '从本学科查教材');
  await p.getByText(/已找到相关原文/).waitFor();
  await p.getByLabel(/同意本次/).check();
  await click(p, '发送');
  await expect(p.locator('.lesson-blocks math')).toHaveCount(2);
  await expect(p.locator('.lesson-blocks img')).toHaveCount(0);
  await expect(p.locator('.lesson-blocks table')).toContainText('现金');
  await click(p, '用户提供的摘录');
  await click(p, '回到教材原文');
  await expect(p.getByRole('dialog')).toContainText('资产负债表反映财务状况');
});
test('离线借贷平衡示例、输入纠错与测试隔离', async ({ page: p }) => {
  await enter(p);
  await click(p, '刷题练习');
  await click(p, '确认，开始学习');
  await click(p, '动手算一算');
  const dialog = p.getByRole('dialog');
  await dialog.getByLabel(/我的结果/).fill('1/0');
  await expect(dialog).toContainText('请填数字');
  await dialog.getByLabel(/我的结果/).fill('5000+1000');
  await expect(dialog).toContainText('算对了');
  await dialog.getByLabel('新增借款', { exact: false }).press('ArrowRight');
  await expect(dialog).toContainText('1100');
  await click(p, '关闭');
  await click(p, '测测自己是否真的学会');
  await expect(p.getByText('动手算一算')).toHaveCount(0);
});
