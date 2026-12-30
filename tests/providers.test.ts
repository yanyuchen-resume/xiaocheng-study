import { afterEach, test, expect, vi } from 'vitest';
import {
  available,
  catalog,
  status,
  eligible,
  chinaDate,
  price,
  checked,
  reviewBy,
  readCatalog,
  tutorial,
} from '../src/providers';
import { safeConfig, chat, unlock, locked, localRoute } from '../src/gateway';
import { initial, schema } from '../src/model';
import { pack, unpack } from '../src/backup';

afterEach(() => {
  unlock('', '');
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});
test('官方链接完整，未核实或非模型优惠不入推荐，远端撤回不接受地址或凭据', () => {
  expect(available.map((p) => p.id)).toEqual(['bailian', 'zhipu', 'silicon', 'deepseek']);
  for (const p of catalog) {
    for (const b of p.benefits) {
      const ok = eligible(b, checked);
      if (!b.verified || ['product_only', 'paid', 'unverified'].includes(b.type)) expect(ok).toBe(false);
      const steps = tutorial(p, b, ok);
      expect(steps).toHaveLength(8);
      for (const url of [
        p.billing,
        p.guide,
        p.apiKey,
        b.source,
        ...steps.map((x) => x[2]).filter(Boolean),
      ]) {
        const u = new URL(url!);
        expect(u.protocol).toBe('https:');
        expect(u.username + u.password).toBe('');
      }
      if (b.model) expect(p.models).toContain(b.model);
    }
  }
  expect(readCatalog({ version: 1, disabled: ['ark'] })).toHaveLength(catalog.length - 1);
  for (const key of ['key', 'apiKey', 'base', 'billing'])
    expect(() => readCatalog({ version: 1, disabled: [], [key]: 'example' })).toThrow();
});
test('按北京时间到期，过复核日待核验，付费同名变体无免费标签', () => {
  const free = available[1].benefits[0];
  expect(eligible({ ...free, duration: 'limited' }, checked)).toBe(false);
  expect(status({ ...free, duration: 'limited', validUntil: checked }, checked)).toBe('限时免费');
  const tx = catalog.find((p) => p.id === 'tokenhub')!.benefits[0];
  const at = Date.parse('2026-12-31T16:00Z');
  expect(eligible(tx, chinaDate(at - 1))).toBe(true);
  expect(status(tx, chinaDate(at))).toBe('已过期');
  const z = available[1];
  expect(price(z, z.models[0], reviewBy)).toBe('官方标价免费');
  expect(price(z, z.models[0], '2027-01-30')).toBe('可能收费');
  expect(price(z, z.models[1], checked)).toBe('可能收费');
  expect(price(undefined, z.models[0], checked)).toBe('可能收费');
  expect(status(available[0].benefits[0], '2027-04-01')).toBe('已过期');
});
const c = { base: 'https://example.test', model: 'unit', stream: true };
const run = () => chat(c, [], new AbortController().signal, () => {});
test.each([
  [401, '', '认证失败'],
  [403, '', '无权'],
  [402, '', '额度不足'],
  [429, 'insufficient_quota', '额度不足'],
  [429, '', '频繁'],
  [400, 'model_not_found', '模型'],
  [404, '', '模型'],
  [503, '', '服务暂时'],
  [429, 'Throttling.RateQuota', '频繁'],
  [200, '1113', '额度不足'],
] as const)('HTTP %s %s 安全提示 %s', async (http, code, expected) => {
  const fetch = vi.fn(async () =>
    Response.json({ error: { code, message: 'synthetic-only' } }, { status: http }),
  );
  vi.stubGlobal('fetch', fetch);
  const result = run();
  await expect(result).rejects.toThrow(expected);
  await expect(result).rejects.not.toThrow('synthetic-only');
  expect(fetch).toHaveBeenCalledTimes(1);
});
test('网络失败、超时及分段回显不会暴露凭据', async () => {
  const secret = 'synthetic-only';
  unlock(c.base, secret);
  vi.stubGlobal(
    'fetch',
    async () =>
      new Response(
        'data: {"choices":[{"delta":{"content":"synthetic-"}}]}\n\ndata: {"choices":[{"delta":{"content":"only"}}]}\n\ndata: [DONE]\n',
        { headers: { 'content-type': 'text/event-stream' } },
      ),
  );
  const show = vi.fn();
  await expect(chat(c, [], new AbortController().signal, show)).rejects.toThrow('响应异常');
  expect(show).not.toHaveBeenCalled();
  vi.stubGlobal('fetch', () => Promise.reject(Error(secret)));
  await expect(run()).rejects.toThrow('跨域');
  vi.spyOn(AbortSignal, 'timeout').mockReturnValue(AbortSignal.abort());
  await expect(run()).rejects.toThrow('超时');
});
test('密钥不跨域，私有兼容路径只允许固定站点，普通备份无活动及历史连接', async () => {
  const state = initial();
  unlock(c.base, 'synthetic-only');
  expect(locked(c.base + '/v1')).toBe(true);
  expect(localRoute(c.base)).toBeUndefined();
  expect(localRoute(available[1].base)).toBe('/_study/zhipu');
  expect(safeConfig({ ...c, base: c.base + '/synthetic%2Donly' }, '')).toBe(false);
  expect(safeConfig({ ...c, model: 'bad-paste' }, 'bad-paste')).toBe(false);
  expect(schema.parse({ ...state, provider: c }).provider).toEqual(c);
  const wire = await pack(
    { ...state, provider: c, savedProviders: [{ ...c, base: 'https://old.test' }] },
    async () => new Blob(),
  );
  expect(await wire.text()).not.toMatch(/old.test|example.test|synthetic-only|savedProviders/);
  expect((await unpack(wire)).data.subjects).toEqual(state.subjects);
});
