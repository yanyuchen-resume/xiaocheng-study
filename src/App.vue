<script setup lang="ts">
import { motion } from './motion';
import { updateReady } from './updates';
import { weekOf, localDate } from './schedule';
import Data from './Data.vue';
import Planner from './Planner.vue';
import { focus } from './harness';
import Tutor from './Tutor.vue';
import Exam from './Exam.vue';
import Provider from './Provider.vue';
import Guide from './Guide.vue';
import Library from './Library.vue';
import { indexKey } from './library';
import Schedule from './Schedule.vue';
import { computed, ref, watchEffect, watch, onUnmounted, nextTick } from 'vue';
import { state as s, change, stale } from './store';
import { ICONS, getCoverSvg } from './art';
import { uuid, motifs, type Subject } from './model';
import Modal from './Modal.vue';
const termLabel = computed(() => {
  const t = s.value.term;
  if (!t) return '尚未设置学期';
  const w = weekOf(t, localDate(now.value));
  return w < 1 || w > t.weeks ? '学期外' : '第 ' + w + ' 周';
});
const citation = ref('');
const tasks = ref(false);
const inChat = computed(() => !!sub.value && !tasks.value);
function showTasks(value: boolean) {
  tasks.value = value;
  nextTick(() => window.scrollTo(0, 0));
}
function cite(text: string) {
  citation.value = text;
  tutor.value?.openChat();
}
const schedule = ref<InstanceType<typeof Schedule>>();
const entries = [
  {
    title: '模型服务',
    icon: 'spark',
    badge: 'key',
    color: 'ai',
    label: '连接 AI 模型',
    desc: '选择服务商，粘贴访问密钥',
  },
  {
    title: '数据管理',
    icon: 'storage',
    badge: 'download',
    color: 'data',
    label: '备份与恢复',
    desc: '本地文件 · 数据清理',
  },
] as const;
const tab = ref('today'),
  query = ref(''),
  filter = ref('全部'),
  sort = ref('最近'),
  active = ref(''),
  edit = ref<Subject>();
function firstVisit() {
  if (s.value.rev || s.value.provider || s.value.paper) return false;
  try {
    return localStorage.getItem('xc-guide-v1') !== 'seen';
  } catch {
    return true;
  }
}
const guide = ref<'home' | 'student' | null>(firstVisit() ? 'home' : null);
const providerBusy = ref(false);
function windowToTop() {
  nextTick(() => window.scrollTo(0, 0));
}
function openStudentGuide() {
  guide.value = 'student';
  window.scrollTo(0, 0);
}
function leaveGuide(learn = false) {
  try {
    localStorage.setItem('xc-guide-v1', 'seen');
  } catch {
    /* IndexedDB still works without a preference */
  }
  const fromStudents = guide.value === 'student';
  guide.value = null;
  if (learn && !sub.value) go('study');
  else if (fromStudents) nextTick(() => document.getElementById('student-benefits')?.focus());
  window.scrollTo(0, 0);
}
const now = ref(new Date()),
  tick = setInterval(() => (now.value = new Date()), 15000);
onUnmounted(() => clearInterval(tick));
const greeting = computed(() => {
  const h = now.value.getHours();
  return h < 6 ? '夜深了' : h < 11 ? '早上好' : h < 14 ? '中午好' : h < 18 ? '下午好' : '晚上好';
});
const titles = computed<Record<string, string>>(() => ({
  today: greeting.value,
  schedule: '课表',
  study: '学习',
  settings: '设置',
}));
const sub = computed(() => s.value.subjects.find((x) => x.id === active.value));
const list = computed(() =>
  s.value.subjects
    .filter(
      (x) => x.name.includes(query.value) && (filter.value === '全部' || filter.value === x.category),
    )
    .sort((a, b) => (sort.value === '最近' ? b.recent - a.recent : a.name.localeCompare(b.name, 'zh'))),
);
const media = matchMedia('(prefers-color-scheme: dark)'),
  dark = ref(media.matches);
