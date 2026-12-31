import { z } from 'zod';
import { schema, type State } from './model';
import { analyze } from './papers';
import { indexKey } from './library';
import { secretIn } from './gateway';
import { grade } from './harness';
const limit = 32 * 1024 * 1024;
function requireValid(value: unknown): asserts value {
  if (!value) throw Error('无效档案');
}
const digest = async (b: Blob) =>
  new Uint8Array(await crypto.subtle.digest('SHA-256', await b.arrayBuffer()));
const checksum = async (b: Blob) => Array.from(await digest(b)).join('-');
const record = z.strictObject({ key: z.string(), size: z.int().positive(), hash: z.string() });
const header = z.strictObject({
  format: z.literal('study-1'),
  data: schema.omit({ provider: true, savedProviders: true, paper: true }),
  parts: record.array(),
});
function keys(s: State) {
  return s.books.flatMap((b) => (b.status === '已索引' ? [b.id, indexKey(b.id)] : [b.id]));
}
function unique(a: string[]) {
  requireValid(a.length === new Set(a).size);
}
export function validate(s: State) {
  const subjects = new Set(s.subjects.map((x) => x.id));
  unique([...s.subjects, ...s.courses, ...s.events, ...s.plans, ...s.books].map((x) => x.id));
  unique(s.profiles.map((x) => x.subject));
  for (const x of [...s.books, ...s.profiles, ...s.plans]) requireValid(subjects.has(x.subject));
  for (const x of [...s.events, ...s.courses]) if (x.subject) requireValid(subjects.has(x.subject));
  for (const c of s.courses) requireValid(s.term && c.seg.every((a) => a[1] <= s.term!.weeks));
  for (const p of s.profiles) {
    unique([...p.scope, ...p.history, ...p.turns].map((x) => x.id));
    if (p.focus) requireValid(p.scope.some((a) => a.id === p.focus));
    if (p.sprint) {
      unique(p.sprint.scopes);
      for (const id of p.sprint.scopes)
        requireValid(p.scope.some((x) => x.id === id && x.level !== '暂缓'));
    }
    unique((p.actions || []).map((a) => a.id));
    for (const action of p.actions || []) {
      requireValid(p.scope.some((x) => x.node === action.node && x.id === action.scope));
      if (action.record)
        requireValid(
          [...p.history, ...p.turns].some((r) => r.id === action.record && r.node === action.node),
        );
    }
    const history: typeof p.history = [];
    for (const a of p.history) {
      requireValid(
        a.questions.length === 1 &&
          a.answers.length === 1 &&
          p.scope.some((x) => x.id === a.scopeId && x.node === a.node),
      );
      if (a.actionCount !== undefined)
        requireValid(
          a.actionCount <= (p.actions?.length ?? 0) &&
            !(p.actions || [])
              .slice(a.actionCount)
              .some(
                (x) =>
                  x.time < a.started &&
                  x.node === a.node &&
                  ['CHECK', 'LAB', 'RETELL', 'SHEET'].includes(x.type),
              ),
        );
      const check = grade(
        { ...p, history, turns: p.turns.filter((x) => x.time <= a.started), focus: a.scopeId },
        a,
        a.independent,
        a.novel,
        a.stopped,
        a.ended,
      );
      requireValid(
        check.independent === a.independent &&
          !(a.assisted && a.independent) &&
          check.eligible === a.eligible &&
          check.marks.join() === a.marks.join(),
      );
      history.push(a);
    }
  }
}
export async function pack(s: State, read: (id: string) => Promise<Blob>) {
  requireValid(!s.paper);
  const { provider, savedProviders, paper, ...data } = s;
  validate(s);
  const blobs: Blob[] = [],
    parts = [];
  for (const key of keys(s)) {
    const b = await read(key);
    requireValid(b.size > 0 && b.size <= 256 * 1024 * 1024);
    parts.push({ key, size: b.size, hash: await checksum(b) });
    blobs.push(b);
  }
  const text = JSON.stringify({ format: 'study-1', data, parts });
  requireValid(!secretIn(text));
  const h = new Blob([text]);
  requireValid(h.size <= limit);
  const n = new ArrayBuffer(4);
  new DataView(n).setUint32(0, h.size);
  return new Blob([n, await digest(h), h, ...blobs], { type: 'application/octet-stream' });
}
export async function unpack(b: Blob) {
  const n = new DataView(await b.slice(0, 4).arrayBuffer()).getUint32(0);
  requireValid(n <= limit && n + 36 <= b.size);
  const h = b.slice(36, 36 + n);
  requireValid(
    (await checksum(h)) === Array.from(new Uint8Array(await b.slice(4, 36).arrayBuffer())).join('-'),
  );
  const { data, parts } = header.parse(JSON.parse(await h.text()));
  validate(data);
  const expected = keys(data);
  requireValid(expected.length === parts.length);
  let offset = n + 36;
  const files = new Map<string, Blob | null>();
  for (const [i, part] of parts.entries()) {
    requireValid(expected[i] === part.key && part.size <= 256 * 1024 * 1024);
    const file = b.slice(offset, offset + part.size);
    offset += part.size;
    requireValid((await checksum(file)) === part.hash);
    files.set(part.key, file);
  }
  requireValid(offset === b.size);
  for (const book of data.books) {
    requireValid(files.get(book.id)?.size === book.size);
    if (book.analysis) requireValid(book.status === '已索引');
    if (book.status === '已索引') {
      const pages = z
        .string()
        .array()
        .min(1)
        .parse(JSON.parse(await files.get(indexKey(book.id))!.text()));
      if (book.analysis) {
        const base = await analyze(pages);
        requireValid(
          base.fingerprint === book.analysis.fingerprint &&
            base.questions.length === book.analysis.questions.length,
        );
        book.analysis.questions.forEach((q, i) =>
          requireValid(q.page === base.questions[i].page && q.excerpt === base.questions[i].excerpt),
        );
      }
      requireValid(
        book.pos < pages.length &&
          pages.length === book.chapters.length &&
          book.notes.every((n) => n.page < pages.length && pages[n.page].includes(n.quote)),
      );
    }
  }
  return { data, files };
}
