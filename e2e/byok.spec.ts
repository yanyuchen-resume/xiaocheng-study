import { test, expect, type Page } from '@playwright/test';
import { available } from '../src/providers';
test.use({ serviceWorkers: 'block' });
async function first(p: Page) {
  await p.clock.setFixedTime('2026-12-30T12:10:00+08:00');
  await p.goto('/');
  await expect(p.getByText('欢迎使用小城 Study')).toBeVisible();
}
async function archive(p: Page) {
  return p.evaluate(
    () =>
      new Promise<any>((resolve) => {
        const open = indexedDB.open('xiaocheng-study');
        open.onsuccess = () => {
          const db = open.result;
          const r = db.transaction('archive').objectStore('archive').get(1);
          r.onsuccess = () => {
            resolve(r.result);
            db.close();
          };
        };
      }),
  );
}
async function fits(p: Page) {
  await expect
    .poll(() => p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth))
    .toBe(0);
}
for (const width of [360, 1280]) {
  test('首次引导与官方步骤，跳过后可从设置重入 ' + width, async ({ page: p }) => {
    await p.setViewportSize({ width, height: 820 });
    await first(p);
    await fits(p);
    await expect(p).toHaveScreenshot('welcome-' + width + '.png', { animations: 'disabled' });
    await p.getByText('我是大学生').click();
    await p.getByText('阿里云百炼', { exact: true }).click();
    await expect(p.locator('ol li')).toHaveCount(8);
    await expect(p.locator('ol a').filter({ hasText: '验证学生身份' })).toHaveAttribute(
      'href',
      /myaccount.console.aliyun.com/,
    );
    await expect(p.locator('ol a').filter({ hasText: '创建 API Key' })).toHaveAttribute(
      'href',
      /cn-beijing\/model\/settings\/api-key/,
    );
    await expect(p.locator('a:not([rel~="noreferrer"])')).toHaveCount(0);
    await fits(p);
    await p.getByText('我已准备好密钥').click();
    await expect(p.getByLabel('模型服务商')).toHaveValue('bailian');
    await fits(p);
    await p.getByText('跳过，先用本地功能').click();
    await p.reload();
    await p.click('#nav-settings');
    await p.getByText('连接 AI 模型').click();
    await p.getByText('学生权益与免费模型指南').click();
    await p.getByText('我想使用免费模型').click();
    await p.getByText('THUDM/GLM-Z1-9B-0414').click();
    await fits(p);
    await p.getByText('我已准备好密钥').click();
    await expect(p.getByLabel('推荐模型')).toHaveValue('THUDM/GLM-Z1-9B-0414');
    await fits(p);
  });
}
test('跨年过期活动停止推荐，核验过期不展示免费标价', async ({ page: p }) => {
  await p.clock.setFixedTime('2027-02-01T03:00:00Z');
  await p.goto('/');
  await p.getByText('我想使用免费模型').click();
  await expect(p.locator('.choice').filter({ hasText: '腾讯云' })).toContainText('已过期');
  await p.getByText('智谱 AI', { exact: true }).click();
  await expect(p.getByText('我已准备好密钥')).toHaveCount(0);
  await expect(p.locator('main')).not.toContainText('官方标价免费');
});
test('四家 P0 仅按授权请求，失败保留旧连接，跨模型不改档案，刷新锁定', async ({ page: p }) => {
  const log: string[] = [],
    calls: { url: string; auth: string; body: any }[] = [];
  p.on('console', (m) => log.push(m.text()));
  let fail = false;
  await p.context().route(/^https:/, async (route) => {
    const r = route.request();
    calls.push({ url: r.url(), auth: r.headers().authorization, body: r.postDataJSON() });
    if (fail)
      return route.fulfill({ status: 401, json: { error: { message: 'mock-credential-rejected' } } });
    await route.fulfill({
      contentType: 'text/event-stream',
      body: 'data: {"choices":[{"delta":{"content":"测试回复"}}]}\n\ndata: {"usage":{"total_tokens":42},"choices":[]}\n\ndata: [DONE]\n\n',
    });
  });
  await first(p);
  await p.getByText('我已有 API Key').click();
  const key = p.locator('[type=password]'),
    probe = p.getByText('测试连接并保存'),
    consent = p.getByLabel(/同意向/);
  async function connect(id: string) {
    await p.getByLabel('模型服务商').selectOption(id);
    await expect(key).toHaveValue('');
    await key.fill('mock-credential-' + id);
    await expect(probe).toBeDisabled();
    await consent.check();
    await probe.click();
    await expect(p.getByRole('status')).toContainText('Token 42');
    await expect(key).toHaveValue('');
  }
  const [ali, glm, sf, ds] = available;
  await connect(ali.id);
  expect(calls).toHaveLength(1);
  await p.getByRole('button', { name: '开始学习' }).click();
  await p.getByText('会计学原理').click();
  await p.getByRole('button', { name: '任务', exact: true }).click();
  await p.getByLabel('导入资料').setInputFiles({
    name: '自拟案例.md',
    mimeType: 'text/plain',
    buffer: Buffer.from('本地保留的案例'),
  });
  await p.getByText('阅读', { exact: true }).waitFor();
  await p.getByText('学习详情与高级设置').click();
  await p.getByLabel('依据或调整理由').fill('自拟');
  await p.getByText('确认范围', { exact: true }).click();
  await p.getByText('测测自己是否真的学会', { exact: true }).click();
  await p.getByLabel('原始作答').fill('5');
  await p.getByText('交卷', { exact: true }).click();
  await p.getByRole('button', { name: '去聊天', exact: true }).click();
  await p.getByLabel('提问', { exact: true }).fill('交易分析');
  await p.getByRole('button', { name: '确认发送内容', exact: true }).click();
  await expect(p.getByLabel(/同意本次/)).toBeVisible();
  await p.getByLabel(/同意本次/).check();
  await p.getByText('发送', { exact: true }).click();
  await expect(p.locator('article').filter({ hasText: '模型反馈' })).toContainText('测试回复');
  expect(calls[1].body.messages[0].role).toBe('system');
  expect(calls[1].body.messages[0].content).toContain('学习导师');
  expect(JSON.stringify(calls)).not.toContain('本地保留的案例');
  await p.getByRole('button', { name: '返回书架', exact: true }).click();
  const snap = await archive(p);
  expect(snap.profiles[0].history[0].marks[0]).toBe('错误');
  expect(snap.books).toHaveLength(1);
  await p.click('#nav-settings');
  await p.getByText('连接 AI 模型').click();
  await p.getByLabel('模型服务商').selectOption(ds.id);
  await key.fill('mock-credential-rejected');
  await consent.check();
  await p.getByLabel('推荐模型').selectOption(ds.models[1]);
  await expect(probe).toBeDisabled();
  await consent.check();
  fail = true;
  await probe.click();
  await expect(p.getByRole('status')).toContainText('认证失败');
  expect(await archive(p)).toEqual(snap);
  await p.getByLabel('模型服务商').selectOption(ali.id);
  await expect(key).toHaveAttribute('placeholder', /已解锁/);
  fail = false;
  for (const provider of [glm, sf, ds]) {
    await connect(provider.id);
    const call = calls.at(-1)!;
    expect(call.url).toBe(provider.base + '/chat/completions');
    expect(call.auth).toBe('Bearer mock-credential-' + provider.id);
    expect(call.body).toEqual({
      model: provider.models[0],
      stream: true,
      messages: [{ role: 'user', content: 'Reply OK' }],
    });
  }
  expect(calls).toHaveLength(6);
  const end = await archive(p);
  expect(end).toEqual({
    ...snap,
    rev: snap.rev + 3,
    provider: end.provider,
    savedProviders: end.savedProviders,
  });
  expect(end.savedProviders.map((x: any) => x.base)).toEqual([sf.base, glm.base, ali.base]);
  expect(
    JSON.stringify(end) +
      log.join('') +
      (await p.evaluate(() => JSON.stringify(localStorage) + JSON.stringify(sessionStorage))),
  ).not.toContain('mock-credential-');
  await p.getByText('删除本页密钥').click();
  await expect(p.getByRole('status')).toContainText('已清除');
  await expect(key).not.toHaveAttribute('placeholder', /已解锁/);
  await connect(ali.id);
  await p.reload();
  await p.click('#nav-settings');
  await p.getByText('连接 AI 模型').click();
  await expect(key).toHaveValue('');
  await expect(p.getByText('删除本页密钥')).toHaveCount(0);
  await expect(p.getByLabel('模型服务商')).toHaveValue(ali.id);
  await p.click('#nav-study');
  await p.getByText('会计学原理', { exact: true }).last().click();
  await p.getByRole('button', { name: '任务', exact: true }).click();
  await p.getByText('阅读', { exact: true }).click();
  await expect(p.getByText('本地保留的案例', { exact: true })).toBeVisible();
});
test('取消和更改地址不会保存或串用旧凭据', async ({ page: p }) => {
  let resolve!: () => void;
  const release = new Promise<void>((r) => (resolve = r));
  await p.context().route(/^https:/, async (route) => {
    await release;
    await route.abort();
  });
  await first(p);
  await p.getByText('我已有 API Key').click();
  await p.locator('[type=password]').fill('only-test');
  await p.getByText('高级设置').click();
  await p.getByLabel(/API 基址/).fill('https://example.test/v1');
  await expect(p.locator('[type=password]')).toHaveValue('');
  await p.getByLabel(/同意向/).check();
  const pending = p.waitForRequest('https://example.test/**');
  await p.getByText('测试连接并保存').click();
  await pending;
  await p.getByText('取消测试').click();
  resolve();
  await expect(p.getByRole('status')).toContainText('已取消');
  expect((await archive(p)).provider).toBeUndefined();
});

