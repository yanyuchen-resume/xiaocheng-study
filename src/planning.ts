import { z } from 'zod';
import { min, clock, add, localDate, weekOf, day, inWeek, bounds } from './schedule';
import type { State } from './model';
import { focus, level, type Profile } from './harness';
const time = z.iso.time({ precision: -1 });
export const plan = z
  .strictObject({
    id: z.uuid(),
    subject: z.uuid(),
    scope: z.uuid(),
    exam: z.uuid().optional(),
    date: z.iso.date(),
    start: time,
    end: time,
    task: z.string(),
  })
  .refine((p) => p.start < p.end);
export type Plan = z.infer<typeof plan>;
export function review(p: Profile) {
  const last = p.history
    .filter((x) => !x.stopped && x.node === focus(p)?.node && !x.marks.includes('无效'))
    .at(-1);
  return last
    ? (last.marks.includes('错误') ? [0, 1, 3, 7] : [1, 3, 7]).map((n) =>
        add(localDate(new Date(last.ended)), n),
      )
    : [];
}
export function validPlan(s: State, a: Plan) {
  const p = s.profiles.find((x) => x.subject === a.subject);
  return (
    p &&
    p.phase !== '已停止' &&
    p.focus === a.scope &&
    (!a.exam ||
      s.events.some(
        (x) =>
          x.id === a.exam && !x.done && x.subject === a.subject && x.date > a.date && x.kind === '考试',
      ))
  );
}
export function free(s: State, date: string, start: number, end: number, except = '') {
  const t = s.term;
  if (
    !t ||
    start >= end ||
    s.events.some(
      (x) => x.date === date && !x.done && x.kind !== '待办' && (!x.time || x.kind === '考试'),
    )
  )
    return [];
  const w = weekOf(t, date);
  if (w < 1 || w > t.weeks) return [];
  const busy = s.courses.filter((c) => inWeek(c, w) && day(date) === c.d).map((c) => bounds(t, c));
  for (const x of s.events)
    if (!x.done && x.date === date && x.kind === '日程' && x.time)
      busy.push([min(x.time.start), min(x.time.end)]);
  for (const x of s.plans)
    if (x.id !== except && x.date === date && validPlan(s, x)) busy.push([min(x.start), min(x.end)]);
  const windows: number[][] = [];
  for (const [a, b] of busy.sort((x, y) => x[0] - y[0])) {
    if (a > start && start < end) windows.push([start, Math.min(end, a)]);
    start = Math.max(start, b);
  }
  if (start < end) windows.push([start, end]);
  return windows;
}
export function suggest(
  s: State,
  id: string,
  date: string,
  from: string,
  to: string,
  duration: number,
  now = new Date(),
): Plan | undefined {
  const p = s.profiles.find((x) => x.subject === id),
    today = localDate(now);
  if (
    !p ||
    p.mode === '快速答疑' ||
    p.phase === '已停止' ||
    date < today ||
    !date ||
    !from ||
    !to ||
    !Number.isInteger(duration) ||
    duration < 1
  )
    return;
  const f = focus(p);
  if (!f || f.level === '暂缓') return;
  const exams = s.events
    .filter((x) => x.kind === '考试' && x.subject === id && !x.done && x.date > today)
    .sort((a, b) => a.date.localeCompare(b.date));
  const exam = p.mode === '期末应试' ? exams[0] : undefined;
  if (p.mode === '期末应试' && (!exam || date >= exam.date)) return;
  const start = Math.max(min(from), today === date ? now.getHours() * 60 + now.getMinutes() + 1 : 0);
  const span = free(s, date, start, min(to)).find(([a, b]) => b - a >= duration);
  if (!span) return;
  const l = level(p, f.node);
  const action =
    l === '待复核'
      ? '复练错题'
      : ['L3', 'L4', 'L5'].includes(l) || p.phase === '收尾' || review(p).some((x) => date >= x)
        ? '主动回忆'
        : '基础学习';
  return {
    id: crypto.randomUUID(),
    subject: id,
    scope: f.id,
    date,
    start: clock(span[0]),
    end: clock(span[0] + duration),
    exam: exam?.id,
    task: action + ' · ' + f.node + ' · ' + p.goal,
  };
}
