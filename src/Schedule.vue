<script setup lang="ts">
import { download } from './android';
import { ref, computed, onUnmounted } from 'vue';
import { state as s, change } from './store';
import {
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
function config() {
  draft.value = structuredClone(t.value || defaults());
  title.value = '学期设置';
}
function task(x?: Event) {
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
    alert('课程或周次格式错误');
  }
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
        <button class="text-btn" @click="emit('go')">完整课表 ›</button>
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
            <div class="class-meta">{{ c.r }} · {{ c.t }}</div>
          </div>
        </button>
      </div>
      <button class="empty-box" v-if="!todayList.length" @click="emit('go')">
        {{ t ? '今日暂无排课' : '配置学期与课表 ›' }}
      </button>
      <slot />
    </div>
    <div class="today-col-side">
      <div class="section-head">
        <h2 class="section-title">近期重要事项</h2>
        <button class="text-btn" @click="task()">新建待办</button>
      </div>
      <div class="todo-list">
        <div v-for="e in events" class="todo-row" :class="{ done: e.done }">
          <button
            aria-label="切换完成状态"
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
    <div class="line">
      <button class="chip" @click="config">学期设置</button>
      <button class="chip" @click="task()">考试与待办</button>
      <button v-if="t" class="chip" @click="weekend = !weekend">
        {{ weekend ? '含周六日' : '周一至五' }}
      </button>
    </div>
    <div class="notice-bar" v-if="!t">设置第一周日期和作息后，即可导入课表。</div>
    <template v-else>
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
      <div class="chip-scroll" style="margin-bottom: 14px">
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
      <div class="timetable-card">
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
      <details class="panel">
        <summary>全部排课（含重叠课程）</summary>
        <button class="line" v-for="c in s.courses" @click="show(c)">{{ info(c) }}</button>
      </details>
    </template>
  </template>
  <Modal v-if="title" :title="title" @close="title = ''">
    <form
      v-if="title === '学期设置'"
      class="stack"
      @submit.prevent="
        view = 0;
        commit((x) => {
          x.term = draft;
          if (x.courses.some((c) => c.seg.some((a) => a[1] > draft.weeks))) throw Error();
        });
      "
    >
      <label>
        第一周任一天（周一为首日）
        <input required type="date" class="input" v-model="draft.start" />
      </label>
      <label>
        总周数
        <input required class="input" type="number" min="1" max="53" v-model="draft.weeks" />
      </label>
      <label>
        每节分钟
        <input class="input" type="number" v-model="draft.minutes" />
      </label>
      <details>
        <summary>核对十节作息 · {{ draft.times[0] }} 起</summary>
        <label v-for="(_, i) in draft.times">
          第 {{ i + 1 }} 节
          <input type="time" class="input" v-model="draft.times[i]" />
        </label>
      </details>
      <small>更改学期将移动现有排课日期。</small>
      <button class="btn btn-primary">确认学期</button>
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
        <button
          class="chip"
          @click="commit((x) => (x.courses = x.courses.filter((c) => c.id !== detail!.id)))"
        >
          移除排课
        </button>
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
      <label>
        事项
        <input class="input" required v-model="item.title" />
      </label>
      <label>
        类型
        <select class="select" v-model="item.kind">
          <option>待办</option>
          <option>考试</option>
          <option>日程</option>
        </select>
      </label>
      <label>
        日期（考试日整体保留）
        <input required type="date" class="input" v-model="item.date" />
      </label>
      <template v-if="item.kind !== '待办'">
        <label>
          <input
            type="checkbox"
            :checked="!!item.time"
            @change="item.time = item.time ? undefined : { start: '', end: '' }"
          />
          指定时间（留空按全天）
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
        备注
        <input class="input" v-model="item.note" />
      </label>
      <label>
        学科
        <select class="select" v-model="item.subject">
          <option :value="undefined">无</option>
          <option v-for="a in s.subjects" :value="a.id">{{ a.name }}</option>
        </select>
      </label>
      <button class="btn btn-primary">确认日期并保存</button>
      <button
        type="button"
        v-if="s.events.some((a) => a.id === item!.id)"
        @click="commit((x) => (x.events = x.events.filter((e) => e.id !== item!.id)))"
      >
        删除事项
      </button>
    </form>
    <div class="stack" v-if="title === '课表导入'">
      <small>
        粘贴原版或二版 JSON（仅排课）、原版 tc_events
        数组、教务网格或每行「课程名,星期,起节,节数,周次,教室,教师」。旧备份可能含密钥，请先脱敏。当前第一周
        {{ t?.start }}，演示课程请勿确认。
      </small>
      <textarea
        class="textarea"
        aria-label="课表内容"
        v-model="raw"
        @input="
          preview = [];
          personal = [];
          message = '';
        "
        rows="6"
      />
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
