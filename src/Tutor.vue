<script setup lang="ts">
import ChatRoom from './ChatRoom.vue';
import Modal from './Modal.vue';
import TeachingText from './TeachingText.vue';
import Lab from './Lab.vue';
import Retell from './Retell.vue';
import type { Retelling } from './lessonState';
import { summarize } from './papers';
import SprintDesk from './SprintDesk.vue';
import { choices, dispatch, labels, helpText } from './feedback';
import type { Action } from './lessonState';
import {
  activeSprint,
  connectSprint,
  reconcile,
  closeDue,
  route,
  type Setup,
  type Signal,
} from './sprint';
import StudyStart from './StudyStart.vue';
import { applyDraft, meaning, type Draft, type Path } from './guidance';
import { ICONS } from './art';
import { nextTick, onMounted } from 'vue';
import { buildContext, findExcerpts, priorities, strategy } from './context';
import { indexKey } from './library';
import { file } from './store';
import { review } from './planning';
import { computed, ref, onUnmounted, watch } from 'vue';
import { state as s, change, currentRevision } from './store';
import {
  fresh,
  freeze,
  focus,
  canTeach,
  level,
  validateReply,
  wrong,
  recurring,
  errors,
  canReview,
  parseDrill,
  pendingDrill,
  type Evidence,
  uid,
  type Profile,
  type Scope,
} from './harness';
import { topicFor } from './questions';
import { identify, price } from './providers';
import { chat, locked, secretIn, localActive } from './gateway';
import type { Subject } from './model';
const props = defineProps<{ sub: Subject; citation: string; tasks: boolean; connecting: boolean }>();
const emit = defineEmits(['clear', 'connect', 'locate', 'tasks', 'shelf']);
const id = props.sub.id,
  base = fresh(id);
const p = computed(() => s.value.profiles.find((x) => x.subject === id) || base);
// A first question can be previewed without creating or changing a study profile.
const quickStart = computed(() => !canTeach(p.value) && !p.value.focus && p.value.phase === '学习');
const session = computed<Profile>(() => (quickStart.value ? { ...p.value, mode: '快速答疑' } : p.value));
const reviewing = ref(false);
const room = ref<InstanceType<typeof ChatRoom>>();
const f = computed(() => focus(p.value));
const supported = computed(() => topicFor(props.sub.name));
const canAssess = computed(
  () =>
    !!supported.value &&
    supported.value === f.value?.node &&
    canTeach(p.value) &&
    p.value.mode !== '快速答疑' &&
    !pendingDrill(p.value),
);
const topic = ref(f.value?.node || supported.value),
  reason = ref(''),
  priority = ref<Scope['rank']>(f.value?.rank || '未知'),
  scope = ref<Scope['level']>(f.value?.level || '暂定');
const minutes = ref(10),
  ask = ref(''),
  response = ref(''),
  error = ref(''),
  req = ref<AbortController>(),
  allow = ref(false);
const memory = ref(false),
  found = ref(''),
  searching = ref(false),
  lookup = ref('');
