<script setup lang="ts">
import { computed, ref } from 'vue';
import { calculate, rounded } from './arithmetic';
import { interest, curve } from './lab';
import { math, node } from './questions';
import Modal from './Modal.vue';
const props = defineProps<{ topic: string }>();
const emit = defineEmits<{ close: [] }>();
const amount = ref(1000),
  rate = ref(5),
  years = ref(3),
  q = ref(3),
  answer = ref(''),
  show = ref(false);
const finance = computed(() => /复利|时间价值/.test(props.topic));
const target = computed(() =>
  finance.value
    ? interest(amount.value, rate.value, years.value)
    : props.topic === math
      ? String(curve(q.value).slope)
      : String(5000 + amount.value),
);
const line = Array.from({ length: 101 }, (_, i) => i * 2 + ',' + (115 - (i / 10) ** 2 - 5)).join(' ');
const calc = ref('');
const result = computed(() => {
  if (!calc.value) return '';
  try {
    return '约 ' + rounded(calculate(calc.value, true));
  } catch {
    return '只支持数字、百分号、括号和四则运算。不能除以零。';
  }
});
const feedback = computed(() => {
  if (!answer.value.trim()) return '';
  try {
    return rounded(calculate(answer.value, props.topic !== math)) === rounded(calculate(target.value))
      ? '算对了，仅作练习。'
      : '再看一次数值和公式。';
  } catch {
    return '请填数字或简单算式。';
  }
});
</script>
<template>
  <Modal title="动手算一算" @close="emit('close')">
    <div class="stack">
      <small>{{ topic }} · 本机示例，不计入掌握度</small>
      <template v-if="finance || topic === node">
        <label>
          {{ finance ? '本金' : '新增借款' }} {{ amount }} 元
          <input
            type="range"
            min="100"
            max="5000"
            step="100"
            v-model.number="amount"
            @input="
              answer = '';
              show = false;
            "
          />
        </label>
        <template v-if="finance">
          <label>
            年利率 {{ rate }}%
            <input
              type="range"
              min="0"
              max="20"
              v-model.number="rate"
              @input="
                answer = '';
                show = false;
              "
            />
          </label>
          <label>
            年数 {{ years }}
            <input
              type="range"
              min="1"
              max="20"
              v-model.number="years"
              @input="
                answer = '';
                show = false;
              "
            />
          </label>
          <p>每年复利一次，不另存取。期末本息共多少元？</p>
          <small>本金 × (1 + 年利率) 的 {{ years }} 次方。只在最后四舍五入。</small>
        </template>
        <template v-else>
          <p>小城公司原有资产 5000 元，无负债。收到借款后，资产有多少元？</p>
          <table>
            <thead>
              <tr>
                <th>借方</th>
                <th>贷方</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td>银行存款 +{{ amount }}</td>
                <td>短期借款 +{{ amount }}</td>
              </tr>
            </tbody>
          </table>
          <small>借贷平衡，所有者权益仍为 5000 元。假设款项是短期借款且无费用。</small>
        </template>
      </template>
      <template v-if="topic === math">
        <label>
          产量 q = {{ q }}
          <input
            type="range"
            min="0"
            max="10"
            v-model.number="q"
            @input="
              answer = '';
              show = false;
            "
          />
        </label>
        <p>成本 C(q) = q² + 5，现在成本 {{ curve(q).cost }}，切线斜率是多少？</p>
        <svg viewBox="0 0 210 126" role="img" aria-label="横轴为产量，纵轴为成本，虚线是当前切线">
          <path d="M1 0 V115 H205" stroke="currentColor" fill="none" />
          <polyline :points="line" stroke="currentColor" fill="none" stroke-width="2" />
          <line
            x1="0"
            :y1="110 + q * q"
            x2="200"
            :y2="110 + q * q - 20 * q"
            stroke="currentColor"
            stroke-dasharray="4"
          />
          <circle :cx="20 * q" :cy="115 - curve(q).cost" r="4" fill="var(--brand-clay)" />
        </svg>
      </template>
      <template v-if="finance || topic === node || topic === math">
        <label>
          我的结果（核对到两位小数）
          <input class="input" maxlength="96" v-model="answer" />
        </label>
        <small role="status">{{ feedback }}</small>
        <button class="chip" @click="show = !show">{{ show ? '收起结果' : '看看结果' }}</button>
        <strong v-if="show">{{ target }}</strong>
      </template>
      <label>
        核对一个算式
        <input class="input" v-model="calc" placeholder="比如 500 × (1 + 5%)" maxlength="96" />
      </label>
      <small role="status">{{ result }}</small>
    </div>
  </Modal>
</template>
