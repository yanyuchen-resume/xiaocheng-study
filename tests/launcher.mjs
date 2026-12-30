import { spawn } from 'node:child_process';
import { chromium } from 'playwright';
import assert from 'node:assert/strict';
const server = spawn('python3', ['-B', 'tests/launcher.py'], { stdio: 'inherit' });
const origin = 'http://127.0.0.1:4173';
const b = await chromium.launch({ executablePath: process.env.CHROMIUM });
try {
  for (let i = 0; i < 40; i++) {
    if (
      await fetch(origin + '/_study', { method: 'HEAD' })
        .then((r) => r.status === 204)
        .catch(() => false)
    )
      break;
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  assert.equal(server.exitCode, null);
  const p = await b.newPage();
  p.setDefaultTimeout(6000);
  await p.context().route(/^https:/, (r) => r.abort());
  await p.goto(origin);
  await p.getByText('我已有 API Key').click();
  for (const id of ['zhipu', 'silicon']) {
    await p.getByLabel('模型服务商').selectOption(id);
    await p.getByLabel(/使用本机启动器连接/).check();
    await p.locator('[type=password]').fill('mock-local-test');
    await p.getByLabel(/同意向/).check();
    await p.getByText('测试连接并保存').click();
    await p.getByText(/已连接.*Token 7/).waitFor();
    console.log('PASS browser to local Python, fixed', id, 'upstream mock, streaming and usage');
  }
  const send = async (path, site, auth = 'Bearer mock-local-test', model = 'redirect-fixture') => {
    const r = await fetch(origin + '/_study/' + path, {
      method: 'POST',
      headers: { Origin: site, 'Content-Type': 'application/json', Authorization: auth },
      body: JSON.stringify({
        messages: [{ role: 'user', content: 'Reply OK' }],
        model,
        stream: true,
      }),
      redirect: 'manual',
    });
    assert.equal(await r.text(), '');
    return r.status;
  };
  assert.equal(await send('silicon', 'https://untrusted.test'), 403);
  assert.equal(await send('unknown', origin), 403);
  assert.equal(await send('zhipu', origin, ''), 401);
  assert.equal(await send('zhipu', origin), 502);
  assert.equal(await send('zhipu', origin, undefined, 'billing-fixture'), 402);
  console.log('PASS sanitized billing failure');
  console.log('PASS foreign origins, unknown targets, missing key, redirects denied');
} finally {
  server.kill();
  await b.close();
}
