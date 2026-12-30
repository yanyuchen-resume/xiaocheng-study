<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue';
const props = defineProps<{ title: string; protect?: boolean; dirty?: boolean; reader?: boolean }>();
const emit = defineEmits<{ close: [] }>();
const el = ref<HTMLDialogElement>();
let edited = false,
  closing = false;
function mark() {
  if (props.protect) edited = true;
}
function beforeExit(e: BeforeUnloadEvent) {
  if (edited || props.dirty) {
    e.preventDefault();
    e.returnValue = true;
  }
}
function resize() {
  const vv = window.visualViewport;
  if (vv) el.value?.style.setProperty('--visible', vv.height + 'px');
}
function close() {
  const dialog = el.value;
  if (!dialog || closing) return;
  if ((edited || props.dirty) && !confirm('还有未保存的内容，放弃这次修改吗？')) return;
  closing = true;
  dialog.classList.add('leaving');
  const finish = () => {
    if (dialog.open) {
      dialog.close();
      emit('close');
    }
  };
  // Only wait for our own exit, never for descendants such as PDF or loading indicators.
  const transitions = dialog.getAnimations?.().filter((a) => 'transitionProperty' in a) ?? [];
  if (!transitions.length) finish();
  else Promise.allSettled(transitions.map((a) => a.finished)).then(finish);
}
onMounted(() => {
  resize();
  el.value?.showModal();
  window.visualViewport?.addEventListener('resize', resize);
  window.addEventListener('beforeunload', beforeExit);
});
onBeforeUnmount(() => {
  el.value?.close();
  window.visualViewport?.removeEventListener('resize', resize);
  window.removeEventListener('beforeunload', beforeExit);
});
</script>
<template>
  <Teleport to="body">
    <dialog
      ref="el"
      :class="{ reader }"
      :aria-label="title"
      @input="mark"
      @click="($event.target as Element).closest('.segment') && mark()"
      @cancel.prevent="close"
    >
      <div class="section-head">
        <h2 class="section-title">{{ title }}</h2>
        <button class="text-btn" @click="close">关闭</button>
      </div>
      <slot />
    </dialog>
  </Teleport>
</template>
