<script setup lang="ts">
import { ref, computed, onUnmounted, watch } from 'vue';
import { state as s, change } from './store';
import { grade } from './harness';
const a = computed(() => s.value.paper!);
const now = ref(Date.now()),
  independent = ref(false),
  novel = ref(false),
  busy = ref(false);
const timer = setInterval(() => (now.value = Date.now()), 500);
onUnmounted(() => clearInterval(timer));
const left = computed(() =>
  Math.max(0, Math.ceil((a.value.started + a.value.minutes * 60000 - now.value) / 1000)),
);
const answers = ref([...a.value.answers]);
function persist(i: number) {
  const value = answers.value[i];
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
    const e = grade(p, paper, independent.value, novel.value, stop, end);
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
        整卷一题，填金额数字，不加单位。与标准数值相等得 1 分，否则 0 分。限时
        {{ a.minutes }} 分钟，超时无效。无法核实是否见过原题或使用外援。
      </small>
      <span>剩余 {{ left }} 秒</span>
      <label v-for="(q, i) in a.questions">
        {{ q.prompt }}
        <input
          class="input"
          autocomplete="off"
          inputmode="decimal"
          aria-label="原始作答"
          v-model="answers[i]"
          @input="persist(i)"
        />
      </label>
      <label>
        <input type="checkbox" v-model="independent" />
        独立完成，无提示、猜测或查阅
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
