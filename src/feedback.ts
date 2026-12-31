import { focus, canTeach, pendingDrill, uid, type Profile } from './harness';
import { activeSprint, diagnostic, closeDue, reconcile } from './sprint';
import type { Action, Activity } from './lessonState';

export const labels = {
  EXAMPLE: '举个例子',
  CHANGE: '换个方式讲',
  TRY: '开始做题',
  HINT: '给我一点提示',
  FORGOT: '想不起来了',
  ALONE: '我想自己试试',
  SIMILAR: '再来一道类似题',
  WHY: '讲讲为什么错',
  NEXT: '我会了，下一题',
  SKIP: '先跳过',
  FINISH: '今天学到这里',
  CHECK: '快速诊断',
  LAB: '动手算一算',
  SHEET: '考前一页纸',
  RETELL: '用自己的话讲一遍',
};
function snapshot(p: Profile) {
  const f = focus(p),
    drill = pendingDrill(p);
  const last = p.turns.filter((t) => t.node === f?.node).at(-1);
  const exam = p.history.filter((t) => t.node === f?.node && !t.stopped).at(-1);
  const recent = exam && exam.ended >= (last?.drill?.completed || last?.time || 0) ? exam : last;
  const stage: Activity['stage'] = drill
    ? '练习'
    : p.phase === '收尾'
      ? '收尾'
      : recent && ('marks' in recent || recent.drill)
        ? '反馈'
        : '讲解';
  return { stage, record: drill?.id || recent?.id, pending: !!drill };
}
export function choices(p: Profile, now = Date.now()): Action[] {
  if (!canTeach(p) || !focus(p) || p.mode === '快速答疑') return [];
  const stage = snapshot(p).stage;
  if (stage === '练习') return ['HINT', 'FORGOT', 'ALONE'];
  if (stage === '收尾' || closeDue(p, now) || p.fatigue) return ['CHANGE', 'FINISH'];
  if (stage !== '反馈') return ['EXAMPLE', 'CHANGE', 'TRY'];
  const latest = p.history.find((h) => h.id === snapshot(p).record);
  return latest?.marks.includes('正确') ? ['SIMILAR', 'NEXT'] : ['SIMILAR', 'WHY', 'NEXT'];
}
export function dispatch(
  p: Profile,
  action: Action,
  now = Date.now(),
  answer?: { index: number; choice: number },
) {
  const f = focus(p);
  if (!canTeach(p) || !f || p.mode === '快速答疑') throw Error('没有当前教学任务');
  reconcile(p, now);
  const snapshotNow = snapshot(p);
  const event: Activity = {
    ...snapshotNow,
    id: uid(),
    session: p.session,
    scope: f.id,
    node: f.node,
    time: now,
    type: action,
  };
  if (action === 'CHECK') {
    const next = diagnostic(p, now);
    if (
      !next ||
      !answer ||
      answer.index !== next.index ||
      !Number.isInteger(answer.choice) ||
      answer.choice < -1 ||
      answer.choice >= next.q[1].length
    )
      throw Error('诊断已结束');
    event.check = { ...answer, right: answer.choice === next.q[2] };
  } else if (action === 'SKIP') {
    if (p.sprint) p.sprint.resumed = p.sprint.resumed?.filter((x) => x !== p.focus);
    if (!activeSprint(p) || p.phase !== '学习' || snapshotNow.pending) throw Error('暂时不能跳过');
  } else if (action === 'RETELL' || action === 'SHEET' || action === 'LAB') {
    if (snapshotNow.pending) throw Error('请先提交练习');
  } else if (action !== 'FINISH' && !choices(p, now).includes(action))
    throw Error('操作不适用于当前阶段');
  if (action === 'CHANGE' || action === 'FORGOT') p.confused = true;
  if (action === 'FINISH') p.phase = '已停止';
  (p.actions ??= []).push(event);
  return event;
}
export function helpText(p: Profile) {
  const drill = pendingDrill(p);
  if (!drill) return '';
  const last = p.actions?.filter((a) => a.record === drill.id).at(-1);
  return last?.type === 'FORGOT'
    ? '先找题目问的量。把已知条件逐条写下，不确定可以跳过。'
    : last?.type === 'HINT'
      ? '圈出已知量和要求的量，先写出连接它们的关系。提示不计独立作答。'
      : '';
}
