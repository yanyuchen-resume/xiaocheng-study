import { test, expect } from 'vitest';
import { pack, unpack, validate } from '../src/backup';
import { initial, schema, uuid } from '../src/model';
import { unlock } from '../src/gateway';
test('版本、配置隔离与损坏拒绝', async () => {
  const s = initial();
  s.provider = { base: 'https://example.test', model: 'abc', stream: true };
  unlock(s.provider.base, 'sentinel-api-key');
  const b = await pack(s, async () => new Blob());
  expect(await b.text()).not.toMatch(/sentinel-api-key|example.test/);
  expect((await unpack(b)).data.subjects).toEqual(s.subjects);
  await expect(unpack(b.slice(0, -1))).rejects.toThrow();
  expect(() => schema.parse({ ...s, version: 99 })).toThrow();
  expect(() => schema.parse({ ...s, apiKey: 'test' })).toThrow();
  s.subjects.push(s.subjects[0]);
  expect(() => validate(s)).toThrow();
});
test('原件与索引完整性', async () => {
  const s = initial(),
    id = uuid();
  s.books.push({
    id,
    subject: s.subjects[0].id,
    title: 'a.txt',
    size: 3,
    status: '已索引',
    chapters: ['1'],
    notes: [],
    pos: 0,
    kind: '教材',
  });
  const b = await pack(s, async (k) => new Blob([k === id ? 'abc' : '["abc"]']));
  expect(await (await unpack(b)).files.get(id)?.text()).toBe('abc');
  await expect(unpack(new Blob([b.slice(0, -1), 'x']))).rejects.toThrow();
});
test('清单外引用不可恢复', () => {
  const s = initial();
  s.courses.push({
    id: uuid(),
    d: 1,
    s: 1,
    l: 1,
    n: '测试',
    t: '',
    r: '',
    parity: '全',
    seg: [[1, 2]],
    subject: uuid(),
  });
  expect(() => validate(s)).toThrow();
});
