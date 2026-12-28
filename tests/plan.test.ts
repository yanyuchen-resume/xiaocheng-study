import { test, expect } from 'vitest';
import { initial } from '../src/model';
import { fresh, uid, node } from '../src/harness';
import { suggest, validPlan, free } from '../src/planning';
import { defaults, parse } from '../src/schedule';
test('避让、过期、撤销、停止和已排计划', () => {
  const s = initial(),
    id = s.subjects[0].id,
    p = fresh(id),
    now = new Date(2026, 11, 28, 7),
    date = '2026-12-28';
  p.focus = uid();
  p.scope.push({ node, id: p.focus, time: 1, level: '核心', rank: 'P0', reason: '测试' });
  s.profiles.push(p);
  s.term = { ...defaults(), start: date };
  s.courses = parse('课,1,1,2,1-18');
  const propose = () => suggest(s, id, date, '08:00', '11:00', 40, now);
  expect(propose()).toBeUndefined();
  s.events.push({
    id: uid(),
    subject: id,
    date: '2026-12-29',
    kind: '考试',
    done: false,
    title: '考试',
  });
  const a = propose()!;
  expect(a.start).toBe('10:00');
  s.plans.push(a);
  expect(propose()).toBeUndefined();
  s.events[0].done = true;
  expect(validPlan(s, a)).toBeFalsy();
  s.events[0].done = false;
  p.phase = '已停止';
  expect(propose()).toBeUndefined();
  s.events[0].date = date;
  expect(free(s, date, 0, 1000)).toEqual([]);
});
