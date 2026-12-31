import { test, expect } from '@playwright/test';
for (const [subject, answer, solution] of [
  ['经济数学', '23', '代入 5 得 23'],
  ['政治经济学', '50', '除以可变资本'],
]) {
  test(subject + ' 交卷前隐藏解析，刷新保留声明', async ({ page: p }) => {
    await p.goto('/');
    await p.getByText('跳过，先用本地功能').click();
    await p.click('#nav-study');
    await p.getByText(subject, { exact: true }).click();
    await p.getByRole('button', { name: '任务', exact: true }).click();
    await p.getByText('学习详情与高级设置').click();
    await p.getByLabel('依据或调整理由').fill('自主选择');
    await p.getByText('确认范围', { exact: true }).click();
    await p.getByText('测测自己是否真的学会', { exact: true }).click();
    const helped = subject === '政治经济学';
    if (helped) await p.getByLabel(/使用了提示/).check();
    await p.getByLabel('原始作答').fill(answer);
    await expect
      .poll(() =>
        p.evaluate(async () => {
          const db = await new Promise<IDBDatabase>((resolve) => {
            const r = indexedDB.open('xiaocheng-study');
            r.onsuccess = () => resolve(r.result);
          });
          const r = db.transaction('archive').objectStore('archive').get(1);
          return new Promise((resolve) => {
            r.onsuccess = () => {
              db.close();
              resolve(r.result.paper.answers[0]);
            };
          });
        }),
      )
      .toBe(answer);
    await p.reload();
    await expect(p.getByLabel('原始作答')).toHaveValue(answer);
    await expect(p.locator('main')).not.toContainText(solution);
    if (helped) await expect(p.getByLabel(/独立完成/)).toBeDisabled();
    else await p.getByLabel(/独立完成/).check();
    await p.getByLabel(/未见过/).check();
    await p.getByText('交卷', { exact: true }).click();
    await expect(p.getByText(solution, { exact: false }).first()).toBeVisible();
    await p.getByText('学习详情与高级设置').click();
    await expect(p.getByText('暂定 · 未知 · ' + (helped ? 'L2' : 'L3'))).toBeVisible();
  });
}
