<script setup lang="ts">
import { ref, onMounted, onBeforeUnmount, watch } from 'vue';
import type { PDFDocumentLoadingTask, PDFDocumentProxy, RenderTask } from 'pdfjs-dist';
import { openPdf } from './library';
import { file } from './store';

const props = defineProps<{ id: string; pos: number }>();
const emit = defineEmits<{ loaded: [pages: number]; jump: [pos: number] }>();
const outline = ref<{ title: string; pos: number }[]>([]);
async function readOutline(pdf: PDFDocumentProxy) {
  // Ignore external links and limit work on deeply nested or malformed documents.
  const entries = ((await pdf.getOutline()) || []).slice(0, 500);
  const rows: typeof outline.value = [];
  for (let i = 0; i < 500 && entries.length && !closed; i++) {
    const entry = entries.shift()!;
    if (entry.items?.length) entries.unshift(...entry.items.slice(0, 500 - i));
    try {
      const dest = typeof entry.dest === 'string' ? await pdf.getDestination(entry.dest) : entry.dest;
      if (!dest?.length) continue;
      const pos = typeof dest[0] === 'number' ? dest[0] : await pdf.getPageIndex(dest[0]);
      if (Number.isInteger(pos) && pos >= 0 && pos < pdf.numPages && entry.title)
        rows.push({ title: entry.title.slice(0, 120), pos });
    } catch {
      continue;
    }
  }
  if (!closed) outline.value = rows;
}
const host = ref<HTMLDivElement>(),
  message = ref('正在打开原件…'),
  zoom = ref(false);
let task: PDFDocumentLoadingTask | undefined,
  doc: PDFDocumentProxy | undefined,
  render: RenderTask | undefined;
let generation = 0,
  closed = false,
  width = 0;

async function draw() {
  const el = host.value;
  if (!doc || !el || !width || closed) return;
  const stamp = ++generation;
  render?.cancel();
  el.replaceChildren();
  message.value = '正在绘制…';
  try {
    const page = await doc.getPage(props.pos + 1);
    if (stamp !== generation) return;
    const size = page.getViewport({ scale: 1 });
    const scale = Math.min(
      (width * (zoom.value ? 2 : 1) * Math.min(devicePixelRatio, 3)) / size.width,
      Math.sqrt(4000000 / (size.width * size.height)),
      8192 / Math.max(size.width, size.height),
    );
    if (!Number.isFinite(scale) || scale <= 0) throw Error();
    const viewport = page.getViewport({ scale });
    const canvas = document.createElement('canvas');
    canvas.width = Math.ceil(viewport.width);
    canvas.height = Math.ceil(viewport.height);
    canvas.style.width = zoom.value ? '200%' : '100%';
    canvas.setAttribute('aria-label', '原版第 ' + (props.pos + 1) + ' 页');
    render = page.render({ canvas, viewport });
    try {
      await render.promise;
    } finally {
      page.cleanup();
    }
    if (stamp !== generation) return;
    el.replaceChildren(canvas);
    el.scrollTo(0, 0);
    message.value = '';
  } catch {
    if (stamp === generation) message.value = '本页绘制失败，请取回原件核对。';
  }
}
const observer = new ResizeObserver((entries) => {
  const next = Math.floor(entries[0].target.getBoundingClientRect().width);
  if (width !== next) {
    width = next;
    void draw();
  }
});
watch([() => props.pos, zoom], draw);
onMounted(async () => {
  observer.observe(host.value!);
  try {
    task = await openPdf(await file(props.id));
    if (closed) {
      await task.destroy();
      return;
    }
    doc = await task.promise;
    if (closed) return;
    emit('loaded', doc.numPages);
    void readOutline(doc).catch(() => {});
    await draw();
  } catch {
    if (!closed) message.value = '无法打开 PDF，请检查文件或密码。';
  }
});
onBeforeUnmount(() => {
  closed = true;
  generation++;
  observer.disconnect();
  render?.cancel();
  void task?.destroy().catch(() => {});
});
</script>
<template>
  <select
    v-if="outline.length"
    class="select"
    aria-label="PDF 目录"
    @change="
      emit('jump', Number(($event.target as HTMLSelectElement).value));
      ($event.target as HTMLSelectElement).selectedIndex = 0;
    "
  >
    <option disabled selected>跳转到章节</option>
    <option v-for="row in outline" :value="row.pos">{{ row.pos + 1 }} · {{ row.title }}</option>
  </select>
  <button class="chip" :aria-pressed="zoom" @click="zoom = !zoom">
    {{ zoom ? '适应宽度' : '放大两倍' }}
  </button>
  <small role="status" v-if="message">{{ message }}</small>
  <div ref="host" class="sheet" tabindex="0" aria-label="原版页面"></div>
</template>
<style scoped>
.sheet {
  width: 100%;
  max-height: 52dvh;
  overflow: auto;
  margin-block: 8px;
}
.sheet :deep(canvas) {
  display: block;
  max-width: none;
}
</style>
