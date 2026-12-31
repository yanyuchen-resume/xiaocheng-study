<script setup lang="ts">
import { computed, ref, onMounted, onUnmounted, nextTick } from 'vue';
import { ICONS } from './art';
import {
  readCatalog,
  tutorial,
  available,
  chinaDate,
  eligible,
  status,
  checked,
  identify,
  type Provider,
  type Benefit,
} from './providers';
import { state } from './store';
import ProviderForm from './Provider.vue';
const props = defineProps<{ studentEntry?: boolean; fromSubject?: boolean }>();
const emit = defineEmits<{ close: []; learn: [] }>();
const paths = [
  { id: 'student', title: '我是大学生', desc: '领取学生专属权益，抵扣 AI 学习费用', icon: 'book' },
  { id: 'free', title: '我想使用免费模型', desc: '无需学生认证，体验免费模型', icon: 'spark' },
  { id: 'key', title: '我已有 API Key', desc: '选择服务商，粘贴密钥并测试连接', icon: 'key' },
] as const;
const route = ref<'student' | 'free' | 'key' | 'home'>(props.studentEntry ? 'student' : 'home');
const detail = ref<{ p: Provider; b: Benefit }>(),
  setup = ref(false);
const today = ref(chinaDate());
const timer = setInterval(() => (today.value = chinaDate()), 30000);
onUnmounted(() => clearInterval(timer));
const catalog = readCatalog();
const choices = computed(() =>
  catalog
    .flatMap((p) => p.benefits.map((b) => ({ p, b })))
    .filter(({ b }) =>
      route.value === 'student'
        ? ['student_credit', 'product_only', 'unverified'].includes(b.type)
        : ['new_user_quota', 'free_model'].includes(b.type),
    )
    .sort((a, b) => score(a.p, a.b) - score(b.p, b.b)),
);
function score(p: Provider, b: Benefit) {
  return (
    (!eligible(b, today.value) ? 10 : 0) + (!p.base ? 3 : 0) + (b.type === 'new_user_quota' ? 1 : 0)
  );
}
const featured = computed(() => choices.value.filter(({ b }) => eligible(b, today.value)));
const others = computed(() => choices.value.filter(({ b }) => !eligible(b, today.value)));
function showGuide(p: Provider, b: Benefit) {
  detail.value = { p, b };
  top();
}
const selected = computed(() => detail.value?.p);
const current = computed(() => detail.value?.b);
const valid = computed(() => current.value && eligible(current.value, today.value));
const steps = computed(() => {
  const p = selected.value,
    b = current.value;
  if (!p || !b) return [];
  return tutorial(p, b, !!valid.value);
});
const heading = ref<HTMLElement>();
function top() {
  nextTick(() => {
    window.scrollTo(0, 0);
    heading.value?.focus({ preventScroll: true });
  });
}
onMounted(() => {
  if (props.studentEntry) top();
});
function back() {
  if (setup.value) setup.value = false;
  else if (detail.value) detail.value = undefined;
  else if (route.value === 'free' && props.studentEntry) route.value = 'student';
  else if (props.studentEntry) return emit('close');
  else route.value = 'home';
  top();
}
function systemBack(e: Event) {
  e.preventDefault();
  if (route.value === 'home') emit('close');
  else back();
}
onMounted(() => window.addEventListener('study-back', systemBack));
onUnmounted(() => window.removeEventListener('study-back', systemBack));
const preset = computed(
  () =>
    selected.value?.id ??
    (state.value.provider ? identify(state.value.provider.base)?.id || 'custom' : available[0].id),
);
</script>
<template>
  <main class="intro" :class="{ home: route === 'home' }">
    <header class="line">
      <button v-if="route !== 'home'" class="chip" @click="back">返回</button>
      <button v-if="!studentEntry" class="text-btn" style="margin-left: auto" @click="emit('close')">
        {{ fromSubject ? '返回学科' : '跳过，先用本地功能' }}
      </button>
    </header>
    <section class="stack" v-if="route === 'home'">
      <img :src="'./icon.svg'" alt="" width="76" height="76" />
      <h1 ref="heading" tabindex="-1">欢迎使用小城 Study</h1>
      <p>选择你的 AI 学习方式。</p>
      <button
        v-for="item in paths"
        :key="item.id"
        class="choice"
        @click="
          route = item.id;
          top();
        "
      >
        <span class="symbol" v-html="ICONS[item.icon]" />
        <span>
          <strong>{{ item.title }}</strong>
          <small>{{ item.desc }}</small>
        </span>
        <span v-html="ICONS.chevron" />
      </button>
      <footer>软件免费 · 模型自选 · 额度自领</footer>
    </section>
    <section class="stack" v-else-if="route === 'key' || setup">
      <h1 tabindex="-1" ref="heading">连接 AI 模型</h1>
      <p>选好服务商后，粘贴密钥即可测试。</p>
      <ProviderForm guided :preset="preset" :model="current?.model" @learn="emit('learn')" />
    </section>
    <section v-else-if="selected && current" class="stack">
      <h1 tabindex="-1" ref="heading">{{ selected.name }}</h1>
      <small>
        {{ status(current, today) }} · 核验于 {{ checked }}
        {{ current.validUntil ? ' · 申请截至 ' + current.validUntil : '' }}
      </small>
      <div v-if="valid" class="panel stack">
        <strong>{{ current.model || current.eligibility }}</strong>
        <p>{{ current.description }}</p>
        <small>{{ selected.warning }}</small>
        <a
          v-if="selected.spendingControl"
          :href="selected.spendingControl"
          target="_blank"
          rel="noopener noreferrer"
        >
          查看用完即停设置 ↗
        </a>
      </div>
      <div v-else class="panel stack">
        <p v-if="current.type === 'product_only' || current.type === 'unverified'">
          {{ current.description }}
        </p>
        <p>此项未列为可用权益。请核对官方规则，接入操作可能收费。</p>
      </div>
      <div class="resources">
        <a :href="current.source" target="_blank" rel="noopener noreferrer">官方规则 ↗</a>
        <a :href="selected.billing" target="_blank" rel="noopener noreferrer">费用与用量 ↗</a>
        <a :href="selected.guide" target="_blank" rel="noopener noreferrer">接入文档 ↗</a>
      </div>
      <template v-if="valid || !selected.base || current.verified">
        <div class="diagram" aria-label="接入流程示意图">
          <div v-for="(icon, i) in ['cloud', 'key', 'spark'] as const">
            <span v-html="ICONS[icon]" />
            {{ ['厂商账号', '访问密钥', '小城学习'][i] }}
          </div>
        </div>
        <ol class="stack">
          <li v-for="([title, info, url], i) in steps" :key="i">
            <span class="number">{{ i + 1 }}</span>
            <div>
              <a v-if="url" :href="url" target="_blank" rel="noopener noreferrer">{{ title }} ↗</a>
              <strong v-else>{{ title }}</strong>
              <small>{{ info }}</small>
            </div>
          </li>
        </ol>
        <button
          v-if="valid && selected.base"
          class="btn btn-primary"
          @click="
            setup = true;
            top();
          "
        >
          我已准备好密钥
        </button>
        <small v-else-if="!selected.base">此处仅提供官方指南，尚未内置此服务商。</small>
      </template>
    </section>
    <section v-else class="stack">
      <h1 ref="heading" tabindex="-1">
        {{ route === 'student' ? '大学生权益' : '免费模型与新人额度' }}
      </h1>
      <template v-if="route === 'student'">
        <p>学生认证只在厂商官网完成，小城不收集学籍。</p>
        <section class="offer stack" v-for="{ p, b } in featured" :key="p.id">
          <button class="offer-title" @click="showGuide(p, b)">
            <strong>{{ p.name }}</strong>
            <span v-if="b.credit">
              <b>{{ b.credit.yuan }}</b>
              元学生抵扣金
            </span>
          </button>
          <div>{{ b.eligibility }}。{{ b.validUntil ? '申请截至 ' + b.validUntil + '。' : '' }}</div>
          <small>{{ b.credit?.terms || b.description }}</small>
          <a
            v-if="b.claim"
            class="btn btn-primary"
            :href="b.claim"
            target="_blank"
            rel="noopener noreferrer"
          >
            去官网领取 ↗
          </a>
          <button class="chip" @click="showGuide(p, b)">查看认证与接入步骤</button>
        </section>
        <p v-if="!featured.length">目前暂无已核实的学生抵扣方案，可以先看看免费模型。</p>
        <button
          class="choice"
          @click="
            route = 'free';
            top();
          "
        >
          <strong>查看无需学生认证的方案</strong>
          <span v-html="ICONS.chevron" />
        </button>
        <small>官方资料核验于 {{ checked }} · 领取资格和额度以本人账号为准</small>
        <details v-if="others.length">
          <summary>其他 {{ others.length }} 家服务商 · 暂无已核实的学生额度</summary>
          <button v-for="{ p, b } in others" :key="p.id" class="choice" @click="showGuide(p, b)">
            <span>
              <strong>{{ p.name }}</strong>
              <small>{{ status(b, today) }}</small>
            </span>
            <span v-html="ICONS.chevron" />
          </button>
        </details>
      </template>
      <template v-else>
        <p>当前标价免费不保证永久。新人额度有期限，用完可能扣费，请先查费用设置。</p>
        <small>官方资料核验于 {{ checked }} · 登录后以你的账号为准</small>
        <template v-for="({ p, b }, index) in choices">
          <h2 v-if="!eligible(b, today) && (!index || eligible(choices[index - 1].b, today))">
            未列为可用权益
          </h2>
          <button
            class="choice"
            @click="
              detail = { p, b };
              top();
            "
          >
            <span>
              <strong>{{ p.name }}</strong>
              <small>
                {{ status(b, today) }}{{ p.base ? '' : ' · 仅指南'
                }}{{ b.validUntil ? ' · 截至 ' + b.validUntil : '' }}
              </small>
              <small>
                {{
                  eligible(b, today)
                    ? b.model || b.eligibility
                    : status(b, today) === '已过期'
                      ? '已停止推荐'
                      : b.verified && b.type !== 'product_only'
                        ? '请先查看厂商规则'
                        : b.description
                }}
              </small>
            </span>
            <span v-html="ICONS.chevron" />
          </button>
        </template>
      </template>
    </section>
  </main>
