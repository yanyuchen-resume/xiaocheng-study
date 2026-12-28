import { test, expect, vi, afterEach } from 'vitest';
import { uid, grade, fresh, freeze, level, node, script, wrong } from '../src/harness';
import { chat, valid } from '../src/gateway';
function setup() {
  const p = fresh(uid());
  p.focus = uid();
  p.scope.push({ node, id: p.focus, time: 1, level: '核心', rank: 'P0', reason: '测试' });
  return p;
}
test('停止和范围锁定', () => {
  const p = setup();
  p.phase = '已停止';
  expect(() => freeze(p, 5)).toThrow();
  expect(() => script(p, '会计')).toThrow();
  p.phase = '学习';
  p.scope[0].level = '暂缓';
  expect(() => freeze(p, 5)).toThrow();
});
test('独立证据、重题、时限、隔离', () => {
  const p = setup(),
    a = freeze(p, 10);
  a.answers = ['8000'];
  expect(() => grade(setup(), a, true, true)).toThrow();
  expect(grade(p, a, false, true).eligible).toBe(false);
  expect(grade(p, a, true, false).eligible).toBe(false);
  expect(grade(p, a, true, true, false, a.started + 600001).marks).toEqual(['无效']);
  p.history.push(grade(p, a, true, true));
  expect(level(p, node)).toBe('L3');
  expect(() => grade(p, a, true, true)).toThrow();
  const b = freeze(p, 10);
  b.answers = ['11000'];
  expect(grade(p, b, true, true).eligible).toBe(false);
  for (let i = 0; i < 2; i++) {
    const t = freeze(p, 10);
    t.answers = ['0'];
    p.history.push(grade(p, t, true, true));
  }
  expect(wrong(p)).toBe(2);
  expect(script(p, '会计')).toContain('更换解释');
  expect(level(p, node)).toBe('待复核');
});
const config = { base: 'https://example.test/v1', model: 'test', stream: true };
afterEach(() => vi.unstubAllGlobals());
test('Key URL 拒绝', () => {
  for (const url of ['http://test', 'https://u:p@a', 'https://a?k=v', 'file:///'])
    expect(valid(url)).toBe(false);
});
test('流式响应及截断', async () => {
  const get = (done: boolean) => {
    vi.stubGlobal(
      'fetch',
      async () =>
        new Response(
          'data: {"choices":[{"delta":{"content":"测试"}}]}\r\n\r\n' + (done ? 'data: [DONE]\n' : ''),
          { headers: { 'content-type': 'text/event-stream' } },
        ),
    );
    return chat(config, [], new AbortController().signal, () => {});
  };
  expect((await get(true)).text).toBe('测试');
  await expect(get(false)).rejects.toThrow();
});
