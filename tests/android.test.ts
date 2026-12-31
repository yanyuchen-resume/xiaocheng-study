import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import { exportToDevice } from '../src/android';
const source = (name: string) => readFileSync('android/' + name, 'utf8');
test('Android HTTPS、收紧权限、只允许打包入口和定向端口', () => {
  const m = source('AndroidManifest.xml'),
    root = 'src/com/yanyuchen/xiaochengstudy/',
    a = source(root + 'MainActivity.java'),
    b = source(root + 'ExportPort.java');
  expect(m).toContain('usesCleartextTraffic="false"');
  expect(m).toContain('allowBackup="false"');
  expect(m.match(/android.permission.\w+/g)).toEqual(['android.permission.INTERNET']);
  for (const rule of [
    'MIXED_CONTENT_NEVER_ALLOW',
    'setAcceptThirdPartyCookies(web, false)',
    'setAllowContentAccess(false)',
    'setAllowFileAccess(false)',
    'Uri.parse(ORIGIN)',
    'HOME.equals',
    'ACTION_OPEN_DOCUMENT',
    'ACTION_VIEW',
  ])
    expect(a).toContain(rule);
  expect(a + b).not.toMatch(
    /addJavascriptInterface|SslErrorHandler|Log\.|printStackTrace|\.endsWith\("\.yycos/,
  );
  for (const rule of [
    'application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'ACTION_CREATE_DOCUMENT',
    'ACTION_SEND',
    'FLAG_GRANT_READ_URI_PERMISSION',
    'getContentResolver().openOutputStream',
  ])
    expect(b).toContain(rule);
});
test.each(['课程.ics', '小城.study', '原件.pdf', '笔记.md', '课件.txt', '资料.docx', '练习.doc'])(
  '模拟 Android 分块保存 %s，逐字节一致',
  async (name) => {
    const { port1, port2 } = new MessageChannel();
    const src = Buffer.alloc(123457, 187),
      blocks: Buffer[] = [];
    port2.onmessage = ({ data }) => {
      if (data.startsWith('{')) expect(JSON.parse(data)).toEqual({ name, size: src.length });
      else if (data.startsWith('data:')) blocks.push(Buffer.from(data.slice(5), 'base64'));
      port2.postMessage(data === 'end' ? 'saved' : 'next');
    };
    try {
      await exportToDevice(port1, name, new Blob([src]));
      expect(blocks.length).toBe(3);
      expect(Buffer.concat(blocks).equals(src)).toBe(true);
    } finally {
      port1.close();
      port2.close();
    }
  },
);
test('取消或过早返回成功不能标记成功', async () => {
  for (const msg of ['cancelled', 'saved', 'error']) {
    const { port1, port2 } = new MessageChannel();
    port2.onmessage = () => port2.postMessage(msg);
    await expect(exportToDevice(port1, 'a.study', new Blob(['x']))).rejects.toThrow();
    port1.close();
    port2.close();
  }
});
