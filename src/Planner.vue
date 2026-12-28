<script setup lang="ts">
import { ref, computed, watch, onUnmounted } from 'vue';
import { validPlan, free, suggest, type Plan } from './planning';
import { localDate, min, clock } from './schedule';
import { state as s, change } from './store';
import { focus } from './harness';
const subject = ref(''),
  date = ref(localDate()),
  from = ref(''),
  to = ref(''),
  minutes = ref(30),
  proposal = ref<Plan>(),
  error = ref('');
const now = ref(new Date()),
  timer = setInterval(() => (now.value = new Date()), 15000);
onUnmounted(() => clearInterval(timer));
const today = computed(() => localDate(now.value));
const choices = computed(() =>
  s.value.profiles.filter((p) => focus(p) && p.mode !== '快速答疑' && p.phase !== '已停止'),
);
const live = computed(() =>
  s.value.plans
    .filter(
      (x) =>
        x.date >= today.value &&
        validPlan(s.value, x) &&
        (x.date !== today.value || min(x.end) > now.value.getHours() * 60 + now.value.getMinutes()),
    )
    .sort((a, b) => (a.date + a.start).localeCompare(b.date + b.start)),
);
const windows = computed(() =>
  date.value && from.value && to.value
    ? free(s.value, date.value, min(from.value), min(to.value)).map(
        ([a, b]) => clock(a) + '–' + clock(b),
      )
    : [],
);
function conflict(a: Plan) {
  return !free(s.value, a.date, min(a.start), min(a.end), a.id).some(
    ([l, r]) => r - l === min(a.end) - min(a.start),
  );
}
watch([subject, date, from, to, minutes, s], () => {
  proposal.value = undefined;
  error.value = '';
});
function propose() {
  proposal.value = suggest(s.value, subject.value, date.value, from.value, to.value, minutes.value);
  error.value = proposal.value ? '' : '无可用方案，请核对学期、时间、范围和已确认考试。';
}
async function accept() {
  const row = proposal.value!;
  await change((d) => {
    const check = suggest(d, subject.value, date.value, from.value, to.value, minutes.value);
    if (
      !check ||
      check.start !== row.start ||
      check.end !== row.end ||
      check.scope !== row.scope ||
      check.exam !== row.exam
    )
      throw Error();
    d.plans.push(check);
  });
}
</script>
<template>
  <div class="section-head"><h2 class="section-title">学习计划</h2></div>
  <div class="panel" v-for="a in live">
    {{ a.task }}
    <div class="line">
      <small>{{ a.date }} · {{ a.start }}–{{ a.end }}</small>
      <strong v-if="conflict(a)">时间冲突，请重排</strong>
      <button class="text-btn" @click="change((d) => (d.plans = d.plans.filter((x) => x.id !== a.id)))">
        取消计划
      </button>
    </div>
  </div>
  <details class="panel">
    <summary>查找空档与安排学习</summary>
    <form class="stack" @submit.prevent="propose">
      <small>
        请填实际可用时间。按课表、全天日程和已确认计划扣除占用。应试需先添加关联考试，考试日整天保留。
      </small>
      <label>
        日期
        <input class="input" :min="today" required type="date" v-model="date" />
      </label>
      <div class="line">
        <label>
          从
          <input class="input" type="time" required v-model="from" />
        </label>
        <label>
          到
          <input class="input" type="time" required v-model="to" />
        </label>
      </div>
      <small v-if="from && to">课表空档 · {{ windows.join('、') || '无或未设学期' }}</small>
      <label>
        已确认范围的学科
        <select required class="select" v-model="subject">
          <option value="">请先在学习页确认范围</option>
          <option v-for="p in choices" :value="p.subject">
            {{ s.subjects.find((x) => x.id === p.subject)?.name }} · {{ focus(p)?.node }}
          </option>
        </select>
      </label>
      <label>
        需要分钟
        <input type="number" min="1" max="600" class="input" v-model="minutes" />
      </label>
      <button class="chip">给出建议</button>
      <small role="status">{{ error }}</small>
    </form>
    <div class="line" v-if="proposal">
      {{ proposal.task }} · {{ proposal.start }}–{{ proposal.end }}
      <button class="chip active" @click="accept">确认安排</button>
      <button class="chip" @click="proposal = undefined">拒绝</button>
    </div>
  </details>
</template>
