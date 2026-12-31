import { test, expect } from '@playwright/test';
test('导入预览、重载和重复迁移', async ({ page: p }) => {
  await p.clock.setFixedTime('2026-12-28T08:30:00+08:00');
  await p.goto('/');
  await p.getByText('跳过，先用本地功能').click();
  await p.click('#nav-schedule');
  await p.getByText('学期设置', { exact: true }).click();
  await p.locator('input[type=date]').fill('2026-12-28');
  await p.getByText('保存学期设置').click();
  for (let n = 0; n < 2; n++) {
    await p.getByText('课表导入').click();
    await p.getByLabel('课表内容').fill('数据结构,一,1,2,1-3,8-16单,楼,师');
    await p.getByText('预览', { exact: true }).click();
    if (!n) {
      await p.getByText('确认追加').click();
      await expect(p.locator('.tt-course')).toHaveCount(1);
      await p.reload();
      await expect(p.locator('.class-name')).toHaveText('数据结构');
      await p.click('#nav-schedule');
    } else await expect(p.getByRole('status')).toContainText('跳过重复 1');
  }
});
test('确认学习计划并从历史恢复', async ({ page: p }) => {
  await p.clock.setFixedTime('2026-12-28T08:30:00+08:00');
  await p.goto('/');
  await p.getByText('跳过，先用本地功能').click();
  await p.click('#nav-schedule');
  await p.getByText('学期设置', { exact: true }).click();
  await p.locator('input[type=date]').fill('2026-12-28');
  await p.getByText('保存学期设置').click();
  await p.click('#nav-study');
  await p.getByText('会计学原理').click();
  await p.getByRole('button', { name: '任务', exact: true }).click();
  await p.getByText('学习详情与高级设置').click();
  await p.getByRole('combobox', { name: '模式' }).selectOption('长期学习');
  await p.getByLabel('依据或调整理由').fill('自拟');
  await p.getByText('确认范围', { exact: true }).click();
  await p.getByText('测测自己是否真的学会', { exact: true }).waitFor();
  await p.click('#nav-today');
  await p.getByText('安排今天的学习').click();
  await p.locator('[type=time]').first().fill('09:00');
  await p.locator('[type=time]').last().fill('10:00');
  await p.getByLabel('想学哪门课').selectOption({ index: 1 });
  await p.getByText('给出建议').click();
  await p.getByText('确认安排').click();
  await expect(p.getByText('取消计划')).toBeVisible();
  await p.reload();
  await expect(p.getByText('取消计划')).toBeVisible();
});
