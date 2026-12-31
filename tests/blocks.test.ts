import { expect, test } from 'vitest';
import { calculate, rounded } from '../src/arithmetic';
import { blocks, table } from '../src/lessonBlocks';
import { correct, bank } from '../src/questions';
test('结构化教学限定标签，未知内容只作文本，表格限制列数', () => {
  expect(blocks('【讲解】导数\n【例子】成本').map((x) => x.kind)).toEqual(['讲解', '例子']);
  expect(blocks('【外部脚本】alert(1)')[0].body).toContain('【外部脚本】');
  expect(table('|a|b|\n|---|---|\n|2|3|')).toEqual([
    ['a', 'b'],
    ['2', '3'],
  ]);
  expect(table('|a|b|\n|---|---|\n|3|')).toBeUndefined();
});
test('整数比例精确核对、百分比、货币单位和半入，拒绝表达式执行', () => {
  expect(rounded(calculate('0.1+0.2'))).toBe('0.30');
  expect(rounded(calculate('-1.005'))).toBe('-1.01');
  expect(rounded(calculate('100×(1+5%)/3 元', true))).toBe('35.00');
  const item = bank.find((x) => x.variant === 'mi1')!;
  for (const v of ['12元', '12.0', '(42-6)/3', '100*12%']) expect(correct(item, v)).toBe(true);
  for (const v of ['1/0', 'Math.pow(2,3)', '1 2', 'x+1', '1美元', '9'.repeat(300)])
    expect(() => calculate(v)).toThrow();
  expect(correct(item, '12.00000000000000001')).toBe(false);
});
import { curve, interest } from '../src/lab';
test('复利只在最后四舍五入，曲线与切线同源', () => {
  expect(interest(1000, 5, 3)).toBe('1157.63');
  expect(interest(100, 0, 20)).toBe('100.00');
  expect(() => interest(1, 0, -3)).toThrow();
  expect(curve(5)).toEqual({ slope: 10, cost: 30 });
  expect(() => curve(5.5)).toThrow();
});
