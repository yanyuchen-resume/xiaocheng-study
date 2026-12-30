<script setup lang="ts">
import { buildContext, findExcerpts, priorities, strategy } from './context';
import { indexKey } from './library';
import { file } from './store';
import { review } from './planning';
import { computed, ref, onUnmounted, watch } from 'vue';
import { state as s, change, currentRevision } from './store';
import {
  fresh,
  freeze,
  focus,
  canTeach,
  level,
  validateReply,
  wrong,
  recurring,
  errors,
  canReview,
  parseDrill,
  pendingDrill,
  type Evidence,
  uid,
  type Profile,
  type Scope,
} from './harness';
import { topicFor } from './questions';
import { identify, price } from './providers';
import { chat, locked, secretIn, localActive } from './gateway';
import type { Subject } from './model';
const props = defineProps<{ sub: Subject; citation: string }>();
const emit = defineEmits(['clear']);
const id = props.sub.id,
  base = fresh(id);
const p = computed(() => s.value.profiles.find((x) => x.subject === id) || base);
const f = computed(() => focus(p.value));
const supported = computed(() => topicFor(props.sub.name));
const canAssess = computed(
  () =>
    !!supported.value &&
    supported.value === f.value?.node &&
    canTeach(p.value) &&
    p.value.mode !== '快速答疑' &&
    !pendingDrill(p.value),
);
const topic = ref(f.value?.node || supported.value),
  reason = ref(''),
  priority = ref<Scope['rank']>(f.value?.rank || '未知'),
  scope = ref<Scope['level']>(f.value?.level || '暂定');
const minutes = ref(10),
  ask = ref(''),
  response = ref(''),
  error = ref(''),
  req = ref<AbortController>(),
  allow = ref(false);
const memory = ref(false),
  found = ref(''),
  searching = ref(false),
  lookup = ref('');