const excerpt = computed(() => props.citation || found.value);
const order = computed(() => priorities(p.value));
watch([ask, () => props.citation, () => p.value.focus], () => {
  found.value = lookup.value = '';
  if (requestedExercise.value !== ask.value) requestedExercise.value = '';
});
watch(
  [ask, excerpt, memory, () => s.value.rev],
  () => {
    allow.value = false;
  },
  { flush: 'sync' },
);
async function search() {
  const q = ask.value.trim(),
    target = f.value?.node;
  if (!q || searching.value) return;
  searching.value = true;
  try {
    const r = await findExcerpts(id, s.value.books, q === '继续' && target ? target : q, (k) =>
      file(indexKey(k)),
    );
    if (ask.value.trim() !== q || target !== f.value?.node) return;
    found.value = r.excerpts;
    lookup.value =
      (r.excerpts ? '已找到相关原文，请核对下方摘录' : '没有匹配的已索引正文') +
      (r.skipped ? ' · 跳过 ' + r.skipped + ' 个过大或无法读取的索引' : '');
  } finally {
    searching.value = false;
  }
}
function prepare(drill: boolean) {
  return buildContext({
    p: session.value,
    subject: id,
    name: props.sub.name,
    question: ask.value.trim(),
    source: excerpt.value,
    memory: memory.value,
    drill,
    exam: !!s.value.paper,
    books: s.value.books,
  });
}
const preview = computed(() => {
  try {
    const data = prepare(false);
    return {
      message: JSON.stringify(JSON.parse(data.messages[1].content), null, 2),
      summary:
        '估算输入约 ' +
        data.tokens +
        ' Token' +
        (data.omitted.length ? ' · 已裁剪' + data.omitted.join('、') : ''),
    };
  } catch (e) {
    return { summary: (e as Error).message, message: '' };
  }
});
const stopping = computed(() =>
  /^(停止|结束|停下|不学了|今天到此为止|停止学习|今天先到这里)[！。!]*$/.test(ask.value.trim()),
);
function annotate(h: Evidence, value: string) {
  const mistake = errors.find((x) => x === value);
  update((x) => (x.history.find((e) => e.id === h.id)!.mistake = mistake));
}
function recordReview(h: Evidence, e: Event) {
  if (!canReview(h)) return;
  const values = new FormData(e.target as HTMLFormElement);
  const review = {
    time: Date.now(),
    source: String(values.get('source')),
    feedback: String(values.get('feedback')),
  };
  update((x) => (x.history.find((a) => a.id === h.id)!.review = review));
}
const waiting = computed(() => pendingDrill(p.value));
const answer = ref('');
async function finishDrill(skip: boolean) {
  const item = waiting.value;
  if (!item || !item.drill || (!skip && !answer.value.trim())) return;
  const text = skip ? '' : answer.value;
  if (secretIn(text)) {
    error.value = '请勿输入 Key';
    return;
  }
  if (
    await update((x) => {
      const row = x.turns.find((t) => t.id === item.id)!.drill!;
      row.completed = Date.now();
      row.answer = text;
    })
  ) {
    answer.value = '';
    openChat();
  }
}
function followUp(text: string) {
  allow.value = false;
  ask.value = text.slice(0, 4000);
  if (openChat()) nextTick(() => room.value?.focus());
}
const recent = computed(() => p.value.history.at(-1));
function update(fn: (v: Profile) => void) {
  return change((d) => {
    if (d.paper) throw Error();
    let x = d.profiles.find((x) => x.subject === id);
    if (!x) {
      x = structuredClone(base);
      d.profiles.push(x);
    }
    fn(x);
    if (
      secretIn(x.goal) ||
      secretIn(x.memory) ||
      secretIn(x.scope.at(-1)?.reason || '') ||
      secretIn(x.scope.at(-1)?.node || '')
    )
      throw Error();
  });
}
async function lock() {
  const scopeRow = {
    id: uid(),
    time: Date.now(),
    node: topic.value,
    rank: p.value.mode === '期末应试' ? priority.value : '未知',
    reason: reason.value,
    level: p.value.mode === '期末应试' ? scope.value : '暂定',
  };
  if (
    await update((x) => {
      delete x.sprint;
      x.scope.push(scopeRow);
      x.focus = scopeRow.id;
    })
  ) {
    reason.value = '';
    ask.value = '';
  }
}
async function start() {
  if (req.value || !canAssess.value) return;
  if (
    activeSprint(p.value) &&
    closeDue(p.value) &&
    !confirm('本轮已到收尾时间。仍要开始这次限时测试吗？')
  )
    return;
  await change((d) => {
    if (d.paper) throw Error();
    d.paper = freeze(
      d.profiles.find((x) => x.subject === id)!,
      minutes.value,
    );
  });
}
const requestedExercise = ref('');
const now = ref(Date.now()),
  showSheet = ref(false);
const signals = computed<Signal[]>(() =>
  summarize(s.value.books, id).rows.filter((x) => x.node !== '未分类'),
);
const timer = setInterval(() => {
  now.value = Date.now();
}, 5000);
onUnmounted(() => clearInterval(timer));
watch(
  () => p.value.phase === '学习' && closeDue(p.value, now.value),
  (due) => {
    if (due && !s.value.paper) {
      req.value?.abort();
      void update((x) => reconcile(x));
    }
  },
  { immediate: true },
);
const lab = ref(false);
const retell = ref<InstanceType<typeof Retell>>(),
  testLink = ref<HTMLElement>();
