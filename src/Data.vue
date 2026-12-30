<script setup lang="ts">
import { download } from './android';
import { ref } from 'vue';
import { pack, unpack } from './backup';
import { state, change, file } from './store';
import { initial, type State } from './model';
import { localDate } from './schedule';
import { unlock } from './gateway';
const status = ref(''),
  busy = ref(false);
async function backup() {
  busy.value = true;
  try {
    const source = state.value,
      b = await pack(source, file);
    if (source !== state.value) throw Error();
    if (!(await download('小城-' + localDate() + '.study', b))) {
      status.value = '未导出';
      return;
    }
    status.value = '已发起下载，请核对文件';
  } catch {
    status.value = '导出失败，请检查文件、容量与敏感内容';
  } finally {
    busy.value = false;
  }
}
async function replace(rev: number, data: State, files: Map<string, Blob | null>) {
  const ok = await change(
    (d) => {
      if (d.rev !== rev) throw Error();
      return data;
    },
    files,
    true,
  );
  if (ok) {
    unlock('', '');
    location.reload();
  }
}
async function restore(e: Event) {
  const input = e.target as HTMLInputElement,
    b = input.files?.[0];
  input.value = '';
  if (!b) return;
  busy.value = true;
  const rev = state.value.rev;
  try {
    const { data, files } = await unpack(b);
    if (
      confirm(
        '将替换当前全部本地档案和模型设置。请先备份。恢复 ' +
          data.subjects.length +
          ' 门学科、' +
          data.books.length +
          ' 份资料、' +
          data.courses.length +
          ' 门排课？',
      )
    )
      await replace(rev, data, files);
  } catch {
    status.value = '备份损坏、版本不符或格式错误，未更改本机数据';
  } finally {
    busy.value = false;
  }
}
function clear() {
  if (prompt('不可撤销，将移除本机全部档案、教材和配置。请输入「确认清空」') === '确认清空')
    replace(state.value.rev, initial(), new Map());
}
</script>
<template>
  <div>
    <h2 class="settings-group-head">本地数据</h2>
    <div class="panel stack">
      <small>
        备份含学习记录、原始文件与笔记，未加密。模型配置与 Key 不导出。请妥善保存，仅恢复自己的可信文件。
      </small>
      <button class="btn btn-primary" :disabled="busy" @click="backup">下载本地备份</button>
      <label>
        恢复 .study 备份
        <input class="input" type="file" accept=".study" :disabled="busy" @change="restore" />
      </label>
      <small role="status">{{ busy ? '正在校验…' : status }}</small>
      <button class="text-btn" style="color: var(--danger)" :disabled="busy" @click="clear">
        清空本机数据
      </button>
    </div>
  </div>
</template>
