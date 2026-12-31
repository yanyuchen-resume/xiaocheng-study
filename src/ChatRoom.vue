<script setup lang="ts">
import { nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { ICONS } from './art';
import './chat.css';

const props = defineProps<{
  subject: string;
  topic?: string;
  connected: boolean;
  busy: boolean;
  empty: boolean;
  stopping: boolean;
  status: string;
  attachment: string;
  active: boolean;
}>();
const emit = defineEmits([
  'back',
  'tasks',
  'topic',
  'materials',
  'records',
  'review',
  'connect',
  'cancel',
  'stop',
  'clear',
]);
const draft = defineModel<string>({ required: true });
const room = ref<HTMLElement>();
const input = ref<HTMLTextAreaElement>();
const messages = ref<HTMLElement>();
let following = true;
let frame = 0;
function scroll() {
  const el = messages.value;
  if (el) following = el.scrollHeight - el.scrollTop - el.clientHeight < 32;
}
function tail(reset = false) {
  if (reset) following = true;
  if (!frame)
    frame = requestAnimationFrame(() => {
      frame = 0;
      const el = messages.value;
      if (el && following && props.active) el.scrollTop = el.scrollHeight;
    });
}
function fit() {
  const vv = window.visualViewport;
  if (room.value && vv && vv.scale === 1) {
    room.value.style.height = vv.height + 'px';
    room.value.style.top = vv.offsetTop + 'px';
    room.value.classList.toggle('short-chat', vv.height < 520);
  }
  tail();
}
function submit() {
  if (props.busy) return;
  if (props.stopping) emit('stop');
  else if (!props.connected) emit('connect');
  else if (draft.value.trim()) emit('review');
}
function keydown(e: KeyboardEvent) {
  if (e.key === 'Enter' && !e.shiftKey && !e.isComposing && e.keyCode !== 229 && draft.value.trim()) {
    e.preventDefault();
    submit();
  }
}
let resize: ResizeObserver | undefined;
onMounted(() => {
  fit();
  window.visualViewport?.addEventListener('resize', fit);
  window.visualViewport?.addEventListener('scroll', fit);
  if (typeof ResizeObserver !== 'undefined') {
    resize = new ResizeObserver(() => tail());
    resize.observe(messages.value!);
    resize.observe(messages.value!.firstElementChild!);
  }
});
onBeforeUnmount(() => {
  window.visualViewport?.removeEventListener('resize', fit);
  window.visualViewport?.removeEventListener('scroll', fit);
  cancelAnimationFrame(frame);
  resize?.disconnect();
});
watch(
  () => props.active,
  (active) => {
    if (active) nextTick(fit);
  },
);
watch(
  () => props.busy,
  (busy) => tail(busy),
  { flush: 'post' },
);
defineExpose({ focus: () => input.value?.focus({ preventScroll: true }) });
</script>

<template>
  <section ref="room" class="chat-room" aria-label="学习助手">
    <header class="chat-head">
      <button aria-label="返回书架" @click="emit('back')" v-html="ICONS.back" />
      <h1 :title="subject">{{ subject }}</h1>
      <button aria-label="学习记录" title="学习记录" @click="emit('records')" :disabled="busy">
        <svg class="ico" viewBox="0 0 24 24"><path d="M3 11a9 9 0 1 1 2 7M3 5v6h6m3-4v5l3 2" /></svg>
      </button>
      <button
        aria-label="我的资料"
        title="我的资料"
        :disabled="busy"
        @click="emit('materials')"
        v-html="ICONS.book"
      />
    </header>
    <div
      class="transcript"
      ref="messages"
      role="region"
      aria-label="最近对话"
      tabindex="0"
      @scroll="scroll"
    >
      <div class="chat-flow">
        <div v-if="empty" class="chat-welcome">
          <svg viewBox="0 0 232 232" width="44" height="44" aria-hidden="true">
            <rect width="104" height="132" rx="30" fill="currentColor" />
            <rect y="148" width="104" height="84" rx="30" fill="var(--brand-sage)" />
            <circle cx="176" cy="52" r="52" fill="var(--brand-clay)" />
            <rect x="124" y="120" width="104" height="112" rx="30" fill="currentColor" />
          </svg>
          <h2>今天想学点什么？</h2>
        </div>
        <slot />
      </div>
    </div>
    <footer class="chat-bottom">
      <div class="chat-notice" role="alert" v-if="status">{{ status }}</div>
      <div v-if="attachment" class="chat-attachment">
        <span>摘录已留在这里 · {{ attachment }}</span>
        <button @click="emit('clear')" :disabled="busy">移除</button>
      </div>
      <button v-if="topic" class="chat-topic" @click="emit('topic')" :disabled="busy">
        {{ topic }} ›
      </button>
      <div role="group" aria-label="学习视图" class="chat-switch">
        <button aria-pressed="true" @click="input?.focus()">聊天</button>
        <button aria-pressed="false" :disabled="busy" @click="emit('tasks')">任务</button>
      </div>
      <div class="composer">
        <button
          aria-label="添加或引用资料"
          title="添加或引用资料"
          :disabled="busy"
          @click="emit('materials')"
          v-html="ICONS.plus"
        />
        <textarea
          aria-label="提问"
          class="prompt"
          rows="1"
          maxlength="4000"
          placeholder="问问小城"
          enterkeyhint="send"
          ref="input"
          :readonly="busy"
          :value="busy ? '' : draft"
          @input="draft = ($event.target as HTMLTextAreaElement).value"
          @keydown="keydown"
        />
        <button v-if="busy" class="send-action" aria-label="取消请求" @click="emit('cancel')">
          <svg viewBox="0 0 24 24" width="24" height="24">
            <rect x="5" y="5" width="14" height="14" rx="3" fill="currentColor" />
          </svg>
        </button>
        <button v-else-if="stopping" class="chat-connect" @click="submit">立即停止</button>
        <button v-else-if="!connected" class="chat-connect" @click="submit">连接 AI</button>
        <button
          v-else
          class="send-action"
          aria-label="确认发送内容"
          title="确认发送内容"
          :disabled="!draft.trim()"
          @click="submit"
        >
          <svg class="ico" viewBox="0 0 24 24"><path d="M12 20V4M5 11l7-7 7 7" /></svg>
        </button>
      </div>
    </footer>
  </section>
</template>