async function saveRetelling(value: Retelling) {
  if (req.value || value.node !== f.value?.node) return;
  if (
    await update((x) => {
      dispatch(x, 'RETELL', value.time);
      (x.retellings ??= []).push(value);
    })
  )
    retell.value?.saved();
}
function locationFor(source: string) {
  const matches = s.value.books.filter(
    (b) => b.subject === id && b.status === '已索引' && source.startsWith(b.title + ' · '),
  );
  if (matches.length !== 1) return;
  const b = matches[0];
  const page = /^(?:页|段)(\d+)\n/.exec(source.slice(b.title.length + 3));
  if (page && Number(page[1]) >= 1 && Number(page[1]) <= b.chapters.length)
    return { id: b.id, page: Number(page[1]) - 1 };
}
async function locate(source: string) {
  const loc = locationFor(source);
  if (!loc) return;
  try {
    const pages = JSON.parse(await (await file(indexKey(loc.id))).text());
    const quote = source
      .slice(source.indexOf('\n') + 1)
      .split('\n\n')[0]
      .replace(/…$/, '');
    if (quote && pages[loc.page]?.includes(quote)) return emit('locate', loc.id, loc.page);
  } catch {}
  error.value = '没有找到对应原文，请在资料里核对。';
}
async function check(index: number, choice: number) {
  await update((x) => {
    dispatch(x, 'CHECK', Date.now(), { index, choice });
  });
}
async function changeTopic(target?: string) {
  if (req.value || !activeSprint(p.value)) return;
  const selected =
    target || route(p.value, signals.value).find((a) => a.x.id !== p.value.focus && !a.skipped)?.x.id;
  if (!selected || !confirm('切换到清单中的另一项？当前计划可能暂停显示，学习记录会保留。')) return;
  if (
    await update((x) => {
      if (
        !activeSprint(x)?.scopes.includes(selected) ||
        closeDue(x) ||
        pendingDrill(x) ||
        x.phase !== '学习'
      )
        throw Error();
      if (!target) dispatch(x, 'SKIP');
      if (target) x.sprint!.resumed = [...new Set([...(x.sprint!.resumed || []), target])];
      x.focus = selected;
      x.session = uid();
    })
  ) {
    topic.value = f.value!.node;
    scope.value = f.value!.level;
    priority.value = f.value!.rank;
    ask.value = '';
    emit('clear');
  }
}
async function quick(action: Action) {
  if (req.value) return;
  if (action === 'FINISH') {
    stop();
    return;
  }
  if (
    !(await update((x) => {
      dispatch(x, action);
    }))
  )
    return;
  if (action === 'LAB') {
    lab.value = true;
    return;
  }
  if (action === 'SHEET') {
    showSheet.value = true;
    return;
  }
  if (waiting.value) return;
  const exercise = ['TRY', 'SIMILAR', 'NEXT'].includes(action);
  if (exercise && !connected.value) {
    if (canAssess.value) await start();
    return;
  }
  const record = p.value.actions?.at(-1)?.record;
  const lastTest = p.value.history.find((h) => h.id === record);
  const lastPractice = p.value.turns.find((t) => t.id === record);
  const reference =
    action === 'WHY' || action === 'SIMILAR' ? lastTest?.questions[0].prompt || lastPractice?.reply : '';
  followUp(
    (reference ? '围绕这道题：' + reference.slice(0, 500) + '。' : '') +
      (exercise ? '请给我一道新的基础练习。' : labels[action]),
  );
  requestedExercise.value = exercise ? ask.value : '';
}
function stop() {
  req.value?.abort();
  ask.value = '';
  allow.value = memory.value = false;
  response.value = '';
  update((x) => {
    if (canTeach(x) && focus(x) && x.mode !== '快速答疑') dispatch(x, 'FINISH');
    else x.phase = '已停止';
  });
}
onUnmounted(() => req.value?.abort());
async function send(drill = false) {
  if (requestedExercise.value && ask.value === requestedExercise.value) drill = true;
  const c = s.value.provider,
    v = session.value,
    question = ask.value.trim(),
    source = excerpt.value;
  if (stopping.value) {
    stop();
    return;
  }
  if (closeDue(v) && v.phase === '学习') {
    await update((x) => reconcile(x));
    return;
  }
  if (waiting.value || !c || !question || !allow.value || req.value || s.value.paper || !canTeach(v))
    return;
  if (secretIn(question + source)) {
    reviewing.value = false;
    allow.value = false;
    error.value = '请勿发送 Key';
    return;
  }
  const firstQuestion = quickStart.value;
  reviewing.value = false;
  const current = v.mode === '快速答疑' ? '答疑' : f.value!.node;
  req.value = new AbortController();
  error.value = response.value = '';
  const signal = req.value.signal;
  try {
    const payload = prepare(drill);
    if (
      !(await currentRevision()) ||
      signal.aborted ||
      !allow.value ||
      s.value.paper ||
      s.value.provider !== c
    )
      return;
    const result = await chat(
      c,
      payload.messages,
      signal,
      (t) => (response.value = drill ? '校验自拟题中…' : t),
    );
    if (signal.aborted) return;
    if (
      !drill &&
      (wrong(v) >= 2 || v.confused) &&
      v.turns.some((t) => t.node === current && t.reply.trim() === result.text.trim())
    ) {
      error.value = '这次讲法没有变化，没再记一遍。请换个例子或只问第一步。';
      return;
    }
    let exercise;
    try {
      validateReply(result.text);
      exercise = drill ? parseDrill(result.text) : undefined;
    } catch {
      error.value = drill ? '练习格式或题干校验失败，本轮未保存' : '回复格式校验失败，本轮未保存';
      return;
    }
    if (
      await update((x) => {
        if (firstQuestion && !x.focus && x.phase === '学习') x.mode = '快速答疑';
        if (
          pendingDrill(x) ||
          x.mode !== v.mode ||
          !canTeach(x) ||
          (closeDue(x) && v.phase === '学习') ||
          x.focus !== v.focus ||
          x.session !== v.session
        )
          throw Error();
        x.turns.push({
          id: uid(),
          session: x.session,
          node: current,
          time: Date.now(),
          ask: question,
          source: payload.source,
          support: strategy(v),
          reply: exercise?.question ?? result.text,
          drill: exercise,
          tokens: result.tokens,
        });
      })
    ) {
      ask.value = '';
      emit('clear');
    }
  } catch (e) {
    error.value = (e as Error).message;
  } finally {
    response.value = '';
    req.value = undefined;
    if (blocked.value) showDesk();
    allow.value = false;
  }
}

