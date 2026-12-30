<script setup lang="ts">
import { download } from './android';
import { ref, computed, onUnmounted, watch } from 'vue';
import { state as s, change } from './store';
import {
  term,
  localDate,
  at,
  weekOf,
  inWeek,
  day,
  bounds,
  clock,
  calendar,
  parse,
  parseEvents,
  defaults,
  weeks,
  type Course,
} from './schedule';
import { ICONS } from './art';
import Modal from './Modal.vue';
import { uuid, type State } from './model';
const props = defineProps<{ today: boolean }>();
const emit = defineEmits(['go']);
const now = ref(localDate()),
  timer = setInterval(() => (now.value = localDate()), 15000);
onUnmounted(() => clearInterval(timer));
const t = computed(() => s.value.term),
  current = computed(() => (t.value ? weekOf(t.value, now.value) : 0)),
  view = ref(0);
const w = computed(() => view.value || Math.max(1, Math.min(current.value, t.value?.weeks || 1)));
const cs = computed(() => s.value.courses.filter((c) => inWeek(c, w.value)).sort((a, b) => a.s - b.s));
const todayList = computed(() =>
  cs.value.filter((c) => current.value === w.value && day(now.value) === c.d),
);
const events = computed(() =>
  [...s.value.events].sort(
    (a, b) =>
      Number(a.done) - Number(b.done) ||
      Number(a.date < now.value) - Number(b.date < now.value) ||
      a.date.localeCompare(b.date),
  ),
);
const title = ref(''),
  draft = ref(defaults()),
  raw = ref(''),
  preview = ref<Course[]>([]),
  edit = ref<Course>(),
  detail = ref<Course>(),
  range = ref(''),
  message = ref(''),
  weekend = ref(true),
  d = ref(1),
  p = ref(1);
type Event = State['events'][number];
const item = ref<Event>(),
  personal = ref<Event[]>([]);
const kinds = ['考试', '待办', '日程'] as const;
const timeDraft = ref<Event['time']>();
function switchKind(kind: Event['kind']) {
  const x = item.value!;
  if (x.kind === kind) return;
  if (kind === '待办') {
    timeDraft.value = x.time;
    delete x.time;
  } else if (x.kind === '待办') x.time = timeDraft.value;
  x.kind = kind;
}
const changed = ref(false),
  issue = ref('');
