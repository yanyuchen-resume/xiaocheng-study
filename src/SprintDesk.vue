<script setup lang="ts">
import { computed, ref } from 'vue';
import { focus, type Profile } from './harness';
import { activeSprint, card, diagnostic, route, remaining, type Signal } from './sprint';
import { download, packaged } from './android';
import { sheet, markdown } from './sheet';
import Modal from './Modal.vue';
const props = defineProps<{ p: Profile; now: number; signals: Signal[]; open: boolean }>();
const emit = defineEmits<{
  check: [index: number, choice: number];
  show: [];
  close: [];
  switch: [id: string];
  skip: [];
}>();
const t = computed(() => activeSprint(props.p));
const minutes = computed(() => (t.value ? remaining(t.value, props.now) : Infinity));
const rows = computed(() => route(props.p, props.signals, props.now));
const test = computed(() => diagnostic(props.p, props.now));
const last = computed(
  () =>
    props.p.actions
      ?.filter((a) => a.scope === props.p.focus && a.check && a.time >= (t.value?.start ?? 0))
      .at(-1)?.check,
);
const lines = computed(() => sheet(props.p, props.signals));
const hide = ref(false);
function save() {
  return download('考前一页纸.md', new Blob([markdown(lines.value)], { type: 'text/markdown' }));
}
const print = () => window.print();
const current = computed(() => focus(props.p)!);
const tip = computed(() => last.value && card(current.value.node)?.checks[last.value.index][3]);
</script>
<template>
  <div v-if="t" class="stack sprint-path">
    <strong>考前速通 · {{ t.date || '考试日期待定' }} {{ t.at }}</strong>
    <small v-if="minutes !== Infinity">
      {{ minutes ? '本轮最多还剩 ' + minutes + ' 分钟' : '本轮时间已到'
      }}{{ t.date && !t.at && !t.minutes ? ' · 未知开考时间，日期仅按当天结束估算' : '' }}
    </small>
    <small v-if="p.phase === '收尾'">先不学新内容。回顾已有思路，核对易错点。</small>
    <small v-if="p.phase === '学习'">按你的清单建议时长，不占用课表。往卷不代表下次考试。</small>
    <div v-for="row in rows" :key="row.x.id">
      <strong>{{ row.x.node }}</strong>
      <div>{{ row.minutes ? row.task + ' · 约 ' + row.minutes + ' 分钟' : '本轮先放下' }}</div>
      <small>{{ row.reason }}</small>
      <button
        class="chip"
        v-if="row.x.id !== p.focus && p.phase === '学习'"
        @click="emit('switch', row.x.id)"
      >
        改学这项
      </button>
      <button
        class="text-btn"
        v-else-if="row.x.id === p.focus && rows.length > 1 && p.phase === '学习' && !row.skipped"
        @click="emit('skip')"
      >
        先跳过
      </button>
    </div>
    <small v-if="last && tip" role="status">
      {{ last.right ? '这一步做对了。' : '一起看第一步。' }}{{ tip }}
    </small>
    <div v-if="test" class="stack">
      <strong>快速诊断 · 不计成绩</strong>
      {{ test.q[0] }}
      <div class="line">
        <button
          class="chip"
          v-for="(item, i) in test.q[1]"
          :key="item"
          @click="emit('check', test.index, i)"
        >
          {{ item }}
        </button>
        <button class="text-btn" @click="emit('check', test.index, -1)">想不起来了</button>
      </div>
    </div>
  </div>
  <button class="btn btn-tonal" @click="emit('show')">考前一页纸</button>
  <Modal title="考前一页纸" v-if="open" @close="emit('close')">
    <div class="stack revision-sheet">
      <small>
        基于本机记录整理，答案和讲解会影响当天独立验证。导出含完整内容及可能的个人摘录，请仅供自用。
      </small>
      <label>
        <input type="checkbox" v-model="hide" />
        遮住答案，试着回忆
      </label>
      <div class="panel stack" v-for="(row, i) in lines" :key="i">
        <details v-if="hide">
          <summary>{{ row.title }}</summary>
          <p>{{ row.body }}</p>
        </details>
        <template v-else>
          <strong>{{ row.title }}</strong>
          <p>{{ row.body }}</p>
        </template>
        <small>{{ row.source }}</small>
      </div>
      <button class="btn btn-primary" @click="save">保存到本机 · Markdown</button>
      <button class="chip" v-if="!packaged && !hide" @click="print">打印复习资料</button>
    </div>
  </Modal>
  <Teleport to="body" v-if="open && !hide">
    <div class="print-review" aria-hidden="true">
      <h1>考前一页纸</h1>
      <section v-for="(row, i) in lines" :key="i">
        <h2>{{ row.title }}</h2>
        <p>{{ row.body }}</p>
        <small>{{ row.source }}</small>
      </section>
    </div>
  </Teleport>
</template>
<style>
.sprint-path .chip {
  background: var(--surface-2);
  border: 1px solid var(--text-secondary);
}
.revision-sheet .panel {
  padding: var(--space-md);
  gap: var(--space-sm);
  background: var(--bg);
}
.revision-sheet p {
  margin: 0;
}
.print-review {
  display: none;
}
@media print {
  html:has(.print-review),
  body:has(.print-review) {
    overflow: visible !important;
    height: auto !important;
    background: white !important;
    color: black !important;
  }
  body:has(.print-review) > :not(.print-review) {
    display: none !important;
  }
  .print-review {
    display: block;
    padding: 12mm;
    font-size: 12pt;
    line-height: 1.5;
    overflow-wrap: anywhere;
  }
  .print-review section {
    break-inside: avoid;
    margin-block: 4mm;
  }
  .print-review h1 {
    font-size: 17pt;
  }
  .print-review h2 {
    font-size: 13pt;
  }
  .print-review p {
    margin: 1mm 0;
  }
  .print-review small {
    color: #444;
  }
}
</style>
