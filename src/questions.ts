import { calculate } from './arithmetic';
import { z } from 'zod';
export const node = '资产负债与权益变动';
export const econ = '剩余价值率';
export const math = '边际成本与导数';
export const micro = '市场均衡';
export function topicFor(name: string) {
  if (name.includes('会计')) return node;
  if (name.includes('政治经济')) return econ;
  if (/微观经济|经济学基础/.test(name)) return micro;
  if (name.includes('经济数学')) return math;
  return '';
}
const details = z.strictObject({
  id: z.string(),
  subject: z.string(),
  node: z.string(),
  difficulty: z.enum(['基础', '变式']),
  type: z.enum(['计算', '单选']),
  rule: z.string(),
  tolerance: z.number().nonnegative(),
  commonError: z.string(),
  source: z.literal('小城原创'),
  evidence: z.enum(['识别', '计算', '迁移候选']),
});
export const question = z.strictObject({
  id: z.uuid(),
  prompt: z.string(),
  key: z.string(),
  why: z.string(),
  variant: z.string(),
  details: details.optional(),
});
function item(
  variant: string,
  topic: string,
  prompt: string,
  key: string,
  why: string,
  commonError: string,
  tolerance = 0,
) {
  const type = /^[ABC]$/.test(key) ? '单选' : '计算';
  const transfer = ['2', '4'].includes(variant);
  const meta = details.parse({
    id: 'study-v1-' + variant,
    subject:
      topic === micro
        ? '经济学基础'
        : topic === node
          ? '会计学原理'
          : topic === econ
            ? '政治经济学'
            : '经济数学',
    node: topic,
    difficulty: transfer ? '变式' : '基础',
    type,
    tolerance,
    commonError,
    source: '小城原创',
    rule:
      type === '单选'
        ? '填写一个选项字母，完全匹配得 1 分'
        : topic === micro
          ? '仅填价格数字或四则算式，可带元，精确相等得 1 分'
          : tolerance
            ? '填写数值，绝对误差不超过 ' + tolerance + ' 得 1 分'
            : '仅填数字，数值相等得 1 分',
    evidence: type === '单选' ? '识别' : transfer ? '迁移候选' : '计算',
  });
  return Object.freeze({ variant, prompt, key, why, details: Object.freeze(meta) });
}
// Retain the exact legacy accounting texts and variant keys for existing papers.
const accounting = [
  [
    '小城公司开业，所有者投入现金 8000 元，当日另借入 3000 元，忽略其他业务。期末所有者权益多少元？',
    '8000',
    '借款增加资产和负债，不增加权益。',
  ],
  [
    '小城公司期初资产 18000 元，负债 7000 元。用银行存款归还 2000 元借款本金，其他不变。期末权益多少元？',
    '11000',
    '资产和负债同减，权益仍为 18000 − 7000。',
  ],
  [
    '小城公司期末资产 35000 元，权益 26000 元。仅有一笔当期赊购设备增加负债 4000 元。期初负债多少元？',
    '5000',
    '期末负债 9000，减去本期增加 4000。',
  ],
  [
    '小城公司期初资产 30000 元，本月负债净减少 3000 元，权益净增加 1000 元。期末资产多少元？',
    '28000',
    '资产变化等于负债与权益变化之和。',
  ],
  [
    '小城公司期初权益 6000 元，期末资产 20000 元、负债 8500 元。期间无投资、分配和其他权益变动。净利润多少元？',
    '5500',
    '利润等于期末权益减期初权益。',
  ],
];

