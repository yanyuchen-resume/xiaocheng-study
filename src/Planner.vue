<script setup lang="ts">
import { ref, computed, watch, onUnmounted } from 'vue';
import { validPlan, free, suggest, type Plan } from './planning';
import { localDate, min, clock } from './schedule';
import { state as s, change } from './store';
import { focus } from './harness';
const emit = defineEmits<{ start: [id: string]; learn: []; schedule: [] }>();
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
  s.value.profiles.filter(
    (p) => focus(p) && focus(p)?.level !== '暂缓' && p.mode !== '快速答疑' && p.phase !== '已停止',
  ),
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
watch(
  choices,
  (rows) => {
    if (!rows.some((x) => x.subject === subject.value))
      subject.value = rows.length === 1 ? rows[0].subject : '';
  },
  { immediate: true },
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
  error.value = proposal.value
    ? ''
    : !s.value.term
      ? '先到课表设置学期。'
      : from.value >= to.value
        ? '结束时间需要晚于开始时间。'
        : s.value.profiles.find((x) => x.subject === subject.value)?.mode === '期末应试'
          ? '请关联未来的考试，选择考试前有空的日期和时间。'
          : '这段时间不够，请缩短时长或换一个学期内的时段。';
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
function cancel(a: Plan) {
  if (confirm('取消这次计划？学习记录会保留。'))
    change((d) => (d.plans = d.plans.filter((x) => x.id !== a.id)));
}
</script>
<template>
  <div class="section-head"><h2 class="section-title">学习计划</h2></div>
  <div class="panel suggestion stack" v-for="a in live" :key="a.id">
    <strong>
      {{ s.subjects.find((x) => x.id === a.subject)?.name }} · {{ min(a.end) - min(a.start) }} 分钟
    </strong>
    <small>
      {{
        a.exam
          ? '为 ' + s.events.find((x) => x.id === a.exam)?.date + ' 的考试做准备'
          : '根据你确认的学习目标与可用时间安排'
      }}
    </small>
    {{ a.task }}
    <div class="line">
      <small>{{ a.date }} · {{ a.start }}–{{ a.end }}</small>
      <strong v-if="conflict(a)">时间冲突，请重排</strong>
      <button class="text-btn" @click="cancel(a)">取消计划</button>
    </div>
    <button class="btn btn-primary" @click="emit('start', a.subject)">开始学习</button>
  </div>
  <div v-if="!choices.length || !s.term" class="panel stack">
    <small>
      {{
        !choices.length ? '选一门课，告诉我今天想学什么。' : '先填好学期，安排学习时就能避开上课时间。'
      }}
    </small>
    <button class="btn btn-tonal" @click="!choices.length ? emit('learn') : emit('schedule')">
      {{ !choices.length ? '去选一门课' : '设置学期' }}
    </button>
  </div>
  <details class="panel" v-else>
    <summary>安排今天的学习</summary>
    <form class="stack" @submit.prevent="propose">
      <small>
        选一段你有空的时间。我们会避开课程、日程、考试日和已有计划。准备考试时，请先添加考试并关联学科。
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
        想学哪门课
        <select required class="select" v-model="subject">
          <option value="">选择学科</option>
          <option v-for="p in choices" :value="p.subject">
            {{ s.subjects.find((x) => x.id === p.subject)?.name }} · {{ focus(p)?.node }}
          </option>
        </select>
      </label>
      <label>
        学习时长（分钟）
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
