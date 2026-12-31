<script setup lang="ts">
import { ref, computed, onUnmounted } from 'vue';
import { state as s, currentRevision } from './store';
import { chat, secretIn, locked } from './gateway';
import { identify, price } from './providers';
import { focus, type Profile } from './harness';
import { localDate } from './schedule';
import { guidanceMessages, parseSuggestion, type Draft, type Path } from './guidance';
import { intent, available, type Setup } from './sprint';
import { foundations } from './lessonState';
import { summarize } from './papers';
import Modal from './Modal.vue';
const props = defineProps<{ path: Path; name: string; profile: Profile; supported: string }>();
const emit = defineEmits<{ close: []; accept: [value: Draft, ai: boolean, setup?: Setup] }>();
const exam = props.path === '准备考试';
const practice = props.path === '刷题练习';
const upcoming = computed(
  () =>
    s.value.events
      .filter(
        (e) =>
          exam &&
          e.subject === props.profile.subject &&
          e.kind === '考试' &&
          !e.done &&
          e.date >= localDate(),
      )
      .sort((a, b) => a.date.localeCompare(b.date))[0],
);
const date = ref(upcoming.value?.date || '');
const budget = ref<number | ''>('');
const teacher = ref(false),
  others = ref(''),
  emphasis = ref('');
const basic = ref<(typeof foundations)[number] | ''>('');
const prior = computed(() =>
  summarize(s.value.books, props.profile.subject)
    .rows.filter((x) => x.node !== '未分类')
    .slice(0, 4),
);
const reading = computed(() =>
  s.value.books
    .filter((b) => b.subject === props.profile.subject && b.status === '已索引' && b.kind !== '题库')
    .slice(0, 3),
);
const windows = computed(() => available(s.value, props.profile));
const current = focus(props.profile);
const topic = ref(current?.node || props.supported || '');
const description = ref('');
const goal = ref(
  current
    ? props.profile.goal
    : practice
      ? '通过练习找出薄弱点'
      : exam
        ? '先学会基础题的解题步骤'
        : '从基础开始，理解原理和用法',
);
const review = ref(practice),
  ai = ref(false),
  error = ref(''),
  req = ref<AbortController>();