const traps = [
  '把借款记入所有者权益',
  '将偿还本金记为费用',
  '把期末负债当成期初数',
  '忽略负债的负向变化',
  '把期末权益当成本期利润',
];
export const bank = Object.freeze([
  ...accounting.map(([prompt, key, why], i) => item(String(i), node, prompt, key, why, traps[i])),
  item(
    'pe1',
    econ,
    '按马克思主义政治经济学口径，一期不变资本为 500，可变资本为 200，剩余价值为 100。剩余价值率为百分之几？只填百分号前的数。',
    '50',
    '剩余价值率为剩余价值除以可变资本，100 ÷ 200 × 100% = 50%。',
    '误用全部预付资本作为分母',
  ),
  item(
    'pe2',
    econ,
    '某生产过程的剩余价值为 150 元，剩余价值率为 125%。可变资本是多少元？',
    '120',
    '可变资本等于 150 ÷ 1.25，即 120 元。',
    '没有把百分数换成小数',
  ),
  item(
    'pe3',
    econ,
    '劳动强度不变时，按劳动时间计算剩余价值率，分母是什么？ A 总劳动时间　B 必要劳动时间　C 剩余劳动时间',
    'B',
    '用剩余劳动时间除以必要劳动时间。',
    '把全部劳动时间作为分母',
  ),
  item(
    'ma1',
    math,
    '总成本 C(q) = 2q² + 3q + 40，产量 q 视为连续变量。用导数计算 q = 5 时的边际成本。',
    '23',
    'C′(q) = 4q + 3，代入 5 得 23。',
    '把总成本或离散增量当作导数',
  ),
  item(
    'ma2',
    math,
    '产量 q > 0，总成本 C(q) = 10√q + 80。求 q = 9 时以导数定义的边际成本，保留两位小数。',
    String(5 / 3),
    '导数为 5 ÷ √q，代入 9 得 5/3，约 1.67。',
    '对根式求导时漏掉系数 1/2',
    0.005,
  ),
  item(
    'ma3',
    math,
    '在可导的连续总成本模型中，哪个量表示产量 q 处的边际成本？ A C(q)/q　B C(q)　C C′(q)',
    'C',
    '边际成本是总成本关于产量的导数。',
    '混淆平均成本与边际成本',
  ),
  item(
    'mi1',
    micro,
    '需求量为 42 − 2P，供给量为 6 + P。P 以元计，求均衡价格。',
    '12',
    '令供需相等，36 = 3P，所以 P = 12 元。',
    '把均衡数量当价格',
  ),
  item(
    'mi2',
    micro,
    '需求量为 80 − P，供给量为 2P + 5。需求量在每个价格上增加 15。求新的均衡价格（元）。',
    '30',
    '95 − P = 2P + 5，得 P = 30 元。',
    '忽略需求平移',
  ),
  item(
    'mi3',
    micro,
    '在需求向下、供给向上的竞争市场，价格低于均衡价格会出现什么？ A 超额供给 B 超额需求 C 必然均衡',
    'B',
    '此时需求量大于供给量。',
    '价格与数量方向混淆',
  ),
]);
type Spec = (typeof bank)[number];
export function canonical(q: z.infer<typeof question>, topic: string) {
  const expected = bank.find((x) => x.variant === q.variant);
  if (
    !expected ||
    expected.details.node !== topic ||
    q.prompt !== expected.prompt ||
    q.key !== expected.key ||
    q.why !== expected.why
  )
    throw Error('冻结题目校验失败');
  if (
    q.details
      ? JSON.stringify(details.parse(q.details)) !== JSON.stringify(expected.details)
      : topic !== node
  )
    throw Error('评分规则不一致');
  return expected;
}
export function correct(spec: Spec, answer: string) {
  const a = answer.trim();
  if (spec.details.type === '单选') return a.toUpperCase() === spec.key;
  if (spec.details.node === micro) {
    try {
      const { n, d } = calculate(a, true);
      return n === BigInt(spec.key) * d;
    } catch {
      return false;
    }
  }
  if (!/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(a)) return false;
  if (!spec.details.tolerance) return /^\d+(?:\.0+)?$/.test(a) && Number(a) === Number(spec.key);
  return Math.abs(Number(a) - Number(spec.key)) <= spec.details.tolerance;
}
