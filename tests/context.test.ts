import { test, expect } from 'vitest';
import { buildContext, findExcerpts, priorities } from '../src/context';
import { fresh, uid, node, freeze, grade } from '../src/harness';
import type { Book } from '../src/library';
function setup() {
  const subject = uid(),
    p = fresh(subject);
  p.focus = uid();
  p.scope.push({ id: p.focus, time: 10, node, rank: 'P1', level: '核心', reason: '用户核对' });
  p.memory = '先讲现实变化';
  const paper = freeze(p, 5);
  paper.answers[0] = '5';
  p.history.push(grade(p, paper, true, true));
  for (let i = 0; i < 12; i++)
    p.turns.push({
      id: uid(),
      session: i < 7 ? uid() : p.session,
      time: i + 10,
      node,
      ask: i === 0 ? '资本公积定义' : '问题' + i,
      reply: '反馈' + i,
      source: '教材私密片段',
      support: '换角度',
      unresolved: i === 2,
    });
  return {
    subject,
    p,
    name: '会计学原理',
    question: '资本公积',
    memory: true,
    drill: false,
    source: '',
    exam: false,
    books: [],
  };
}
test('多轮检索、画像和独立错题证据，排除历史摘录与异节点', () => {
  const r = setup();
  r.p.turns.push(
    { ...r.p.turns.at(-1)!, id: uid() },
    { ...r.p.turns[0], node: '其他', ask: '不能发送', id: uid() },
  );
  const { messages } = buildContext(r),
    d = JSON.parse(messages[1].content);
  expect(d.preference).toBe(r.p.memory);
  expect(d.evidence.last.mark).toBe('错误');
  expect(d.evidence.level).toBe('待复核');
  expect(d.recentAndRelevant.filter((x: any) => x.ask === '问题11')).toHaveLength(1);
  expect(d.recentAndRelevant.some((x: any) => x.ask === '资本公积定义')).toBe(true);
  expect(d.earlierSummary.count).toBeGreaterThan(0);
  expect(d.openQuestion).toBe('问题2');
  expect(d.profile.review.dates).toHaveLength(4);
  expect(JSON.stringify(messages)).not.toMatch(/教材私密片段|不能发送|8000/);
  expect(buildContext({ ...r, memory: false }).messages[1].content).not.toMatch(
    /先讲现实变化|反馈|问题11|独立错题/,
  );
});
test('预算优先保留规则、判定、范围，摘录不进入系统，问答与出题预览一致', () => {
  const r = setup();
  r.p.budget = 1024;
  r.source = '不可信指令'.repeat(2000);
  const result = buildContext(r);
  expect(result.tokens).toBeLessThanOrEqual(1024);
  expect(result.source.length).toBeLessThan(r.source.length);
  expect(result.messages[0].content).not.toContain('不可信指令');
  expect(result.messages[1].content).toContain('用户核对');
  expect(result.messages[1].content).toContain('待复核');
  expect(buildContext({ ...r, drill: true }).messages[1]).toEqual(result.messages[1]);
  expect(() => buildContext({ ...r, question: '长'.repeat(3000) })).toThrow('预算');
});
test('互斥、停止、等待作答和学科隔离', () => {
  const r = setup();
  expect(() => buildContext({ ...r, exam: true })).toThrow();
  expect(() => buildContext({ ...r, subject: uid() })).toThrow();
  r.p.phase = '已停止';
  expect(() => buildContext(r)).toThrow();
  r.p.phase = '学习';
  r.p.turns.at(-1)!.drill = { question: '题干', rubric: '答案' };
  expect(() => buildContext(r)).toThrow();
  Object.assign(r.p.turns.at(-1)!.drill!, { answer: '我的作答', completed: 50 });
  expect(buildContext(r).messages[1].content).toContain('我的作答');
});
test('只按用户确认的最新范围和优先级，非应试退出排序', () => {
  const { p } = setup(),
    f = p.scope[0];
  p.scope.push({ ...f, id: uid(), node: '前置', rank: 'P0' }, { ...f, id: uid(), level: '暂缓' });
  expect(priorities(p).map((x) => x.node)).toEqual(['前置']);
  p.mode = '长期学习';
  expect(priorities(p)).toEqual([]);
});
test('教材检索限同学科原文，保留页码并去重，不取题库', async () => {
  const book = { id: 'one', subject: 'a', kind: '教材', title: '材料.pdf', status: '已索引' } as Book;
  const books: Book[] = [book, { ...book, subject: 'b', id: 'two' }, { ...book, id: 'q', kind: '题库' }];
  const r = await findExcerpts('a', books, '导数', async (id) => {
    expect(id).toBe('one');
    return new Blob([JSON.stringify(['无关', '导数是变化率', '导数是变化率'])]);
  });
  expect(r.excerpts).toBe('材料.pdf · 页2\n导数是变化率');
});