for (const width of [320, 390, 1280]) {
  test('已有档案在设置直接查看大学生权益并返回 ' + width, async ({ page: p }) => {
    await p.setViewportSize({ width, height: 844 });
    await first(p);
    await p.getByText('跳过，先用本地功能').click();
    await p.click('#nav-settings');
    const selects = p.locator('.settings-row select');
    await selects.first().selectOption('light');
    await p.getByLabel('主题色').selectOption('mist-blue');
    await expect(p.locator('html')).toHaveAttribute('data-accent', 'mist-blue');
    const before = await archive(p);
    await p.reload();
    await p.click('#nav-settings');
    const card = p.getByRole('button', { name: /大学生权益/ });
    await expect(card).toBeInViewport({ ratio: 1 });
    await expect(p.getByLabel('模型服务商')).not.toBeVisible();
    await fits(p);
    if (width === 390) {
      await expect(p).toHaveScreenshot('student-settings-light.png', { animations: 'disabled' });
    }
    await card.press('Enter');
    const students = p.getByRole('heading', { name: '大学生权益' });
    await expect(students).toBeFocused();
    await p.getByText('阿里云百炼', { exact: true }).click();
    await expect(p.locator('ol a').filter({ hasText: '验证学生身份' })).toBeVisible();
    const back = p.getByRole('button', { name: '返回', exact: true });
    await back.click();
    await p.getByText('查看无需学生认证的方案').click();
    await expect(p.getByRole('heading', { name: '免费模型与新人额度' })).toBeVisible();
    await back.click();
    await expect(students).toBeVisible();
    await back.click();
    await expect(card).toBeFocused();
    expect(await archive(p)).toEqual(before);
  });
}
test('学生页只强调有效的抵扣金，未确认的七家可展开', async ({ page: p }) => {
  await p.setViewportSize({ width: 390, height: 844 });
  await first(p);
  await p.getByText('我是大学生').click();
  await expect(p.getByText('300 元学生抵扣金')).toBeVisible();
  await expect(p.getByRole('link', { name: /去官网领取/ })).toHaveAttribute(
    'href',
    'https://university.aliyun.com/',
  );
  await expect(p.getByText('查看无需学生认证的方案')).toBeInViewport();
  await expect(p.getByText('智谱 AI')).toBeHidden();
  await fits(p);
  await expect(p).toHaveScreenshot('student-claim.png', { animations: 'disabled' });
  await p.getByText(/其他 7 家/).click();
  await expect(p.locator('details .choice')).toHaveCount(7);
  await p.getByText('智谱 AI').click();
  await expect(p.getByText(/此项未列为可用权益/)).toBeVisible();
});
test('学生权益过复核期无领取链接', async ({ page: p }) => {
  await p.clock.setFixedTime('2027-02-01T03:00:00Z');
  await p.goto('/');
  await p.getByText('我是大学生').click();
  await expect(p.getByText(/目前暂无已核实/)).toBeVisible();
  await expect(p.getByText(/去官网领取/)).toHaveCount(0);
});
