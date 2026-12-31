<script setup lang="ts">
import { ref, computed } from 'vue';
import { state, change, file } from './store';
import { indexKey } from './library';
import { secretIn } from './gateway';
import { analyze, analysis, classification, summarize, type Analysis } from './papers';
import { useSuggestion } from './structured';
import Modal from './Modal.vue';
const props = defineProps<{ subject: string }>();
const emit = defineEmits<{ read: [id: string, page: number] }>();
const books = computed(() =>
  state.value.books.filter((x) => x.subject === props.subject && x.status === '已索引'),
);
const stats = computed(() => summarize(books.value, props.subject));
const selected = ref(''),
  draft = ref<Analysis>(),
  dirty = ref(false),
  busy = ref(false),
  notice = ref('');
const current = computed(() => books.value.find((x) => x.id === selected.value));
const { provider, error, req, suggest, cancel } = useSuggestion();
async function open(id: string) {
  const b = books.value.find((x) => x.id === id);
  if (!b || busy.value) return;
  busy.value = true;
  notice.value = '';
  error.value = '';
  try {
    if (b.analysis) draft.value = structuredClone(b.analysis);
    else {
      const blob = await file(indexKey(id));
      if (blob.size > 6000000) throw Error('请先拆成单份试卷');
      draft.value = await analyze(JSON.parse(await blob.text()));
    }
    selected.value = b.id;
    dirty.value = false;
  } catch {
    notice.value =
      '无法拆题。请每份试卷用一个文件，题号单独起行（如 1. 或第1题），最多 250 题、150 万字。扫描件请先识别文字。';
  } finally {
    busy.value = false;
  }
}
async function classify(i: number) {
  const q = draft.value?.questions[i];
  if (!q) return;
  const result = await suggest(
    classification,
    '给一个题目建议知识点和题型。只返回 topic 和 kind 两个简短字符串。',
    { excerpt: q.excerpt },
  );
  if (result && q === draft.value?.questions[i]) {
    Object.assign(q, result.data, { basis: 'AI 建议' });
    dirty.value = true;
  }
}
async function save() {
  const result = analysis.safeParse(draft.value);
  if (!result.success || secretIn(JSON.stringify(result.data))) {
    error.value = '请检查分类、题型与分数，移除密钥。';
    return;
  }
  if (
    await change((s) => {
      if (s.paper) throw Error();
      s.books.find((b) => b.subject === props.subject && b.id === selected.value)!.analysis =
        result.data;
    })
  ) {
    selected.value = '';
    dirty.value = false;
  }
}
function read(page: number) {
  if (dirty.value && !confirm('放弃本次修改，查看原文？')) return;
  const id = selected.value;
  selected.value = '';
  emit('read', id, page);
}
function close() {
  cancel();
  selected.value = '';
}
</script>
<template>
  <details v-if="books.length">
    <summary>往年试卷分析 · {{ stats.included.size }} 份</summary>
    <div class="stack">
      <small>
        从已导入的资料中选择试卷，每份单独保存。先在本机按题号和关键词整理。历史频次不代表未来考法。
      </small>
      <button class="chip" v-for="b in books" :disabled="busy" @click="open(b.id)">
        {{ b.title }} ·
        {{
          !b.analysis
            ? '分析试卷'
            : stats.included.has(b.id)
              ? '核对分类'
              : b.analysis.policy === '排除整卷'
                ? '已排除'
                : '重复未计入'
        }}
      </button>
      <p v-if="notice" role="alert">{{ notice }}</p>
      <small v-if="stats.included.size">
        已知总分 {{ stats.total }}，另有
        {{ stats.missing }} 题分值未知。按覆盖卷数、已知分排序。优先核对多卷出现且在复习范围内的题。
      </small>
      <details v-for="r in stats.rows" class="panel">
        <summary>{{ r.node }} · {{ r.count }} 题 · {{ r.papers }} 份卷</summary>
        <p>
          {{ r.known ? '已知 ' + r.points + ' 分' : '分值未知' }}，占已知分 {{ r.share }} ·
          {{ r.kinds.join('、') }}
        </p>
        <small>{{ r.sources.join('；') }}</small>
      </details>
    </div>
  </details>
  <Modal v-if="current && draft" title="核对试卷" :dirty="dirty" @close="close">
    <form class="stack" @submit.prevent="save" @input="dirty = true">
      <strong>{{ current.title }} · {{ draft.questions.length }} 题</strong>
      <small>建议先看待确认项。无法识别的分数留空。同一份文字会自动去重，误判可改为单独计入。</small>
      <label>
        统计方式
        <select class="select" v-model="draft.policy">
          <option>自动</option>
          <option>单独计入</option>
          <option>排除整卷</option>
        </select>
      </label>
      <details v-for="(q, i) in draft.questions" :key="i" class="panel">
        <summary>
          第 {{ i + 1 }} 道 · {{ q.topic }} · {{ q.points ?? '未知' }} 分 · {{ q.basis }}
        </summary>
        <fieldset :disabled="!!req" class="stack">
          <p>{{ q.excerpt }}</p>
          <button class="chip" type="button" @click="read(q.page)">打开原文 · {{ q.page + 1 }}</button>
          <label>
            知识点
            <input
              required
              maxlength="80"
              class="input"
              v-model="q.topic"
              @input="q.basis = '本人修正'"
            />
          </label>
          <label>
            题型
            <input
              required
              maxlength="80"
              class="input"
              v-model="q.kind"
              @input="q.basis = '本人修正'"
            />
          </label>
          <label>
            分值（不确定留空）
            <input
              type="number"
              min="0"
              max="1000"
              step="0.01"
              class="input"
              :value="q.points"
              @input="
                q.points =
                  ($event.target as HTMLInputElement).value === ''
                    ? null
                    : ($event.target as HTMLInputElement).valueAsNumber
              "
            />
          </label>
          <label>
            <input type="checkbox" v-model="q.excluded" />
            不在本次范围，排除这道题
          </label>
          <template v-if="provider">
            <small>
              只将上面的题目摘录发到 {{ provider.base }} ·
              {{ provider.model }}，可能扣费。分类请自行核对。
            </small>
            <button class="chip" type="button" @click="classify(i)">同意发送，请 AI 建议分类</button>
          </template>
        </fieldset>
      </details>
      <p v-if="error" role="alert">{{ error }}</p>
      <button type="button" v-if="req" class="chip" @click="cancel">取消请求</button>
      <button class="btn btn-primary" :disabled="!!req">保存并重新统计</button>
    </form>
  </Modal>
</template>
