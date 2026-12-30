<script setup lang="ts">
import { computed, ref, onBeforeUnmount, onMounted, watch } from 'vue';
import { state, change, currentRevision } from './store';
import {
  chat,
  unlock,
  setLocal,
  config,
  locked,
  safeConfig,
  localActive,
  localRoute,
  loopback,
  type Config,
} from './gateway';
import { available, identify, price, chinaDate } from './providers';
const props = defineProps<{ preset?: string; model?: string; guided?: boolean }>();
const emit = defineEmits<{ learn: []; guide: []; busy: [boolean] }>();
const c = ref<Config>({ base: '', model: '', stream: true });
const secret = ref(''),
  status = ref(''),
  connected = ref(false),
  confirmed = ref(false),
  advanced = ref(false);
const req = ref<AbortController>(),
  session = ref(0),
  viaLocal = ref(false),
  launcher = ref(false);
const selected = ref('');
const vendor = computed(() => available.find((p) => p.id === selected.value));
const active = computed(() => {
  void session.value;
  return !!c.value.base && !locked(c.value.base);
});
const today = ref(chinaDate());
const timer = setInterval(() => (today.value = chinaDate()), 30000);
const saved = computed(() => state.value.savedProviders || []);
const target = computed(() => identify(c.value.base));
const localOption = computed(() => localRoute(c.value.base));
const cost = computed(() => price(target.value, c.value.model, today.value));
const endpoint = computed(() => {
  try {
    return new URL(c.value.base).hostname;
  } catch {
    return '';
  }
});
function choose(id: string, model?: string) {
  const p = available.find((x) => x.id === id);
  const old = state.value.provider;
  const match = (v: Config) => (p ? identify(v.base) === p : !identify(v.base));
  const previous = old && match(old) ? old : saved.value.find(match);
  selected.value = id;
  c.value = { ...(previous || { base: p?.base || '', model: p?.models[0] || '', stream: true }) };
  if (model) c.value.model = model;
  advanced.value = !p;
  viaLocal.value = localActive(c.value.base);
  secret.value = '';
}
choose(
  props.preset ??
    (state.value.provider ? (identify(state.value.provider.base)?.id ?? 'custom') : available[0].id),
  props.model,
);
watch(
  () => c.value.base,
  () => {
    secret.value = '';
    viaLocal.value = localActive(c.value.base);
  },
  { flush: 'sync' },
);
watch(
  [c, secret, viaLocal, cost],
  () => {
    confirmed.value = false;
    connected.value = false;
    status.value = '';
  },
  { deep: true, flush: 'sync' },
);
onMounted(async () => {
  if (location.origin === loopback) {
    try {
      launcher.value =
        (
          await fetch('/_study', {
            method: 'HEAD',
            cache: 'no-store',
            credentials: 'omit',
            redirect: 'error',
          })
        ).headers.get('X-Study-Local') === '1';
    } catch {}
  }
});
onBeforeUnmount(() => {
  emit('busy', false);
  clearInterval(timer);
  req.value?.abort();
  secret.value = '';
});
function remove() {
  secret.value = '';
  unlock('', '');
  session.value++;
  connected.value = confirmed.value = false;
  status.value = '已清除本页密钥。如需吊销，请前往厂商密钥管理。';
}
async function submit(test: boolean) {
  if (req.value) return;
  const parsed = config.safeParse(c.value);
  if (!parsed.success) {
    status.value = '请填写模型名和 HTTPS 或本机基址，移除查询参数和凭据。';
    return;
  }
  const draft = parsed.data,
    key = secret.value.trim();
  if (!safeConfig(draft, key) || key.length > 4096 || /[^!-~]/.test(key)) {
    status.value = '请检查密钥，不要把密钥填入地址或模型名。';
    return;
  }
  if (target.value && !key && !active.value) {
    status.value = '请先填写此服务商的 API Key。';
    return;
  }
  today.value = chinaDate();
  if (test && !confirmed.value) {
    status.value = '测试前请确认服务商和费用。';
    return;
  }
  const controller = new AbortController();
  req.value = controller;
  emit('busy', true);
  connected.value = false;
  status.value = test ? '正在测试…' : '正在保存…';
  try {
    let message = '';
    if (test) {
      if (!(await currentRevision()) || controller.signal.aborted) {
        status.value = '已取消';
        return;
      }
      const result = await chat(
        draft,
        [{ role: 'user', content: 'Reply OK' }],
        controller.signal,
        () => {},
        { key: key || undefined, local: viaLocal.value },
      );
      message =
        '已连接 · ' + (result.stream ? '流式' : '普通') + ' · Token ' + (result.tokens ?? '未返回');
    }
    if (controller.signal.aborted) {
      status.value = '已取消';
      return;
    }
    if (
      !(await change((s) => {
        const keep = [...(s.provider ? [s.provider] : []), ...(s.savedProviders || [])];
        const seen = new Set([draft.base]);
        s.savedProviders = keep.filter((x) => {
          if (seen.has(x.base)) return false;
          seen.add(x.base);
          return true;
        });
        s.provider = draft;
      }))
    ) {
      status.value = '保存失败，请刷新后重试';
      return;
    }
    if (controller.signal.aborted) return;
    if (key || locked(draft.base)) unlock(draft.base, key, viaLocal.value);
    else setLocal(draft.base, viaLocal.value);
    session.value++;
    secret.value = '';
    confirmed.value = false;
    status.value =
      (message || '已保存配置') + ' · ' + (locked(draft.base) ? '未使用 Key' : '本页已解锁');
    connected.value = test;
  } catch (e) {
    status.value =
      e instanceof Error && !(e instanceof DOMException) ? e.message : '未能核实本机档案，请刷新重试';
  } finally {
    req.value = undefined;
    emit('busy', false);
  }
}
</script>
<template>
  <div class="panel stack byok">
    <div v-if="!guided" class="line">
      <strong>模型接入</strong>
      <button type="button" class="chip" @click="emit('guide')" :disabled="!!req">
        学生权益与免费模型指南
      </button>
    </div>
    <form class="stack" @submit.prevent="submit(true)" autocomplete="off">
      <fieldset class="stack" :disabled="!!req">
        <label>
          模型服务商
          <select
            class="select"
            aria-label="模型服务商"
            :value="selected"
            @change="choose(($event.target as HTMLSelectElement).value)"
          >
            <option v-for="p in available" :value="p.id">{{ p.name }}</option>
            <option value="custom">自定义 · OpenAI 兼容</option>
          </select>
        </label>
        <div v-if="vendor" class="resources">
          <a :href="vendor.apiKey" target="_blank" rel="noopener noreferrer">创建密钥 ↗</a>
          <a :href="vendor.billing" target="_blank" rel="noopener noreferrer">费用管理 ↗</a>
          <a
            v-if="vendor.spendingControl"
            :href="vendor.spendingControl"
            target="_blank"
            rel="noopener noreferrer"
          >
            用完即停 ↗
          </a>
          <a :href="vendor.guide" target="_blank" rel="noopener noreferrer">官方教程 ↗</a>
        </div>
        <details v-if="vendor">
          <summary>如何获取密钥？</summary>
          <div class="stack">
            <a :href="vendor.registration" target="_blank" rel="noopener noreferrer">
              1 · 登录 {{ vendor.name }} ↗
            </a>
            <a :href="vendor.identity || vendor.guide" target="_blank" rel="noopener noreferrer">
              2 · {{ vendor.steps[0] }} ↗
            </a>
            <a :href="vendor.billing" target="_blank" rel="noopener noreferrer">
              3 · 检查费用与可用额度 ↗
            </a>
            <a :href="vendor.apiKey" target="_blank" rel="noopener noreferrer">
              4 · {{ vendor.steps[1] }} ↗
            </a>
            <small>回到这里粘贴密钥并测试。连接成功后，点「开始学习」选择学科。</small>
          </div>
        </details>
        <label>
          API Key · 访问密钥
          <input
            class="input"
            type="password"
            autocomplete="off"
            spellcheck="false"
            autocapitalize="off"
            v-model="secret"
            :placeholder="
              active
                ? '本页已解锁，输入新密钥可替换'
                : vendor
                  ? '粘贴服务商提供的密钥'
                  : '无需密钥的接口可留空'
            "
          />
        </label>
        <small>仅存本页内存，刷新需重填。页面脚本可读，请在可信设备使用。</small>
        <button
          type="button"
          class="chip"
          v-if="active || (state.provider && !locked(state.provider.base))"
          @click="remove"
        >
          删除本页密钥
        </button>
        <label v-if="vendor">
          推荐模型
          <select class="select" aria-label="推荐模型" v-model="c.model">
            <option v-for="m in vendor.models" :value="m">
              {{ m }} · {{ price(target, m, today) }}
            </option>
            <option v-if="!vendor.models.includes(c.model)" :value="c.model">自定义型号</option>
          </select>
        </label>
        <details :open="advanced" @toggle="advanced = ($event.currentTarget as HTMLDetailsElement).open">
          <summary>高级设置</summary>
          <div class="stack">
            <small>
              使用 OpenAI 兼容接口，自动追加
              /chat/completions。自定义地址会接收密钥和授权资料。切换地址需重新输入密钥。
            </small>
            <label v-if="!vendor && saved.some((x) => !identify(x.base))">
              曾用兼容接口
              <select
                class="select"
                aria-label="曾用兼容接口"
                @change="c = { ...saved[Number(($event.target as HTMLSelectElement).value)] }"
              >
                <option disabled selected>选择已保存的地址</option>
                <template v-for="(x, i) in saved">
                  <option v-if="!identify(x.base)" :value="i">{{ x.base }}</option>
                </template>
              </select>
            </label>
            <label>
              API 基址（含版本路径）
              <input
                type="url"
                class="input"
                required
                v-model.trim="c.base"
                placeholder="https://…/v1"
              />
            </label>
            <label>
              模型名（Model ID）
              <input class="input" required v-model.trim="c.model" maxlength="120" />
            </label>
            <label>
              <input type="checkbox" v-model="c.stream" />
              流式输出
            </label>
            <button type="button" class="chip" @click="submit(false)">保存配置</button>
            <small>仅保存，不发起测试或扣费。</small>
          </div>
        </details>
        <template v-if="localOption">
          <label v-if="launcher">
            <input type="checkbox" v-model="viaLocal" />
            使用本机启动器连接官方接口，解决浏览器跨域限制。密钥和请求会经过本机进程。
          </label>
          <small v-else>浏览器直连可能受限。可用电脑上的小城本机启动包连接该服务。</small>
        </template>
        <small v-if="target">{{ target.warning }}</small>
        <small v-if="vendor && vendor.id !== target?.id">
          你已修改官方地址，请确认密钥与下方实际接收方匹配。
        </small>
        <label class="consent">
          <input type="checkbox" v-model="confirmed" />
          同意向 {{ target?.name || '自定义接口' }}（{{ endpoint || '待填地址' }}）发送一次「Reply
          OK」测试。{{ cost }}，额度耗尽后可能扣费。
        </label>
        <button class="btn btn-primary" :disabled="!confirmed">测试连接并保存</button>
      </fieldset>
      <button type="button" class="chip" v-if="req" @click="req.abort()">取消测试</button>
      <small v-if="status" role="status">{{ status }}</small>
      <button type="button" class="btn btn-primary" v-if="connected" @click="emit('learn')">
        开始学习
      </button>
    </form>
  </div>
</template>
<style scoped>
fieldset {
  padding: 0;
  margin: 0;
  border: 0;
  min-width: 0;
}
a {
  color: var(--primary);
  font-size: 14px;
}
summary {
  font-size: 14px;
  color: var(--primary);
  padding: 8px 0;
}
.consent {
  padding: 12px;
  border-radius: var(--radius-sm);
  background: var(--surface-3);
}
select {
  width: 100%;
  min-width: 0;
  text-overflow: ellipsis;
}
.byok {
  margin: 0;
}
</style>