const provider = computed(() => s.value.provider);
const ready = computed(
  () => provider.value && (!identify(provider.value.base) || !locked(provider.value.base)),
);
const changing = computed(
  () =>
    s.value.plans.some(
      (a) => a.subject === props.profile.subject && a.scope === current?.id && a.date >= localDate(),
    ) &&
    ((teacher.value && current?.level !== '核心') ||
      topic.value.trim() !== current?.node ||
      (!practice && props.profile.mode !== (exam ? '期末应试' : '长期学习'))),
);
onUnmounted(() => req.value?.abort());
async function propose(remote = false) {
  const text = description.value.trim();
  error.value = '';
  if (secretIn(text)) {
    error.value = '请移除密钥再继续';
    return;
  }
  if (remote) {
    const c = provider.value;
    if (!ready.value || !c || !text || req.value) return;
    const controller = new AbortController();
    req.value = controller;
    try {
      if (
        !(await currentRevision()) ||
        s.value.paper ||
        controller.signal.aborted ||
        provider.value !== c
      )
        return;
      const result = await chat(
        c,
        guidanceMessages(props.name, props.path, text),
        controller.signal,
        () => {},
      );
      if (controller.signal.aborted) return;
      try {
        const idea = parseSuggestion(result.text);
        goal.value = idea.goal;
        topic.value = idea.topic;
      } catch {
        error.value = '没能读懂这条建议。可以重试，或直接按自己的想法填写。';
        return;
      }
    } catch (e) {
      error.value = (e as Error).message;
      return;
    } finally {
      req.value = undefined;
    }
  } else if (text) goal.value = text;
  if (exam) {
    const inferred = intent(text);
    date.value = inferred.date || upcoming.value?.date || '';
    budget.value = inferred.minutes ?? '';
    basic.value = inferred.background || '';
    emphasis.value = inferred.emphasis || '';
    if (!remote && emphasis.value && /分录/.test(emphasis.value) && /会计/.test(props.name))
      topic.value = '会计分录';
    teacher.value = false;
  }
  ai.value = remote;
  review.value = true;
}
function accept() {
  const extra = others.value
    .split(/[，,、；;\n]/)
    .map((x) => x.trim())
    .filter(Boolean);
  if (
    extra.length > 15 ||
    extra.some(
      (x) =>
        x.length > 120 || props.profile.scope.filter((row) => row.node === x).at(-1)?.level === '暂缓',
    )
  ) {
    error.value = '请最多再选 15 项，每项不超过 120 字。暂缓项请先在学习详情里调整。';
    return;
  }
  if (secretIn(goal.value + topic.value + others.value)) {
    error.value = '请移除密钥再继续';
    return;
  }
  const linked = upcoming.value?.date === date.value ? upcoming.value : undefined;
  emit(
    'accept',
    { goal: goal.value, topic: topic.value },
    ai.value,
    exam
      ? {
          teacher: teacher.value,
          others: extra,
          input: {
            date: date.value || undefined,
            minutes: budget.value || undefined,
            background: basic.value || undefined,
            event: linked?.id,
            at: linked?.time?.start,
          },
        }
      : undefined,
  );
}
</script>
<template>
  <Modal :title="path" @close="emit('close')" protect>
    <div v-if="!review" class="stack">
      <strong>
        {{ exam ? '什么时候考试？想先稳过及格线，还是争取高分？' : '你想学会什么？现在学到哪儿了？' }}
      </strong>
      <small v-if="upcoming">你已记录 {{ upcoming.date }} 的「{{ upcoming.title }}」</small>
      <textarea
        class="textarea"
        aria-label="说说你的目标"
        v-model="description"
        :disabled="!!req"
        maxlength="240"
        :placeholder="
          exam ? '比如，下周考试，想先及格，老师说要看第二章' : '可以写下遇到的困难，也可以直接下一步'
        "
      />
      <button class="btn btn-primary" :disabled="!!req" @click="propose()">下一步</button>
      <template v-if="provider && ready && description.trim()">
        <small>
          也可以只把学科、学习方式和上面这段话发给 {{ identify(provider.base)?.name || provider.base }} ·
          {{ provider.model }}。{{ price(identify(provider.base), provider.model) }}，可能扣费。
        </small>
        <button v-if="!req" class="chip" @click="propose(true)">同意发送，请 AI 帮我整理</button>
        <button v-else class="chip" @click="req.abort()">取消请求</button>
      </template>
      <small v-else>下一步仅在本机整理。不会自动添加考试，也不会发送教材。</small>
    </div>
    <form v-else class="stack" @submit.prevent="accept">
      <strong>{{ exam ? '老师划过重点吗？先选一个想复习的知识点。' : '先从一个知识点开始' }}</strong>
      <small>
        {{ ai ? 'AI 的建议可能有误，请核对。' : '' }}这里只决定你要学什么，不代表学校的考试范围。
      </small>
      <label>
        这次要学什么
        <input
          required
          maxlength="120"
          class="input"
          v-model="topic"
          @input="teacher = false"
          placeholder="写一个知识点或章节"
        />
      </label>
      <button
        type="button"
        v-if="supported && topic !== supported"
        class="chip"
        @click="
          topic = supported;
          teacher = false;
        "
      >
        试试离线题 · {{ supported }}
      </button>
      <small v-if="practice">
        {{
          supported && topic === supported
            ? '有本机原创题，不用联网就能测一测。'
            : '这里还没有离线题。需要连接 AI 后按提问生成练习。'
        }}
      </small>
      <label>
        学习目标
        <input class="input" required maxlength="240" v-model="goal" />
      </label>
      <template v-if="exam">
        <details v-if="prior.length || reading.length">
          <summary>从我的资料选起点</summary>
          <small v-for="b in reading">{{ b.kind }} · {{ b.title }} · 可在学习助手里选用原文</small>
          <div class="line">
            <button
              v-for="r in prior"
              type="button"
              class="chip"
              @click="
                topic = r.node;
                teacher = false;
              "
            >
              {{ r.node }} · 往卷 {{ r.papers }} 份
            </button>
          </div>
          <small>往卷只作参考，不代表老师要求。</small>
        </details>
        <label>
          考试日期（不确定可留空）
          <input class="input" type="date" v-model="date" :min="localDate()" />
        </label>
        <small v-if="upcoming && date === upcoming.date">
          沿用已记录的考试 {{ upcoming.time?.start }}，本次不会修改日程。
        </small>
        <small v-if="windows.planned.length">
          今天已安排 {{ windows.planned.map((a) => a.start + '–' + a.end).join('、') }}
        </small>
        <small v-if="windows.gaps.length">
          今日课表空档 {{ windows.gaps.join('、') }}，请按实际空闲时间决定。
        </small>
        <label>
          从现在能学几分钟？
          <input
            class="input"
            type="number"
            v-model="budget"
            min="1"
            max="1440"
            placeholder="可留空，不设倒计时"
          />
        </label>
        <label>
          现在的基础
          <select class="select" v-model="basic">
            <option value="">先试一道题</option>
            <option v-for="v in foundations">{{ v }}</option>
          </select>
        </label>
        <small v-if="emphasis">你提到了「{{ emphasis }}」。请核对上面的知识点，必要时修改。</small>
        <label>
          <input type="checkbox" v-model="teacher" />
          我确认老师强调过上面这个知识点
        </label>
        <details>
          <summary>还有想复习的内容？</summary>
          <label>
            其他知识点（用顿号隔开）
            <textarea v-model="others" class="textarea" maxlength="720" />
          </label>
          <small>只加入本轮清单，未确认的内容按通用建议安排。</small>
        </details>
      </template>
      <small v-if="changing">更换内容或方式后，原来的计划会暂停显示。已有学习记录仍然保留。</small>
      <button
        class="btn btn-primary"
        :disabled="!goal.trim() || !topic.trim() || goal.length > 240 || topic.length > 120"
      >
        确认，开始学习
      </button>
      <button type="button" v-if="!practice" class="text-btn" @click="review = false">返回修改</button>
    </form>
    <p v-if="error" role="alert">{{ error }}</p>
  </Modal>
</template>
