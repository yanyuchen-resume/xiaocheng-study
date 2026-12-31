<script setup lang="ts">
import PaperReview from './PaperReview.vue';
import FilePicker from './FilePicker.vue';
import { download } from './android';
import { computed, ref, watch } from 'vue';
import { change, state as s, file } from './store';
import { extract, indexKey, isWord, wordHelp, wordLimit, type Book } from './library';
import { uuid } from './model';
import PdfPage from './PdfPage.vue';
import Modal from './Modal.vue';
const chooser = ref<InstanceType<typeof FilePicker>>();
defineExpose({ locate, pick: () => chooser.value?.pick() });
const props = defineProps<{ subject: string }>();
const emit = defineEmits<{ cite: [text: string] }>();
const list = computed(() => s.value.books.filter((b) => b.subject === props.subject));
const kind = ref<Book['kind']>('教材'),
  status = ref(''),
  busy = ref(false),
  opened = ref(''),
  pages = ref<string[]>([]),
  term = ref(''),
  quote = ref(''),
  note = ref(''),
  body = ref<HTMLElement>();
const current = computed(() => list.value.find((x) => x.id === opened.value));
const text = computed(() => pages.value[current.value?.pos ?? 0] || '');
const matches = computed(() =>
  pages.value.flatMap((p, i) => (term.value && p.includes(term.value) ? [i] : [])),
);
const facsimile = ref(false),
  pdfCount = ref(0);
