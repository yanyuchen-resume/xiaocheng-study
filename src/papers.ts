import { z } from 'zod';
import type { Book } from './library';
import { node, econ, math } from './questions';

export const label = z.string().trim().min(1).max(80);
export const classification = z.strictObject({ topic: label, kind: label });
export const entry = classification.extend({
  page: z.int().nonnegative(),
  excerpt: z.string().max(360),
  points: z.number().min(0).max(1000).nullable(),
  excluded: z.boolean(),
  basis: z.enum(['关键词', '待确认', '本人修正', 'AI 建议']),
});
export const analysis = z.strictObject({
  fingerprint: z.string().regex(/^[0-9a-f]{64}$/),
  policy: z.enum(['自动', '单独计入', '排除整卷']),
  questions: entry.array().min(1).max(250),
});
export type Analysis = z.infer<typeof analysis>;
export type Entry = z.infer<typeof entry>;
const topics: [RegExp, string][] = [
  [/所有者权益|资产负债|会计恒等式|总资产/, node],
  [/剩余价值率/, econ],
  [/边际成本/, math],
  [/会计分录/, '会计分录'],
  [/供需均衡|市场均衡|均衡价格/, '市场均衡'],
  [/可变资本/, '可变资本'],
  [/求导|导数/, '导数'],
  [/复利/, '复利'],
];
export async function analyze(pages: string[]): Promise<Analysis> {
  const text = pages.join('\n');
  if (text.length > 1500000) throw Error('请拆分试卷再分析');
  const starts = [
    ...text.matchAll(/^[ \t]*(?:#{1,5}\s*)?(?:第\s*\d{1,3}\s*题|\d{1,3}\s*[.、．](?!\d))/gm),
  ];
  if (!starts.length || starts.length > 250)
    throw Error('需要 1 至 250 道以“1.”、“1、”或“第1题”开头的题目');
  let page = 0,
    end = pages[0].length;
  const questions = starts.map((m, i) => {
    const at = m.index!;
    while (at > end) {
      page++;
      end += pages[page].length + 1;
    }
    const body = text.slice(at, starts[i + 1]?.index).trim();
    const scores = [
      ...body.matchAll(/[（(【\[]\s*(?:本题)?\s*(\d{1,3}(?:\.\d{1,2})?)\s*分\s*[）)】\]]/g),
    ];
    const matches = topics.filter(([r]) => r.test(body));
    const kind = body.match(/单选|多选|计算|简答|填空|判断|名词解释|选择|论述/)?.[0] || '未识别';
    return entry.parse({
      page,
      excerpt: body.slice(0, 360),
      topic: matches.length === 1 ? matches[0][1] : '未分类',
      kind,
      points: scores.length === 1 ? Number(scores[0][1]) : null,
      excluded: false,
      basis: matches.length === 1 ? '关键词' : '待确认',
    });
  });
  const bytes = new TextEncoder().encode(text.normalize('NFKC').replace(/\s/g, ''));
  const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
  return analysis.parse({
    questions,
    policy: '自动',
    fingerprint: Array.from(hash, (x) => x.toString(16).padStart(2, '0')).join(''),
  });
}
export function summarize(books: Book[], subject: string) {
  const seen = new Set<string>(),
    included = new Set<string>();
  const groups = new Map<
    string,
    {
      node: string;
      points: number;
      known: number;
      count: number;
      papers: Set<string>;
      kinds: Set<string>;
      sources: string[];
    }
  >();
  let total = 0,
    missing = 0;
  for (const b of books) {
    const a = b.analysis;
    if (
      b.subject !== subject ||
      !a ||
      a.policy === '排除整卷' ||
      (seen.has(a.fingerprint) && a.policy === '自动')
    )
      continue;
    seen.add(a.fingerprint);
    included.add(b.id);
    a.questions.forEach((q, i) => {
      if (q.excluded) return;
      const key = q.topic;
      if (!groups.has(key))
        groups.set(key, {
          node: key,
          points: 0,
          known: 0,
          count: 0,
          papers: new Set(),
          kinds: new Set(),
          sources: [],
        });
      const row = groups.get(key)!;
      row.papers.add(b.id);
      row.count++;
      row.kinds.add(q.kind);
      row.sources.push(b.title + ' · 第 ' + (i + 1) + ' 道');
      if (q.points === null) missing++;
      else {
        const n = Math.round(q.points * 100);
        row.known++;
        row.points += n;
        total += n;
      }
    });
  }
  const rows = [...groups.values()]
    .sort((a, b) => b.papers.size - a.papers.size || b.points - a.points)
    .map((x) => ({
      ...x,
      papers: x.papers.size,
      kinds: [...x.kinds],
      points: x.points / 100,
      share: total && x.known ? ((100 * x.points) / total).toFixed(1) + '%' : '未知',
    }));
  return { rows, included, total: total / 100, missing };
}
