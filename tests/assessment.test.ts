import { test, expect } from 'vitest';
import { bank, correct, topicFor, math, econ, micro, node } from '../src/questions';
import { fresh, freeze, grade, uid, level, parseDrill, validateReply } from '../src/harness';
import { initial, schema } from '../src/model';
import { pack, unpack, validate } from '../src/backup';

function setup(topic: string) {
  const s = initial();
  const p = fresh(s.subjects.find((x) => topicFor(x.name) === topic)!.id);
  p.focus = uid();
  p.scope.push({ id: p.focus, node: topic, level: '核心', rank: 'P1', time: 1, reason: '自选' });
  s.profiles.push(p);
  return { p, s };
}
test('每道原创题独立核算答案与误差，稳定编号唯一', () => {
  const answers = [
    8000,
    18000 - 7000,
    35000 - 26000 - 4000,
    30000 - 3000 + 1000,
    20000 - 8500 - 6000,
    (100 / 200) * 100,
    150 / 1.25,
    'B',
    4 * 5 + 3,
    10 / (2 * Math.sqrt(9)),
    'C',
    (42 - 6) / 3,
    (80 + 15 - 5) / 3,
    'B',
  ];
  expect(new Set(bank.map((x) => x.details.id)).size).toBe(answers.length);
  bank.forEach((q, i) => {
    expect(correct(q, String(answers[i]).toLowerCase())).toBe(true);
    for (const bad of ['', 'AB', '0x17', 'NaN', '23元', '1e3', '-1'])
      expect(correct(q, bad)).toBe(false);
  });
  expect(correct(bank[9], '1.67')).toBe(true);
  expect(correct(bank[9], '1.66')).toBe(false);
});
for (const topic of [math, econ, micro])
  test(topic + ' 冻结、辅助作答、识别题与重复题上限', async () => {
    const { p, s } = setup(topic);
    for (let i = 0; i < 4; i++) {
      const t = 100 + i * 90000000;
      const a = freeze(p, 5, t);
      a.answers = [a.questions[0].key];
      if (i < 2) a.usedHelp = true;
      const e = grade(p, a, true, true, false, t + 1);
      e.assisted = !!a.usedHelp;
      expect(e.independent).toBe(i >= 2);
      expect(e.eligible).toBe(false);
      p.history.push(e);
    }
    expect(level(p, topic)).toBe('L2');
    expect((await unpack(await pack(s, async () => new Blob()))).data).toEqual(s);
    p.history[0].questions[0].details!.tolerance = 100;
    expect(() => validate(s)).toThrow();
  });
test('旧版未附元数据的会计答卷和备份可重复迁移，篡改答案拒绝', async () => {
  const { p, s } = setup(node);
  const a = freeze(p, 5, 100);
  delete a.questions[0].details;
  a.answers = ['8000'];
  const legacy = { ...s, version: 1, paper: a };
  const migrated = schema.parse(legacy);
  expect(migrated.version).toBe(2);
  expect(schema.parse(migrated)).toEqual(migrated);
  p.history.push(grade(p, migrated.paper!, true, true, false, 101));
  const old = await pack({ ...s, version: 1 } as unknown as typeof s, async () => new Blob());
  expect((await unpack(old)).data).toEqual(s);
  p.history[0].questions[0].key = '1';
  expect(() => validate(s)).toThrow();
});
test('拒绝控制符、超长输出、泄题和多题', () => {
  for (const text of [' ', 'a\x00', '0'.repeat(40001)]) expect(() => validateReply(text)).toThrow();
  for (const question of ['结果？答案是三', '第一问？第二问？', '解析：三'])
    expect(() => parseDrill(JSON.stringify({ question, rubric: '评分标准' }))).toThrow();
});
