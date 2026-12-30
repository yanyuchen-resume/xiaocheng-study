// Supply an unpacked historical web dist directory. Only synthetic browser data is used.
import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM });
try {
  const p = await browser.newPage({ serviceWorkers: 'block' });
  p.setDefaultTimeout(9000);
  let root = process.argv[2];
  assert(root);
  await p.route('**/*', async (r) => {
    const u = new URL(r.request().url());
    if (
      u.origin !== 'https://study.test' ||
      !/^\/(assets\/)?[\w.-]*$/.test(u.pathname) ||
      u.pathname.includes('..')
    )
      return r.abort();
    const path = join(root, u.pathname === '/' ? 'index.html' : u.pathname);
    try {
      await r.fulfill({
        body: await readFile(path),
        contentType: path.endsWith('.html')
          ? 'text/html; charset=utf-8'
          : path.endsWith('.js')
            ? 'text/javascript'
            : path.endsWith('.css')
              ? 'text/css'
              : 'application/octet-stream',
      });
    } catch {
      await r.fulfill({ status: 404 });
    }
  });
  const read = () =>
    p.evaluate(
      () =>
        new Promise((resolve, reject) => {
          const o = indexedDB.open('xiaocheng-study');
          o.onsuccess = () => {
            const db = o.result;
            const q = db.transaction('archive').objectStore('archive').get(1);
            q.onsuccess = () => {
              db.close();
              resolve(q.result);
            };
            q.onerror = () => reject(q.error);
          };
        }),
    );
  await p.goto('https://study.test/');
  await p.getByText('跳过，先用本地功能').click();
  await p.click('#nav-study');
  await p.getByText('会计学原理').click();
  await p
    .getByLabel('导入资料')
    .setInputFiles({ name: 'old.md', mimeType: 'text/plain', buffer: Buffer.from('old book body') });
  await p.getByText('阅读', { exact: true }).waitFor();
  await p.getByLabel('依据或调整理由').fill('自拟');
  await p.getByText('确认范围', { exact: true }).click();
  await p.getByText('独立测试', { exact: true }).click();
  await p.getByLabel('原始作答').fill('8000');
  for (let i = 0; i < 40 && (await read()).paper.answers[0] !== '8000'; i++) await p.waitForTimeout(50);
  const old = await read();
  assert.equal(old.version, 1);
  assert.equal(old.paper.answers[0], '8000');
  root = 'dist';
  await p.reload();
  assert.equal(await p.getByLabel('原始作答').inputValue(), '8000');
  assert.equal((await read()).version, 1);
  await p.getByLabel(/独立完成/).check();
  await p.getByLabel(/未见过/).check();
  await p.getByText('交卷', { exact: true }).click();
  await p.getByText('学习详情与高级设置').click();
  await p.getByText(/暂定 · 未知 · L3/).waitFor();
  const current = await read();
  assert.equal(current.version, 2);
  assert.deepEqual(current.subjects, old.subjects);
  assert.deepEqual(current.books, old.books);
  assert.deepEqual(current.profiles[0].history[0].questions, old.paper.questions);
  await p.getByText('阅读', { exact: true }).click();
  assert.match(await p.locator('article').first().innerText(), /old book body/);
  console.log(
    'PASS v1 to v2 same-origin upgrade, pending paper, original response, L3, book content and IDs',
  );
} finally {
  await browser.close();
}
