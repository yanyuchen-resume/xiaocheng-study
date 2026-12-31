import { focus, level, type Profile } from './harness';
import { meaning } from './guidance';
import { secretIn } from './gateway';
import { card, activeSprint, type Signal } from './sprint';

export type Line = { title: string; body: string; source: string };
export function sheet(p: Profile, signals: Signal[] = []) {
  const rows: Line[] = [];
  const f = focus(p);
  if (!f || p.phase === '已停止' || p.turns.some((t) => t.drill && !t.drill.completed)) return rows;
  function put(title: string, body: string, source: string) {
    if ([title, body, source].some((v) => secretIn(v) || /(?:sk-|pk-)[\w-]{10,}|bearer\s+/i.test(v)))
      return;
    rows.push({ title: title.slice(0, 140), body: body.slice(0, 420), source: source.slice(0, 125) });
  }
  put(
    '这次要学什么',
    p.goal + ' · ' + f.node + ' · ' + meaning[level(p, f.node)],
    f.level + ' · ' + f.reason,
  );
  const c = card(f.node);
  if (c) {
    put('核心关系', c.formula, '小城原创 · 通用基础');
    put('答题步骤', c.method + ' ' + c.example, '小城原创 · 示例');
    put('容易混淆', c.trap, '小城原创 · 提醒');
  }
  const h = p.history.filter((a) => a.node === f.node && !a.stopped && !a.marks.includes('无效'));
  for (const a of [...new Set([h.at(-1), h.filter((e) => e.marks.includes('错误')).at(-1)])]) {
    if (a)
      put(
        a.questions[0].prompt,
        a.marks[0] + ' · ' + a.questions[0].why + ' 参考结果 ' + a.questions[0].key,
        (a.eligible ? '独立验证' : '练习记录') + ' · ' + new Date(a.ended).toLocaleDateString(),
      );
  }
  const turns = p.turns.filter((x) => x.node === f.node);
  const reference = turns.filter((x) => x.source).at(-1);
  if (reference) put('核对资料', reference.source, '对话中的原始摘录 · 请对照原件');
  const last = turns.filter((x) => !x.drill).at(-1);
  if (last) put('上次讲解', last.reply, 'AI 生成 · 未核实');
  const paper = signals.find((x) => x.node === f.node);
  if (paper)
    put(
      '往卷题型',
      paper.kinds.join('、') + ' · ' + paper.papers + ' 份卷中共 ' + paper.count + ' 题',
      '本机试卷统计 · 不预测下次考试',
    );
  const todo = p.scope.filter(
    (x) => activeSprint(p)?.scopes.includes(x.id) && !['L3', 'L4', 'L5'].includes(level(p, x.node)),
  );
  if (todo.length) put('还需独立验证', todo.map((x) => x.node).join('、'), '本机记录');
  put(
    '最后几分钟',
    h.some((a) => a.marks.includes('错误'))
      ? '把错题的第一步重写一遍，再核对。'
      : '合上资料，讲一遍思路，再核对原文。',
    '通用建议 · 无法据此判断能否及格',
  );
  return rows;
}
export function markdown(rows: Line[]) {
  // Everything that came from a learner or document stays in indented code blocks.
  const literal = (v: string) => v.replace(/[\r\n\u2028\u2029]+/g, ' ').trim();
  const body =
    '# 考前一页纸\n\n' +
    rows
      .map(({ title, body, source }) => [title, body, source].map((v) => '    ' + literal(v)).join('\n'))
      .join('\n\n');
  if (secretIn(body)) throw Error('请移除敏感信息');
  return body;
}