const monday = computed(() => (draft.value.start ? at(draft.value, 1, 1) : ''));
const shift = computed(() => {
  const old = t.value;
  if (!old || !term.safeParse(draft.value).success || !s.value.courses.length) return [];
  return s.value.courses.flatMap((c) => {
    const w = Array.from({ length: old.weeks }, (_, i) => i + 1).find((w) => inWeek(c, w));
    if (!w) return [];
    const show = (x: typeof old) => at(x, w, c.d) + ' ' + bounds(x, c).map(clock).join('–');
    return show(old) === show(draft.value)
      ? []
      : [c.n + ' · 首次上课 ' + show(old) + ' → ' + show(draft.value)];
  });
});
const outside = computed(() =>
  s.value.courses.filter((c) => c.seg.some((a) => a[1] > draft.value.weeks)),
);
watch(
  draft,
  () => {
    changed.value = false;
    issue.value = '';
  },
  { deep: true },
);
function saveTerm() {
  if (!term.safeParse(draft.value).success) {
    issue.value = '请展开上课时间表，检查是否漏填、重叠或跨到第二天。';
    return;
  }
  if (outside.value.length || (shift.value.length && !changed.value)) return;
  view.value = 0;
  commit((x) => (x.term = draft.value));
}
function config() {
  draft.value = structuredClone(t.value || defaults());
  title.value = '学期设置';
}
function task(x?: Event) {
  timeDraft.value = undefined;
  item.value = x ? { ...x } : { id: uuid(), date: now.value, kind: '待办', title: '', done: false };
  title.value = '考试与待办';
}
function create(x?: Course) {
  if (!t.value) return config();
  edit.value = x
    ? { ...x }
    : { id: uuid(), n: '', s: 1, d: 1, l: 2, r: '', t: '', parity: '全', seg: [] };
  range.value = x ? weeks(x) : '1-' + t.value.weeks;
  title.value = '课程编辑';
}
defineExpose({ quick: () => (props.today ? task() : create()) });
async function commit(fn: (x: State) => void) {
  if (await change(fn)) title.value = '';
}
async function appendRows() {
  const rows = preview.value,
    added = personal.value;
  if (
    await change((x) => {
      x.courses.push(...rows);
      x.events.push(...added);
    })
  ) {
    title.value = '';
    raw.value = '';
    preview.value = [];
    personal.value = [];
    message.value = '';
  }
}
function exportICS() {
  download(
    '课程.ics',
    new Blob([calendar(t.value!, s.value.courses, s.value.events)], { type: 'text/calendar' }),
  );
}
function read() {
  try {
    personal.value = [];
    preview.value = [];
    if (raw.value.trim().startsWith('[')) {
      const key = (e: Event) => JSON.stringify([e.title, e.kind, e.date, e.note, e.time]);
      const seen = new Set(s.value.events.map(key));
      const migrated = parseEvents(raw.value, t.value!);
      personal.value = migrated.filter((x) => {
        if (seen.has(key(x))) return false;
        seen.add(key(x));
        return true;
      });
      message.value =
        '个人事项 · 已跳过重复 ' +
        (migrated.length - personal.value.length) +
        ' 条。按当前学期换算，请确认日期及时间。';
      return;
    }
    const rows = parse(raw.value);
    const same = (a: Course, b: Course) =>
      a.n === b.n &&
      a.s === b.s &&
      a.d === b.d &&
      a.l === b.l &&
      a.r === b.r &&
      a.t === b.t &&
      weeks(a) === weeks(b);
    if (rows.some((x) => x.seg.some(([, end]) => end > t.value!.weeks))) throw Error();
    preview.value = rows.filter(
      (x, i) => ![...s.value.courses, ...rows.slice(0, i)].some((c) => same(c, x)),
    );
    message.value =
      '已跳过重复 ' + (rows.length - preview.value.length) + ' 条。请核对周次和学期，仅追加确认的课程。';
  } catch {
    preview.value = [];
    message.value = '整批未导入，请检查列、周次和节次是否在学期内。';
  }
}
function save() {
  const c = edit.value!;
  try {
    const row = parse([c.n, c.d, c.s, c.l, range.value, c.r, c.t].join('\t'))[0];
    if (row.seg.some(([, b]) => b > t.value!.weeks)) throw Error();
    commit((x) => {
      x.courses = x.courses.filter((v) => v.id !== c.id);
      x.courses.push({ ...row, id: c.id, subject: c.subject });
    });
  } catch {
    alert('请检查课程名称、起节和周次。每次课应在第 1 至 10 节内，周次不能超过学期周数。');
  }
}
function removeCourse() {
  if (confirm('从课表移除这门课的全部周次？'))
    commit((x) => (x.courses = x.courses.filter((c) => c.id !== detail.value!.id)));
}
function removeEvent() {
  if (confirm('删除这条事项？与考试关联的计划可能不再显示。'))
    commit((x) => (x.events = x.events.filter((e) => e.id !== item.value!.id)));
}
function show(c: Course) {
  detail.value = c;
  title.value = '课程详情';
}
function info(c: Course) {
  return [
    c.n,
    '周' + '一二三四五六日'[c.d - 1],
    c.s + '–' + (c.s + c.l - 1) + '节',
    weeks(c) + '周',
    c.r,
    c.t,
  ].join(' ');
}
const occupied = (room: string) =>
  cs.value.some((c) => c.d === d.value && c.r === room && c.s <= p.value && c.s + c.l > p.value);
