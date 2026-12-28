<script setup lang="ts">
import { onMounted, ref } from 'vue';
defineProps<{ title: string }>();
defineEmits(['close']);
const el = ref<HTMLDialogElement>();
onMounted(() => el.value?.showModal());
</script>
<template>
  <dialog ref="el" :aria-label="title" @cancel.prevent="$emit('close')">
    <div class="section-head">
      <h2 class="section-title">{{ title }}</h2>
      <button class="text-btn" @click="$emit('close')">关闭</button>
    </div>
    <slot />
  </dialog>
</template>