const count = computed(() => pages.value.length || pdfCount.value);
function loaded(n: number) {
  pdfCount.value = n;
  const book = current.value;
  if (book && book.pos >= n) void update(book.id, (x) => (x.pos = 0));
}
const saved = ref(false);
watch(
  [note, quote],
  () => {
    saved.value = false;
  },
  { flush: 'sync' },
);
function navigate(page: number, e?: Event) {
  const b = current.value;
  if (!b || page === b.pos) return;
  if ((note.value || quote.value) && !confirm('这页还有未保存的笔记或划线，放弃后翻页吗？')) {
    if (e) (e.target as HTMLSelectElement).value = String(b.pos);
    return;
  }
  void update(b.id, (x) => (x.pos = page));
}
watch([opened, () => current.value?.pos], () => {
  quote.value = '';
  note.value = '';
  saved.value = false;
});
function update(id: string, fn: (b: Book) => void, files?: Map<string, Blob | null>) {
  return change((d) => fn(d.books.find((x) => x.id === id)!), files);
}
async function importBook(e: Event) {
  const input = e.target as HTMLInputElement,
    f = input.files?.[0];
  if (!f) return;
  input.value = '';
  status.value = '已选择 ' + f.name;
  if (!isWord(f.name) && !/\.(txt|md|markdown|pdf)$/i.test(f.name)) {
    status.value += ' · 支持 Word（.docx、.doc）、PDF、TXT 和 Markdown';
    return;
  }
  const max = /\.doc$/i.test(f.name) ? 32 : 100;
  if (!f.size || f.size > max * 1024 * 1024) {
    status.value += f.size ? ' · 请拆分文件，单份最多 ' + max + ' MiB' : ' · 文件是空的，请重新选择';
    return;
  }
  const b: Book = {
    id: uuid(),
    subject: props.subject,
    title: f.name,
    kind: kind.value,
    size: f.size,
    pos: 0,
    status: '已存储',
    chapters: [],
    notes: [],
  };
  busy.value = true;
  if (
    await change(
      (d) => {
        if (!d.subjects.some((x) => x.id === b.subject)) throw Error();
        d.books.push(b);
      },
      new Map([[b.id, f.slice()]]),
    )
  )
    await index(b);
  else status.value = '未能存储';
  busy.value = false;
}
async function index(b: Book) {
  busy.value = true;
  status.value = '原件已存储 · 解析中';
  try {
    const pages = await extract(b.title, await file(b.id));
    if (!pages.some((p) => p.trim())) {
      await update(b.id, (x) => (x.status = '未识别文字'));
      status.value = '无可读文字，未进行 OCR';
      return;
    }
    if (!(await update(b.id, (x) => (x.status = '已解析')))) return;
    status.value = '已解析 · 建立页索引';
    const ok = await update(
      b.id,
      (x) => {
        x.chapters = pages.map(
          (p, i) => String(i + 1) + ' · ' + (p.trim().split('\n')[0].slice(0, 34) || '无文字'),
        );
        x.status = '已索引';
      },
      new Map([[indexKey(b.id), new Blob([JSON.stringify(pages)])]]),
    );
    status.value = ok ? '可搜索正文，尚未发送给 AI' : '索引写入失败，可重试';
  } catch (error) {
    await update(b.id, (x) => (x.status = '无法解析'));
    status.value = isWord(b.title)
      ? '原件已保留。' + (error instanceof Error && error.message === wordLimit ? wordLimit : wordHelp)
      : '解析失败，请检查格式、编码或 PDF 密码';
  } finally {
    busy.value = false;
  }
}
async function read(b: Book) {
  try {
    pdfCount.value = 0;
    facsimile.value = b.status !== '已索引';
    pages.value = facsimile.value ? [] : JSON.parse(await (await file(indexKey(b.id))).text());
    term.value = '';
    if (!s.value.books.some((x) => x.id === b.id)) return;
    opened.value = b.id;
    try {
      localStorage.setItem('xc-open-' + b.id, String(Date.now()));
    } catch {
      /* optional device history */
    }
  } catch {
    status.value = '索引读取失败，请检查备份';
  }
}
async function locate(id: string, page: number) {
  const b = list.value.find(
    (x) => x.id === id && x.status === '已索引' && page >= 0 && page < x.chapters.length,
  );
  if (!b) return;
  if (await update(b.id, (x) => (x.pos = page))) await read(b);
}
function lastRead(b: Book) {
  void opened.value;
  try {
    const time = Number(localStorage.getItem('xc-open-' + b.id));
    if (time)
      return (
        '上次打开 ' +
        new Date(time).toLocaleString('zh-CN', {
          month: 'numeric',
          day: 'numeric',
          hour: '2-digit',
          minute: '2-digit',
        })
      );
  } catch {}
  return '暂无打开记录';
}
async function remove(id: string) {
  if (confirm('删除原件、索引和笔记？已引用的对话不受影响。'))
    await change(
      (d) => (d.books = d.books.filter((x) => x.id !== id)),
      new Map([
        [id, null],
        [indexKey(id), null],
      ]),
    );
}
async function original(b: Book) {
  download(b.title, await file(b.id));
}
function mark() {
  const sel = getSelection();
  if (sel && body.value?.contains(sel.anchorNode) && body.value.contains(sel.focusNode))
    quote.value = sel.toString().trim();
}
async function annotate(b: Book) {
  const entry = { id: uuid(), page: b.pos, quote: quote.value, text: note.value };
  if (await update(b.id, (x) => x.notes.push(entry))) {
    note.value = '';
    quote.value = '';
    saved.value = true;
  }
}
function cite(b: Book) {
  if (note.value && !confirm('引用会关闭阅读器，放弃尚未保存的笔记吗？')) return;
  emit(
    'cite',
    b.title +
      ' · ' +
      (/\.pdf$/i.test(b.title) ? '页' : '段') +
      (b.pos + 1) +
      '\n' +
      (quote.value || text.value).slice(0, 1500),
  );
  opened.value = '';
  pages.value = [];
}
</script>
<template>
  <div class="section-head">
    <h2 class="section-title">我的资料</h2>
    <select class="select compact" aria-label="资料类型" v-model="kind">
      <option>教材</option>
      <option>课件</option>
      <option>题库</option>
      <option>考试范围</option>
    </select>
  </div>
  <FilePicker
    ref="chooser"
    label="导入资料"
    hint="Word、PDF、TXT、Markdown · 保存在本机"
    accept=".docx,.doc,.pdf,.txt,.md,.markdown,application/pdf,text/plain,text/markdown,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
    :disabled="busy"
    @pick="importBook"
  />
  <small role="status" :aria-busy="busy">{{ status }}</small>
  <div v-for="b in list" :key="b.id" class="panel">
    <strong>{{ b.title }}</strong>
    <small style="display: block">
      {{ b.title.split('.').pop()?.toUpperCase() }} · {{ lastRead(b) }}
      <template v-if="b.chapters.length">
        · 第 {{ b.pos + 1 }} / {{ b.chapters.length }} {{ /\.pdf$/i.test(b.title) ? '页' : '段' }}
      </template>
    </small>
    <small v-if="b.status === '无法解析'">
      {{ isWord(b.title) ? wordHelp : '请核对文件格式、文字编码或 PDF 密码，再重试。' }}
    </small>
    <div class="line">
      <small>
        {{ b.kind }} · 本地原件 · {{ b.status }}
        {{ b.status === '未识别文字' ? '（暂不能搜索或引用）' : '' }}
      </small>
      <button v-if="b.status === '已索引'" class="chip active" @click="read(b)">阅读</button>
      <button v-else class="chip" :disabled="busy" @click="index(b)">重试解析</button>
      <button
        v-if="/\.pdf$/i.test(b.title) && b.status !== '已索引'"
        class="chip"
        :disabled="busy"
        @click="read(b)"
      >
        查看原版
      </button>
      <button class="chip" @click="original(b)">取回原件</button>
      <button class="text-btn" :disabled="busy" @click="remove(b.id)">删除</button>
    </div>
  </div>
  <PaperReview :subject="subject" @read="locate" />
  <Modal
    v-if="current"
    reader
    :dirty="!!note || !!quote"
    :title="current.title"
    @close="
      opened = '';
      pages = [];
    "
  >
    <div class="line" v-if="/\.pdf$/i.test(current.title)">
      <template v-if="pages.length">
        <button
          class="chip"
          :aria-pressed="!facsimile"
          :class="{ active: !facsimile }"
          @click="facsimile = false"
        >
          文本模式
        </button>
        <button
          class="chip"
          :aria-pressed="facsimile"
          :class="{ active: facsimile }"
          @click="facsimile = true"
        >
          原版模式
        </button>
        <small>公式与图表请核对原版。划线和引用请切换到文本模式。</small>
      </template>
      <small v-else>无正文索引，仅查看原件。</small>
    </div>
    <small v-if="isWord(current.title)">
      Word 按正文分段，图片、公式和表格排版请核对原件。引用前请检查文字。
    </small>
    <select
      v-if="count"
      class="select"
      aria-label="页或段"
      :value="current.pos"
      @change="navigate(Number(($event.target as HTMLSelectElement).value), $event)"
    >
      <option v-for="i in count" :value="i - 1">
        {{ current.chapters[i - 1] || '第 ' + i + ' 页' }}
      </option>
    </select>
    <div class="line" v-if="pages.length">
      <input class="input" aria-label="查找正文" placeholder="查找正文" v-model="term" />
      <small v-if="term">{{ matches.length }} {{ isWord(current.title) ? '段匹配' : '处匹配页' }}</small>
      <button class="chip" v-for="i in matches.slice(0, 30)" @click="navigate(i)">
        {{ i + 1 }}
      </button>
    </div>
    <PdfPage
      v-if="facsimile"
      :key="current.id"
      :id="current.id"
      :pos="current.pos"
      @loaded="loaded"
      @jump="navigate"
    />
    <article
      v-else
      ref="body"
      style="max-height: 42dvh; overflow: auto; user-select: text"
      :key="current.pos"
      @mouseup="mark"
      @touchend="mark"
    >
      {{ text || '本页无可读文字' }}
    </article>
    <div class="line">
      <button class="chip" :disabled="!current.pos" @click="navigate(current.pos - 1)">上一页</button>
      <button class="chip" :disabled="current.pos + 1 >= count" @click="navigate(current.pos + 1)">
        下一页
      </button>
      <button class="chip" v-if="!facsimile" @click="mark">选取划线</button>
      <button class="chip" v-if="!facsimile && text.trim()" @click="cite(current)">引用至提问</button>
    </div>
    <template v-if="count">
      <mark>{{ quote }}</mark>
      <textarea class="textarea" aria-label="本页笔记" placeholder="本页笔记" v-model="note" />
      <button class="text-btn" :disabled="!quote && !note" @click="annotate(current)">
        保存划线或笔记
      </button>
      <small v-if="saved" class="saved" role="status">✓ 已保存在本机</small>
      <div v-for="n in current.notes" class="line">
        <button class="chip" @click="navigate(n.page)">
          第 {{ n.page + 1 }} {{ /\.pdf$/i.test(current.title) ? '页' : '段' }}
        </button>
        <mark>{{ n.quote }}</mark>
        <span>{{ n.text }}</span>
        <button
          class="text-btn"
          @click="update(current.id, (b) => (b.notes = b.notes.filter((a) => a.id !== n.id)))"
        >
          移除
        </button>
      </div>
    </template>
  </Modal>
</template>
