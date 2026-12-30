<script setup lang="ts">
import { ref, computed, onUnmounted } from 'vue';
import { state as s, currentRevision } from './store';
import { chat, secretIn, locked } from './gateway';
import { identify, price } from './providers';
import { focus, type Profile } from './harness';
import { localDate } from './schedule';
import { guidanceMessages, parseSuggestion, type Draft, type Path } from './guidance';
import Modal from './Modal.vue';
const props = defineProps<{ path: Path; name: string; profile: Profile; supported: string }>();
const emit = defineEmits<{ close: []; accept: [value: Draft, ai: boolean] }>();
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
    (topic.value.trim() !== current?.node ||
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
  ai.value = remote;
  review.value = true;
}
function accept() {
  if (secretIn(goal.value + topic.value)) {
    error.value = '请移除密钥再继续';
    return;
  }
  emit('accept', { goal: goal.value, topic: topic.value }, ai.value);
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
        <input required maxlength="120" class="input" v-model="topic" placeholder="写一个知识点或章节" />
      </label>
      <button
        type="button"
        v-if="supported && topic !== supported"
        class="chip"
        @click="topic = supported"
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
