import { z } from 'zod';
import { add, localDate, min, clock } from './schedule';
import { validPlan, free } from './planning';
import type { State } from './model';
import { focus, level, pendingDrill, uid, wrong, type Profile } from './harness';
import { sprintSchema, foundations, type Sprint } from './lessonState';
import { node, econ, math, micro } from './questions';

export function intent(text: string, today = localDate()) {
  const line = text.normalize('NFKC');
  const date = line.match(/\d{4}-\d{2}-\d{2}/)?.[0];
  const amount =
    /(?:还有|能学|可以学|只剩|剩下|有)\s*(\d+|[一二两三四五六七八九十])\s*个?(小时|分钟)/.exec(line);
  const n =
    amount && (Number(amount[1]) || '零一二三四五六七八九十'.indexOf(amount[1].replace('两', '二')));
  const minutes = n && amount ? n * (amount[2] === '小时' ? 60 : 1) : 0;
  return {
    date:
      date && z.iso.date().safeParse(date).success
        ? date
        : /后天/.test(line)
          ? add(today, 2)
          : /明天/.test(line)
            ? add(today, 1)
            : /今天/.test(line)
              ? today
              : '',
    minutes: minutes > 0 && minutes <= 1440 ? minutes : undefined,
    background:
      foundations.find((v) => line.includes(v)) ||
      (/没听课|没学过|什么都不会|零基础/.test(line) ? foundations[1] : undefined),
    emphasis: line.match(/老师(?:说|强调|划了|要求)[：:]?([^，。！？,!?]{1,90})/)?.[1],
  };
}

export function connectSprint(
  p: Profile,
  input: Omit<Sprint, 'scopes' | 'start'>,
  teacher: boolean,
  others: string[],
  now = Date.now(),
) {
  const current = focus(p);
  if (!current || p.phase !== '学习' || p.mode !== '期末应试' || pendingDrill(p))
    throw Error('请先选好复习内容');
  const scopes = [current.id];
  if (teacher && current.level !== '核心') {
    const confirmed = {
      ...current,
      id: uid(),
      time: now,
      level: '核心' as const,
      reason: '本人确认老师强调过这一项',
    };
    p.scope.push(confirmed);
    scopes[0] = p.focus = confirmed.id;
  }
  const latest = new Map(p.scope.map((x) => [x.node, x]));
  for (const name of new Set(others.map((x) => x.trim()).filter(Boolean))) {
    if (name === current.node) continue;
    let row = latest.get(name);
    if (row?.level === '暂缓') throw Error('暂缓项需单独确认');
    if (!row) {
      row = {
        id: uid(),
        time: now,
        node: name,
        rank: '未知',
        level: '暂定',
        reason: '个人确认的备考清单',
      };
      p.scope.push(row);
    }
    scopes.push(row.id);
  }
  p.sprint = sprintSchema.parse({ ...input, scopes, start: now });
}

