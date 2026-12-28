import { test, expect } from 'vitest';
import { parse, weekOf, at, calendar, inWeek, defaults } from '../src/schedule';
const t = { ...defaults(), start: '2026-12-30' };
test('周一跨年锚点', () => {
  expect(at(t, 1, 1)).toBe('2026-12-28');
  expect(weekOf(t, '2027-01-04')).toBe(2);
  expect(weekOf(t, '2026-12-27')).toBe(0);
});
test('原样例及分段奇偶交集', () => {
  const [c] = parse('数据结构,天,1,2,2-3,8-16单,B1-304,张明');
  expect([c.d, c.r, c.t]).toEqual([7, 'B1-304', '张明']);
  expect([2, 3, 5, 9].map((w) => inWeek(c, w))).toEqual([false, true, false, true]);
  expect(calendar(t, [c]).match(/BEGIN:VEVENT/g)).toHaveLength(5);
});
test('网格与 JSON', () => {
  expect(parse('节次,星期一\n1,数学[48][必修] 张三1-16(双周)01-02节 A1')[0].parity).toBe('双');
  expect(
    parse(JSON.stringify({ courses: [{ n: '数据结构', s: 1, l: 1, d: 2, w: [1, 4], odd: true }] }))[0]
      .parity,
  ).toBe('单');
});
test.each(['A,1,1,2,1-2\nB,8,2,1,3', 'A,1,10,2,1', 'A,1,1,1,坏', 'A,1,1,1,5-2'])('拒绝错误 %s', (row) =>
  expect(() => parse(row)).toThrow(),
);
test('周一行式文本不能误判为网格', () => {
  expect(parse('经济数学,周一,1,2,1-16,楼,教师')[0].n).toBe('经济数学');
});
test('原版个人事项迁移、日历和空档共用一套作息', async () => {
  const { parseEvents } = await import('../src/schedule');
  const { initial } = await import('../src/model');
  const { free } = await import('../src/planning');
  const s = initial();
  s.term = t;
  const e = { w: 1, d: 3, s: 1, l: 2, allDay: false, t: '面试', type: '面试', note: '带资料' };
  const raw = JSON.stringify([e]);
  s.events = parseEvents(raw, t);
  expect(s.events[0].date).toBe('2026-12-30');
  expect(s.events[0].time).toEqual({ start: '08:20', end: '10:00' });
  expect(free(s, s.events[0].date, 480, 630)).toEqual([
    [480, 500],
    [600, 630],
  ]);
  expect(calendar(t, [], s.events)).toContain('DTSTART:20261230T082000');
  expect(() => parseEvents(JSON.stringify([{ ...e, s: 10 }]), t)).toThrow();
});