</template>
<style scoped>
.offer {
  background: var(--primary-container);
  color: var(--on-primary-container);
  border-radius: var(--radius-lg);
  padding: 24px;
  font-size: 15px;
}
.offer-title {
  display: grid;
  gap: 6px;
  text-align: left;
  color: inherit;
  font-size: 17px;
}
.offer-title b {
  font-size: 44px;
  line-height: 1.15;
  letter-spacing: -0.04em;
}
.offer small {
  color: inherit;
  font-size: 14px;
}
.offer a {
  text-decoration: none;
}
.offer .chip {
  justify-content: center;
}
summary {
  cursor: pointer;
  padding-block: 14px;
  font-size: 14px;
}
details .choice {
  margin-bottom: 8px;
}

h1,
h2,
ol,
p {
  margin: 0;
  padding: 0;
}
.home img {
  border-radius: 24%;
}

.intro {
  width: min(100%, 560px);
  margin: auto;
  min-height: 100dvh;
  padding: calc(12px + var(--safe-top)) 20px calc(36px + var(--safe-bottom));
  overflow-wrap: anywhere;
  line-height: 1.5;
}
.home section {
  padding-top: clamp(12px, 8vh, 98px);
}
.home img {
  margin-bottom: 8px;
}
h1 {
  font-size: clamp(24px, 6vw, 32px);
  letter-spacing: -0.03em;
  line-height: 1.3;
  outline: none;
}
h2 {
  font-size: 20px;
  margin-top: 18px;
}
p {
  font-size: 15px;
  color: var(--text-secondary);
  margin-bottom: 8px;
}
.choice,
.diagram,
li {
  display: flex;
  align-items: center;
  gap: 14px;
}
.choice {
  padding: 22px 20px;
  width: 100%;
  color: inherit;
  text-align: left;
  background: var(--surface-2);
  border-radius: var(--radius-lg);
  font-size: 16px;
  white-space: normal;
  line-height: 1.5;
}
.choice:hover {
  background: var(--surface-3);
}
.choice > span:last-child {
  margin-left: auto;
  color: var(--text-secondary);
}
.symbol,
.number {
  display: grid;
  place-items: center;
  background: var(--primary-container);
  color: var(--on-primary-container);
  width: 44px;
  height: 44px;
  border-radius: 50%;
  flex-shrink: 0;
}
.home .choice:nth-of-type(2) .symbol {
  background: var(--badge-ai-bg);
  color: var(--badge-ai-fg);
}
.home .choice:nth-of-type(3) .symbol {
  background: var(--badge-data-bg);
  color: var(--badge-data-fg);
}
footer {
  text-align: center;
  margin-top: 22px;
  color: var(--text-secondary);
  font-size: 14px;
}
small {
  display: block;
  margin-top: 3px;
}
.diagram {
  justify-content: space-evenly;
  color: var(--primary);
  font-size: 13px;
  background: var(--surface-2);
  padding: 16px 4px;
  border-radius: var(--radius-md);
}
.diagram div {
  display: grid;
  justify-items: center;
  gap: 5px;
}
li {
  align-items: flex-start;
  list-style: none;
  font-size: 15px;
}
li a,
.panel a {
  color: var(--primary);
  font-weight: 600;
}
.number {
  width: 30px;
  height: 30px;
  font-size: 14px;
}
@media (max-width: 370px) {
  .intro {
    padding-inline: 12px;
  }
  .choice {
    padding: 15px 12px;
    gap: 9px;
  }
}
</style>
