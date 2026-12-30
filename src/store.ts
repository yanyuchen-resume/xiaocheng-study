import { shallowRef } from 'vue';
import { openDB } from 'idb';
import { schema, initial, type State } from './model';
const db = openDB('xiaocheng-study', 1, {
  upgrade(d) {
    d.createObjectStore('archive');
    d.createObjectStore('files');
  },
});
export const state = shallowRef<State>(initial());
// Broadcast only revision numbers. Stale pages must re-read IndexedDB.
export const stale = shallowRef(false);
const updates =
  typeof BroadcastChannel === 'undefined' ? null : new BroadcastChannel('xiaocheng-revision');
function compare(rev: number) {
  if (rev > state.value.rev) stale.value = true;
}
export async function currentRevision() {
  const row = await (await db).get('archive', 1);
  compare(row.rev);
  return !stale.value;
}
export async function start() {
  const d = await db,
    tx = d.transaction('archive', 'readwrite');
  const raw = await tx.store.get(1);
  if (raw === undefined) await tx.store.add(state.value, 1);
  else state.value = schema.parse(raw);
  await tx.done;
  if (updates) updates.onmessage = (e) => compare(e.data);
  window.addEventListener('pageshow', () => void currentRevision());
  window.addEventListener('focus', () => void currentRevision());
}
export async function file(id: string): Promise<Blob> {
  return (await db).get('files', id);
}
let pending = Promise.resolve(true);
export function change(
  edit: (s: State) => void,
  files = new Map<string, Blob | null>(),
  replace = false,
) {
  pending = pending.then(async () => {
    try {
      if (stale.value) return false;
      const copy = structuredClone(state.value);
      const result: unknown = edit(copy);
      const next = schema.parse(replace ? result : copy);
      const tx = (await db).transaction(['archive', 'files'], 'readwrite');
      const table = tx.objectStore('archive');
      if ((await table.get(1)).rev !== state.value.rev) {
        alert('其他窗口已更新，请刷新后重试');
        return false;
      }
      next.rev = state.value.rev + 1;
      const fs = tx.objectStore('files');
      await Promise.all([
        tx.done,
        replace ? fs.clear() : undefined,
        table.put(next, 1),
        ...Array.from(files, ([k, v]) => (v ? fs.put(v, k) : fs.delete(k))),
      ]);
      // Device-only recency is deliberately absent from backups.
      if (replace || next.books.length < state.value.books.length) {
        const keep = new Set(replace ? [] : next.books.map((b) => b.id));
        for (const b of state.value.books)
          if (!keep.has(b.id)) {
            try {
              localStorage.removeItem('xc-open-' + b.id);
            } catch {
              /* preferences unavailable */
            }
          }
      }
      state.value = next;
      updates?.postMessage(next.rev);
      return true;
    } catch {
      alert('保存失败，请检查输入格式和存储空间。原档案已保留。');
      return false;
    }
  });
  return pending;
}
