<script setup lang="ts">
import { ref } from 'vue';
const input = ref<HTMLInputElement>();
defineExpose({ pick: () => input.value?.click() });
import { ICONS } from './art';
defineProps<{ label: string; accept: string; disabled?: boolean; hint?: string }>();
defineEmits<{ pick: [event: Event] }>();
</script>
<template>
  <label class="picker action-row" :class="{ muted: disabled }">
    <span class="action-icon" v-html="ICONS.upload" aria-hidden="true" />
    <span>
      <strong>{{ label }}</strong>
      <small v-if="hint">{{ hint }}</small>
    </span>
    <span aria-hidden="true" v-html="ICONS.plus" />
    <input
      ref="input"
      type="file"
      :aria-label="label"
      :accept="accept"
      :disabled="disabled"
      @change="$emit('pick', $event)"
    />
  </label>
</template>