const excerpt = computed(() => props.citation || found.value);
const order = computed(() => priorities(p.value));
watch([ask, () => props.citation, () => p.value.focus], () => {
  found.value = lookup.value = '';
});
watch(
  [ask, excerpt, memory, () => s.value.rev],
  () => {
    allow.value = false;
  },
  { flush: 'sync' },
);
async function search() {
  const q = ask.value.trim(),
    target = f.value?.node;
  if (!q || searching.value) return;
  searching.value = true;
  try {
    const r = await findExcerpts(id, s.value.books, q === '继续' && target ? target : q, (k) =>
      file(indexKey(k)),
    );
    if (ask.value.trim() !== q || target !== f.value?.node) return;
    found.value = r.excerpts;
    lookup.value =
      (r.excerpts ? '已找到相关原文，请核对下方摘录' : '没有匹配的已索引正文') +
      (r.skipped ? ' · 跳过 ' + r.skipped + ' 个过大或无法读取的索引' : '');
  } finally {
    searching.value = false;
  }
}
function prepare(drill: boolean) {
  return buildContext({
    p: p.value,
    subject: id,
    name: props.sub.name,
    question: ask.value.trim(),
    source: excerpt.value,
    memory: memory.value,
    drill,
    exam: !!s.value.paper,
    books: s.value.books,
  });
}
const preview = computed(() => {
  try {
    const data = prepare(false);
    return {
      message: JSON.stringify(JSON.parse(data.messages[1].content), null, 2),
      summary:
        '估算输入约 ' +
        data.tokens +
        ' Token' +
        (data.omitted.length ? ' · 已裁剪' + data.omitted.join('、') : ''),
    };
  } catch (e) {
    return { summary: (e as Error).message, message: '' };
  }
});
const stopping = computed(() =>
  /^(停止|结束|停下|不学了|今天到此为止|停止学习|今天先到这里)[！。!]*$/.test(ask.value.trim()),
);
function annotate(h: Evidence, value: string) {
  const mistake = errors.find((x) => x === value);
  update((x) => (x.history.find((e) => e.id === h.id)!.mistake = mistake));
}
function recordReview(h: Evidence, e: Event) {
  if (!canReview(h)) return;
  const values = new FormData(e.target as HTMLFormElement);
  const review = {
    time: Date.now(),
    source: String(values.get('source')),
    feedback: String(values.get('feedback')),
  };
  update((x) => (x.history.find((a) => a.id === h.id)!.review = review));
}
const waiting = computed(() => pendingDrill(p.value));
const answer = ref('');
async function finishDrill(skip: boolean) {
  const item = waiting.value;
  if (!item || !item.drill || (!skip && !answer.value.trim())) return;
  const text = skip ? '' : answer.value;
  if (secretIn(text)) {
    error.value = '请勿输入 Key';
    return;
  }
  if (
    await update((x) => {
      const row = x.turns.find((t) => t.id === item.id)!.drill!;
      row.completed = Date.now();
      row.answer = text;
    })
  )
    answer.value = '';
}
function followUp(text: string) {
  allow.value = false;
  ask.value = text.slice(0, 4000);
}
const recent = computed(() => p.value.history.at(-1));
function update(fn: (v: Profile) => void) {
  return change((d) => {
    if (d.paper) throw Error();
    let x = d.profiles.find((x) => x.subject === id);
    if (!x) {
      x = structuredClone(base);
      d.profiles.push(x);
    }
    fn(x);
  });
}
async function lock() {
  const scopeRow = {
    id: uid(),
    time: Date.now(),
    node: topic.value,
    rank: p.value.mode === '期末应试' ? priority.value : '未知',
    reason: reason.value,
    level: p.value.mode === '期末应试' ? scope.value : '暂定',
  };
  if (
    await update((x) => {
      x.scope.push(scopeRow);
      x.focus = scopeRow.id;
    })
  ) {
    reason.value = '';
    ask.value = '';
  }
}
async function start() {
  if (req.value || !canAssess.value) return;
  await change((d) => {
    if (d.paper) throw Error();
    d.paper = freeze(
      d.profiles.find((x) => x.subject === id)!,
      minutes.value,
    );
  });
}
function stop() {
  req.value?.abort();
  ask.value = '';
  allow.value = memory.value = false;
  response.value = '';
  update((x) => (x.phase = '已停止'));
}
onUnmounted(() => req.value?.abort());
async function send(drill = false) {
  const c = s.value.provider,
    v = p.value,
    question = ask.value.trim(),
    source = excerpt.value;
  if (stopping.value) {
    stop();
    return;
  }
  if (waiting.value || !c || !question || !allow.value || req.value || s.value.paper || !canTeach(v))
    return;
  if (secretIn(question + source)) {
    error.value = '请勿发送 Key';
    return;
  }
  const current = v.mode === '快速答疑' ? '答疑' : f.value!.node;
  req.value = new AbortController();
  error.value = response.value = '';
  const signal = req.value.signal;
  try {
    const payload = prepare(drill);
    if (
      !(await currentRevision()) ||
      signal.aborted ||
      !allow.value ||
      s.value.paper ||
      s.value.provider !== c
    )
      return;
    const result = await chat(
      c,
      payload.messages,
      signal,
      (t) => (response.value = drill ? '校验自拟题中…' : t),
    );
    if (signal.aborted) return;
    let exercise;
    try {
      validateReply(result.text);
      exercise = drill ? parseDrill(result.text) : undefined;
    } catch {
      error.value = drill ? '练习格式或题干校验失败，本轮未保存' : '回复格式校验失败，本轮未保存';
      return;
    }
    if (
      await update((x) => {
        if (!canTeach(x) || x.focus !== v.focus || x.session !== v.session) throw Error();
        x.turns.push({
          id: uid(),
          session: x.session,
          node: current,
          time: Date.now(),
          ask: question,
          source: payload.source,
          support: strategy(v),
          reply: exercise?.question ?? result.text,
          drill: exercise,
          tokens: result.tokens,
        });
      })
    ) {
      ask.value = '';
      emit('clear');
    }
  } catch (e) {
    error.value = (e as Error).message;
  } finally {
    response.value = '';
    req.value = undefined;
    allow.value = false;
  }
}
</script>
<template>
  <div class="section-head">
    <h2 class="section-title">学习助手</h2>
    <button class="chip" v-if="p.phase !== '已停止'" @click="stop">停止学习</button>
  </div>
  <div class="panel stack">
    <div class="line">
      <strong>{{ p.phase }}</strong>
      <span class="pill pill-neutral">{{ f?.node || '未定范围' }}</span>
      <small v-if="f">
        {{ f.level }} · {{ p.mode === '期末应试' ? f.rank : '' }} · {{ level(p, f.node) }}
      </small>
    </div>
    <button
      class="chip"
      v-if="p.phase === '已停止'"
      @click="
        update((x) => {
          x.phase = '学习';
          x.session = uid();
        })
      "
    >
      明确恢复学习
    </button>
    <div class="stack" v-else-if="waiting">
      <small>AI 自拟练习 · {{ waiting.node }} · 仅作练习，不计入独立评级</small>
      <p>{{ waiting.reply }}</p>
      <textarea v-model="answer" class="textarea" aria-label="练习作答" maxlength="4000" />
      <div class="line">
        <button class="chip active" :disabled="!answer.trim()" @click="finishDrill(false)">
          提交并核对
        </button>
        <button class="chip" @click="finishDrill(true)">跳过</button>
      </div>
    </div>
    <fieldset class="stack" style="border: 0" v-else :disabled="!!req">
      <label>
        模式
        <select
          class="select"
          :value="p.mode"
          :disabled="p.phase === '收尾'"
          @change="
            update((x) => (x.mode = ($event.target as HTMLSelectElement).value as Profile['mode']))
          "
        >
          <option>期末应试</option>
          <option>长期学习</option>
          <option>快速答疑</option>
        </select>
      </label>
      <template v-if="p.mode !== '快速答疑'">
        <form class="stack" v-if="p.phase === '学习'" @submit.prevent="lock">
          <label>
            单个知识点
            <input required class="input" v-model="topic" />
          </label>
          <div class="line" v-if="p.mode === '期末应试'">
            <label>
              范围
              <select class="select" v-model="scope">
                <option>暂定</option>
                <option>核心</option>
                <option>补充</option>
                <option>暂缓</option>
              </select>
            </label>
            <label>
              收益排序
              <select class="select" v-model="priority">
                <option>未知</option>
                <option>P0</option>
                <option>P1</option>
                <option>P2</option>
                <option>P3</option>
              </select>
            </label>
          </div>
          <label>
            依据或调整理由
            <input class="input" required v-model="reason" placeholder="无学校要求可写自拟" />
          </label>
          <button class="chip active">确认范围</button>
        </form>
        <button
          v-if="p.phase === '收尾'"
          class="chip"
          @click="
            update((x) => {
              x.phase = '学习';
              x.session = uid();
            })
          "
        >
          主动重开学习
        </button>
        <button v-else-if="f" class="chip" @click="update((x) => (x.phase = '收尾'))">仅收尾复习</button>
        <details>
          <summary>目标与范围历史</summary>
          <button
            v-if="
              f &&
              level(p, f.node) === 'unknown' &&
              !p.history.some((h) => h.node === f?.node) &&
              !p.turns.some((t) => t.node === f?.node)
            "
            class="text-btn"
            @click="update((x) => x.untouched.push(f!.node))"
          >
            确认此前从未接触此节点
          </button>
          <label>
            目标
            <input
              class="input"
              :value="p.goal"
              @change="update((x) => (x.goal = ($event.target as HTMLInputElement).value))"
            />
          </label>
          <small v-if="order.length">
            按已确认优先级建议，独立达标项后置，暂缓项不排入。{{
              order.map((a) => a.rank + ' ' + a.node).join('、')
            }}
          </small>
          <small v-for="a in p.scope" style="display: block">
            {{ a.node }} · {{ a.level }} {{ a.rank }} · {{ a.reason }}
          </small>
        </details>
        <div class="line" v-if="canAssess">
          <label>
            原创单题 · 分钟
            <input class="input" type="number" min="1" max="180" v-model="minutes" />
          </label>
          <button class="btn btn-primary" @click="start">独立测试</button>
        </div>
        <small v-else>
          {{
            supported
              ? '本学科离线测试支持「' + supported + '」，请先确认范围并完成待答练习。'
              : '本学科暂无核验过的离线试题。'
          }}
        </small>
      </template>
      <template v-if="canTeach(p)">
        <div class="line">
          <label>
            <input
              type="checkbox"
              :checked="p.confused"
              @change="update((x) => (x.confused = !x.confused))"
            />
            换个讲法
          </label>
          <label>
            <input
              type="checkbox"
              :checked="p.fatigue"
              @change="update((x) => (x.fatigue = !x.fatigue))"
            />
            疲劳
          </label>
        </div>
        <small v-if="recurring(p)">重复错误 · {{ recurring(p) }}。本轮换用最小对比。</small>
        <small v-else-if="wrong(p) >= 2">重复失误，改用更小的示范。错误原因尚待核实。</small>
        <template v-if="s.provider">
          <textarea
            class="textarea"
            aria-label="提问"
            rows="3"
            v-model="ask"
            placeholder="提问，或启用连续教学后输入「继续」"
          />
          <div class="line">
            <label>
              <input type="checkbox" v-model="memory" />
              连续教学
            </label>
            <button class="chip" v-if="!citation" :disabled="!ask.trim() || searching" @click="search">
              {{ searching ? '检索中…' : '从本学科查教材' }}
            </button>
          </div>
          <small v-if="memory">
            本次可带上同一节点的历史、学习记忆、进度、错题结果和阅读位置。请核对发送预览。
          </small>
          <small v-if="lookup">{{ lookup }}</small>
          <pre
            v-if="
              excerpt
            ">{{excerpt}}<button class="chip" @click="found=lookup='';emit('clear')">移除摘录</button></pre>
          <details>
            <summary>发送预览与上下文预算</summary>
            <label>
              输入预算（估算 Token）
              <select
                class="select"
                :value="p.budget ?? 4096"
                @change="update((x) => (x.budget = Number(($event.target as HTMLSelectElement).value)))"
              >
                <option v-for="n in [1024, 2048, 4096, 8192, 16384]" :value="n">{{ n }}</option>
              </select>
            </label>
            <small>下方为答疑所用数据。生成练习会更换教学规则。历史回复和教材均视为未核实素材。</small>
            <pre style="max-height: 36dvh; overflow: auto">{{ preview.message }}</pre>
          </details>
          <small v-if="ask.trim()">{{ preview.summary }}</small>
          <label>
            <input type="checkbox" v-model="allow" />
            同意本次向 {{ identify(s.provider.base)?.name || '自定义接口' }} · {{ s.provider.model }}（{{
              price(identify(s.provider.base), s.provider.model)
            }}）{{ localActive(s.provider.base) ? '经本机启动器发送至' : '' }} {{ s.provider.base }}（{{
              locked(s.provider.base) ? '未填 Key' : '已解锁'
            }}）发送学科、目标、范围与依据、教学偏好、本次问题和所示摘录{{
              memory ? '，含上述学习记忆与历史' : ''
            }}。额度耗尽可能扣费。
          </label>
          <button
            class="btn btn-primary"
            :disabled="!stopping && (!allow || !ask.trim() || searching)"
            @click="send(false)"
          >
            {{ stopping ? '立即停止' : '发送' }}
          </button>
          <button
            v-if="p.mode !== '快速答疑'"
            class="chip"
            :disabled="!allow || !ask.trim() || searching || stopping"
            @click="send(true)"
          >
            按提问生成一道练习
          </button>
        </template>
        <small v-else>在设置中配置模型后可提问。未发送资料。</small>
      </template>
    </fieldset>
    <button class="chip" v-if="req" @click="req.abort()">取消请求</button>
    <p role="alert" v-if="error">{{ error }}</p>
    <article v-if="response">{{ response }}</article>
    <article v-for="a in p.turns.filter((t) => !t.drill || t.drill.completed).slice(-3)">
      <small>{{ a.node }} · 模型反馈 · Token {{ a.tokens ?? '未知' }}</small>
      <p>{{ a.ask }}</p>
      {{ a.reply }}
      <template v-if="a.drill">
        <p>原答 · {{ a.drill.answer || '跳过' }}</p>
        <p>模型参考，需核对 · {{ a.drill.rubric }}</p>
      </template>
      <button
        class="chip"
        v-if="
          s.provider && !waiting && canTeach(p) && a.node === (p.mode === '快速答疑' ? '答疑' : f?.node)
        "
        @click="
          followUp(a.reply + (a.drill ? ' 我答：' + a.drill.answer + ' 请独立核对。' : ' 我想追问：'))
        "
      >
        放入提问框
      </button>
      <button
        v-if="p.phase !== '已停止' && !a.drill && a.node === f?.node && !a.explained"
        class="text-btn"
        @click="update((x) => (x.turns.find((t) => t.id === a.id)!.explained = true))"
      >
        确认本轮已讲解（不算独立作答）
      </button>
      <button
        v-if="!a.drill"
        class="text-btn"
        @click="update((x) => (x.turns.find((t) => t.id === a.id)!.unresolved = !a.unresolved))"
      >
        {{ a.unresolved ? '标为已解决' : '仍有疑问' }}
      </button>
      <details v-if="a.source">
        <summary>用户提供的摘录</summary>
        {{ a.source }}
      </details>
    </article>
    <div v-if="recent && !recent.stopped">
      <strong>
        本卷 · {{ recent.independent ? '独立声明' : '辅助或未确认' }} · {{ recent.marks[0] }}
        {{ recent.marks[0] === '无效' ? '' : recent.marks[0] === '正确' ? '1/1' : '0/1' }}
      </strong>
      <p>
        原答 {{ recent.answers[0] || '未答' }} · 标准 {{ recent.questions[0].key }} ·
        {{ recent.questions[0].why }}
      </p>
      <small>
        单题无法判断能否及格。计算新题须独立完成且与最近讲解或测试隔开至少一天才可计
        L3。单选仅作识别练习。
      </small>
    </div>
    <details>
      <summary>学习档案 · 错题与复习</summary>
      <p>
        本学科累计 {{ p.turns.length }} 轮问答，{{ p.history.filter((x) => !x.stopped).length }}
        次交卷。单题结果仅对应当时节点。
      </p>
      <p v-if="p.phase !== '已停止' && review(p).length">
        建议复习 · {{ review(p).join('、') }}（未设提醒）
      </p>
      <label>
        个人学习记忆（默认本机，启用连续教学后可随问题发送）
        <textarea
          class="textarea"
          :value="p.memory"
          @change="update((x) => (x.memory = ($event.target as HTMLTextAreaElement).value))"
        />
      </label>
      <details v-for="h in [...p.history].reverse()" class="panel">
        <summary>{{ new Date(h.ended).toLocaleDateString() }} · {{ h.node }} · {{ h.marks[0] }}</summary>
        <p>{{ h.questions[0].prompt }}</p>
        <p>
          原答 {{ h.answers[0] || '未答' }} · {{ h.independent ? '无提示声明' : '辅助或未确认' }} ·
          {{ h.novel ? '新题声明' : '新颖性未确认' }}
        </p>
        <p v-if="h.reasoning">原始说明 · {{ h.reasoning }}</p>
        <label v-if="h.marks.includes('错误')">
          复盘分类
          <select
            class="select"
            :value="h.mistake || '未知'"
            @change="annotate(h, ($event.target as HTMLSelectElement).value)"
          >
            <option v-for="kind in errors">{{ kind }}</option>
          </select>
        </label>
        <p v-if="!h.stopped">{{ h.questions[0].why }} · {{ h.questions[0].key }}</p>
        <template v-if="canReview(h)">
          <p v-if="h.review">
            外部复核（本机录入） · {{ h.review.source }} · {{ h.review.feedback }}
            <button
              class="text-btn"
              @click="update((x) => delete x.history.find((t) => t.id === h.id)!.review)"
            >
              撤回复核
            </button>
          </p>
          <form class="stack" v-else @submit.prevent="recordReview(h, $event)">
            <small>只记录实际第三方复核，不可自评。系统无法核实复核人身份。</small>
            <label>
              复核来源
              <input required class="input" name="source" />
            </label>
            <label>
              机制、边界与迁移的逐项评语
              <textarea required class="textarea" name="feedback" />
            </label>
            <label>
              <input type="checkbox" required />
              复核人已核对原答，确认独立完成变式、说明机制且识别适用边界
            </label>
            <button class="chip">保存复核依据</button>
          </form>
        </template>
      </details>
      <details v-for="t in p.turns.filter((t) => !t.drill || t.drill.completed)">
        <summary>{{ t.node }} · {{ t.ask }}</summary>
        <article>{{ t.reply }}</article>
        <p v-if="t.drill">原答 {{ t.drill.answer || '跳过' }} · 模型参考 {{ t.drill.rubric }}</p>
      </details>
    </details>
  </div>
</template>
