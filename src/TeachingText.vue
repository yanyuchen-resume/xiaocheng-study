<script setup lang="ts">
import { computed, watch, ref } from 'vue';
import { blocks, table } from './lessonBlocks';
const props = defineProps<{ text: string; plain?: boolean }>();
const root = ref<HTMLElement>();
const parts = computed(() =>
  (props.plain ? [{ body: props.text, kind: '' }] : blocks(props.text)).map((b) => ({
    ...b,
    rows: table(b.body),
  })),
);
watch(
  [root, parts],
  async ([el], _, cleanup) => {
    if (!el || !/[\\$]/.test(props.text)) return;
    let stale = false;
    cleanup(() => (stale = true));
    try {
      const { default: katex } = await import('katex');
      if (stale || !CSS.supports('display', 'math')) return;
      let remaining = 24;
      for (const element of el.querySelectorAll<HTMLElement>('[data-math]')) {
        const raw = element.dataset.math!;
        const pieces = raw.split(
          /(\$\$[^$]{1,450}\$\$|\$[^$\n]{1,450}\$|\\\([^\n]{1,450}?\\\)|\\\[[\s\S]{1,450}?\\\])/g,
        );
        const nodes = pieces.map((part, i) => {
          if (i % 2 === 0 || remaining-- <= 0) return part;
          const display = part.startsWith('$$') || part.startsWith('\\['),
            n = display || part.startsWith('\\') ? 2 : 1;
          const box = document.createElement('span');
          try {
            katex.render(part.slice(n, -n), box, {
              displayMode: display,
              output: 'mathml',
              strict: 'error',
              trust: false,
              throwOnError: true,
              maxSize: 8,
              maxExpand: 100,
            });
            return box;
          } catch {
            return part;
          }
        });
        element.replaceChildren(...nodes);
      }
    } catch {
      /* Offline or unsupported WebView keeps literal text. */
    }
  },
  { flush: 'post' },
);
</script>
<template>
  <div ref="root" class="lesson-blocks">
    <section v-for="(part, i) in parts" :key="i">
      <strong v-if="part.kind && (parts.length > 1 || part.kind !== '讲解')">{{ part.kind }}</strong>
      <table v-if="part.rows">
        <thead>
          <tr>
            <th v-for="cell in part.rows[0]" :data-math="cell">{{ cell }}</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="row in part.rows.slice(1)">
            <td v-for="cell in row" :data-math="cell">{{ cell }}</td>
          </tr>
        </tbody>
      </table>
      <div v-else :data-math="part.body">{{ part.body }}</div>
    </section>
  </div>
</template>
<style>
.lesson-blocks section {
  white-space: pre-wrap;
  overflow: auto;
  max-width: 100%;
  margin-block: var(--space-sm);
}
.lesson-blocks td,
.lesson-blocks th {
  text-align: start;
  padding: var(--space-sm);
  border-bottom: 1px solid var(--text-secondary);
}
</style>