export function available(s: State, p: Profile, now = new Date()) {
  const date = localDate(now),
    start = now.getHours() * 60 + now.getMinutes() + 1;
  const planned = s.plans.filter(
    (a) => a.subject === p.subject && validPlan(s, a) && a.date === date && min(a.end) > start,
  );
  return {
    planned,
    gaps: free(s, date, start, 1440)
      .filter(([a, b]) => b - a >= 10)
      .slice(0, 2)
      .map(([a, b]) => clock(a) + '–' + (b === 1440 ? '24:00' : clock(b))),
  };
}
export function remaining(t: Sprint, now: number) {
  const ends: number[] = [];
  if (t.minutes) ends.push(t.start + t.minutes * 60000);
  if (t.date) ends.push(new Date(t.date + 'T' + (t.at || '23:59')).getTime());
  return Math.max(0, Math.ceil((Math.min(...ends) - Math.max(t.start, now)) / 60000));
}
export function activeSprint(p: Profile) {
  return p.mode === '期末应试' && p.focus && p.sprint?.scopes.includes(p.focus) ? p.sprint : undefined;
}
export function closeDue(p: Profile, now = Date.now()) {
  const t = activeSprint(p);
  return !!t && remaining(t, now) <= 10;
}
export function reconcile(p: Profile, now = Date.now()) {
  if (p.phase === '学习' && closeDue(p, now)) p.phase = '收尾';
}
export type Signal = {
  node: string;
  papers: number;
  points: number;
  known?: number;
  count: number;
  kinds: string[];
};
export function route(p: Profile, signals: Signal[] = [], now = Date.now()) {
  const t = activeSprint(p);
  if (!t || p.phase === '已停止') return [];
  const left = remaining(t, now);
  let budget = left;
  const closing = left <= 10 || p.phase === '收尾';
  const passGoal = /及格|稳过|过线/.test(p.goal);
  const list = p.scope
    .filter((x) => t.scopes.includes(x.id) && x.level !== '暂缓')
    .map((x) => {
      const learned = ['L3', 'L4', 'L5'].includes(level(p, x.node));
      const check = p.actions
        ?.filter((a) => a.scope === x.id && a.time >= t.start && a.check)
        .at(-1)?.check;
      const failed = wrong({ ...p, focus: x.id });
      const missed = failed > 0 || check?.right === false || level(p, x.node) === '待复核';
      const paper = signals.find((a) => a.node === x.node);
      const basic = t.background === '完全没学过' || t.background === '想不起来了';
      const cost = learned ? 4 : missed ? 8 : check?.right ? 6 : basic ? 15 : 10;
      const priority = ['P0', 'P1', 'P2', '未知', 'P3'].indexOf(x.rank);
      const skipped =
        !t.resumed?.includes(x.id) &&
        p.actions?.some((a) => a.time >= t.start && a.scope === x.id && a.type === 'SKIP');
      const score =
        (x.level === '核心' ? 50 : 0) +
        (4 - priority) * 6 +
        (missed ? 12 : 0) -
        (learned ? 35 : 0) +
        (paper ? Math.min(8, paper.papers * 2 + paper.points / 10) : 0) -
        cost / (passGoal ? 1.5 : 3);
      const task = closing
        ? missed
          ? '回看错题'
          : '合上资料回忆'
        : learned
          ? '快速回忆'
          : failed >= 2
            ? '拆成一步，换个例子'
            : missed
              ? '先纠正一个错误'
              : check?.right
                ? '直接练习'
                : basic
                  ? '先看基础示范'
                  : '先做基础题';
      const reason = [
        x.level === '核心' ? '已确认重点' : x.level === '暂定' ? '通用建议' : x.level,
        missed ? '有失误' : '',
        passGoal && !learned ? '先保基础步骤' : '',
        paper
          ? '往卷 ' +
            paper.papers +
            ' 份' +
            (paper.known === 0 ? ' · 分值未知' : ' · 已知 ' + paper.points + ' 分')
          : '',
        learned ? '有独立证据' : '',
      ]
        .filter(Boolean)
        .join(' · ');
      return { x, score, task, reason, cost, skipped };
    })
    .sort((a, b) => b.score - a.score);
  // Only move a prerequisite if the learner has included it in this sprint.
  for (const [base, target] of [
    [node, '会计分录'],
    ['导数', math],
    ['可变资本', econ],
    ['供给与需求', '市场均衡'],
  ]) {
    const i = list.findIndex(
      (row) => row.x.node === base && !row.skipped && !['L3', 'L4', 'L5'].includes(level(p, base)),
    );
    const j = list.findIndex((row) => row.x.node === target && !row.skipped);
    if (!closing && j >= 0 && i >= 0) {
      list[i].reason += ' · ' + target + ' 的基础';
      if (i > j) list.splice(j, 0, ...list.splice(i, 1));
    }
  }
  return list.map((row, index) => {
    const minutes =
      row.skipped || budget < 1 || (!closing && index > 0 && row.cost > budget)
        ? 0
        : Math.min(budget, row.cost);
    budget -= minutes;
    return { ...row, minutes };
  });
}
export type Card = {
  formula: string;
  method: string;
  example: string;
  trap: string;
  checks: [string, string[], number, string][];
};
const cards: Record<string, Card> = {
  [micro]: {
    formula: '市场出清时，需求量 = 供给量。',
    method: '先列出同一价格下的两边数量。令它们相等，解出价格，再代回检查。',
    example: '需求和供给同时是 20 件，买卖意愿在这一价格下匹配。',
    trap: '曲线平移与沿曲线移动不同。',
    checks: [
      [
        '价格不变，购买意愿增强，需求曲线怎样变？',
        ['向右移', '向左移', '不动'],
        0,
        '每个价格下想买得更多，需求曲线向右移。',
      ],
      [
        '价格上升，其他条件不变，沿正常向下的需求曲线移动，需求量怎样变化？',
        ['增加', '减少', '不变'],
        1,
        '这是沿曲线的数量变化。',
      ],
    ],
  },
  [node]: {
    formula: '资产 = 负债 + 所有者权益',
    method: '先列发生变化的两项，再检查等式两边变化是否相同。',
    example: '小城公司用现金购买设备，现金减少，设备增加，资产总额不变。',
    trap: '借款要归还，不能当作收入。',
    checks: [
      [
        '赊购办公设备，哪两项增加？',
        ['资产和负债', '负债和权益', '资产和权益'],
        0,
        '设备是资产，未付货款是负债。',
      ],
      [
        '收回应收账款，资产总额怎样变化？',
        ['增加', '减少', '不变'],
        2,
        '应收账款变为存款，只改变资产构成。',
      ],
    ],
  },
  [math]: {
    formula: '连续且可导时，边际成本 MC(q) = C′(q)',
    method: '先求导，再代入产量，结果按每单位产量解释。',
    example: 'C(q) = q³ + 9，则 MC(q) = 3q²。',
    trap: '平均成本是 C(q)/q，不等于边际成本的一般定义。',
    checks: [
      [
        '固定成本增加 10，其他条件不变，边际成本如何变化？',
        ['增加 10', '不变', '减少 10'],
        1,
        '常数项求导为零。',
      ],
      ['C(q) = q³，在 q = 2 处的导数是多少？', ['8', '6', '12'], 2, '先求 3q² 再代入 2。'],
    ],
  },
  [econ]: {
    formula: '剩余价值率 = 剩余价值 ÷ 可变资本 × 100%',
    method: '先分清不变资本和可变资本，再代入同一期间的量。',
    example: '剩余劳动与必要劳动各占一半时，剩余价值率是 100%。',
    trap: '别用全部预付资本作分母。',
    checks: [
      [
        '可变资本不变，剩余价值加倍，剩余价值率怎样变化？',
        ['减半', '不变', '加倍'],
        2,
        '分母不变，分子加倍。',
      ],
      [
        '剩余劳动 2 小时，必要劳动 8 小时，剩余价值率是多少？',
        ['20%', '25%', '40%'],
        1,
        '2 除以 8 得到 25%。',
      ],
    ],
  },
};
export function card(name: string) {
  return Object.hasOwn(cards, name) ? cards[name] : undefined;
}
export function diagnostic(p: Profile, now = Date.now()) {
  const t = activeSprint(p),
    f = focus(p);
  if (!t || !f || p.phase !== '学习' || pendingDrill(p) || closeDue(p, now)) return;
  const index =
    p.actions?.filter((x) => x.type === 'CHECK' && x.scope === f.id && x.time >= t.start).length || 0;
  if (index >= (remaining(t, now) < 30 ? 1 : 2)) return;
  const q = card(f.node)?.checks[index];
  if (q) return { index, q };
}
export type Setup = { input: Omit<Sprint, 'start' | 'scopes'>; teacher: boolean; others: string[] };
