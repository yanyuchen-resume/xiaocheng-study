import { test, expect } from '@playwright/test';
test.beforeEach(async ({ page: p }) => {
  await p.setViewportSize({ width: 390, height: 844 });
  await p.goto('/');
  await p.getByText('跳过，先用本地功能').click();
});
test('中断滑动、连续切换与实际帧间隔采样', async ({ page: p }) => {
  const result = await p.evaluate(async () => {
    const track = document.querySelector('.nav-track')!;
    const frames: number[] = [],
      long: number[] = [],
      latency: number[] = [];
    const supported = PerformanceObserver.supportedEntryTypes.includes('longtask');
    const observer = new PerformanceObserver((list) =>
      long.push(...list.getEntries().map((e) => e.duration)),
    );
    if (supported) observer.observe({ type: 'longtask' });
    const frame = () => new Promise<number>((resolve) => requestAnimationFrame(resolve));
    const at = () => track.getBoundingClientRect().x;
    const click = (id: string) => document.getElementById('nav-' + id)!.click();
    const origin = at();
    click('settings');
    await frame();
    for (let i = 0; i < 6; i++) await frame();
    const before = at();
    click('schedule');
    await Promise.resolve();
    const after = at();
    const ids = ['today', 'settings', 'study', 'schedule', 'settings', 'today', 'study'];
    for (let i = 0; i < 42; i++) {
      const start = performance.now();
      if (i % 3 === 0) click(ids[(i / 3) % 7]);
      frames.push(await frame());
      if (i % 3 === 0) latency.push(performance.now() - start);
    }
    for (let i = 0; i < 30; i++) frames.push(await frame());
    observer.disconnect();
    const gaps = frames.slice(1).map((v, i) => v - frames[i]);
    return {
      origin,
      before,
      after,
      sameTrack: track === document.querySelector('.nav-track'),
      supported,
      long,
      latency,
      gaps,
      fps: Math.round((gaps.length * 1000) / (frames.at(-1)! - frames[0])),
      over33ms: gaps.filter((x) => x > 33.34).length,
    };
  });
  console.log('Chromium synthetic DOM clicks, milliseconds', JSON.stringify(result));
  expect(result.sameTrack).toBeTruthy();
  expect(result.before).toBeGreaterThan(result.origin);
  expect(result.after).toBeCloseTo(result.before, 0);
  await expect(p.locator('main')).toHaveCount(1);
  await expect(p.locator('nav [aria-current]')).toHaveText('学习');
  await expect(p.locator('.subject-card')).toHaveCount(10);
  const active = await p.locator('nav [aria-current]').boundingBox();
  expect((await p.locator('.nav-track').boundingBox())!.x).toBeCloseTo(active!.x, 0);
});
test('动效偏好保留、系统优先、回到书架恢复滚动', async ({ page: p }) => {
  await p.click('#nav-settings');
  await p.getByLabel('动效').selectOption('simple');
  await p.reload();
  await expect(p.locator('html')).toHaveAttribute('data-motion', 'simple');
  await p.emulateMedia({ reducedMotion: 'reduce' });
  await p.click('#nav-study');
  await expect(p.locator('.nav-track')).toHaveCSS('transition-duration', '0s');
  await p.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  const y = await p.evaluate(() => window.scrollY);
  expect(y).toBeGreaterThan(0);
  await p.click('#nav-today');
  await p.click('#nav-study');
  await expect.poll(() => p.evaluate(() => window.scrollY)).toBeCloseTo(y, 0);
  await p.click('#nav-settings');
  await p.getByLabel('动效').selectOption('reduce');
  await p.emulateMedia({ reducedMotion: 'no-preference' });
  await expect(p.locator('.nav-track')).toHaveCSS('transition-duration', '0s');
});
test('底部表单防误关、返回焦点、桌面居中、返回事件', async ({ page: p }) => {
  const fab = p.locator('#quick-fab'),
    sheet = p.getByRole('dialog');
  await fab.click();
  await expect(sheet).toBeVisible();
  await expect(p.locator('html')).toHaveCSS('overflow-y', 'hidden');
  await sheet.getByLabel('待办事项').fill('待保存内容');
  await expect
    .poll(async () => {
      const rect = await sheet.boundingBox();
      return rect!.y + rect!.height;
    })
    .toBeCloseTo(844, 0);
  const box = await sheet.boundingBox();
  expect(box!.y + box!.height).toBeCloseTo(844, 0);
  p.once('dialog', (d) => d.dismiss());
  await p.keyboard.press('Escape');
  await expect(sheet.getByLabel('待办事项')).toHaveValue('待保存内容');
  p.once('dialog', (d) => d.accept());
  await p.keyboard.press('Escape');
  await expect(sheet).toHaveCount(0);
  await expect(fab).toBeFocused();
  await p.setViewportSize({ width: 1280, height: 844 });
  await fab.click();
  const desktop = await sheet.boundingBox();
  expect(desktop!.x + desktop!.width / 2).toBeCloseTo(640, 0);
  await p.keyboard.press('Escape');
  await expect(sheet).toHaveCount(0);
  await p.click('#nav-study');
  await p.locator('.subject-card').first().click();
  await p.evaluate(() => window.dispatchEvent(new Event('study-back', { cancelable: true })));
  await expect(p.getByRole('heading', { name: '书架' })).toBeVisible();
});