const options = [
  ['准备考试', '抓住重点，先练基础题', 'target'],
  ['系统学习', '从基础开始，一步步理解原理', 'book'],
  ['刷题练习', '做一道题，看看哪里还不熟', 'todo'],
  ['复习巩固', '回看错题和需要复习的内容', 'brain'],
] as const;
const path = ref<Path>();
const feedback = ref<HTMLElement>();
defineExpose({
  openChat,
  resume: (result = false) => {
    if (
      result ||
      waiting.value ||
      p.value.phase === '已停止' ||
      (!connected.value && !visibleTurns.value.length)
    ) {
      showDesk(result && feedback.value ? feedback.value : desk.value);
    } else openChat();
  },
});
const modes = ref<HTMLElement>(),
  records = ref<HTMLDetailsElement>(),
  desk = ref<HTMLElement>(),
  advanced = ref<HTMLDetailsElement>();
function jump(el?: HTMLElement) {
  nextTick(() => {
    el?.focus({ preventScroll: true });
    el?.scrollIntoView({ block: 'start' });
  });
}
function choose(label: Path | '复习巩固') {
  if (req.value) return;
  if (label === '复习巩固' && records.value) {
    records.value.open = true;
    jump(records.value);
    return;
  }
  if (label !== '复习巩固') path.value = label;
}
async function begin(value: Draft, ai: boolean, setup?: Setup) {
  const chosen = path.value;
  if (!chosen || req.value) return;
  if (
    await update((x) => {
      applyDraft(x, chosen, value, ai);
      delete x.sprint;
      if (setup) {
        connectSprint(x, setup.input, setup.teacher, setup.others);
        reconcile(x);
      }
    })
  ) {
    path.value = undefined;
    topic.value = value.topic.trim();
    priority.value = f.value?.rank || '未知';
    scope.value = f.value?.level || '暂定';
    allow.value = false;
    ask.value = chosen === '刷题练习' ? '围绕这个知识点出一道基础练习' : '请从一个简单的例子开始讲。';
    if (advanced.value) advanced.value.open = false;
    if (chosen === '系统学习' && connected.value) openChat();
    else jump(desk.value);
  }
}
const connected = computed(
  () =>
    !props.connecting &&
    !!s.value.provider &&
    (!identify(s.value.provider.base) || !locked(s.value.provider.base)),
);
const continuing = computed(() => canTeach(p.value) || !!waiting.value || p.value.phase === '已停止');
const blocked = computed(() => !!waiting.value || (!canTeach(p.value) && !quickStart.value));
const visibleTurns = computed(() =>
  p.value.turns.filter((t) => !t.drill || t.drill.completed).slice(-10),
);
function openChat() {
  if (blocked.value) {
    showDesk();
    return false;
  }
  emit('tasks', false);
  return true;
}
function showDesk(target = desk.value) {
  if (req.value) return;
  emit('tasks', true);
  jump(target);
}
function showRecords() {
  if (records.value) records.value.open = true;
  showDesk(records.value);
}
function reviewQuestion() {
  if (secretIn(ask.value + excerpt.value)) {
    error.value = '请勿发送 Key';
    return;
  }
  error.value = '';
  reviewing.value = true;
}
function closeReview() {
  reviewing.value = false;
  allow.value = false;
}
onMounted(() => {
  if (blocked.value) showDesk();
});
watch(blocked, (value) => {
  if (value) {
    closeReview();
    if (!req.value) showDesk();
  }
});
</script>
<template>
  <ChatRoom
    v-show="!tasks"
    :active="!tasks"
    ref="room"
    v-model="ask"
    :subject="sub.name"
    :connected="connected"
    :busy="!!req"
    :status="error"
    :empty="!visibleTurns.length && !req"
    :stopping="stopping"
    :topic="p.mode !== '快速答疑' ? f?.node : undefined"
    :attachment="excerpt.split('\n')[0]"
    @tasks="showDesk(modes)"
    @topic="showDesk()"
    @materials="emit('tasks', true)"
    @records="showRecords"
    @review="reviewQuestion"
    @back="emit('shelf')"
    @connect="emit('connect')"
    @stop="stop"
    @cancel="req?.abort()"
    @clear="
      found = lookup = '';
      emit('clear');
    "
  >
    <article :key="a.id" v-for="a in visibleTurns">
      <p class="bubble">{{ a.ask }}</p>
      <small class="reply-label">
        <span v-html="ICONS.spark" aria-hidden="true" />
        {{ a.node }} · {{ a.drill ? '练习' : '讲解' }} · 模型反馈
      </small>
      <TeachingText :text="a.reply" :plain="!!a.drill" />
      <template v-if="a.drill">
        <p>原答 · {{ a.drill.answer || '跳过' }}</p>
        <div>
          模型参考，需核对 ·
          <TeachingText :text="a.drill.rubric" plain />
        </div>
      </template>
      <div class="chat-followups">
        <button
          class="chip"
          v-if="
            !req &&
            connected &&
            s.provider &&
            !waiting &&
            canTeach(p) &&
            a.node === (p.mode === '快速答疑' ? '答疑' : f?.node)
          "
          @click="
            followUp(a.reply + (a.drill ? ' 我答：' + a.drill.answer + ' 请独立核对。' : ' 我想追问：'))
          "
        >
          放入提问框
        </button>
        <button
          v-if="!req && p.phase !== '已停止' && !a.drill && a.node === f?.node && !a.explained"
          class="text-btn"
          @click="update((x) => (x.turns.find((t) => t.id === a.id)!.explained = true))"
        >
          确认本轮已讲解（不算独立作答）
        </button>
        <button
          v-if="!req && !a.drill"
          class="text-btn"
          @click="update((x) => (x.turns.find((t) => t.id === a.id)!.unresolved = !a.unresolved))"
        >
          {{ a.unresolved ? '标为已解决' : '仍有疑问' }}
        </button>
        <small v-if="a.tokens">{{ a.tokens }} Token</small>
      </div>
      <details v-if="a.source">
        <summary>用户提供的摘录</summary>
        {{ a.source }}
        <button class="chip" v-if="locationFor(a.source)" @click="locate(a.source)">回到教材原文</button>
      </details>
    </article>

    <article v-if="req" aria-live="off">
      <p class="bubble">{{ ask }}</p>
      <small class="reply-label">
        <span v-html="ICONS.spark" aria-hidden="true" />
        小城正在回答
      </small>
      <div>{{ response || '正在等待回复…' }}</div>
    </article>
  </ChatRoom>
  <Modal
    v-if="reviewing && connected && s.provider && !blocked"
    title="确认这次提问"
    @close="closeReview"
  >
    <div class="stack">
      <p class="review-question">{{ ask }}</p>
      <div class="line">
        <label>
          <input type="checkbox" v-model="memory" />
          连续教学
        </label>
        <button class="chip" v-if="!citation" :disabled="!ask.trim() || searching" @click="search">
          {{ searching ? '检索中…' : '从本学科查教材' }}
        </button>
      </div>
      <small v-if="memory">
        本次可带上这个知识点的历史、学习记忆、进度、错题结果和阅读位置。请核对发送预览。
      </small>
      <small v-if="lookup">{{ lookup }}</small>
      <pre
        v-if="
          excerpt
        ">{{excerpt}}<button class="chip" @click="found=lookup='';emit('clear')">移除摘录</button></pre>
      <details>
        <summary>查看要发送的内容与高级设置</summary>
        <label>
          输入预算（估算 Token）
          <select
            class="select"
            :value="p.budget ?? 4096"
            @change="update((x) => (x.budget = Number(($event.target as HTMLSelectElement).value)))"
          >
            <option v-for="n in [1024, 2048, 4096, 8192, 16384]" :value="n">{{ n }}</option>
          </select>
        </label>
        <small>
          发送到
          {{
            s.provider.base
          }}。下方为答疑所用数据。生成练习会更换教学规则。历史回复和教材均视为未核实素材。
        </small>
        <pre style="max-height: 36dvh; overflow: auto">{{ preview.message }}</pre>
        <small v-if="ask.trim()">{{ preview.summary }}</small>
      </details>

      <label>
        <input type="checkbox" v-model="allow" />
        同意本次向 {{ identify(s.provider.base)?.name || s.provider.base }} ·
        {{ s.provider.model }} 发送学科、目标、学习内容与依据、教学偏好和问题{{
          excerpt ? '，含上方摘录' : ''
        }}{{ memory ? '，含学习记忆、复述与历史' : '' }}。{{
          localActive(s.provider.base) ? '经过本机启动器。' : ''
        }}{{ price(identify(s.provider.base), s.provider.model) }}，可能扣费。
      </label>
      <button
        class="btn btn-primary"
        :disabled="!stopping && (!allow || !ask.trim() || searching)"
        @click="send(false)"
      >
        {{ stopping ? '立即停止' : requestedExercise ? '发送并出题' : '发送' }}
      </button>
      <button
        v-if="session.mode !== '快速答疑' && p.phase === '学习' && !p.fatigue && !requestedExercise"
        class="chip"
        :disabled="!allow || !ask.trim() || searching || stopping"
        @click="send(true)"
      >
        按提问生成一道练习
      </button>
    </div>
  </Modal>
  <div v-show="tasks">
    <StudyStart
      v-if="path"
      :name="sub.name"
      :profile="p"
      :supported="supported"
      :path="path"
      @close="path = undefined"
      @accept="begin"
    />
    <button v-if="continuing" class="action-row suggestion" @click="jump(desk)">
      <span class="action-icon" v-html="ICONS.play" />
      <span>
        <strong>继续上次学习</strong>
        <small>{{ waiting ? '还有一道练习没做完' : f?.node || p.mode }}</small>
      </span>
      <span v-html="ICONS.chevron" />
    </button>
    <template v-if="p.phase === '学习' && !waiting">
      <div ref="modes" tabindex="-1" class="section-head">
        <h2 class="section-title">今天想怎么学？</h2>
      </div>
      <div class="study-options">
        <button
          class="action-row"
          v-for="[name, desc, icon] in options"
          :key="name"
          :disabled="!!req"
          @click="choose(name)"
        >
          <span class="action-icon" aria-hidden="true" v-html="ICONS[icon]" />
          <span>
            <strong>{{ name }}</strong>
            <small>{{ desc }}</small>
          </span>
          <span aria-hidden="true" v-html="ICONS.chevron" />
        </button>
      </div>
    </template>
    <section ref="desk" tabindex="-1" class="desk">
      <div class="section-head">
        <h2 class="section-title">学习助手</h2>
        <button class="chip" v-if="continuing && p.phase !== '已停止'" @click="stop">停止学习</button>
      </div>
      <div class="panel stack">
        <small v-if="citation" role="status">已选教材摘录，回到聊天可以查看或移除。</small>
        <div v-if="f && p.mode !== '快速答疑'" class="stack">
          <strong>{{ f.node }}</strong>
          <small>
            {{ p.phase === '收尾' ? '今天学到这里就够了。' : p.phase === '已停止' ? '已暂停。' : '' }}
            {{ meaning[level(p, f.node)] }}
          </small>
        </div>
        <fieldset
          class="stack"
          v-if="canTeach(p) && p.mode === '期末应试' && !waiting"
          :disabled="!!req"
        >
          <SprintDesk
            :p="p"
            :now="now"
            :signals="signals"
            :open="showSheet"
            @show="quick('SHEET')"
            @close="showSheet = false"
            @check="check"
            @switch="changeTopic"
            @skip="changeTopic()"
          />
        </fieldset>
        <button
          class="chip"
          v-if="p.phase === '已停止'"
          @click="
            update((x) => {
              if (closeDue(x)) delete x.sprint;
              x.phase = '学习';
              x.session = uid();
            })
          "
        >
          恢复学习
        </button>
        <div class="stack" v-else-if="waiting">
          <small>AI 自拟练习 · {{ waiting.node }} · 仅作练习，不代表已学会</small>
          <TeachingText :text="waiting.reply" plain />
          <div class="line">
            <button v-for="action in choices(p)" class="chip" @click="quick(action)">
              {{ labels[action] }}
            </button>
          </div>
          <small role="status" v-if="helpText(p)">{{ helpText(p) }}</small>
          <textarea v-model="answer" class="textarea" aria-label="练习作答" maxlength="4000" />
          <div class="line">
            <button class="chip active" :disabled="!answer.trim()" @click="finishDrill(false)">
              提交并核对
            </button>
            <button class="chip" @click="finishDrill(true)">跳过</button>
          </div>
        </div>
        <fieldset class="stack" v-if="p.phase !== '已停止' && !waiting" :disabled="!!req">
          <button v-if="!blocked" class="btn btn-tonal" @click="openChat">
            {{ connected ? '去聊天' : '打开聊天框' }}
          </button>
          <template v-if="p.mode !== '快速答疑'">
            <button
              v-if="p.phase === '收尾'"
              class="chip"
              @click="
                update((x) => {
                  if (closeDue(x)) delete x.sprint;
                  x.phase = '学习';
                  x.session = uid();
                })
              "
            >
              重新开始学习
            </button>

            <template v-if="f && canTeach(p)">
              <button class="chip" @click="quick('LAB')">动手算一算</button>
              <Lab v-if="lab" :topic="f.node" @close="lab = false" />
            </template>
            <Retell
              ref="retell"
              v-if="f && canTeach(p)"
              :p="p"
              :disabled="!!req"
              @save="saveRetelling"
              @test="jump(testLink)"
            />
            <div class="line" v-if="canAssess" ref="testLink" tabindex="-1">
              <label>
                作答时间（分钟）
                <input class="input" type="number" min="1" max="180" v-model="minutes" />
              </label>
              <button
                class="btn btn-primary"
                :disabled="!Number.isInteger(minutes) || minutes < 1 || minutes > 180"
                @click="start"
              >
                测测自己是否真的学会
              </button>
            </div>
            <small v-else-if="f">
              {{
                supported
                  ? '本学科离线测试支持「' + supported + '」，从「刷题练习」选择这个知识点即可。'
                  : '本学科暂无核验过的离线试题。'
              }}
            </small>
          </template>
          <template v-if="canTeach(p)">
            <div class="line">
              <label>
                <input
                  type="checkbox"
                  :checked="p.confused"
                  @change="update((x) => (x.confused = !x.confused))"
                />
                换个讲法
              </label>
              <label>
                <input
                  type="checkbox"
                  :checked="p.fatigue"
                  @change="update((x) => (x.fatigue = !x.fatigue))"
                />
                疲劳
              </label>
            </div>
            <small v-if="recurring(p)">
              这个地方需要换种方式学习 · {{ recurring(p) }}。这次只对比一个变化。
            </small>
            <small v-else-if="wrong(p) >= 2">重复失误，改用更小的示范。错误原因尚待核实。</small>
            <template v-if="s.provider && connected">
              <div class="line" v-if="p.mode !== '快速答疑'">
                <button class="chip" v-for="action in choices(p, now)" @click="quick(action)">
                  {{ labels[action] }}
                </button>
              </div>
            </template>
          </template>
          <details ref="advanced">
            <summary>学习详情与高级设置</summary>
            <button
              v-if="f && p.phase === '学习' && p.mode !== '快速答疑'"
              class="text-btn"
              @click="update((x) => (x.phase = '收尾'))"
            >
              只复习已学内容
            </button>
            <div class="stack">
              <small v-if="f">
                {{ f.level }} · {{ p.mode === '期末应试' ? f.rank : '' }} · {{ level(p, f.node) }}
              </small>
              <label>
                模式
                <select
                  class="select"
                  :value="p.mode"
                  :disabled="p.phase === '收尾'"
                  @change="
                    update(
                      (x) => (x.mode = ($event.target as HTMLSelectElement).value as Profile['mode']),
                    )
                  "
                >
                  <option>期末应试</option>
                  <option>长期学习</option>
                  <option>快速答疑</option>
                </select>
              </label>
              <template v-if="p.mode !== '快速答疑'">
                <form class="stack" v-if="p.phase === '学习'" @submit.prevent="lock">
                  <label>
                    单个知识点
                    <input required class="input" v-model="topic" />
                  </label>
                  <div class="line" v-if="p.mode === '期末应试'">
                    <label>
                      范围
                      <select class="select" v-model="scope">
                        <option>暂定</option>
                        <option>核心</option>
                        <option>补充</option>
                        <option>暂缓</option>
                      </select>
                    </label>
                    <label>
                      收益排序
                      <select class="select" v-model="priority">
                        <option>未知</option>
                        <option>P0</option>
                        <option>P1</option>
                        <option>P2</option>
                        <option>P3</option>
                      </select>
                    </label>
                  </div>
                  <label>
                    依据或调整理由
                    <input class="input" required v-model="reason" placeholder="无学校要求可写自拟" />
                  </label>
                  <button class="chip active">确认范围</button>
                </form>
                <details>
                  <summary>目标与范围历史</summary>
                  <button
                    v-if="
                      f &&
                      level(p, f.node) === 'unknown' &&
                      !p.history.some((h) => h.node === f?.node) &&
                      !p.turns.some((t) => t.node === f?.node)
                    "
                    class="text-btn"
                    @click="update((x) => x.untouched.push(f!.node))"
                  >
                    确认此前从未接触此节点
                  </button>
                  <label>
                    目标
                    <input
                      class="input"
                      :value="p.goal"
                      @change="update((x) => (x.goal = ($event.target as HTMLInputElement).value))"
                    />
                  </label>
                  <small v-if="order.length">
                    按已确认优先级建议，独立达标项后置，暂缓项不排入。{{
                      order.map((a) => a.rank + ' ' + a.node).join('、')
                    }}
                  </small>
                  <small v-for="a in p.scope" style="display: block">
                    {{ a.node }} · {{ a.level }} {{ a.rank }} · {{ a.reason }}
                  </small>
                </details>
              </template>
            </div>
          </details>
        </fieldset>
        <div v-if="!connected && !waiting && p.phase !== '已停止'" class="stack">
          <small>
            阅读资料和已有的本机试题可以离线使用。想提问或生成练习，需要先连接 AI。教材不会自动发送。
          </small>
          <button class="btn btn-tonal" @click="emit('connect')">
            {{ s.provider ? '重新填写密钥' : '连接 AI，查看学生权益' }}
          </button>
        </div>

        <p role="alert" v-if="tasks && error">{{ error }}</p>
        <div
          ref="feedback"
          tabindex="-1"
          role="status"
          class="feedback"
          v-if="recent && !recent.stopped && recent.node === f?.node"
        >
          <strong>
            最近一次测试 · {{ recent.independent ? '独立声明' : '辅助或未确认' }} · {{ recent.marks[0] }}
            {{ recent.marks[0] === '无效' ? '' : recent.marks[0] === '正确' ? '1/1' : '0/1' }}
          </strong>
          <p>
            原答 {{ recent.answers[0] || '未答' }} · 标准 {{ recent.questions[0].key }} ·
            {{ recent.questions[0].why }}
          </p>
          <small>
            单题无法判断能否及格。要验证掌握情况，请隔至少一天再独立做一道新的计算题。单选仅作识别练习。
          </small>
        </div>
        <details ref="records" tabindex="-1">
          <summary>学习档案 · 错题与复习</summary>
          <p>
            本学科累计 {{ p.turns.length }} 轮问答，{{ p.history.filter((x) => !x.stopped).length }}
            次交卷。测试仅反映当时的表现。
          </p>
          <p v-if="p.phase !== '已停止' && review(p).length">
            建议复习 · {{ review(p).join('、') }}（未设提醒）
          </p>
          <label>
            个人学习记忆（默认本机，启用连续教学后可随问题发送）
            <textarea
              class="textarea"
              :value="p.memory"
              @change="update((x) => (x.memory = ($event.target as HTMLTextAreaElement).value))"
            />
          </label>
          <details v-for="r in [...(p.retellings || [])].reverse()">
            <summary>复述 · {{ r.node }} · 非独立成绩</summary>
            <p>{{ r.words }}</p>
            <p v-if="r.feedback">AI 建议，待核对 · {{ Object.values(r.feedback).join(' · ') }}</p>
            <small v-if="r.tokens">用量 {{ r.tokens }} Token</small>
          </details>
          <details v-for="h in [...p.history].reverse()" class="panel">
            <summary>
              {{ new Date(h.ended).toLocaleDateString() }} · {{ h.node }} · {{ h.marks[0] }}
            </summary>
            <p>{{ h.questions[0].prompt }}</p>
            <p>
              原答 {{ h.answers[0] || '未答' }} · {{ h.independent ? '无提示声明' : '辅助或未确认' }} ·
              {{ h.novel ? '新题声明' : '新颖性未确认' }}
            </p>
            <p v-if="h.reasoning">原始说明 · {{ h.reasoning }}</p>
            <label v-if="h.marks.includes('错误')">
              复盘分类
              <select
                class="select"
                :value="h.mistake || '未知'"
                @change="annotate(h, ($event.target as HTMLSelectElement).value)"
              >
                <option v-for="kind in errors">{{ kind }}</option>
              </select>
            </label>
            <p v-if="!h.stopped">{{ h.questions[0].why }} · {{ h.questions[0].key }}</p>
            <template v-if="canReview(h)">
              <p v-if="h.review">
                外部复核（本机录入） · {{ h.review.source }} · {{ h.review.feedback }}
                <button
                  class="text-btn"
                  @click="update((x) => delete x.history.find((t) => t.id === h.id)!.review)"
                >
                  撤回复核
                </button>
              </p>
              <form class="stack" v-else @submit.prevent="recordReview(h, $event)">
                <small>只记录实际第三方复核，不可自评。系统无法核实复核人身份。</small>
                <label>
                  复核来源
                  <input required class="input" name="source" />
                </label>
                <label>
                  机制、边界与迁移的逐项评语
                  <textarea required class="textarea" name="feedback" />
                </label>
                <label>
                  <input type="checkbox" required />
                  复核人已核对原答，确认独立完成变式、说明机制且识别适用边界
                </label>
                <button class="chip">保存复核依据</button>
              </form>
            </template>
          </details>
          <details v-for="t in p.turns.filter((t) => !t.drill || t.drill.completed)">
            <summary>{{ t.node }} · {{ t.ask }}</summary>
            <article>{{ t.reply }}</article>
            <p v-if="t.drill">原答 {{ t.drill.answer || '跳过' }} · 模型参考 {{ t.drill.rubric }}</p>
          </details>
        </details>
      </div>
    </section>
  </div>
</template>
