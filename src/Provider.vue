<script setup lang="ts">
import { onUnmounted, ref } from 'vue';
import { change, state } from './store';
import { chat, unlock, config, locked } from './gateway';
const c = ref({ ...(state.value.provider || { base: '', model: '', stream: true }) }),
  secret = ref(''),
  status = ref(''),
  req = ref<AbortController>();
onUnmounted(() => req.value?.abort());
async function save() {
  const v = config.safeParse(c.value);
  if (!v.success) {
    status.value = '请输入 HTTPS 或本机地址和模型名，勿在地址中加入密钥';
    return false;
  }
  if (secret.value && JSON.stringify(v.data).includes(secret.value)) {
    status.value = '模型配置不能包含 Key';
    return false;
  }
  if (!(await change((s) => (s.provider = v.data)))) return false;
  unlock(v.data.base, secret.value);
  secret.value = '';
  status.value = '已保存配置 · ' + (locked(v.data.base) ? '未使用 Key' : '本页已解锁');
  return true;
}
async function probe() {
  if (!(await save())) return;
  req.value = new AbortController();
  try {
    const r = await chat(c.value, [{ role: 'user', content: 'Reply OK' }], req.value.signal, () => {});
    status.value = '已连接 · ' + (r.stream ? 'SSE' : 'JSON') + ' · Token ' + (r.tokens ?? '未知');
  } catch (e) {
    status.value = (e as Error).message;
  } finally {
    req.value = undefined;
  }
}
</script>
<template>
  <div>
    <h2 class="settings-group-head">AI 模型 · OpenAI 兼容</h2>
    <form class="panel stack" @submit.prevent="save">
      <small>
        可接 DeepSeek、OpenAI、Gemini、Qwen、GLM
        或自建兼容接口。需服务允许浏览器跨域，模型可能计费。只填信任的服务。
      </small>
      <label>
        API 基址（含版本路径）
        <input type="url" class="input" required v-model.trim="c.base" placeholder="https://…/v1" />
      </label>
      <label>
        模型名
        <input class="input" required v-model.trim="c.model" />
      </label>
      <label>
        API Key · 仅本页内存，留空保存会清除
        <input autocomplete="off" class="input" type="password" v-model="secret" />
      </label>
      <label>
        <input type="checkbox" v-model="c.stream" />
        SSE 流式输出
      </label>
      <small>页面脚本可访问内存。刷新后需重新输入。测试会保存配置并发送 Reply OK。</small>
      <div class="line">
        <button class="btn btn-primary" :disabled="!!req">保存配置</button>
        <button type="button" class="chip" v-if="!req" @click="probe">保存并测试</button>
        <button v-else type="button" @click="req.abort()">取消</button>
      </div>
      <small role="status">{{ status }}</small>
    </form>
  </div>
</template>
