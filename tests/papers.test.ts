import { test, expect } from 'vitest';
import { analyze, summarize, classification } from '../src/papers';
import { retellFeedback } from '../src/lessonState';
import { initial, uuid } from '../src/model';
import { pack, unpack } from '../src/backup';
import { indexKey, type Book } from '../src/library';
import { math } from '../src/questions';
test('分题计数、跨卷去重、缺分、校正、学科隔离与备份', async () => {
  const s = initial(),
    subject = s.subjects[0].id;
  const data = ['1. 计算边际成本（5分）\n2、边际成本简答（3分）', '第3题 论述导数（2分）（3分）'];
  const b: Book = {
    id: uuid(),
    subject,
    title: '第一卷.txt',
    kind: '题库',
    status: '已索引',
    notes: [],
    chapters: ['a', 'b'],
    size: 1,
    pos: 0,
    analysis: await analyze(data),
  };
  const duplicate = {
    ...b,
    id: uuid(),
    analysis: await analyze(data.map((t) => t.replaceAll(' ', ''))),
  };
  const next = { ...b, id: uuid(), analysis: await analyze(['1. 计算边际成本（2分）']) };
  const books = [b, duplicate, next, { ...b, id: uuid(), subject: uuid() }];
  const r = summarize(books, subject);
  expect(r.included.size).toBe(2);
  expect(r.missing).toBe(1);
  expect(r.total).toBe(10);
  expect(r.rows[0]).toMatchObject({ node: math, count: 3, papers: 2, points: 10, share: '100.0%' });
  expect(b.analysis!.questions[2].page).toBe(1);
  b.analysis!.questions[0].excluded = true;
  b.analysis!.questions[1].points = 3.5;
  expect(summarize(books, subject).total).toBe(5.5);
  duplicate.analysis.policy = '单独计入';
  expect(summarize(books, subject).included.size).toBe(3);
  s.books.push(b);
  const backup = await pack(
    s,
    async (key) => new Blob([key === indexKey(b.id) ? JSON.stringify(data) : 'a']),
  );
  expect((await unpack(backup)).data.books[0].analysis).toEqual(b.analysis);
});
test('拒绝无题号、生成分值和模型授级', async () => {
  await expect(analyze(['没有题号'])).rejects.toThrow();
  expect(classification.safeParse({ topic: '导数', kind: '计算', points: 50 }).success).toBe(false);
  expect(
    retellFeedback.safeParse({
      matches: '说清了',
      missing: '无',
      errors: '无',
      explanation: '很好',
      level: 'L5',
    }).success,
  ).toBe(false);
});
test('备份中题目来源发生错配时拒绝恢复', async () => {
  const s = initial(),
    subject = s.subjects[0].id,
    id = uuid();
  const data = ['1. 求导数'];
  const analysis = await analyze(data);
  s.books.push({
    id,
    subject,
    title: '来源.txt',
    kind: '题库',
    status: '已索引',
    notes: [],
    chapters: ['a'],
    size: 1,
    pos: 0,
    analysis,
  });
  expect(summarize(s.books, subject).rows[0].share).toBe('未知');
  const backup = await pack(
    s,
    async (key) => new Blob([key === indexKey(id) ? JSON.stringify(['1. 换成了别的资料']) : 'a']),
  );
  await expect(unpack(backup)).rejects.toThrow();
});
