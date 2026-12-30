// Only the packaged main document receives a port. There is no native JS object.
export const packaged =
  typeof location !== 'undefined' &&
  location.origin === 'https://kecheng.yycos.com.cn' &&
  location.pathname === '/__study_bundle/index.html';
let channel: MessagePort | undefined;
if (packaged)
  window.addEventListener('message', (event) => {
    if (
      (event.origin && event.origin !== 'null' && event.origin !== location.origin) ||
      channel ||
      window.top !== window ||
      event.data !== 'study-export-v1' ||
      event.ports.length !== 1
    )
      return;
    channel = event.ports[0];
  });
export function exportToDevice(port: MessagePort, name: string, blob: Blob) {
  return new Promise<void>((resolve, reject) => {
    const block = 48 * 1024;
    let offset = 0,
      reading = false,
      finished = false;
    function end(ok: boolean) {
      clearTimeout(timeout);
      port.onmessage = null;
      if (ok) resolve();
      else reject(Error('导出未完成'));
    }
    const timeout = setTimeout(
      () => {
        port.postMessage('abort');
        end(false);
      },
      15 * 60 * 1000,
    );
    port.onmessage = async ({ data }) => {
      if (data === 'saved' && finished) return end(true);
      if (data !== 'next' || reading || finished) return end(false);
      if (offset === blob.size) {
        finished = true;
        port.postMessage('end');
        return;
      }
      reading = true;
      try {
        const bytes = new Uint8Array(await blob.slice(offset, offset + block).arrayBuffer());
        if (!bytes.length) throw Error();
        offset += bytes.length;
        let binary = '';
        for (let i = 0; i < bytes.length; i += 8192)
          binary += String.fromCharCode(...bytes.subarray(i, i + 8192));
        if (port.onmessage) port.postMessage('data:' + btoa(binary));
      } catch {
        port.postMessage('abort');
        end(false);
      } finally {
        reading = false;
      }
    };
    port.postMessage(JSON.stringify({ name, size: blob.size }));
  });
}
let exporting = false;
export async function download(filename: string, blob: Blob) {
  if (packaged) {
    if (!channel || exporting) {
      alert('系统文件通道尚未就绪或正在保存，请稍后再试。');
      return false;
    }
    exporting = true;
    try {
      await exportToDevice(channel, filename, blob);
      return true;
    } catch {
      alert('导出已取消或写入失败，原始数据仍在本机。请勿使用未写完的文件。');
      return false;
    } finally {
      exporting = false;
    }
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 30000);
  return true;
}
if (packaged)
  document.addEventListener(
    'click',
    (event) => {
      const link = event.target instanceof Element ? event.target.closest('a') : null;
      if (link?.target === '_blank') link.target = '_self';
    },
    true,
  );
