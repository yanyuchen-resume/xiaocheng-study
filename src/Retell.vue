<script setup lang="ts">
import { computed, ref } from 'vue';
import { useSuggestion } from './structured';
import { focus, type Profile } from './harness';
import { secretIn } from './gateway';
import { card } from './sprint';
import { retellFeedback, type Retelling } from './lessonState';
import Modal from './Modal.vue';
const props = defineProps<{ p: Profile; disabled: boolean }>();
const emit = defineEmits<{ save: [value: Retelling]; test: [] }>();
const open = ref(false),
  text = ref(''),
  submitted = ref(false);
const { suggest, provider, req, cancel, error } = useSuggestion();
const node = computed(() => focus(props.p)!.node);
const last = computed(() => props.p.retellings?.filter((a) => a.node === node.value).at(-1));
const reference = computed(
  () =>
    card(node.value)?.formula ||
    props.p.turns
      .filter((t) => t.node === node.value && !t.drill)
      .at(-1)
      ?.reply.slice(0, 400),
);
const ready = computed(() => !!reference.value && !props.disabled);
async function save(ai = false) {
  const value = text.value.trim();
  if (!value || !ready.value || secretIn(value)) {
    error.value = '请填写自己的话，移除密钥。';
    return;
  }
  const result = ai
    ? await suggest(
        retellFeedback,
        '只核对复述，给出 matches、missing、errors、explanation 四个字符串，每项最多 240 字。识别同义口语，先核对参考是否正确。写清要素、遗漏、混淆和更简单的讲法。不足时说无法判断。',
        { topic: node.value, reference: reference.value, words: value },
        props.p.budget ?? 4096,
      )
    : undefined;
  if (ai && !result) return;
  emit('save', {
    node: node.value,
    words: value,
    time: Date.now(),
    feedback: result?.data,
    tokens: result?.tokens,
  });
}
function begin() {
  text.value = '';
  submitted.value = false;
  error.value = '';
  open.value = true;
}
defineExpose({
  saved: () => {
    submitted.value = true;
  },
});
</script>
<template>
  <button class="chip" v-if="ready" @click="begin">用自己的话讲一遍</button>
  <Modal
    v-if="open"
    title="讲给刚接触这门课的同学"
    :dirty="!!text && !submitted"
    @close="
      open = false;
      cancel();
    "
  >
    <div class="stack">
      <strong>{{ node }}</strong>
      <template v-if="!submitted">
        <small>先别看答案。它是什么意思？举个例子，说说什么时候能用。</small>
        <textarea
          v-model="text"
          aria-label="我的复述"
          class="textarea"
          maxlength="900"
          :disabled="!!req"
        />
        <button class="btn btn-tonal" :disabled="!!req || !text.trim()" @click="save()">
          只在本机保存，自己核对
        </button>
        <template v-if="provider">
          <small>
            只发送知识点、这段话和{{
              card(node) ? '小城原创核心关系' : '最近讲解前 400 字（可能含教材原文）'
            }}到 {{ provider.base }} · {{ provider.model }}。可能扣费，反馈不计独立成绩。
          </small>
          <button class="btn btn-primary" v-if="!req" :disabled="!text.trim()" @click="save(true)">
            同意发送，帮我找遗漏
          </button>
          <button class="chip" v-else @click="cancel">取消请求</button>
        </template>
        <p role="alert" v-if="error">{{ error }}</p>
      </template>
      <template v-else-if="last">
        <p>我说的是 · {{ last.words }}</p>
        <p>核对要点 · {{ reference }}</p>
        <template v-if="last.feedback">
          <small>AI 反馈，需核对</small>
          <p>说清楚的地方 · {{ last.feedback.matches }}</p>
          <p>遗漏 · {{ last.feedback.missing }}</p>
          <p>容易混淆 · {{ last.feedback.errors }}</p>
          <p>换个讲法 · {{ last.feedback.explanation }}</p>
        </template>
        <small>复述不等于独立解题。建议隔天再用新题验证。</small>
        <button class="chip" @click="begin">再讲一遍</button>
        <button
          v-if="card(node)"
          class="btn btn-tonal"
          @click="
            open = false;
            emit('test');
          "
        >
          去看独立测试
        </button>
      </template>
    </div>
  </Modal>
</template>
