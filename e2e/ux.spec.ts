import { expect, test, type Page } from '@playwright/test';
async function enter(p: Page) {
  await p.setViewportSize({ width: 360, height: 780 });
  await p.clock.setFixedTime('2026-12-28T08:30:00+08:00');
  await p.goto('/');
  await p.getByText('跳过，先用本地功能').click();
}
const click = (p: Page, text: string) => p.getByText(text, { exact: true }).click();
test('首次使用 · 设学期、排课、考试、资料、复习、错题、恢复和计划', async ({ page: p }) => {
  await enter(p);
  await click(p, '导入我的课表 ›');
  await click(p, '学期设置');
  const dialog = p.getByRole('dialog');
  await expect(dialog).not.toContainText('移动');
  await dialog.locator('[type=date]').fill('2026-12-30');
  await expect(dialog).toContainText('周一 2026-12-28');
  await click(p, '保存学期设置');
  await click(p, '添加课程');
  await p.getByLabel('课程名').fill('经济数学');
  await click(p, '保存课程');
  await click(p, '学期设置');
  await dialog.locator('[type=date]').fill('2027-01-04');
  await expect(dialog).toContainText('经济数学 · 首次上课 2026-12-28');
  const save = dialog.getByText('保存学期设置');
  await expect(save).toBeDisabled();
  await dialog.getByRole('checkbox').check();
  await expect(save).toBeEnabled();
  await dialog.locator('[type=date]').fill('2026-12-21');
  await expect(save).toBeDisabled();
  await dialog.getByRole('checkbox').check();
  await save.click();
  await p.click('#nav-today');
  await p.click('#quick-fab');
  await expect(dialog.getByLabel('截止日期')).toBeVisible();
  await click(p, '考试');
  await dialog.getByLabel('考试科目').fill('经济数学期末');
  await dialog.getByLabel('考试日期').fill('2027-01-05');
  await dialog.getByLabel('关联学科').selectOption({ label: '经济数学' });
  await click(p, '确认日期并保存');
  await expect(p.locator('.todo-title')).toHaveText('经济数学期末');
  await click(p, '去选一门课');
  await p.getByRole('button', { name: /经济数学 数学与统计/ }).click();
  await expect(p.getByLabel('依据或调整理由')).toBeHidden();
  await p
    .getByLabel('导入资料')
    .setInputFiles({ name: '复习.txt', mimeType: 'text/plain', buffer: Buffer.from('课堂笔记') });
  await click(p, '阅读');
  await click(p, '关闭');
  await expect(p.getByText(/上次打开/)).toBeVisible();
  await click(p, '准备考试');
  await expect(dialog).toContainText('2027-01-05');
  await p.getByLabel('说说你的目标').fill('下周考试，及格就好');
  await click(p, '下一步');
  await expect(p.getByLabel('学习目标', { exact: true })).toHaveValue('下周考试，及格就好');
  await click(p, '确认，开始学习');
  await click(p, '测测自己是否真的学会');
  await p.getByLabel('原始作答').fill('0');
  await click(p, '交卷');
  await expect(p.locator('.feedback')).toContainText('错误');
  await click(p, '复习巩固');
  await expect(p.getByText(/次交卷/)).toBeVisible();
  await p.reload();
  await click(p, '安排今天的学习');
  await p.locator('[type=time]').first().fill('09:00');
  await p.locator('[type=time]').last().fill('11:00');
  await p.locator('select').selectOption({ index: 1 });
  await click(p, '给出建议');
  await click(p, '确认安排');
  await expect(p.locator('.suggestion')).toContainText('30 分钟');
  await expect(p.locator('.suggestion')).toContainText('10:00–10:30');
  await click(p, '开始学习');
  await click(p, '继续上次学习');
  await expect(p.locator('.feedback')).toContainText('错误');
  await click(p, '连接 AI，查看学生权益');
  await expect(p.getByText('我是大学生')).toBeVisible();
});
test('模型只返回建议，拒绝额外字段，未经确认不改目标范围', async ({ page: p }) => {
  await enter(p);
  const requests: string[] = [];
  await p.route('https://ux.test/**', async (r) => {
    requests.push(r.request().postData() || '');
    const suggestion = {
      goal: '学会计算',
      topic: '导数',
      ...(requests.length === 1 ? { level: 'L5' } : {}),
    };
    await r.fulfill({ json: { choices: [{ message: { content: JSON.stringify(suggestion) } }] } });
  });
  await p.click('#nav-settings');
  await click(p, '连接 AI 模型');
  await p.getByLabel('模型服务商').selectOption('custom');
  await p.getByLabel(/API 基址/).fill('https://ux.test/v1');
  await p.getByLabel('模型名').fill('mock');
  await click(p, '保存配置');
  await p.getByText(/已保存配置/).waitFor();
  await p.click('#nav-study');
  await p.getByRole('button', { name: /经济数学 数学与统计/ }).click();
  await click(p, '系统学习');
  await p.getByLabel('说说你的目标').fill('想复习求导');
  expect(requests).toEqual([]);
  await click(p, '同意发送，请 AI 帮我整理');
  await expect(p.getByRole('alert')).toContainText('没能读懂');
  await click(p, '同意发送，请 AI 帮我整理');
  await expect(p.getByLabel('这次要学什么')).toHaveValue('导数');
  await expect(p.locator('.desk')).not.toContainText('学会计算');
  await p.getByLabel('这次要学什么').fill('复合函数求导');
  await click(p, '确认，开始学习');
  await expect(p.locator('.desk')).toContainText('复合函数求导');
  await expect(p.locator('.desk')).toContainText('还没有足够');
  expect(requests).toHaveLength(2);
});
