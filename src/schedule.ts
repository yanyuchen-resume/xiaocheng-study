import { z } from 'zod';
const positive = z.int().positive(),
  slot = positive.max(10),
  week = positive.max(53);
const date = z.iso.date(),
  id = z.uuid(),
  label = z.string().trim().min(1).max(250);
export const term = z
  .strictObject({
    id,
    start: date,
    weeks: week,
    times: z.array(z.iso.time({ precision: -1 })).length(10),
    minutes: positive.max(120),
  })
  .refine((t) =>
    t.times.every(
      (a, i) => min(a) + t.minutes < 1440 && (!i || min(a) >= min(t.times[i - 1]) + t.minutes),
    ),
  );
export const course = z
  .strictObject({
    id,
    n: label,
    r: z.string(),
    t: z.string(),
    d: positive.max(7),
    s: slot,
    l: slot,
    seg: z.array(z.tuple([week, week])).min(1),
    parity: z.enum(['单', '双', '全']),
    subject: id.optional(),
  })
  .refine(
    (c) =>
      c.l + c.s <= 11 &&
      c.seg.every(([a, b]) => a <= b) &&
      Array.from({ length: 53 }, (_, i) => i + 1).some((w) => inWeek(c, w)),
  );
export type Course = z.infer<typeof course>;
export type Term = z.infer<typeof term>;
export const event = z.strictObject({
  id,
  title: label,
  date,
  kind: z.enum(['待办', '考试', '日程']),
  subject: id.optional(),
  done: z.boolean(),
  note: z.string().optional(),
  time: z
    .strictObject({ start: z.iso.time({ precision: -1 }), end: z.iso.time({ precision: -1 }) })
    .refine((x) => x.start < x.end)
    .optional(),
});
export const defaults = (): Term => ({
  id: crypto.randomUUID(),
  start: '',
  weeks: 18,
  minutes: 45,
  times: '08:20 09:15 10:30 11:25 14:00 14:55 16:00 16:55 18:50 19:45'.split(' '),
});
export const min = (s: string) => +s.slice(0, 2) * 60 + +s.slice(3);
export const clock = (m: number) =>
  String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0');
