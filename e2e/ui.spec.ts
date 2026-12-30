import { test, expect } from '@playwright/test';
test('学科和主题跨刷新', async ({ page: p }) => {
  await p.goto('/');
  await p.getByText('跳过，先用本地功能').click();
  await p.click('#nav-study');
  await expect(p.locator('.subject-card')).toHaveCount(10);
  await p.click('#quick-fab');
  await p.getByLabel('学科名称').fill('数据结构');
  await p.getByText('保存', { exact: true }).click();
  await expect(p.locator('.subject-card')).toHaveCount(11);
  await p.click('#nav-settings');
  await p.locator('.settings-row select').first().selectOption('light');
  await expect(p.locator('html')).toHaveAttribute('data-theme', 'light');
  await p.reload();
  await p.click('#nav-study');
  await expect(p.locator('html')).toHaveAttribute('data-theme', 'light');
  await expect(p.locator('.subject-card')).toHaveCount(11);
});
for (const width of [390, 1280])
  test('四页视觉 ' + width, async ({ page: p }) => {
    await p.setViewportSize({ width, height: 844 });
    await p.clock.setFixedTime('2026-12-28T08:30:00+08:00');
    await p.goto('/');
    await p.getByText('跳过，先用本地功能').click();
    for (const name of ['today', 'schedule', 'study', 'settings']) {
      await p.click('#nav-' + name);
      await expect(p.locator('main')).toHaveCount(1);
      await expect(p).toHaveScreenshot(width + '-' + name + '.png', { animations: 'disabled' });
    }
  });
test('窄屏导航、系统外观与横向溢出', async ({ page: p }) => {
  await p.setViewportSize({ width: 360, height: 800 });
  await p.goto('/');
  await p.getByText('跳过，先用本地功能').click();
  await p.click('#nav-settings');
  await p.locator('.settings-row select').first().selectOption('system');
  for (const colorScheme of ['light', 'dark'] as const) {
    await p.emulateMedia({ colorScheme });
    await expect(p.locator('html')).toHaveAttribute('data-theme', colorScheme);
  }
  for (const name of ['today', 'study', 'schedule', 'settings']) {
    await p.click('#nav-' + name);
    await expect(p.locator('main')).toHaveCount(1);
    expect(await p.locator('main').evaluate((e) => e.scrollWidth - e.clientWidth)).toBeLessThanOrEqual(
      1,
    );
  }
});
