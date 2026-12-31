import { test, expect } from 'vitest';
import { fresh, level, freeze, grade, uid, node } from '../src/harness';
import {
  activeSprint,
  intent,
  connectSprint,
  remaining,
  route,
  diagnostic,
  reconcile,
} from '../src/sprint';
import { dispatch, choices, helpText } from '../src/feedback';
import { buildContext, strategy } from '../src/context';
import { sheet, markdown } from '../src/sheet';
import { initial } from '../src/model';
import { pack, unpack } from '../src/backup';
import { unlock } from '../src/gateway';
const now = Date.now();
function setup(minutes = 60) {
  const s = initial(),
    p = fresh(s.subjects[0].id);
  p.focus = uid();
  p.scope.push({ id: p.focus, node, rank: '未知', level: '暂定', time: now, reason: '自选' });
  connectSprint(p, { minutes, background: '完全没学过' }, true, ['应收账款'], now);
  s.profiles.push(p);
  return { s, p };
}
test('只解析明确日期和单次时长，跨年且不把自述当成绩', () => {
  expect(intent('明天考会计学原理，我基本没听课，想及格。', '2026-12-31')).toMatchObject({
    date: '2027-01-01',
    background: '完全没学过',
  });
  expect(intent('还有三个小时，帮我抓重点').minutes).toBe(180);
  expect(intent('下周考试，每天2小时')).toMatchObject({ date: '', minutes: undefined });
  expect(intent('老师说分录题占大部分分数。').emphasis).toBe('分录题占大部分分数');
  const { p } = setup();
  expect(level(p, node)).toBe('unknown');
  expect(activeSprint(p)?.scopes).toHaveLength(2);
  expect(route(p, [], now)[0].x.node).toBe(node);
});
test('按确认时间裁剪，主动收尾禁止模型追加练习，明确停止不能续教', () => {
  const { s, p } = setup(12);
  expect(remaining(p.sprint!, now)).toBe(12);
  dispatch(p, 'CHECK', now, { index: 0, choice: -1 });
  expect(diagnostic(p, now)).toBeUndefined();
  expect(route(p, [], now).map((x) => x.minutes)).toEqual([8, 0]);
  reconcile(p, now + 120000);
  expect(p.phase).toBe('收尾');
  expect(() => dispatch(p, 'TRY')).toThrow();
  expect(() =>
    buildContext({
      subject: p.subject,
      name: s.subjects[0].name,
      p,
      drill: true,
      memory: false,
      exam: false,
      books: [],
      question: '出题',
      source: '',
    }),
  ).toThrow('回顾');
  dispatch(p, 'FINISH');
  expect(choices(p)).toEqual([]);
  expect(() => freeze(p, 5)).toThrow();
});
test('快捷反馈受教学阶段约束，提示关联原练习且不能查看复习页', () => {
  const { p } = setup();
  expect(() => dispatch(p, 'HINT')).toThrow();
  p.turns.push({
    id: uid(),
    node,
    session: p.session,
    time: now,
    ask: '请出题',
    reply: '原练习',
    source: '',
    drill: { question: '原练习', rubric: '不可展示' },
  });
  const a = dispatch(p, 'HINT');
  expect(a.record).toBe(p.turns[0].id);
  expect(helpText(p)).not.toContain('不可展示');
  expect(sheet(p)).toHaveLength(0);
  expect(() => dispatch(p, 'SHEET')).toThrow();
  p.turns[0].drill!.completed = now + 1;
  dispatch(p, 'NEXT');
  expect(level(p, node)).toBe('unknown');
});
test('基础诊断和复习页不提分，防止即时同构提升，备份可重算', async () => {
  const { s, p } = setup();
  dispatch(p, 'CHECK', now, { index: 0, choice: 0 });
  expect(() => dispatch(p, 'CHECK', now, { index: 0, choice: 0 })).toThrow();
  dispatch(p, 'SHEET', now);
  const a = freeze(p, 5, now + 5);
  a.answers = ['8000'];
  p.history.push(grade(p, a, true, true, false, now + 10));
  expect(level(p, node)).toBe('L2');
  const b = await pack(s, async () => new Blob());
  const restored = await unpack(b);
  expect(JSON.stringify(restored)).toContain('SHEET');
  unlock('https://test.invalid', 'example-hidden');
  p.goal = 'example-hidden';
  expect(markdown(sheet(p))).not.toContain('example-hidden');
  unlock('', '');
});
test('连续失误改变策略，历史题频不会扩张范围', () => {
  const { p } = setup();
  const responses = [];
  for (let i = 0; i < 3; i++) {
    const a = freeze(p, 5);
    a.answers = ['1'];
    p.history.push(grade(p, a, true, true));
    responses.push(strategy(p));
  }
  expect(new Set(responses).size).toBe(3);
  expect(
    route(p, [{ node: '外部考点', points: 1000, papers: 10, count: 30, kinds: [] }]).map(
      (r) => r.x.node,
    ),
  ).not.toContain('外部考点');
});
test('交卷后同一毫秒打开资料不会污染旧答卷的备份重算', async () => {
  const { s, p } = setup();
  const a = freeze(p, 5, now);
  a.answers = ['8000'];
  p.history.push(grade(p, a, true, true, false, now));
  dispatch(p, 'LAB', now);
  expect(
    (await unpack(await pack(s, async () => new Blob()))).data.profiles[0].history[0].eligible,
  ).toBe(true);
});