</script>
<template>
  <div v-if="today" class="today-layout">
    <div class="today-col-main">
      <div class="section-head">
        <h2 class="section-title">今日课程</h2>
        <button v-if="t" class="text-btn" @click="emit('go')">完整课表 ›</button>
      </div>
      <div class="today-class-list">
        <button class="today-class-item" v-for="(c, i) in todayList" @click="show(c)">
          <div class="class-bar" :style="{ background: 'var(--c' + ((i % 6) + 1) + '-bar)' }" />
          <div class="class-time-col">
            <div v-for="(m, k) in bounds(t!, c)" :class="k ? 'class-time-end' : 'class-time-start'">
              {{ clock(m) }}
            </div>
          </div>
          <div class="class-info-col">
            <div class="class-name">{{ c.n }}</div>
            <div class="class-meta">{{ [c.r, c.t].filter(Boolean).join(' · ') }}</div>
          </div>
        </button>
      </div>
      <button class="empty-box" v-if="!todayList.length && !t" @click="emit('go')">
        导入我的课表 ›
      </button>
      <div class="empty-box" v-else-if="!todayList.length">今日暂无排课</div>
      <slot />
    </div>
    <div class="today-col-side">
      <div class="section-head">
        <h2 class="section-title">近期重要事项</h2>
        <button class="text-btn" @click="task()">添加事项</button>
      </div>
      <div class="todo-list">
        <div v-for="e in events" class="todo-row" :class="{ done: e.done }">
          <button
            :aria-label="(e.done ? '标为未完成' : '标为已完成') + ' · ' + e.title"
            :aria-pressed="e.done"
            class="check-circle"
            :class="{ checked: e.done }"
            @click="
              change((x) => {
                x.events.find((a) => a.id === e.id)!.done = !e.done;
              })
            "
            v-html="e.done ? ICONS.check : ''"
          />
          <button class="todo-main" @click="task(e)">
            <div class="todo-title">{{ e.title }}</div>
            <small>
              {{ e.kind }} · {{ e.date }} {{ e.time ? e.time.start + '–' + e.time.end : '' }}
              {{ e.done ? '已完成' : e.date < now ? '已过期' : '' }}
            </small>
          </button>
        </div>
      </div>
      <div class="empty-box" v-if="!events.length">暂无待办或考试</div>
    </div>
  </div>
  <template v-else>
    <div class="setup-guide" v-if="!t">
      <div class="setup-guide-head">
        <span class="setup-guide-icon" aria-hidden="true" v-html="ICONS.calendar" />
        <div>
          <h2>先把学期和课表建起来</h2>
          <p>设置第一周，就能导入课表或手动添加课程。课程会按周显示在这里。</p>
        </div>
      </div>
      <div class="line">
        <button class="btn btn-primary" @click="config">学期设置</button>
        <button class="btn btn-tonal" @click="task()">考试与待办</button>
      </div>
    </div>
    <template v-else>
      <div class="line">
        <button class="chip" @click="config">学期设置</button>
        <button class="chip" @click="task()">考试与待办</button>
        <button class="chip" @click="weekend = !weekend">
          {{ weekend ? '含周六日' : '周一至五' }}
        </button>
      </div>
      <div class="week-switcher">
        <button
          aria-label="上一周"
          class="icon-btn"
          :disabled="w <= 1"
          @click="view = w - 1"
          v-html="ICONS.prev"
        />
        <button class="week-center" @click="view = 0">
          <div class="week-label">
            第 {{ w }} 周
            <span class="pill pill-primary">{{ w % 2 ? '单' : '双' }}周</span>
          </div>
          <div class="week-dates">
            {{ at(t, w, 1) }} – {{ at(t, w, 7) }} · {{ w === current ? '本周' : '定位本周' }}
          </div>
        </button>
        <button
          aria-label="下一周"
          class="icon-btn"
          :disabled="w >= t.weeks"
          @click="view = w + 1"
          v-html="ICONS.next"
        />
      </div>
      <div class="setup-guide" v-if="!s.courses.length">
        <div class="setup-guide-head">
          <span class="setup-guide-icon" aria-hidden="true" v-html="ICONS.book" />
          <div>
            <h2>还没有课程</h2>
            <p>粘贴教务系统的课表一次导入，或先手动添加一门课。课程会按周显示在课表里。</p>
          </div>
        </div>
        <div class="line">
          <button class="btn btn-primary" @click="title = '课表导入'">课表导入</button>
          <button class="btn btn-tonal" @click="create()">添加课程</button>
        </div>
      </div>
      <div class="chip-scroll" style="margin-bottom: 16px" v-else>
        <button class="chip" @click="title = '课表导入'">课表导入</button>
        <button class="chip" @click="title = '空教室查询'">空教室查询</button>
        <button class="chip" @click="create()">添加课程</button>
        <button
          class="chip"
          :disabled="!s.courses.length && !s.events.some((e) => !e.done && e.kind !== '待办')"
          @click="exportICS()"
        >
          导出日历
        </button>
      </div>
      <div class="timetable-card" v-if="s.courses.length">
        <div class="timetable-grid" :class="{ 'show-weekend': weekend }">
          <div />
          <div
            class="tt-day-head"
            v-for="i in weekend ? 7 : 5"
            :class="{ 'is-today': at(t, w, i) === now }"
          >
            <div class="tt-day-name">周{{ '一二三四五六日'[i - 1] }}</div>
            <div class="tt-day-num">{{ at(t, w, i).slice(-2) }}日</div>
          </div>
        </div>
        <div class="tt-body" :class="{ 'show-weekend': weekend }">
          <template v-for="(time, j) in t.times">
            <div class="tt-time-cell" :style="{ gridColumn: 1, gridRow: j + 1 }">
              <strong>{{ j + 1 }}</strong>
              <span>{{ time }}</span>
            </div>
            <div
              class="tt-slot-bg"
              v-for="i in weekend ? 7 : 5"
              :style="{ gridColumn: i + 1, gridRow: j + 1 }"
            />
          </template>
          <button
            class="tt-course"
            v-for="(c, i) in cs.filter((c) => weekend || c.d <= 5)"
            :class="'cc-' + ((i % 6) + 1)"
            :style="{ gridColumn: c.d + 1, gridRow: c.s + ' / span ' + c.l }"
            @click="show(c)"
          >
            <div class="tt-course-name">{{ c.n }}</div>
            <div class="tt-course-room">{{ c.r }}</div>
          </button>
        </div>
      </div>
      <details class="panel" v-if="s.courses.length">
        <summary>全部排课（含重叠课程）</summary>
        <button class="line" v-for="c in s.courses" @click="show(c)">{{ info(c) }}</button>
      </details>
    </template>
  </template>
  <Modal
    v-if="title"
    :key="title"
    :protect="!['课程详情', '空教室查询'].includes(title)"
    :title="title === '学期设置' && !t ? '设置新学期' : title"
    @close="title = ''"
  >
    <form v-if="title === '学期设置'" class="stack" @submit.prevent="saveTerm">
      <small>填好第一周，之后就能按周次显示你添加的课程。</small>
      <label>
        第一周开始日期
        <input required type="date" class="input" v-model="draft.start" />
      </label>
      <small aria-live="polite">
        {{ monday ? '第一周从周一 ' + monday + ' 开始。' : '选开学第一周的任意一天，自动算出周一。' }}
      </small>
      <div class="form-row-2">
        <label>
          学期周数
          <input required class="input" type="number" min="1" max="53" v-model="draft.weeks" />
        </label>
        <label>
          每节课（分钟）
          <input required class="input" type="number" min="1" max="120" v-model="draft.minutes" />
        </label>
      </div>
      <details class="time-list">
        <summary>上课时间表 · {{ draft.times[0] }} 起</summary>
        <div class="form-row-2">
          <label v-for="(_, i) in draft.times">
            第 {{ i + 1 }} 节
            <input type="time" class="input" v-model="draft.times[i]" />
          </label>
        </div>
      </details>
      <small v-if="!t">默认 10 节是示例，请按学校作息核对。</small>
      <small role="alert" v-if="outside.length">
        有课程超出新学期，请先修改周次或增加周数。{{ outside.map((c) => c.n).join('、') }}
      </small>
      <template v-else-if="shift.length">
        <strong>以下 {{ shift.length }} 门课的日期或时间会变化</strong>
        <small v-for="line in shift">{{ line }}</small>
        <label>
          <input type="checkbox" required v-model="changed" />
          已核对，同意移动这些课程。考试和计划日期不变。
        </label>
      </template>
      <small v-if="issue" role="alert">{{ issue }}</small>
      <button :disabled="!!outside.length || (!!shift.length && !changed)" class="btn btn-primary">
        保存学期设置
      </button>
    </form>
    <form v-if="title === '课程编辑' && edit" class="stack" @submit.prevent="save">
      <label>
        课程名
        <input required class="input" v-model="edit.n" />
      </label>
      <label>
        教师
        <input class="input" v-model="edit.t" />
      </label>
      <label>
        教室
        <input class="input" v-model="edit.r" />
      </label>
      <div class="line">
        <label>
          星期
          <input class="input" type="number" min="1" max="7" v-model="edit.d" />
        </label>
        <label>
          起节
          <input class="input" type="number" min="1" max="10" v-model="edit.s" />
        </label>
        <label>
          节数
          <input class="input" type="number" min="1" max="10" v-model="edit.l" />
        </label>
      </div>
      <label>
        周次（如 1-5,8-16单）
        <input class="input" v-model="range" />
      </label>
      <label>
        关联学科
        <select class="select" v-model="edit.subject">
          <option :value="undefined">无</option>
          <option v-for="a in s.subjects" :value="a.id">{{ a.name }}</option>
        </select>
      </label>
      <button class="btn btn-primary">保存课程</button>
    </form>
    <template v-if="title === '课程详情' && detail">
      <p>{{ info(detail) }}</p>
      <div class="line">
        <button class="chip" @click="create(detail)">编辑</button>
        <button class="chip" @click="removeCourse">移除排课</button>
      </div>
    </template>
    <form
      class="stack"
      v-if="title === '考试与待办' && item"
      @submit.prevent="
        commit((x) => {
          x.events = x.events.filter((e) => e.id !== item!.id);
          x.events.push(item!);
        })
      "
    >
      <div role="group" aria-label="事项类型" class="segment">
        <button
          v-for="kind in kinds"
          type="button"
          :aria-pressed="item.kind === kind"
          @click="switchKind(kind)"
        >
          {{ kind }}
        </button>
      </div>
      <label>
        {{ item.kind === '考试' ? '考试科目' : item.kind === '待办' ? '待办事项' : '日程名称' }}
        <input
          class="input"
          maxlength="250"
          required
          v-model="item.title"
          :placeholder="item.kind === '考试' ? '例如，会计学原理' : '写下要做的事'"
        />
      </label>
      <label>
        {{ item.kind === '待办' ? '截止日期' : item.kind + '日期' }}
        <input required type="date" class="input" v-model="item.date" />
      </label>
      <template v-if="item.kind !== '待办'">
        <label>
          <input
            type="checkbox"
            :checked="!!item.time"
            @change="item.time = item.time ? undefined : { start: '', end: '' }"
          />
          {{ item.kind }}时间（选填）
        </label>
        <div class="line" v-if="item.time">
          <label>
            开始
            <input type="time" class="input" required v-model="item.time.start" />
          </label>
          <label>
            结束
            <input type="time" class="input" required v-model="item.time.end" />
          </label>
        </div>
      </template>
      <label>
        {{ item.kind === '考试' ? '考场或备注（选填）' : '备注（选填）' }}
        <input class="input" v-model="item.note" />
      </label>
      <label>
        关联学科（选填）
        <select class="select" v-model="item.subject">
          <option :value="undefined">无</option>
          <option v-for="a in s.subjects" :value="a.id">{{ a.name }}</option>
        </select>
      </label>
      <small v-if="item.kind === '考试'">
        关联学科后可以安排考前复习。考试当天不推荐新计划，不会改动已有安排。
      </small>
      <small
        v-if="item.time && item.time.start && item.time.end && item.time.start >= item.time.end"
        role="alert"
      >
        结束时间应晚于开始时间。
      </small>
      <button :disabled="!!item.time && item.time.start >= item.time.end" class="btn btn-primary">
        确认日期并保存
      </button>
      <button
        type="button"
        v-if="s.events.some((a) => a.id === item!.id)"
        class="text-btn"
        @click="removeEvent"
      >
        删除事项
      </button>
    </form>
    <div class="stack" v-if="title === '课表导入'">
      <small>
        从教务系统复制课表网格，或每行填一门课。顺序为课程名、星期、起节、节数、周次、教室、教师，用英文逗号分开。先预览，确认后才会保存。
      </small>
      <textarea
        class="textarea"
        placeholder="例如，经济数学,一,1,2,1-8,教学楼 A302,张老师"
        aria-label="课表内容"
        v-model="raw"
        @input="
          preview = [];
          personal = [];
          message = '';
        "
        rows="6"
      />
      <details>
        <summary>从旧版小城迁移</summary>
        <small>
          支持原版或二版 JSON 排课、原版 tc_events 数组。请先移除密钥和演示数据，再按第一周
          {{ t?.start }} 核对。
        </small>
      </details>
      <button class="chip" @click="read">预览</button>
      <p role="status">{{ message }}</p>
      <label v-for="c in preview">{{ info(c) }}</label>
      <p v-for="e in personal">
        {{ e.date }} {{ e.time ? e.time.start + '–' + e.time.end : '全天' }} · {{ e.title }} ·
        {{ e.note }}
      </p>
      <button v-if="preview.length || personal.length" class="btn btn-primary" @click="appendRows()">
        确认追加
      </button>
    </div>
    <div class="stack" v-if="title === '空教室查询'">
      <small>仅本机课表第 {{ w }} 周，未排课不代表空闲。未收录其他班级和临时借用。</small>
      <label>
        星期
        <input type="number" min="1" max="7" class="input" v-model="d" />
      </label>
      <label>
        节次
        <input type="number" min="1" max="10" class="input" v-model="p" />
      </label>
      <p v-for="r in new Set(s.courses.map((c) => c.r).filter(Boolean))">
        {{ r }} · {{ occupied(r) ? '已排课' : '占用未知' }}
      </p>
      <small v-if="!s.courses.some((c) => c.r)">无教室数据</small>
    </div>
  </Modal>
</template>