export const localDate = (now = new Date()) =>
  new Date(+now - now.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
export const day = (s: string) => new Date(s).getUTCDay() || 7;
export const add = (s: string, n: number) =>
  new Date(Date.parse(s) + 86400000 * n).toISOString().slice(0, 10);
export const at = (t: Term, w: number, d: number) => add(t.start, (w - 1) * 7 + d - day(t.start));
export const weekOf = (t: Term, s: string) =>
  Math.floor((Date.parse(s) - Date.parse(at(t, 1, 1))) / 604800000) + 1;
export function inWeek(c: { seg: [number, number][]; parity: string }, w: number): boolean {
  return (
    c.seg.some(([a, b]) => w >= a && w <= b) && (c.parity === '全' || c.parity === (w % 2 ? '单' : '双'))
  );
}
export function segments(raw: string): Course['seg'] {
  return raw
    .replace(/[单双全周]/g, '')
    .split(/[,，、]/)
    .map((x) => {
      const m = x.trim().match(/^(\d+)(?:\s*[-–~至]\s*(\d+))?$/);
      if (!m) throw Error('周次无法识别');
      return [+m[1], +(m[2] || m[1])];
    });
}
export function weeks(c: Course) {
  return (
    c.seg.map(([a, b]) => (a === b ? a : a + '-' + b)).join(',') + (c.parity === '全' ? '' : c.parity)
  );
}
const dow = (v: string) =>
  Number(
    v
      .replace(/^(星期|周)/, '')
      .replace(/[一二三四五六日天]/, (d) => String('一二三四五六日'.indexOf(d) + 1 || 7)),
  );
export function parse(raw: string): Course[] {
  const rows: unknown[] = [];
  function row(n: string, d: number, s: number, l: number, w: string, r = '', t = '') {
    if (w.includes('单') && w.includes('双')) throw Error();
    rows.push({
      n,
      d,
      s,
      l,
      seg: segments(w),
      parity: w.includes('单') ? '单' : w.includes('双') ? '双' : '全',
      r,
      t,
    });
  }
  if (raw.trim().startsWith('{')) {
    for (const c of JSON.parse(raw).courses) {
      if (c.odd && c.even) throw Error();
      rows.push({
        n: c.n ?? c.name,
        d: c.d ?? c.day,
        s: c.s ?? c.start,
        l: c.l ?? c.span,
        seg: c.seg ?? [c.w ?? c.weeks],
        r: c.r ?? c.room ?? '',
        t: c.t ?? c.teacher ?? '',
        parity:
          c.odd || c.parity === 'odd'
            ? '单'
            : c.even || c.parity === 'even'
              ? '双'
              : c.parity === 'all'
                ? '全'
                : (c.parity ?? '全'),
      });
    }
  } else {
    const lines = raw
      .trim()
      .split(/\r?\n/)
      .filter((x) => x.trim() && !x.startsWith('#'));
    const split = (l: string) =>
      l
        .split(l.includes('\t') ? /\t/ : /[,，](?=(?:[^"]*"[^"]*")*[^"]*$)/)
        .map((x) => x.trim().replace(/^"|"$/g, ''));
    const head = split(lines[0]);
    if (!Number(head[2]) && head.some((x) => /^(周|星期)[一二三四五六日天]$/.test(x))) {
      for (const line of lines.slice(1)) {
        const cells = split(line);
        if (cells.length !== head.length) throw Error();
        cells.forEach((cell, i) => {
          if (!cell || !/^(周|星期)/.test(head[i])) return;
          const m = cell.match(
            /^(.+?)\[\d+\]\[[^\]]*\]\s*(.*?)([\d,，~–-]+)周?\((全部|单周?|双周?)\)(\d+)-(\d+)节\s*(.*)$/,
          );
          if (!m) throw Error();
          row(m[1], dow(head[i]), +m[5], +m[6] - +m[5] + 1, m[3] + m[4][0], m[7], m[2]);
        });
      }
    } else
      for (const l of lines) {
        if (/^课程名[,，\t]/.test(l)) continue;
        const [n, d, s, len, ...rest] = split(l);
        if (rest.length > 3) rest.splice(0, rest.length - 2, rest.slice(0, -2).join(','));
        row(n, dow(d), Number(s), Number(len), rest[0], rest[1], rest[2]);
      }
  }
  return z
    .array(course)
    .min(1)
    .parse(rows.map((x) => ({ ...(x as object), id: crypto.randomUUID() })));
}
export const bounds = (t: Term, c: Course) => [
  min(t.times[c.s - 1]),
  min(t.times[c.s + c.l - 2]) + t.minutes,
];
const legacy = z.object({
  t: label,
  w: week,
  d: positive.max(7),
  type: label,
  note: z.string().optional(),
  allDay: z.boolean(),
  s: positive.optional(),
  l: positive.optional(),
});
export function parseEvents(raw: string, t: Term) {
  return legacy
    .array()
    .min(1)
    .parse(JSON.parse(raw))
    .map((x) => {
      if (x.w > t.weeks) throw Error();
      let time;
      if (!x.allDay) {
        if (!x.s || !x.l || x.s + x.l > 11) throw Error();
        time = { start: t.times[x.s - 1], end: clock(min(t.times[x.s + x.l - 2]) + t.minutes) };
      }
      return event.parse({
        id: crypto.randomUUID(),
        title: x.t,
        kind: x.type === '考试' ? '考试' : '日程',
        date: at(t, x.w, x.d),
        done: false,
        note: [x.type, x.note].filter(Boolean).join(' · '),
        time,
      });
    });
}
export function calendar(t: Term, cs: Course[], events: z.infer<typeof event>[] = []) {
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Xiaocheng//Study//ZH'];
  const esc = (v: string) => v.replace(/([\\;,])/g, '\\$1').replace(/\r\n?|\n/g, '\\n');
  const stamp = new Date().toISOString().replace(/[-:]/g, '').slice(0, 15) + 'Z';
  for (let w = 1; w <= t.weeks; w++)
    for (const c of cs.filter((c) => inWeek(c, w))) {
      const [a, b] = bounds(t, c).map(
        (m) => at(t, w, c.d).replaceAll('-', '') + 'T' + clock(m).replace(':', '') + '00',
      );
      lines.push(
        'BEGIN:VEVENT',
        'UID:' + c.id + '-' + w + '@study',
        'DTSTAMP:' + stamp,
        'DTSTART:' + a,
        'DTEND:' + b,
        'SUMMARY:' + esc(c.n),
        'LOCATION:' + esc(c.r),
        'END:VEVENT',
      );
    }
  for (const e of events.filter((x) => !x.done && x.kind !== '待办')) {
    const date = e.date.replaceAll('-', '');
    const times = e.time
      ? [
          'DTSTART:' + date + 'T' + e.time.start.replace(':', '') + '00',
          'DTEND:' + date + 'T' + e.time.end.replace(':', '') + '00',
        ]
      : ['DTSTART;VALUE=DATE:' + date, 'DTEND;VALUE=DATE:' + add(e.date, 1).replaceAll('-', '')];
    lines.push(
      'BEGIN:VEVENT',
      'UID:' + e.id + '@study',
      'DTSTAMP:' + stamp,
      ...times,
      'SUMMARY:' + esc(e.title),
      'END:VEVENT',
    );
  }
  return [...lines, 'END:VCALENDAR', '']
    .map((l) => {
      let n = 0,
        out = '';
      for (const ch of l) {
        const size = new TextEncoder().encode(ch).length;
        if (n + size > 75) {
          out += '\r\n ';
          n = 1;
        }
        out += ch;
        n += size;
      }
      return out;
    })
    .join('\r\n');
}
export function download(filename: string, blob: Blob) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 30000);
}
