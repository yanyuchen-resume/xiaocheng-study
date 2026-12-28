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
