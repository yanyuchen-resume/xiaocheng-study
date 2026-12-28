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
test('重复题即使声明新颖和延迟也不能升级', () => {
  const p = setup(),
    first = freeze(p, 10);
  first.answers = ['8000'];
  p.history.push(grade(p, first, false, true));
  const again = { ...first, id: uid(), started: first.started + 2 * 86400000 };
  expect(grade(p, again, true, true, false, again.started + 100).eligible).toBe(false);
});
test('未学、讲解和辅助证据独立记录，猜测不升级', () => {
  const p = setup();
  expect(level(p, node)).toBe('unknown');
  p.untouched.push(node);
  expect(level(p, node)).toBe('L0');
  p.turns.push({
    id: uid(),
    node,
    session: p.session,
    time: 1,
    ask: '问题',
    source: '',
    reply: '讲解',
    explained: true,
  });
  expect(level(p, node)).toBe('L1');
  const a = freeze(p, 5);
  a.answers = ['8000'];
  p.history.push(grade(p, a, false, false));
  expect(level(p, node)).toBe('L1');
  p.history[0].assisted = true;
  expect(level(p, node)).toBe('L2');
});
test('数值答对不能替代机制与边界复核，撤回后重算', () => {
  const p = setup();
  for (let i = 0; i < 5; i++) {
    const start = Date.now() + i * 2 * 86400000;
    const a = freeze(p, 5, start);
    a.answers = [a.questions[0].key];
    a.reasoning = '测试夹具中的独立解释';
    const e = grade(p, a, true, true, false, start + 1);
    p.history.push(e);
    expect(level(p, node)).toBe(i > 2 ? 'L4' : 'L3');
    if (i === 2 || i === 4)
      e.review = { source: '测试夹具', feedback: '独立变式、机制和边界均通过', time: start + 100 };
  }
  expect(level(p, node)).toBe('L5');
  delete p.history[4].review;
  expect(level(p, node)).toBe('L4');
  p.history[2].reasoning = '';
  expect(level(p, node)).toBe('L3');
});
test('取消、服务端错误与密钥回显均不返回原文', async () => {
  const { unlock } = await import('../src/gateway');
  unlock(config.base, 'test-sentinel');
  const cancelled = new AbortController();
  cancelled.abort();
  vi.stubGlobal('fetch', async () => {
    throw Error('test-sentinel');
  });
  await expect(chat(config, [], cancelled.signal, () => {})).rejects.toThrow('已取消');
  vi.stubGlobal('fetch', async () => new Response('test-sentinel', { status: 401 }));
  await expect(chat(config, [], new AbortController().signal, () => {})).rejects.toThrow('HTTP 401');
  vi.stubGlobal('fetch', async () =>
    Response.json({ choices: [{ message: { content: 'test-sentinel' } }] }),
  );
  const display = vi.fn();
  await expect(chat(config, [], new AbortController().signal, display)).rejects.toThrow('响应异常');
  expect(display).not.toHaveBeenCalled();
});
