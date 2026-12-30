import { ref, watchEffect } from 'vue';
function initial() {
  try {
    return localStorage.getItem('xc-motion');
  } catch {
    return null;
  }
}
const saved = initial();
export const motion = ref(saved === 'simple' || saved === 'reduce' ? saved : 'standard');
watchEffect(() => {
  document.documentElement.dataset.motion = motion.value;
  try {
    localStorage.setItem('xc-motion', motion.value);
  } catch {
    /* session only */
  }
});
