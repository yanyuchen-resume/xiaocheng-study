<script setup lang="ts">
import { ref, computed, onUnmounted, watch } from 'vue';
import { state as s, change } from './store';
import { grade } from './harness';
const a = computed(() => s.value.paper!);
const now = ref(Date.now()),
  independent = ref(false),
  assisted = ref(!!a.value.usedHelp),
  novel = ref(false),
  busy = ref(false);
const timer = setInterval(() => (now.value = Date.now()), 500);
onUnmounted(() => clearInterval(timer));
const left = computed(() =>
  Math.max(0, Math.ceil((a.value.started + a.value.minutes * 60000 - now.value) / 1000)),
);
const reasoning = ref(a.value.reasoning || '');
const answers = ref([...a.value.answers]);
function saveReasoning(value: string) {
  change((d) => (d.paper!.reasoning = value));
}
function recordHelp() {
  independent.value = false;
  assisted.value = true;
  void change((d) => {
    d.paper!.usedHelp = true;
  });
}
function persist(i: number, value: string) {
  change((d) => (d.paper!.answers[i] = value));
}
async function submit(stop: boolean) {
  if (busy.value) return;
  busy.value = true;
  const end = Date.now();
  await change((d) => {
    const paper = d.paper!,
      p = d.profiles.find((x) => x.subject === paper.subject)!;
    paper.answers = [...answers.value];
    paper.reasoning = reasoning.value;
    if (assisted.value) paper.usedHelp = true;
    const e = grade(p, paper, independent.value, novel.value, stop, end);
    e.assisted = assisted.value && !independent.value;
    p.history.push(e);
    if (stop) p.phase = '已停止';
    else if (e.eligible && p.mode === '期末应试') p.phase = '收尾';
    delete d.paper;
  });
  busy.value = false;
}
watch(
  left,
  (x) => {
    if (!x) submit(false);
  },
  { immediate: true },
);
</script>
<template>
  <main class="app-shell">
    <h1 class="page-title">独立测试</h1>
    <div class="panel stack">
      <strong>{{ a.node }} · 自拟模拟</strong>
      <small>
        整卷一题，{{
          a.questions[0].details?.rule ?? '填金额数字，不加单位。与标准数值相等得 1 分'
        }}，否则 0 分。限时 {{ a.minutes }} 分钟，超时无效。无法核实是否见过原题或使用外援。
      </small>
      <span>剩余 {{ left }} 秒</span>
      <label v-for="(q, i) in a.questions">
        {{ q.prompt }}
        <input
          class="input"
          autocomplete="off"
          :inputmode="q.details?.type === '单选' || q.variant.startsWith('mi') ? 'text' : 'decimal'"
          aria-label="原始作答"
          :value="answers[i]"
          maxlength="64"
          @input="persist(i, (answers[i] = ($event.target as HTMLInputElement).value))"
        />
      </label>
      <label v-if="['2', '4'].includes(a.questions[0].variant)">
        机制与适用边界（可选，数值分另计）
        <textarea
          maxlength="3000"
          class="textarea"
          :value="reasoning"
          @change="saveReasoning(($event.target as HTMLTextAreaElement).value)"
          @input="reasoning = ($event.target as HTMLTextAreaElement).value"
        />
      </label>
      <label>
        <input type="checkbox" v-model="independent" :disabled="assisted" />
        独立完成，无提示、猜测或查阅
      </label>
      <label>
        <input type="checkbox" :checked="assisted" :disabled="assisted" @change="recordHelp" />
        使用了提示（勾选后本卷仅作练习）
      </label>
      <label>
        <input type="checkbox" v-model="novel" />
        未见过，非刚学答案或仅换数字
      </label>
      <button class="btn btn-primary" @click="submit(false)">交卷</button>
      <button class="chip" @click="submit(true)">停止并作废</button>
    </div>
  </main>
</template>
