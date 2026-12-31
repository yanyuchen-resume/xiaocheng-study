import { test, expect } from 'vitest';
import { fresh, node, uid } from '../src/harness';
import { connectSprint, route } from '../src/sprint';
import { buildContext, estimate } from '../src/context';
import { analyze } from '../src/papers';

test('记录合成教学负载与预算，禁止整份档案入模', async () => {
  const p = fresh(uid());
  p.focus = uid();
  p.scope.push({ id: p.focus, node, time: 1, reason: '自选', level: '核心', rank: 'P1' });
  connectSprint(p, { minutes: 60 }, false, ['其他一', '其他二']);
  for (let i = 1; i <= 100; i++)
    p.turns.push({
      id: uid(),
      session: p.session,
      node,
      time: i,
      ask: '第一步' + i,
      reply: '通用示例'.repeat(50),
      source: '',
    });
  const request = {
    subject: p.subject,
    p,
    name: '会计学原理',
    question: '第一步怎么写',
    drill: false,
    memory: false,
    source: '',
    exam: false,
    books: [],
  };
  const minimal = buildContext(request),
    withMemory = buildContext({ ...request, memory: true });
  expect(minimal.tokens).toBeLessThan(withMemory.tokens);
  expect(withMemory.tokens).toBeLessThanOrEqual(4096);
  const times = [];
  for (let i = 0; i < 100; i++) {
    const start = performance.now();
    buildContext({ ...request, memory: true });
    route(p);
    times.push(performance.now() - start);
  }
  times.sort((a, b) => a - b);
  const data = Array.from({ length: 100 }, (_, i) => i + 1 + '. 计算总资产（3分）').join('\n');
  const start = performance.now(),
    paper = await analyze([data]);
  console.log(
    JSON.stringify({
      turns: 100,
      minimalEstimate: minimal.tokens,
      memoryEstimate: withMemory.tokens,
      naiveTurnsOnlyEstimate: estimate(JSON.stringify(p.turns)),
      runs: 100,
      contextAndPlanMedianMs: times[49],
      p95Ms: times[94],
      splitAndHashMs: performance.now() - start,
      questions: paper.questions.length,
    }),
  );
  expect(paper.questions.length).toBe(100);
});