media.onchange = (e) => (dark.value = e.matches);
watchEffect(() =>
  Object.assign(document.documentElement.dataset, {
    theme: s.value.theme === 'system' ? (dark.value ? 'dark' : 'light') : s.value.theme,
    accent: s.value.accent,
  }),
);
watch(
  () => s.value.paper,
  (next, old) => {
    if (!next && old) {
      go('study', old.subject);
      nextTick(() => tutor.value?.resume(true));
    }
  },
);
const last = computed(
  () =>
    [...s.value.subjects]
      .filter((x) => s.value.profiles.some((p) => p.subject === x.id))
      .sort((a, b) => b.recent - a.recent)[0],
);
const lastProfile = computed(() => s.value.profiles.find((p) => p.subject === last.value?.id));
function reload() {
  location.reload();
}
function darkTheme() {
  return document.documentElement.dataset.theme === 'dark';
}
function toggleTheme() {
  change((d) => (d.theme = darkTheme() ? 'light' : 'dark'));
}
const tabs = ['today', 'schedule', 'study', 'settings'];
const direction = ref(1);
const offsets = new Map<string, number>();
function go(t: string, id = '') {
  const from = tab.value;
  const origin = active.value || from;
  const target = id || t;
  if (origin === target) {
    window.scrollTo(0, 0);
    return;
  }
  offsets.set(origin, window.scrollY);
  direction.value = t === from ? (id ? 1 : -1) : tabs.indexOf(t) > tabs.indexOf(from) ? 1 : -1;
  citation.value = '';
  tasks.value = false;
  tab.value = t;
  active.value = id;
  nextTick(() => {
    if (target === (active.value || tab.value)) window.scrollTo(0, id ? 0 : offsets.get(target) || 0);
  });
}
function retire(node: Element) {
  node.setAttribute('inert', '');
  node.setAttribute('aria-hidden', 'true');
}
function back(e: Event) {
  if (guide.value || s.value.paper || stale.value) return;
  if (active.value) {
    if (tasks.value && tutor.value?.openChat()) {
      e.preventDefault();
      return;
    }
    go('study');
    e.preventDefault();
  } else if (tab.value !== 'today') {
    go('today');
    e.preventDefault();
  }
}
window.addEventListener('study-back', back);
onUnmounted(() => window.removeEventListener('study-back', back));
function add() {
  edit.value = { id: uuid(), name: '', category: '其他', cover: 0, recent: 0 };
}
const picker = ref<InstanceType<typeof Library>>();
const tutor = ref<InstanceType<typeof Tutor>>();
function resume(id: string) {
  openSubject(id);
  nextTick(() => tutor.value?.resume());
}
const action = computed(
  () =>
    ({
      today: '添加考试或待办',
      schedule: s.value.term ? '添加课程' : '设置新学期',
      settings: '切换深浅色',
      study: sub.value ? '添加教材或复习资料' : '添加学科',
    })[tab.value],
);
function openSubject(id: string) {
  go('study', id);
  change((d) => (d.subjects.find((a) => a.id === id)!.recent = Date.now()));
}
function quick() {
  if (sub.value) return picker.value?.pick();
  if (schedule.value) return schedule.value.quick();
  if (tab.value === 'settings')
    return void change(
      (d) => (d.theme = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark'),
    );
  add();
}
async function save() {
  const x = { ...edit.value! };
  if (
    await change((d) => {
      const old = d.subjects.find((a) => a.id === x.id);
      if (old) Object.assign(old, x);
      else d.subjects.push(x);
    })
  ) {
    edit.value = undefined;
    filter.value = '全部';
    query.value = '';
    tab.value = 'study';
  }
}
async function remove() {
  const id = active.value;
  const files = new Map(
    s.value.books
      .filter((b) => b.subject === id)
      .flatMap((b) => [b.id, indexKey(b.id)])
      .map((k) => [k, null] as const),
  );
  if (
    confirm('删除该学科及全部关联资料和学习历史？') &&
    (await change((d) => {
      for (const a of [...d.events, ...d.courses]) if (a.subject === id) delete a.subject;
      d.plans = d.plans.filter((x) => x.subject !== id);
      d.profiles = d.profiles.filter((x) => x.subject !== id);
      d.books = d.books.filter((x) => x.subject !== id);
      d.subjects = d.subjects.filter((x) => x.id !== id);
    }, files))
  )
    active.value = '';
}
</script>
<template>
  <main class="app-shell" v-if="stale">
    <div class="panel stack" role="alert">
      另一窗口已更新档案。当前视图已锁定，请重新读取以免覆盖进度。
      <button class="btn btn-primary" @click="reload">重新读取</button>
    </div>
  </main>
  <Exam v-else-if="s.paper" />
  <Guide
    v-else-if="guide"
    :from-subject="!!sub"
    :student-entry="guide === 'student'"
    @close="leaveGuide()"
    @learn="leaveGuide(true)"
  />
  <template v-if="!stale && !s.paper && (!guide || sub)">
    <div
      v-show="!guide"
      class="app-shell"
      :class="{ 'chat-shell': inChat }"
      :style="{ '--direction': direction }"
    >
      <Transition name="page" appear @before-leave="retire">
        <main class="tab-view active" :key="active || tab">
          <div role="status" class="panel" v-if="updateReady && !inChat">
            更新已就绪。保存当前内容后，关闭所有小城 Study 窗口和标签页，重新打开即可更新。
          </div>
          <header v-if="!inChat" class="page-header" :class="{ 'subject-header': sub }">
            <div class="page-title-group">
              <h1 class="page-title" aria-live="polite">{{ sub?.name || titles[tab] }}</h1>
              <div class="page-subtitle" v-if="tab === 'today'">
                {{ now.getMonth() + 1 }}月{{ now.getDate() }}日 · 星期{{
                  '日一二三四五六'[now.getDay()]
                }}
                · {{ termLabel }}
              </div>
              <div class="page-subtitle" v-if="tab === 'study'">
                {{ sub?.category || s.subjects.length + ' 门学科 · 仅保存在本机' }}
              </div>
            </div>
            <div class="header-actions">
              <template v-if="sub">
                <button class="chip" @click="go('study')">书架</button>
                <button class="chip active" @click="tutor?.openChat()">聊天</button>
              </template>
              <button
                v-if="tab !== 'settings'"
                class="icon-btn"
                aria-label="切换深浅色"
                @click="toggleTheme"
                v-html="ICONS.sunMoon"
              />
            </div>
          </header>
          <button
            v-if="last && lastProfile && !sub && (tab === 'today' || tab === 'study')"
            class="resume-card"
            @click="resume(last.id)"
          >
            <div
              class="resume-cover"
              :class="'cc-' + ((last.cover % 6) + 1)"
              v-html="getCoverSvg(motifs[last.cover])"
            />
            <div class="resume-body">
              <div class="resume-kicker">继续学习 · {{ lastProfile.mode }}</div>
              <h2 class="resume-title">{{ last.name }}</h2>
              <p class="resume-sub">{{ focus(lastProfile)?.node || lastProfile.goal }}</p>
              <span class="pill pill-neutral">{{ lastProfile.phase }}</span>
            </div>
            <span class="resume-play" v-html="ICONS.play" />
          </button>
          <Schedule
            v-if="tab === 'today' || tab === 'schedule'"
            ref="schedule"
            :today="tab === 'today'"
            @go="go('schedule')"
          >
            <Planner @start="resume" @learn="go('study')" @schedule="go('schedule')" />
          </Schedule>
          <section v-if="tab === 'settings'" class="settings-grid-desktop">
            <div>
              <h2 class="settings-group-head">外观</h2>
              <div class="settings-card">
                <label class="settings-row">
                  主题
                  <select
                    class="select"
                    :value="s.theme"
                    @change="
                      change(
                        (d) => (d.theme = ($event.target as HTMLSelectElement).value as typeof s.theme),
                      )
                    "
                  >
                    <option value="system">跟随系统</option>
                    <option value="dark">深色</option>
                    <option value="light">浅色</option>
                  </select>
                </label>
                <label class="settings-row">
                  主题色
                  <select
                    class="select"
                    :value="s.accent"
                    @change="
                      change(
                        (d) =>
                          (d.accent = ($event.target as HTMLSelectElement).value as typeof s.accent),
                      )
                    "
                  >
                    <option value="ink-green">墨绿</option>
                    <option value="mist-blue">雾蓝</option>
                    <option value="soft-lavender">薰衣草</option>
                    <option value="warm-gray">暖灰</option>
                  </select>
                </label>
                <label class="settings-row">
                  动效
                  <select class="select" v-model="motion">
                    <option value="standard">标准</option>
                    <option value="simple">简洁</option>
                    <option value="reduce">减少动态效果</option>
                  </select>
                </label>
              </div>
            </div>
            <div v-for="entry in entries" :key="entry.title">
              <h2 class="settings-group-head">
                <span v-html="ICONS[entry.icon]" />
                {{ entry.title }}
              </h2>
              <button
                v-if="entry.color === 'ai'"
                type="button"
                id="student-benefits"
                class="settings-row settings-card student-benefits"
                :disabled="providerBusy"
                @click="openStudentGuide"
              >
                <span class="settings-icon-badge" aria-hidden="true">
                  <svg class="ico" viewBox="0 0 24 24">
                    <path d="m2 9 10-5 10 5-10 5L2 9Zm4 2v5q6 5 12 0v-5m4-2v7" />
                  </svg>
                </span>
                <span class="settings-row-text">
                  <strong>大学生权益</strong>
                  <small>查看学生认证与 AI 额度领取指南</small>
                </span>
                <span aria-hidden="true" v-html="ICONS.chevron" />
              </button>
              <details class="settings-card">
                <summary class="settings-row">
                  <span
                    :class="'settings-icon-badge badge-' + entry.color"
                    v-html="ICONS[entry.badge]"
                  />
                  <div class="settings-row-text">
                    <div class="settings-row-title">{{ entry.label }}</div>
                    <div class="settings-row-desc">{{ entry.desc }}</div>
                  </div>
                  <span class="settings-chevron" v-html="ICONS.chevron" />
                </summary>
                <Provider
                  @learn="go('study')"
                  @guide="guide = 'home'"
                  @busy="providerBusy = $event"
                  v-if="entry.color === 'ai'"
                />
                <Data v-else />
              </details>
            </div>
          </section>
          <section v-if="sub">
            <div v-show="tasks">
              <Library ref="picker" :key="sub.id" :subject="sub.id" @cite="cite" />
            </div>
            <Tutor
              ref="tutor"
              :key="'tutor-' + sub.id"
              :sub="sub"
              :citation="citation"
              :tasks="tasks"
              :connecting="!!guide"
              @tasks="showTasks"
              @shelf="go('study')"
              @locate="(book: string, page: number) => picker?.locate(book, page)"
              @clear="citation = ''"
              @connect="
                guide = 'home';
                windowToTop();
              "
            />
            <div v-show="tasks" class="line">
              <button class="chip" @click="edit = { ...sub }">编辑学科</button>
              <button class="text-btn" @click="remove">删除学科</button>
            </div>
          </section>
          <section v-else-if="tab === 'study'">
            <div class="section-head">
              <h2 class="section-title">书架</h2>
              <button class="text-btn" @click="add">添加学科</button>
            </div>
            <div class="shelf-toolbar">
              <div class="search-box">
                <input type="search" placeholder="搜索学科…" aria-label="搜索学科" v-model="query" />
              </div>
              <select class="sort-select" aria-label="排序" v-model="sort">
                <option>最近</option>
                <option>名称</option>
              </select>
            </div>
            <div class="chip-scroll" style="margin-bottom: 16px" role="group" aria-label="按分类筛选">
              <button
                class="chip"
                v-for="c in new Set(['全部', ...s.subjects.map((x) => x.category)])"
                :class="{ active: filter === c }"
                :aria-pressed="filter === c"
                @click="filter = c"
              >
                {{ c }}
              </button>
            </div>
            <div class="subject-shelf">
              <button class="subject-card" v-for="x in list" :key="x.id" @click="openSubject(x.id)">
                <div class="subject-cover" :class="'cc-' + ((x.cover % 6) + 1)">
                  <span v-html="getCoverSvg(motifs[x.cover])" />
                  <div class="subject-cover-title" style="position: relative">{{ x.name }}</div>
                </div>
                <div class="subject-meta-line">{{ x.category }}</div>
              </button>
            </div>
            <div class="empty-box" v-if="!list.length">
              <template v-if="!s.subjects.length">
                还没有学科
                <button class="text-btn" @click="add">添加第一门学科</button>
              </template>
              <template v-else>
                没有找到符合条件的学科
                <button
                  class="text-btn"
                  @click="
                    filter = '全部';
                    query = '';
                  "
                >
                  清除筛选
                </button>
              </template>
            </div>
          </section>
          <Modal protect v-if="edit" title="学科档案" @close="edit = undefined">
            <form class="stack" @submit.prevent="save">
              <label>
                学科名称
                <input class="input" required v-model="edit.name" />
              </label>
              <label>
                分类
                <input class="input" required v-model="edit.category" />
              </label>
              <button class="btn btn-primary">保存</button>
            </form>
          </Modal>
        </main>
      </Transition>
    </div>
    <div v-show="!inChat && !guide" class="bottom-dock-wrap" id="bottom-dock">
      <div class="bottom-dock-inner">
        <nav class="nav-capsule" aria-label="主导航">
          <span
            class="nav-track"
            aria-hidden="true"
            :style="{ transform: 'translateX(' + tabs.indexOf(tab) * 100 + '%)' }"
          />
          <button
            class="nav-item"
            :class="{ active: tab === 'today' }"
            @click="go('today')"
            :aria-current="tab === 'today' ? 'page' : undefined"
            id="nav-today"
          >
            <svg class="ico" viewBox="0 0 24 24">
              <path
                d="M12 3v2m0 14v2M4.93 4.93l1.41 1.41m11.32 11.32 1.41 1.41M3 12h2m14 0h2M4.93 19.07l1.41-1.41m11.32-11.32 1.41-1.41"
              />
              <circle cx="12" cy="12" r="4" />
            </svg>
            <span>今日</span>
          </button>
          <button
            class="nav-item"
            :class="{ active: tab === 'schedule' }"
            @click="go('schedule')"
            :aria-current="tab === 'schedule' ? 'page' : undefined"
            id="nav-schedule"
          >
            <svg class="ico" viewBox="0 0 24 24">
              <rect x="3" y="5" width="18" height="16" rx="3" />
              <path d="M8 3v4m8-4v4M3 10h18M8 14h2m4 0h2m-8 4h2" />
            </svg>
            <span>课表</span>
          </button>
          <button
            class="nav-item"
            :class="{ active: tab === 'study' }"
            @click="go('study')"
            :aria-current="tab === 'study' ? 'page' : undefined"
            id="nav-study"
          >
            <svg class="ico" viewBox="0 0 24 24">
              <path
                d="M4 6.5A2.5 2.5 0 0 1 6.5 4H12v16H6.5A2.5 2.5 0 0 1 4 17.5v-11Zm16 0A2.5 2.5 0 0 0 17.5 4H12v16h5.5a2.5 2.5 0 0 0 2.5-2.5v-11Z"
              />
            </svg>
            <span>学习</span>
          </button>
          <button
            class="nav-item"
            :class="{ active: tab === 'settings' }"
            @click="go('settings')"
            :aria-current="tab === 'settings' ? 'page' : undefined"
            id="nav-settings"
          >
            <svg class="ico" viewBox="0 0 24 24">
              <circle cx="12" cy="12" r="3" />
              <path
                d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33h.01a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82v.01a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1Z"
              />
            </svg>
            <span>设置</span>
          </button>
        </nav>
        <button class="fab-circle" @click="quick" id="quick-fab" :aria-label="action" :title="action">
          <span v-if="tab === 'settings'" v-html="ICONS.sunMoon" />
          <svg v-else class="ico ico-lg" viewBox="0 0 24 24"><path d="M12 5v14M5 12h14" /></svg>
        </button>
      </div>
    </div>
  </template>
</template>
