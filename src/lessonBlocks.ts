import { z } from 'zod';
const types = ['讲解', '例子', '术语', '答题', '练习', '提示', '反馈', '错因', '总结', '步骤'] as const;
const block = z.strictObject({ kind: z.enum(types), body: z.string().max(40000) });
export type Block = z.infer<typeof block>;
export function blocks(raw: string): Block[] {
  const plain: Block[] = [{ kind: '讲解', body: raw }];
  if (raw.length > 40000) return plain;
  const items = raw.split(/(?=^【[^】\n]{2}】)/m).filter((x) => x.trim());
  if (items.length > 10) return plain;
  const result: Block[] = [];
  for (const item of items) {
    const m = /^【([^】]+)】([\s\S]+)$/.exec(item);
    if (!m) return plain;
    const b = block.safeParse({ kind: m[1], body: m[2].trim() });
    if (!b.success || !b.data.body) return plain;
    result.push(b.data);
  }
  return result;
}
export function table(body: string) {
  const rows = body.trim().split('\n');
  if (rows.length < 3 || rows.length > 14 || !rows.every((x) => /^\|.+\|$/.test(x.trim()))) return;
  const cells = rows.map((x) =>
    x
      .trim()
      .slice(1, -1)
      .split('|')
      .map((c) => c.trim()),
  );
  if (
    cells[0].length > 6 ||
    cells.some((row) => row.length !== cells[0].length) ||
    !cells[1].every((v) => /^:?-{3,}:?$/.test(v))
  )
    return;
  return [cells[0], ...cells.slice(2)];
}
